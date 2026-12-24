// The line to the server for races with friends (server/): one for a room, and
// a few plain questions for the board of the fastest laps.
export const SERVER = 'https://zx6r-online.chitipat-kao.workers.dev'; // where server/ runs; empty: no online play

const KEY = 'zx6r-key'; // this rider's own secret, made up here the first time
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {}
  return null;
};

export const server = () => (store('zx6r-server') || SERVER).replace(/\/+$/, '');
let own = null;
export function key() {
  own ||= store(KEY);
  if (!own || own.length < 16) store(KEY, (own = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')));
  return own;
}
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => LETTERS[b % LETTERS.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').replace(/[IO]/g, '').slice(0, 4);

// ---------------------------------------------------------------- the board
async function ask(path, body) {
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch(server() + path, { signal: stop.signal, ...(body ? { method: 'POST', body: JSON.stringify({ key: key(), ...body }) } : {}) });
    const o = await r.json();
    if (!r.ok) throw Object.assign(new Error(`board: ${o.no || r.status}`), { no: o.no });
    return o;
  } finally {
    clearTimeout(late);
  }
}
const place = (course, real) => `course=${encodeURIComponent(course)}&real=${real ? 1 : 0}`;
export const board = {
  list: (course, real, who = '') => ask(`/laps?${place(course, real)}&who=${who}`),
  lap: (course, real, who) => ask(`/lap?${place(course, real)}&who=${who}`),
  send: (lap) => ask('/laps', lap),
  forget: () => ask('/forget', {}),
};

// ---------------------------------------------------------------- a room
const TRY = [400, 1000, 2000, 3000, 4000]; // ms before looking for the line again
const QUIET = 9000; // ms without an answer: the line is dead, whatever it says

export class Line {
  // hello(): { name, look, make, race }; on: { room(view), where(id, text), no(why), line(open) }
  constructor(code, hello, on) {
    Object.assign(this, { code, hello, on });
    this.pings = []; // [round trip, offset, when]
    this.offset = null;
    this.open = false;
    this.tries = 0;
    this.been = false; // in the room
    this.#connect();
  }

  // the clock of the room, in ms
  now() {
    return performance.now() + (this.offset ?? 0);
  }

  send(o) {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(typeof o === 'string' ? o : JSON.stringify(o));
    return true;
  }

  close() {
    this.over = true;
    this.send({ t: 'bye' });
    this.#drop();
  }

  #drop() {
    clearTimeout(this.again);
    clearInterval(this.beat);
    const { ws } = this;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws.close();
    } catch {}
  }

  #connect() {
    this.#drop();
    const hello = JSON.stringify({ key: key(), can: 1, ...this.hello() });
    let ws;
    try {
      ws = new WebSocket(`${server().replace(/^http/, 'ws')}/room/${this.code}?hello=${encodeURIComponent(hello)}`);
    } catch {
      this.#lost();
      return;
    }
    this.ws = ws;
    this.heard = performance.now();
    let pings = 0;
    const ping = () => this.send({ t: 'ping', c: performance.now() });
    ws.onopen = () => {
      ping();
      pings++;
    };
    // a few at once to set the clock, then now and then
    this.beat = setInterval(() => {
      if (performance.now() - this.heard > QUIET) this.#lost();
      else if (++pings < 7 || pings % 10 === 0) ping();
    }, 300);
    ws.onclose = () => this.#lost();
    ws.onmessage = ({ data }) => {
      this.heard = performance.now();
      if (typeof data !== 'string') return;
      if (data[1] === '.') {
        this.on.where(parseInt(data[0], 36), data.slice(1));
        return;
      }
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      if (m.t === 'pong') this.#clock(m);
      else if (m.t === 'no') {
        this.over = true;
        this.#drop();
        this.#say(false);
        this.on.no(m.why);
      } else if (m.t === 'room') {
        this.tries = 0;
        this.been = true;
        this.#say(true);
        this.on.room(m);
      }
    };
  }

  // The answer that was under way for the shortest time tells the time best.
  #clock({ c, s }) {
    const now = performance.now();
    this.pings.push([now - c, s - (now + c) / 2, now]);
    this.pings = this.pings.filter((p) => now - p[2] < 60e3).slice(-24);
    this.offset = this.pings.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
    this.delay = Math.min(...this.pings.map((p) => p[0]));
  }

  #say(open) {
    if (this.open === open) return;
    this.open = open;
    this.on.line(open);
  }

  #lost() {
    this.#drop();
    if (this.over) return;
    this.#say(false);
    if (this.tries >= (this.been ? 45 : 3)) {
      this.over = true;
      this.on.no('line');
      return;
    }
    this.again = setTimeout(() => this.#connect(), TRY[Math.min(this.tries++, TRY.length - 1)]);
  }

  // the phone is awake again, or back on a network: at once, not in a while
  wake() {
    if (this.over || this.open) return;
    this.tries = Math.min(this.tries, 1);
    this.#connect();
  }
}
