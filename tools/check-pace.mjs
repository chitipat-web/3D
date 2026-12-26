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
const TABLET = { width: 1180, height: 820, dpr: 2, small: true };
const DESK = { width: 1920, height: 950, dpr: 1, small: false };
const RETINA = { width: 1440, height: 800, dpr: 2, small: false };

// ms for a frame: fixed + per million pixels, shown at the next refresh
const pixels = (screen, share) => (screen.width * screen.height * (screen.dpr * share) ** 2) / 1e6;
function drive(screen, { fixed = 2, per, hz = 60, seconds = 90, rate = 60, sharp = 'auto', hold = true, later = null, share = 1 }) {
  now.t = 1000;
  let step;
  const log = [];
  const steps = ladder({ ...screen, sharp, hold });
  const pace = new Pace(steps, { share, rate, apply: (s) => { step = s; log.push([now.t / 1000 - 1, s.share]); } });
  const tick = 1000 / hz;
  let late = 0;
  let n = 0;
  let first = null;
  const due = rate === 30 ? 34 : 19;
  for (; now.t < 1000 + seconds * 1000;) {
    const slow = later && now.t > 1000 + later.at * 1000 ? later.by : 1;
    const work = (fixed + per * pixels(screen, step.share)) * slow;
    const dt = Math.max(rate === 30 ? 2 : 1, Math.ceil(work / tick - 1e-6)) * tick;
    now.t += dt;
    pace.frame(dt / 1000);
    if (dt < due) first ??= now.t / 1000 - 1;
    if (now.t > 11000) {
      n++;
      if (dt > due) late++;
    }
  }
  return { late: late / n, first, step, log, pace, steps, changes: log.filter(([t]) => t > 30).length };
}
const show = (r) => `share ${r.step.share.toFixed(2)}, smooth after ${r.first === null ? 'never' : r.first.toFixed(1) + ' s'}, ${(r.late * 100).toFixed(1)}% late, ${r.changes} changes after 30 s`;

for (const [name, s] of Object.entries({ PHONE, TABLET, DESK, RETINA })) console.log(name, ladder(s).map((q) => q.toFixed(2)).join(' '));
ok(ladder(PHONE)[0] === 1, 'a phone may have every pixel of its screen');
ok(ladder(PHONE).every((s, i, l) => !i || (s < l[i - 1] && s > l[i - 1] * 0.9)), 'steps too small to be seen');
ok(ladder({ ...PHONE, sharp: 0.6 })[0] === 0.6 && ladder({ ...PHONE, sharp: 1 }).at(-1) >= 0.58, 'as asked for, and not much below');
ok(ladder({ ...PHONE, sharp: 0.8, hold: false }).length === 1, 'or exactly that');
let r = drive(PHONE, { per: 2 });
ok(r.step.share === 1 && r.late === 0, `quick phone keeps the full picture: ${show(r)}`);
r = drive(PHONE, { per: 7, fixed: 3 });
ok(r.first < 3 && r.late < 0.06 && r.changes < 6 && r.step.share > 0.66, `slower phone gets smooth in under 3 s: ${show(r)}`);
r = drive(PHONE, { per: 24, fixed: 3 });
ok(r.first < 3 && r.late < 0.06 && r.changes < 6, `old phone, too: ${show(r)}`);
r = drive(PHONE, { per: 2, hz: 120 });
ok(r.step.share === 1, `120 Hz screen: ${show(r)}`);
r = drive(PHONE, { per: 2, hz: 30 });
ok(r.step.share > 0.85 && r.changes <= 12, `held at 30 by a power saver, sharpness is not thrown away: ${show(r)}`);
r = drive(PHONE, { per: 7, rate: 30 });
ok(r.step.share === 1 && r.late === 0, `30 a second leaves time for every pixel: ${show(r)}`);
r = drive(DESK, { per: 11, fixed: 4 });
ok(r.first < 4 && r.late < 0.06 && r.changes < 6, `office computer: ${show(r)}`);
r = drive(RETINA, { per: 2 });
ok(r.step.share === 1 && r.late === 0, `good laptop: ${show(r)}`);
r = drive(DESK, { per: 5, later: { at: 20, by: 1.7 } });
ok(r.late < 0.05, `gets warm and slows down on the way: ${show(r)}`);
r = drive(PHONE, { per: 2, share: 0.5 });
ok(r.step.share === 1, `goes back up when there is time to spare: ${show(r)}`);
r = drive(PHONE, { per: 40, sharp: 1, hold: false });
ok(r.log.every(([, s]) => s === 1) && r.step.lean, 'without giving way: as sharp as ever, only what is mirrored goes');
r = drive(PHONE, { per: 12, sharp: 1, fixed: 3 });
ok(r.step.share >= 0.58, `best picture on a slow phone: not below what was asked for: ${show(r)}`);
r = drive(PHONE, { per: 400, fixed: 20, seconds: 60 });
ok(r.step.share === r.steps.at(-1), `far too slow, frames of half a second and more: goes all the way down: ${show(r)}`);
r = drive(DESK, { per: 1, seconds: 20 });
ok(Math.abs(r.pace.fps - 60) < 1.5, `counts the frames of a second: ${r.pace.fps.toFixed(1)}`);
const wait = new Pace(ladder(PHONE), { apply() {} });
for (const dt of [0.0002, 5, 0.6, ...Array(70).fill(1 / 60)]) wait.frame(dt);
ok(wait.at === 0 && Math.abs(wait.fps - 60) < 2, `back from another window: nothing changes, ${wait.fps.toFixed(1)} a second`);
const kept = new Pace(ladder(PHONE), { share: 0.7, apply() {} });
kept.load(ladder(PHONE));
ok(Math.abs(kept.share - 0.7) < 0.05, `turned on its side: stays about as sharp: ${kept.share.toFixed(2)}`);

