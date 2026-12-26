// Riding model: engine, gearbox, drag, brakes, lean and suspension of one of the
// bikes (bikes.js) on a closed track. No rendering in here, so it runs in node too
// (tools/check-ride.mjs). Same axes as the model: +X forward at yaw 0, +Y up,
// +Z right. Metres, seconds, radians.
import * as THREE from 'three';
import { BIKES, bikeOf } from './bikes.js';
import { G, Limits, fallStep, startFall, urge } from './ride-real.js';
import { CarLimits, carLimit, carReach, carSpeeds, cornerSpeed as carCorner, dragOf, electrics, holds, motorAt, railStep, settle, slipStep, spinStep, startSpin } from './ride-car.js';
import { COURSES } from './ride-courses.js';
import { footing, heightAt, layGround, layVerges, surface, wallAt } from './ride-ground.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (x, a, b) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));

const TYRE_R = 0.312; // rolling radius of the rear tyre, 180/55 ZR17 on all the bikes
export const radiusOf = (bike) => bike.tyre ?? TYRE_R;
export const RIDER = 85; // 75 kg in leathers, boots and helmet
const EFFICIENCY = 0.88; // crank to road: 118 PS measured at the wheel
const WHEELS = 11.5; // kg, what both wheels' turning feels like when speeding up
const CRANK = 0.013; // kg m2 of crankshaft, clutch and gears
export const STOP = 8.8; // what a rider gets out of the brakes on a dry road, m/s2
// A bike as it leaves the factory; tuning.js makes others out of it.
export const stockOf = (id) => {
  const bike = bikeOf(id);
  return {
    bike,
    mass: bike.kg + (bike.load ?? RIDER), // ready to ride, kg
    spin: 0, // kg more or less than stock in the turning parts
    cda: bike.cda, // drag area, m2
    down: bike.down4 ?? 0, // downforce area, m2
    torque: () => 0, // Nm on top of the bike's curve
    turn: 1, // how quickly it answers the bars
    bite: 1, // how quickly the brakes build up
    shift: [1, 1], // share of the stock time to change up, down
    damping: 0.05, // of the steering
    grip: 1, // of the tyres, 1 as from the factory
    warm: 0, // C more in the tyres on the grid than after a lap out
  };
};
export const STOCK = stockOf('zx6r');
export const SLICK = 0.72; // share of the dry grip that a road tyre keeps on wet tarmac
const MAX_LEAN_G = Math.tan((52 * Math.PI) / 180) * G; // the steepest any of them leans

// torque at the crank, Nm
export function torqueAt(rpm, bike = BIKES.zx6r) {
  const { torque } = bike;
  for (let i = 1; i < torque.length; i++) {
    const [r1, t1] = torque[i];
    const [r0, t0] = torque[i - 1];
    if (rpm <= r1) return lerp(t0, t1, (rpm - r0) / (r1 - r0));
  }
  return 0;
}

// air pushed into the intake at speed: 6 PS more near top speed
const ram = (v) => 1 + 0.046 * Math.min(1, (v / 72) ** 2);

// ---------------------------------------------------------------- track
export const ROAD_HALF = 6; // half the road's width
// How much less air there is to push away right behind another bike. Nobody has
// published it for two motorcycles; a bicycle close behind one saves up to 48 %
// (Blocken 2020), and a motorcycle is far larger than that.
const TOW = 0.3;

// Closed circuit, one of COURSES.
export class Track {
  constructor(course = COURSES.hills, step = 2) {
    this.course = course;
    const curve = new THREE.CatmullRomCurve3(course.layout.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    let p = curve.getSpacedPoints(course.points).slice(0, -1).map((q) => [q.x, q.z]);
    // even out the spline's curvature, so corners open and close smoothly
    const n0 = p.length;
    for (let k = 0; k < (course.even ?? 260); k++) p = p.map((q, i) => { const a = p[(i + n0 - 1) % n0]; const b = p[(i + 1) % n0]; return [q[0] * 0.5 + (a[0] + b[0]) * 0.25, q[1] * 0.5 + (a[1] + b[1]) * 0.25]; });
    // resample at even steps
    const len = [0];
    for (let i = 0; i < n0; i++) len.push(len[i] + Math.hypot(p[(i + 1) % n0][0] - p[i][0], p[(i + 1) % n0][1] - p[i][1]));
    this.length = len[n0];
    this.n = Math.round(this.length / step);
    this.step = this.length / this.n;
    this.x = new Float64Array(this.n);
    this.z = new Float64Array(this.n);
    for (let i = 0, j = 0; i < this.n; i++) {
      const s = i * this.step;
      while (len[j + 1] < s) j++;
      const t = (s - len[j]) / (len[j + 1] - len[j]);
      const [a, b] = [p[j], p[(j + 1) % n0]];
      this.x[i] = lerp(a[0], b[0], t);
      this.z[i] = lerp(a[1], b[1], t);
    }
    this.yaw = new Float64Array(this.n); // heading
    this.k = new Float64Array(this.n); // curvature, positive to the right
    this.#frames(this.x, this.z, this.yaw, this.k);
    layGround(this);
    this.#line();
    layVerges(this);
  }

  at(i) {
    return ((i % this.n) + this.n) % this.n;
  }

  #frames(x, z, yaw, k) {
    for (let i = 0; i < this.n; i++) {
      const a = this.at(i - 1);
      const b = this.at(i + 1);
      yaw[i] = Math.atan2(-(z[b] - z[a]), x[b] - x[a]);
    }
    for (let i = 0; i < this.n; i++) {
      const a = this.at(i - 2);
      const b = this.at(i + 2);
      const d = Math.hypot(x[b] - x[a], z[b] - z[a]);
      k[i] = -wrap(yaw[b] - yaw[a]) / d;
    }
  }

