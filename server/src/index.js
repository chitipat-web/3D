// The server for racing with friends.
//   GET  /                         a word that it is up
//   GET  /room/ABCD  (WebSocket)   a room; ?hello=<json: key, name, look, make, race>
//   GET  /laps?course=&real=1      the fastest laps; &who=<id> for your own place
//   GET  /lap?course=&real=1&who=  one of them, to ride against
//   POST /laps                     a lap of yours: { key, name, look, course, real, ms, len, s, o, lead }
//   POST /forget                   takes everything of yours off the board: { key }
import { DurableObject } from 'cloudflare:workers';
import { LETTERS, Room, SEATS } from './room.js';
import { PLACE, judge } from './board.js';

const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };
const json = (o, status = 200) => Response.json(o, { status, headers: { ...OPEN, 'cache-control': 'no-store' } });
const CODE = new RegExp(`^/room/([${LETTERS}]{4})$`);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN });
    const code = CODE.exec(url.pathname);
    if (code) {
      if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ no: 'websocket' }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(code[1])).fetch(request);
    }
    if (['/laps', '/lap', '/forget'].includes(url.pathname)) return env.BOARD.get(env.BOARD.idFromName('board')).fetch(request);
    if (url.pathname === '/') return json({ game: 'zx6r-online', v: 1 });
    return json({ no: 'page' }, 404);
  },
};

// ---------------------------------------------------------------- a room
const BIG = 4096; // bytes in a message, at most
const FAST = 40; // messages a second from one rider, at most

export class RoomServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.pace = new Map(); // seat -> [second, messages in it]
    ctx.blockConcurrencyWhile(async () => {
      this.room = new Room({
        send: (id, m) => this.#send(id, JSON.stringify(m)),
        drop: (id) => this.#sockets(id).forEach((ws) => ws.close(1000, 'bye')),
      }, await ctx.storage.get('room'));
    });
  }

  #sockets(id) {
    return this.ctx.getWebSockets(String(id));
  }
  #send(id, text) {
    for (const ws of this.#sockets(id)) try { ws.send(text); } catch {}
  }
  #pass(text, but) {
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== but) try { ws.send(text); } catch {}
  }

  async #save(now) {
    const { room, ctx } = this;
    if (room.empty) {
      await ctx.storage.deleteAll();
      await ctx.storage.deleteAlarm();
      room.state = new Room(null).state;
      return;
    }
    await ctx.storage.put('room', room.state);
    const next = room.next(now);
    if (next) await ctx.storage.setAlarm(next);
  }

  async fetch(request) {
    const [mine, theirs] = Object.values(new WebSocketPair());
    const answer = () => new Response(null, { status: 101, webSocket: mine });
    // refused, but in words that the page can read
    const refuse = (no) => {
      theirs.accept();
      theirs.send(JSON.stringify({ t: 'no', why: no }));
      theirs.close(4000, no);
      return answer();
    };
    let hello;
    try {
      hello = JSON.parse(new URL(request.url).searchParams.get('hello'));
    } catch {}
    if (!hello || typeof hello.key !== 'string' || hello.key.length < 16 || hello.key.length > 64) return refuse('hello');
    const now = Date.now();
    this.room.net.seat = (id) => {
      // the same rider on a new line: the old one is told so, and closed
      for (const ws of this.#sockets(id)) {
        try {
          ws.send(JSON.stringify({ t: 'no', why: 'again' }));
          ws.close(4001, 'again');
        } catch {}
      }
      this.ctx.acceptWebSocket(theirs, [String(id)]);
      theirs.serializeAttachment(id);
    };
    const { no } = this.room.join(hello, now);
    if (no) return refuse(no);
    await this.#save(now);
    return answer();
  }

  async webSocketMessage(ws, text) {
    const id = ws.deserializeAttachment();
    if (typeof text !== 'string' || text.length > BIG) return ws.close(1009, 'big');
    const now = Date.now();
    const second = Math.floor(now / 1000);
    const [s, n] = this.pace.get(id) || [];
    this.pace.set(id, [second, s === second ? n + 1 : 1]);
    if (s === second && n > FAST) return ws.close(1008, 'fast');
    // where a bike is: straight on to the others, with whose it is in front
    // behind it, from one of the phones, the computer riders: |6.…|7.…
    if (text[0] === '.') {
      const [own, ...crew] = text.split('|');
      this.room.alive(id, now);
      if (own.length < 200) this.#pass(id + own, id);
      if (!crew.length || id !== this.room.pilot) return;
      for (const w of crew.slice(0, SEATS)) if (w[1] === '.' && w.length < 200 && this.room.rider(parseInt(w[0], 36))?.bot) this.#pass(w, id);
      return;
    }
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    this.room.hear(id, m, now);
    if (m.t !== 'ping') await this.#save(now);
  }

  async webSocketClose(ws, code) {
    // the line of somebody who has come back on another one is of no interest
    const id = ws.deserializeAttachment();
    if (code === 4001 || this.#sockets(id).some((o) => o !== ws && o.readyState === 1)) return;
    const now = Date.now();
    this.room.away(id, now);
    await this.#save(now);
  }
  webSocketError(ws) {
    return this.webSocketClose(ws, 1006);
  }

  async alarm() {
    const now = Date.now();
    this.room.check(now);
    this.room.tell();
    await this.#save(now);
  }
}

