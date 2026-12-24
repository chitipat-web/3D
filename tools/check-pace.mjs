// Rides on made-up machines and checks that the picture settles where it is
// smooth, without hunting up and down.   node tools/check-pace.mjs
import { Pace, ladder } from '../src/ride-pace.js';
import { Beat } from '../src/beat.js';

let bad = 0;
const ok = (good, what) => {
  console.log(good ? 'ok  ' : 'BAD ', what);
  if (!good) bad++;
};
const now = { t: 0 };
performance.now = () => now.t;
const PHONE = { width: 844, height: 390, dpr: 3, small: true };
const DESK = { width: 1920, height: 950, dpr: 1, small: false };
const RETINA = { width: 1440, height: 800, dpr: 2, small: false };

// ms for a frame: fixed + per million pixels, shown at the next refresh
function drive(screen, { fixed = 2, per, hz = 60, seconds = 90, glow = 3, mode = 'auto', later = null, start = 0 }) {
  now.t = 1000;
  let step;
  const log = [];
  const pace = new Pace(ladder(screen), { mode, start, apply: (s) => { step = s; log.push([now.t / 1000 - 1, s.ratio, s.glow]); } });
  const tick = 1000 / hz;
  let late = 0;
  let n = 0;
  let first = null;
  for (; now.t < 1000 + seconds * 1000;) {
    const slow = later && now.t > 1000 + later.at * 1000 ? later.by : 1;
    const work = (fixed + (per * screen.width * screen.height * step.ratio ** 2) / 1e6 + (step.glow ? glow : 0)) * slow;
    const dt = Math.max(1, Math.ceil(work / tick - 1e-6)) * tick;
    now.t += dt;
    pace.frame(dt / 1000);
    if (dt < 19) first ??= now.t / 1000 - 1;
    if (now.t > 11000) {
      n++;
      if (dt > 19) late++;
    }
  }
  return { late: late / n, first, step, log, pace, changes: log.filter(([t]) => t > 30).length };
}
const show = (r) => `ratio ${r.step.ratio.toFixed(2)}${r.step.glow ? ' glow' : ''}, smooth after ${r.first === null ? 'never' : r.first.toFixed(1) + ' s'}, ${(r.late * 100).toFixed(1)}% late, ${r.changes} changes after 30 s`;

for (const [name, s] of Object.entries({ PHONE, DESK, RETINA })) console.log(name, ladder(s).map((q) => q.ratio.toFixed(2) + (q.glow ? '*' : '')).join(' '));
let r = drive(PHONE, { per: 6 });
ok(r.step.ratio === ladder(PHONE)[0].ratio && r.late === 0, `quick phone keeps the full picture: ${show(r)}`);
r = drive(PHONE, { per: 24, fixed: 3 });
ok(r.first < 3 && r.late < 0.06 && r.changes < 6, `slower phone gets smooth in under 3 s: ${show(r)}`);
r = drive(PHONE, { per: 9, hz: 120 });
ok(r.step.ratio === ladder(PHONE)[0].ratio, `120 Hz screen: ${show(r)}`);
r = drive(PHONE, { per: 5, hz: 30 });
ok(r.step.ratio > ladder(PHONE)[2].ratio && r.changes <= 12, `held at 30 by a power saver, sharpness is not thrown away: ${show(r)}`);
r = drive(DESK, { per: 11, fixed: 4 });
ok(r.first < 4 && r.late < 0.06 && r.changes < 6, `office computer: ${show(r)}`);
r = drive(RETINA, { per: 3 });
ok(r.step.glow && r.late === 0, `good laptop: ${show(r)}`);
r = drive(DESK, { per: 5, later: { at: 20, by: 1.7 } });
ok(r.late < 0.05, `gets warm and slows down on the way: ${show(r)}`);
r = drive(PHONE, { per: 6, start: 3 });
ok(r.step.ratio === ladder(PHONE)[0].ratio, `goes back up when there is time to spare: ${show(r)}`);
r = drive(PHONE, { per: 40, mode: 'sharp' });
ok(r.log.length === 1, 'sharp: stays as it is');
r = drive(PHONE, { per: 6, mode: 'smooth' });
ok(r.step.ratio < ladder(PHONE)[1].ratio, `smooth: ${show(r)}`);
r = drive(PHONE, { per: 1200, fixed: 20, seconds: 60 });
ok(r.step === r.pace.steps.at(-1), `far too slow, frames of half a second and more: goes all the way down: ${show(r)}`);
r = drive(DESK, { per: 1, seconds: 20 });
ok(Math.abs(r.pace.fps - 60) < 1.5, `counts the frames of a second: ${r.pace.fps.toFixed(1)}`);
const wait = new Pace(ladder(PHONE), { mode: 'auto', start: 0, apply() {} });
for (const dt of [0.0002, 5, 0.6, ...Array(70).fill(1 / 60)]) wait.frame(dt);
ok(wait.at === 0 && Math.abs(wait.fps - 60) < 2, `back from another window: nothing changes, ${wait.fps.toFixed(1)} a second`);

