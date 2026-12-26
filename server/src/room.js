// What happens in a room, apart from the network: who is in it, what the race
// will be, when it starts and who wins. The game itself runs on each phone;
// the room passes on where everybody is and keeps the time they share.
export const SEATS = 6;
export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I and O: they look like digits
const LAPS = [1, 2, 3, 5, 8];
const LOAD = 45e3; // ms to wait for the slowest phone to get ready
const LIGHTS = 6e3; // from everybody being ready to the lights going out
const LATE = 60e3; // after the winner, at least, for the others to come in
const AWAY = 6 * 60e3; // a seat is kept while its rider sends the code to a friend
const SILENT = 2500; // ms
const REST = 5e3; // for the times of the computer riders, after the last phone
const HOLD = 20e3; // and during a race, while the phone finds its network again

export const LEVELS = ['own', 'easy', 'mid', 'hard'];
// Computer riders: who they are and what they ride. One of the phones rides them
// (pilot; src/bots.js); in here they are riders like the others, without a line of
// their own. Seats 6 and up, so that a friend can always come in.
const FIRST = SEATS;
const CREW = [
  ['ต้น', 'zx6r', 'gray', 'gold', ['exhaust', 'tail', 'numbers'], '24'],
  ['ฟ้า', 'r6', 'r6blue', 'gold', ['exhaust', 'tail', 'numbers'], '9'],
  ['บอย', 'cbr600rr', 'cbrblack', 'red', ['tail', 'slicks', 'numbers'], '71'],
  ['มิว', 'r6', 'r6white', 'gold', ['blockoffs', 'sliders', 'numbers'], '15'],
  ['แบงค์', 'zx6r', 'green27', 'black', ['wings', 'exhaust', 'slicks', 'numbers'], '88'],
  ['ไอซ์', 'cbr600rr', 'cbrred', 'gold', ['tail', 'discs', 'numbers'], '33'],
  ['ปอนด์', 'zx6r', 'krt', 'black', ['shorty', 'seat', 'numbers'], '5'],
  ['เมย์', 'zx6r', 'blue27', 'red', ['tail', 'screen', 'numbers'], '62'],
];
// and those who drive the racing car, when most people in the room do
const CAR = 'f1';
const DRIVERS = [
  ['ต้น', CAR, 'agni', 'gold', [], '64'],
  ['ฟ้า', CAR, 'chang', 'gold', ['f1soft'], '52'],
  ['บอย', CAR, 'naga', 'gold', ['f1soft'], '71'],
  ['มิว', CAR, 'chang', 'gold', [], '15'],
  ['แบงค์', CAR, 'agni', 'gold', ['f1hard'], '88'],
  ['ไอซ์', CAR, 'naga', 'gold', [], '73'],
  ['ปอนด์', CAR, 'agni', 'gold', ['f1soft'], '58'],
  ['เมย์', CAR, 'chang', 'gold', ['f1hard'], '62'],
];
export const cleanName = (s) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('') || 'นักบิด';
const word = (s, d) => (typeof s === 'string' && /^[a-z0-9-]{1,24}$/i.test(s) ? s : d);
// which bike it is, its livery, accessories and colours, to draw it with; an app
// from before there were three says nothing of the first
export function cleanLook(o) {
  const kit = Array.isArray(o?.kit) ? o.kit.filter((k) => typeof k === 'string' && word(k)).slice(0, 60) : [];
  return { bike: word(o?.bike, 'zx6r'), paint: word(o?.paint, 'krt'), kit, color: word(o?.color, 'gold'), wheel: word(o?.wheel, 'stock'), number: String(o?.number ?? '').replace(/[^0-9]/g, '').slice(0, 3) };
}
// bots: how many computer riders, where there is room on the grid; level: what
// was asked for; skill: how fast that is, as a share of what the bike can do
export const cleanRace = (o, was = { course: 'hills', real: true, laps: 2, bots: 0, level: 'own', skill: 0.9 }) => ({
  course: word(o?.course, was.course),
  real: typeof o?.real === 'boolean' ? o.real : was.real,
  laps: LAPS.includes(o?.laps) ? o.laps : was.laps,
  bots: Number.isInteger(o?.bots) && o.bots >= 0 && o.bots < SEATS ? o.bots : was.bots || 0,
  level: LEVELS.includes(o?.level) ? o.level : was.level || 'own',
  skill: o?.skill >= 0.6 && o.skill <= 1.15 ? +o.skill.toFixed(3) : was.skill || 0.9,
});

export class Room {
  // net: { send(id, message), drop(id), seat(id) }
  constructor(net, saved = null) {
    this.net = net;
    this.last = {}; // when each phone was heard, during a race
    this.state = saved || { made: false, race: cleanRace(), phase: 'lobby', run: 0, at: 0, end: 0, first: 0, riders: [] };
  }

