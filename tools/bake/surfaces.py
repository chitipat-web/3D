"""Real surfaces for the circuit, from scans:
     python3 tools/bake/surfaces.py <folder with the .jpg files> [name ...]
   The scans come from Poly Haven, https://polyhaven.com, CC0. Each becomes
   src/baked/scan-<name>.js with grey planes: how the surface leans along the
   picture (east) and down it (south), how pale it is next to its mean (tone),
   and how high (high); and, for some, a colour picture. All of them repeat."""
import base64, io, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../src/baked')
S = 1024
to_lin = lambda a: np.where(a < 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
to_srgb = lambda a: np.where(a < 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - 0.055)
LUMA = np.array([0.2126, 0.7152, 0.0722])


def level(a, r):
    """a without what is wider than r pixels, round the edges too"""
    f = np.fft.rfftfreq(S)[None, :] ** 2 + np.fft.fftfreq(S)[:, None] ** 2
    keep = np.exp(-2 * np.pi ** 2 * r * r * f)
    if a.ndim == 3:
        return np.stack([level(a[..., c], r) for c in range(a.shape[2])], -1)
    return np.fft.irfft2(np.fft.rfft2(a) * keep, (S, S))


def lawn(rgb):
    """fallen leaves become dry blades: the light and dark of the scan, in the greens of a mown verge"""
    lum = rgb @ LUMA
    lum = lum / np.maximum(level(lum, 60), 1e-3)  # no light or dark places to see again and again
    red = np.clip((rgb[..., 0] / np.maximum(rgb[..., 1], 1e-3) - 0.92) / 0.75, 0, 1)
    red = np.clip(0.75 * red + 0.25 * level(red, 3), 0, 1)[..., None]
    green = np.array([0.098, 0.150, 0.040])
    straw = np.array([0.175, 0.172, 0.075])
    c = lum[..., None] ** np.array([1.05, 1.0, 1.15])
    return c * (green * (1 - 0.42 * red) + straw * 0.42 * red)


def stones(rgb):
    """pale grey and brown gravel, evenly lit"""
    lum = level(rgb @ LUMA, 90)[..., None]
    c = rgb / lum * 0.25
    grey = (c @ LUMA)[..., None]
    return (grey + (c - grey) * 0.75) * np.array([1.02, 1.0, 0.95])


# slope: how much of it there is; colour: the function that makes a picture of it
KINDS = {
    'tar': {'from': 'asphalt_track', 'metres': 2, 'slope': 2.6, 'tone': 0.5, 'flat': 9},
    'grass': {'from': 'leafy_grass', 'metres': 2, 'slope': 1, 'tone': 0.5, 'colour': lawn},
    'gravel': {'from': 'clean_pebbles', 'metres': 2, 'slope': 0.85, 'tone': 0.5, 'colour': stones},
    'paint': {'from': 'painted_concrete_02', 'metres': 4, 'slope': 2.2, 'tone': 1},
    'wall': {'from': 'concrete_wall_008', 'metres': 2.7, 'slope': 2, 'tone': 1},
}


def webp(a, q):
    f = io.BytesIO()
    Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8)).convert('RGB').save(f, 'webp', quality=q, method=6)
    return f.getvalue()


def bake(name, folder):
    k = KINDS[name]
    pic = lambda kind, mode: np.asarray(Image.open(os.path.join(folder, f'{k["from"]}_{kind}.jpg')).convert(mode).resize((S, S), Image.LANCZOS), np.float64) / 255
    rgb = to_lin(pic('diff', 'RGB'))
    n = pic('nor_gl', 'RGB') * 2 - 1
    lean = n[..., :2] / np.maximum(n[..., 2:], 0.2) * k['slope']
    lean -= level(lean, k.get('flat', 90))  # a wide dip would show as a pattern when the sun is low
    lean /= np.sqrt(1 + (lean ** 2).sum(-1, keepdims=True))
    lum = rgb @ LUMA
    lum = lum / np.maximum(level(lum, 4 * k.get('flat', 40)), 1e-4)
    lum /= lum.mean()
    high = pic('disp', 'L')
    lo, hi = np.percentile(high, [0.5, 99.5])
    planes = {
        'east': 0.5 + 0.5 * lean[..., 0], 'south': 0.5 - 0.5 * lean[..., 1],
        'tone': np.clip(0.5 * lum ** k['tone'], 0, 1), 'high': np.clip((high - lo) / (hi - lo), 0, 1),
    }
    out = {'size': [S, S], 'metres': k['metres']}
    kb = {}
    for p, a in planes.items():
        b = webp(a, 72 if p in ('east', 'south') else 62 if p == 'tone' else 40)
        out[p] = base64.b64encode(b).decode()
        kb[p] = len(b) // 1024
    if 'colour' in k:
        c = np.clip(k['colour'](rgb), 0, 1)
        out['mean'] = [round(float(v), 4) for v in c.mean((0, 1))]
        b = webp(to_srgb(c), 80)
        out['colour'] = base64.b64encode(b).decode()
        kb['colour'] = len(b) // 1024
        if len(sys.argv) > 2 and os.environ.get('SEE'):
            Image.open(io.BytesIO(b)).save(os.path.join(os.environ['SEE'], f'scan-{name}.png'))
    text = f'// "{name}": scan {k["from"]} by Poly Haven (https://polyhaven.com), CC0.\n// Made by tools/bake/surfaces.py; do not edit.\nexport default {json.dumps(out)};\n'
    open(os.path.join(OUT, f'scan-{name}.js'), 'w').write(text)
    print(name, len(text) // 1024, 'KB', kb, 'lean', np.abs(lean).mean().round(3), 'tone spread', planes['tone'].std().round(3), out.get('mean'))


if __name__ == '__main__':
    for name in sys.argv[2:] or KINDS:
        bake(name, sys.argv[1])
