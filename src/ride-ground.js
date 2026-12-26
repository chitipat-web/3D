// The lie of the land: how high the circuit runs, how steeply it climbs, how
// far its corners are banked, and the country round it. No rendering in here.
// Heights in metres above the start line; slopes as rise over run.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (v, a, b) => smooth(clamp((v - a) / (b - a), 0, 1));

const STEEPEST = 0.06; // how far a tight corner is banked, rise over run
export const REACH = 14; // how far behind the barrier the shoulder is modelled
const EDGE = 7.6; // the banking eases off outside the kerbs...
const FLAT = 15; // ...and is gone here
export const WALL = 14; // barrier along the straights, from the centre line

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
  const { n, step, length, k, course: { profile: PROFILE, banks: BANKS } } = track;
  const h = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * step;
    while (j < PROFILE.length - 1 && PROFILE[j + 1][0] <= s) j++;
    const [s0, h0] = PROFILE[j];
    const [s1, h1] = PROFILE[j + 1] || [length, PROFILE[0][1]];
    h[i] = h0 + ((h1 - h0) * (s - s0)) / (s1 - s0);
  }
  track.h = blur(h, 14, 3);
  // level with the start line, all the way past the stands
  const base = track.h[0];
  track.h = track.h.map((v) => v - base);
  const bend = blur(k, 7, 3);
  track.bank = blur(bend.map((q, i) => {
    const own = BANKS.find(([a, b]) => i * step >= a && i * step <= b);
    return STEEPEST * Math.tanh(q * 62) * (own ? own[2] : 1);
  }), 6, 2);
  track.climb = slopes(track.h, step);
  track.hollow = slopes(track.climb, step);
  track.twist = slopes(track.bank, step);
}

// ---------------------------------------------------------------- run-off
// runs of samples where f(i) holds, each at least `min` samples long
export function runs(track, f, min) {
  const out = [];
  let a = -1;
  for (let i = 0; i <= track.n; i++) {
    const on = i < track.n && f(i);
    if (on && a < 0) a = i;
    if (!on && a >= 0) {
      if (i - a >= min) out.push([a, i]);
      a = -1;
    }
  }
  return out;
}

// on the right (+1) or left; metres from the start line: the pit wall, and where the lane leaves and joins the road
const PIT = { side: 1, from: -78, to: 96, open: -152, close: 168 };
export const pitsOf = (track) => track.course?.pit ?? PIT;
const PIT_WALL = 9.8;
const KERB = [6, 7.1]; // from the centre line
const TRAP = 9.2; // where the gravel starts

// Where the barriers stand, further back outside corners that are reached fast,
// and what lies between road and barrier. Needs the racing line's speeds.
//   track.edge.l / .r   metres from the centre line to the barrier
//   track.corners       { a, b, out, kind, apron }: samples, the side a bike
//                       runs wide to (+1 right), 'gravel' or 'paved', and how
//                       far out tarmac goes before the gravel
//   track.kerbs         [from, to] samples with kerbs on both sides
export function layVerges(track) {
  const { n, step } = track;
  track.kerbs = [];
  track.corners = [];
  const edge = { l: new Float64Array(n).fill(WALL), r: new Float64Array(n).fill(WALL) };
  const each = (a, b, f) => { for (let i = Math.round(a); i <= b; i++) f(track.at(i), i); };
  for (const [a, b] of runs(track, (i) => Math.abs(track.k[i]) > 1 / 210, 10)) {
    const out = -Math.sign(track.k[(a + b) >> 1]);
    track.kerbs.push([Math.max(0, a - 5), Math.min(n, b + 9)]);
    let [fast, slow] = [0, 99];
    each(a - 60, a + 5, (i) => { fast = Math.max(fast, track.lineV[i]); });
    each(a, b, (i) => { slow = Math.min(slow, track.lineV[i]); });
    const paved = track.course.paved?.includes(track.corners.length) || slow > 38 || (track.corners.at(-1)?.kind === 'paved' && a - track.corners.at(-1).b < 12);
    const wide = clamp(3 + (fast - slow) * 0.6, 6, 20);
    each(a - 16, b + 6, (i) => { edge[out < 0 ? 'l' : 'r'][i] = WALL + wide; });
    track.corners.push({ a, b, out, kind: paved ? 'paved' : 'gravel', apron: !paved && fast > 49 && fast - slow > 24 ? 12.6 : 0, fast, slow });
  }
  // not into the next part of the circuit
  for (const [side, s] of [['l', -1], ['r', 1]]) {
    const e = edge[side];
    for (let i = 0; i < n; i++) {
      if (e[i] <= WALL) continue;
      for (; e[i] > WALL; e[i] -= 1) {
        const [x, z] = track.point(i, s * (e[i] + REACH));
        let near = Infinity;
        for (let j = 40; j < n - 40; j += 4) near = Math.min(near, Math.hypot(track.x[track.at(i + j)] - x, track.z[track.at(i + j)] - z));
        if (near > WALL + REACH + 1 && !blocked(track, ...track.point(i, s * e[i]))) break;
      }
    }
    const f = blur(e, 11, 3);
    // inside a corner as tight as a hairpin it keeps clear of the point the road turns about
    const least = f.map((v, i) => { let m = v; for (let j = -9; j <= 9; j++) m = Math.min(m, 0.7 / Math.max(1e-6, track.k[track.at(i + j)] * s)); return m; });
    edge[side] = least.some((v, i) => v < f[i]) ? blur(least, 5, 2) : f;
  }
  // the pit wall, and the plastic barriers that close the lane at both ends
  const pit = pitsOf(track);
  const by = pit.side < 0 ? 'l' : 'r';
  each(pit.open / step, pit.close / step, (i) => { edge[by][i] = PIT_WALL; });
  edge[by] = blur(edge[by], 4, 2);
  each((pit.open + 14) / step, (pit.close - 14) / step, (i) => { edge[by][i] = PIT_WALL; });
  track.edge = edge;
}

