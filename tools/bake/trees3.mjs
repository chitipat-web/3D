// The trees that stand near the road, in the round: limbs, and tufts of leaves
// that turn to the camera one by one. Grown as those in the pictures are, by
// trees.mjs, and lit the same way, so that one can take the place of the other:
//   node tools/bake/trees3.mjs <out folder>
// writes trees3.json (limbs and tufts) and trees3.bin (two pictures of a tuft
// for every kind: what it covers, its colour, and the sun from four sides).
import fs from 'node:fs';
import path from 'node:path';
import { KINDS, draw, grown, photo, random32 } from './trees.mjs';

const { PI, atan2, cos, floor, hypot, max, min, round, sin, sqrt, exp } = Math;
const TUFT = 256; // pixels of a tuft, square
// tufts outside and within; the thinnest limb worth drawing, m; how much larger than its leaves a tuft is
const PLAN = { oak: [200, 16, 0.062, 1.42], lime: [190, 16, 0.058, 1.42], poplar: [130, 12, 0.055, 1.42], spruce: [180, 8, 0.05, 1.4], pine: [90, 4, 0.042, 1.45], birch: [150, 8, 0.036, 1.4], bush: [34, 4, 0.02, 1.24], hedge: [34, 4, 0.02, 1.24] };
const THICK = { pine: 4, birch: 5, spruce: 4 }; // tufts laid over one another for a picture, else 7
const SPRAYS = { pine: 9, birch: 8, spruce: 9 }; // twigs that stick out of it, else 11
const SUNS = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([x, z]) => [x * cos(0.56), sin(0.56), z * cos(0.56)]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// how deep under the outermost leaves a place lies, as seen along w
function depths(tree, w, big, y1, N = 420) {
  const l = hypot(w[0], w[2]);
  const u = l > 0.01 ? [w[2] / l, 0, -w[0] / l] : [1, 0, 0];
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const m = draw(tree, [u, v, w], big, [N, N], [0, v[1] * y1 * 0.5]);
  return (p, spread = 0) => {
    const [x, y, d] = [m.px(dot(p, u)), m.py(dot(p, v)), dot(p, w)];
    let s = 0;
    const R = spread * m.scale;
    for (let k = 0; k < (spread ? 9 : 1); k++) {
      const r = R * sqrt(k / 9);
      const gx = min(N - 1, max(0, floor(x + cos(k * 2.4) * r)));
      const gy = min(N - 1, max(0, floor(y + sin(k * 2.4) * r)));
      s += exp(-max(0, m.z[gy * N + gx] - d) * 0.95);
    }
    return s / (spread ? 9 : 1); // light that gets there
  };
}

// n middles among places, evenly over them, and which belongs to which
function gather(places, n, rnd) {
  const mid = [places[floor(rnd() * places.length)].slice(0, 3)];
  const d = new Float64Array(places.length).fill(1e9);
  while (mid.length < n) {
    const m = mid.at(-1);
    let [far, best] = [-1, 0];
    places.forEach((p, i) => { d[i] = min(d[i], hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])); if (d[i] > far) [far, best] = [d[i], i]; });
    mid.push(places[best].slice(0, 3));
  }
  let own = [];
  for (let pass = 0; pass < 7; pass++) {
    own = mid.map(() => []);
    for (const p of places) {
      let [far, best] = [1e9, 0];
      for (let k = 0; k < n; k++) { const q = (p[0] - mid[k][0]) ** 2 + (p[1] - mid[k][1]) ** 2 + (p[2] - mid[k][2]) ** 2; if (q < far) [far, best] = [q, k]; }
      own[best].push(p);
    }
    own.forEach((l, k) => { if (l.length) mid[k] = [0, 1, 2].map((q) => l.reduce((s, p) => s + p[q], 0) / l.length); });
  }
  return mid.map((m, k) => ({ m, own: own[k] })).filter((c) => c.own.length > 3);
}