// ---- 120 pictures a second: the page is called `hz` times a second, and draws
// twice for each call where its canvas was handed over (src/beat.js)
// trim: ms for what is mirrored, while it is drawn; hitch: one in so many takes longer
// start: for so many seconds everything takes `times` as long, as on a full grid
function quick(screen, { fixed = 1.5, trim = 0, hitch = 0, per, hz = 60, twice = true, pair = false, sharp = 'auto', hold = true, share = 1, seconds = 60, rate = 120, held = null, start = null }) {
  now.t = 1000;
  let alarm = null;
  const real = [globalThis.setTimeout, globalThis.clearTimeout];
  globalThis.setTimeout = (f, ms) => (alarm = { f, at: now.t + Math.max(1, Math.floor(ms)) });
  globalThis.clearTimeout = () => (alarm = null);
  let step;
  let was = 1000;
  const log = [];
  const seen = []; // when each picture was ready, and for when it was meant
  const pace = new Pace(ladder({ ...screen, sharp, hold }), { share, rate, apply: (s) => { step = s; log.push([now.t / 1000 - 1, s.share, !!s.fast, s.lean]); } });
  const beat = new Beat({
    twice,
    pair,
    pace: () => (rate === 30 ? 'slow' : now.t < 1000 ? 'steady' : pace.fast ? 'quick' : 'steady'),
    draw(t) {
      if (now.t < 1000) return;
      const dt = now.t - was;
      was = now.t;
      pace.best = beat.best;
      pace.frame(dt / 1000);
      now.t += (hitch && seen.length % hitch === 0 ? 6 : 0) + (fixed + (step.lean ? 0 : trim) + per * pixels(screen, step.share)) * (start && now.t < 1000 + start.seconds * 1000 ? start.times : 1);
      seen.push([now.t, t]);
    },
  });
  // the title screen has been up for a while
  for (now.t = 0; now.t < 990; now.t += 1000 / hz) beat.call(now.t);
  now.t = 1000;
  for (; now.t < 1000 + seconds * 1000;) {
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
  }
  [globalThis.setTimeout, globalThis.clearTimeout] = real;
  const late = seen.filter(([t]) => t > 21000);
  const steps = late.slice(1).map(([, t], i) => t - late[i][1]);
  const mid = [...steps].sort((a, b) => a - b)[steps.length >> 1];
  const turns = log.filter(([, , f], i) => i && f !== log[i - 1][2]).length;
  return { step, pace, beat, log, turns, fps: (late.length - 1) / ((late.at(-1)[0] - late[0][0]) / 1000), mid, uneven: steps.filter((x) => Math.abs(x - mid) > 1.5).length / steps.length, changes: log.filter(([t]) => t > 20).length };
}
const tell = (r) => `${r.fps.toFixed(0)} a second, share ${r.step.share.toFixed(2)}${r.step.fast ? ' fast' : ''}, ${(r.uneven * 100).toFixed(1)}% uneven, ${r.changes} changes after 20 s`;
r = quick(PHONE, { per: 1.6 });
ok(r.fps > 118 && r.step.share === 1 && r.uneven === 0, `quick iPhone, called 60 times: ${tell(r)}`);
r = quick(PHONE, { per: 3 });
ok(r.fps > 114 && r.step.fast && r.step.share < 1 && r.uneven < 0.03, `gives up some sharpness for it: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, pair: true });
ok(r.fps > 118 && r.step.share === 1 && r.uneven === 0, `the same with two pictures for each call: ${tell(r)}`);
r = quick(PHONE, { per: 3, pair: true });
ok(r.fps > 114 && r.step.fast && r.step.share < 1 && r.uneven < 0.03, `and with some sharpness less: ${tell(r)}`);
r = quick(PHONE, { per: 2, fixed: 9, pair: true });
ok(Math.abs(r.fps - 60) < 1 && !r.step.fast && r.step.share === 1 && r.uneven < 0.04, `or evenly 60, one for each call: ${tell(r)}`);
r = quick(PHONE, { per: 1, hz: 30, pair: true, rate: 60 });
ok(Math.abs(r.fps - 60) < 1, `called only 30 times by a power saver, two pictures each: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, trim: 3 });
ok(r.fps > 116 && r.step.fast && r.step.lean && r.step.share === 1 && r.changes < 6, `what is mirrored goes for 120, and the picture stays sharp: ${tell(r)}`);
r = quick(PHONE, { per: 0.6, fixed: 2.5, hitch: 5, hz: 120, twice: false });
ok(r.step.fast && r.turns === 0 && r.fps > 95 && r.step.share > 0.59, `asked for 120, and now and then one is late: ${tell(r)}`);
r = quick(PHONE, { per: 0.6, fixed: 2.5, hitch: 5, hz: 120, twice: false, rate: 'auto' });
ok(Math.abs(r.fps - 60) < 1 && r.step.share === 1, `by itself: rather evenly 60 then: ${tell(r)}`);
r = quick(PHONE, { per: 2, fixed: 8.5 });
ok(Math.abs(r.fps - 60) < 1 && r.step.share === 1 && r.uneven < 0.04 && r.turns === 3, `too slow for 120 whatever the picture: evenly 60, at full sharpness, after one more try: ${tell(r)}`);
r = quick(PHONE, { per: 2, fixed: 8.5, rate: 'auto' });
ok(Math.abs(r.fps - 60) < 1 && r.turns === 3, `not asked for: one more try, too: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, start: { seconds: 2, times: 3 } });
ok(r.fps > 118 && r.step.fast && r.turns === 0 && r.step.share > 0.95, `the first two seconds take three times as long: 120 all the same: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, start: { seconds: 9, times: 3 } });
ok(r.step.fast && r.turns === 2, `the first nine do: tries again, and stays with 120: ${tell(r)}`);
r = quick(PHONE, { per: 2, rate: 60 });
ok(Math.abs(r.fps - 60) < 1 && r.uneven === 0, `60 when asked for: ${tell(r)}`);
r = quick(PHONE, { per: 2, rate: 30 });
ok(Math.abs(r.fps - 30) < 1 && r.uneven === 0, `30 when asked for: ${tell(r)}`);
r = quick(PHONE, { per: 2, rate: 30, hz: 120, twice: false });
ok(Math.abs(r.fps - 30) < 1 && r.uneven === 0, `and on a screen that shows 120: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, hz: 120, twice: false, rate: 'auto' });
ok(r.fps > 118 && r.step.share === 1 && r.uneven === 0, `called 120 times: ${tell(r)}`);
r = quick(PHONE, { per: 4.5, hz: 120, twice: false, rate: 'auto' });
ok(Math.abs(r.fps - 60) < 1 && r.step.share > 0.9 && r.uneven < 0.02, `by itself: rather 60 and sharp than 120 and soft: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, hz: 120 });
ok(r.fps > 118 && r.fps < 122, `handed over, but called 120 times: not twice: ${tell(r)}`);
r = quick(PHONE, { per: 2, hz: 120, twice: false, rate: 60 });
ok(Math.abs(r.fps - 60) < 1 && r.uneven < 0.01, `called 120 times, 60 asked for: every other one: ${tell(r)}`);
r = quick(PHONE, { per: 2, hz: 144, twice: false, rate: 60 });
ok(r.fps > 70 && r.fps < 73 && r.uneven < 0.01, `144 Hz screen, 60 asked for: every other one: ${tell(r)}`);
r = quick(PHONE, { per: 2, hz: 90, twice: false, rate: 'auto' });
ok(r.fps > 88 && r.step.share === 1 && r.changes === 0, `90 Hz screen: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, hz: 30 });
ok(r.fps > 58 && r.step.share === 1, `power saver from the start, called 30 times: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, held: { at: 15, hz: 30 } });
ok(r.fps > 58 && r.changes < 12, `power saver on the way: ${tell(r)}`);
r = quick(PHONE, { per: 1.6, sharp: 1, hold: false });
ok(r.fps > 118 && r.log.length === 1, `every pixel, quick enough: ${tell(r)}`);
r = quick(PHONE, { per: 4, sharp: 1, hold: false });
ok(r.fps > 55 && r.log.every(([, q]) => q === 1), `every pixel, not quick enough: keeps the full picture: ${tell(r)}`);

