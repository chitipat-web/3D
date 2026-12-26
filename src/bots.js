// Computer riders: they ride the same bikes as you do (ride-physics.js) along
// the racing line, each at its own pace, and find their way past the others.
// One phone rides them all (race.js); the friends hear of
// them as of each other. No rendering in here (tools/check-bots.mjs).
import { ROAD_HALF, RideSim, stockOf } from './ride-physics.js';
import { bikeOfLook } from './bikes.js';
import { Mileage, draft, smoothS, stateOf } from './net-move.js';

const { abs, cos, exp, floor, max, min, round, sign, sin } = Math;
const clamp = (v, a, b) => min(b, max(a, v));

// Flying laps, s, at these shares of the usual speed: how fast a computer rider
// has to be for a given lap time (tools/check-bots.mjs measures them again). For
// the ZX-6R; the other two are within a hundredth of it. And for the racing car.
export const SHARES = [0.7, 0.8, 0.9, 1, 1.1];
export const PACE = {
  hills: { real: [123.8, 109.59, 99.09, 91.31, 85.18], easy: [114.18, 101.72, 92.66, 85.85, 81.03] },
  buriram: { real: [163.21, 146.34, 134.79, 125.62, 118.53], easy: [151.22, 136.62, 126.06, 118.38, 111.7] },
  straight: { real: [157.29, 140.07, 127.59, 117.52, 110.03], easy: [147.96, 132.57, 121.19, 112.89, 106.95] },
  monza: { real: [168.88, 153.42, 142.91, 135.42, 129.41], easy: [156.99, 144.28, 134.84, 128.38, 123.62] },
};
export const CAR_PACE = {
  hills: { real: [74.04, 67.02, 62.05, 58.57, 56.88], easy: [71.63, 64.77, 60.03, 56.4, 53.61] },
  buriram: { real: [100.42, 91.69, 86.24, 82.61, 81.31], easy: [97.79, 89.3, 83.99, 80.15, 77.42] },
  straight: { real: [94.39, 84.8, 78.14, 73.42, 71.63], easy: [91.21, 82, 75.39, 70.97, 67.91] },
  monza: { real: [106.5, 96.79, 91.08, 88.1, 86.5], easy: [104.48, 94.8, 89.11, 86.15, 84.1] },
};
const FIXED = { easy: 0.8, mid: 0.9, hard: 1.02 };
const between = (x, a, b, u, v) => u + ((v - u) * (x - a)) / (b - a);

// seconds for a lap at that share, on a circuit it knows
export function lapAt(course, real, share, car = false) {
  const all = car ? CAR_PACE : PACE;
  const t = (all[course] || all.hills)[real ? 'real' : 'easy'];
  const i = clamp(floor((share - SHARES[0]) / 0.1), 0, SHARES.length - 2);
  return between(share, SHARES[i], SHARES[i + 1], t[i], t[i + 1]);
}
// The share for a level. 'own': as fast as this rider, whose best lap took
// `best` seconds; over a whole race a little slower than that.
export function skillOf(level, course, real, best, car = false) {
  const lap = (share) => lapAt(course, real, share, car);
  if (level !== 'own') return FIXED[level] ?? FIXED.mid;
  if (!best) return 0.84;
  const want = best * 1.02;
  let i = 0;
  while (i < SHARES.length - 2 && lap(SHARES[i + 1]) > want) i++;
  return clamp(between(want, lap(SHARES[i]), lap(SHARES[i + 1]), SHARES[i], SHARES[i + 1]), 0.62, 1.09);
}

// the same for one rider and race on every phone, whoever rides them
const dice = (n) => {
  const x = sin(n * 127.1 + 311.7) * 43758.5453;
  return x - floor(x);
};
const SPREAD = [0.022, -0.016, 0.006, -0.038, -0.005]; // some are better than others
// m. long: from nose to tail; side, shy: from the middle of one to the middle of
// another beside it, and of a person; behind, past, tight: what is still in the
// way, what is well clear of it, and what is close; edge: kept from the road's edge
const BIKE = { long: 2.05, side: 1.7, shy: 2.2, behind: 1.05, past: 1.2, tight: 1.5, edge: 0.8 };
const CAR = { long: 6.8, side: 3.0, shy: 3.1, behind: 2.05, past: 2.3, tight: 2.7, edge: 1.25 };
const sizeOf = (o) => (o.car ? CAR : BIKE);

