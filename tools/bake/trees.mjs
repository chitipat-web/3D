// Grows the trees of the circuit, leaf by leaf, and takes their pictures:
//   node tools/bake/trees.mjs <out folder>
// writes for each tree what covers the background, its colour, and how much
// sunlight reaches it from the front, the left, the right and from behind.
// tools/bake/pack.mjs then puts them together for the page.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

export const CELL = [384, 512]; // pixels of one picture; a tree fills its height
const SS = 3; // drawn this much larger first
export const KINDS = ['oak', 'lime', 'poplar', 'spruce', 'pine', 'birch', 'bush', 'hedge'];

const { PI, cos, sin, sqrt, abs, min, max, hypot, floor, exp, random } = Math;
export function random32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- growing
export class Tree {
  constructor(seed) {
    this.rnd = random32(seed);
    this.wood = []; // [x0,y0,z0, x1,y1,z1, r0,r1, shade]
    this.leaf = []; // [x,y,z, ux,uy,uz, vx,vy,vz, r,g,b] half axes, colour
  }

  span(a, b) { return a + this.rnd() * (b - a); }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.2; }
  ball() {
    for (;;) {
      const p = [this.span(-1, 1), this.span(-1, 1), this.span(-1, 1)];
      if (hypot(...p) <= 1) return p;
    }
  }

  // a leaf at p with a random turn; flat: how much it lies level
  addLeaf(p, long, wide, col, flat = 0.4, along = null) {
    let d = along || this.ball();
    let l = hypot(...d) || 1;
    d = d.map((v) => v / l);
    // side: across it, tending to level
    let q = this.ball();
    q[1] *= 1 - flat;
    const dot = q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
    q = q.map((v, i) => v - dot * d[i]);
    l = hypot(...q) || 1;
    q = q.map((v) => v / l);
    const s = this.span(0.75, 1.2);
    this.leaf.push([...p, d[0] * long * s, d[1] * long * s, d[2] * long * s, q[0] * wide * s, q[1] * wide * s, q[2] * wide * s, ...col]);
  }

  // Branches that grow towards places wanting leaves (space colonisation).
  // lobes: [x, y, z, radius x, radius y, wants]
  grow({ lobes, trunk = 2, step = 0.2, reach = 3.2, kill = 0.42, tip = 0.011, lean = 0 }) {
    const want = [];
    for (const [x, y, z, rx, ry, n] of lobes) for (let k = 0; k < n; k++) {
      const b = this.ball();
      const f = 0.55 + 0.45 * hypot(...b); // more of them near the outside
      want.push([x + b[0] * rx * f, y + b[1] * ry * f, z + b[2] * rx * f]);
    }
    const node = [[0, -0.1, 0]];
    const parent = [-1];
    for (let y = step; y < trunk; y += step) {
      node.push([lean * y + this.gauss() * 0.02, y, this.gauss() * 0.02]);
      parent.push(node.length - 2);
    }
    const near = want.map(() => -1);
    const dist = want.map(() => 1e9);
    let fresh = 0;
    for (let it = 0; it < 260; it++) {
      for (let a = 0; a < want.length; a++) {
        if (dist[a] < 0) continue;
        const [x, y, z] = want[a];
        for (let i = fresh; i < node.length; i++) {
          const d = hypot(node[i][0] - x, node[i][1] - y, node[i][2] - z);
          if (d < dist[a]) { dist[a] = d; near[a] = i; }
        }
        if (dist[a] < kill) dist[a] = -1;
      }
      const pull = new Map();
      for (let a = 0; a < want.length; a++) {
        if (dist[a] < 0 || dist[a] > (it < 30 ? 9 : reach)) continue;
        const i = near[a];
        const v = pull.get(i) || [0, 0, 0];
        for (let k = 0; k < 3; k++) v[k] += (want[a][k] - node[i][k]) / dist[a];
        pull.set(i, v);
      }
      fresh = node.length;
      for (const [i, v] of pull) {
        const l = hypot(...v) || 1;
        const p = node[i].map((c, k) => c + step * (v[k] / l + this.gauss() * 0.22));
        node.push(p);
        parent.push(i);
      }
      if (node.length === fresh || node.length > 14000) break;
    }
    // as thick as what they carry
    const r = new Float64Array(node.length);
    const kids = new Int32Array(node.length);
    for (let i = node.length - 1; i > 0; i--) {
      if (!kids[i]) r[i] = tip ** 2.4;
      r[parent[i]] += r[i];
      kids[parent[i]]++;
    }
    for (let i = 0; i < node.length; i++) r[i] **= 1 / 2.4;
    for (let i = 1; i < node.length; i++) this.wood.push([...node[parent[i]], ...node[i], r[parent[i]] * (parent[i] < 3 ? 1.25 : 1), r[i], this.span(0.85, 1.1)]);
    return { node, parent, r, kids };
  }

  dress({ node, r }, { thin = 0.032, each = 12, spread = 0.2, long = 0.085, wide = 0.052, col, vary = 0.16, flat = 0.4, droop = 0 }) {
    for (let i = 0; i < node.length; i++) {
      if (r[i] > thin) continue;
      const v = 1 + this.gauss() * vary * 0.7;
      const warm = this.gauss() * vary;
      for (let k = 0; k < each; k++) {
        const w = v * this.span(0.85, 1.15);
        const p = [0, 1, 2].map((q) => node[i][q] + this.gauss() * spread);
        p[1] -= this.rnd() * droop;
        this.addLeaf(p, long, wide, [col[0] * w * (1 + warm), col[1] * w, col[2] * w * (1 - warm * 0.5)], flat);
      }
    }
  }
}