// ---- the iPhone app, where the card works by itself and the app says how much of the
// time it does. It takes its time over little work: its clock follows what there is to do.
// full, fixed: ms at its quickest for every pixel of the screen, and whatever the picture
// hiccup: every so many seconds something else holds the pictures up for 45 ms
// spell: every so many seconds the page needs 10 ms a picture for two seconds, as where many ride close by
function metal({ full, fixed = 1.5, page = 3, hiccup = 0, spell = 0, rate = 120, seconds = 90, told = true, start = 1, hot = null }) {
  now.t = 1000;
  let step;
  const log = [];
  const pace = new Pace(ladder({ ...PHONE, sharp: 'auto' }), { share: start, rate, apply: (s) => { step = s; log.push([now.t / 1000 - 1, s.share, !!s.fast]); } });
  pace.best = 1000 / 120;
  let script = 0;
  let [clock, ready, was, at, work, n, skipped, sharp, drawn, k] = [0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < seconds * 120; i++) {
    now.t = 1000 + (i * 1000) / 120;
    if (i % 6 === 0) { // the clock goes for three quarters of the time at work
      clock = Math.min(hot && now.t > 1000 + hot.at * 1000 ? hot.most : 1, Math.max(0.35, clock + ((work - was) / 50 / 0.75 - 1) * clock * 0.3));
      was = work;
    }
    if (i % 120 === 119) {
      const busy = work / 1000;
      if (told) pace.busy = busy;
      pace.card = busy * 1000 / Math.max(1, n) * (told ? 1 : 1.4);
      [work, was, n] = [0, 0, 0];
    }
    if (!step.fast && ++k % 2) continue;
    const held = hiccup && now.t % (hiccup * 1000) < 45;
    if (held || script - now.t > 8.33 || ready - now.t > 2.2 * 8.33) {
      if (now.t > 21000) skipped++;
      continue;
    }
    pace.frame((now.t - at) / 1000);
    at = now.t;
    const ms = (fixed + (full - fixed) * step.share ** 2) / clock;
    const own = spell && now.t % (spell * 1000) < 2000 ? 10 : page;
    script = Math.max(script, now.t) + own;
    const from = Math.max(ready, script);
    ready = from + ms;
    work += ms;
    n++;
    if (now.t > 21000) {
      drawn++;
      sharp += step.share;
    }
  }
  const turns = log.filter(([, , f], i) => i && f !== log[i - 1][2]).length;
  return { step, fps: drawn / (seconds - 20), sharp: sharp / drawn, turns, changes: log.filter(([t]) => t > 20).length };
}
const say = (r) => `${r.fps.toFixed(1)} a second, share ${r.sharp.toFixed(2)} on the whole${r.step.fast ? ', fast' : ''}, ${r.changes} changes after 20 s`;
r = metal({ full: 5 });
ok(r.fps > 119 && r.sharp > 0.99 && r.turns === 0, `Metal, a quick card: every pixel at 120: ${say(r)}`);
r = metal({ full: 5, hiccup: 5 });
ok(r.fps > 117 && r.sharp > 0.97 && r.turns === 0, `something else holds it up now and then: the picture stays sharp: ${say(r)}`);
r = metal({ full: 5, spell: 12 });
ok(r.fps > 114 && r.sharp > 0.97 && r.turns === 0 && r.changes < 4, `the page is busy for two seconds now and then: fewer pixels would not help, and what is mirrored does not come and go: ${say(r)}`);
r = metal({ full: 5, start: 0.6 });
ok(r.fps > 119 && r.sharp > 0.99, `was soft the last time: sharp again: ${say(r)}`);
r = metal({ full: 10 });
ok(r.fps > 116 && r.sharp > 0.72 && r.turns === 0, `a slower one: as sharp as it can: ${say(r)}`);
r = metal({ full: 10, hiccup: 5 });
ok(r.fps > 114 && r.sharp > 0.7 && r.turns === 0, `and with hiccups: ${say(r)}`);
r = metal({ full: 5, hot: { at: 40, most: 0.5 } });
ok(r.fps > 114 && r.sharp > 0.8, `gets hot, and does half as much: ${say(r)}`);
r = metal({ full: 26, fixed: 11 });
ok(Math.abs(r.fps - 60) < 2 && !r.step.fast && r.sharp > 0.52, `much too slow for 120: 60: ${say(r)}`);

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

