// Where a friend's bike is. Ten times a second each phone tells the others how
// its bike moves; between those words, and for as long as they are under way,
// the others work out where it must be by now. Places are metres along the lap
// and to the right of its middle, so that bends and hills come by themselves.
// No rendering in here, so it runs in node too (tools/check-net.mjs).
import { placeOn } from './ghost-path.js';

const { abs, cos, exp, max, min, round, sin } = Math;
const wrap = (a) => Math.atan2(sin(a), cos(a));
const clamp = (v, a, b) => min(b, max(a, v));

export const EVERY = 0.1; // s between two words
export const GONE = 2.5; // s of silence after which a bike is not drawn
const FLAG = { fall: 1, off: 2, rider: 4, done: 8, neutral: 16 };
// name -> how many steps to a unit
const WORDS = { t: 1000, s: 100, off: 100, v: 100, a: 10, e: 1000, k: 1e5, lean: 1000, tip: 1000, turn: 1000, squat: 1000, thr: 50, brk: 50, side: 1, flags: 1 };
const NAMES = Object.keys(WORDS);

// Metres along the lap without the small steps that Track.locate makes from one
// sample of the road to the next.
export function smoothS(track, p) {
  const s = p.i * track.step;
  return s + (p.s - s) / max(0.3, 1 - p.k * p.off);
}

// How the bike of the riding model moves right now. t: seconds since the
// lights; s: metres since the line, laps and all.
export function stateOf(sim, t, s, { rider = true, done = false } = {}) {
  const { fall, limits: L, track } = sim;
  const { mid } = placeOn(track, smoothS(track, sim.pos), sim.pos.off);
  return {
    t, s, off: sim.pos.off, v: sim.v, a: sim.accel, e: wrap(sim.yaw - mid), k: sim.kappa, lean: sim.lean,
    tip: fall ? 0 : L.pitch, turn: fall ? fall.turn : sim.real || sim.car ? -L.slide : 0, squat: sim.rear.x, thr: sim.thr, brk: sim.brk,
    side: fall ? fall.side : 0, flags: (fall && FLAG.fall) | (sim.off && FLAG.off) | (rider && FLAG.rider) | (done && FLAG.done) | (sim.neutral && FLAG.neutral),
  };
}
export const pack = (q) => `.${NAMES.map((n) => round((+q[n] || 0) * WORDS[n]).toString(36)).join()}`;
export function unpack(text) {
  const all = text.slice(1).split(',');
  if (text[0] !== '.' || all.length !== NAMES.length) return null;
  const q = {};
  for (let i = 0; i < NAMES.length; i++) {
    const v = parseInt(all[i], 36);
    if (!(abs(v) < 1e10)) return null;
    q[NAMES[i]] = v / WORDS[NAMES[i]];
  }
  return q;
}
export const falling = (q) => !!(q.flags & FLAG.fall);
export const seated = (q) => !!(q.flags & FLAG.rider);
export const finished = (q) => !!(q.flags & FLAG.done);

// The same bike `dt` seconds later, if nobody does anything new.
export function ahead(track, q, dt, turning = 0) {
  const n = max(1, Math.ceil(dt / 0.05));
  const h = dt / n;
  const o = { ...q, t: q.t + dt };
  const down = falling(q);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * h;
    const bend = track.k[track.at(round(o.s / track.step))];
    // what is done with the throttle and the bars now will not go on for ever
    const a = q.a * exp(-t * 1.6);
    const k = down ? 0 : q.k + turning * min(t, 0.3);
    const on = clamp((t - 0.25) / 0.5, 0, 1); // after a while: simply along the road
    const v = max(0, o.v + (a * h) / 2);
    const ds = (v * cos(o.e) * h) / max(0.3, 1 - bend * o.off);
    o.e = wrap(o.e + (bend * ds - k * v * h) * (1 - on)) * (1 - on * min(1, h * 6));
    o.off = clamp(o.off - v * sin(o.e) * h, -track.wall(track.at(round(o.s / track.step)), -1), track.wall(track.at(round(o.s / track.step)), 1));
    o.s += ds;
    o.v = max(0, o.v + a * h);
  }
  return o;
}

const EASED = ['s', 'off', 'e', 'lean', 'tip', 'turn', 'squat', 'v'];
const LONG = 3200; // words kept for a replay: more than five minutes

export class Follow {
  constructor(track) {
    this.track = track;
    this.clear();
  }

  clear() {
    this.last = null; // the newest word
    this.log = []; // all of them
    this.miss = {}; // what the last guess was wrong by, made good little by little
    this.now = null; // where it is drawn
    this.turning = 0;
  }

