// Driving model of the racing car (bikes.js: car): downforce, four wheels, an
// electric motor beside the engine, flaps that lie down on the straights. Used
// by RideSim in ride-physics.js, with the same signs: curves are + to the right.
// No rendering in here.
//
// Figures: FIA 2026 technical regulations (weight, power of both motors against
// speed, size of the battery); grip and downforce are fitted to published
// speeds of the cars in fast and slow corners (see the README).
import { G } from './ride-real.js';

const { abs, asin, atan, cos, exp, hypot, max, min, sign, sin, sqrt, tan } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const left = (hold, used) => sqrt(max(0, hold * hold - used * used)); // of a circle of grip

const MU = 1.74; // warm soft slicks at the car's own weight ...
const SAG = 0.14; // ... and how it falls as downforce presses them harder
const ROUGH = 0.4; // share of that on grass and gravel
const HALF_BATTERY = 4e6; // J that may go in and out of the battery
export const MOTOR = 350e3; // W, the electric one
const FLAT = { drag: 0.3, down: 0.42 }; // share that goes when the flaps lie down
const FAST = 97; // m/s, nobody gets there
const LOCK = 0.36; // rad, full lock of the front wheels
const K2 = 1.42; // m2, square of the car's radius of gyration
const CURVE = 1.5; // shape of the tyre's side force against its slip angle
const STIFF = { f: tan(Math.PI / 2 / CURVE) / 0.098, r: tan(Math.PI / 2 / CURVE) / 0.09 }; // its peak: 5.6 and 5.2 degrees
const AERO_FRONT = 0.452;

// share of the best grip at a tyre temperature, C
export const slickWarmth = (t) => 1 - (t < 88 ? 0.2 * min(1, (88 - t) / 60) ** 1.6 : t > 112 ? min(0.16, 0.1 * ((t - 112) / 30) ** 1.5) : 0);
const mu = (weight) => MU * max(0.3, weight) ** -SAG;

// the electric motor's power at v, W: less and less from 290 km/h, none at 345
export function motorAt(v) {
  const k = v * 3.6;
  return k < 290 ? MOTOR : k < 340 ? (1800 - 5 * k) * 1000 : k < 345 ? (6900 - 20 * k) * 1000 : 0;
}

// what the tyres hold in all at v, m/s2, with that much weight on them already
export const holds = (spec, press, weight, v) => {
  const w = weight + press * v * v;
  return mu(w) * spec.grip * G * w;
};

// Speeds along the racing line of `track`, as Track.speeds gives them for a bike.
export function carSpeeds(track, spec, press, share = 0.93) {
  const { n, lineK, step } = track;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = cornerSpeed(track, spec, press, i, share);
  for (let i = 2 * n; i >= 0; i--) {
    const [a, b] = [track.at(i), track.at(i + 1)];
    const w = track.weight(b, v[b]);
    const all = holds(spec, press, w, v[b]) * share;
    const lat = max(0, abs(lineK[b]) * v[b] * v[b] - track.help(b));
    const stop = min(47, max(0.1 * all, 0.9 * left(all, lat))) + (0.6 * spec.cda * v[b] * v[b]) / spec.mass + track.uphill(b);
    v[a] = min(v[a], sqrt(v[b] * v[b] + 2 * max(1.5, stop) * step));
  }
  return v;
}
// fastest through sample i of the line
export function cornerSpeed(track, spec, press, i, share = 0.93) {
  const k = abs(track.lineK[i]);
  const ok = (v) => k * v * v - track.help(i) <= share * holds(spec, press, track.weight(i, v), v);
  if (ok(FAST)) return FAST;
  let [a, b] = [3, FAST];
  for (let q = 0; q < 14; q++) {
    const m = (a + b) / 2;
    if (ok(m)) a = m;
    else b = m;
  }
  return a;
}

// The car's own state, with the names that the bikes' Limits has.
export class CarLimits {
  constructor() {
    this.heat = { f: 84, r: 86 }; // straight off the blankets, C
    this.charge = 1; // of the battery
    this.reset();
  }