// pictures that fail: the next ones come all the same, and somebody is told once
{
  const { error } = console;
  let said = 0;
  console.error = () => said++;
  let [n, told, broken] = [0, 0, false];
  const beat = new Beat({ draw() { n++; if (broken) throw new Error('on purpose'); }, pace: () => 'free', twice: false, stuck: () => told++ });
  let t = 0;
  const run = (k) => { for (let i = 0; i < k; i++) beat.call((t += 1000 / 60)); };
  run(5);
  broken = true;
  run(1);
  broken = false;
  run(5);
  ok(n === 11 && !told && said === 1, `one picture fails: ${n} of 11 were drawn, ${told ? 'told' : 'no alarm'}`);
  broken = true;
  run(100);
  console.error = error;
  ok(told === 1 && said === 4, `all of them fail: told ${told} time, ${said - 1} errors written`);
}
// How often does an iPhone call? The app shows two pictures for each call, unless
// the calls themselves are quick already; a busy one's uneven calls are not.
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' }, configurable: true });
const { Beat: Theirs } = await import('../src/beat.js?iphone');
for (const [what, gaps, native] of [
  ['even at 60', [16.7], false],
  ['late and early in turn', [22.2, 11.1], false],
  ['now and then two beats late', [33.3, 11, 12, 11, 16.3], false],
  ['busy, then even at 60', [...Array(80).fill([24, 9.3]).flat(), 16.7], false],
  ['at 120 by itself', [8.3], true],
  ['at 120 by itself, sometimes late', [8.3, 8.3, 8.3, 8.3, 16.7], true],
]) {
  const b = new Theirs({ draw() {}, pace: () => 'quick', pair: true, stuck() {} });
  let t = 1000;
  for (let i = 0; i < 400; i++) b.call((t += gaps[Math.min(i, gaps.length > 9 ? gaps.length - 1 : Infinity) % gaps.length]));
  ok(b.native === native && b.half() === !native && Math.abs(b.best - 1000 / 120) < 0.4, `calls ${what}: ${native ? 'quick already' : 'two pictures for each'}, best ${b.best.toFixed(1)} ms`);
}

process.exit(bad ? 1 : 0);
