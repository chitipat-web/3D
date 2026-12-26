// Checks the ghost's path: it must be where the recorded bike was, all the way
// round, move smoothly, and agree with the gap shown on screen.
//   node tools/check-ghost.mjs
import { LapPath } from '../src/ghost-path.js';
import { course, track } from './each-course.mjs';
import { RideSim, STOCK, ROAD_HALF, SLICK, stockOf } from '../src/ride-physics.js';
import { BIKE_IDS } from '../src/bikes.js';
import { pilotLap } from '../src/tuning.js';

let bad = 0;
const ok = (good, m) => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'FAIL', m);
};
for (const standing of [true, false]) {
  const name = standing ? 'from the grid' : 'flying lap';
  const lap = pilotLap(STOCK, track, standing);
  const path = new LapPath(track, lap);
  // the same ride again, next to its ghost
  const sim = new RideSim(track);
  sim.auto = true;
  const from = track.n - (standing ? 7 : Math.round(course.runup / track.step));
  sim.reset(from);
  if (!standing) Object.assign(sim, { v: sim.lineV[from] * 0.9, neutral: false, gear: 3 });
  const worst = { place: 0, v: 0, lean: 0, yaw: 0, gap: 0, jump: 0, off: 0 };
  let clock = 0;
  let last = null;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  while (!sim.last) {
    sim.step(1 / 60);
    clock += 1 / 60;
    if (sim.last || (!standing && !sim.lapOn)) continue;
    const t = standing ? clock - lap.lead : sim.lapTime;
    const g = path.at(t);
    const put = (k, v) => (worst[k] = Math.max(worst[k], Math.abs(v)));
    put('place', Math.hypot(g.x - sim.x, g.z - sim.z));
    if (sim.v > 12) put('v', g.v - sim.v);
    put('lean', (g.lean - sim.lean) * 57.3);
    put('yaw', wrap(g.yaw - sim.yaw) * 57.3);
    put('off', g.off);
    if (sim.lapOn) put('gap', sim.gap(lap.s, t));
    if (last) put('jump', Math.hypot(g.x - last.x, g.z - last.z) - (g.v + last.v) / 120);
    last = g;
  }
  ok(worst.place < 1.2, `${name}: never more than ${worst.place.toFixed(2)} m from the recorded bike`);
  // noted every 24 m: in the chicanes of Monza a bike goes from one side to the other in twice that
  ok(worst.v < 5 && worst.yaw < 6 && worst.lean < (course.id === 'monza' ? 21 : 14), `${name}: speed within ${(worst.v * 3.6).toFixed(1)} km/h, heading ${worst.yaw.toFixed(1)} deg, lean ${worst.lean.toFixed(0)} deg`);
  ok(worst.gap < 0.08, `${name}: a bike level with its ghost shows a gap of ${worst.gap.toFixed(3)} s at most`);
  ok(worst.jump < 0.12 && worst.off < ROAD_HALF, `${name}: moves smoothly (${(worst.jump * 100).toFixed(1)} cm) and stays on the road`);
  if (standing) {
    const a = path.at(-lap.lead);
    const b = path.at(-lap.lead - 5);
    ok(a.v === 0 && b.v === 0 && Math.hypot(a.x - b.x, a.z - b.z) < 1e-6 && Math.abs(a.s + 7 * track.step) < 1e-6, 'waits on the grid');
  }
}
// laps saved before the line was noted, and laps with a note missing
const lap = pilotLap(STOCK, track);
const old = new LapPath(track, { t: lap.t, s: lap.s.map((v, i) => (i === 40 ? -1 : v)) });
let off = 0;
for (let t = 0; t < lap.t; t += 0.05) {
  const g = old.at(t);
  if (!Number.isFinite(g.x + g.z + g.yaw + g.lean)) off = 99;
  off = Math.max(off, Math.abs(g.off));
}
ok(off < ROAD_HALF, 'an older record rides the racing line');
// the times to beat on the title screen
for (const id of BIKE_IDS) for (const mode of ['real', 'easy', 'wet']) {
  const spec = stockOf(id);
  if (mode === 'wet') spec.grip *= SLICK;
  const { t } = pilotLap(spec, track, false, mode !== 'easy');
  const said = course.target[id][mode];
  ok(Math.abs(t - said) < 0.006, `${id}, ${mode}: the title screen says ${said} s, the stock bike does ${t.toFixed(2)} s`);
}
console.log(bad ? `${bad} problem(s)` : 'ghost OK');
process.exit(bad ? 1 : 0);
