// Checks of realistic mode: grip, weight transfer, wheelies, slides and falls.
//   node tools/check-real.mjs
import { Track, RideSim, STOCK, keySteer } from '../src/ride-physics.js';
import { warmth } from '../src/ride-real.js';

const fails = [];
const check = (name, value, lo, hi, unit = '') => {
  const ok = value >= lo && value <= hi;
  if (!ok) fails.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${Number(value).toFixed(2)}${unit} (${lo} to ${hi})`);
};
const same = (name, got, want) => {
  const ok = [want].flat().includes(got);
  if (!ok) fails.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got} (${want})`);
};
const deg = 180 / Math.PI;

// an endless flat road; `f` gives what the rider does at each moment
const N = 6000;
const plain = Object.create(Track.prototype);
Object.assign(plain, { n: N, step: 2, length: 2 * N, x: Float64Array.from({ length: N }, (_, i) => i * 2), z: new Float64Array(N), yaw: new Float64Array(N), k: new Float64Array(N) });
const go = (kmh, aids, f, seconds = 6, heat = { f: 85, r: 88 }) => {
  const s = new RideSim(plain);
  s.real = true;
  s.aids = aids;
  s.reset(20);
  if (kmh) Object.assign(s, { v: kmh / 3.6, gear: kmh > 180 ? 5 : kmh > 120 ? 4 : kmh > 90 ? 3 : 2, neutral: false });
  s.limits.heat = { ...heat };
  const r = { end: 'up', lean: 0, wheelie: 0, slide: 0, counter: 0, tc: 0, abs: 0, x: 0, sim: s };
  const x0 = s.x;
  for (let t = 0; t < seconds; t += 1 / 120) {
    s.input = { throttle: 0, brake: 0, steer: 0, ...f(t) };
    s.step(1 / 120);
    s.z = s.yaw = 0; // it never gets to the barriers
    const { tilt, pitch, slide, tc, abs } = s.limits;
    r.lean = Math.max(r.lean, tilt * deg);
    r.wheelie = Math.max(r.wheelie, pitch * deg);
    r.slide = Math.max(r.slide, Math.abs(slide) * deg);
    r.counter = Math.min(r.counter, s.kappa);
    r.tc = Math.max(r.tc, tc);
    r.abs = Math.max(r.abs, abs);
    r.x = s.x - x0;
    if (s.fall) return { ...r, end: s.fall.kind };
    if (s.v < 0.05 && t > 1) return { ...r, end: 'stop' };
  }
  return r;
};

// straight on
const start = go(0, true, () => ({ throttle: 1 }));
same('full throttle from a stop, KTRC on', start.end, 'up');
check('  front wheel comes up a little', start.wheelie, 1, 12, ' deg');
same('full throttle from a stop, KTRC off', go(0, false, () => ({ throttle: 1 })).end, 'loop');
same('half throttle from a stop, KTRC off', go(0, false, () => ({ throttle: 0.5 })).end, 'up');
const stop = go(100, true, () => ({ brake: 1 }));
same('full brakes at 100, ABS on', stop.end, 'stop');
check('  braking distance', stop.x, 40, 48, ' m');
check('  ABS at work', stop.abs, 0.5, 1.01);
same('full brakes at 150, ABS off', go(150, false, () => ({ brake: 1 })).end, ['lock', 'over']);
same('70 % brakes at 150, ABS off', go(150, false, (t) => ({ brake: Math.min(0.7, t / 0.6) })).end, 'stop');

// leaning
const bend = go(100, true, () => ({ steer: 1, throttle: 0.15 }), 3);
same('full lean at 100', bend.end, 'up');
check('  lean of bike and rider', bend.lean, 45, 52, ' deg');
check('  steers left first to go right', 1 / Math.abs(bend.counter), 60, 600, ' m radius');
const cold = go(100, true, () => ({ steer: 1, throttle: 0.15 }), 3, { f: 25, r: 25 });
check('  less lean on cold tyres', bend.lean - cold.lean, 2, 8, ' deg');
check('grip at 25, 95 and 140 C', warmth(25) + warmth(140), 1.6, 1.8 * warmth(95));
same('70 % lean, then full brakes, ABS off', go(100, false, (t) => ({ steer: 0.7, throttle: t > 1.6 ? 0 : 0.15, brake: t > 1.6 ? 1 : 0 })).end, ['lock', 'brake', 'rear']);
same('the same with ABS on', go(100, true, (t) => ({ steer: 0.7, throttle: t > 1.6 ? 0 : 0.15, brake: t > 1.6 ? 1 : 0 })).end, ['stop', 'up']);
const flick = go(100, true, (t) => ({ steer: Math.sin(t * 5) > 0 ? 1 : -1, throttle: 0.2 }), 5);
same('side to side', flick.end, 'up');