// something else runs there: the road of an old oval
const blocked = (track, x, z) => !!track.course.oval?.line.some(([a, b]) => Math.hypot(a - x, b - z) < 12);

// metres from the centre line to the barrier on that side (+ right), at sample
// i or between two
export function wallAt(track, i, side) {
  if (!track.edge) return WALL;
  const e = side < 0 ? track.edge.l : track.edge.r;
  const j = Math.floor(i);
  return e[track.at(j)] + (e[track.at(j + 1)] - e[track.at(j)]) * (i - j);
}

// how far the bed outside a corner has opened at sample i, 0..1
export const opened = (c, i) => smooth(clamp(Math.min(i - c.a + 12, c.b + 6 - i) / 14, 0, 1));
// outer edge of gravel or run-off tarmac there
export const bedEnd = (track, c, i) => {
  const w = wallAt(track, i, c.out);
  return TRAP + Math.max(0, w - (c.kind === 'paved' ? 1.2 : 3) - TRAP) * opened(c, i);
};
export const bedStart = (c, i) => (c.apron ? TRAP - 1.6 + (c.apron - TRAP + 1.6) * opened(c, i) : c.kind === 'paved' ? TRAP - 1.6 : TRAP);

// What a wheel stands on at a place given by locate: 'road', 'kerb', 'paved',
// 'gravel' or 'grass'.
export function footing(track, p) {
  const d = Math.abs(p.off);
  if (d <= KERB[0]) return 'road';
  if (!track.corners) return d > KERB[1] + 0.1 ? 'grass' : 'road';
  const i = p.i;
  if (d <= KERB[1] + 0.1) return track.kerbs.some(([a, b]) => i >= a && i <= b) ? 'kerb' : 'road';
  const c = track.corners.find((q) => i >= q.a - 12 && i <= q.b + 6 && q.out * p.off > 0);
  if (!c) return p.off * pitsOf(track).side > 0 && inPits(track, i) ? 'paved' : 'grass';
  const [from, to] = [bedStart(c, i), bedEnd(track, c, i)];
  if (c.apron && d < from) return 'paved';
  return d >= from && d <= to ? c.kind : 'grass';
}
export const inPits = (track, i) => {
  const s = i * track.step;
  const { open, close } = pitsOf(track);
  return s < close - 6 || s > track.length + open + 6;
};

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