// the thicker limbs as tubes, from the root outwards
function limbs(tree, least) {
  const key = (x, y, z) => `${round(x * 1e4)},${round(y * 1e4)},${round(z * 1e4)}`;
  const kids = new Map();
  for (const s of tree.wood) {
    if (max(s[6], s[7]) < least) continue;
    const k = key(s[0], s[1], s[2]);
    if (!kids.has(k)) kids.set(k, []);
    kids.get(k).push(s);
  }
  const out = { pos: [], nor: [], idx: [], r: [] };
  const tube = (line) => {
    // fewer rings where it runs straight
    const pts = [line[0]];
    let run = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      run += hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (i === line.length - 1 || run > 0.9 + b[3] * 4) { pts.push(b); run = 0; }
    }
    if (pts.length < 2) return;
    const sides = pts[0][3] > 0.11 ? 6 : pts[0][3] > 0.07 ? 4 : 3;
    const first = out.pos.length / 3;
    pts.forEach((p, i) => {
      const [a, b] = [pts[max(0, i - 1)], pts[min(pts.length - 1, i + 1)]];
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = hypot(...t) || 1;
      t = t.map((q) => q / l);
      let e = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const c = dot(e, t);
      e = e.map((q, k) => q - c * t[k]);
      const m = hypot(...e);
      e = e.map((q) => q / m);
      const f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
      for (let k = 0; k < sides; k++) {
        const w = (k / sides) * PI * 2;
        const n = e.map((q, j) => q * cos(w) + f[j] * sin(w));
        // the foot spreads
        const r = p[3] * (i === 0 && line[0][1] < 0.1 ? 1.35 : 1);
        out.pos.push(...n.map((q, j) => p[j] + q * r));
        out.nor.push(...n);
        out.r.push(p[3]);
        if (i) { const [o, u] = [first + (i - 1) * sides, first + i * sides]; const j = (k + 1) % sides; out.idx.push(o + k, u + k, o + j, o + j, u + k, u + j); }
      }
    });
  };
  const follow = (s) => {
    const line = [[s[0], s[1], s[2], s[6]], [s[3], s[4], s[5], s[7]]];
    for (;;) {
      const e = line.at(-1);
      const next = (kids.get(key(e[0], e[1], e[2])) || []).sort((a, b) => b[7] - a[7]);
      if (!next.length) break;
      line.push([next[0][3], next[0][4], next[0][5], next[0][7]]);
      for (const o of next.slice(1)) follow(o);
    }
    tube(line);
  };
  const ends = new Set(tree.wood.map((s) => key(s[3], s[4], s[5])));
  for (const s of tree.wood) if (max(s[6], s[7]) >= least && !ends.has(key(s[0], s[1], s[2]))) follow(s);
  return out;
}