function crown(t, { n, y, rx, ry, size, want, shell = 0.72, squash = 0.8 }) {
  const lobes = [];
  for (let k = 0; k < n; k++) {
    // evenly over a ball, then pushed out to its shell
    const u = 1 - (2 * (k + 0.5)) / n;
    const a = k * 2.39996 + t.span(-0.3, 0.3);
    const s = sqrt(1 - u * u);
    const f = shell * t.span(0.82, 1.12);
    const r = size * t.span(0.72, 1.2);
    lobes.push([cos(a) * s * rx * f, y + u * ry * f, sin(a) * s * rx * f, r, r * squash, floor(want / n)]);
  }
  lobes.push([0, y, 0, rx * 0.5, ry * 0.5, floor(want / 8)]);
  return lobes;
}

const srgb = (r, g, b) => [r, g, b].map((v) => (v / 255) ** 2.2);
export const make = {
  oak(t) {
    // heavy lobes with gaps between them, on limbs that part low down
    const g = t.grow({ lobes: crown(t, { n: 15, y: 5.5, rx: 4, ry: 3.7, size: 1.55, want: 5200, shell: 0.8, squash: 0.68 }), trunk: 1.3, step: 0.17, kill: 0.36 });
    t.dress(g, { each: 30, col: srgb(72, 88, 42), spread: 0.17, long: 0.062, wide: 0.038, thin: 0.026 });
  },
  lime(t) {
    const g = t.grow({ lobes: crown(t, { n: 21, y: 5.6, rx: 3, ry: 4.4, size: 1.25, want: 5200, shell: 0.8, squash: 0.74 }), trunk: 1.1, step: 0.17, kill: 0.36 });
    t.dress(g, { each: 28, col: srgb(80, 98, 44), spread: 0.17, long: 0.058, wide: 0.042, thin: 0.026 });
  },
  poplar(t) {
    const lobes = [];
    for (let k = 0; k < 34; k++) {
      const f = k / 33;
      const w = 1.5 * sin(PI * min(1, 0.1 + f * 0.93)) ** 0.75 + 0.12;
      const a = k * 2.4;
      lobes.push([cos(a) * w * 0.55, 0.9 + f * 12, sin(a) * w * 0.55, 0.4 + w * 0.4, 0.85, 150]);
    }
    const g = t.grow({ lobes, trunk: 0.8, kill: 0.32, step: 0.17 });
    t.dress(g, { each: 26, col: srgb(74, 92, 48), spread: 0.15, long: 0.055, wide: 0.042, thin: 0.026 });
  },
  birch(t) {
    const g = t.grow({ lobes: crown(t, { n: 18, y: 6, rx: 2.4, ry: 4.4, size: 1, want: 3600, squash: 0.9, shell: 0.8 }), trunk: 1.9, lean: 0.03, step: 0.17, kill: 0.34 });
    t.dress(g, { each: 22, col: srgb(88, 104, 50), spread: 0.2, long: 0.048, wide: 0.034, droop: 0.55, thin: 0.024 });
    t.pale = true;
  },
  spruce(t) {
    const H = 12;
    t.wood.push([0, -0.1, 0, 0, H * 1.03, 0, 0.17, 0.012, 1]);
    for (let y = 0.45; y < H; ) {
      const f = 1 - y / H;
      const long = 2.5 * f ** 0.9 * t.span(0.82, 1.1) + 0.05;
      const n = 6 + floor(t.rnd() * 3);
      const a0 = t.rnd() * 7;
      for (let k = 0; k < n; k++) t.bough(y + t.span(-0.16, 0.16), a0 + (k / n) * PI * 2 + t.span(-0.35, 0.35), long * t.span(0.62, 1.14), 0.75 * f + 0.1, 0.42);
      y += 0.17 + 0.17 * f;
    }
  },
  pine(t) {
    // bare below, a broad ragged crown of tufts above
    const H = 11.5;
    const lobes = [];
    for (let k = 0; k < 15; k++) {
      const f = k / 14;
      const w = 2.5 * (1 - (2 * abs(f - 0.42)) ** 2.2 * 0.72);
      const a = k * 2.4 + t.span(-0.4, 0.4);
      lobes.push([cos(a) * w * 0.78, 5 + f * 6.1, sin(a) * w * 0.78, 0.55 + w * 0.32, 0.42, 230]);
    }
    const g = t.grow({ lobes, trunk: 4.6, kill: 0.34, step: 0.17, lean: 0.02 });
    for (let i = 0; i < g.node.length; i++) if (g.r[i] < 0.02) {
      const v = 1 + t.gauss() * 0.14;
      for (let k = 0; k < 30; k++) {
        const b = t.ball();
        b[1] = b[1] * 0.7 + 0.45;
        const w = v * t.span(0.8, 1.2);
        t.addLeaf(g.node[i].map((c, q) => c + b[q] * 0.13 + t.gauss() * 0.05), 0.085, 0.0095, srgb(70, 90, 54).map((c) => c * w), 0.1, b);
      }
    }
    t.rust = 4;
  },
  bush(t) {
    const g = t.grow({ lobes: crown(t, { n: 14, y: 0.75, rx: 1.5, ry: 0.85, size: 0.62, want: 2900 }).map((l) => (l[1] = max(0.32, l[1]), l)), trunk: 0.12, step: 0.1, kill: 0.18, reach: 2 });
    t.dress(g, { each: 22, col: srgb(76, 92, 44), spread: 0.09, long: 0.034, wide: 0.021, thin: 0.03 });
  },
  hedge(t) {
    const g = t.grow({ lobes: crown(t, { n: 17, y: 0.5, rx: 1.9, ry: 0.6, size: 0.5, want: 3000 }).map((l) => (l[1] = max(0.25, l[1]), l)), trunk: 0.1, step: 0.1, kill: 0.18, reach: 2 });
    t.dress(g, { each: 20, col: srgb(82, 94, 46), spread: 0.1, long: 0.036, wide: 0.017, thin: 0.03 });
  },
};
// a conifer's branch: hangs, turns up at its end, and carries twigs of needles
Tree.prototype.bough = function (y, a, long, sag, up) {
  const [dx, dz] = [cos(a), sin(a)];
  const at = (s) => [dx * s * long, y - sag * long * 0.55 * s + up * long * 0.42 * s * s, dz * s * long];
  const col = srgb(50, 70, 44);
  let p = at(0);
  const parts = max(3, floor(long / 0.16));
  for (let i = 1; i <= parts; i++) {
    const s = i / parts;
    const q = at(s);
    this.wood.push([...p, ...q, 0.035 * (1 - s) + 0.008, 0.035 * (1 - s) + 0.006, 0.8]);
    p = q;
    if (s < 0.12) continue;
    const w = 0.46 * long * (1 - s) ** 0.75 * 0.62 + 0.14;
    for (const side of [-1, 1]) {
      const v = this.span(0.75, 1.2);
      const l = w * this.span(0.7, 1.15);
      // twig: out and a little forward, drooping
      const d = [(-dz * side * 0.82 + dx * 0.55), this.span(-0.62, -0.08), (dx * side * 0.82 + dz * 0.55)];
      const e = q.map((c, k) => c + d[k] * l);
      this.wood.push([...q, ...e, 0.01, 0.004, 0.8]);
      const n = floor(l / 0.0085);
      for (let k = 0; k < n; k++) {
        const f = this.rnd();
        const b = this.ball();
        const along = [d[0] + b[0] * 1.1, d[1] + b[1] * 1.1 + 0.1, d[2] + b[2] * 1.1];
        const g = v * this.span(0.8, 1.2) * (0.86 + 0.3 * f);
        this.addLeaf(q.map((c, j) => c + d[j] * l * f + along[j] * 0.035 - (j === 1 ? this.rnd() * 0.12 : 0)), 0.052, 0.012, [col[0] * g, col[1] * g, col[2] * g], 0.2, along);
      }
    }
  }
};

