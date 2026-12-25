"""The people on the stands:
     python3 tools/bake/people.py [sheet.png]
   Each is put together here from rounded shapes in metres (nobody's likeness),
   looked at straight from the front, and written to src/baked/people.js as a
   sheet of 12 x 4 pictures: colour with the shade of the folds and limbs, how
   the surface leans (east, north), and where there is somebody at all."""
import base64, io, json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../src/baked/people.js')
COLS, ROWS = 12, 4
W, H = 80, 176  # pixels of one picture
WIDE, HIGH = 0.76, 1.672  # metres
AA = 3
rng = np.random.default_rng(7)
lin = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
SHIRTS = [lin(c) for c in ('#5cb81c', '#4a9a1e', '#e4e2dc', '#1f2226', '#b8323a', '#2f5fa8', '#d8ab3a', '#70757c', '#cfcabf', '#24282d', '#7d9bb8', '#6b3f56', '#e8e8e6', '#355b46', '#c9713a', '#3c4a68')]
TROUSERS = [lin(c) for c in ('#2b3750', '#3a4a6a', '#1f2124', '#6d6353', '#8b8371', '#2a2c30', '#4d5a70')]
SKINS = [lin(c) for c in ('#c08a66', '#8d5f45', '#dcae8d', '#a9744f', '#c9966f', '#73482f')]
HAIR = [lin(c) for c in ('#17120f', '#2b1d15', '#120f0e', '#4a3323', '#8a7a68')]
CAPS = [lin(c) for c in ('#58b51c', '#e6e5e0', '#17181b', '#a62c33', '#29456f')]
SKIN, SHIRT, LEGS, SHOES, TOP, DARK, CLOTH = range(7)


