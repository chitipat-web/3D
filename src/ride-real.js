// Realistic mode: what each tyre can hold, and what happens past that point.
// Weight moves between the wheels, tyres warm up, slide and let go, the front
// or rear wheel leaves the road, and the bike can fall. No rendering in here.
// Signs as in ride-physics.js: lean and curves are + to the right.

export const G = 9.81;
const MU = 1.25; // warm sports tyres on dry tarmac: a lean of about 51 degrees
const LOCKED = 0.65; // share of the grip a locked wheel keeps: 0.7-0.9 against a peak of 1.2 in TRL's tests
const GRASS = 0.42; // share of that on the grass
const BODY = 2.2; // how hard body weight alone rolls the bike, rad/s2
const LAG = 0.04; // s for the arms and the tyres to build up a push
const LEANT = 0.93; // share of the grip that a rider dares to lean on
const CARE = 3.5; // rad/s for each rad still left up to there: the last of it goes slowly
const DOWN = 1.32; // lying on its side, rad
const { abs, atan, cos, exp, hypot, max, min, sign, sin, sqrt, tan } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const left = (hold, used) => sqrt(max(0, hold * hold - used * used)); // of a circle of grip

// share of the best grip at a tyre temperature, C
export const warmth = (t) => 1 - (t < 85 ? 0.12 * ((85 - t) / 50) ** 2 : t > 105 ? Math.min(0.14, 0.1 * ((t - 105) / 40) ** 2) : 0);

// How a rider and the tyres bring something to where it should be: they do not
// push at once with all they have, but build it up within `lag` seconds, and let
// go in time to come to rest there. err: how far it still is, rate: how fast it
// is moving, was: the push so far; most: push to slow it down, go: to set it off.
// Gives the push now, per s2.
export function urge(err, rate, was, { quick, stop, top, gain, most, go = most, lag }, dt) {
  const r = rate + lag * was; // what it comes to with the push already there
  const e = err - lag * rate;
  const to = sign(e) * min(quick * abs(e), sqrt(stop * abs(e)), top);
  return was + (clamp(gain * (to - r), e > 0 ? -most : -go, e > 0 ? go : most) - was) * (1 - exp(-dt / lag));
}

export class Limits {
  constructor() {
    this.heat = { f: 60, r: 62 }; // after a gentle lap out, C
    this.reset();
  }

  // upright and rolling straight; the tyres stay as warm as they are
  reset() {
    this.tilt = 0; // lean of bike and rider together, rad
    this.tiltRate = 0;
    this.effort = 0; // of the rider and the tyres to change it, rad/s2
    this.load = { x: 0, v: 0 }; // push the suspension has taken up, m/s2
    this.push = 0;
    this.pitch = 0; // + front wheel up, - rear wheel up, rad
    this.pitchRate = 0;
    this.slide = 0; // tail stepping out, rad
    this.wash = 0; // front tyre sliding, 0..1
    this.locked = 0; // seconds with the front wheel locked
    this.use = { f: 0, r: 0 }; // share of the grip in use
    this.tc = 0; // traction control and ABS at work, 0..1
    this.abs = 0;
    this.hang = 0;
    this.fell = null;
  }

  // the hardest corner that a rider asks of the tyres as warm as they are, m/s2
  dare(grip) {
    return LEANT * MU * G * grip * min(warmth(this.heat.f), warmth(this.heat.r));
  }

