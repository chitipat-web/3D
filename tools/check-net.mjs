// How closely a friend's bike is drawn to where it really is, with the delays
// of a phone network in between (src/net-move.js).
//   node tools/check-net.mjs
import { Track, RideSim } from '../src/ride-physics.js';
import { COURSES } from '../src/ride-courses.js';
import { placeOn } from '../src/ghost-path.js';
import { EVERY, Follow, Mileage, ahead, falling, pack, smoothS, standing, stateOf, unpack } from '../src/net-move.js';

let bad = 0;
const ok = (c, text) => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAIL', text);
};
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const part = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))];

for (const course of Object.values(COURSES)) {
  const track = new Track(course);
  for (const [name, least, most] of [['good line', 0.03, 0.07], ['phone network', 0.06, 0.18], ['poor network', 0.12, 0.45]]) {
    const sim = new RideSim(track, undefined, true);
    sim.auto = true;
    sim.reset(track.n - 7);
    const miles = new Mileage(track.length);
    miles.start(smoothS(track, sim.pos));
    const follow = new Follow(track);
    const way = []; // words on the way
    const [along, aside, step, place] = [[], [], [], []];
    let next = 0;
    let due = 0;
    let bytes = 0;
    let words = 0;
    let was = null;
    const dt = 1 / 60;
    for (let t = 0; t < 130; t += dt) {
      if (sim.aside !== null) sim.aside = 1.6 * Math.sin(t * 0.8) * Math.min(1, t / 5); // from side to side, unlike the autopilot
      sim.step(dt);
      const s = miles.move(smoothS(track, sim.pos));
      if (t >= next) {
        const text = pack(stateOf(sim, t, s));
        bytes += text.length;
        words++;
        due = Math.max(due, t + least + rnd() ** 3 * (most - least)); // in order
        way.push([due, text]);
        next += EVERY;
      }
      while (way.length && way[0][0] <= t) follow.hear(unpack(way.shift()[1]), t);
      const q = follow.at(t);
      if (!q || t < 1) continue;
      along.push(Math.abs(q.s - s));
      aside.push(Math.abs(q.off - sim.pos.off));
      const p = placeOn(track, q.s, q.off);
      const [x, z] = [p.x + Math.sin(p.mid) * q.off, p.z + Math.cos(p.mid) * q.off];
      place.push(Math.hypot(x - sim.x, z - sim.z));
      // what is drawn moves on evenly from one picture to the next
      if (was) step.push(Math.abs(Math.hypot(x - was[0], z - was[1]) - sim.v * dt));
      was = [x, z];
    }
    for (const a of [along, aside, step, place]) a.sort((x, y) => x - y);
    const f = (a) => `${part(a, 0.5).toFixed(2)} / ${part(a, 0.95).toFixed(2)} / ${part(a, 1).toFixed(2)}`;
    const limit = { 'good line': [0.12, 0.4], 'phone network': [0.25, 0.9], 'poor network': [0.9, 3] }[name];
    ok(part(place, 0.5) < limit[0] && part(place, 0.95) < limit[1] && part(step, 0.95) < 0.12, `${course.id}, ${name}: off by m (half the time below / 95 % / at most) ${f(place)}; along ${f(along)}, aside ${f(aside)}; uneven from picture to picture ${f(step)}; ${(bytes / words).toFixed(0)} letters a word`);
    // the replay goes through where it really was
    if (name === 'phone network') {
      let worst = 0;
      const again = new RideSim(track, undefined, true);
      again.auto = true;
      again.reset(track.n - 7);
      const m = new Mileage(track.length);
      m.start(smoothS(track, again.pos));
      for (let t = 0; t < 125; t += dt) {
        if (again.aside !== null) again.aside = 1.6 * Math.sin(t * 0.8) * Math.min(1, t / 5);
        again.step(dt);
        const s = m.move(smoothS(track, again.pos));
        const q = follow.past(t);
        if (q && t > 0.5) worst = Math.max(worst, Math.hypot(q.s - s, q.off - again.pos.off));
      }
      ok(worst < 0.12, `${course.id}: in a replay it is at most ${worst.toFixed(3)} m off`);
    }
  }
}

const track = new Track(COURSES.hills);
{
  const sim = new RideSim(track, undefined, true);
  sim.reset(track.n - 7, 3.4);
  const q = stateOf(sim, 1.234, -12.7);
  const r = unpack(pack(q));
  ok(r && Math.abs(r.off - q.off) < 0.01 && Math.abs(r.t - 1.234) < 1e-9 && r.s === -12.7, `there and back: ${pack(q)}`);
  for (const [what, text] of [['nothing', '.'], ['too few', '.1,2,3'], ['not a number', pack(q).replace(/^[^,]*/, '.?')], ['far too large', pack(q).replace('.', '.zzzzzzzzzzzz')], ['other words', '{"t":1}']]) ok(unpack(text) === null, `turned away: ${what}`);
  const still = ahead(track, r, 1);
  ok(Math.abs(still.s - r.s) < 1e-9 && still.v === 0, 'a bike standing still stays where it is');
}
{
  // silence: along the road for a while, then gone
  const f = new Follow(track);
  const q = { t: 10, s: 100, off: 2, v: 60, a: 0, e: 0.02, k: 0, lean: 0, tip: 0, turn: 0, squat: 0, thr: 1, brk: 0, side: 0, flags: 4 };
  f.hear(q, 10.1);
  const p = f.at(11);
  ok(p.s > 150 && Math.abs(p.off) < 12, `after a second of silence it goes on along the road: ${(p.s - 100).toFixed(0)} m, ${p.off.toFixed(1)} m from the middle`);
  ok(f.at(13) === null, 'after three it is gone');
  f.hear({ ...q, t: 13, s: 280 }, 13.1);
  ok(Math.abs(f.at(13.1).s - 286) < 1, 'and there again with the next word');
  f.hear({ ...q, t: 12, s: 200 }, 13.2);
  ok(f.last.t === 13, 'an old word is left out');
  f.hear({ ...q, t: 13.2, s: 293, flags: 5, lean: 1.2, v: 40 }, 13.3);
  ok(falling(f.at(13.4)), 'a fall shows');
}
{
  const m = new Mileage(2900);
  m.start(2887);
  ok(Math.abs(m.move(2895) + 5) < 1e-9 && Math.abs(m.move(4) - 4) < 1e-9 && Math.abs(m.move(2899) + 1) < 1e-9 && Math.abs(m.move(1000) - 1000) < 1e-9 && Math.abs(m.move(2400) - 2400) < 1e-9 && Math.abs(m.move(10) - 2910) < 1e-9, 'metres go on over the line, and back over it');
}
ok(standing([{ id: 0, s: 5000 }, { id: 1, s: 9000, ms: 91000 }, { id: 2, s: 5100 }, { id: 3, s: 9000, ms: 90000 }, { id: 4, s: 8000, out: true }]).map((r) => r.id).join() === '3,1,2,0,4', 'first those who are through, then by distance, then who gave up');
console.log(bad ? `${bad} FAIL` : 'net OK');
process.exit(bad ? 1 : 0);