const out = path.resolve(process.argv[2] || 'bake-out');
fs.mkdirSync(out, { recursive: true });
const planes = [];
const trees = {};
for (const kind of KINDS) {
  const rnd = random32(77 + KINDS.indexOf(kind));
  const tree = grown(kind);
  const [outside, within, least, grow] = PLAN[kind];
  const y1 = tree.leaf.reduce((s, l) => max(s, l[1]), 0);
  const wide = tree.leaf.reduce((s, l) => max(s, Math.abs(l[0]), Math.abs(l[2])), 0) * 2 + 0.2;
  const big = hypot(wide, y1) * 1.05;
  const views = [...SUNS, ...[[0, 1], [-1, 0], [1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, z]) => [x * 0.98, 0.17, z * 0.98])].map((w) => depths(tree, w, big, y1));
  const top = depths(tree, [0.02, 0.9998, 0], big, y1);
  const some = tree.leaf.filter(() => rnd() < min(1, 26000 / tree.leaf.length));
  const seen = some.map((l) => max(...views.map((f) => f(l))));
  const shell = some.filter((_, i) => seen[i] > 0.62);
  const core = some.filter((_, i) => seen[i] <= 0.5);
  const tufts = [...gather(shell, outside, rnd).map((c) => ({ ...c, skin: true })), ...(core.length > 60 ? gather(core, within, rnd) : [])].map(({ m, own, skin }) => {
    const far = own.map((p) => hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])).sort((a, b) => a - b);
    const r = max(0.1, far[floor(far.length * 0.9)]) * grow;
    // the light that reaches it past the other tufts
    const lit = SUNS.map((w, q) => views[q](m.map((c, k) => c + w[k] * r * 0.55), r * 0.6));
    return { m, r, lit, sky: top(m.map((c, k) => c + [0, r * 0.5, 0][k]), r), skin, cell: rnd() < 0.5 ? 0 : 1, roll: (rnd() - 0.5) * 1.9 };
  });
  // two of them have their picture taken: one from the side, one from higher up
  const skins = tufts.filter((t) => t.skin);
  const size = 2 * skins.reduce((s, t) => s + t.r, 0) / skins.length;
  const picks = [0.45, 0.72].map((h) => skins.reduce((a, b) => (Math.abs(b.m[1] / y1 - h) - hypot(b.m[0], b.m[2]) * 0.1 < Math.abs(a.m[1] / y1 - h) - hypot(a.m[0], a.m[2]) * 0.1 ? b : a)));
  for (const pick of picks) {
    const R = size / 2;
    const bit = { wood: [], leaf: [], rust: 0, pale: false };
    // one in front, and what is left thin filled up with others
    const more = skins.filter((t) => t !== pick).sort((a, b) => Math.abs(a.m[1] - pick.m[1]) - Math.abs(b.m[1] - pick.m[1])).slice(0, (THICK[kind] ?? 7) - 1);
    // a tuft is a handful of twigs in all directions, with leaves along them and air between
    const length = SPRAYS[kind] ?? 11;
    const turned = rnd() * 6.283;
    const twigs = Array.from({ length }, (_, i) => {
      const y = 1 - ((i + 0.5) / length) * 2;
      const a = turned + i * 2.39996 + rnd() * 0.9;
      const s = sqrt(1 - y * y);
      const long = 0.62 + 0.36 * rnd();
      return [cos(a) * s * long, (y * 0.92 + 0.06) * long, sin(a) * s * long, 0.17 + 0.1 * rnd()];
    });
    for (const { m } of [pick, ...more]) {
    const yaw = atan2(m[0], m[2]);
    const [c, s] = [cos(yaw), sin(yaw)];
    const turn = (x, y, z) => [x * c - z * s, y, x * s + z * c];
    for (const l of tree.leaf) {
      const p = turn(l[0] - m[0], l[1] - m[1], l[2] - m[2]);
      const d = hypot(p[0], p[1] * 1.12, p[2]) / R;
      if (d > 0.95) continue;
      // how far from the nearest twig
      const off = min(...twigs.map(([x, y, z, wide]) => {
        const t = max(0.08, min(1, ((p[0] * x + p[1] * y + p[2] * z) / R) / (x * x + y * y + z * z)));
        return hypot(p[0] / R - x * t, p[1] / R - y * t, p[2] / R - z * t) / (wide * (1.15 - 0.5 * t));
      }));
      if (off > 0.75 + rnd() * 0.5) continue;
      const q = 0.86; // of its size: seen from closer by than in the other pictures
      bit.leaf.push([p[0], p[1] + R, p[2], ...turn(l[3], l[4], l[5]).map((v) => v * q), ...turn(l[6], l[7], l[8]).map((v) => v * q), l[9], l[10], l[11]]);
    }
    for (const w of tree.wood) {
      const [a, b] = [turn(w[0] - m[0], w[1] - m[1], w[2] - m[2]), turn(w[3] - m[0], w[4] - m[1], w[5] - m[2])];
      if (max(hypot(...a), hypot(...b)) > R * 0.8 || w[6] > 0.02) continue;
      bit.wood.push([a[0], a[1] + R, a[2], b[0], b[1] + R, b[2], w[6] * 0.7, w[7] * 0.7, w[8]]);
    }
    }
    // its own twigs instead of pieces of the tree's
    bit.wood.length = 0;
    for (const [x, y, z] of twigs) for (let i = 0; i < 4; i++) {
      const [a, b] = [i / 4, (i + 1) / 4].map((t) => [x * t * R, y * t * R + R - (1 - t) * t * R * 0.16, z * t * R]);
      bit.wood.push([...a, ...b, 0.013 * (1 - i * 0.2), 0.013 * (0.8 - i * 0.2), 0.8]);
    }
    const p = photo(bit, [TUFT, TUFT], size, 2.6);
    // as light as the pictures of whole trees are, on the whole
    p.lit.forEach((l, q) => l.forEach((v, k) => { l[k] = min(1, (v * [0.62, 0.44, 0.44, 0.4][q]) / p.light[q]); }));
    const b = Buffer.alloc(TUFT * TUFT * 8);
    const put = (q, f) => { for (let k = 0; k < TUFT * TUFT; k++) b[q * TUFT * TUFT + k] = max(0, min(255, round(f(k) * 255))); };
    put(0, (k) => p.cover[k]);
    for (let q = 0; q < 3; q++) put(1 + q, (k) => sqrt(p.col[k * 3 + q]));
    p.lit.forEach((l, q) => put(4 + q, (k) => l[k]));
    planes.push(b);
    var light = p.light;
    var full = p.cover.reduce((a, v) => a + v, 0) / TUFT / TUFT;
  }
  const wood = kind === 'bush' || kind === 'hedge' ? { pos: [], nor: [], idx: [], r: [] } : limbs(tree, least);
  const bark = tree.pale ? 2 : tree.rust ? 1 : 0;
  const mm = (a) => a.map((v) => round(v * 1000));
  trees[kind] = {
    high: +(max(y1 + 0.15, (wide * 512) / 384)).toFixed(2), bark, rust: tree.rust || 0,
    wood: mm(wood.pos), turn: wood.nor.map((v) => round(v * 100)), index: wood.idx, thick: mm(wood.r),
    tufts: tufts.flatMap((t) => [...mm(t.m), round(t.r * 1000), round(t.roll * 100), t.cell, ...t.lit.map((v) => round(v * 255)), round(t.sky * 255)]),
  };
  console.log(kind, 'high', y1.toFixed(1), 'tufts', tufts.length, 'about', (size / 2).toFixed(2), 'm; triangles', tufts.length * 2 + wood.idx.length / 3, 'light', light.join(' '), 'full', full.toFixed(2), 'mean lit', SUNS.map((_, q) => (skins.reduce((s, t) => s + t.lit[q], 0) / skins.length).toFixed(2)).join(' '));
}
fs.writeFileSync(path.join(out, 'trees3.bin'), Buffer.concat(planes));
fs.writeFileSync(path.join(out, 'trees3.json'), JSON.stringify(trees));
