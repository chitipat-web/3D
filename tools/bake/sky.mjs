// Fair-weather clouds over the circuit, marched through step by step:
//   node tools/bake/sky.mjs <out folder> [draft]
// writes how much sky they hide, what the sky gives them, and what the sun
// does, high and low. tools/bake/pack.mjs then puts them together for the page.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const draft = (isMainThread ? process.argv[3] : workerData?.draft) === 'draft' && 4;
export const SKY = [2048 / (draft || 1), 512 / (draft || 1)]; // once round, and from the horizon up
export const SUNS = [0.72, 0.3]; // how high the sun stands, radians: midday, evening
// height above the horizon of a row (0 at the bottom, 1 at the top)
export const lift = (v) => (Math.PI / 2) * (0.22 * v + 0.78 * v * v);

const { floor, min, max, exp, sin, cos, hypot, PI, sqrt, abs } = Math;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const remap = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);

const hash = (x, y, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 974711);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
};
// both repeat after n cells
function value(x, y, z, n, s) {
  const [X, Y, Z] = [floor(x), floor(y), floor(z)];
  const f = [x - X, y - Y, z - Z].map((t) => t * t * t * (t * (t * 6 - 15) + 10));
  const at = (i, j, k) => hash((X + i) % n, (Y + j) % n, (Z + k) % n, s);
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), f[0]), mix(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]),
    mix(mix(at(0, 0, 1), at(1, 0, 1), f[0]), mix(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]);
}
function cells(x, y, z, n, s) { // 1 at the middle of a cell, 0 far from any
  const [X, Y, Z] = [floor(x), floor(y), floor(z)];
  let best = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const [a, b, c] = [(X + i + n) % n, (Y + j + n) % n, (Z + k + n) % n];
    const dx = X + i + hash(a, b, c, s) - x;
    const dy = Y + j + hash(a, b, c, s + 1) - y;
    const dz = Z + k + hash(a, b, c, s + 2) - z;
    best = min(best, dx * dx + dy * dy + dz * dz);
  }
  return 1 - min(1, sqrt(best));
}
class Block { // a cube of noise that repeats
  constructor(n, f) {
    this.n = n;
    this.d = new Float32Array(n * n * n);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) this.d[i] = f(x / n, y / n, z / n);
  }

  at(x, y, z) { // 1 = once through it
    const { n, d } = this;
    const m = n - 1;
    x = (x - floor(x)) * n;
    y = (y - floor(y)) * n;
    z = (z - floor(z)) * n;
    const [X, Y, Z] = [x | 0, y | 0, z | 0];
    const [fx, fy, fz] = [x - X, y - Y, z - Z];
    const X1 = (X + 1) & m;
    const a = (Y & m) * n + (Z & m) * n * n;
    const b = ((Y + 1) & m) * n + (Z & m) * n * n;
    const c = (Y & m) * n + ((Z + 1) & m) * n * n;
    const e = ((Y + 1) & m) * n + ((Z + 1) & m) * n * n;
    const X0 = X & m;
    const p = d[a + X0] + (d[a + X1] - d[a + X0]) * fx;
    const q = d[b + X0] + (d[b + X1] - d[b + X0]) * fx;
    const r = d[c + X0] + (d[c + X1] - d[c + X0]) * fx;
    const s = d[e + X0] + (d[e + X1] - d[e + X0]) * fx;
    const u = p + (q - p) * fy;
    return u + (r + (s - r) * fy - u) * fz;
  }
}

