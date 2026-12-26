// Checks the engine sound without a browser: loudness and pitch over the rev
// range with each kind of exhaust, the noise standing still against published
// figures, other sample rates, start and stop, rev limiter, computing time.
//   node tools/check-sound.mjs [vehicle] [out.wav]   also writes a listening sample
import fs from 'node:fs';
import { makeEngineDSP } from '../src/engine-dsp.js';
import { RevModel } from '../src/engine-rev.js';
import { BIKES, TWO_WHEELS, bikeOf, isBike } from '../src/bikes.js';

const BIKE = bikeOf(process.argv.find(isBike));
const { idle: IDLE_RPM, limit: REDLINE_RPM } = BIKE;
const EngineDSP = makeEngineDSP(BIKE.sound);
let bad = 0;
const ok = (good, m) => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'FAIL', m);
};
const rms = (x) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
const dB = (p) => 20 * Math.log10(p / 2e-5 + 1e-9);
// strength of one frequency
const tone = (x, f, fs) => {
  let re = 0;
  let im = 0;
  for (let i = 0; i < x.length; i++) {
    const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length);
    re += x[i] * h * Math.cos((2 * Math.PI * f * i) / fs);
    im += x[i] * h * Math.sin((2 * Math.PI * f * i) / fs);
  }
  return dB((4 * Math.hypot(re, im)) / x.length);
};
// (the page rounds off peaks above 4; a bang after a quiet moment may pass that)
const clean = (o) => o.slice(0, 3).every((c) => c.every((v) => Number.isFinite(v) && Math.abs(v) < 400));

function steady(rpm, throttle, open, fs = 48000, quiet = 0) {
  const e = new EngineDSP(fs);
  e.set({ rpm, throttle, spark: 1, fuel: 1, open, quiet });
  e.rpm = rpm;
  e.temp = 480 + 170 * Math.min(1, rpm / 9000) + 420 * throttle * Math.min(1, rpm / 5000 + 0.3); // warmed through
  const n = Math.round(fs * 1.6);
  const out = Array.from({ length: 4 }, () => new Float32Array(n));
  const t = performance.now();
  e.process(out, n);
  const load = (performance.now() - t) / 1600;
  const x = out[3].slice(n - Math.round(fs * 0.8));
  const order = (k) => tone(x, (k * rpm) / 60, fs);
  // how much of the sound lies on the notes of the engine's cycle and how much between them
  const notes = [0, 0];
  if (BIKE.car) for (let k = 1; k <= 48; k++) {
    const near = [-0.02, 0, 0.02].map((d) => 10 ** (order(k / 2 + (d * 6000) / rpm) / 10));
    notes[0] += Math.max(...near);
    notes[1] += 10 ** (order(k / 2 + 0.25) / 10);
  }
  return { x, level: dB(rms(x)), fire: order(2), half: Math.max(order(0.5), order(1), order(1.5)), v6: Math.max(order(1.5), order(3), order(4.5), order(6)) - Math.max(order(0.5), order(1), order(2), order(2.5), order(3.5)), notes: 10 * Math.log10(notes[0] / notes[1]), clean: clean(out), load };
}

