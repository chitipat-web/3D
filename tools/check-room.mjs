// The rules of a room and of the board (server/src), without a network.
//   node tools/check-room.mjs
import { Room, SEATS, cleanLook, cleanName, cleanRace } from '../server/src/room.js';
import { judge } from '../server/src/board.js';
import { COURSES } from '../src/ride-courses.js';
import { STOCK, Track, stockOf } from '../src/ride-physics.js';
import { pilotLap } from '../src/tuning.js';

let bad = 0;
const ok = (c, text) => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAIL', text);
};
const key = (i) => `rider-${i}-0123456789abcdef`;
function make() {
  const seen = {};
  const dropped = [];
  const room = new Room({ send: (id, m) => ((seen[id] ||= []).push(m)), drop: (id) => dropped.push(id) });
  return { room, seen, dropped, last: (id) => seen[id].filter((m) => m.t === 'room').at(-1) };
}
const hello = (i, more = {}) => ({ key: key(i), name: `คนที่ ${i}`, look: { paint: 'krt' }, ...more });

// getting in
{
  const { room, last, seen } = make();
  ok(room.join(hello(0), 0).no === 'none', 'no such room');
  ok(room.join(hello(0, { make: true, race: { course: 'straight', real: false, laps: 3 } }), 0).id === 0, 'makes a room');
  ok(room.join(hello(1, { make: true }), 0).no === 'taken', 'the same code cannot be made twice');
  for (let i = 1; i < SEATS; i++) room.join(hello(i), 0);
  ok(room.riders.length === SEATS && room.join(hello(9), 0).no === 'full', 'six riders and no more');
  const v = last(3);
  ok(v.you === 3 && v.host === 0 && v.race.course === 'straight' && v.race.laps === 3 && !v.race.real, 'everybody sees the race chosen');
  ok(!JSON.stringify(seen).includes('0123456789abcdef'), 'nobody is told another rider’s key');
  room.away(2, 1000);
  ok(room.join(hello(9), 2000).id === 2, 'who has gone gives up the seat when it is needed');
  room.away(4, 3000);
  ok(room.join(hello(4), 4000).id === 4 && !room.rider(4).away, 'who comes back gets the same seat');
}
// slow phones: whoever is alone is waited for, however long the circuit takes
{
  const { room, last } = make();
  room.join(hello(0, { make: true, can: 1 }), 0);
  room.hear(0, { t: 'set', bots: 2 }, 10);
  room.hear(0, { t: 'go' }, 100);
  const run = last(0).run;
  room.check(46e3);
  room.check(120e3);
  ok(last(0).phase === 'load' && room.rider(0).in, 'a slow phone alone with computer riders is waited for');
  room.hear(0, { t: 'here', run }, 170e3);
  ok(last(0).phase === 'race' && room.rider(0).in && last(0).at === 176e3, 'and gets its lights');
}
{
  const { room, last } = make();
  for (const i of [0, 1, 2]) room.join(hello(i, { make: !i }), 0);
  room.hear(0, { t: 'go' }, 100);
  const run = last(0).run;
  room.check(50e3);
  ok(last(0).phase === 'load', 'three slow phones: all are waited for');
  room.hear(1, { t: 'here', run }, 60e3);
  ok(last(1).phase === 'race' && room.rider(1).in && !room.rider(0).in, 'late, the first one there does not wait for the others');
}
// a race
{
  const { room, last } = make();
  room.join(hello(0, { make: true }), 0);
  room.join(hello(1), 0);
  room.join(hello(2), 0);
  room.hear(1, { t: 'set', laps: 5 }, 10);
  ok(last(0).race.laps === 2, 'only the host sets the race');
  room.hear(0, { t: 'set', laps: 3, course: 'straight' }, 10);
  ok(last(2).race.laps === 3 && last(2).race.course === 'straight', 'the host does');
  room.hear(1, { t: 'go' }, 20);
  ok(last(0).phase === 'lobby', 'only the host starts it');
  room.hear(0, { t: 'go' }, 100);
  ok(last(1).phase === 'load' && new Set(room.riders.map((r) => r.grid)).size === 3, 'everybody loads, each with a place on the grid');
  const run = last(0).run;
  room.hear(0, { t: 'here', run }, 3000);
  room.hear(1, { t: 'here', run: run - 1 }, 3000);
  ok(last(0).phase === 'load' && !room.rider(1).here, 'waits for the others; an answer to an earlier race does not count');
  room.hear(1, { t: 'here', run }, 5000);
  room.hear(2, { t: 'here', run }, 6000);
  const { at } = last(2);
  ok(last(2).phase === 'race' && at === 12000, 'the lights go out six seconds after the last one is ready');
  const laps = (id, times, late = 80) => times.forEach((ms, i) => room.hear(id, { t: 'lap', run, n: i + 1, ms, best: 80e3 }, at + ms + late));
  room.hear(1, { t: 'lap', run, n: 2, ms: 1, best: 1 }, at + 100);
  ok(room.rider(1).lap === 0, 'a lap cannot be left out');
  laps(1, [82e3, 163e3, 244e3]);
  ok(room.rider(1).ms === 244e3 && last(0).phase === 'race', 'the winner is in, the race goes on');
  laps(0, [83e3, 165e3, 247e3]);
  room.hear(0, { t: 'go' }, at + 250e3);
  ok(last(0).phase === 'race', 'no new race while somebody is riding');
  room.check(at + 244e3 + 80 + 59e3);
  ok(room.state.phase === 'race', 'the last one still has time');
  room.check(at + 244e3 + 80 + 160e3);
  ok(room.state.phase === 'end' && !room.rider(2).ms, 'and then it is over');
  room.hear(0, { t: 'go' }, at + 500e3);
  ok(room.rider(1).grid === 2, 'the winner starts the next one from the back');
}
// a phone that cheats with the clock; one that gets lost
{
  const { room } = make();
  room.join(hello(0, { make: true, race: { laps: 1 } }), 0);
  room.join(hello(1), 0);
  room.hear(0, { t: 'go' }, 0);
  for (const i of [0, 1]) room.hear(i, { t: 'here', run: 1 }, 1000);
  const { at } = room.state;
  room.hear(0, { t: 'lap', run: 1, n: 1, ms: 30e3, best: 30e3 }, at + 90e3);
  ok(room.rider(0).ms === 90e3, 'a time that cannot be is set by the room’s own clock');
  room.away(1, at + 91e3);
  ok(room.state.phase === 'race', 'a lost line does not end the race at once');
  const next = room.next(at + 91e3);
  ok(next > at + 91e3 && next < at + 112e3, 'the room looks again when the seat has been empty for a while');
  room.check(next);
  ok(room.state.phase === 'end', 'and ends it');
  room.away(0, next);
  room.check(next + 7 * 60e3);
  ok(room.empty, 'an empty room goes away');
}
{
  const { room } = make();
  room.join(hello(0, { make: true }), 0);
  room.join(hello(1), 0);
  room.hear(0, { t: 'go' }, 0);
  room.hear(0, { t: 'here', run: 1 }, 500);
  room.check(46e3);
  ok(room.state.phase === 'race' && !room.rider(1).in, 'whoever does not get ready is left behind');
  room.hear(0, { t: 'out', run: 1 }, 60e3);
  ok(room.state.phase === 'end', 'giving up ends a race alone');
  room.hear(0, { t: 'set', laps: 5 }, 61e3);
  ok(room.state.race.laps === 5, 'the next race can be chosen while the results are up');
  room.away(0, 62e3);
  ok(room.host === 1, 'the next one is host when the host has gone');
}
// computer riders
{
  const { room, last } = make();
  room.join(hello(0, { make: true, can: 1, race: { laps: 2, bots: 5, level: 'mid', skill: 0.9 } }), 0);
  room.join(hello(1), 0); // an app that does not know them yet
  room.join(hello(2, { can: 1 }), 0);
  room.hear(0, { t: 'go' }, 100);
  const bots = () => room.riders.filter((r) => r.bot);
  ok(bots().length === 3 && new Set(bots().map((r) => r.name)).size === 3 && bots().every((r) => r.id > 5 && r.in && r.look.paint), 'computer riders fill the grid up to six');
  ok([...room.riders].sort((a, b) => a.grid - b.grid).slice(0, 3).every((r) => r.bot), 'the first time they stand in front');
  ok(last(1).pilot === 0 && last(1).host === 0 && last(1).race.skill === 0.9 && last(1).race.level === 'mid', 'one phone rides them, and says how fast');
  for (const i of [0, 1, 2]) room.hear(i, { t: 'here', run: 1 }, 2000);
  ok(room.state.phase === 'race', 'nobody waits for them to load');
  const { at } = room.state;
  const [p, q, r] = bots().map((b) => b.id);
  room.hear(2, { t: 'crew', run: 1, laps: [[p, 1, 90e3, 90e3]] }, at + 90e3);
  ok(room.rider(p).lap === 0, 'only the phone that rides them can tell of their laps');
  room.hear(0, { t: 'crew', run: 1, laps: [[p, 1, 1, 90e3], [q, 1, 1, 92e3], [0, 1, 1, 1], [r, 7, 5, 5], [r, 1, -1, 5], 'x'] }, at + 92e3);
  ok(room.rider(p).lap === 1 && room.rider(q).lap === 1 && !room.rider(r).lap && !room.rider(0).lap, 'laps that cannot be are left out');
  room.hear(0, { t: 'crew', run: 1, laps: [[p, 2, 180e3, 89e3]] }, at + 180e3);
  ok(room.rider(p).ms === 180e3 && room.state.phase === 'race' && !room.state.first, 'one of them wins; the time for the others does not start with that');
  for (let t = 0; t < 4000; t += 100) for (const i of [0, 1, 2]) if (i || t < 1000) room.alive(i, at + 181e3 + t);
  ok(room.pilot === 2, 'when that phone says nothing for a while, the next one that can takes over');
  room.alive(0, at + 186e3);
  ok(room.pilot === 0 && last(2).pilot === 0, 'and gives them back when it is there again');
  const lap = (id, n, ms) => room.hear(id, { t: 'lap', run: 1, n, ms, best: 90e3 }, at + ms + 50);
  for (const n of [1, 2]) lap(0, n, 95e3 * n);
  room.hear(0, { t: 'back', run: 1 }, at + 195e3);
  ok(room.pilot === 2 && last(2).pilot === 2, 'the next phone that can takes over when the first one is back in the room');
  for (const n of [1, 2]) lap(1, n, 96e3 * n);
  room.away(2, at + 193e3);
  ok(room.pilot === -1, 'and nobody, when there is none');
  room.join(hello(2, { can: 1 }), at + 194e3);
  ok(room.pilot === 2, 'until it is there again');
  for (const n of [1, 2]) lap(2, n, 98e3 * n);
  ok(room.state.phase === 'race' && room.next(at + 197e3) < at + 203e3, 'once the last phone is in, there is a moment for the rest');
  room.hear(2, { t: 'crew', run: 1, laps: [[q, 2, 205e3, 91e3], [r, 2, 240e3, 99e3]] }, at + 197e3);
  ok(room.state.phase === 'end' && room.rider(r).ms === 240e3, 'their times are worked out, and it is over');
  const names = bots().map((b) => b.name).join();
  room.join(hello(3), at + 198e3);
  room.join(hello(4), at + 198e3);
  room.join(hello(5), at + 198e3);
  ok(room.people.length === 6 && room.host === 0, 'six friends can always come in');
  room.away(5, at + 199e3);
  room.away(4, at + 199e3);
  room.hear(0, { t: 'go' }, at + 200e3);
  ok(bots().length === 2 && names.startsWith(bots().map((b) => b.name).join()), 'the same ones ride again, as many as there is room for');
  ok(room.rider(p).grid > room.rider(q).grid, 'the faster one further back');
  for (const i of [0, 1, 2, 3]) room.hear(i, { t: 'out', run: 2 }, at + 201e3);
  ok(room.state.phase === 'lobby', 'and do not ride alone');
  room.hear(0, { t: 'set', bots: 9, level: 'x', skill: 5 }, at + 202e3);
  ok(room.state.race.bots === 5 && room.state.race.level === 'mid' && room.state.race.skill === 0.9, 'their number and pace are cleaned');
  for (let i = 0; i < 6; i++) room.hear(i, { t: 'bye' }, at + 203e3);
  ok(room.empty, 'a room with nobody but them goes away');
}
{
  const { room } = make();
  room.join(hello(0, { make: true, can: 1, race: { laps: 1, bots: 2 } }), 0);
  room.hear(0, { t: 'go' }, 0);
  room.hear(0, { t: 'here', run: 1 }, 500);
  const { at } = room.state;
  room.hear(0, { t: 'lap', run: 1, n: 1, ms: 90e3, best: 88e3 }, at + 90e3);
  ok(room.state.phase === 'race', 'alone against them: home');
  room.check(at + 96e3);
  ok(room.state.phase === 'end' && !room.rider(6).ms, 'without word of them it ends after a moment');
}
// what comes from outside
ok(cleanName('  <script>\u0000\u202e a  b ').length <= 16 && !/[<>\u0000\u202e]/.test(cleanName('<\u202e>\u0000a')) && cleanName('   ') === 'นักบิด' && cleanName(null) === 'นักบิด', 'names are cleaned');
ok(cleanName('ก้องกู้ภัยสายซิ่งที่หนึ่ง').length === 16, 'and cut');
{
  const l = cleanLook({ paint: '"><img>', kit: ['belly', 7, '../x', 'wings'], number: '46a99', color: {} });
  ok(l.paint === 'krt' && l.kit.join() === 'belly,wings' && l.number === '469' && l.color === 'gold', `looks are cleaned: ${JSON.stringify(l)}`);
  ok(cleanRace({ laps: 1000, course: '/', real: 'x' }).laps === 2 && cleanRace(null).course === 'hills', 'and races');
}
// laps for the board
{
  const len = 2900;
  const n = 123;
  const t = 85.123;
  const s = Array.from({ length: n }, (_, i) => +((t * i) / (n - 1)).toFixed(3));
  const lap = { course: 'hills', real: true, ms: 85123, len, s, o: s.map(() => 0.5), lead: 0, name: 'ก', look: { paint: 'krt' } };
  ok(judge(lap).lap?.mode === 'real', 'a lap is taken');
  for (const [id, c] of Object.entries(COURSES)) for (const real of [true, false]) {
    const track = new Track(c);
    for (const l of [true, false].map((standing) => pilotLap(STOCK, track, standing, real))) ok(judge({ ...lap, course: id, real, ms: Math.round(l.t * 1000), len: track.length, s: [...l.s], o: [...l.o] }).lap, `so is a real one, ${id}, ${real ? 'real' : 'easy'}: ${l.t.toFixed(2)} s`);
  }
  const car = { ...lap, look: { bike: 'f1', paint: 'agni' } };
  for (const [id, c] of Object.entries(COURSES)) for (const real of [true, false]) {
    const track = new Track(c);
    const l = pilotLap(stockOf('f1'), track, false, real);
    const o = { ...car, course: `${id}-f1`, real, ms: Math.round(l.t * 1000), len: track.length, s: [...l.s], o: [...l.o] };
    ok(judge(o).lap?.look.bike === 'f1' && judge({ ...o, course: id }).no === 'place' && judge({ ...o, look: lap.look }).no === 'place', `the racing car has a board of its own, ${id}, ${real ? 'real' : 'easy'}: ${l.t.toFixed(2)} s`);
  }
  for (const [what, more] of [['no circuit', { course: '../x' }], ['too fast', { ms: 40e3 }], ['times that run back', { s: s.map((v, i) => (i === 50 ? 0 : v)) }], ['times that do not add up', { ms: 86e3 }], ['a line that is not one', { o: [1, 2] }], ['words for figures', { s: s.map(String) }], ['nothing', null]]) ok(judge(more && { ...lap, ...more }).no, `turned away: ${what}`);
}
console.log(bad ? `${bad} FAIL` : 'room OK');
process.exit(bad ? 1 : 0);