// a fall: down on its side, slides, stops, and stands on the road again
{
  const s = new RideSim(new Track());
  s.real = true;
  s.aids = false;
  s.reset(0);
  s.input = { throttle: 1, brake: 0, steer: 0 };
  let t = 0;
  while (!s.fall && t < 10) { s.step(1 / 60); t += 1 / 60; }
  const from = s.v;
  let down = 0;
  let slid = 0;
  let took = 0;
  s.input.throttle = 0;
  while (s.fall && took < 30) { s.step(1 / 60); took += 1 / 60; down = Math.max(down, Math.abs(s.lean) * deg); slid += s.v / 60; }
  check('fallen bike on its side', down, 70, 80, ' deg');
  check('  slides at that speed', slid, (from * from) / 20, (from * from) / 8, ' m');
  check('  and is back up after', took, 4, 14, ' s');
  check('  upright, on the road, standing', Math.abs(s.lean) + s.v + Math.abs(s.limits.pitch) + (s.off ? 9 : 0), 0, 0.01);
  check('  falls counted', s.falls, 1, 1);
}

// laps: the autopilot, then riders with keys who react after 10 or 12 frames
const track = new Track();
const laps = [];
for (const hz of [120, 60, 12]) {
  const a = new RideSim(track, STOCK, true);
  a.auto = true;
  let falls = 0;
  let wide = 0;
  for (let t = 0; a.lap < 2 && t < 260; t += 1 / hz) {
    a.step(1 / hz);
    if (a.fall) falls++;
    wide = Math.max(wide, Math.abs(a.pos.off));
  }
  laps.push(a.last);
  check(`autopilot at ${hz} Hz: lap`, a.last ?? 1e9, 84, 100, ' s');
  check('  falls', falls, 0, 0);
  check('  furthest from the middle', wide, 0, 5.4, ' m');
}
check('same lap at every frame rate', Math.max(...laps) - Math.min(...laps), 0, 0.2, ' s');
const rider = (aids, pace, react, soft) => {
  const h = new RideSim(track, STOCK, true);
  h.aids = aids;
  let key = 0;
  let want = { up: 0, down: 0, dir: 0 };
  const late = [];
  for (let t = 0; t < 240; t += 1 / 60) {
    const at = (d) => track.at(Math.round((h.pos.s + d) / track.step));
    const j = at(10 + h.v * 0.9);
    const e = h.yaw - Math.atan2(-(track.lineZ[j] - h.z), track.lineX[j] - h.x);
    const need = (2 * Math.sin(e)) / Math.hypot(track.lineX[j] - h.x, track.lineZ[j] - h.z) / h.kLimit();
    let v = 99;
    for (let d = 0; d < 170; d += 10) v = Math.min(v, Math.sqrt((track.lineV[at(d)] * pace) ** 2 + 11 * d));
    late.push({ up: +(h.v < v), down: +(h.v > v + 2), dir: need > key + 0.12 ? 1 : need < key - 0.12 ? -1 : Math.abs(need) > 0.15 ? Math.sign(need) * (Math.floor(t * 12) % 2) : 0 });
    if (late.length > react) want = late.shift();
    key = keySteer(key, want.dir, 1 / 60);
    const l = Math.max(0, 1 - Math.abs(h.lean) / 0.8);
    h.input = { throttle: want.up * (soft ? 0.25 + 0.55 * l : 1), brake: want.down * (soft ? 0.1 + 0.5 * l : 1), steer: key };
    h.step(1 / 60);
    if (!Number.isFinite(h.x + h.z + h.v + h.lean + h.limits.heat.f + h.limits.heat.r)) return { falls: NaN, best: NaN };
    h.count = Math.max(h.count || 0, h.limits.heat.r);
    h.total = (h.total || 0) + (h.fall && h.fall.t < 1 / 59 ? 1 : 0);
  }
  return { falls: h.total, best: h.best ?? 1e9, heat: h.count };
};
// one run turns on small things, so three at slightly different paces
const steady = [0.84, 0.88, 0.92].map((pace) => rider(true, pace, 10, false));
check('steady rider with keys: falls in three runs', steady.reduce((n, q) => n + q.falls, 0), 0, 2);
check('  best lap', Math.min(...steady.map((q) => q.best)), 84, 102, ' s');
check('  hottest rear tyre', Math.max(...steady.map((q) => q.heat)), 80, 130, ' C');
check('rider who goes in too fast: falls', rider(true, 1.15, 12, false).falls, 2, 60);
check('full throttle and brakes, no aids: falls', rider(false, 0.85, 12, false).falls, 5, 60);
check('gentle hands, no aids: falls', rider(false, 0.85, 12, true).falls, 0, 1);

console.log(fails.length ? `FAILED: ${fails.join(', ')}` : 'realistic mode OK');
process.exit(fails.length ? 1 : 0);
