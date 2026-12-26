// Checks the replay: the film must show the bike where it was, also in between
// its pictures, over cuts and in a fall; and the cameras along the circuit must
// have it in view all the way round.
//   node tools/check-replay.mjs
import { Film, act, actor, fallCamera, inSight, onAir, placeCameras } from '../src/replay.js';
import { track } from './each-course.mjs';
import { RideSim, STOCK } from '../src/ride-physics.js';

let bad = 0;
const ok = (good, m) => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'FAIL', m);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- a lap and a bit on autopilot at an uneven frame rate, then a crash
const sim = new RideSim(track, STOCK, true);
sim.reset(track.n - 7);
sim.auto = true;
const film = new Film();
const notes = [];
const ghostLap = {};
const note = () => notes.push({
  t: film.t, x: sim.x, z: sim.z, yaw: sim.yaw, v: sim.v, lean: sim.lean, rpm: sim.rpm, gear: sim.gear, front: sim.front.x, bars: sim.steerAngle, lap: sim.lap, lapTime: sim.lapTime,
  y: sim.road.y, bank: sim.road.bank, slope: sim.road.slope, off: sim.off, fall: sim.fall && { kind: sim.fall.kind, t: sim.fall.t, turn: sim.fall.turn }, down: !!sim.fall,
});
let q = 1;
const ride = (until, input) => {
  for (let n = 0; n < 60 * 400 && !until(n); n++) {
    q = (q * 16807) % 2147483647;
    const dt = 1 / 75 + (q / 2147483647) * (1 / 45 - 1 / 75);
    if (input) Object.assign(sim.input, input);
    const was = sim.fall;
    sim.step(dt);
    if (was && !sim.fall) film.jump();
    film.add(sim, dt, sim.lapOn ? { lap: ghostLap, tail: null, who: 'stock', t: sim.lapTime + 0.1 } : null);
    note();
  }
};
ride(() => sim.lap >= 1 && sim.pos.s > 60 && sim.pos.s < 400);
sim.auto = false;
ride(() => sim.fall, { throttle: 1, brake: 0, steer: 1 });
const crash = film.t;
ride((n) => n > 60 && !sim.fall, { throttle: 0, brake: 0, steer: 0 });
sim.auto = true;
ride((n) => n > 300);
ok(sim.falls + 1 > 0 && film.falls.length === 1, `one fall on film (${film.falls[0]?.fall.kind}), ${film.count} pictures of ${film.end.toFixed(1)} s, laps from ${film.laps.map((l) => l.t.toFixed(2)).join(', ')}`);
ok(Math.abs(film.falls[0].t - crash) < 0.05, `the fall is marked where it happened: ${(film.falls[0].t - crash).toFixed(3)} s off`);

// ---- acted out again
const who = actor(sim);
const live = JSON.stringify([sim.x, sim.z, sim.v, sim.lean, sim.pos, sim.under, sim.road, sim.limits, sim.spin, sim.front]);
const worst = {};
const put = (k, v, t) => { if (!(Math.abs(v) <= (worst[k]?.[0] ?? -1))) worst[k] = [Math.abs(v), t]; };
const knocks = notes.filter((m, i) => i && Math.max(Math.abs(wrap(m.yaw - notes[i - 1].yaw)), Math.abs(m.lean - notes[i - 1].lean)) * 57.3 > 3).map((m) => m.t);
for (const m of notes) {
  if (m.t > film.end) continue;
  act(who, film, m.t, 1 / 60);
  // next to a cut the film holds its last picture
  if (Math.hypot(who.x - m.x, who.z - m.z) < 3 || !notes.some((o) => o.down !== m.down && Math.abs(o.t - m.t) < 0.05)) {
    // at 200 km/h it is 1.9 m from one picture of the film to the next: the very moment of the crash falls in between
    put(Math.abs(m.t - crash) < 0.1 ? 'place at the crash, m' : 'place, m', Math.hypot(who.x - m.x, who.z - m.z), m.t);
    put('height, m', who.road.y - m.y, m.t);
  }
  // a knock against the barrier turns the bike between two pictures
  if (knocks.some((t) => Math.abs(t - m.t) < 0.07)) continue;
  if (Math.abs(m.t - crash) < 0.1 || notes.some((o) => o.down !== m.down && Math.abs(o.t - m.t) < 0.07)) continue;
  put('heading, deg', wrap(who.yaw - m.yaw) * 57.3, m.t);
  put('lean, deg', (who.lean - m.lean) * 57.3, m.t);
  put('speed, km/h', (who.v - m.v) * 3.6, m.t);
  put('fork, mm', (who.front.x - m.front) * 1000, m.t);
  put('bars, deg', (who.steerAngle - m.bars) * 57.3, m.t);
  put('road, deg', Math.max(Math.abs(who.road.bank - m.bank), Math.abs(who.road.slope - m.slope)) * 57.3, m.t);
  if (who.lap === m.lap && m.lapTime >= 0) put('lap time, s', who.lapTime - m.lapTime, m.t);
  if (!!who.fall !== m.down) put('fall missing', 1, m.t);
  if (m.fall && who.fall) {
    put('time in the fall, s', who.fall.t - m.fall.t, m.t);
    put('turn in the fall, deg', (who.fall.turn - m.fall.turn) * 57.3, m.t);
  }
}
const LIMIT = { 'place, m': 0.12, 'place at the crash, m': 0.4, 'height, m': 0.05, 'heading, deg': 0.6, 'lean, deg': 1.2, 'speed, km/h': 1.5, 'fork, mm': 6, 'bars, deg': 1.5, 'road, deg': 0.5, 'lap time, s': 0.02, 'fall missing': 0, 'time in the fall, s': 0.02, 'turn in the fall, deg': 1.5 };
for (const [k, [v, t]] of Object.entries(worst)) ok(v <= LIMIT[k], `${k}: at most ${v.toFixed(3)} off (at ${t.toFixed(2)} s)`);
ok(knocks.length < 12, `left out: ${knocks.length} knocks`);
ok(live === JSON.stringify([sim.x, sim.z, sim.v, sim.lean, sim.pos, sim.under, sim.road, sim.limits, sim.spin, sim.front]), 'the real bike stays as it was');