  reset() {
    this.tilt = this.tiltRate = 0;
    this.pitch = this.pitchRate = 0;
    this.push = 0;
    this.slide = 0; // where the car points against where it goes, rad, + to the right
    this.turn = 0; // how fast it turns, rad/s
    this.angle = 0; // of the front wheels, rad
    this.wash = this.locked = 0;
    this.use = { f: 0, r: 0 };
    this.tc = this.abs = 0;
    this.hang = 0;
    this.flat = 0; // flaps: 0 corner mode, 1 straight mode
    this.side = 0; // m/s2 felt sideways
    this.glow = 0; // of the brake discs, 0..1
    this.fell = null;
  }
}

const pressOf = (sim) => sim.press * (1 - FLAT.down * sim.limits.flat);
export const dragOf = (sim) => 1 - FLAT.drag * (sim.limits.flat ?? 0);

// tightest curve at this speed: the steering lock, then the tyres
export function carLimit(sim, side) {
  const v = max(0.5, sim.v);
  const { weight, bank } = sim.felt;
  const { heat } = sim.limits;
  const warm = sim.real ? min(slickWarmth(heat.f), slickWarmth(heat.r)) : 1;
  const lat = 0.965 * holds(sim.spec, pressOf(sim), weight, v) * warm * (1 - (1 - ROUGH) * sim.loose) + G * bank * side;
  return min(1 / 9.6, max(1, lat) / (v * v));
}

// what the electric motor gives (or takes from the wheels, < 0) at such a charge
function wattsOf(sim, charge) {
  const { v } = sim;
  if (sim.thr > 0.6 && sim.brk < 0.02) return motorAt(v) * clamp((sim.thr - 0.6) / 0.35, 0, 1) * clamp(charge / 0.06, 0, 1) * clamp(charge * 3 + (74 - v) / 30, 0.12, 1) * clamp((v - 6) / 10, 0.25, 1); // the last of it is kept for the way out of corners
  if (sim.brk > 0.02) return -MOTOR * min(1, sim.brk * 2);
  return sim.thr < 0.25 && v > 18 ? -170e3 * (1 - sim.thr * 4) : 0;
}

// how hard it works, 0..1, for the ear; a car in a film does not know its battery
export const hums = (sim) => (sim.car && !sim.neutral && !sim.fall && sim.v > 3 ? min(1, abs(wattsOf(sim, sim.limits.charge ?? 0.6)) / MOTOR) : 0);

// flaps, battery and electric motor; gives the motor's push, m/s2 (< 0: it
// charges the battery)
export function electrics(sim, dt, u) {
  const L = sim.limits;
  const { v, spec } = sim;
  const open = v > 45 && sim.thr > 0.85 && sim.brk < 0.02 && abs(v * v * sim.kappa) < 11 && !sim.off && !sim.fall;
  L.flat = clamp(L.flat + (open ? 1 / 0.4 : -1 / 0.25) * dt, 0, 1);
  if (sim.neutral || sim.fall || v < 3) return 0;
  let watts = wattsOf(sim, L.charge);
  if (watts < 0 && L.charge >= 1) watts = 0;
  L.charge = clamp(L.charge - (watts * dt * (watts > 0 ? 1.04 : 0.93)) / HALF_BATTERY, 0, 1);
  // under braking it is part of what the brakes do, not on top of it
  return sim.brk > 0.02 ? 0 : (watts * 0.96) / (max(v, 5) * spec.mass);
}

// What the bodywork does with all that: heave, roll and dive are small and hard.
function body(sim, dt, side, push) {
  const L = sim.limits;
  L.side += (side - L.side) * (1 - exp(-dt * 14));
  L.push += (push - L.push) * (1 - exp(-dt * 14));
  const lean = sim.road.bank - clamp(L.side * 0.00042, -0.02, 0.02); // outwards
  sim.leanRate += ((lean - sim.lean) / dt - sim.leanRate) * min(1, 12 * dt);
  sim.lean = L.tilt = lean;
  const heat = sim.brk > 0.05 ? min(1, (sim.brk * sim.v) / 62) : 0;
  L.glow += (heat - L.glow) * (1 - exp(-dt * (heat > L.glow ? 1.7 : 0.55)));
}

const share = (used, hold) => (hold > 0.3 ? used / hold : used > 0.3 ? 1.2 : 0);

