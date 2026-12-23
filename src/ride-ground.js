// The lie of the land: how high the circuit runs, how steeply it climbs, how
// far its corners are banked, and the country round it. No rendering in here.
// Heights in metres above the start line; slopes as rise over run.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (v, a, b) => smooth(clamp((v - a) / (b - a), 0, 1));

// metres along the lap -> height. Level past the stands, a rise before the
// first corner, down into the valley, a climb to the far side and back.
const PROFILE = [[0, 0], [150, 0], [230, 1.5], [285, 1.7], [365, -1.2], [470, -6.6], [590, -11], [710, -13.4], [820, -13.4], [930, -11], [1040, -5.6], [1150, 0.6], [1260, 5], [1360, 6.6], [1450, 5.6], [1560, 1.4], [1690, -4.6], [1790, -7], [1880, -6.6], [1990, -3], [2100, 1.2], [2190, 2.8], [2290, 1.6], [2400, -1.6], [2490, -2.6], [2590, -1.7], [2700, -0.2], [2790, 0]];
const STEEPEST = 0.055; // how far a tight corner is banked, rise over run
const LEVEL = [[1770, 1860, 0.15]]; // corners that give less help: from, to, share
const EDGE = 7.6; // the banking eases off outside the kerbs...
const FLAT = 15; // ...and is gone at the barrier

// metres of banked width at `off`, right of the centre line
export function banked(off) {
  const d = Math.abs(off);
  if (d <= EDGE) return off;
  const q = Math.min(d, FLAT) - EDGE;
  return Math.sign(off) * (EDGE + q - (q * q) / (2 * (FLAT - EDGE)));
}
const bankedSlope = (off) => clamp((FLAT - Math.abs(off)) / (FLAT - EDGE), 0, 1);

// a few passes of a moving average, round the lap
function blur(a, w, passes = 3) {
  const n = a.length;
  let p = a;
  for (let q = 0; q < passes; q++) {
    const out = new Float64Array(n);
    let sum = 0;
    for (let i = -w; i <= w; i++) sum += p[(i + n) % n];
    for (let i = 0; i < n; i++) {
      out[i] = sum / (2 * w + 1);
      sum += p[(i + w + 1) % n] - p[(i - w + n) % n];
    }
    p = out;
  }
  return p;
}

const slopes = (a, step) => Float64Array.from(a, (_, i) => (a[(i + 1) % a.length] - a[(i - 1 + a.length) % a.length]) / (2 * step));

// Gives the track its height h, climb, bank (+ falls away to the right), their
// changes along the road, and hollow: how much the road curves up (+) or down
// over a crest (-), 1/m.
export function layGround(track) {
  const { n, step, length, k } = track;
  const h = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * step;
    while (j < PROFILE.length - 1 && PROFILE[j + 1][0] <= s) j++;
    const [s0, h0] = PROFILE[j];
    const [s1, h1] = PROFILE[j + 1] || [length, PROFILE[0][1]];
    h[i] = h0 + (h1 - h0) * smooth((s - s0) / (s1 - s0));
  }
  track.h = blur(h, 14, 3);
  // level with the start line, all the way past the stands
  const base = track.h[0];
  track.h = track.h.map((v) => v - base);
  const bend = blur(k, 7, 3);
  track.bank = blur(bend.map((q, i) => {
    const flat = LEVEL.find(([a, b]) => i * step >= a && i * step <= b);
    return STEEPEST * Math.tanh(q * 62) * (flat ? flat[2] : 1);
  }), 6, 2);
  track.climb = slopes(track.h, step);
  track.hollow = slopes(track.climb, step);
  track.twist = slopes(track.bank, step);
}

const LEVEL_ROAD = { y: 0, climb: 0, bank: 0, hollow: 0 };

// The road at a place given by Track.locate: height, climb along the centre
// line, bank and hollow there.
export function surface(track, p, out = {}) {
  if (!track.h) return Object.assign(out, LEVEL_ROAD);
  const near = Math.max(0.3, 1 - p.k * p.off); // the inside of a corner is shorter
  return between(track, p.i + clamp((p.s - p.i * track.step) / near / track.step, -1, 1), p.off, near, out);
}

// The same for a place between two samples of the track, f = 12.5 being half
// way from the 12th to the 13th. Straight lines between them, like the mesh.
export function between(track, f, off, near = 1, out = {}) {
  const i = Math.floor(f);
  const t = f - i;
  const [a, b] = [track.at(i), track.at(i + 1)];
  const mix = (q) => q[a] + (q[b] - q[a]) * t;
  const w = banked(off);
  out.y = mix(track.h) - mix(track.bank) * w;
  out.climb = (mix(track.climb) - mix(track.twist) * w) / near;
  out.bank = mix(track.bank) * bankedSlope(off);
  out.hollow = mix(track.hollow);
  return out;
}

// height of the road or verge at sample i, `off` metres to the right
export const heightAt = (track, i, off = 0) => (track.h ? track.h[track.at(i)] - track.bank[track.at(i)] * banked(off) : 0);

// ---------------------------------------------------------------- the country
export function noise2(x, y) {
  const h = (a, b) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - i), smooth(y - j)];
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

// Height of the grass at x, z, away from the road: follows the parts of the
// circuit nearby, and rolls more the further from them it is. Gives
// { y, d }, d being the distance to the centre line.
export function country(track, x, z) {
  let sum = 0;
  let all = 0;
  let near = Infinity;
  // every third sample: x, z, sine and cosine of its heading, height, bank
  const road = (track.sparse ??= Float64Array.from([...track.h].flatMap((h, i) => (i % 3 ? [] : [track.x[i], track.z[i], Math.sin(track.yaw[i]), Math.cos(track.yaw[i]), h, track.bank[i]]))));
  for (let i = 0; i < road.length; i += 6) {
    const dx = x - road[i];
    const dz = z - road[i + 1];
    const d2 = dx * dx + dz * dz;
    if (d2 < near) near = d2;
    const w = 1 / ((d2 + 20) * (d2 + 20));
    sum += w * (road[i + 4] - road[i + 5] * banked(clamp(dx * road[i + 2] + dz * road[i + 3], -FLAT, FLAT)));
    all += w;
  }
  const d = Math.sqrt(near);
  let y = sum / all;
  const far = Math.hypot(x, z - 280);
  y += ease(d, 28, 170) * (1 - ease(far, 900, 1400)) * ((noise2(x * 0.0042 + 7, z * 0.0042 + 3) - 0.45) * 17 + (noise2(x * 0.013, z * 0.013 + 5) - 0.5) * 4);
  // the stands and garages are on level ground
  const flat = (1 - ease(Math.abs(x - track.x[0]), 72, 120)) * (1 - ease(Math.abs(z - track.z[0]), 40, 80));
  y += (track.h[0] - y) * flat;
  return { y, d };
}

export const VERGE = 30; // how far from the centre line the shoulder is modelled
// Height at sample i, `off` metres to the right, out to VERGE: road and
// shoulder as built, then into the country round it.
export function shoulder(track, i, off) {
  const near = heightAt(track, i, off);
  const t = ease(Math.abs(off), FLAT + 0.4, 24.5);
  if (!t) return near;
  const [x, z] = track.point(i, off);
  return near + (country(track, x, z).y - near) * t;
}
