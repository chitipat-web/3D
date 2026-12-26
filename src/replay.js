// What a replay is made of: a film of the last minutes of riding, a stand-in
// for the riding model that acts it out again, and the cameras along the
// circuit. No rendering in here, so it runs in node too (tools/check-replay.mjs).

const { PI, abs, atan2, cos, hypot, max, min, round, sin } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => atan2(sin(a), cos(a));

// ---------------------------------------------------------------- the film
const RATE = 30; // pictures a second; in between, everything moves evenly
const LENGTH = 300; // seconds kept
// numbers that change evenly from one picture to the next...
const EVEN = ['x', 'z', 'v', 'lean', 'leanRate', 'kappa', 'rpm', 'thr', 'brk', 'front', 'rear', 'shake', 'dist', 'hit', 'slide', 'pitch', 'useF', 'useR', 'locked', 'wash', 'tc', 'abs', 'heatF', 'heatR', 'angle', 'flat', 'side', 'glow', 'charge'];
// what only a racing car has: the turn of its wheels, its flaps, the pull
// sideways, hot brakes, the battery
const CAR = ['angle', 'flat', 'side', 'glow', 'charge'];
// ...those that run on as long as the same thing goes on, by what goes on...
const RUN = { lapTime: 'lap', fallT: 'fall', fallTurn: 'fall', ghostT: 'ghost' };
// ...and those that hold until the next picture.
const HELD = ['gear', 'i', 'lap', 'fall', 'ghost', 'ground', 'flags'];
const NAMES = ['t', 'yaw', ...EVEN, ...Object.keys(RUN), ...HELD];
const W = NAMES.length;
const AT = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const FLAG = { neutral: 1, shift: 2, lapOn: 4, off: 8, real: 16, cut: 32 };
const GROUNDS = ['road', 'kerb', 'paved', 'gravel', 'grass'];

export class Film {
  constructor(seconds = LENGTH) {
    this.size = round(seconds * RATE);
    this.clear();
  }

  clear() {
    this.count = 0; // pictures taken, also those that made room again
    this.t = 0;
    this.taken = -1;
    this.cut = true;
    this.falls = []; // { t, fall, up }: from when to when
    this.laps = []; // { t, lap }: when each lap began
    this.ghosts = []; // { lap, tail, who }
    this.spot = 0;
  }

  get start() {
    return this.count ? this.#get(max(0, this.count - this.size), 't') : 0;
  }

  get end() {
    return this.count ? this.#get(this.count - 1, 't') : 0;
  }