// four cylinders in turn: two bangs a revolution must lead over uneven ones
const WORK = [[1300, 0], [4000, 0.2], [6750, 1], [9300, 1], [11500, 1], [13500, 1], [REDLINE_RPM - 500, 1]];
const KINDS = ['stock   ', 'slip-on ', 'short   ', 'complete'];
const level = [[], [], [], []];
let load = 0;
for (const open of BIKE.car ? [] : [0, 1, 2, 3]) {
  for (const [rpm, thr] of WORK) {
    const s = steady(rpm, thr, open);
    level[open].push(s.level);
    load = Math.max(load, s.load);
    ok(s.clean && s.fire - s.half > 10, `${KINDS[open]} ${rpm} rpm: ${s.level.toFixed(0)} dB at 1 m, firing note ${((rpm / 60) * 2).toFixed(0)} Hz ${(s.fire - s.half).toFixed(0)} dB above the uneven ones`);
  }
}
if (!BIKE.car) {
  ok(level[0][0] > 70 && level[0][0] < 90, `idle ${level[0][0].toFixed(0)} dB`);
  ok(level[0].slice(2).every((v) => v > level[0][0] + 18 && v < 122), 'full throttle far louder than idle');
  for (const k of [1, 2, 3]) ok(level[k].every((v, i) => v > level[0][i] - (i ? 0 : 1)), `${KINDS[k].trim()} exhaust louder than the stock one`);
  // Standing, half a metre from the silencer, at half the revs of peak power.
  // Stock: on the bikes' papers. The others: what Akrapovič states for its
  // slip-on and complete systems, without the insert (with it 4 to 10 dB less).
  const PAPER = { zx6r: [6750, [91.6, 94], [96.2, 104.1], [101.8, 108.5]], r6: [7250, [97, 97], [101, 104], [107.8, 107.8]], cbr600rr: [7000, [94, 94], null, [103.2, 103.2]] }[BIKE.id];
  function standing(open, quiet) {
    const rpm = PAPER[0];
    // the throttle that holds these revs
    let [a, b] = [0, 0.6];
    for (let k = 0; k < 16; k++) {
      const m = (a + b) / 2;
      const r = Object.assign(new RevModel(BIKE), { state: 'run', rpm, throttle: m });
      for (let i = 0; i < 40; i++) r.update(1 / 60, m);
      if (r.rpm > rpm) b = m;
      else a = m;
    }
    const { x } = steady(rpm, a, open, 48000, quiet);
    let sum = 0;
    for (let f = rpm / 120; f < 9000; f += rpm / 120) { // every half order, as the ear hears it
      const g = f * f;
      const w = (1.2589 * 148693636 * g * g) / ((g + 424.36) * Math.sqrt((g + 11599.29) * (g + 544496.41)) * (g + 148693636));
      sum += (w * 10 ** (tone(x.subarray(0, 19200), f, 48000) / 20)) ** 2;
    }
    return 10 * Math.log10(sum / 2) + 6;
  }
  const loud = [0, 1, 2, 3].map((k) => standing(k, 0));
  for (const [k, i] of [[0, 1], [1, 2], [3, 3]]) if (PAPER[i]) ok(loud[k] > PAPER[i][0] - 2 && loud[k] < PAPER[i][1] + 2, `${KINDS[k].trim()}: ${loud[k].toFixed(1)} dB(A) standing at ${PAPER[0]} rpm, published ${PAPER[i].join(' to ')}`);
  ok(loud[2] > loud[1], `short: ${loud[2].toFixed(1)} dB(A)`);
  for (const k of [1, 2, 3]) {
    const less = loud[k] - standing(k, 1);
    ok(less > 3 && less < 11, `the insert takes ${less.toFixed(1)} dB off the ${KINDS[k].trim()} one`);
  }
  // the three bikes do not sound alike: share of the higher notes at the same revs
  const hard = (id) => {
    const e = new (makeEngineDSP(BIKES[id].sound))(48000);
    const all = [0, 1, 2, 3].map(() => new Float32Array(38400));
    let s = 0;
    for (const rpm of [8000, 9500, 11000, 12500, 14000]) {
      e.set({ rpm, throttle: 1, spark: 1, fuel: 1, open: 0 });
      e.rpm = rpm;
      e.process(all, 38400);
      const x = all[3].subarray(19200);
      const t = [2, 4, 6, 8, 10, 12].map((k) => 10 ** (tone(x, (k * rpm) / 60, 48000) / 10));
      s += (10 * Math.log10((t[2] + t[3] + t[4] + t[5]) / t.reduce((p, q) => p + q, 0))) / 5;
    }
    return s;
  };
  if (BIKE.id === 'zx6r') {
    const h = TWO_WHEELS.map((id) => [id, hard(id)]);
    ok(Math.max(...h.map(([, v]) => v)) === h[1][1], `the R6 sounds hardest: ${h.map(([id, v]) => `${id} ${v.toFixed(1)}`).join(', ')} dB of high notes`);
  }

}
// The car: one exhaust. 128 dB(A) was measured on the bench in 2016, and with no
// generator on the turbo about 6 dB more are expected from 2026 on; the V6 with
// three crank pins sings in threes: 1.5, 3, 4.5 ... times the revs.
if (BIKE.car) {
  for (const [rpm, thr] of [[4000, 0.05], [7000, 0.5], [9000, 1], [10000, 1], [11000, 1], [12000, 1], [12800, 1]]) {
    const s = steady(rpm, thr, 0);
    load = Math.max(load, s.load);
    ok(s.clean && s.v6 > 3 && s.notes > (thr < 0.1 ? 6 : 14), `${rpm} rpm: ${s.level.toFixed(0)} dB at 1 m, the V6's notes ${s.v6.toFixed(0)} dB above others, ${s.notes.toFixed(0)} dB above what lies between`);
    if (thr === 1 && rpm > 10400) ok(s.level > 126 && s.level < 137, `  as loud as measured and foretold: 128 to 134`);
  }
  const [pull, drag] = [[1, 1], [0, 0]].map(([thr, fuel]) => { const e = new EngineDSP(48000); e.set({ rpm: 10500, throttle: thr, spark: 1, fuel }); e.rpm = 10500; const o = [0, 1, 2, 3].map(() => new Float32Array(48000)); e.process(o, 48000); return dB(rms(o[3].slice(24000))); });
  ok(pull - drag > 6, `dragged along ${(pull - drag).toFixed(0)} dB quieter than pulling`);
}

