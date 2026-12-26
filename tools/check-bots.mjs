// The computer riders (src/bots.js): how fast they are, that they get round
// each other and home, and what they cost.
//   node tools/check-bots.mjs [course] [bike or car]
import { RideSim, Track, stockOf } from '../src/ride-physics.js';
import { COURSES } from '../src/ride-courses.js';
import { Bots, CAR_PACE, PACE, SHARES, lapAt, skillOf } from '../src/bots.js';
import { box as boxOf } from '../src/grid.js';

let bad = 0;
const ok = (c, text) => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAIL', text);
};
const args = process.argv.slice(2);
const only = args.find((q) => COURSES[q]);

for (const car of [false, true]) for (const [id, course] of Object.entries(COURSES)) {
  if ((only && only !== id) || (args.includes('bike') && car) || (args.includes('car') && !car)) continue;
  const track = new Track(course);
  const look = car ? { look: { bike: 'f1' } } : {};
  const box = (k) => boxOf(k, car);
  const [LONG, WIDE] = car ? [5.2, 1.88] : [1.7, 0.55]; // closer than that they are in one place
  for (const mode of ['real', 'easy']) {
    const real = mode === 'real';
    // the table of lap times
    const laps = SHARES.map((f) => {
      const sim = new RideSim(track, stockOf(car ? 'f1' : 'zx6r'), real);
      sim.auto = true;
      sim.haste = f;
      sim.reset(track.n - 4);
      while (sim.lap < 2 && sim.time < 400) sim.step(1 / 60);
      return +sim.last.toFixed(2);
    });
    ok(laps.every((t, i) => Math.abs(t - (car ? CAR_PACE : PACE)[id][mode][i]) < 0.6), `${id} ${mode}${car ? ' car' : ''}: laps at ${SHARES.join(', ')}: ${laps.join(', ')}`);
    const best = laps[2];
    ok(Math.abs(lapAt(id, real, skillOf('own', id, real, best, car), car) - best * 1.02) < 0.3, `${id} ${mode}: against somebody who laps in ${best}: ${skillOf('own', id, real, best, car).toFixed(3)}`);

    // races: five of them and somebody who rides steadily, not looking
    let ran = 0; // s in all that they rode into that one
    for (const [skill, run] of [[0.8, 1], [0.92, 2], [1.02, 3]]) {
      const race = { real, laps: 2, skill, run };
      const riders = [6, 7, 8, 9, 10].map((n, i) => ({ id: n, grid: i, lap: 0, ms: 0, best: 0, ...look }));
      const bots = new Bots(track, riders, race, box);
      const me = new RideSim(track, stockOf(car ? 'f1' : 'zx6r'), real);
      me.auto = true;
      me.haste = skill * 0.97;
      const { back, off } = box(5);
      const i = track.at(track.n - Math.round(back / track.step));
      me.reset(i, off, track.n * track.step - back - i * track.step);
      let s = -back;
      let was = me.pos.s;
      const you = { s, off, v: 0, car };
      let falls = 0;
      let touch = 0; // s two of them are in the same place
      let mine = 0; // the same with the steady one: it ran into them, or they into it
      let theirs = 0;
      let passes = 0;
      let order = '';
      let out = 0;
      const fell = new Map();
      const dt = 1 / 60;
      const from = performance.now();
      let t = -6;
      for (; t < 420 && !bots.list.every((b) => b.ms); t += dt) {
        me.held = t < 0.3;
        me.step(dt);
        let d = me.pos.s - was;
        d -= Math.round(d / track.length) * track.length;
        was = me.pos.s;
        s += d;
        Object.assign(you, { s, off: me.pos.off, v: me.v });
        bots.update(t, [{ ...you }]);
        for (const b of bots.list) {
          if (b.sim.fall && fell.get(b.id) !== b.sim.fall) falls++;
          fell.set(b.id, b.sim.fall);
          if (b.sim.off) out += dt;
          for (const o of [...bots.list, you]) {
            if (o === b || o.id > b.id) continue;
            if (Math.abs(o.s - b.s) > LONG || Math.abs(o.off - b.off) > WIDE || t < 0) {
              if (o === you) b.hit = null;
              continue;
            }
            if (o !== you) touch += dt;
            else if ((b.hit ??= b.s > s ? 'mine' : 'theirs') === 'mine') mine += dt;
            else theirs += dt;
          }
        }
        const now = [...bots.list].sort((a, b) => b.s - a.s).map((b) => b.id).join();
        if (order && now !== order && t > 6) passes++;
        order = now;
      }
      const cost = (performance.now() - from) / (t + 6);
      const ms = bots.list.map((b) => b.ms).sort((a, b) => a - b);
      const about = lapAt(id, real, skill, car) * race.laps * 1000;
      ok(ms[0] > 0 && ms[0] > about * 0.96 && ms[4] < about * 1.13 && falls < 3 && touch < 1.5 && theirs < 3 && out < (car ? 8 : 6), // a car that spun takes its time to come back
       
        `${id} ${mode}${car ? ' car' : ''} ${skill}: home after ${ms.map((q) => (q / 1000).toFixed(1)).join(', ')} s; ${passes} times past each other, ${falls} falls, ${out.toFixed(1)} s off the road, in one place ${touch.toFixed(1)} s, the steady one ran into them for ${mine.toFixed(1)} s, they into it for ${theirs.toFixed(1)} s; ${cost.toFixed(2)} ms of work a second`);
      ran += theirs;
    }
    // one such meeting can last long by chance; three races together tell more
    ok(ran < 4.5, `${id} ${mode}: they ran into the steady one for ${ran.toFixed(1)} s in three races`);
  }
}
if (!args.includes('car')) {
  // taken over by another phone in the middle of it
  const track = new Track(COURSES.hills);
  const race = { real: true, laps: 1, skill: 0.95, run: 4 };
  const riders = [6, 7].map((n, i) => ({ id: n, grid: i, lap: 0, ms: 0, best: 0 }));
  const a = new Bots(track, riders, race, boxOf);
  for (let t = -1; t < 40; t += 1 / 60) a.update(t, []);
  const b = new Bots(track, riders, race, boxOf, (r) => a.state(r.id, 40));
  const [p, q] = [a.get(6), b.get(6)];
  ok(Math.abs(p.s - q.s) < 0.1 && Math.abs(p.v - q.v) < 0.01, 'another phone goes on where the first one was');
  for (let t = 40; t < 150; t += 1 / 60) for (const o of [a, b]) o.update(t, []);
  ok(b.list.every((o) => o.ms && !o.sim.fall) && Math.abs(p.ms - q.ms) < 1500, `and comes home at much the same time: ${p.ms}, ${q.ms}`);
  ok(JSON.stringify(b.news(riders).map((o) => o.slice(0, 2))) === '[[6,1],[7,1]]', 'tells the room about the laps');
  const c = new Bots(track, riders, { ...race, laps: 3 }, boxOf);
  c.update(-1, []);
  c.update(60, []);
  ok(c.get(6).s > 1000, `a minute away from the phone: they are ${c.get(6).s.toFixed(0)} m on`);
  c.rest(60);
  ok(c.list.every((o) => o.ms > 200e3 && o.ms < 330e3 && o.lap === 3), `the rest of the race worked out: ${c.list.map((o) => o.ms)}`);
}
console.log(bad ? `${bad} FAIL` : 'bots OK');
process.exit(bad ? 1 : 0);
