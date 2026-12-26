// Checks of the riding model: road shape, acceleration, top speed, braking,
// and laps on autopilot.  node tools/check-ride.mjs
import { course, track as t } from './each-course.mjs';
import { Track, RideSim, keySteer, ROAD_HALF } from '../src/ride-physics.js';
import { WALL } from '../src/ride-ground.js';

const fails = [];
const check = (name, value, lo, hi, unit = '') => {
  const ok = value >= lo && value <= hi;
  if (!ok) fails.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${Number(value).toFixed(2)}${unit} (${lo} to ${hi})`);
};
check('lap length', t.length, ...(({ straight: [4000, 5000], buriram: [4553, 4555], monza: [5792, 5794] })[course.id] ?? [1800, 3500]), ' m');
// the barrier keeps clear of the middle of a hairpin (layVerges)
check('tightest corner', 1 / Math.max(...t.k.map(Math.abs)), course.id === 'monza' ? 13 : WALL + 8, 90, ' m radius');
check('barrier inside the corners', Math.min(...[-1, 1].flatMap((s) => Array.from(t.k, (k, i) => 1 - k * s * t.wall(i, s)))), 0.2, 1, ' of the way to the point they turn about');
// two stretches of road must not run into each other
let gap = Infinity;
for (let i = 0; i < t.n; i += 2) for (let j = i + 60; j < t.n; j += 2) if (Math.min(j - i, t.n - j + i) > 60) gap = Math.min(gap, Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]));
check('closest stretches', gap, 2 * WALL + 6, 1e4, ' m');

// a straight road, 12 km long
const straight = Object.create(Track.prototype);
const N = 6000;
Object.assign(straight, { n: N, step: 2, length: 2 * N, x: Float64Array.from({ length: N }, (_, i) => i * 2), z: new Float64Array(N), yaw: new Float64Array(N), k: new Float64Array(N) });
const s = new RideSim(straight);
s.reset(20);
s.input.throttle = 1;
let t100 = 0;
let t200 = 0;
let time = 0;
while (time < 60) {
  s.step(1 / 60);
  time += 1 / 60;
  if (!t100 && s.v > 100 / 3.6) t100 = time;
  if (!t200 && s.v > 200 / 3.6) t200 = time;
}
check('0-100 km/h', t100, 2.7, 3.8, ' s');
check('0-200 km/h', t200, 7.5, 12.5, ' s');
check('top speed', s.v * 3.6, 245, 272, ' km/h');
check('top gear', s.gear, 6, 6);
s.v = 100 / 3.6;
const x0 = s.x;
s.input = { throttle: 0, brake: 1, steer: 0 };
while (s.v > 0) s.step(1 / 60);
check('braking from 100 km/h', s.x - x0, 36, 52, ' m');

// autopilot: three laps, at frame rates from fast to very slow
for (const hz of [120, 60, 12]) {
  const a = new RideSim(t);
  a.auto = true;
  let maxOff = 0;
  let maxLean = 0;
  let vmax = 0;
  let hits = 0;
  let bad = 0;
  let shifts = 0;
  let gear = 1;
  for (time = 0; a.lap < 2 && time < 400; time += 1 / hz) {
    a.step(1 / hz);
    maxOff = Math.max(maxOff, Math.abs(a.pos.off));
    maxLean = Math.max(maxLean, Math.abs(a.lean));
    vmax = Math.max(vmax, a.v);
    if (a.hit) hits++;
    if (a.gear !== gear) shifts++;
    gear = a.gear;
    for (const k of ['x', 'z', 'yaw', 'v', 'lean', 'rpm', 'steerAngle']) if (!Number.isFinite(a[k])) bad++;
  }
  console.log(`-- autopilot at ${hz} Hz: last lap ${a.last && a.last.toFixed(2)} s, ${(vmax * 3.6).toFixed(0)} km/h, ${shifts} shifts`);
  check('laps', a.lap, 2, 2);
  check('stays on the road', maxOff, 0, ROAD_HALF, ' m from the centre');
  check('lean', (maxLean * 180) / Math.PI, 30, 53, ' deg');
  check('barrier hits + bad numbers', hits + bad, 0, 0);
}

// someone at the keyboard: only full or no throttle, brake and steering, and
// 0.2 s to react; should get round without touching the barrier
{
  const h = new RideSim(t);
  let key = 0;
  let want = { up: 0, down: 0, dir: 0 };
  const late = [];
  let hits = 0;
  let onGrass = 0;
  for (time = 0; h.lap < 2 && time < 400; time += 1 / 60) {
    const at = (d) => t.at(Math.round((h.pos.s + d) / t.step));
    const j = at(9 + h.v * 0.55);
    const a = Math.atan2(-(t.lineZ[j] - h.z), t.lineX[j] - h.x);
    const e = Math.atan2(Math.sin(h.yaw - a), Math.cos(h.yaw - a));
    const need = (2 * Math.sin(e)) / Math.hypot(t.lineX[j] - h.x, t.lineZ[j] - h.z) / h.kLimit();
    let v = 99;
    for (let d = 0; d < 170; d += 10) v = Math.min(v, Math.sqrt((t.lineV[at(d)] * 0.9) ** 2 + 2 * 5.5 * d));
    late.push({ up: h.v < v ? 1 : 0, down: h.v > v + 2 ? 1 : 0, dir: need > key + 0.12 ? 1 : need < key - 0.12 ? -1 : Math.abs(need) > 0.15 ? Math.sign(need) * (Math.floor(time * 12) % 2) : 0 });
    if (late.length > 12) want = late.shift();
    key = keySteer(key, want.dir, 1 / 60);
    h.input = { throttle: want.up, brake: want.down, steer: key };
    h.step(1 / 60);
    if (h.hit) hits++;
    if (h.off) onGrass += 1 / 60;
  }
  console.log(`-- keyboard rider: last lap ${h.last && h.last.toFixed(2)} s, best ${h.best && h.best.toFixed(2)} s, ${onGrass.toFixed(1)} s on the grass`);
  check('laps', h.lap, 2, 2);
  check('barrier frames', hits, 0, 0);
  check('time on the grass', onGrass, 0, 8, ' s');
}

// careless rider: full throttle, random steering; must stay inside the walls
const c = new RideSim(t);
let out = 0;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 60 * 180; i++) {
  if (i % 40 === 0) c.input = { throttle: rnd() < 0.85 ? 1 : 0, brake: rnd() < 0.12 ? 1 : 0, steer: rnd() * 2.4 - 1.2 };
  c.step(1 / 60);
  if (!(Math.abs(c.pos.off) <= t.wall(c.pos.i, c.pos.off)) || !Number.isFinite(c.x + c.v + c.lean + c.front.x + c.rear.x)) out++;
}
check('careless rider outside the walls', out, 0, 0);
console.log(fails.length ? `${fails.length} FAILED: ${fails.join(', ')}` : 'ride OK');
process.exit(fails.length ? 1 : 0);