// ---------------------------------------------------------------- the board
const SHOWN = 50; // laps in a list
const KEPT = 3000; // for each circuit and mode

const idOf = async (key) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`zx6r ${key}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');

export class BoardServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS laps (place TEXT, who TEXT, ms INTEGER, name TEXT, look TEXT, path TEXT, at INTEGER, PRIMARY KEY (place, who)) WITHOUT ROWID`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS fast ON laps (place, ms)');
    this.last = new Map(); // who -> when they last sent a lap
  }

  async fetch(request) {
    const url = new URL(request.url);
    const q = url.searchParams;
    const { sql } = this;
    if (request.method === 'POST') {
      let o;
      try {
        const text = await request.text();
        o = text.length < 16e3 ? JSON.parse(text) : null;
      } catch {}
      if (!o || typeof o.key !== 'string' || o.key.length < 16 || o.key.length > 64) return json({ no: 'hello' }, 400);
      const who = await idOf(o.key);
      if (url.pathname === '/forget') {
        sql.exec('DELETE FROM laps WHERE who = ?', who);
        return json({ ok: true });
      }
      const { lap, no } = judge(o);
      if (no) return json({ no }, 400);
      const now = Date.now();
      if (now - (this.last.get(who) || 0) < 3000) return json({ no: 'fast' }, 429);
      if (this.last.size > 5000) this.last.clear();
      this.last.set(who, now);
      const place = `${lap.course}/${lap.mode}`;
      const [was] = sql.exec('SELECT ms FROM laps WHERE place = ? AND who = ?', place, who).toArray();
      if (!was || lap.ms < was.ms) {
        sql.exec('INSERT OR REPLACE INTO laps VALUES (?, ?, ?, ?, ?, ?, ?)', place, who, lap.ms, lap.name, JSON.stringify(lap.look), JSON.stringify(lap.path), now);
        if (!was) {
          const [{ n }] = sql.exec('SELECT COUNT(*) AS n FROM laps WHERE place = ?', place).toArray();
          if (n > KEPT) sql.exec('DELETE FROM laps WHERE place = ? AND who = (SELECT who FROM laps WHERE place = ? ORDER BY ms DESC LIMIT 1)', place, place);
        }
      } else sql.exec('UPDATE laps SET name = ? WHERE place = ? AND who = ?', lap.name, place, who);
      return json(this.#list(place, who));
    }
    const course = q.get('course');
    if (!course || !PLACE.test(course)) return json({ no: 'place' }, 400);
    const place = `${course}/${q.get('real') === '1' ? 'real' : 'easy'}`;
    const who = q.get('who') || '';
    if (url.pathname === '/lap') {
      const [r] = sql.exec('SELECT name, ms, look, path FROM laps WHERE place = ? AND who = ?', place, who).toArray();
      return r ? json({ name: r.name, ms: r.ms, look: JSON.parse(r.look), lap: JSON.parse(r.path) }) : json({ no: 'none' }, 404);
    }
    return json(this.#list(place, who));
  }

  #list(place, who) {
    const { sql } = this;
    const top = sql.exec('SELECT who, name, ms, look, at FROM laps WHERE place = ? ORDER BY ms LIMIT ?', place, SHOWN).toArray().map((r) => ({ ...r, look: JSON.parse(r.look) }));
    const [me] = who ? sql.exec('SELECT ms, name FROM laps WHERE place = ? AND who = ?', place, who).toArray() : [];
    const [{ n }] = sql.exec('SELECT COUNT(*) AS n FROM laps WHERE place = ?', place).toArray();
    return { place, count: n, top, who, me: me ? { ...me, rank: 1 + sql.exec('SELECT COUNT(*) AS n FROM laps WHERE place = ? AND ms < ?', place, me.ms).toArray()[0].n } : null };
  }
}