// One step on its line as if on rails, never past the tyres. drive: push of both
// motors, m/s2; steer: share of the tightest curve, already eased
export function railStep(sim, dt, drive, stop) {
  const L = sim.limits;
  const { v, road, spec } = sim;
  const press = pressOf(sim);
  const all = holds(spec, press, road.weight, max(v, 1)) * (sim.off ? ROUGH : 1);
  const lat = abs(v * v * sim.kappa - G * road.bank);
  const long = max(0.16 * all, left(all, 0.94 * lat));
  const { cg } = sim.bike;
  // only the rear wheels drive, and the push itself loads them
  const rear = 1 - cg.b / cg.L;
  const push = min(drive, (long * rear) / (1 - (all / G) * (cg.h / cg.L) * 0.6));
  const brake = min(sim.brk * stop, long * 0.94);
  let a = push - (v > 0 ? brake + sim.drag(v) + sim.soft(v) : 0) - G * sin(road.slope);
  let nv = v + a * dt;
  if (nv < 0 || sim.held || (nv < 0.15 && sim.thr < 0.02)) nv = 0;
  a = (nv - v) / dt;
  sim.accel += (a - sim.accel) * min(1, 14 * dt);
  sim.v = nv;
  const ease = 1 - exp(-dt * 18);
  L.use.f += (min(1, share(hypot(lat, brake), all)) - L.use.f) * ease;
  L.use.r += (min(1, share(hypot(lat, max(push / rear, brake)), all)) - L.use.r) * ease;
  // a hint of the angle that the tyres need
  L.slide += (clamp((v * v * sim.kappa) / all, -1, 1) * 0.022 * clamp(v / 25, 0, 1) - L.slide) * (1 - exp(-dt * 9));
  L.angle = atan(cg.L * sim.kappa) + 0.028 * clamp((v * v * sim.kappa) / all, -1, 1) * clamp(v / 20, 0, 1);
  L.tc = L.abs = 0;
  return nv;
}
export const settle = body;

const force = (hold, stiff, slip) => hold * sin(CURVE * atan(stiff * slip));
const slipFor = (part, stiff) => sign(part) * tan(asin(min(0.985, abs(part))) / CURVE) / stiff;