  // One step. drive: what the engine asks of the rear tyre, brake: what the
  // rider asks of the brakes, m/s2; steer: -1..1; kMax: tightest curve.
  // Gives { push, kappa, lean }.
  step(sim, dt, v, drive, brake, steer, kMax, aids) {
    const { road } = sim;
    const CG = sim.bike.cg; // of the bike with its rider
    const g = G * (road.weight + sim.press * v * v);
    const fall = G * sin(road.bank); // pulls the bike down a banked road
    const lean = this.tilt - road.bank; // as the tyres have it
    const ground = MU * sim.spec.grip * (sim.off ? GRASS : 1);
    const muF = ground * warmth(this.heat.f) * (1 - 0.1 * this.wash);
    const muR = ground * warmth(this.heat.r) * (1 - 0.3 * clamp((abs(this.slide) - 0.12) / 0.4, 0, 1)); // holds best sliding a little
    const c = cos(lean);
    const he = CG.h * c;

    // --- weight on each tyre, once the suspension has moved
    const { load } = this;
    load.v += (400 * (this.push - load.x) - 32 * load.v) * dt;
    load.x += load.v * dt;
    let nf = clamp(g * (CG.b / CG.L) - (load.x * he) / CG.L, 0, g);
    if (this.pitch > 0) nf = 0;
    if (this.pitch < 0) nf = g;
    const holdF = muF * nf;
    const holdR = muR * (g - nf);

    // Both tyres run at much the same slip, so each takes the corner in
    // proportion to the weight on it.
    const front = nf / g;
    const hold = g * abs(tan(lean)); // what the lean asks for, m/s2

    // --- brakes
    let bf = brake * 0.9;
    let br = brake * 0.1 + clamp(-drive, 0, 2.2); // the slipper clutch gives way past that
    let lamp = 0;
    if (aids && v > 1.5) {
      // KIBS: lets go before a wheel locks or the rear lifts. It knows nothing
      // of the lean, so in a corner it helps but cannot save everything. Its
      // limit is set by the stopping distance testers got, not the best a very
      // good rider could do.
      br = min(br, left(holdR, 1.05 * hold * (1 - front)));
      const cap = min(max(left(holdF, 1.05 * hold * front), 0.5 * holdF), max(0, (0.8 * g * (CG.L - CG.b)) / he - br));
      if (bf > cap) [bf, lamp] = [cap, 1];
    }
    const lock = bf > holdF && v > 1.5;
    if (lock) bf = LOCKED * ground * nf;
    this.locked = lock && v > 4 ? this.locked + dt : max(0, this.locked - 3 * dt);
    br = min(br, holdR);
    this.abs += (lamp - this.abs) * (1 - exp(-dt * (lamp ? 40 : 5)));

    // --- power
    let d = max(0, drive);
    lamp = 0;
    if (aids) {
      // KTRC: a small slide out of a corner, a small wheelie when upright
      const p = max(0, this.pitch);
      const over = (g * (CG.b * cos(p) - he * sin(p))) / (he * cos(p) + CG.b * sin(p));
      const cap = max(0, min(left(holdR, 1.05 * hold * (1 - front)), abs(lean) > 0.3 ? 0.92 * over : over + (0.09 - p) * 22 - this.pitchRate * 7));
      if (d > cap) {
        if (d > cap * 1.03 + 0.2) lamp = 1;
        d = cap;
      }
    }
    const spin = d > holdR;
    if (spin) d = 0.88 * holdR;
    this.tc += (lamp - this.tc) * (1 - exp(-dt * (lamp ? 40 : 5)));

    // --- how the rider wants to lean. To lean one way the tyres first push the
    // other way (countersteering); body weight and the wheels' spin do part of
    // the work. Picking the bike up asks for grip on top of the corner's, so
    // near the limit the rider can only take what is left.
    const freeF = left(holdF, bf);
    const freeR = left(holdR, max(d, br));
    const free = min(front > 0.02 ? freeF / front : 99, front < 0.98 ? freeR / (1 - front) : 99);
    // nobody leans further than the brakes and the power leave grip for
    const most = atan(min(LEANT * ground * min(warmth(this.heat.f), warmth(this.heat.r)), (0.95 * free) / g));
    const want = clamp(atan((steer * kMax * v * v - fall) / g), -most, most);
    const { turn } = sim.spec;
    const room = max(0, most - sign(want - lean) * lean);
    const fast = min((2.1 - 0.8 * clamp(v / 70, 0, 1)) * turn, CARE * room); // rad/s, a fast bike resists more
    this.effort = urge(want - lean, this.tiltRate, this.effort, { quick: 7.5, stop: 6.5, top: fast, gain: 20, most: 14 * turn, go: 7 * turn, lag: LAG }, dt);
    let roll = this.effort;
    const body = clamp(roll, -BODY, BODY);
    const side = sign(lean) || 1;
    const up = side * (body - roll); // > 0: the tyres help to pick it up
    if (up > 0) roll = body - side * min(up, (max(0, 0.97 * free - hold) * c) / CG.h);
    else roll = body - side * max(up, (-(0.97 * free + hold) * c) / CG.h);
    const need = g * tan(lean) - (CG.h / c) * (roll - body);
    const needF = abs(need) * front;
    const needR = abs(need) * (1 - front);

    // --- what is left for the corner
    const gotF = min(needF, freeF);
    const gotR = min(needR, freeR);
    const lossF = needF > 0.5 ? 1 - gotF / needF : 0;
    const lossR = needR > 0.5 ? 1 - gotR / needR : 0;
    const share = (used, hold) => (hold > 0.3 ? used / hold : used > 0.3 ? 1.2 : 0);
    const ease = 1 - exp(-dt * 18);
    this.use.f += (min(1.3, share(hypot(needF, lock ? brake : bf), holdF)) - this.use.f) * ease;
    this.use.r += (min(1.3, spin ? 1.2 : share(hypot(needR, max(d, br)), holdR)) - this.use.r) * ease;
    const lat = sign(need) * (gotF + gotR);
    this.wash += ((lossF > 0.02 ? 1 : 0) - this.wash) * (1 - exp(-dt * (lossF > 0.02 ? 6 : 5)));

    // --- the tail steps out, and comes back when the tyre grips again
    const was = abs(this.slide);
    if (lossR > 0 || spin) this.slide += (side * lossR * 3.4 + (spin ? sin(sim.dist * 0.31) * 0.5 : 0) - this.slide * (d > 0 ? 1.2 : 2.2)) * dt;
    else this.slide *= exp(-dt * 6);
    if (lossR === 0 && was > 0.12 && v > 9 && abs(this.slide) < was) {
      if (was > 0.3) this.fell = 'high';
      else this.tiltRate -= side * was * 9 * dt * 6; // a kick, but it holds
    }

    // --- lean: held up by the tyres; without enough grip it goes down
    this.tiltRate += ((g * sin(lean) - lat * c) / CG.h + body) * dt;
    this.tilt += this.tiltRate * dt;

    // --- wheels leaving the road
    const push = d - bf - br;
    this.push = push;
    const p = this.pitch;
    if (p > 0 || (p === 0 && load.x * he > g * CG.b)) {
      this.pitchRate += ((push * (he * cos(p) + CG.b * sin(p)) - g * (CG.b * cos(p) - he * sin(p))) / 1.03) * dt;
      this.pitch = p + this.pitchRate * dt;
      if (this.pitch <= 0) this.#land(sim.front);
    } else if (p < 0 || (p === 0 && -load.x * he > g * (CG.L - CG.b))) {
      const q = -p;
      const b = CG.L - CG.b;
      this.pitchRate -= ((-push * (he * cos(q) + b * sin(q)) - g * (b * cos(q) - he * sin(q))) / 1.26) * dt;
      this.pitch = p + this.pitchRate * dt;
      if (this.pitch >= 0) this.#land(sim.rear);
    }

    // --- tyres warm up with work, cool in the air
    const air = (t) => (t - 30) * 0.011 * (1 + v / 30) * (0.6 + (t - 30) / 125);
    const work = (u, s) => 0.115 * v * min(1.2, u) ** 2 + 0.9 * v * s;
    this.heat.f += (work(this.use.f, this.wash * 0.05) - air(this.heat.f)) * dt;
    this.heat.r += (work(this.use.r, abs(this.slide) * (spin || lossR > 0 ? 1 : 0.2)) - air(this.heat.r)) * dt;

    // --- too far
    if (abs(lean) > 1.1) this.fell = sim.off ? (sim.ground === 'gravel' ? 'gravel' : 'grass') : lossF >= lossR ? (bf > 1.5 ? 'brake' : 'front') : 'rear';
    if (abs(this.slide) > 0.62) this.fell = 'rear';
    if (this.pitch > 1.1) this.fell = 'loop';
    if (this.pitch < -0.9) this.fell = 'over';
    if (this.locked > 0.45) this.fell = 'lock';

    // the rider hangs off to the inside, so the bike itself leans a little less
    this.hang += (0.065 * sign(lean) * min(1, max(0, abs(lean) - 0.14) / 0.6) - this.hang) * (1 - exp(-dt * 6));
    return { push, kappa: clamp((lat + fall) / (v * v), -1 / 3.4, 1 / 3.4), lean: this.tilt - this.hang };
  }