// played through evenly: no jumps, except over the cut after the fall and
// where the barrier takes the speed off between two pictures
let step = [0, 0];
let last = null;
const cut = notes.findIndex((m, i) => i && notes[i - 1].down && !m.down);
for (let t = film.start; t < film.end; t += 1 / 240) {
  act(who, film, t, 1 / 240);
  if (last && Math.abs(t - notes[cut].t) > 0.05 && !knocks.some((k) => Math.abs(t - k) < 0.05)) {
    const s = Math.abs(Math.hypot(who.x - last.x, who.z - last.z) - (who.v + last.v) / 480);
    if (s > step[0]) step = [s, t];
  }
  last = { x: who.x, z: who.z, v: who.v };
}
ok(step[0] < 0.03, `evenly in slow motion: ${(step[0] * 1000).toFixed(1)} mm out of step at most (at ${step[1].toFixed(2)} s)`);
// anywhere at once is the same as getting there
let apart = 0;
for (let k = 0; k < 400; k++) {
  q = (q * 16807) % 2147483647;
  const t = film.start + (q / 2147483647) * (film.end - film.start);
  const a = { ...film.at(t) };
  film.spot = 0;
  const b = film.at(t);
  for (const n of Object.keys(a)) apart = Math.max(apart, Math.abs(a[n] - b[n]));
}
ok(apart === 0, 'the same picture from wherever it is looked up');
const g = film.at(crash - 1);
ok(film.ghosts[g.ghost]?.lap === ghostLap && Math.abs(g.ghostT - g.lapTime - 0.1) < 1e-6, 'the ghost is on film too');

// ---- a film that is full makes room
const short = new Film(10);
const two = new RideSim(track, STOCK, true);
two.reset(track.n - 7);
two.auto = true;
for (let i = 0; i < 60 * 25; i++) {
  two.step(1 / 60);
  short.add(two, 1 / 60);
}
act(actor(two), short, short.start);
ok(short.end - short.start > 9.5 && short.end - short.start <= 10.1 && Math.abs(short.end - 25) < 0.05, `keeps the last ${(short.end - short.start).toFixed(1)} s of ${short.t.toFixed(1)}`);

// ---- cameras
const t0 = performance.now();
const crew = placeCameras(track);
const took = performance.now() - t0;
const pace = (i) => Math.max(9, track.lineV[track.at(i)]);
let blind = 0;
let all = 0;
let near = Infinity;
let far = 0;
const secs = [];
for (let i = 0; i < track.n; i++) {
  const c = onAir(crew, track, i);
  all++;
  if (!inSight(track, c, i, 0.2)) blind++;
  const d = Math.hypot(track.lineX[i] - c.x, track.lineZ[i] - c.z);
  near = Math.min(near, d);
  far = Math.max(far, d);
}
for (const c of crew) {
  let s = 0;
  for (let i = c.from; i < c.to; i++) s += track.step / pace(i);
  secs.push(s);
}
ok(crew.length > 12 && crew.length < 40, `${crew.length} cameras, placed in ${took.toFixed(0)} ms`);
ok(blind / all < 0.02, `the bike is in view for ${(100 - (blind / all) * 100).toFixed(1)}% of the lap`);
ok(near > 2.5 && far < 200, `from ${near.toFixed(1)} m to ${far.toFixed(0)} m away`);
ok(Math.min(...secs) > 2.4 && Math.max(...secs) < 9, `each for ${Math.min(...secs).toFixed(1)} to ${Math.max(...secs).toFixed(1)} s`);
ok(crew.every((c) => Math.abs(c.off) < track.wall(c.i, c.side) && c.off > 7.2), 'all between road and barrier');
ok(crew.every((c, k) => c.to === (crew[k + 1]?.from ?? crew[0].from + track.n)), 'one takes over where the other lets go');
// ---- a camera of its own for every fall: off the road at each place, either side
{
  let hidden = 0;
  let count = 0;
  let nearest = Infinity;
  for (const c of [...track.corners, { a: track.at(40), b: track.at(60) }, { a: track.at(500), b: track.at(530) }]) for (const side of [1, -1]) {
    const path = [];
    for (let k = 0; k <= 10; k++) {
      const i = track.at(c.a + k * 2);
      const off = side * Math.min(track.wall(i, side) - 0.8, 1 + k * 2.5);
      const [x, z] = track.point(i, off);
      path.push({ x, z, i });
    }
    const cam = fallCamera(track, path);
    count++;
    if (!cam || cam.lost) hidden++;
    if (cam) nearest = Math.min(nearest, ...path.map((p) => Math.hypot(p.x - cam.x, p.z - cam.z)));
  }
  ok(hidden <= count * 0.08, `${count - hidden} of ${count} falls in full view from their own camera, ${nearest.toFixed(1)} m away or more`);
}
console.log(bad ? `${bad} FAILED` : 'replay OK');
process.exit(bad ? 1 : 0);