  // Racing line (flattest path within the road) and the speed it allows.
  #line() {
    const { n } = this;
    const off = new Float64Array(n);
    const px = (i) => this.x[i] + Math.sin(this.yaw[i]) * off[i];
    const pz = (i) => this.z[i] + Math.cos(this.yaw[i]) * off[i];
    const max = ROAD_HALF - 1.5;
    if (this.course.swift) this.#swift(off, max);
    else for (const w of [24, 16, 10, 6, 3]) for (let it = 0; it < 90; it++) for (let i = 0; i < n; i++) {
      const a = this.at(i - w);
      const b = this.at(i + w);
      const mx = (px(a) + px(b)) / 2 - this.x[i];
      const mz = (pz(a) + pz(b)) / 2 - this.z[i];
      off[i] = clamp(lerp(off[i], mx * Math.sin(this.yaw[i]) + mz * Math.cos(this.yaw[i]), 0.5), -max, max);
    }
    this.lineOff = off;
    this.lineX = Float64Array.from({ length: n }, (_, i) => px(i));
    this.lineZ = Float64Array.from({ length: n }, (_, i) => pz(i));
    const yaw = new Float64Array(n);
    const k = new Float64Array(n);
    this.#frames(this.lineX, this.lineZ, yaw, k);
    this.lineK = k;
    this.lineV = this.speeds();
  }

  // The line that bends as little as it can all the way round: out wide before a
  // corner, to the inside in the middle of it and out wide again.
  #swift(off, max) {
    const { n, x, z } = this;
    const sn = Float64Array.from(this.yaw, Math.sin);
    const cs = Float64Array.from(this.yaw, Math.cos);
    for (const w of [24, 14, 8, 5, 3, 2]) for (let it = 0; it < 140; it++) for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [(i - 2 * w + n) % n, (i - w + n) % n, (i + w) % n, (i + 2 * w) % n];
      const mx = (4 * (x[b] + sn[b] * off[b] + x[c] + sn[c] * off[c]) - x[a] - sn[a] * off[a] - x[d] - sn[d] * off[d]) / 6 - x[i];
      const mz = (4 * (z[b] + cs[b] * off[b] + z[c] + cs[c] * off[c]) - z[a] - cs[a] * off[a] - z[d] - cs[d] * off[d]) / 6 - z[i];
      off[i] = clamp(lerp(off[i], mx * sn[i] + mz * cs[i], 0.8), -max, max);
    }
  }

  // Speed along the racing line. `press` is how much downforce adds to the
  // weight on the tyres, per (m/s)2.
  // With `share`, braking and cornering have to share the grip as in realistic
  // mode: hard on the brakes upright, off them by the middle of the corner.
  speeds(press = 0, share = false, grip = 1) {
    const { n, lineK: k } = this;
    const v = Float64Array.from(k, (q, i) => Math.min(this.course?.pace ?? 68, this.curveSpeed(i, 9 * grip, press)));
    for (let i = 2 * n; i >= 0; i--) {
      const a = this.at(i);
      const b = this.at(i + 1);
      const more = this.weight(b, v[b]) + press * v[b] * v[b];
      const free = share ? Math.max(0.12, 1 - Math.max(0, Math.abs(k[b]) * v[b] * v[b] - this.help(b)) / (9.4 * grip * more)) : 1;
      v[a] = Math.min(v[a], Math.sqrt(v[b] * v[b] + 2 * Math.max(1, 6.2 * grip * more * free + this.uphill(b)) * this.step));
    }
    return v;
  }

  // --- what the lie of the road does on the racing line at sample i
  // slowing down by the climb, m/s2
  uphill(i) {
    return this.climb ? G * this.climb[i] : 0;
  }

  // the part of a corner that the banking takes care of, m/s2
  help(i) {
    return this.bank ? G * this.bank[i] * Math.sign(this.lineK[i]) : 0;
  }

  // weight on the tyres at v, 1 on the level: more in a dip, less over a crest
  weight(i, v) {
    return this.hollow ? 1 + (this.hollow[i] * v * v) / G : 1;
  }

  // fastest through there with tyres that hold `a` m/s2 sideways
  curveSpeed(i, a, press = 0) {
    const hollow = this.hollow ? this.hollow[i] / G : 0;
    return Math.sqrt((a + this.help(i)) / Math.max(1e-5, Math.abs(this.lineK[i]) - a * (press + hollow)));
  }

  // height of the road and its shoulders, `off` metres right of sample i
  height(i, off = 0) {
    return heightAt(this, i, off);
  }

  // metres from the centre line to the barrier on that side (+ right)
  wall(i, side) {
    return wallAt(this, i, side);
  }

  // the road under a place found with locate
  surface(p, out) {
    return surface(this, p, out);
  }

  // Nearest place on the centre line, searched around the last known index.
  locate(x, z, hint = -1) {
    let best = Infinity;
    let bi = 0;
    const test = (i) => {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < best) {
        best = d;
        bi = i;
      }
    };
    if (hint < 0) for (let i = 0; i < this.n; i++) test(i);
    else for (let i = -12; i <= 12; i++) test(this.at(hint + i));
    const yaw = this.yaw[bi];
    const dx = x - this.x[bi];
    const dz = z - this.z[bi];
    const along = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const off = dx * Math.sin(yaw) + dz * Math.cos(yaw); // + to the right
    return { i: bi, s: bi * this.step + along, off, yaw, k: this.k[bi] };
  }

  // point `off` metres right of the centre line at sample i
  point(i, off) {
    const j = this.at(i);
    return [this.x[j] + Math.sin(this.yaw[j]) * off, this.z[j] + Math.cos(this.yaw[j]) * off];
  }
}