function clouds() {
  const shape = new Block(64, (x, y, z) => {
    let p = 0;
    for (let o = 0, a = 0.52; o < 4; o++, a *= 0.5) p += a * value(x * (4 << o), y * (4 << o), z * (4 << o), 4 << o, 7 + o);
    const w = cells(x * 4, y * 4, z * 4, 4, 31) * 0.62 + cells(x * 8, y * 8, z * 8, 8, 41) * 0.25 + cells(x * 16, y * 16, z * 16, 16, 51) * 0.13;
    return clamp(remap(p, w - 1, 1, 0, 1)) * 0.55 + w * 0.45;
  });
  const fine = new Block(32, (x, y, z) => cells(x * 4, y * 4, z * 4, 4, 61) * 0.6 + cells(x * 8, y * 8, z * 8, 8, 71) * 0.28 + cells(x * 16, y * 16, z * 16, 16, 81) * 0.12);
  const LOW = 1150;
  const HIGH = 3000;
  // where clouds stand, and how tall; the sun is at +z
  const map = (x, z) => {
    // edges that wander
    const u = x + (value(x / 700 + 11, z / 700 + 13, 0.2, 512, 13) - 0.5) * 900;
    const w = z + (value(x / 700 + 31, z / 700 + 33, 0.7, 512, 15) - 0.5) * 900;
    const a = value(u / 4300 + 40, w / 4300 + 40, 0, 512, 3);
    const b = value(u / 1700 + 80, w / 1700 + 80, 0.5, 512, 5);
    const c = value(u / 14000 + 20, w / 14000 + 20, 0, 512, 9);
    // none right overhead, where they would only be dark, nor before the evening sun
    const open = 0.3 * smooth(4600, 1000, hypot(x, z)) + 0.34 * smooth(2600, 700, abs(x)) * smooth(2000, 3400, z) * smooth(16000, 11000, z);
    return clamp(a * 0.52 + b * 0.34 + c * 0.3 - 0.02 - open);
  };
  const density = (x, y, z, rough = false) => {
    const h = (y - LOW) / (HIGH - LOW);
    if (h <= 0 || h >= 1) return 0;
    const m = map(x, z);
    const cover = smooth(0.5, 0.82, m);
    if (cover <= 0) return 0;
    const top = 0.16 + 0.84 * cover * cover;
    // flat below, round on top
    const body = smooth(0, 0.05, h) * (1 - smooth(top * 0.35, top, h));
    if (body <= 0) return 0;
    // big towers and the smaller heads that boil up on them
    let d = (shape.at(x / 4200, y / 3600, z / 4200) * 0.62 + shape.at(x / 1500 + 0.3, y / 1500, z / 1500) * 0.38) * body;
    d = remap(d, 1 - (0.36 + 0.36 * cover), 1, 0, 1);
    if (d <= 0) return 0;
    if (rough) return min(1, d * 2.4);
    const e = fine.at(x / 620 + y * 0.0003, y / 620, z / 620) * 0.7 + fine.at(x / 190, y / 190, z / 190) * 0.3;
    d = remap(d, (h < 0.12 ? 1 - e : e) * 0.55 * (1 - d * 0.6), 1, 0, 1);
    return d <= 0 ? 0 : min(1, d * 2.6);
  };
  return { density, LOW, HIGH };
}
const wisps = (x, z) => { // ice high up, drawn out by the wind
  const s = value(x / 9000 + 60, z / 26000 + 60, 0.3, 512, 91);
  let f = 0;
  for (let o = 0, a = 0.5, k = 1; o < 6; o++, a *= 0.55, k *= 2.1) f += a * value((x / 5200 + 0.35 * s) * k + 90, (z / 1900 + 1.4 * s) * k + 90, o * 3.3, 4096, 95 + o);
  return smooth(0.5, 0.95, f + 0.55 * s - 0.22);
};