  get riders() {
    return this.state.riders;
  }
  rider(id) {
    return this.riders.find((r) => r.id === id);
  }
  // those with a phone
  get people() {
    return this.riders.filter((r) => !r.bot);
  }
  get host() {
    const { people } = this;
    return (people.find((r) => !r.away) || people[0])?.id ?? -1;
  }
  // Whose phone rides the computer riders: the first who is out there and knows
  // how (can: 1 in its hello; the apps before them do not).
  get pilot() {
    const { phase } = this.state;
    if (phase !== 'load' && phase !== 'race' && phase !== 'end') return -1;
    return this.people.find((r) => r.can && r.in && !r.away && !r.out && !r.back && !r.mute)?.id ?? -1;
  }
  // A word from a phone, as it comes many times a second. When the one that rides
  // the computer riders says nothing any more, somebody else takes them over.
  alive(id, now) {
    const r = this.rider(id);
    if (!r || this.state.phase !== 'race') return;
    this.last[id] = now;
    const { pilot } = this;
    const quiet = pilot >= 0 && pilot !== id && now - (this.last[pilot] ??= now) > SILENT;
    if (quiet) this.rider(pilot).mute = true;
    if (r.mute) r.mute = false;
    else if (!quiet) return;
    this.tell();
  }
  get racing() {
    return this.riders.filter((r) => r.in);
  }

  // Everything there is to know, for one rider's screen. Keys stay secret.
  view(id) {
    const { made, first, rest, ...s } = this.state;
    return { t: 'room', ...s, you: id, host: this.host, pilot: this.pilot, riders: this.riders.map(({ key, ...r }) => ({ ...r, away: !!r.away })) };
  }
  tell() {
    for (const r of this.people) if (!r.away) this.net.send(r.id, this.view(r.id));
  }

  // -> the seat, or why there is none. key: the rider's own secret, to come
  // back to the same seat with.
  join({ key, name, look, make, race, can }, now) {
    const s = this.state;
    if (!s.made) {
      if (!make) return { no: 'none' };
      Object.assign(s, { made: true, race: cleanRace(race) });
    } else if (make && !this.riders.some((r) => r.key === key)) return { no: 'taken' };
    let r = this.riders.find((q) => q.key === key);
    if (r) Object.assign(r, { away: 0, name: cleanName(name), look: cleanLook(look) });
    else {
      // somebody who has gone gives up the seat when it is needed
      if (this.people.length >= SEATS) {
        const gone = this.people.find((q) => q.away && !q.in);
        if (!gone) return { no: 'full' };
        this.leave(gone.id);
      }
      const id = [...Array(SEATS).keys()].find((i) => !this.rider(i));
      r = { id, key, name: cleanName(name), look: cleanLook(look), away: 0, in: false, here: false, lap: 0, ms: 0, best: 0, out: false };
      this.riders.push(r);
    }
    r.can = can === 1;
    this.net.seat?.(r.id); // from here on it can be sent to
    this.tell();
    return { id: r.id };
  }

  away(id, now) {
    const r = this.rider(id);
    if (!r) return;
    r.away = now;
    this.check(now);
    this.tell();
  }

  leave(id) {
    this.state.riders = this.riders.filter((r) => r.id !== id);
  }