// Steering from two keys: builds up while held, slowly at first, so a tap leans
// the bike a little and holding it leans all the way.
export function keySteer(now, dir, dt, quick = 1) {
  if (dir === 0 || dir * now < 0) return now + clamp(dir - now, -5.5 * dt, 5.5 * dt);
  const x = Math.abs(now);
  const rate = (y) => quick * Math.min(1.1 + 5 * y, 2.3);
  return dir * Math.min(1, x + dt * rate(x + (dt / 2) * rate(x)));
}

// the engine's speed at v in a gear, with the clutch in
export const rpmAt = (v, gear, bike = BIKES.zx6r) => (v / radiusOf(bike) / (2 * Math.PI)) * 60 * bike.ratio[gear - 1];

// ---------------------------------------------------------------- motorcycle
const spring = (s, target, w, z, dt) => {
  s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * dt;
  s.x += s.v * dt;
};

const SPLIT = 12; // samples of the road between two noted lap times
// Metres past the line of note c out of n. A place is noted when the bike comes
// nearest to its sample, half a step early; the first and last are the line.
export const splitAt = (track, c, n) => (c <= 0 ? 0 : c >= n ? track.length : (c * SPLIT - 0.5) * track.step);
export class RideSim {
  // real: tyres slide and the bike can fall (ride-real.js), else it is kept
  // upright; aids: traction control and ABS on, in that mode
  constructor(track = new Track(), spec = STOCK, real = false) {
    this.track = track;
    this.real = real;
    this.aids = true;
    this.limits = new Limits();
    this.setSpec(spec);
    this.input = { throttle: 0, brake: 0, steer: 0 }; // 0..1, 0..1, -1..1 (right +)
    this.auto = false;
    // for the autopilot among other bikes (bots.js): metres off the racing line,
    // how soon it is there, share of the usual speed, and no faster than
    this.lane = 0;
    this.quick = 1.8;
    this.haste = 1;
    this.cap = Infinity;
    this.tow = 0; // in another bike's slipstream, 0..1
    this.best = null;
    this.reset(0);
    this.lap = 0;
  }

  // on to another circuit
  setTrack(track) {
    this.track = track;
    this.pos = null;
    this.best = this.last = null;
    this.setSpec(this.spec);
    this.reset(0);
    this.lap = 0;
  }

  setSpec(spec) {
    this.spec = spec;
    this.bike = spec.bike;
    this.car = !!spec.bike.car; // four wheels: ride-car.js
    this.tyre = radiusOf(spec.bike);
    if (this.car !== this.limits instanceof CarLimits) this.limits = this.car ? new CarLimits() : new Limits();
    this.lift = (G * spec.bike.cg.b) / spec.bike.cg.h; // push that lifts the front wheel, m/s2
    this.press = (0.5 * 1.2 * spec.down) / (spec.mass * G);
    if (this.car) this.lineV = carSpeeds(this.track, spec, this.press, this.real ? 0.9 : 0.955);
    else this.lineV = this.press || this.real || spec.grip !== 1 ? this.track.speeds(this.press, this.real, spec.grip) : this.track.lineV;
  }

  // --- what the bike can do at speed v, as acceleration
  // from Nm at the crank, through the gears (r: whole ratio)
  drive(torque, r) {
    const { mass, spin } = this.spec;
    const { bike, tyre } = this;
    return (torque * r * (bike.through ?? EFFICIENCY)) / tyre / (mass + spin + (bike.wheels ?? WHEELS) + (bike.crank ?? CRANK) * (r / tyre) ** 2);
  }

  // full power in the best gear, with the front wheel just on the ground
  pull(v) {
    let best = 0;
    for (const r of this.bike.ratio) {
      const rpm = (v / this.tyre / (2 * Math.PI)) * 60 * r;
      if (rpm < this.bike.limit) best = Math.max(best, this.drive((torqueAt(rpm, this.bike) + this.spec.torque(rpm)) * ram(v), r));
    }
    if (this.car) {
      const { cg } = this.bike;
      const all = holds(this.spec, this.press, 1, v);
      return Math.min(best + (motorAt(v) * 0.7) / (Math.max(v, 8) * this.spec.mass), (all * (1 - cg.b / cg.L)) / (1 - ((all / G) * cg.h) / cg.L));
    }
    return Math.min(best, this.lift);
  }

  drag(v) {
    return (0.5 * 1.2 * this.spec.cda * (this.car ? dragOf(this) : 1) * (1 - TOW * this.tow) * v * v) / this.spec.mass + 0.15;
  }

  // left over for driving or braking at sample i of the racing line
  tyres(v, i) {
    const { track } = this;
    if (this.car) {
      const all = holds(this.spec, this.press, track.weight(i, v), v);
      return Math.max(0.2 * all, Math.sqrt(Math.max(0, all ** 2 - Math.max(0, v * v * Math.abs(track.lineK[i]) - track.help(i)) ** 2)));
    }
    const grip = (track.weight(i, v) + this.press * v * v) * this.spec.grip;
    const lat = Math.max(0, v * v * Math.abs(track.lineK[i]) - track.help(i));
    return 9.7 * grip * Math.sqrt(Math.max(0.06, 1 - (lat / (13.2 * grip)) ** 2));
  }