class Bot {
  // r: how it is listed in the room; race: { real, laps, skill, run }
  constructor(track, r, race) {
    this.id = r.id;
    this.track = track;
    this.race = race;
    const luck = (this.luck = r.id * 7.3 + race.run * 1.7);
    this.skill = race.skill * (1 + SPREAD[(r.id - 6 + 5) % 5] + 0.01 * (dice(luck) - 0.5));
    this.react = 0.14 + 0.32 * dice(luck + 1) ** 1.5; // s, after the lights
    this.habit = 0.9 * (dice(luck + 2) - 0.5); // m beside the line it likes to ride
    this.sim = new RideSim(track, stockOf(bikeOfLook(r.look).id), race.real);
    this.car = !!this.sim.car;
    this.sim.auto = true;
    this.sim.quick = 0.8;
    this.way = new Mileage(track.length);
    this.lap = r.lap;
    this.ms = r.ms;
    this.best = r.best;
    this.crossed = null; // when it was over the line last, s since the lights
    this.think = dice(luck + 3) * 0.1;
    this.goal = null;
    this.box = null; // where it stood, on the way to the first corner
  }

  // on the grid; back: metres behind the line
  stand(back, off) {
    const { track, sim } = this;
    const i = track.at(track.n - round(back / track.step));
    sim.reset(i, off, track.n * track.step - back - i * track.step);
    this.way.start(smoothS(track, sim.pos));
    this.box = off;
    this.#tell();
  }

  // goes on from what is known of it, on another phone than before
  go(q) {
    const { track, sim } = this;
    const at = ((q.s % track.length) + track.length) % track.length;
    const i = min(track.n - 1, floor(at / track.step));
    sim.reset(i, q.off, at - i * track.step);
    sim.v = q.v;
    sim.neutral = false;
    sim.gear = clamp(1 + floor(q.v / (this.car ? 11.5 : 13)), 1, sim.bike.ratio.length);
    sim.thr = q.thr;
    sim.lapOn = q.s > 0;
    this.way.s = q.s;
    this.way.at = smoothS(track, sim.pos);
    this.#tell();
  }