const phase = (c, g) => ((1 - g * g) / (1 + g * g - 2 * g * c) ** 1.5) / (4 * PI);
const THICK = 0.034; // a metre of cloud
function rows(from, to) {
  const { density, LOW, HIGH } = clouds();
  const [W, H] = SKY;
  const out = new Float32Array(W * (to - from) * 4);
  const suns = SUNS.map((e) => [0, sin(e), cos(e)]);
  for (let r = from; r < to; r++) for (let c = 0; c < W; c++) {
    // four looks at each spot, a little apart
    for (const [jx, jy, js] of [[0.25, 0.3, 0.1], [0.75, 0.2, 0.6], [0.3, 0.8, 0.85], [0.8, 0.7, 0.35]]) {
      const el = max(0.004, lift((r + jy) / H));
      const az = ((c + jx) / W - 0.5) * 2 * PI;
      const d = [sin(az) * cos(el), sin(el), cos(az) * cos(el)];
      const t0 = LOW / d[1];
      const t1 = min(HIGH / d[1], t0 + 14000);
      let through = 1;
      let amb = 0;
      const sun = [0, 0];
      if (t0 < 60000) {
        // the round earth: far clouds sink
        const n = 72;
        const step = min(150, max(20, (t1 - t0) / n));
        const cs = suns.map((s) => s[0] * d[0] + s[1] * d[1] + s[2] * d[2]);
        let t = t0 + step * ((js + hash(c, r, 1, 2) * 0.25) % 1);
        let empty = 0;
        for (; t < t1 && through > 0.01; t += empty > 3 ? step * 1.7 : step) {
          const [x, y, z] = [d[0] * t, d[1] * t, d[2] * t];
          const q = density(x, y, z);
          if (q <= 0.002) { empty++; continue; }
          if (empty > 3) t -= step * 0.7;
          empty = 0;
          const tau = q * THICK * step;
          const part = through * (1 - exp(-tau));
          const h = (y - LOW) / (HIGH - LOW);
          suns.forEach((s, i) => {
            let o = 0;
            for (let k = 0, l = 24; k < 7; k++, l *= 1.62) {
              const a = l * 1.3 * (1 + k * 0.25);
              o += density(x + s[0] * a, y + s[1] * a, z + s[2] * a, k > 3) * l;
            }
            o *= THICK;
            // light scattered over and over gets further, and more evenly
            let L = 0;
            for (let k = 0, a = 1, b = 1, g = 1; k < 4; k++, a *= 0.56, b *= 0.38, g *= 0.55) L += a * exp(-o * b) * (0.72 * phase(cs[i], 0.72 * g) + 0.28 * phase(cs[i], -0.22 * g));
            sun[i] += part * L * (1 - 0.55 * exp(-q * 7));
          });
          amb += part * (0.3 + 0.7 * smooth(0, 0.45, h)) * (0.72 + 0.28 * exp(-q * 2));
          through *= exp(-tau);
        }
      }
      // the thin ones above them all
      const T = 7800 / d[1];
      if (T < 90000) {
        const w = 0.42 * wisps(d[0] * T, d[2] * T) * through * smooth(90000, 30000, T);
        amb += w * 0.55;
        suns.forEach((s, i) => {
          const cs = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
          sun[i] += w * (0.17 + 0.16 * phase(cs, 0.74));
        });
        through *= 1 - w;
      }
      const o = ((r - from) * W + c) * 4;
      out[o] += (1 - through) / 4;
      out[o + 1] += amb / 4;
      out[o + 2] += sun[0] / 4;
      out[o + 3] += sun[1] / 4;
    }
  }
  return out;
}

if (!isMainThread && workerData?.sky) {
  for (const [a, b] of workerData.sky) parentPort.postMessage([a, rows(a, b)]);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || 'bake-out');
  fs.mkdirSync(out, { recursive: true });
  const [W, H] = SKY;
  const all = new Float32Array(W * H * 4);
  const n = min(os.availableParallelism(), 4);
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { draft: process.argv[3], sky: Array.from({ length: H / 8 }, (_, i) => [i * 8, i * 8 + 8]).filter((_, i) => i % n === k) } });
    w.on('message', ([a, d]) => all.set(d, a * W * 4));
    w.on('error', no);
    w.on('exit', ok);
  })));
  const top = [0, 1, 2, 3].map((q) => { let m = 0; for (let i = q; i < all.length; i += 4) m = max(m, all[i]); return m; });
  const mean = [0, 1, 2, 3].map((q) => { let m = 0; for (let i = q; i < all.length; i += 4) m += all[i]; return +((m * 4) / all.length).toFixed(3); });
  console.log('most', top.map((v) => +v.toFixed(3)).join(' '), 'mean', mean.join(' '));
  fs.writeFileSync(path.join(out, 'sky.bin'), Buffer.from(all.buffer));
}