  // fastest through the corner there, using `share` of the lean
  cornerSpeed(i, share = 1) {
    if (this.car) return carCorner(this.track, this.spec, this.press, i, 0.96 * share);
    return this.track.curveSpeed(i, MAX_LEAN_G * this.spec.grip * share, this.press);
  }

  // Seconds behind (+) or ahead (-) of another lap at the same place, from the
  // times noted along it. null when there is nothing to compare.
  gap(split, time = this.lapTime) {
    if (!split || !this.lapOn) return null;
    const { track } = this;
    const n = split.length - 1;
    const s = clamp(this.pos.s, 0, track.length);
    const i = clamp(Math.floor((s / track.step + 0.5) / SPLIT), 0, n - 1);
    if (!(split[i] >= 0) || !(split[i + 1] >= 0)) return null;
    const [a, b] = [splitAt(track, i, n), splitAt(track, i + 1, n)];
    return time - lerp(split[i], split[i + 1], clamp((s - a) / (b - a), 0, 1));
  }

  // put the bike on the road at sample i, standing still
  // (and `on` metres further along)
  reset(i = this.pos ? this.pos.i : 0, off = 0, on = 0) {
    const { track } = this;
    const j = track.at(i);
    [this.x, this.z] = track.point(j, off);
    this.yaw = track.yaw[j];
    this.x += Math.cos(this.yaw) * on;
    this.z -= Math.sin(this.yaw) * on;
    this.v = 0;
    this.gear = 1;
    this.neutral = true;
    this.rpm = this.bike.idle;
    this.thr = 0;
    this.brk = 0;
    this.steer = { x: 0, v: 0 };
    this.kappa = 0;
    this.lean = 0;
    this.leanRate = 0;
    this.accel = 0;
    this.shiftT = 0;
    this.sinceShift = 9;
    this.pace = 0;
    this.front = { x: 0, v: 0 }; // fork compression, m
    this.rear = { x: 0, v: 0 };
    this.shake = { x: 0, v: 0 }; // bars twitching on their own, rad
    this.spin = { f: 0, r: 0 };
    this.dist = 0;
    this.pos = track.locate(this.x, this.z);
    this.felt = { bank: 0, weight: 1 };
    this.#stand();
    this.off = false;
    this.loose = 0; // how much of that the leaning has felt so far, 0..1
    this.kept = 0; // how much the bike holds the road by itself, 0..1
    this.ground = 'road'; // what is under the wheels (footing in ride-ground.js)
    this.lapTime = 0;
    this.lapOn = false;
    this.split = []; // times along this lap, and metres right of the centre
    this.line = [];
    this.lead = 0;
    this.run = 0; // seconds since it moved off
    this.half = false;
    this.helped = false; // autopilot had a hand in this lap
    this.hit = 0;
    this.time = 0;
    this.fall = null;
    this.falls = 0; // on this lap
    this.aside = null; // metres the autopilot still is off the racing line
    this.limits.reset();
  }

  // Upright on the road again where it is now, the lap still running.
  recover() {
    const keep = ['lapTime', 'lapOn', 'half', 'helped', 'split', 'line', 'lead', 'run', 'dist', 'time', 'falls'].map((k) => [k, this[k]]);
    this.reset(this.pos.i);
    Object.assign(this, Object.fromEntries(keep));
  }