ok(load < 0.35, `computing takes ${(load * 100).toFixed(0)}% of the playing time at most`);
const ref = steady(11500, 1, 0);
for (const fs of [44100, 96000]) {
  const s = steady(11500, 1, 0, fs);
  ok(s.clean && Math.abs(s.fire - ref.fire) < 6, `${fs} Hz: firing note within ${Math.abs(s.fire - ref.fire).toFixed(1)} dB of 48000 Hz`);
}

// a visit to the garage: start, idle, blips, limiter, off
const HAND = [[4.6, 4.8, 0.7], [5.9, 6.1, 0.7], [7.1, 7.45, 0.7], [9, 10.9, 1]];
function garage(open) {
  const FR = 800;
  const e = new EngineDSP(48000);
  const revs = new RevModel(BIKE);
  const log = [];
  const mix = new Float32Array(17 * 48000);
  let good = true;
  for (let k = 0; k * FR < mix.length; k++) {
    const t = k / 60;
    if (k === 18) revs.start();
    if (k === 15 * 60) revs.stop();
    const hand = HAND.find(([a, b]) => t > a && t < b);
    e.set({ ...revs.update(1 / 60, hand ? hand[2] : 0), open });
    const out = [0, 1, 2].map(() => new Float32Array(FR));
    if (!e.still()) e.process(out, FR);
    good = good && clean(out);
    for (let i = 0; i < FR; i++) mix[k * FR + i] = 0.8 * Math.tanh(0.9 * out[0][i] + 1.4 * out[1][i] + 1.2 * out[2][i]);
    log.push(revs.rpm);
  }
  return { good, mix, log, at: (t) => log[Math.round(t * 60)] };
}
const FREE = Math.min(15000, REDLINE_RPM - 600);
const runs = [garage(0), garage(1)];
const g = runs[0];
ok(runs.every((r) => r.good), 'start, blips, limiter and stop without a glitch');
ok(Math.abs(g.at(4.4) - IDLE_RPM) < (BIKE.car ? 200 : 90), `settles at ${g.at(4.4).toFixed(0)} rpm after the start`);
ok(Math.max(...g.log) > REDLINE_RPM - 500 && Math.max(...g.log) < REDLINE_RPM + 100, `limiter holds ${Math.max(...g.log).toFixed(0)} rpm`);
ok(g.log.findIndex((v, i) => i > 540 && v > FREE) / 60 - 9 < 0.9, `free revs to ${FREE} in ${(g.log.findIndex((v, i) => i > 540 && v > FREE) / 60 - 9).toFixed(2)} s`);
ok(Math.abs(g.at(14.5) - IDLE_RPM) < (BIKE.car ? 200 : 90), 'back to idle after the limiter');
ok(g.at(16.9) === 0 && rms(g.mix.slice(-4800)) < 1e-3, 'silent after switching off');

const WAV = process.argv.find((a) => a.endsWith('.wav'));
if (WAV) {
  const n = runs.reduce((a, r) => a + r.mix.length, 0);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24);
  b.writeUInt32LE(96000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  let i = 44;
  for (const r of runs) for (const v of r.mix) i = b.writeInt16LE(Math.round(v * 32767), i);
  fs.writeFileSync(WAV, b);
}
console.log(bad ? `${bad} problem(s)` : 'sound OK');
process.exit(bad ? 1 : 0);
