// Where a recorded lap was at any moment. A lap is { s: seconds at every 12th
// sample of the road, the last one at the line, o: metres right of the centre
// line at the same places, lead: seconds from the grid to the line, 0 when it
// came past at speed }.
// No rendering, so it runs in node too (tools/check-ghost.mjs).
import { between } from './ride-ground.js';
import { splitAt } from './ride-physics.js';

// Slopes of the curve through all points that bends evenly (cubic spline),
// from slope m0 to a straight end.
function spline(x, y, m0) {
  const n = x.length - 1;
  const c = [0];
  const m = [m0];
  for (let i = 1; i <= n; i++) {
    const h = x[i] - x[i - 1];
    const d = (y[i] - y[i - 1]) / h;
    const [p, q, r, rhs] = i < n
      ? ((k) => [1 / h, 2 / h + 2 / k, 1 / k, 3 * (d / h + (y[i + 1] - y[i]) / (k * k))])(x[i + 1] - x[i])
      : [1, 2, 0, 3 * d];
    const w = q - p * c[i - 1];
    c[i] = r / w;
    m[i] = (rhs - p * m[i - 1]) / w;
  }
  for (let i = n - 1; i > 0; i--) m[i] -= c[i] * m[i + 1];
  return m;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LEVEL = { y: 0, climb: 0, bank: 0, hollow: 0 };
const GRID = 7; // samples before the line where the bikes stand

// The road at s metres past the line and `off` to the right of its middle:
// road: height, climb and bank there; x, z: its centre line; mid: which way it goes.
export function placeOn(track, s, off) {
  const f = s / track.step;
  const i = Math.floor(f);
  const [a, b, t] = [track.at(i), track.at(i + 1), f - i];
  const road = track.h ? between(track, f, off, Math.max(0.3, 1 - track.k[a] * off)) : LEVEL;
  return { road, x: track.x[a] + (track.x[b] - track.x[a]) * t, z: track.z[a] + (track.z[b] - track.z[a]) * t, mid: track.yaw[a] + wrap(track.yaw[b] - track.yaw[a]) * t, off };
}

export class LapPath {
  constructor(track, lap) {
    this.track = track;
    const N = lap.s.length - 1;
    const S = [];
    const T = [];
    const O = [];
    const off = (c) => {
      const o = lap.o?.[c];
      return Number.isFinite(o) ? o : track.lineOff[track.at(c * 12)];
    };
    if (lap.lead) {
      S.push(-GRID * track.step);
      T.push(-lap.lead);
      O.push(0);
    }
    for (let c = 0; c <= N; c++) {
      if (!(lap.s[c] >= 0) || (T.length && lap.s[c] <= T[T.length - 1])) continue; // a gap in the notes
      S.push(splitAt(track, c, N));
      T.push(lap.s[c]);
      O.push(off(c));
    }
    Object.assign(this, { S, T, O, lead: lap.lead, time: lap.s[N], start: T[0], hint: 0 });
    // speed along the road: slopes that never overshoot (monotone cubic)
    const slopes = (x, y) => {
      const d = y.slice(1).map((v, i) => (v - y[i]) / (x[i + 1] - x[i]));
      return y.map((_, i) => {
        if (i === 0) return d[0];
        if (i === y.length - 1) return d[i - 1];
        const [a, b] = [d[i - 1], d[i]];
        const [h0, h1] = [x[i] - x[i - 1], x[i + 1] - x[i]];
        if (a * b <= 0) return 0;
        return (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
      });
    };
    this.V = slopes(T, S);
    if (lap.lead) {
      // from a standstill, pulling evenly
      this.V[0] = 0;
      this.V[1] = Math.min((2 * (S[1] - S[0])) / lap.lead, (3 * (S[2] - S[1])) / (T[2] - T[1]));
    }
    this.D = spline(S, O, lap.lead ? 0 : (O[1] - O[0]) / (S[1] - S[0]));
  }

  // [value, slope] of a cubic between knots i and i+1
  #cubic(x, y, m, i, q) {
    const h = x[i + 1] - x[i];
    const u = (q - x[i]) / h;
    const [u2, u3] = [u * u, u * u * u];
    return [
      (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1],
      ((6 * u2 - 6 * u) * (y[i] - y[i + 1])) / h + (3 * u2 - 4 * u + 1) * m[i] + (3 * u2 - 2 * u) * m[i + 1],
    ];
  }

  #find(x, q) {
    let i = Math.min(this.hint, x.length - 2);
    while (i > 0 && q < x[i]) i--;
    while (i < x.length - 2 && q >= x[i + 1]) i++;
    return (this.hint = i);
  }

  // place and heading at s metres past the line
  #place(s) {
    const { track, S } = this;
    const q = Math.min(Math.max(s, S[0]), S[S.length - 1]);
    const [off, slope] = this.#cubic(S, this.O, this.D, this.#find(S, q), q);
    const p = placeOn(track, s, off);
    p.yaw = p.mid - Math.atan(slope);
    return p;
  }

  // The bike t seconds after the line (before it: on the way from the grid, or
  // still at the end of the lap before; after the lap: straight on).
  // x, z: on the road; mid: heading of the road; off: metres right of its centre.
  at(t) {
    const { T, S } = this;
    const early = t < T[0] && !this.lead;
    const end = S[S.length - 1];
    const q = Math.min(Math.max(early ? t + this.time : t, T[0]), this.time);
    const i = this.#find(T, q);
    let [s, v] = this.#cubic(T, S, this.V, i, q);
    if (t > this.time) s += v * (t - this.time);
    const p = this.#place(s);
    if (early) {
      s -= end;
      p.off += (this.O[0] - p.off) * Math.max(0, 1 + t / 0.5) ** 2; // over to where this lap starts
    }
    const k = -wrap(this.#place(s + 6).yaw - this.#place(s - 6).yaw) / 12;
    p.x += Math.sin(p.mid) * p.off;
    p.z += Math.cos(p.mid) * p.off;
    const slope = Math.atan(p.road.climb);
    const bank = Math.atan(p.road.bank);
    const lean = Math.atan((k * v * v - 9.81 * Math.sin(bank)) / (9.81 + p.road.hollow * v * v)) + bank;
    return Object.assign(p, { s, v: Math.max(0, v), k, lean, y: p.road.y, slope, bank });
  }
}