// The lake inside the circuit, its shore at 1: how far out a place is, and the
// other way round. An oval that has been left to itself for a while.
const bay = (a) => 1 + 0.17 * Math.sin(2 * a + 0.6) * Math.cos(a - 0.4) + 0.075 * Math.sin(5 * a + 1.1) + 0.035 * Math.sin(9 * a);
export function shoreAt(l, a, r) {
  const q = r * bay(a);
  const [u, v] = [Math.cos(a) * l.size[0] * q, Math.sin(a) * l.size[1] * q];
  return [l.x + u * Math.cos(l.turn) - v * Math.sin(l.turn), l.z + u * Math.sin(l.turn) + v * Math.cos(l.turn)];
}
export function toShore(l, x, z) {
  const [dx, dz] = [x - l.x, z - l.z];
  const [u, v] = [(dx * Math.cos(l.turn) + dz * Math.sin(l.turn)) / l.size[0], (dz * Math.cos(l.turn) - dx * Math.sin(l.turn)) / l.size[1]];
  return Math.hypot(u, v) / bay(Math.atan2(v, u));
}

// Would something there hide the lake from the road, where one looks over it?
export function hides(track, x, z) {
  const { lake } = track.course;
  if (!lake) return false;
  const reach = Math.max(...lake.size);
  for (let s = lake.seen[0]; s <= lake.seen[1]; s += 25) {
    const [ex, ez] = track.point(Math.round(s / track.step), 0);
    const [lx, lz, tx, tz] = [lake.x - ex, lake.z - ez, x - ex, z - ez];
    const [far, d] = [Math.hypot(lx, lz), Math.hypot(tx, tz)];
    if (d < far && (lx * tx + lz * tz) / (far * d) > Math.cos(Math.atan((reach * 0.8) / far))) return true;
  }
  return false;
}

// Height of the grass at x, z, away from the road: follows the parts of the
// circuit nearby, and rolls more the further from them it is. Gives
// { y, d, i, side, wall }: height, distance to the centre line, the nearest
// sample, the side of the road, and how far out the barrier is there.
export function country(track, x, z) {
  let sum = 0;
  let all = 0;
  let near = Infinity;
  let at = 0;
  // every third sample: x, z, sine and cosine of its heading, height, bank
  const road = (track.sparse ??= Float64Array.from([...track.h].flatMap((h, i) => (i % 3 ? [] : [track.x[i], track.z[i], Math.sin(track.yaw[i]), Math.cos(track.yaw[i]), h, track.bank[i]]))));
  for (let i = 0; i < road.length; i += 6) {
    const dx = x - road[i];
    const dz = z - road[i + 1];
    const d2 = dx * dx + dz * dz;
    if (d2 < near) [near, at] = [d2, i];
    const w = 1 / ((d2 + 20) * (d2 + 20));
    sum += w * (road[i + 4] - road[i + 5] * banked(clamp(dx * road[i + 2] + dz * road[i + 3], -FLAT, FLAT)));
    all += w;
  }
  const d = Math.sqrt(near);
  let y = sum / all;
  const { heart = [0, 280], relief = 1, over, rim = 0 } = track.course;
  const far = Math.hypot(x - heart[0], z - heart[1]);
  y += relief * ease(d, 28, 170) * (1 - ease(far, 900 + rim, 1400 + rim)) * ((noise2(x * 0.0042 + 7, z * 0.0042 + 3) - 0.45) * 17 + (noise2(x * 0.013, z * 0.013 + 5) - 0.5) * 4);
  // the stands and garages are on level ground
  const flat = (1 - ease(Math.abs(x - track.x[0] - 10), over ? 140 : 100, over ? 210 : 170)) * (1 - ease(-(z - track.z[0]), over ? 100 : 40, over ? 150 : 80)) * (1 - ease(z - track.z[0], over ? 30 : 78, over ? 60 : 125));
  y += (track.h[0] - y) * flat;
  const { lake } = track.course;
  if (lake) {
    const r = toShore(lake, x, z);
    const bed = r < 1 ? -lake.deep * (1 - r * r) : 3.5 * (r - 1);
    if (r < 1.8) y = lake.level + bed + (y - lake.level - bed) * ease(r, 1.06, 1.8);
  }
  // which side of the road it is on, and how far away the barrier is there
  const side = (x - road[at]) * road[at + 2] + (z - road[at + 1]) * road[at + 3] < 0 ? -1 : 1;
  const i = (at / 6) * 3;
  return { y, d, i, side, wall: wallAt(track, i, side) };
}

// Height at sample i, `off` metres to the right, out to REACH past the
// barrier: road and run-off as built, then into the country round it.
export function shoulder(track, i, off) {
  const near = heightAt(track, i, off);
  const w = wallAt(track, i, off);
  const t = ease(Math.abs(off), w + 0.6, w + 10);
  if (!t) return near;
  const [x, z] = track.point(i, off);
  return near + (country(track, x, z).y - near) * t;
}
