// The server for racing with friends, over the network: start it first with
//   npx wrangler dev --port 8799      (in server/)
//   node tools/check-server.mjs [http://127.0.0.1:8799]
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
let bad = 0;
const ok = (c, text) => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAIL', text);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const key = (i) => `${code}-${i}-${'0123456789abcdef'.repeat(2)}`;

class Phone {
  constructor(i, more = {}) {
    this.i = i;
    this.got = [];
    this.raw = [];
    const hello = { key: key(i), name: `คนที่ ${i}`, look: { paint: 'krt', kit: ['belly'] }, ...more };
    this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/room/${more.code || code}?hello=${encodeURIComponent(JSON.stringify(hello))}`);
    this.ws.onmessage = ({ data }) => (data[0] === '{' ? this.got.push(JSON.parse(data)) : this.raw.push([performance.now(), data]));
    this.ws.onclose = (e) => (this.closed = e.code);
    this.ws.onerror = () => {};
  }
  send(o) {
    this.ws.send(typeof o === 'string' ? o : JSON.stringify(o));
  }
  get room() {
    return this.got.filter((m) => m.t === 'room').at(-1);
  }
  async until(f, ms = 5000) {
    for (const t = performance.now(); performance.now() - t < ms; await wait(10)) if (f(this)) return true;
    return false;
  }
}

ok((await (await fetch(BASE)).json()).game === 'zx6r-online', 'the server is up');
ok((await fetch(`${BASE}/room/${code}`)).status === 426, 'a room is only for WebSockets');
ok((await fetch(`${BASE}/nothing`)).status === 404, 'nothing else there');

const lost = new Phone(1);
ok(await lost.until((p) => p.got.some((m) => m.t === 'no' && m.why === 'none')), 'a room that nobody made says so');
const a = new Phone(0, { make: true, can: 1, race: { course: 'straight', real: true, laps: 1, bots: 2 } });
ok(await a.until((p) => p.room), 'a room is made');
const b = new Phone(1, { look: { bike: 'r6', paint: 'r6blue', kit: ['belly'] } });
const inside = await b.until((p) => p.room); // over a real network two at once come in either order
const c = new Phone(2);
ok(inside && (await c.until((p) => p.room?.riders.length === 3)) && (await a.until((p) => p.room.riders.length === 3)), 'two more come in');
ok(b.room.you === 1 && b.room.race.course === 'straight' && b.room.riders[1].look.kit[0] === 'belly', 'and see what the race is and what the others ride');
ok(a.room.riders[1].look.bike === 'r6' && a.room.riders[0].look.bike === 'zx6r', 'which of the three bikes, and an app that does not say is on the first');
ok(!JSON.stringify([a.got, b.got, c.got]).includes('0123456789abcdef'), 'keys stay secret');
const twice = new Phone(7, { make: true });
ok(await twice.until((p) => p.got.some((m) => m.why === 'taken')), 'the code is taken');

// the shared clock
b.send({ t: 'ping', c: 42 });
ok((await b.until((p) => p.got.some((m) => m.t === 'pong' && m.c === 42 && Math.abs(m.s - Date.now()) < 2000))), 'the clock can be asked for');

// a race of one lap
a.send({ t: 'go' });
ok((await Promise.all([a, b, c].map((q) => q.until((p) => p.room.phase === 'load')))).every(Boolean), 'everybody loads');
ok(c.room.riders.filter((r) => r.bot).map((r) => r.id).join() === '6,7' && c.room.pilot === 0, 'two computer riders come too, ridden by the first phone');
const { run } = a.room;
for (const p of [a, b, c]) p.send({ t: 'here', run });
ok(await c.until((p) => p.room.phase === 'race' && p.room.at > Date.now() + 4000), 'the lights are on');
// everybody tells where they are twenty times a second
const from = performance.now();
const sent = [0, 0, 0];
while (performance.now() - from < 3000) {
  [a, b, c].forEach((p, i) => {
    p.send(`.${Math.round(performance.now())},${i}${['|6.p|7.q|0.no', '|6.no', ''][i]}`);
    sent[i]++;
  });
  await wait(50);
}
await wait(200);
const count = (p, i) => p.raw.filter(([, d]) => d.startsWith(`${i}.`)).length;
ok(count(a, 1) === sent[1] && count(a, 2) === sent[2] && count(a, 0) === 0, `positions go round, but not back: ${count(a, 1)} of ${sent[1]}, ${count(a, 2)} of ${sent[2]}`);
ok(count(b, 6) === sent[0] && count(c, 7) === sent[0] && ![...a.raw, ...b.raw, ...c.raw].some(([, d]) => d.includes('no')), 'the computer riders’ too, from that phone only');
const late = a.raw.map(([t, d]) => t - +d.split(/[.,]/)[1]).sort((x, y) => x - y);
console.log(`     through the server in ${late[late.length >> 1].toFixed(1)} ms, at most ${late.at(-1).toFixed(1)}`);

// one loses the line and comes back
b.ws.close();
ok(await a.until((p) => p.room.riders.find((r) => r.id === 1)?.away), 'a lost line shows');
const b2 = new Phone(1);
ok((await b2.until((p) => p.room)) && b2.room.you === 1 && b2.room.phase === 'race' && b2.room.riders[1].in, 'and the same seat in the same race is there again');
// a second line for the same rider closes the first
const b3 = new Phone(1);
ok((await b3.until((p) => p.room)) && (await b2.until((p) => p.got.at(-1).why === 'again' && p.ws.readyState > 1)), 'one line for each rider');
await wait(200);
ok(!a.room.riders[1].away, 'and the rider is still there');
await wait(Math.max(0, a.room.at - Date.now()) + 300);
a.send({ t: 'lap', run, n: 1, ms: 200, best: 200 });
a.send({ t: 'crew', run, laps: [[6, 1, 250, 250], [7, 1, 9000, 9000]] });
b3.send({ t: 'out', run: run - 1 }); // of a race before: does not count
await wait(100);
ok(!a.room.riders[1].out, 'leaving an earlier race says nothing about this one');
b3.send({ t: 'out', run });
c.send({ t: 'out', run });
ok(await a.until((p) => p.room.phase === 'end' && p.room.riders[0].ms > 0 && p.room.riders[1].out && p.room.riders.find((r) => r.id === 7).ms === 9000), 'the result');
c.send({ t: 'bye' });
ok((await c.until((p) => p.closed)) && (await a.until((p) => p.room.riders.filter((r) => !r.bot).length === 2)), 'one leaves');
// too much
for (let i = 0; i < 120; i++) b3.send('.x');
ok(await b3.until((p) => p.closed === 1008), 'a phone that sends far too much is cut off');
a.send('x'.repeat(5000));
ok(await a.until((p) => p.closed === 1009), 'and one that sends far too much at once');

// ---------------------------------------------------------------- the board
const course = `test-${code.toLowerCase()}`;
const lap = (i, t) => {
  const n = 123;
  return { key: key(i), name: `คนที่ ${i}`, look: { paint: 'gray' }, course, real: true, ms: Math.round(t * 1000), len: 2900, s: Array.from({ length: n }, (_, k) => +((t * k) / (n - 1)).toFixed(3)), o: Array(n).fill(0.25), lead: 0 };
};
const post = async (o, to = '/laps') => {
  const r = await fetch(BASE + to, { method: 'POST', body: JSON.stringify(o) });
  return { status: r.status, ...(await r.json()) };
};
const first = await post(lap(0, 88));
ok(first.status === 200 && first.me?.rank === 1 && first.count === 1, 'a lap goes on the board');
const second = await post(lap(1, 86.5));
ok(second.me.rank === 1 && second.top[1].who === first.who && second.top[0].ms === 86500, 'a faster one goes above it');
ok((await post(lap(1, 80))).status === 429, 'not two at once');
ok((await post(lap(3, 30))).status === 400, 'a lap that cannot be is turned away');
const list = await (await fetch(`${BASE}/laps?course=${course}&real=1&who=${first.who}`)).json();
ok(list.top.length === 2 && list.me.rank === 2 && !JSON.stringify(list).includes('0123456789abcdef'), 'the list, and your place in it');
const one = await (await fetch(`${BASE}/lap?course=${course}&real=1&who=${second.who}`)).json();
ok(one.lap.s.length === 123 && one.lap.t === 86.5 && one.look.paint === 'gray', 'a lap to ride against');
ok((await (await fetch(`${BASE}/laps?course=${course}&real=0`)).json()).count === 0, 'the easy mode has its own');
for (const i of [0, 1]) await post({ key: key(i) }, '/forget');
ok((await (await fetch(`${BASE}/laps?course=${course}&real=1`)).json()).count === 0, 'taken off again when asked');
console.log(bad ? `${bad} FAIL` : 'server OK');
process.exit(bad ? 1 : 0);