// One step with every tyre on its own limit: the car can run wide, slide and
// spin. steer: -1..1 of the tightest curve kMax. Gives the new speed; the
// curve goes to sim.kappa.
export function slipStep(sim, dt, steer, kMax, drive, stop, aids) {
  const L = sim.limits;
  const { road, spec, bike } = sim;
  const { cg } = bike;
  const [b, a] = [cg.b, cg.L - cg.b];
  const n = Math.max(1, Math.ceil(dt * 480));
  const h = dt / n;
  const press = pressOf(sim) * G;
  const ground = spec.grip * (sim.off ? ROUGH : 1);
  const [warmF, warmR] = [slickWarmth(L.heat.f), slickWarmth(L.heat.r)];
  const still = b / cg.L; // share of the weight in front
  const down = G * sin(road.bank);
  const drag = sim.drag(sim.v) + sim.soft(sim.v) + G * sin(road.slope);
  const turns = spec.turn;
  let { v } = sim;
  let [lampT, lampB, useF, useR, spun, lock, sideways] = [0, 0, 0, 0, 0, 0, 0];
  let long = 0;
  let [heldF, heldR] = [L.bf ?? 0, L.br ?? 0]; // what brakes and power took a moment ago
  const most = aids ? 0.955 : 1.03; // how near the limit the driver dares to go
  for (let q = 0; q < n; q++) {
    const fast = max(v, 2.5);
    // --- weight on each axle, per kilogram of car
    const w = G * road.weight;
    const air = press * v * v;
    const shift = clamp((L.push * cg.h) / cg.L, -0.3 * w, 0.4 * w);
    const nf = max(0.05 * w, w * still + air * AERO_FRONT - shift);
    const nr = max(0.05 * w, w * (1 - still) + air * (1 - AERO_FRONT) + shift);
    const holdF = mu(nf / (G * still)) * ground * warmF * nf * (1 - 0.12 * L.wash);
    const holdR = mu(nr / (G * (1 - still))) * ground * warmR * nr;

    // --- where the driver wants to go, and the angle of the wheels for it
    // (nobody asks for more side force than each axle has to spare)
    const room = most * min(left(holdF, 0.97 * heldF) / still, left(holdR, 0.97 * heldR) / (1 - still));
    const lat = clamp(steer * kMax * v * v - down, -room, room);
    const want = v > 4 ? (lat + down) / (v * v) : steer * kMax;
    const loose = clamp((v - 4) / 6, 0, 1); // at walking pace it just rolls
    const alphaF = slipFor((lat * still) / holdF, STIFF.f) * loose;
    const alphaR = slipFor((lat * (1 - still)) / holdR, STIFF.r) * loose;
    const calm = alphaR - b * want; // the slide that belongs to this corner
    // a tail that steps out further is caught by turning into the slide
    const catch_ = (L.slide - calm) * (aids ? 1.05 : 0.72) + (L.turn - want * v) * (aids ? 0.075 : 0.045);
    const goal = clamp(cg.L * want + alphaF - alphaR - catch_ * loose, -LOCK, LOCK);
    L.angle += clamp(goal - L.angle, -2.5 * turns * h, 2.5 * turns * h);

    // --- side forces: slip angle of each axle
    const drift = -tan(clamp(L.slide, -1.2, 1.2)); // sideways against forwards
    const slipF = L.angle - atan(drift + (a * L.turn) / fast);
    const slipR = -atan(drift - (b * L.turn) / fast);
    let sideF = force(holdF, STIFF.f, slipF) * loose;
    let sideR = force(holdR, STIFF.r, slipR) * loose;

    // --- brakes, three fifths in front; ABS lets go before a wheel locks
    const ask = v > 0 ? sim.brk * stop : 0;
    let bf = ask * clamp(nf / (nf + nr) + 0.02, 0.4, 0.72);
    let br = ask - bf;
    const freeF = left(holdF * 0.985, sideF);
    const freeR = left(holdR * 0.985, sideR);
    if (aids) {
      const [cf, cr] = [max(freeF, 0.35 * holdF), max(freeR, 0.3 * holdR)];
      if (bf > cf * 1.02) lampB = 1;
      bf = min(bf, cf);
      br = min(br, cr);
    }
    if (bf > holdF * 1.01) {
      bf = 0.8 * holdF; // locked: it slides straight on
      sideF *= 0.3;
      lock = 1;
    } else sideF = sign(sideF) * min(abs(sideF), left(holdF, bf));
    // --- power on the rear wheels
    let d = drive;
    if (d > 0 && aids) {
      const cap = max(0.12 * holdR, left(holdR * 0.97, sideR)) * clamp(1.25 - 3.2 * max(0, abs(L.slide - calm) - 0.05), 0.15, 1);
      if (d > cap * 1.02) lampT = 1;
      d = min(d, cap);
    }
    let pushR = d - br;
    if (abs(pushR) > holdR * 1.01) {
      pushR = sign(pushR) * 0.86 * holdR; // spinning or locked
      sideR *= 0.42;
      spun = 1;
    } else sideR = sign(sideR) * min(abs(sideR), left(holdR, pushR));

    heldF = bf;
    heldR = pushR;
    // --- and what comes of it, along and across where the car goes
    const [ca, sa] = [cos(L.angle), sin(L.angle)];
    const fx = pushR - bf * ca - sideF * sa;
    const fy = sideF * ca - bf * sa + sideR;
    const [cs, ss] = [cos(L.slide), sin(L.slide)];
    long = fx * cs - fy * ss - (v > 0 ? drag : drag - sim.soft(v));
    const across = fy * cs + fx * ss + down;
    sideways = across - down;
    L.turn += (((a * (sideF * ca - bf * sa) - b * sideR) / K2) * loose - (loose < 1 ? (L.turn - (v * tan(L.angle)) / cg.L) * (1 - loose) * 60 : 0)) * h;
    const curve = loose < 1 ? across * loose + (1 - loose) * ((v * v * tan(L.angle)) / cg.L) : across;
    L.slide += (L.turn - curve / fast) * h;
    if (loose < 1) L.slide *= exp(-(1 - loose) * 12 * h);
    sim.kappa = clamp(curve / (fast * fast), -1 / 5, 1 / 5);
    v = max(0, v + long * h);
    L.push += (long + drag - L.push) * (1 - exp(-h * 20));

    useF = max(useF, share(hypot(sideF, lock ? ask * 0.6 : bf), holdF));
    useR = max(useR, spun ? 1.2 : share(hypot(sideR, pushR), holdR));
  }
  L.bf = heldF;
  L.br = heldR;
  if (sim.held || (v < 0.15 && sim.thr < 0.02)) v = 0;
  sim.accel += ((v - sim.v) / dt - sim.accel) * min(1, 14 * dt);
  sim.v = v;

  const ease = 1 - exp(-dt * 18);
  L.use.f += (min(1.3, useF) - L.use.f) * ease;
  L.use.r += (min(1.3, useR) - L.use.r) * ease;
  L.tc += (lampT - L.tc) * (1 - exp(-dt * (lampT ? 40 : 5)));
  L.abs += (lampB - L.abs) * (1 - exp(-dt * (lampB ? 40 : 5)));
  const wide = useF > 0.985 && abs(steer) > 0.6 ? 1 : 0;
  L.wash += ((lock ? 1 : wide * 0.5) - L.wash) * (1 - exp(-dt * 6));
  L.locked = lock ? L.locked + dt : max(0, L.locked - 3 * dt);

  // --- tyres warm up with work, cool in the air
  const cool = (t) => (t - 32) * 0.0125 * (1 + v / 45) * (1 + max(0, t - 100) / 30);
  const work = (u, s) => 0.105 * v * min(1.2, u) ** 2 + 1.1 * v * s;
  L.heat.f += (work(L.use.f, lock ? 0.2 : 0) - cool(L.heat.f)) * dt;
  L.heat.r += (0.72 * work(L.use.r, spun ? 0.14 : max(0, abs(L.slide) - 0.1)) - cool(L.heat.r)) * dt;

  if (abs(L.slide) > 1.05 && v > 7) L.fell = 'spin';
  L.sideways = sideways;
  return v;
}