// ---- 120 pictures a second: the page is called `hz` times a second, and draws
// twice for each call where its canvas was handed over (src/beat.js)
function quick(screen, { fixed = 1.5, per, hz = 60, twice = true, mode = 'auto', start = 0, seconds = 60, fast = true, held = null }) {
  now.t = 1000;
  let alarm = null;
  const real = [globalThis.setTimeout, globalThis.clearTimeout];
  globalThis.setTimeout = (f, ms) => (alarm = { f, at: now.t + Math.max(1, Math.floor(ms)) });
  globalThis.clearTimeout = () => (alarm = null);
  let step;
  let was = 1000;
  const log = [];
  const seen = []; // when each picture was ready, and for when it was meant
  const pace = new Pace(ladder({ ...screen, fast }), { mode, start, apply: (s) => { step = s; log.push([now.t / 1000 - 1, s.ratio, !!s.fast]); } });
  const beat = new Beat({
    twice,
    pace: () => (pace.fast ? 'quick' : 'steady'),
    draw(t) {
      const dt = now.t - was;
      was = now.t;
      pace.best = beat.best;
      pace.frame(dt / 1000);
      now.t += fixed + (per * screen.width * screen.height * step.ratio ** 2) / 1e6;
      seen.push([now.t, t]);
    },
  });
  for (let n = 1; now.t < 1000 + seconds * 1000;) {
    const tick = 1000 / (held && now.t > 1000 + held.at * 1000 ? held.hz : hz);
    const call = Math.max(now.t, Math.ceil((now.t + 0.01) / tick) * tick);
    if (alarm && alarm.at < call) {
      const { f, at } = alarm;
      alarm = null;
      now.t = Math.max(now.t, at);
      f();
    } else {
      now.t = call;
      beat.call(now.t);
    }
    n++;
  }
  [globalThis.setTimeout, globalThis.clearTimeout] = real;
  const late = seen.filter(([t]) => t > 21000);
  const steps = late.slice(1).map(([, t], i) => t - late[i][1]);
  const mid = [...steps].sort((a, b) => a - b)[steps.length >> 1];
  return { step, pace, beat, log, fps: (late.length - 1) / ((late.at(-1)[0] - late[0][0]) / 1000), mid, uneven: steps.filter((x) => Math.abs(x - mid) > 1.5).length / steps.length, changes: log.filter(([t]) => t > 20).length };
}
const tell = (r) => `${r.fps.toFixed(0)} a second, ratio ${r.step.ratio.toFixed(2)}${r.step.fast ? ' fast' : ''}, ${(r.uneven * 100).toFixed(1)}% uneven, ${r.changes} changes after 20 s`;
const full = ladder(PHONE)[0].ratio;
console.log('PHONE fast', ladder({ ...PHONE, fast: true }).map((q) => q.ratio.toFixed(2) + (q.fast ? 'f' : '')).join(' '));
r = quick(PHONE, { per: 5 });
ok(r.fps > 118 && r.step.ratio === full && r.uneven === 0, `quick iPhone, called 60 times: ${tell(r)}`);
r = quick(PHONE, { per: 9 });
ok(r.fps > 114 && r.step.fast && r.step.ratio < full && r.uneven < 0.03, `gives up some sharpness for it: ${tell(r)}`);
r = quick(PHONE, { per: 7, fixed: 9 });
ok(r.fps > 55 && r.fps < 80 && !r.step.fast && r.step.ratio === full && r.uneven < 0.12, `too slow for 120 whatever the picture: 60, at full sharpness: ${tell(r)}`);
r = quick(PHONE, { per: 5, fast: false });
ok(Math.abs(r.fps - 60) < 1 && r.uneven === 0, `60 when asked for: ${tell(r)}`);
r = quick(PHONE, { per: 5, hz: 120, twice: false });
ok(r.fps > 118 && r.step.ratio === full && r.uneven === 0, `called 120 times: ${tell(r)}`);
r = quick(PHONE, { per: 5, hz: 120 });
ok(r.fps > 118 && r.fps < 122, `handed over, but called 120 times: not twice: ${tell(r)}`);
r = quick(PHONE, { per: 5, hz: 120, twice: false, fast: false });
ok(Math.abs(r.fps - 60) < 1 && r.uneven < 0.01, `called 120 times, 60 asked for: every other one: ${tell(r)}`);
r = quick(PHONE, { per: 5, hz: 90, twice: false });
ok(r.fps > 88 && r.step.ratio === full && r.changes === 0, `90 Hz screen: ${tell(r)}`);
r = quick(PHONE, { per: 5, hz: 30 });
ok(r.fps > 58 && r.step.ratio === full, `power saver from the start, called 30 times: ${tell(r)}`);
r = quick(PHONE, { per: 5, held: { at: 15, hz: 30 } });
ok(r.fps > 58 && r.changes < 12, `power saver on the way: ${tell(r)}`);
r = quick(PHONE, { per: 5, mode: 'sharp' });
ok(r.fps > 118 && r.log.length === 1, `sharp, quick enough: ${tell(r)}`);
r = quick(PHONE, { per: 11, mode: 'sharp' });
ok(r.fps > 55 && r.log.every(([, q]) => q === full), `sharp, not quick enough: keeps the full picture: ${tell(r)}`);
r = quick(PHONE, { per: 5, mode: 'smooth' });
ok(r.fps > 118 && r.step.fast && r.step.ratio < full * 0.75, `smooth: ${tell(r)}`);