// ---------------------------------------------------------------- drawing
// Straight down -w with u to the right and v up. Keeps the nearest thing.
export function draw(tree, [u, v, w], size, [W, H], [cu, cv]) {
  const z = new Float32Array(W * H).fill(-1e9);
  const id = new Int32Array(W * H).fill(-1);
  const scale = H / size;
  const px = (a) => (a - cu) * scale + W / 2;
  const py = (a) => H / 2 - (a - cv) * scale;
  const dot = (a, b, o = 0) => a[o] * b[0] + a[o + 1] * b[1] + a[o + 2] * b[2];
  const L = tree.leaf;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    const x = px(dot(l, u));
    const y = py(dot(l, v));
    const d = dot(l, w);
    const ax = dot(l, u, 3) * scale;
    const ay = -dot(l, v, 3) * scale;
    const bx = dot(l, u, 6) * scale;
    const by = -dot(l, v, 6) * scale;
    const ad = dot(l, w, 3);
    const bd = dot(l, w, 6);
    let det = ax * by - ay * bx;
    if (abs(det) < 0.05) det = det < 0 ? -0.05 : 0.05;
    const ex = max(0.5, abs(ax) + abs(bx));
    const ey = max(0.5, abs(ay) + abs(by));
    const x1 = min(W - 1, floor(x + ex));
    const y1 = min(H - 1, floor(y + ey));
    for (let Y = max(0, floor(y - ey)); Y <= y1; Y++) for (let X = max(0, floor(x - ex)); X <= x1; X++) {
      const qx = X + 0.5 - x;
      const qy = Y + 0.5 - y;
      const a = (qx * by - qy * bx) / det;
      const b = (ax * qy - ay * qx) / det;
      const e = 1 - a * a;
      if (e < 0 || b * b > e * e) continue;
      const D = d + a * ad + b * bd;
      const k = Y * W + X;
      if (D > z[k]) { z[k] = D; id[k] = i; }
    }
  }
  tree.wood.forEach((s, i) => {
    const [x0, y0, d0] = [px(dot(s, u)), py(dot(s, v)), dot(s, w)];
    const [x1, y1, d1] = [px(dot(s, u, 3)), py(dot(s, v, 3)), dot(s, w, 3)];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const q = dx * dx + dy * dy + 1e-9;
    const R = max(s[6], s[7]) * scale + 1;
    for (let Y = max(0, floor(min(y0, y1) - R)); Y <= min(H - 1, max(y0, y1) + R); Y++) for (let X = max(0, floor(min(x0, x1) - R)); X <= min(W - 1, max(x0, x1) + R); X++) {
      const t = max(0, min(1, ((X + 0.5 - x0) * dx + (Y + 0.5 - y0) * dy) / q));
      const r = (s[6] + (s[7] - s[6]) * t);
      const off = hypot(X + 0.5 - x0 - t * dx, Y + 0.5 - y0 - t * dy) / scale;
      if (off > max(r, 0.35 / scale)) continue;
      const D = d0 + (d1 - d0) * t + sqrt(max(0, r * r - off * off));
      const k = Y * W + X;
      if (D > z[k]) { z[k] = D; id[k] = -2 - i; }
    }
  });
  return { z, id, px, py, W, H, scale };
}

