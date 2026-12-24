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
const HOLD = 20e3; // and during a race, while the phone finds its network again

export const cleanName = (s) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('') || 'นักบิด';
const word = (s, d) => (typeof s === 'string' && /^[a-z0-9-]{1,24}$/i.test(s) ? s : d);
// the livery, accessories and colours, to draw the bike with
export function cleanLook(o) {
  const kit = Array.isArray(o?.kit) ? o.kit.filter((k) => typeof k === 'string' && word(k)).slice(0, 60) : [];
  return { paint: word(o?.paint, 'krt'), kit, color: word(o?.color, 'gold'), wheel: word(o?.wheel, 'stock'), number: String(o?.number ?? '').replace(/[^0-9]/g, '').slice(0, 3) };
}
export const cleanRace = (o, was = { course: 'hills', real: true, laps: 2 }) => ({
  course: word(o?.course, was.course),
  real: typeof o?.real === 'boolean' ? o.real : was.real,
  laps: LAPS.includes(o?.laps) ? o.laps : was.laps,
});

export class Room {
  // net: { send(id, message), all(message, but), drop(id) }
  constructor(net, saved = null) {
    this.net = net;
    this.state = saved || { made: false, race: cleanRace(), phase: 'lobby', run: 0, at: 0, end: 0, first: 0, riders: [] };
  }

  get riders() {
    return this.state.riders;
  }
  rider(id) {
    return this.riders.find((r) => r.id === id);
  }
  get host() {
    return (this.riders.find((r) => !r.away) || this.riders[0])?.id ?? -1;
  }
  get racing() {
    return this.riders.filter((r) => r.in);
  }

  // Everything there is to know, for one rider's screen. Keys stay secret.
  view(id) {
    const { made, first, ...s } = this.state;
    return { t: 'room', ...s, you: id, host: this.host, riders: this.riders.map(({ key, ...r }) => ({ ...r, away: !!r.away })) };
  }
  tell() {
    for (const r of this.riders) if (!r.away) this.net.send(r.id, this.view(r.id));
  }

  // -> the seat, or why there is none. key: the rider's own secret, to come
  // back to the same seat with.
  join({ key, name, look, make, race }, now) {
    const s = this.state;
    if (!s.made) {
      if (!make) return { no: 'none' };
      Object.assign(s, { made: true, race: cleanRace(race) });
    } else if (make && !this.riders.some((r) => r.key === key)) return { no: 'taken' };
    let r = this.riders.find((q) => q.key === key);
    if (r) Object.assign(r, { away: 0, name: cleanName(name), look: cleanLook(look) });
    else {
      // somebody who has gone gives up the seat when it is needed
      if (this.riders.length >= SEATS) {
        const gone = this.riders.find((q) => q.away && !q.in);
        if (!gone) return { no: 'full' };
        this.leave(gone.id);
      }
      const id = [...Array(SEATS).keys()].find((i) => !this.rider(i));
      r = { id, key, name: cleanName(name), look: cleanLook(look), away: 0, in: false, here: false, lap: 0, ms: 0, best: 0, out: false };
      this.riders.push(r);
    }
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

  hear(id, m, now) {
    const s = this.state;
    const r = this.rider(id);
    if (!r) return;
    const host = id === this.host;
    switch (m.t) {
      case 'ping':
        this.net.send(id, { t: 'pong', c: m.c, s: now });
        return;
      case 'look':
        Object.assign(r, { name: cleanName(m.name), look: cleanLook(m.look) });
        break;
      case 'set':
        if (!host || s.phase !== 'lobby') return;
        s.race = cleanRace(m, s.race);
        break;
      case 'say': // one of a few things to say, by number
        if (Number.isInteger(m.n) && m.n >= 0 && m.n < 12) this.net.all({ t: 'say', id, n: m.n });
        return;
      case 'go': {
        if (!host || s.phase === 'load' || s.phase === 'race') return;
        const on = this.riders.filter((q) => !q.away);
        Object.assign(s, { phase: 'load', run: s.run + 1, at: 0, end: now + LOAD, first: 0 });
        // the one who won last starts at the back
        const order = [...on].sort((a, b) => (a.ms && b.ms ? b.ms - a.ms : (a.ms ? 1 : 0) - (b.ms ? 1 : 0)) || a.id - b.id);
        for (const q of this.riders) Object.assign(q, { in: on.includes(q), grid: order.indexOf(q), here: false, lap: 0, ms: 0, best: 0, out: false });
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
          r.ms = m.ms > real - 4000 && m.ms <= real + 500 ? Math.round(m.ms) : real;
          s.first ||= now;
          if (s.first === now) s.end = now + Math.max(LATE, (now - s.at) * 0.6);
        }
        this.check(now);
        break;
      case 'out': // gives up the race, stays in the room
        if (!r.in || r.ms) return;
        r.out = true;
        this.check(now);
        break;
      case 'again':
        if (s.phase !== 'end' || !host) return;
        s.phase = 'lobby';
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
      if (!on.length) s.phase = 'lobby';
      else if (on.every((r) => r.here) || now >= s.end) {
        if (now >= s.end) for (const r of this.racing) if (!r.here) r.in = false;
        if (!this.racing.some((r) => r.here)) s.phase = 'lobby';
        else Object.assign(s, { phase: 'race', at: now + LIGHTS, end: now + LIGHTS + s.race.laps * 6 * 60e3 });
      }
    }
    if (s.phase === 'race' && (now >= s.end || this.racing.every((r) => r.ms || r.out || lost(r)))) Object.assign(s, { phase: 'end', end: 0 });
    return this.next(now);
  }

  next(now) {
    const s = this.state;
    const times = this.riders.filter((r) => r.away).flatMap((r) => [r.away + HOLD, r.away + AWAY]).filter((t) => t > now);
    if ((s.phase === 'load' || s.phase === 'race') && s.end > now) times.push(s.end);
    return times.length ? Math.min(...times) + 20 : 0;
  }

  get empty() {
    return !this.riders.length;
  }
}