  step(dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < n; i++) this.#tick(dt / n);
  }

  #autopilot(dt) {
    const { track: t, pos } = this;
    const v = this.v;
    // taking over away from the racing line, it moves across without hurry
    this.aside ??= pos.off - t.lineOff[pos.i];
    this.aside = this.lane + (this.aside - this.lane) * Math.exp(-dt / this.quick);
    const ahead = this.car ? 6 + v * (this.real ? 0.42 : 0.3) : this.real ? 7 + v * 0.75 : 7 + v * 0.42; // it takes time to lean
    const j = t.at(Math.round((pos.s + ahead) / t.step));
    const dx = t.lineX[j] + Math.sin(t.yaw[j]) * this.aside - this.x;
    const dz = t.lineZ[j] + Math.cos(t.yaw[j]) * this.aside - this.z;
    const a = wrap(this.yaw - Math.atan2(-dz, dx)); // + when the target is to the right
    const kWant = (2 * Math.sin(a)) / Math.max(3, Math.hypot(dx, dz));
    const vWant = Math.min(this.cap, this.haste * this.lineV[t.at(Math.round((pos.s + v * 0.12) / t.step))]);
    const e = vWant - v;
    return {
      steer: clamp(kWant / this.kLimit(Math.sign(kWant)), -1, 1),
      throttle: e > 0 ? clamp(e * 0.45 + 0.12, 0, 1) * (this.car ? 1 : 1 - 0.55 * Math.min(1, Math.abs(this.lean) / 0.8)) : 0,
      brake: e < -0.6 ? clamp((-e - 0.6) * 0.35, 0, this.car ? 1 : 0.8) : 0,
    };
  }

  // tightest curvature available at this speed: steering lock, then lean. In
  // realistic mode it is what the tyres hold as warm as they are, so that the
  // last bit of a thumb's way still does something.
  // side: + to the right, where banking helps in one direction
  kLimit(side = Math.sign(this.steer.x)) {
    if (this.car) return carLimit(this, side);
    const v = Math.max(0.5, this.v);
    const { weight, bank } = this.felt;
    const { grip } = this.spec;
    const lat = Math.min(MAX_LEAN_G * grip, this.real ? this.limits.dare(grip) : Infinity, 2.5 + 0.85 * v) * (weight + this.press * v * v) * (1 - 0.5 * this.loose) + G * bank * side;
    return Math.min(1 / 3.4, Math.max(1, lat) / (v * v));
  }

  // The road under the bike, seen the way it is going: height y, slope (+ up)
  // and bank (+ falls away to the right) in rad, and the weight on the tyres
  // against that on level ground.
  #stand(dt) {
    const r = this.track.surface(this.pos, (this.under ??= {}));
    const { slope, bank } = this.heading(this.yaw);
    const press = this.v * this.v * (r.hollow * Math.cos(this.yaw - this.pos.yaw) ** 2 + this.kappa * Math.sin(bank));
    const weight = Math.max(0.15, Math.cos(slope) * Math.cos(bank) + press / G);
    this.road = { y: r.y, slope, bank, weight };
    // as bike and rider answer to it: not to every wrinkle at once
    const f = dt ? 1 - Math.exp(-dt / 0.07) : 1;
    const { felt } = this;
    felt.bank += (bank - felt.bank) * f;
    felt.weight += (weight - felt.weight) * f;
  }

  // slope and bank of the road here for something pointing along `yaw`
  heading(yaw) {
    const { climb, bank } = this.under;
    const e = yaw - this.pos.yaw; // + when heading to the left of the road
    return { slope: Math.atan(climb * Math.cos(e) + bank * Math.sin(e)), bank: Math.atan(bank * Math.cos(e) - climb * Math.sin(e)) };
  }

  // how much higher the road is a few metres away in x and z
  rise(dx, dz) {
    const { climb, bank } = this.under;
    const [c, s] = [Math.cos(this.pos.yaw), Math.sin(this.pos.yaw)];
    return climb * (dx * c - dz * s) - bank * (dx * s + dz * c);
  }

  #tick(dt) {
    const { track, spec, bike } = this;
    this.time += dt;
    if (this.fall) {
      if (this.auto) this.helped = true;
      if (this.car) {
        electrics(this, dt);
        spinStep(this, dt);
      } else fallStep(this, dt);
      this.#move(dt, this.v);
      this.#laps(dt, this.v);
      this.#springs(dt, this.v);
      // up again after a moment, or as soon as the rider wants to go
      if (this.fall.rest > (this.input.throttle > 0.1 ? 0.4 : 1.6)) this.recover();
      return;
    }
    const u = this.auto ? this.#autopilot(dt) : this.input;
    if (this.auto) this.helped = true;
    else this.aside = null;
    const slew = (a, b, up, down) => (b > a ? Math.min(b, a + up * dt) : Math.max(b, a - down * dt));
    this.thr = slew(this.thr, clamp(u.throttle, 0, 1), 4, 9);
    this.brk = slew(this.brk, clamp(u.brake, 0, 1), 4 * spec.bite, 8);
    const v = this.v;

    // --- gearbox: automatic, with the quick-shifter's short ignition cut
    const ratio = (g) => bike.ratio[g - 1];
    const wheelRpm = (v / this.tyre / (2 * Math.PI)) * 60;
    this.sinceShift += dt;
    this.shiftT = Math.max(0, this.shiftT - dt);
    if (this.thr > 0.03 && !this.held) this.neutral = false; // held: waiting for the lights
    const rpmNow = wheelRpm * ratio(this.gear);
    // how hard the bike is being ridden decides which revs it holds
    this.pace += (this.thr - this.pace) * Math.min(1, (this.thr > this.pace ? 3 : 0.12) * dt);
    const upAt = bike.up[0] + bike.up[1] * Math.max(this.thr, this.pace * 0.9);
    const downAt = bike.down[0] + bike.down[1] * this.pace + (this.brk > 0.1 ? 1600 : 0);
    if (this.sinceShift > (bike.pause ?? 0.35)) {
      if (this.gear < bike.ratio.length && rpmNow > upAt && this.thr > 0.05 && this.brk < 0.05) this.#shift(1);
      else if (this.gear > 1 && rpmNow < downAt && wheelRpm * ratio(this.gear - 1) < bike.guard) this.#shift(-1);
    }
    const r = ratio(this.gear);
    // clutch slips until the wheel catches up with the engine
    const launch = this.gear === 1 ? lerp(bike.idle, bike.launch, this.thr) : bike.idle;
    const target = this.neutral ? bike.idle + this.thr * 9000 : Math.max(wheelRpm * r, launch);
    this.rpm += (target - this.rpm) * Math.min(1, (this.sinceShift < 0.2 ? 22 : 30) * dt);
    const rpm = Math.min(this.rpm, bike.limit + 200);

    // --- forces along the road
    const cut = this.shiftT > 0 ? 0 : 1;
    let drive = 0;
    if (!this.neutral) {
      const [c0, c1] = bike.closed ?? [5, 11]; // Nm that hold it back with the throttle shut
      const closed = v > 1.5 ? (c0 + c1 * (rpm / bike.limit)) * (1 - this.thr) : 0;
      drive = this.drive((torqueAt(rpm, bike) + spec.torque(rpm)) * ram(v) * this.thr * cut - closed, r);
    }
    if (this.car) {
      this.#wheels(dt, u, drive + electrics(this, dt));
      return;
    }
    // grip shared between leaning and driving or braking
    if (this.real) {
      this.#ride(dt, u, drive);
      return;
    }
    const { road } = this;
    const lat = Math.abs(v * v * this.kappa - G * road.bank);
    const grip = (this.off ? 0.42 : 1) * (road.weight + this.press * v * v);
    const long = 9.7 * grip * Math.sqrt(Math.max(0.06, 1 - (lat / (13.2 * grip)) ** 2));
    drive = clamp(drive, -4, Math.min(long, this.lift * road.weight));
    // the brakes and the engine share what the tyres can hold
    const brake = Math.max(0, Math.min(this.brk * STOP, Math.min(long, STOP * road.weight) + Math.min(0, drive)));
    const drag = this.drag(v) + this.soft(v);
    let a = drive - (v > 0 ? brake + drag : 0) - G * Math.sin(road.slope);
    let nv = v + a * dt;
    if (nv < 0 || this.held || (nv < 0.15 && this.thr < 0.02)) nv = 0;
    a = (nv - v) / dt;
    this.accel += (a - this.accel) * Math.min(1, 14 * dt);
    this.v = nv;

    // --- steering: the input asks for a share of the tightest line
    this.#bars(this.#wish(u, this.kLimit(), dt), dt);
    this.kappa = this.steer.x * this.kLimit();
    this.#lean(this.#balance(this.kappa * nv * nv), dt);
    this.#move(dt, nv);
    this.#laps(dt, nv);
    this.#springs(dt, nv);
  }

  // Realistic mode, from the engine's push on. At walking pace the bars steer;
  // above it the bike turns because it leans.
  #ride(dt, u, engine) {
    const { limits } = this;
    const v = this.v;
    const kMax = this.kLimit();
    const s = this.#wish(u, kMax, dt);
    this.#bars(s, dt);
    const slow = v < 5;
    if (slow) limits.follow(this.#balance(this.steer.x * kMax * v * v), dt);
    const drag = v > 0 ? this.drag(v) + this.soft(v) : 0;
    const r = limits.step(this, dt, Math.max(v, 1.5), Math.max(engine, -4), v > 0 ? this.brk * (this.aids ? 9.6 : 15) : 0, s, kMax, this.aids);
    let nv = v + (r.push - drag - G * Math.sin(this.road.slope)) * dt;
    if (nv < 0 || this.held || (nv < 0.15 && this.thr < 0.02)) nv = 0;
    this.accel += ((nv - v) / dt - this.accel) * Math.min(1, 14 * dt);
    this.v = nv;
    this.kappa = slow ? this.steer.x * kMax : r.kappa;
    if (!slow) this.steer = { x: clamp(this.kappa / kMax, -1, 1), v: 0 };
    this.#lean(slow ? limits.tilt : r.lean, dt);
    this.#move(dt, nv);
    this.#laps(dt, nv);
    this.#springs(dt, nv);
    if (limits.fell && !this.fall) this.#drop(limits.fell);
  }

  #drop(kind) {
    this.falls++;
    if (this.car) startSpin(this, kind);
    else startFall(this, kind);
  }

  // The same for the car. In the easy mode it follows the wheel like a train.
  #wheels(dt, u, drive) {
    const { limits, bike } = this;
    const kMax = this.kLimit();
    const s = this.#wish(u, kMax, dt);
    this.#bars(s, dt);
    if (this.real) {
      slipStep(this, dt, this.steer.x, kMax, drive, this.aids ? bike.stop : bike.stop * 1.12, this.aids);
      settle(this, dt, limits.sideways, limits.push);
    } else {
      this.kappa = this.steer.x * kMax;
      railStep(this, dt, drive, bike.stop);
      settle(this, dt, this.v * this.v * this.kappa, this.accel);
    }
    this.#move(dt, this.v);
    this.#laps(dt, this.v);
    this.#springs(dt, this.v);
    if (limits.fell && !this.fall) this.#drop(limits.fell);
  }

  // where the rider wants to go, as a share of the tightest line
  #wish(u, kMax, dt) {
    const { track, v } = this;
    const s = clamp(u.steer, -1, 1);
    if (this.auto) return s;
    // hands off on a straight: it holds the road's direction. What the rider asks
    // for comes on top of that at once and in full, and the help fades meanwhile.
    const p = this.pos;
    const bend = Math.max(Math.abs(p.k), Math.abs(track.k[track.at(p.i + Math.round((v * 0.6) / track.step))]));
    const straight = this.off || v < 8 ? 0 : 1 - smooth(bend, 1 / 420, 1 / 250);
    const alone = Math.abs(s) > 0.004 ? 0 : straight;
    this.kept += (alone - this.kept) * (1 - Math.exp(-dt * (alone > this.kept ? 6 : straight < this.kept ? 12 : 3.5)));
    if (this.kept < 0.002) return s;
    return clamp(s + this.kept * clamp((wrap(this.yaw - p.yaw) * 0.022 + p.k) / kMax, -0.3, 0.3), -1, 1);
  }

  #bars(s, dt) {
    const b = this.steer;
    const fast = clamp(this.v / 70, 0, 1);
    const { turn } = this.spec;
    // a car's wheel only turns, nothing has to lean over first
    if (this.car) b.a = urge(s - b.x, b.v, b.a || 0, { quick: 15, stop: 60, top: (4.6 - 1.2 * fast) * turn, gain: 34, most: 46 * turn, lag: 0.025 }, dt);
    else b.a = urge(s - b.x, b.v, b.a || 0, { quick: 9.5, stop: 22, top: (2.7 - 0.1 * fast) * turn, gain: 22, most: 18 * turn, lag: 0.035 }, dt);
    b.v += b.a * dt;
    b.x = clamp(b.x + b.v * dt, -1, 1);
  }

  // lean from upright that balances a turn of `lat` m/s2 on this road
  #balance(lat) {
    const { bank, weight } = this.felt;
    return Math.atan((lat - G * Math.sin(bank)) / (G * weight)) + bank;
  }

  #lean(lean, dt) {
    this.leanRate += ((lean - this.lean) / dt - this.leanRate) * Math.min(1, 12 * dt);
    this.lean = lean;
  }

  // slowed down by grass, and far more by deep gravel, m/s2
  soft(v) {
    return this.ground === 'gravel' ? 3.4 * Math.min(1, v / 4) + 0.003 * v * v : this.off ? 1.4 + 0.004 * v * v : 0;
  }

  // along the road, or along the barrier
  #move(dt, nv) {
    const { track } = this;
    this.yaw = wrap(this.yaw - this.kappa * nv * dt);
    this.x += Math.cos(this.yaw) * nv * dt;
    this.z -= Math.sin(this.yaw) * nv * dt;
    this.dist += nv * dt;
    if (this.dist) this.run += dt;
    const p = track.locate(this.x, this.z, this.pos.i);
    this.ground = footing(track, p);
    this.off = this.ground === 'grass' || this.ground === 'gravel';
    this.loose += ((this.off ? 1 : 0) - this.loose) * (1 - Math.exp(-dt * 7));
    this.hit = Math.max(0, this.hit - dt);
    const wall = track.wall(p.i, p.off) - (this.car ? carReach(this, p) : 0.8);
    if (Math.abs(p.off) > wall) {
      // slide along the barrier
      const side = Math.sign(p.off);
      [this.x, this.z] = [this.x - Math.sin(p.yaw) * (p.off - side * wall), this.z - Math.cos(p.yaw) * (p.off - side * wall)];
      const e = wrap(this.yaw - p.yaw);
      const back = Math.abs(e) > Math.PI / 2 ? Math.PI : 0;
      // metres that the barrier comes nearer or goes away for each that a car travels
      const opens = this.car ? ((back ? -1 : 1) * (track.wall(track.at(p.i + 2), side) - track.wall(track.at(p.i - 2), side))) / (4 * track.step) : 0;
      const into = -side * Math.sin(e) > opens;
      if (into) {
        // a graze, or in realistic mode a crash
        const along = side * (back ? -1 : 1) * (0.03 - opens);
        if (this.real && !this.fall && nv * Math.abs(Math.sin(e)) > (this.car ? 5 : 2.5)) {
          this.limits.fell = 'wall';
          this.limits.askew = wrap(e - back) - along; // how it stood when it hit
        }
        const was = this.yaw;
        this.yaw = wrap(p.yaw + back + along);
        if (this.car && !this.fall && !this.limits.fell) {
          // pushed round along the barrier, which takes a moment
          this.yaw = wrap(was + clamp(wrap(this.yaw - was), -7 * dt, 7 * dt));
          this.v *= 1 - Math.min(0.55, 9 * dt) * Math.abs(Math.sin(e));
        } else {
          if (this.fall) this.v *= 0.5;
          this.v *= 1 - 0.55 * Math.abs(Math.sin(e));
          if (this.car && this.fall) this.fall.turn += wrap(was - this.yaw); // it goes on turning from where it is
          else if (this.car) this.#drop(this.limits.fell);
        }
        this.steer.x *= 0.2;
        this.steer.v = 0;
        this.hit = 0.4;
      }
      p.off = side * wall;
    }

    this.from = this.pos.i;
    this.pos = p;
    this.#stand(dt);
  }

  #laps(dt, nv) {
    const { track, from, pos: p } = this;
    if (this.lapOn) {
      this.lapTime += dt;
      const c = Math.floor(p.i / SPLIT);
      if (p.i >= from && p.i - from < 40 && this.split[c] === undefined) {
        // when it was passed, between two steps
        this.split[c] = this.lapTime - clamp((p.s - splitAt(track, c, 1e9)) / Math.max(1, nv), 0, dt);
        this.line[c] = p.off;
      }
    }
    const q = p.i / track.n;
    if (q > 0.4 && q < 0.6) this.half = true;
    if (from > track.n * 0.9 && p.i < track.n * 0.1) {
      const over = clamp(p.s / Math.max(1, nv), -0.3, 0.3); // time since the line itself
      if (this.lapOn && this.half) {
        this.lap++;
        this.last = this.lapTime - over;
        // only laps ridden by hand count as the best
        const notes = [...Array(Math.ceil(track.n / SPLIT))];
        this.lastSplit = notes.map((_, c) => this.split[c] ?? -1).concat(this.last);
        this.lastLine = notes.map((_, c) => this.line[c] ?? p.off).concat(p.off);
        this.lastLead = this.lead;
        if (!this.helped && (!this.best || this.last < this.best)) {
          this.best = this.last;
          this.bestSplit = this.lastSplit;
          this.bestLine = this.lastLine;
          this.bestLead = this.lead;
        }
      }
      this.lapOn = true;
      this.lapTime = over;
      this.lapFrom = nv;
      this.split = [0];
      this.line = [p.off];
      // from the grid: seconds between moving off and the line
      this.lead = this.dist < 20 ? this.run - over : 0;
      this.half = this.helped = false;
      this.falls = 0;
    } else if (from < track.n * 0.1 && p.i > track.n * 0.9) this.lapOn = false; // rolled back over the line

  }

  // suspension: weight moves with braking and power, corners load both
  #springs(dt, nv) {
    const { spec } = this;
    if (this.car) { // hard springs, squeezed by the air
      const air = this.press * nv * nv * (1 - 0.42 * this.limits.flat);
      const rough = nv < 0.5 ? 0 : Math.min(1, nv / 40) * (this.off ? 0.009 : this.ground === 'kerb' ? 0.0042 : 0.0011);
      const bump = (d) => rough * (Math.sin(d * 1.9) + Math.sin(d * 4.7 + 1) * 0.6 + Math.sin(d * 9.1 + 2) * 0.3);
      spring(this.front, clamp(air * 0.0062 - this.limits.push * 0.00034 + (this.road.weight - 1) * 0.004 + bump(this.dist + this.bike.cg.L), -0.012, 0.026), 34, 0.5, dt);
      spring(this.rear, clamp(air * 0.0092 + this.limits.push * 0.0003 + (this.road.weight - 1) * 0.005 + bump(this.dist), -0.014, 0.034), 31, 0.5, dt);
      this.shake.x = clamp(rough * 0.6 * (Math.sin(this.dist * 2.3) + Math.sin(this.dist * 1.1 + 1)), -0.012, 0.012);
      const stop = this.fall ? Math.max(0, 1 - this.fall.t * 1.6) : 1;
      this.spin.f = (this.spin.f + (nv / this.bike.wheelR[0]) * stop * (this.limits.locked ? 0.05 : 1) * dt) % (Math.PI * 2);
      this.spin.r = (this.spin.r + (nv / this.bike.wheelR[1]) * stop * (this.real && this.limits.use.r > 1.02 && this.thr > 0.1 ? 1 + (this.limits.use.r - 1) * 1.6 : 1) * dt) % (Math.PI * 2);
      return;
    }
    const { bank, weight } = this.road;
    const load = this.fall ? 0 : weight / Math.cos(this.lean - bank) - 1;
    const rough = nv < 0.5 ? 0 : Math.min(1, nv / 30) * (this.off ? 0.011 : this.ground === 'kerb' ? 0.0045 : 0.0011);
    const bump = (d) => rough * (Math.sin(d * 1.9) + Math.sin(d * 4.7 + 1) * 0.6 + Math.sin(d * 9.1 + 2) * 0.3);
    spring(this.front, clamp(-this.accel * 0.0046 + load * 0.035 + bump(this.dist + this.bike.cg.L), -0.03, 0.05), 15, 0.55, dt);
    spring(this.rear, clamp(this.accel * 0.0026 + load * 0.028 + bump(this.dist), -0.03, 0.042), 14, 0.55, dt);
    // Bars: on hard drive the front wheel is light and every bump makes it
    // twitch about the steering axis, until friction or a damper stops it.
    const light = clamp((this.accel - 2) / 4, 0, 1) * clamp((nv - 12) / 12, 0, 1) + (this.off ? 0.6 * clamp(nv / 12, 0, 1) : 0);
    const d = this.dist;
    const kick = light * 6 * (Math.sin(d * 1.9) + Math.sin(d * 1.07 + 1) + Math.sin(d * 0.63 + 2)) * (0.6 + 0.4 * Math.sin(d * 0.11));
    this.shake.v += (kick - 1936 * this.shake.x - 88 * spec.damping * this.shake.v) * dt;
    this.shake.x = clamp(this.shake.x + this.shake.v * dt, -0.03, 0.03);
    const turn = this.fall ? Math.max(0, 1 - this.fall.t * 0.5) : 1; // wheels in the air run down
    const { wash, locked, use } = this.limits;
    this.spin.f = (this.spin.f + (nv / 0.3) * turn * (locked ? 0.05 : 1 - 0.1 * wash) * dt) % (Math.PI * 2);
    this.spin.r = (this.spin.r + (nv / 0.315) * turn * (this.real && use.r > 1 ? 1 + (use.r - 1) * 1.5 : 1) * dt) % (Math.PI * 2);
  }

  #shift(d) {
    this.gear += d;
    this.sinceShift = 0;
    this.shiftT = d > 0 ? 0.055 * this.spec.shift[0] : 0.09 * this.spec.shift[1];
  }

  // front wheel's steering angle, + to the right, with the push the other
  // way that tips a motorcycle into a corner
  get steerAngle() {
    if (this.car) return this.fall ? clamp(this.fall.side * Math.min(1, this.fall.t * 3), -1, 1) * 0.2 : this.limits.angle;
    if (this.fall) return clamp(this.fall.side * this.fall.t * 1.2, -0.4, 0.4);
    // the line itself holds the countersteering, and a slide is caught with it
    if (this.real && this.v > 5) return clamp(Math.atan(this.bike.cg.L * this.kappa * Math.cos(this.lean - this.road.bank)) * 1.1 - this.limits.slide, -0.47, 0.47);
    const c = clamp(this.v / 12, 0, 1);
    return clamp(Math.atan(this.bike.cg.L * this.kappa * Math.cos(this.lean - this.road.bank)) * 1.1 - this.leanRate * 0.018 * c, -0.47, 0.47);
  }
}