  // A new word from that phone. t: the shared clock, seconds since the lights.
  hear(q, t) {
    const was = this.last;
    if (was && q.t <= was.t) return;
    const shown = this.now && this.at(t); // where it would be drawn without this word
    const gap = was ? q.t - was.t : 0;
    this.turning = gap > 0 && gap < 0.4 && !falling(q) ? clamp((q.k - was.k) / gap, -0.05, 0.05) : 0;
    this.last = q;
    this.log.push(q);
    if (this.log.length > LONG) this.log.splice(0, 400);
    const fresh = this.#guess(t);
    this.miss = {};
    // carried on from where it was drawn, unless that is somewhere else entirely
    if (!shown || abs(shown.s - fresh.s) > 12 || abs(shown.off - fresh.off) > 6 || falling(shown) !== falling(fresh)) return;
    for (const n of EASED) this.miss[n] = shown[n] - fresh[n];
    this.since = t;
    // after a silence it can be metres: those take longer, or it would dart across
    this.ease = 7 / (1 + max(0, max(abs(this.miss.off), abs(this.miss.s) / 3) - 0.25) * 1.4);
  }

  #guess(t) {
    return ahead(this.track, this.last, clamp(t - this.last.t, 0, 1.2), this.turning);
  }

  // Where it is at t; null when there has been no word for too long.
  at(t) {
    const { last } = this;
    if (!last || t - last.t > GONE) return (this.now = null);
    const q = this.#guess(t);
    const left = exp(-(t - this.since) * this.ease);
    if (this.miss.s !== undefined) for (const n of EASED) q[n] += this.miss[n] * left;
    q.v = max(0, q.v);
    return (this.now = q);
  }

  // Where it was at an earlier moment, from the words on both sides of it.
  past(t) {
    const { log } = this;
    let [lo, hi] = [0, log.length - 1];
    if (hi < 0 || t < log[0].t - 0.3 || t > log[hi].t + 0.6) return null;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (log[m].t <= t) lo = m;
      else hi = m;
    }
    const [a, b] = [log[lo], log[hi]];
    const h = b.t - a.t;
    if (h <= 0 || t >= b.t) return ahead(this.track, b, clamp(t - b.t, 0, 0.6));
    if (h > 1.5 || falling(a) !== falling(b) || abs(b.s - a.s) > 95 * h + 5) return ahead(this.track, a, clamp(t - a.t, 0, 0.6));
    const u = clamp((t - a.t) / h, 0, 1);
    const q = { ...a, t };
    for (const n of ['a', 'e', 'k', 'lean', 'tip', 'turn', 'squat', 'thr', 'brk', 'v']) q[n] = a[n] + (b[n] - a[n]) * u;
    // through both places at the speed it had there
    const bow = (x, y, m, n) => (2 * u ** 3 - 3 * u * u + 1) * x + (u ** 3 - 2 * u * u + u) * h * m + (3 * u * u - 2 * u ** 3) * y + (u ** 3 - u * u) * h * n;
    q.s = bow(a.s, b.s, a.v * cos(a.e), b.v * cos(b.e));
    q.off = bow(a.off, b.off, -a.v * sin(a.e), -b.v * sin(b.e));
    return q;
  }
}

// How deep q is in the slipstream of the others, 0..1. length: of the lap. A
// racing car (o.car) is longer and leaves a wider hole.
export function draft(q, others, length) {
  let most = 0;
  for (const o of others) {
    if (o === q) continue;
    const ds = o.s - q.s;
    const d = ds - round(ds / length) * length - (o.car ? 5.4 : 2); // from its tail to this nose
    if (d < -0.5 || d > 45) continue;
    const wide = (o.car ? 1.3 : 0.75) + 0.018 * max(0, d); // the wake spreads, and fades
    most = max(most, exp(-max(0, d) / (o.car ? 22 : 15)) * exp(-(((o.off - q.off) / wide) ** 2)) * min(1, o.v / 25));
  }
  return most;
}

// Metres since the line, laps and all, from the place on the lap alone.
export class Mileage {
  constructor(length) {
    this.length = length;
    this.s = null;
  }
  start(s) {
    this.s = s - this.length; // on the grid, before the line
    this.at = s;
  }
  move(s) {
    let d = s - this.at;
    d -= round(d / this.length) * this.length;
    this.at = s;
    return (this.s += d);
  }
}

// The race as it stands: who is where. riders: [{ id, s, ms, out }], ms: time
// of those who are through.
export const standing = (riders) => [...riders].sort((a, b) => (a.ms || 1e12) - (b.ms || 1e12) || (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.s - a.s || a.id - b.id);