  // a wheel comes back down
  #land(end) {
    end.v += min(1.2, abs(this.pitchRate) * 0.6);
    this.pitch = this.pitchRate = 0;
  }

  // steady state for a bike that is going slowly, where the bars do the steering
  follow(lean, dt) {
    const by = (lean - this.tilt) * (1 - exp(-dt / 0.05));
    this.tiltRate = by / dt;
    this.effort = 0;
    this.tilt += by;
  }
}

// ---------------------------------------------------------------- falling
// kind: 'front' 'brake' 'rear' 'high' 'loop' 'over' 'lock' 'grass' 'gravel' 'wall'
export function startFall(sim, kind) {
  const L = sim.limits;
  const to = sign(L.tilt) || sign(sim.kappa) || 1;
  const high = kind === 'high';
  sim.fall = {
    kind,
    side: high ? -to : to, // a highside throws the bike over the other way
    air: high ? 0.45 : kind === 'over' || kind === 'loop' ? 0.35 : 0, // seconds before it slides
    turn: -L.slide, // the bike turning round as it slides, rad
    rate: -to * (kind === 'rear' ? 2.6 : high ? 1.6 : kind === 'wall' ? 2 : -0.9),
    v0: max(4, sim.v),
    t: 0,
    rest: 0,
    from: sim.v,
  };
  L.slide = 0;
}

