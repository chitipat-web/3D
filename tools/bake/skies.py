"""Real skies for the circuit, from photographs:
     python3 tools/bake/skies.py <folder with the .hdr files> [name ...]
   The photographs (whole skies at 4k, with their true brightness) come from
   Poly Haven, https://polyhaven.com, CC0. Each becomes src/baked/sky-<name>.js:
   a very small picture of how bright and what colour each part of the sky is,
   and a large one of what differs from that, so that eight bits are enough and
   the blue has no steps. The sun is taken out and written down as a lamp."""
import base64, io, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../src/baked')
SKIES = {
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'evening': 'table_mountain_1_puresky',
    'cloudy': 'overcast_soil_puresky',
    'morning': 'kloofendal_28d_misty_puresky',
}
W, H = 4096, 1024  # once round; from the zenith down to the horizon
BW, BH = 64, 16  # the small one
REACH = 3.2  # doublings, up and down, that the large one can hold


def read(path):
    """a Radiance .hdr as floats"""
    f = open(path, 'rb')
    while f.readline().strip():
        pass
    _, h, _, w = f.readline().split()
    h, w = int(h), int(w)
    d = f.read()
    out = np.zeros((h, w, 4), np.uint8)
    p = 0
    for y in range(h):
        assert d[p] == 2 and d[p + 1] == 2
        p += 4
        for c in range(4):
            row = bytearray()
            while len(row) < w:
                n = d[p]
                if n > 128:
                    row += d[p + 1:p + 2] * (n - 128)
                    p += 2
                else:
                    row += d[p + 1:p + 1 + n]
                    p += 1 + n
            out[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    return out[..., :3].astype(np.float32) * np.ldexp(1.0, out[..., 3].astype(int) - 136).astype(np.float32)[..., None]


def blur(a, r):
    """round the sky and up and down, r cells"""
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
    k /= k.sum()
    n = 3 * r
    b = np.concatenate([a[:, -n:], a, a[:, :n]], 1)
    b = sum(k[i] * b[:, i:i + a.shape[1]] for i in range(2 * n + 1))
    c = np.concatenate([b[:1].repeat(n, 0), b, b[-1:].repeat(n, 0)], 0)
    return sum(k[i] * c[i:i + a.shape[0]] for i in range(2 * n + 1))


def spread(b):
    """the small picture at the size of the large one, as a graphics card does it"""
    u = (np.arange(W) + 0.5) / W * BW - 0.5
    v = np.clip((np.arange(H) + 0.5) / H * BH - 0.5, 0, BH - 1)
    x0 = np.floor(u).astype(int)
    y0 = np.minimum(np.floor(v).astype(int), BH - 2)
    fx, fy = (u - x0)[None, :, None], (v - y0)[:, None, None]
    rows = b[:, x0 % BW] * (1 - fx) + b[:, (x0 + 1) % BW] * fx
    return rows[y0] * (1 - fy) + rows[y0 + 1] * fy


def b64(raw):
    return base64.b64encode(raw).decode()


def bake(name, src, folder):
    a = read(os.path.join(folder, src + '_4k.hdr'))
    h, w, _ = a.shape
    luma = np.array([0.2126, 0.7152, 0.0722])
    lum = a @ luma
    y, x = np.unravel_index(blur(lum, 6).argmax() if lum.max() < 50 else lum.argmax(), lum.shape)
    high = np.pi / 2 - (y + 0.5) / h * np.pi
    a = np.roll(a, w // 2 - x, 1)[:H]  # the sun in the middle
    lum = a @ luma
    # light on level ground, over pi, from the sky and from the sun by itself
    el = np.pi / 2 - (np.arange(H) + 0.5) / h * np.pi
    part = (np.sin(el) * np.cos(el) * (np.pi / h) * (2 * np.pi / w))[:, None, None] / np.pi
    az = ((np.arange(w) + 0.5) / w - 0.5) * 2 * np.pi
    near = np.sin(el)[:, None] * np.sin(high) + np.cos(el)[:, None] * np.cos(high) * np.cos(az)[None]
    disc = near > np.cos(np.radians(5))
    ring = (near < np.cos(np.radians(5))) & (near > np.cos(np.radians(8)))
    halo = np.median(a[ring], 0)
    sun = (np.maximum(0, a - halo) * disc[..., None] * part).sum((0, 1))
    if lum.max() < 50:  # behind the clouds
        sun = np.zeros(3)
    sky = (a * part).sum((0, 1)) - sun
    # at the horizon: under the sun, and everywhere else
    low = a[int(H * (1 - 6 / 90)):int(H * (1 - 1 / 90))].mean(0)
    under = low[w // 2 - w // 24:w // 2 + w // 24].mean(0)
    rest = np.concatenate([low[:w // 3], low[-w // 3:]]).mean(0)
    # no more than the large picture can hold
    lg = np.log2(np.maximum(a, 0.004))
    lg = np.minimum(lg, np.log2(9.0))
    cells = lg.reshape(BH, H // BH, BW, w // BW, 3).mean((1, 3))
    small = np.round(blur(cells, 1), 3)
    diff = lg - spread(small)
    lost = float((np.abs(diff) > REACH).mean())
    rng = np.random.default_rng(6)
    big = np.clip(0.5 + diff / (2 * REACH), 0, 1) * 255 + rng.random(diff.shape) - 0.5
    pics = {}
    for key, size, q in (('fine', (W, H), 86), ('rough', (W // 2, H // 2), 86)):
        im = Image.fromarray(np.clip(np.round(big), 0, 255).astype(np.uint8))
        if key == 'rough':
            im = Image.fromarray(np.clip(np.round(0.25 * (big[0::2, 0::2] + big[1::2, 0::2] + big[0::2, 1::2] + big[1::2, 1::2])), 0, 255).astype(np.uint8))
        f = io.BytesIO()
        im.save(f, 'webp', quality=q, method=6)
        pics[key] = f.getvalue()
    # how well does it come back?
    back = np.asarray(Image.open(io.BytesIO(pics['fine'])).convert('RGB'), np.float32) / 255
    err = np.abs((back - 0.5) * 2 * REACH + spread(small) - lg)
    r3 = lambda v: [round(float(q), 4) for q in v]
    out = {
        'high': round(float(high), 4), 'sun': r3(sun / max(0.1, np.sin(high))), 'above': r3(sky), 'haze': r3(rest), 'glow': r3(under),
        'reach': REACH, 'small': [BW, BH], 'base': b64(np.round(small * 1000).astype('<i2').tobytes()),
        'size': [W, H], 'fine': b64(pics['fine']), 'half': [W // 2, H // 2], 'rough': b64(pics['rough']),
    }
    text = f'// The sky "{name}": photograph {src} by Poly Haven (https://polyhaven.com), CC0.\n// Made by tools/bake/skies.py; do not edit.\nexport default {json.dumps(out)};\n'
    open(os.path.join(OUT, f'sky-{name}.js'), 'w').write(text)
    print(name, f'{len(text) // 1024} KB, sun {np.degrees(high):.1f} degrees up {out["sun"]}, sky {out["above"]}, haze {out["haze"]}, glow {out["glow"]}; '
          f'off by {100 * (2 ** float(np.median(err)) - 1):.1f} % (median), beyond reach {100 * lost:.3f} %, large {len(pics["fine"]) // 1024} KB, half {len(pics["rough"]) // 1024} KB')


if __name__ == '__main__':
    folder = sys.argv[1]
    for name in sys.argv[2:] or SKIES:
        bake(name, SKIES[name], folder)