def capsule(p, a, b, ra, rb):
    a, b = np.array(a), np.array(b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def ball(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    k = np.linalg.norm(q, axis=-1)
    return (k - 1) * np.min(r)


def slab(p, c, h, r):
    q = np.abs(p - np.array(c)) - np.array(h) + r
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def join(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def someone(n):
    """returns shapes(p) -> list of (distance, stuff), and colours"""
    u = rng.uniform
    size = u(0.92, 1.05)
    broad = u(0.9, 1.15)
    up = n % 12 in (3, 8) or u() < 0.08  # on their feet
    lean = u(-0.05, 0.05)
    hip = 0.86 if up else 0.5
    hz = 0.0 if up else -0.1
    neck = (hip + 0.5) * size
    chest = np.array([lean, neck - 0.17, hz + 0.02])
    pelvis = np.array([0, hip, hz])
    head = np.array([lean * 1.5 + u(-0.03, 0.03), neck + 0.17, hz + 0.04])
    sh = 0.185 * broad
    pose = rng.choice(['knees', 'crossed', 'clap', 'wave', 'cheer', 'film', 'flag', 'lap'], p=[0.2, 0.12, 0.15, 0.13, 0.13, 0.1, 0.07, 0.1])
    hands = {
        'knees': [(-0.16, hip + 0.09, 0.3), (0.16, hip + 0.09, 0.3)] if not up else [(-0.27, 0.8, 0.05), (0.27, 0.8, 0.05)],
        'crossed': [(0.1, neck - 0.27, 0.2), (-0.1, neck - 0.23, 0.22)],
        'clap': [(-0.025, neck - 0.1, 0.3), (0.025, neck - 0.1, 0.3)],
        'wave': [(-0.2, hip + 0.12, 0.2), (0.3, neck + 0.33, 0.08)],
        'cheer': [(-0.27, neck + 0.36, 0.08), (0.27, neck + 0.38, 0.08)],
        'film': [(-0.06, neck + 0.13, 0.32), (0.07, neck + 0.13, 0.32)],
        'flag': [(-0.17, hip + 0.1, 0.24), (0.2, neck + 0.12, 0.22)],
        'lap': [(-0.05, hip + 0.1, 0.2), (0.05, hip + 0.12, 0.22)],
    }[pose]
    flip = rng.choice([-1, 1])
    hands = sorted([(x * flip, y, z) for x, y, z in hands])
    arms = []
    for s, hand in zip((-1, 1), hands):
        a = np.array([s * sh + lean, neck - 0.06, hz])
        b = np.array(hand)
        d = b - a
        l = np.linalg.norm(d)
        reach = 0.54 * size
        if l > reach:
            b = a + d / l * reach
            l = reach
        out = np.array([s * 1.0, -0.55, -0.2])
        out -= d * (out @ d) / (d @ d)
        out /= np.linalg.norm(out)
        elbow = (a + b) / 2 + out * np.sqrt(max((reach / 2) ** 2 - (l / 2) ** 2, 0))
        arms.append((a, elbow, b))
    sleeve = rng.choice([0.45, 0.6, 2.0], p=[0.5, 0.2, 0.3])
    hat = rng.choice(['none', 'cap', 'cap', 'sun', 'long'], p=[0.4, 0.2, 0.15, 0.08, 0.17])
    glasses = u() < 0.35
    col = {
        SKIN: SKINS[rng.integers(len(SKINS))], SHIRT: SHIRTS[rng.integers(len(SHIRTS))], LEGS: TROUSERS[rng.integers(len(TROUSERS))],
        SHOES: lin(rng.choice(['#e0dfda', '#1c1d1f', '#7a7c80'])), TOP: CAPS[rng.integers(len(CAPS))] if hat in ('cap', 'sun') else HAIR[rng.integers(len(HAIR))],
        DARK: lin('#0c0d0f'), CLOTH: lin(rng.choice(['#4fae17', '#e9e8e2'])),
    }
    hair = HAIR[rng.integers(len(HAIR))]
    print_ = rng.choice(['plain', 'plain', 'chest', 'stripe', 'yoke'])
    other = SHIRTS[rng.integers(len(SHIRTS))]

    def shapes(p):
        body = capsule(p, pelvis + [0, 0.02, 0], chest, 0.135 * broad, 0.15 * broad)
        body = join(body, capsule(p, [lean - sh, neck - 0.055, hz], [lean + sh, neck - 0.055, hz], 0.06, 0.06), 0.09)
        shirt, skin = body, capsule(p, [lean, neck - 0.03, hz], head - [0, 0.06, 0.0], 0.052, 0.05)
        for a, e, b in arms:
            upper = capsule(p, a, e, 0.056 * broad, 0.045)
            cut = a + (e - a) * min(sleeve, 1)
            if sleeve > 1:
                shirt = join(shirt, join(upper, capsule(p, e, b, 0.045, 0.034), 0.03), 0.035)
            else:
                shirt = join(shirt, capsule(p, a, cut, 0.06 * broad, 0.056), 0.035)
                skin = np.minimum(skin, join(upper, capsule(p, e, b, 0.04, 0.028), 0.02))
            d = (b - e) / np.linalg.norm(b - e)
            skin = np.minimum(skin, capsule(p, b, b + d * 0.09, 0.036, 0.03))
        shirt = np.maximum(shirt, hip - 0.045 - p[..., 1] + 0.12 * np.clip(p[..., 2] - 0.05, 0, 1))  # the hem
        skull = join(ball(p, head, (0.077, 0.108, 0.095)), ball(p, head + [0, -0.05, 0.03], (0.056, 0.068, 0.06)), 0.03)
        skull = join(skull, ball(p, head + [0, -0.018, 0.1], (0.014, 0.02, 0.018)), 0.012)
        skin = join(skin, skull, 0.02)
        legs = 9.0
        shoes = 9.0
        for s in (-1, 1):
            w = 0.09 if up else 0.12
            knee = [s * w, 0.46, 0.03 if up else 0.33]
            legs = np.minimum(legs, join(capsule(p, [s * 0.08, hip, hz], knee, 0.085, 0.062), capsule(p, knee, [s * w, 0.09, 0.0 if up else 0.32], 0.06, 0.045), 0.03))
            shoes = np.minimum(shoes, capsule(p, [s * w, 0.045, 0.0 if up else 0.3], [s * w * 1.2, 0.04, 0.12 if up else 0.44], 0.045, 0.04))
        out = [(skin, SKIN), (shirt, SHIRT), (legs, LEGS), (shoes, SHOES)]
        cap = np.maximum(ball(p, head + [0, 0.03, -0.012], (0.092, 0.098, 0.108)), -(p[..., 1] - head[1] - 0.035 + (p[..., 2] - head[2]) * -0.25))
        if hat == 'cap':
            cap = np.minimum(cap, slab(p, head + [0, 0.05, 0.13], (0.068, 0.006, 0.06), 0.006))
        if hat == 'sun':
            cap = np.minimum(cap, np.maximum(ball(p, head + [0, 0.045, 0], (0.19, 0.03, 0.19)), -0.02))
        if hat == 'long':
            cap = np.minimum(cap, np.maximum(ball(p, head + [0, -0.05, -0.045], (0.105, 0.17, 0.08)), p[..., 2] - head[2] - 0.045))
        out.append((cap, TOP))
        if glasses:
            out.append((np.minimum(ball(p, head + [-0.032, 0.012, 0.083], (0.03, 0.021, 0.016)), ball(p, head + [0.032, 0.012, 0.083], (0.03, 0.021, 0.016))), DARK))
        if pose == 'film':
            out.append((slab(p, [flip * 0.0 + lean, neck + 0.18, 0.36], (0.075, 0.04, 0.006), 0.004), DARK))
        if pose == 'flag':
            x, y, z = max(hands)
            out.append((capsule(p, [x, y - 0.1, z], [x + 0.03, y + 0.55, z], 0.008, 0.007), DARK))
            wave = p.copy()
            wave[..., 2] += 0.03 * np.sin(p[..., 0] * 18 + p[..., 1] * 6)
            out.append((slab(wave, [x - 0.2, y + 0.42, z], (0.21, 0.125, 0.004), 0.003), CLOTH))
        return out

    def paint(p, stuff):
        c = np.zeros(p.shape)
        for k, v in col.items():
            c[stuff == k] = v
        q = p - np.array([lean, neck, 0])
        mine = stuff == SHIRT
        if print_ == 'chest':
            c[mine & (np.abs(q[..., 0]) < 0.075) & (np.abs(q[..., 1] + 0.2) < 0.035)] = other
        if print_ == 'stripe':
            c[mine & (np.sin(q[..., 1] * 75) > 0.3)] *= 0.55
        if print_ == 'yoke':
            c[mine & (q[..., 1] > -0.13)] = other
        h = p - head
        face = stuff == SKIN
        eye = face & (np.abs(np.abs(h[..., 0]) - 0.031) < 0.014) & (np.abs(h[..., 1] - 0.012) < 0.009) & (h[..., 2] > 0.05)
        c[eye] *= 0.16
        c[face & (np.abs(np.abs(h[..., 0]) - 0.031) < 0.02) & (np.abs(h[..., 1] - 0.034) < 0.005) & (h[..., 2] > 0.05)] *= 0.35
        c[face & (np.abs(h[..., 0]) < 0.024) & (np.abs(h[..., 1] + 0.052) < 0.006) & (h[..., 2] > 0.05)] *= [0.62, 0.36, 0.36]
        if hat == 'cap':  # hair below the cap
            c[face & (h[..., 1] > -0.03) & (h[..., 2] < 0.02)] = hair
        return c

    return shapes, paint


def draw(n):
    global rng
    rng = np.random.default_rng(700 + n)
    shapes, paint = someone(n)
    w, h = W * AA, H * AA
    x = ((np.arange(w) + 0.5) / w - 0.5) * WIDE
    y = (1 - (np.arange(h) + 0.5) / h) * HIGH
    p = np.stack([*np.meshgrid(x, y), np.full((h, w), 0.75)], -1)
    field = lambda q: np.min([d for d, _ in shapes(q)], 0)
    alive = np.ones((h, w), bool)
    hit = np.zeros((h, w), bool)
    for _ in range(46):
        q = p[alive]
        if not len(q):
            break
        d = field(q)
        q[..., 2] -= np.maximum(d, 0.0008) * 0.8
        p[alive] = q
        done = d < 0.0012
        gone = q[..., 2] < -0.45
        at = np.argwhere(alive)
        hit[tuple(at[done].T)] = True
        alive[tuple(at[done | gone].T)] = False
    a = hit
    rgb = np.zeros((h, w, 3))
    lean = np.zeros((h, w, 2))
    q = p[a]
    e = 0.0025
    n3 = np.stack([field(q + np.eye(3)[k] * e) - field(q - np.eye(3)[k] * e) for k in range(3)], -1)
    n3 /= np.linalg.norm(n3, axis=-1, keepdims=True) + 1e-9
    parts = shapes(q)
    stuff = np.array([k for _, k in parts])[np.argmin([d for d, _ in parts], 0)]
    # folds of the cloth
    cloth = np.isin(stuff, (SHIRT, LEGS))
    s = rng.uniform(0, 9, 3)
    fold = np.sin(q[..., 1] * 38 + 5 * np.sin(q[..., 0] * 17 + s[0]) + s[1]) * np.sin(q[..., 0] * 21 + q[..., 1] * 9 + s[2])
    n3[..., 1] += 0.2 * fold * cloth
    n3[..., 0] += 0.12 * np.cos(q[..., 1] * 31 + q[..., 0] * 40 + s[1]) * cloth
    n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
    # how open to the sky and the front
    shade = np.ones(len(q))
    for r in (0.03, 0.07, 0.15):
        for way in (n3, n3 * 0.5 + [0, 0.8, 0.3]):
            shade -= 0.085 / (r / 0.05) ** 0.2 * np.clip((r - field(q + way * r)) / r, 0, 1)
    shade = np.clip(shade, 0.3, 1) * (0.55 + 0.45 * np.clip((q[..., 1] - 0.2) / 0.6, 0, 1))
    rgb[a] = paint(q, stuff) * shade[..., None]
    lean[a] = n3[..., :2]
    k = a.astype(float)
    small = lambda v: v.reshape(H, AA, W, AA, -1).mean((1, 3))
    cover = small(k[..., None])
    safe = np.maximum(cover, 1e-6)
    return small(rgb * k[..., None]) / safe, small(lean * k[..., None]) / safe, cover


def spill(v, cover):
    """colours run on outside the edge, so that no dark rim shows there"""
    out = v * (cover > 0.02)
    w = (cover > 0.02).astype(float)
    for _ in range(10):
        a = sum(np.roll(out * w, s, ax) for s in (-1, 1) for ax in (0, 1))
        b = sum(np.roll(w, s, ax) for s in (-1, 1) for ax in (0, 1))
        new = (w < 0.5) & (b > 0)
        out = np.where(new, a / np.maximum(b, 1e-6), out)
        w = np.where(new, 1, w)
    return out


def webp(a, q):
    f = io.BytesIO()
    a = np.repeat(a, 3, -1) if a.shape[-1] == 1 else a
    Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8)).convert('RGB').save(f, 'webp', quality=q, method=6)
    return base64.b64encode(f.getvalue()).decode()


half = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def main():
    from concurrent.futures import ProcessPoolExecutor
    sheet = [np.zeros((ROWS * H, COLS * W, c)) for c in (3, 2, 1)]
    with Pool(3) as pool:
        everybody = pool.map(draw, range(COLS * ROWS))
    for n, got in enumerate(everybody):
        r, c = divmod(n, COLS)
        for s, g, blank in zip(sheet, got, (0, 0, 0)):
            g = g if s is sheet[2] else spill(g, got[2])
            s[r * H:(r + 1) * H, c * W:(c + 1) * W] = g
    rgb, lean, cover = sheet
    colour = np.maximum(rgb, 0) ** (1 / 2.2)
    out = {'size': [COLS * W, ROWS * H], 'grid': [COLS, ROWS], 'metres': [WIDE, HIGH], 'colour': webp(colour, 72), 'cover': webp(cover, 30), 'east': webp(half(lean[..., :1]) * 0.5 + 0.5, 50), 'north': webp(half(lean[..., 1:]) * 0.5 + 0.5, 50)}
    with open(OUT, 'w') as f:
        f.write(f'// People on the stands, made by tools/bake/people.py; do not edit.\nexport default {json.dumps(out)};\n')
    print({k: len(v) // 1024 for k, v in out.items() if isinstance(v, str)}, 'KB', os.path.getsize(OUT) // 1024)
    if len(sys.argv) > 1:
        light = np.clip(0.55 + 0.6 * (lean[..., :1] * 0.4 + lean[..., 1:] * 0.6), 0.2, 1.4)
        Image.fromarray(np.clip(((rgb * light) ** (1 / 2.2) * cover + 0.35 * (1 - cover)) * 255, 0, 255).astype(np.uint8)).save(sys.argv[1])


if __name__ == '__main__':
    main()