export function fallStep(sim, dt) {
  const f = sim.fall;
  const L = sim.limits;
  f.t += dt;
  const flying = f.t < f.air;
  const { bank, slope } = sim.road;
  const nv = max(0, sim.v - ((flying ? 0.5 : sim.ground === 'gravel' ? 9 : sim.off ? 6.5 : 5) + G * sin(slope)) * dt);
  f.turn += f.rate * min(1, nv / f.v0) * dt;
  // over on its side, with a small bounce
  L.tiltRate += (11 * f.side + 9 * sin(L.tilt)) * dt * (flying ? 0.7 : 1);
  L.tilt += L.tiltRate * dt;
  if (f.side * (L.tilt - bank) > DOWN) {
    L.tilt = f.side * DOWN + bank;
    L.tiltRate *= f.t < 1.2 ? -0.22 : 0;
  }
  L.pitchRate += (-26 * L.pitch - 5 * L.pitchRate) * dt;
  L.pitch += L.pitchRate * dt;
  L.use.f = L.use.r = L.tc = L.abs = 0;
  sim.accel += ((nv - sim.v) / dt - sim.accel) * min(1, 14 * dt);
  sim.v = nv;
  sim.kappa = 0;
  sim.lean = L.tilt;
  sim.leanRate = 0;
  sim.thr = sim.brk = 0;
  sim.rpm = max(0, sim.rpm - 9000 * dt); // the fall sensor stops the engine
  if (nv < 0.05) f.rest += dt;
}