export function grown(kind) {
  const tree = new Tree(1000 + KINDS.indexOf(kind) * 77);
  make[kind](tree);
  return tree;
}

const picture = (kind) => ({ kind, ...photo(grown(kind)) });
// what is seen of it from the front, `whole` metres of it if that is given;
// dim: how fast light fades on its way through the leaves, by the metre
export function photo(tree, [cw, ch] = CELL, whole = 0, dim = 0.95) {
  // its extent, from the front
  let [x0, x1, y1] = [0, 0, 0];
  for (const l of tree.leaf) {
    x0 = min(x0, l[0]);
    x1 = max(x1, l[0]);
    y1 = max(y1, l[1]);
  }
  const wide = 2 * max(-x0, x1) + 0.2;
  const size = whole || max(y1 + 0.15, (wide * ch) / cw); // metres over the height of the picture
  const [W, H] = [cw * SS, ch * SS];
  const eye = draw(tree, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size, [W, H], [0, size / 2]);
  // the sun a third of the way up, from four sides
  const el = 0.56;
  const suns = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([x, z]) => [x * cos(el), sin(el), z * cos(el)]);
  const N = 1100;
  const big = hypot(wide, y1) * 1.05;
  const maps = suns.map((w) => {
    const l = hypot(w[0], w[2]);
    const u = [w[2] / l, 0, -w[0] / l];
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    return { u, v, w, m: draw(tree, [u, v, w], big, [N, N], [0, v[1] * y1 * 0.5]) };
  });
  const cover = new Float32Array(cw * ch);
  const col = new Float32Array(cw * ch * 3);
  const lit = suns.map(() => new Float32Array(cw * ch));
  const rnd = random32(5);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const k = Y * W + X;
    const i = eye.id[k];
    if (i === -1) continue;
    const c = floor(Y / SS) * cw + floor(X / SS);
    cover[c]++;
    const p = [(X + 0.5 - W / 2) / eye.scale, size / 2 - (Y + 0.5 - H / 2) / eye.scale, eye.z[k]];
    let n;
    let a;
    const leaf = i >= 0;
    if (leaf) {
      const l = tree.leaf[i];
      a = [l[9], l[10], l[11]];
      n = [l[4] * l[8] - l[5] * l[7], l[5] * l[6] - l[3] * l[8], l[3] * l[7] - l[4] * l[6]];
    } else {
      const s = tree.wood[-2 - i];
      const f = s[8] * (0.8 + 0.4 * rnd());
      a = tree.rust && p[1] > tree.rust && s[6] > 0.03 ? [0.21 * f, 0.105 * f, 0.055 * f] : tree.pale && s[6] > 0.05 ? (rnd() < 0.16 ? [0.05, 0.05, 0.05] : [0.55 * f, 0.54 * f, 0.5 * f]) : [0.115 * f, 0.09 * f, 0.068 * f];
      const t = ((p[0] - s[0]) * (s[3] - s[0]) + (p[1] - s[1]) * (s[4] - s[1])) / ((s[3] - s[0]) ** 2 + (s[4] - s[1]) ** 2 + 1e-9);
      n = [p[0] - s[0] - t * (s[3] - s[0]), p[1] - s[1] - t * (s[4] - s[1]), max(0.002, p[2] - s[2] - t * (s[5] - s[2]))];
    }
    const nl = hypot(...n) || 1;
    if (n[2] < 0) n = n.map((q) => -q);
    for (let q = 0; q < 3; q++) col[c * 3 + q] += a[q];
    maps.forEach(({ u, v, w, m }, q) => {
      const face = (n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) / nl;
      // through a leaf comes a little more than half of what it throws back
      const on = leaf ? (face > 0 ? 0.28 + 0.72 * face : 0.2 + 0.52 * -face) : max(0, face);
      let s = 0;
      const [mx, my, md] = [m.px(p[0] * u[0] + p[1] * u[1] + p[2] * u[2]), m.py(p[0] * v[0] + p[1] * v[1] + p[2] * v[2]), p[0] * w[0] + p[1] * w[1] + p[2] * w[2]];
      for (let e = 0; e < 3; e++) {
        const gx = min(N - 1, max(0, floor(mx + (rnd() - 0.5) * 7)));
        const gy = min(N - 1, max(0, floor(my + (rnd() - 0.5) * 7)));
        // light gets some way into the leaves
        s += exp(-max(0, m.z[gy * N + gx] - md - 0.06) * dim);
      }
      lit[q][c] += (on * s) / 3;
    });
  }
  for (let c = 0; c < cw * ch; c++) if (cover[c]) {
    for (let q = 0; q < 3; q++) col[c * 3 + q] /= cover[c];
    for (const l of lit) l[c] /= cover[c];
    cover[c] /= SS * SS;
  }
  // past the edges the colours go on, so that nothing dark creeps in
  const [m, mc, ml] = [[], [0, 0, 0], [0, 0, 0, 0]];
  let sum = 0;
  for (let c = 0; c < cw * ch; c++) if (cover[c]) {
    sum++;
    for (let q = 0; q < 3; q++) mc[q] += col[c * 3 + q];
    lit.forEach((l, q) => (ml[q] += l[c]));
  }
  let edge = [];
  const known = Uint8Array.from(cover, (v) => (v > 0 ? 1 : 0));
  for (let pass = 0; pass < 10; pass++) {
    edge = [];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const c = y * cw + x;
      if (known[c]) continue;
      const r = [0, 0, 0, 0, 0, 0, 0];
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const [X, Y] = [x + dx, y + dy];
        if (X < 0 || Y < 0 || X >= cw || Y >= ch || !known[Y * cw + X]) continue;
        const e = Y * cw + X;
        n++;
        for (let q = 0; q < 3; q++) r[q] += col[e * 3 + q];
        for (let q = 0; q < 4; q++) r[3 + q] += lit[q][e];
      }
      if (n) edge.push([c, r.map((v) => v / n)]);
    }
    for (const [c, r] of edge) {
      known[c] = 1;
      for (let q = 0; q < 3; q++) col[c * 3 + q] = r[q];
      for (let q = 0; q < 4; q++) lit[q][c] = r[3 + q];
    }
  }
  for (let c = 0; c < cw * ch; c++) if (!known[c]) {
    for (let q = 0; q < 3; q++) col[c * 3 + q] = mc[q] / sum;
    for (let q = 0; q < 4; q++) lit[q][c] = ml[q] / sum;
  }
  return { size, leaves: tree.leaf.length, wood: tree.wood.length, light: ml.map((v) => +(v / sum).toFixed(3)), cover, col, lit };
}