  // as many computer riders as that; those of the last race stay
  #crew(n) {
    const here = this.people.filter((r) => !r.away);
    const car = here.filter((r) => r.look.bike === CAR).length * 2 > here.length;
    const old = this.riders.filter((r) => r.bot && (r.look.bike === CAR) === car).slice(0, n);
    this.state.riders = [...this.people, ...old];
    const free = (car ? DRIVERS : CREW).filter(([name]) => !old.some((r) => r.name === name));
    for (let i = old.length; i < n; i++) {
      const [name, bike, paint, color, kit, number] = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      const id = [...Array(SEATS).keys()].map((k) => k + FIRST).find((k) => !this.rider(k));
      this.riders.push({ id, bot: true, name, look: { bike, paint, kit, color, wheel: 'stock', number }, away: 0, in: false, here: true, lap: 0, ms: 0, best: 0, out: false });
    }
  }

  hear(id, m, now) {
    const s = this.state;
    const r = this.rider(id);
    if (!r || r.bot) return;
    const host = id === this.host;
    switch (m.t) {
      case 'ping':
        this.net.send(id, { t: 'pong', c: m.c, s: now });
        return;
      case 'look':
        Object.assign(r, { name: cleanName(m.name), look: cleanLook(m.look) });
        break;
      case 'set':
        if (!host || s.phase === 'load' || s.phase === 'race') return;
        s.race = cleanRace(m, s.race);
        break;
      case 'go': {
        if (!host || s.phase === 'load' || s.phase === 'race') return;
        this.#crew(Math.min(s.race.bots || 0, SEATS - this.people.filter((q) => !q.away).length));
        const on = this.riders.filter((q) => !q.away);
        Object.assign(s, { phase: 'load', run: s.run + 1, at: 0, end: now + LOAD, first: 0, rest: false });
        // the one who won last starts at the back; computer riders who are new, in front
        const order = [...on].sort((a, b) => (a.ms && b.ms ? b.ms - a.ms : (a.ms ? 1 : 0) - (b.ms ? 1 : 0)) || (a.bot ? 0 : 1) - (b.bot ? 0 : 1) || a.id - b.id);
        for (const q of this.riders) Object.assign(q, { in: on.includes(q), grid: order.indexOf(q), here: !!q.bot, lap: 0, ms: 0, best: 0, out: false, back: false, mute: false });
        this.last = {};
        break;
      }
      case 'here':
        if (s.phase !== 'load' || !r.in || m.run !== s.run) return;
        r.here = true;
        this.check(now);
        break;
      case 'lap':
        if (s.phase !== 'race' || !r.in || r.ms || m.run !== s.run || !(m.n === r.lap + 1) || !(m.best > 0)) return;
        r.lap = m.n;
        r.best = Math.round(m.best);
        // the race time runs from the lights, on the clock of this room
        if (r.lap >= s.race.laps) {
          const real = now - s.at;
          r.ms = m.ms > real - HOLD - 5000 && m.ms <= real + 500 ? Math.round(m.ms) : real;
          s.first ||= now;
          if (s.first === now) s.end = now + Math.max(LATE, (now - s.at) * 0.6);
        }
        this.check(now);
        break;
      case 'crew': // laps of the computer riders: [id, lap, ms since the lights, fastest]
        if (id !== this.pilot || s.phase !== 'race' || m.run !== s.run || !Array.isArray(m.laps)) return;
        for (const [who, n, ms, best] of m.laps.slice(0, SEATS)) {
          const b = this.rider(who);
          if (!b?.bot || !b.in || b.ms || !Number.isInteger(n) || n <= b.lap || n > s.race.laps || !(ms > 0 && ms < 1e8) || !(best > 0 && best < 1e8)) continue;
          b.lap = n;
          b.best = Math.round(best);
          if (n === s.race.laps) b.ms = Math.round(ms);
        }
        this.check(now);
        break;
      case 'out': // gives up the race, stays in the room
        if (!r.in || r.ms || m.run !== s.run) return;
        r.out = true;
        this.check(now);
        break;
      case 'back': // from the circuit, after the finish
        if (!r.in || m.run !== s.run || r.back) return;
        r.back = true;
        break;
      case 'bye':
        this.leave(id);
        this.check(now);
        this.net.drop(id);
        break;
      default:
        return;
    }
    this.tell();
  }

  // Moves on when everybody has done what was waited for, or time is up.
  // -> when to look again, or 0
  check(now) {
    const s = this.state;
    s.riders = this.riders.filter((r) => !r.away || now - r.away < AWAY);
    const lost = (r) => r.away && now - r.away >= HOLD;
    if (s.phase === 'load') {
      const on = this.racing.filter((r) => !r.away && !r.out);
      if (!on.some((r) => !r.bot)) s.phase = 'lobby';
      // the slow ones are left behind only when somebody is out there waiting
      else if (on.every((r) => r.here) || (now >= s.end && this.racing.some((r) => r.here && !r.bot))) {
        if (now >= s.end) for (const r of this.racing) if (!r.here) r.in = false;
        Object.assign(s, { phase: 'race', at: now + LIGHTS, end: now + LIGHTS + s.race.laps * 6 * 60e3 });
      }
    }
    if (s.phase === 'race') {
      // The computer riders wait for nobody and nobody waits for them: once the
      // last phone is in, the phone that rides them says when they would be, at once.
      const all = this.racing.filter((r) => !r.bot);
      const done = all.every((r) => r.ms || r.out || lost(r));
      if (now >= s.end || (done && (!all.some((r) => r.ms) || this.racing.every((r) => !r.bot || r.ms)))) Object.assign(s, { phase: 'end', end: 0 });
      else if (done && !s.rest) Object.assign(s, { rest: true, end: Math.min(s.end, now + REST) });
    }
    return this.next(now);
  }

  next(now) {
    const s = this.state;
    const times = this.riders.filter((r) => r.away).flatMap((r) => [r.away + HOLD, r.away + AWAY]).filter((t) => t > now);
    if ((s.phase === 'load' || s.phase === 'race') && s.end > now) times.push(s.end);
    return times.length ? Math.min(...times) + 20 : 0;
  }

  get empty() {
    return !this.people.length;
  }
}