  #tell() {
    Object.assign(this, { s: this.way.s, off: this.sim.pos.off, v: this.sim.v });
  }

  // Where to ride: near the racing line, but not where somebody else is or will
  // be before it is past.
  #choose(all) {
    const { sim, track } = this;
    const { v } = sim;
    const here = sim.pos.off;
    const own = sizeOf(this);
    const near = []; // [how far ahead, who, and between the two: length, room beside, in the way, clear of it, close]
    for (const o of all) {
      if (o === this) continue;
      const d = o.s - this.s;
      const ds = d - round(d / track.length) * track.length;
      const its = sizeOf(o);
      const mid = (k, l = k) => (own[k] + its[l]) / 2;
      const long = mid('long');
      if (ds > -1.95 - long && ds < 6.95 + long + v * 1.1) near.push([ds, o, long, o.sim ? mid('side') : mid('shy'), mid('behind'), mid('past'), mid('tight')]);
    }
    // off the grid straight on, and only then across to the racing line
    const best = track.lineOff[track.at(round((sim.pos.s + 7 + v * 0.7) / track.step))];
    const across = this.box === null ? 1 : clamp((this.s - 20) / 170, 0, 1);
    const line = across < 1 ? this.box + (best + this.habit - this.box) * across : best + this.habit;
    const edge = ROAD_HALF - own.edge;
    let [goal, least] = [line, Infinity];
    let tight = false;
    for (let x = -edge; x <= edge; x += 0.4) {
      let c = 0.3 * (x - line) ** 2 + (near.length ? 0.7 : 0.25) * abs(x - (this.goal ?? here));
      for (const [ds, o, long, side] of near) {
        const beside = abs(ds) < long + 1.2;
        const soon = (ds - long) / max(0.4, v - o.v); // s until it is there
        const w = beside ? 6 : ds > 0 ? 5 * clamp(1.3 - soon / 3, 0, 1) : 0;
        // more room for people, whose next move nobody knows
        if (w) c += w * max(0, side - abs(x - o.off)) ** 2;
        if (beside && (x - o.off) * (here - o.off) < 0) c += 25; // not through it
      }
      if (c < least) [goal, least] = [x, c];
    }
    for (const [ds, o, long, , , , close] of near) if (abs(ds) < long + 2 && abs(here - o.off) < close) tight = true;
    sim.quick = tight ? 0.4 : 0.8;
    this.goal = goal;
    sim.lane = goal - best;
    // no way past yet: stay behind
    sim.cap = Infinity;
    for (const [ds, o, long, , behind, past] of near) {
      if (ds < 0.5 || abs(o.off - here) > behind) continue;
      const room = long + (abs(goal - o.off) < past ? 2 + 0.07 * v : 1);
      sim.cap = min(sim.cap, o.v + clamp((ds - room) * 0.9, -6, 30));
    }
    this.busy = near.length;
  }

  step(t, dt, all) {
    const { sim, track, race, luck } = this;
    sim.held = t < this.react;
    // now and then a little faster or slower, off the line with care, and after
    // the finish without hurry
    const mood = 1 + 0.012 * sin(t * 0.11 + luck) + 0.008 * sin(t * 0.37 + luck * 2);
    sim.haste = t < -2.5 ? 0 : this.skill * mood * (1 - 0.012 * min(4, abs(sim.aside || 0))) * (this.ms ? 0.72 : 1);
    if ((this.think -= dt) <= 0) {
      this.think += 0.1;
      this.#choose(all);
    }
    sim.tow = draft(this, all, track.length);
    sim.step(dt);
    if (this.car && t > 0) this.#rub(all, dt);
    const was = this.way.s;
    const s = this.way.move(smoothS(track, sim.pos));
    const n = floor(s / track.length);
    if (n > floor(was / track.length) && s >= 0) {
      const at = t - (s - n * track.length) / max(1, sim.v);
      if (!this.ms && n === this.lap + 1) {
        this.lap = n;
        const last = this.crossed === null ? at / n : at - this.crossed;
        this.best = round(min(this.best || Infinity, last * 1000));
        if (n >= race.laps) this.ms = round(at * 1000);
      }
      this.crossed = at;
    }
    this.#tell();
  }

  // Wheel to wheel in one place: a car is pushed aside, as long as there is road.
  #rub(all, dt) {
    const { sim, track } = this;
    for (const o of all) {
      const d = o.s - this.s;
      if (o === this || abs(d - round(d / track.length) * track.length) > 5.3) continue;
      const by = sim.pos.off - o.off;
      const side = (by || this.id - (o.id ?? 99)) > 0 ? 1 : -1;
      const push = side * min(2.2 * dt, 2 - abs(by));
      if (abs(by) >= 2 || abs(sim.pos.off + push) > ROAD_HALF + 0.5) continue;
      const yaw = track.yaw[sim.pos.i];
      sim.x += sin(yaw) * push;
      sim.z += Math.cos(yaw) * push;
      sim.pos.off += push;
    }
  }

  // the race to its end, worked out: [laps, ms, best]
  rest(t) {
    const { track, race } = this;
    if (!this.ms) {
      const lap = lapAt(track.course.id, race.real, this.skill, this.car) * 1000;
      this.ms = round(t * 1000 + max(0.001, (race.laps * track.length - this.s) / track.length) * lap);
      this.best = round(min(this.best || Infinity, lap));
      this.lap = race.laps;
    }
    return [this.lap, this.ms, this.best];
  }
}

export class Bots {
  // riders: those of the room who are computer riders; from(r): what is known
  // of where it is, or null; box(grid): where it stands before the start
  constructor(track, riders, race, box, from) {
    this.track = track;
    this.list = riders.map((r) => {
      const b = new Bot(track, r, race);
      const q = from?.(r);
      const { back, off } = box(r.grid);
      if (q) b.go(q);
      else b.stand(back, off);
      return b;
    });
    this.t = null;
  }

  get(id) {
    return this.list.find((b) => b.id === id);
  }

  // Up to t, s since the lights. others: the people, { s, off, v } each. After a
  // call, or another app, they have gone on meanwhile, as at a friend's.
  update(t, others) {
    this.t ??= t;
    let left = min(90, t - this.t);
    if (left <= 0) return;
    this.t = t;
    const all = [...others, ...this.list];
    while (left > 1e-4) {
      const dt = min(left, 1 / 30);
      left -= dt;
      for (const b of this.list) b.step(t - left, dt, all);
      for (const o of others) o.s += o.v * dt;
    }
  }

  state(id, t) {
    const b = this.get(id);
    return b && stateOf(b.sim, t, b.s, { done: !!b.ms });
  }

  get laps() {
    return this.list.reduce((n, b) => n + b.lap, 0);
  }
  // laps the room has not heard of, for the message to it
  news(riders) {
    return this.list.filter((b) => b.lap > (riders.find((r) => r.id === b.id)?.lap ?? 99)).map((b) => [b.id, b.lap, b.ms || 1, b.best]);
  }
  rest(t) {
    for (const b of this.list) b.rest(t);
  }
}