if (!isMainThread && workerData?.trees) {
  for (const kind of workerData.trees) parentPort.postMessage(picture(kind));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || 'bake-out');
  fs.mkdirSync(out, { recursive: true });
  const only = process.argv[3]?.split(',') || KINDS;
  const n = min(os.availableParallelism(), only.length, 4);
  const [cw, ch] = CELL;
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { trees: only.filter((_, i) => i % n === k) } });
    w.on('message', ({ kind, size, leaves, wood, light, cover, col, lit }) => {
      // seven planes of bytes: cover, red, green, blue (square roots), light from four sides
      const b = Buffer.alloc(cw * ch * 8);
      const put = (p, f) => { for (let c = 0; c < cw * ch; c++) b[p * cw * ch + c] = max(0, min(255, Math.round(f(c) * 255))); };
      put(0, (c) => cover[c]);
      for (let q = 0; q < 3; q++) put(1 + q, (c) => sqrt(col[c * 3 + q]));
      lit.forEach((l, q) => put(4 + q, (c) => l[c]));
      fs.writeFileSync(path.join(out, `tree-${kind}.bin`), b);
      console.log(kind, `${size.toFixed(1)} m, ${leaves} leaves, ${wood} pieces of wood, light`, light.join(' '));
    });
    w.on('error', no);
    w.on('exit', ok);
  })));
}
