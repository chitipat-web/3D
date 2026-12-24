// Checks the engine sound without a browser: loudness and pitch over the rev
// range, stock and aftermarket exhaust, other sample rates, start and stop,
// rev limiter, computing time.
//   node tools/check-sound.mjs [bike] [out.wav]   also writes a listening sample
import fs from 'node:fs';
import { makeEngineDSP } from '../src/engine-dsp.js';
import { RevModel } from '../src/engine-rev.js';
import { bikeOf, isBike } from '../src/bikes.js';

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
const clean = (o) => o.slice(0, 3).every((c) => c.every((v) => Number.isFinite(v) && Math.abs(v) < 150));

function steady(rpm, throttle, open, fs = 48000) {
  const e = new EngineDSP(fs);
  e.set({ rpm, throttle, spark: 1, fuel: 1, open });
  e.rpm = rpm;
  const n = Math.round(fs * 1.6);
  const out = Array.from({ length: 4 }, () => new Float32Array(n));
  const t = performance.now();
  e.process(out, n);
  const load = (performance.now() - t) / 1600;
  const x = out[3].slice(n - Math.round(fs * 0.8));
  const order = (k) => tone(x, (k * rpm) / 60, fs);
  return { level: dB(rms(x)), fire: order(2), half: Math.max(order(0.5), order(1), order(1.5)), clean: clean(out), load };
}

// four cylinders in turn: two bangs a revolution must lead over uneven ones
const WORK = [[1300, 0], [4000, 0.2], [6750, 1], [9300, 1], [11500, 1], [13500, 1], [REDLINE_RPM - 500, 1]];
const level = [[], []];
let load = 0;
for (const open of [0, 1]) {
  for (const [rpm, thr] of WORK) {
    const s = steady(rpm, thr, open);
    level[open].push(s.level);
    load = Math.max(load, s.load);
    ok(s.clean && s.fire - s.half > 10, `${open ? 'aftermarket' : 'stock      '} ${rpm} rpm: ${s.level.toFixed(0)} dB at 1 m, firing note ${((rpm / 60) * 2).toFixed(0)} Hz ${(s.fire - s.half).toFixed(0)} dB above the uneven ones`);
  }
}
ok(level[0][0] > 70 && level[0][0] < 90, `idle ${level[0][0].toFixed(0)} dB`);
ok(level[0].slice(2).every((v) => v > level[0][0] + 18 && v < 122), 'full throttle far louder than idle');
ok(level[1].every((v, i) => v > level[0][i]), 'aftermarket exhaust louder everywhere');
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
const runs = [garage(0), garage(1)];
const g = runs[0];
ok(runs.every((r) => r.good), 'start, blips, limiter and stop without a glitch');
ok(Math.abs(g.at(4.4) - IDLE_RPM) < 90, `settles at ${g.at(4.4).toFixed(0)} rpm after the start`);
ok(Math.max(...g.log) > REDLINE_RPM - 500 && Math.max(...g.log) < REDLINE_RPM + 100, `limiter holds ${Math.max(...g.log).toFixed(0)} rpm`);
ok(g.log.findIndex((v) => v > 15000) / 60 - 9 < 0.9, `free revs to 15000 in ${(g.log.findIndex((v) => v > 15000) / 60 - 9).toFixed(2)} s`);
ok(Math.abs(g.at(14.5) - IDLE_RPM) < 90, 'back to idle after the limiter');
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