// ---- the time between two pictures, as the ride gets it: the browser's clock is
// off by up to a millisecond, and now and then a picture is left out
function even({ hz, twice = false, round = 1, drop = 0, seconds = 20, then = null }) {
  const beat = new Beat({ draw() {}, pace: () => (twice ? 'quick' : 'steady'), twice });
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const steps = [];
  let true0 = 0;
  let at = 1000;
  let sum = 0;
  let last = null;
  while (at < 1000 + seconds * 1000) {
    const tick = 1000 / (then && at > 1000 + then.at * 1000 ? then.hz : hz);
    at += tick * (rnd() < drop ? 2 : 1);
    const said = Math.round(at / round) * round + (rnd() < 0.05 ? 0.4 : 0);
    beat.call(said);
    clearTimeout(beat.timer);
    for (const t of twice ? [said, said + beat.lately / 2] : [said]) {
      const dt = beat.even(t) * 1000;
      const real = last === null ? 0 : t - last;
      last = t;
      if (at < 3000) continue;
      if (!true0) true0 = t - dt;
      sum += dt;
      const one = tick / (twice ? 2 : 1);
      steps.push([Math.abs(dt / one - Math.round(dt / one)) * one, Math.abs(real / one - Math.round(real / one)) * one]);
    }
  }
  const mid = (k) => steps.reduce((q, x) => q + x[k], 0) / steps.length;
  return { off: mid(0), was: mid(1), drift: sum - (last - true0) };
}
for (const [name, o] of Object.entries({ 'iPhone, 60 calls in whole ms': { hz: 60 }, '59.94 Hz': { hz: 59.94 }, 'drawn twice': { hz: 60, twice: true }, '120 Hz': { hz: 120 }, '90 Hz, some left out': { hz: 90, drop: 0.03 }, '60 Hz, slows to 30': { hz: 60, then: { at: 8, hz: 30 } }, '144 Hz, exact clock': { hz: 144, round: 0.1 } })) {
  const q = even(o);
  ok(q.off < 0.12 && q.off <= q.was && Math.abs(q.drift) < 9, `${name}: steps off by ${q.off.toFixed(3)} ms, by the browser's clock ${q.was.toFixed(3)}; ${q.drift.toFixed(1)} ms out after 17 s`);
}
process.exit(bad ? 1 : 0);