  #get(k, name) {
    return this.data[(k % this.size) * W + AT[name]];
  }

  // The bike is about to be somewhere else at once: a new picture starts there.
  jump() {
    this.cut = true;
  }

  // One step of dt seconds has been ridden. ghost: { lap, tail, who, t }, or
  // null when there is none.
  add(sim, dt, ghost = null) {
    this.t += dt;
    const { fall } = sim;
    if (fall && this.falls.at(-1)?.of !== fall) {
      this.falls.push({ t: this.t - fall.t, of: fall, fall: { ...fall } });
      this.taken = -1;
    } else if (!fall && this.falls.length) this.falls.at(-1).up ??= this.t;
    if (sim.lapOn && (this.laps.at(-1)?.lap !== sim.lap || !this.lapOn)) this.laps.push({ t: this.t - sim.lapTime, lap: sim.lap });
    this.lapOn = sim.lapOn;
    if (!this.cut && this.taken >= 0 && this.t - this.taken < 1 / RATE - 0.002) return;
    this.data ??= new Float64Array(this.size * W);
    const L = sim.limits;
    let g = -1;
    if (ghost) {
      const same = (q) => q && q.lap === ghost.lap && q.tail === ghost.tail && q.who === ghost.who;
      if (!same(this.ghosts.at(-1))) this.ghosts.push({ lap: ghost.lap, tail: ghost.tail, who: ghost.who });
      g = this.ghosts.length - 1;
    }
    const o = (this.count % this.size) * W;
    const put = (name, v) => (this.data[o + AT[name]] = v);
    for (const n of ['x', 'z', 'yaw', 'v', 'lean', 'leanRate', 'kappa', 'rpm', 'thr', 'brk', 'dist', 'hit', 'gear', 'lap', 'lapTime']) put(n, sim[n]);
    for (const n of ['slide', 'pitch', 'wash', 'tc', 'abs', ...CAR]) put(n, +L[n] || 0);
    put('t', this.t);
    put('locked', +L.locked || 0);
    put('front', sim.front.x);
    put('rear', sim.rear.x);
    put('shake', sim.shake.x);
    put('useF', L.use.f);
    put('useR', L.use.r);
    put('heatF', L.heat.f);
    put('heatR', L.heat.r);
    put('i', sim.pos.i);
    put('ground', GROUNDS.indexOf(sim.ground));
    put('fall', fall ? this.falls.length - 1 : -1);
    put('fallT', fall ? fall.t : 0);
    put('fallTurn', fall ? fall.turn : 0);
    put('ghost', g);
    put('ghostT', ghost ? ghost.t : 0);
    put('flags', (sim.neutral && FLAG.neutral) | (sim.shiftT > 0 && FLAG.shift) | (sim.lapOn && FLAG.lapOn) | (sim.off && FLAG.off) | (sim.real && FLAG.real) | (this.cut && FLAG.cut));
    this.count++;
    this.taken = this.t;
    this.cut = false;
  }

  // Everything at film time t, into `out`.
  at(t, out = {}) {
    const first = max(0, this.count - this.size);
    const last = this.count - 1;
    let k = clamp(this.spot, first, max(first, last - 1));
    if (abs(this.#get(k, 't') - t) > 1) {
      let [lo, hi] = [first, last];
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (this.#get(m, 't') <= t) lo = m;
        else hi = m;
      }
      k = lo;
    }
    while (k > first && this.#get(k, 't') > t) k--;
    while (k < last && this.#get(k + 1, 't') <= t) k++;
    this.spot = k;
    const a = (k % this.size) * W;
    const n = min(last, k + 1);
    const b = (n % this.size) * W;
    const d = this.data;
    const [ta, tb] = [d[a], d[b]];
    const cut = d[b + AT.flags] & FLAG.cut;
    const u = tb > ta && !cut ? clamp((t - ta) / (tb - ta), 0, 1) : 0;
    out.t = t;
    for (const name of HELD) out[name] = d[a + AT[name]];
    for (const name of EVEN) out[name] = lerp(d[a + AT[name]], d[b + AT[name]], u);
    out.yaw = wrap(d[a + AT.yaw] + wrap(d[b + AT.yaw] - d[a + AT.yaw]) * u);
    for (const [name, by] of Object.entries(RUN)) {
      const [p, q] = [d[a + AT[name]], d[b + AT[name]]];
      const on = d[a + AT[by]] === d[b + AT[by]] && abs(q - p) < 0.5;
      // up to the last picture of a lap or a ghost, its clock simply runs on
      const waits = name === 'lapTime' && !(out.flags & FLAG.lapOn); // for the line
      const still = name === 'fallTurn' || waits;
      out[name] = on && !waits ? lerp(p, q, u) : p + (still ? 0 : clamp(t - ta, 0, 0.1));
    }
    return out;
  }
}

// The riding model as it was at some moment of the film: what is not in the
// film (the track, the bike's figures) it takes from the model itself.
export function actor(sim) {
  return Object.assign(Object.create(sim), {
    under: {},
    limits: { use: { f: 0, r: 0 }, heat: { f: 0, r: 0 } },
    front: { x: 0 },
    rear: { x: 0 },
    shake: { x: 0 },
    spin: { f: 0, r: 0 },
    fall: null,
    auto: false,
    shot: {},
  });
}

// Puts the actor in place for film time t; dt: seconds that have gone by in the
// film, for what keeps turning.
export function act(who, film, t, dt = 0) {
  const s = film.at(t, who.shot);
  const { limits: L, track } = who;
  for (const n of ['x', 'z', 'yaw', 'v', 'lean', 'leanRate', 'kappa', 'rpm', 'thr', 'brk', 'dist', 'hit', 'gear', 'lap', 'lapTime']) who[n] = s[n];
  for (const n of ['slide', 'pitch', 'wash', 'tc', 'abs', 'locked']) L[n] = s[n];
  if (who.car) for (const n of CAR) L[n] = s[n];
  Object.assign(L.use, { f: s.useF, r: s.useR });
  Object.assign(L.heat, { f: s.heatF, r: s.heatR });
  who.front.x = s.front;
  who.rear.x = s.rear;
  who.shake.x = s.shake;
  who.neutral = !!(s.flags & FLAG.neutral);
  who.shiftT = s.flags & FLAG.shift ? 0.05 : 0;
  who.lapOn = !!(s.flags & FLAG.lapOn);
  who.off = !!(s.flags & FLAG.off);
  who.real = !!(s.flags & FLAG.real);
  who.ground = GROUNDS[s.ground] ?? 'road';
  who.fall = s.fall < 0 ? null : Object.assign(film.falls[s.fall].fall, { t: s.fallT, turn: s.fallTurn });
  // wheels, as in RideSim
  const turn = (who.fall ? max(0, 1 - who.fall.t * 0.5) : 1) * dt * s.v;
  const [front, rear] = who.car ? who.bike.wheelR : [0.3, 0.315];
  who.spin.f = (who.spin.f + (turn / front) * (s.locked > 0.5 ? 0.05 : 1 - 0.1 * s.wash)) % (PI * 2);
  who.spin.r = (who.spin.r + (turn / rear) * (who.real && s.useR > 1 ? 1 + (s.useR - 1) * 1.5 : 1)) % (PI * 2);
  who.pos = track.locate(s.x, s.z, s.i);
  const r = track.surface(who.pos, who.under);
  who.road = { y: r.y, ...who.heading(s.yaw), weight: 1 };
  return s;
}

// ---------------------------------------------------------------- cameras along the circuit
const SIGHT = 0.75; // metres above the road: the middle of the bike
const ROOM = 1.1; // from the barrier

// height of the ground anywhere this side of the barriers
const groundAt = (track, x, z, hint, out = {}) => {
  const p = track.locate(x, z, hint);
  return { p, y: track.surface(p, out).y };
};

// Is a place in plain view from there? The way to it must stay between the
// barriers, where nothing stands, and above the ground. i: the sample near it.
export function sees(track, cam, { x, z, i }, room = 0.35) {
  const ty = groundAt(track, x, z, i).y + SIGHT;
  const n = Math.ceil(hypot(x - cam.x, z - cam.z) / 9);
  let hint = cam.i;
  for (let q = 1; q < n; q++) {
    const u = q / n;
    const { p, y } = groundAt(track, lerp(cam.x, x, u), lerp(cam.z, z, u), hint);
    hint = p.i;
    if (abs(p.off) > track.wall(p.i, p.off) - room) return false;
    if (lerp(cam.y, ty, u) < y + 0.28) return false;
  }
  return hint;
}

// ...and the bike on its line at sample j
export function inSight(track, cam, j, room) {
  const hint = sees(track, cam, { x: track.lineX[j], z: track.lineZ[j], i: j }, room);
  return hint !== false && abs(track.at(j - hint + 40) - 40) < 14; // that part of the road
}

// a camera `off` metres from the centre line, `high` above the ground
const spotAt = (track, i, side, off, high) => {
  const [x, z] = track.point(i, side * off);
  return { i, side, off, high, x, z, y: track.height(i, side * off) + high };
};

// One after the other round the lap, as a broadcast would cut between them:
// each has the bike from where the last one lets go. [{ x, y, z, i, side, high,
// from, to }], from and to in samples; `to` may lie past the end of the lap.
export function placeCameras(track, first = track.n - 16) {
  const { n, step } = track;
  const spots = [];
  for (let i = 0; i < n; i += 6) for (const side of [1, -1]) {
    const wall = track.wall(i, side);
    const spot = (off, high) => spots.push(spotAt(track, i, side, off, high));
    spot(wall - ROOM, 1.7);
    spot(wall - ROOM, 4.2);
    // low on the inside of a slow corner, right behind the kerb
    if (track.k[i] * side > 1 / 95) spot(8.3, 0.55);
  }
  const pace = (i) => max(9, track.lineV[track.at(i)] * 0.96);
  const rest = new Float64Array(n + 1); // seconds from there to the end of the lap
  for (let i = n - 1; i >= 0; i--) rest[i] = rest[i + 1] + step / pace(first + i);
  const out = [];
  let at = first;
  while (at < first + n) {
    let best = null;
    for (const c of spots) {
      // the bike comes towards it first
      const ahead = track.at(c.i - at);
      if (ahead < 8 || ahead * step > 190) continue;
      if (!inSight(track, c, track.at(at))) continue;
      let [time, i, close, seen] = [0, at, Infinity, 0];
      for (; time < 7.5 && i < first + n; i += 2) {
        const past = i - at - ahead;
        const d = hypot(track.lineX[track.at(i)] - c.x, track.lineZ[track.at(i)] - c.z);
        if (past > 0 && d > (c.high < 1 ? 26 : 62)) break;
        if ((i - at) % 6 === 0 && !inSight(track, c, track.at(i))) break;
        close = min(close, d);
        seen = i;
        time += (2 * step) / pace(i);
      }
      if (seen <= at + 4) continue;
      const last = out.at(-1);
      // too little of the lap left for another camera: stay to the end of it, or
      // hand over sooner
      let left = rest[min(n, seen - first)];
      if (left > 0 && left < 1.2) {
        let i = seen;
        while (i < first + n && inSight(track, c, track.at(i))) i++;
        if (i === first + n) [seen, time, left] = [i, time + left, 0];
      }
      if (left > 0 && left < 2.6 && time + left > 5.4) {
        while (rest[seen - first] < 2.7) seen -= 2;
        time -= rest[seen - first] - left;
        left = rest[seen - first];
      }
      const score = -((time - 4.6) ** 2) * (time < 4.6 ? 0.55 : 0.12)
        - abs(close - 9) * 0.05
        - (last && last.side === c.side ? 0.5 : 0)
        - (last && last.high === c.high ? 0.6 : 0)
        + (c.high < 1 ? 1.1 : 0)
        - (seen < c.i - (c.i < at ? -n : 0) ? 0.8 : 0) // lost before it came past
        - (left > 0 && left < 2.6 ? 2 : 0); // too little for the next one
      if (!best || score > best.score) best = { score, c, to: seen };
    }
    if (!best) {
      // nobody sees this bit: the last one holds on for longer
      if (out.length) out.at(-1).to += 4;
      at += 4;
      continue;
    }
    out.push({ ...best.c, from: at, to: best.to });
    at = best.to;
  }
  out.at(-1).to = first + n;
  return out;
}

// who has the bike at sample i
export function onAir(list, track, i) {
  const { from } = list[0];
  const q = from + track.at(i - from);
  return list.find((c) => q < c.to) || list[0];
}

// A camera for one fall, with all of it in view from before it goes wrong until
// bike and rider lie still. path: [{ x, z, i }], places along it.
export function fallCamera(track, path) {
  const last = path.at(-1);
  const { off } = track.locate(last.x, last.z, last.i);
  let best = null;
  for (let k = -30; k <= 30; k += 2) for (const side of [1, -1]) for (const high of [1.7, 4.2]) {
    const i = track.at(last.i + k);
    const c = spotAt(track, i, side, track.wall(i, side) - ROOM, high);
    const far = path.map((p) => hypot(p.x - c.x, p.z - c.z));
    const near = min(...far);
    if (near < 5) continue; // it would be run over
    const lost = path.filter((p) => sees(track, c, p, 0.15) === false).length;
    const score = -lost * 4 - abs(far.at(-1) - 24) * 0.05 - max(0, max(...far) - 60) * 0.05 - (side * off > 0 ? 1.2 : 0) - (high > 2 ? 0.2 : 0);
    if (!best || score > best.score) best = { ...c, score, lost };
  }
  return best;
}