// ---------------------------------------------------------------- off the road
// kind: 'spin' 'wall'. The car stays on its wheels and the driver in it.
export function startSpin(sim, kind) {
  const L = sim.limits;
  // from a barrier it turns away with its nose
  const wall = kind === 'wall';
  const to = wall ? -sign(sim.pos.off) : sign(L.slide) || sign(sim.kappa) || 1;
  sim.fall = {
    kind, car: true, side: to, air: 0,
    turn: (wall && L.askew || 0) - L.slide,
    rate: -to * (wall ? 2.4 : max(2.2, abs(L.turn))),
    v0: max(5, sim.v), t: 0, rest: 0, from: sim.v,
  };
  L.slide = L.turn = L.askew = 0;
}
// metres from its middle to what stands out furthest towards the barrier: its
// flank, or its nose or tail when it stands across; p: its place on the road
export function carReach(sim, p) {
  const a = sim.yaw + (sim.fall ? sim.fall.turn : -(sim.limits.slide || 0)) - p.yaw;
  const nose = -sign(p.off) * sin(a);
  return 0.1 + 0.95 * abs(cos(a)) + (nose > 0 ? 2.8 : 2.2) * abs(nose);
}
export function spinStep(sim, dt) {
  const f = sim.fall;
  const L = sim.limits;
  f.t += dt;
  const nv = max(0, sim.v - ((sim.ground === 'gravel' ? 12 : sim.off ? 5.5 : 9.5) + (f.kind === 'wall' ? 4 : 0) + sim.drag(sim.v) + G * sin(sim.road.slope)) * dt);
  f.turn += f.rate * min(1, (1.4 * nv) / f.v0) * dt;
  L.use.f = L.use.r = nv > 1 ? 1.2 : 0;
  L.tc = L.abs = 0;
  sim.accel += ((nv - sim.v) / dt - sim.accel) * min(1, 14 * dt);
  sim.v = nv;
  sim.kappa = 0;
  sim.thr = sim.brk = 0;
  sim.rpm += (sim.bike.idle - sim.rpm) * min(1, 6 * dt);
  body(sim, dt, 0, 0);
  if (nv < 0.05) f.rest += dt;
}
