var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
import { DurableObject } from "cloudflare:workers";

// src/room.js
var SEATS = 6;
var LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
var LAPS = [1, 2, 3, 5, 8];
var LOAD = 45e3;
var LIGHTS = 6e3;
var LATE = 6e4;
var AWAY = 6 * 6e4;
var HOLD = 2e4;
var cleanName = /* @__PURE__ */ __name((s) => [...String(s ?? "").normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, "").replace(/\s+/g, " ").trim()].slice(0, 16).join("") || "\u0E19\u0E31\u0E01\u0E1A\u0E34\u0E14", "cleanName");
var word = /* @__PURE__ */ __name((s, d) => typeof s === "string" && /^[a-z0-9-]{1,24}$/i.test(s) ? s : d, "word");
function cleanLook(o) {
  const kit = Array.isArray(o?.kit) ? o.kit.filter((k) => typeof k === "string" && word(k)).slice(0, 60) : [];
  return { paint: word(o?.paint, "krt"), kit, color: word(o?.color, "gold"), wheel: word(o?.wheel, "stock"), number: String(o?.number ?? "").replace(/[^0-9]/g, "").slice(0, 3) };
}
__name(cleanLook, "cleanLook");
var cleanRace = /* @__PURE__ */ __name((o, was = { course: "hills", real: true, laps: 2 }) => ({
  course: word(o?.course, was.course),
  real: typeof o?.real === "boolean" ? o.real : was.real,
  laps: LAPS.includes(o?.laps) ? o.laps : was.laps
}), "cleanRace");
var Room = class {
  static {
    __name(this, "Room");
  }
  // net: { send(id, message), all(message, but), drop(id) }
  constructor(net, saved = null) {
    this.net = net;
    this.state = saved || { made: false, race: cleanRace(), phase: "lobby", run: 0, at: 0, end: 0, first: 0, riders: [] };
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
    return { t: "room", ...s, you: id, host: this.host, riders: this.riders.map(({ key, ...r }) => ({ ...r, away: !!r.away })) };
  }
  tell() {
    for (const r of this.riders) if (!r.away) this.net.send(r.id, this.view(r.id));
  }
  // -> the seat, or why there is none. key: the rider's own secret, to come
  // back to the same seat with.
  join({ key, name, look, make, race }, now) {
    const s = this.state;
    if (!s.made) {
      if (!make) return { no: "none" };
      Object.assign(s, { made: true, race: cleanRace(race) });
    } else if (make && !this.riders.some((r2) => r2.key === key)) return { no: "taken" };
    let r = this.riders.find((q) => q.key === key);
    if (r) Object.assign(r, { away: 0, name: cleanName(name), look: cleanLook(look) });
    else {
      if (this.riders.length >= SEATS) {
        const gone = this.riders.find((q) => q.away && !q.in);
        if (!gone) return { no: "full" };
        this.leave(gone.id);
      }
      const id = [...Array(SEATS).keys()].find((i) => !this.rider(i));
      r = { id, key, name: cleanName(name), look: cleanLook(look), away: 0, in: false, here: false, lap: 0, ms: 0, best: 0, out: false };
      this.riders.push(r);
    }
    this.net.seat?.(r.id);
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
      case "ping":
        this.net.send(id, { t: "pong", c: m.c, s: now });
        return;
      case "look":
        Object.assign(r, { name: cleanName(m.name), look: cleanLook(m.look) });
        break;
      case "set":
        if (!host || s.phase !== "lobby") return;
        s.race = cleanRace(m, s.race);
        break;
      case "say":
        if (Number.isInteger(m.n) && m.n >= 0 && m.n < 12) this.net.all({ t: "say", id, n: m.n });
        return;
      case "go": {
        if (!host || s.phase === "load" || s.phase === "race") return;
        const on = this.riders.filter((q) => !q.away);
        Object.assign(s, { phase: "load", run: s.run + 1, at: 0, end: now + LOAD, first: 0 });
        const order = [...on].sort((a, b) => (a.ms && b.ms ? b.ms - a.ms : (a.ms ? 1 : 0) - (b.ms ? 1 : 0)) || a.id - b.id);
        for (const q of this.riders) Object.assign(q, { in: on.includes(q), grid: order.indexOf(q), here: false, lap: 0, ms: 0, best: 0, out: false });
        break;
      }
      case "here":
        if (s.phase !== "load" || !r.in || m.run !== s.run) return;
        r.here = true;
        this.check(now);
        break;
      case "lap":
        if (s.phase !== "race" || !r.in || r.ms || m.run !== s.run || !(m.n === r.lap + 1) || !(m.best > 0)) return;
        r.lap = m.n;
        r.best = Math.round(m.best);
        if (r.lap >= s.race.laps) {
          const real = now - s.at;
          r.ms = m.ms > real - 4e3 && m.ms <= real + 500 ? Math.round(m.ms) : real;
          s.first ||= now;
          if (s.first === now) s.end = now + Math.max(LATE, (now - s.at) * 0.6);
        }
        this.check(now);
        break;
      case "out":
        if (!r.in || r.ms) return;
        r.out = true;
        this.check(now);
        break;
      case "again":
        if (s.phase !== "end" || !host) return;
        s.phase = "lobby";
        break;
      case "bye":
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
    const lost = /* @__PURE__ */ __name((r) => r.away && now - r.away >= HOLD, "lost");
    if (s.phase === "load") {
      const on = this.racing.filter((r) => !r.away && !r.out);
      if (!on.length) s.phase = "lobby";
      else if (on.every((r) => r.here) || now >= s.end) {
        if (now >= s.end) {
          for (const r of this.racing) if (!r.here) r.in = false;
        }
        if (!this.racing.some((r) => r.here)) s.phase = "lobby";
        else Object.assign(s, { phase: "race", at: now + LIGHTS, end: now + LIGHTS + s.race.laps * 6 * 6e4 });
      }
    }
    if (s.phase === "race" && (now >= s.end || this.racing.every((r) => r.ms || r.out || lost(r)))) Object.assign(s, { phase: "end", end: 0 });
    return this.next(now);
  }
  next(now) {
    const s = this.state;
    const times = this.riders.filter((r) => r.away).flatMap((r) => [r.away + HOLD, r.away + AWAY]).filter((t) => t > now);
    if ((s.phase === "load" || s.phase === "race") && s.end > now) times.push(s.end);
    return times.length ? Math.min(...times) + 20 : 0;
  }
  get empty() {
    return !this.riders.length;
  }
};

// src/board.js
var MOST = 360;
var PLACE = /^[a-z0-9-]{1,24}$/;
var numbers = /* @__PURE__ */ __name((a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v)), "numbers");
function judge(o) {
  const { course, real, ms, len, s, o: line, lead } = o || {};
  if (typeof course !== "string" || !PLACE.test(course) || typeof real !== "boolean") return { no: "place" };
  if (!Number.isInteger(ms) || ms < 2e4 || ms > 15 * 6e4) return { no: "time" };
  if (!(len > 500 && len < 3e4) || len / (ms / 1e3) > 62) return { no: "speed" };
  if (!Array.isArray(s) || s.length < 20 || s.length > MOST || !numbers(s, s.length) || !numbers(line, s.length)) return { no: "lap" };
  const step = len / (s.length - 1);
  for (let i = 1; i < s.length; i++) if (!(s[i] > s[i - 1]) || step / (s[i] - s[i - 1]) > 95) return { no: "lap" };
  if (Math.abs(s[s.length - 1] - ms / 1e3) > 0.25 || line.some((v) => Math.abs(v) > 40)) return { no: "lap" };
  return { lap: { course, mode: real ? "real" : "easy", ms, name: cleanName(o.name), look: cleanLook(o.look), path: { t: ms / 1e3, s: s.map((v) => +v.toFixed(3)), o: line.map((v) => +v.toFixed(2)), lead: Math.min(20, Math.max(0, +lead || 0)) } } };
}
__name(judge, "judge");

// src/index.js
var OPEN = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-max-age": "86400" };
var json = /* @__PURE__ */ __name((o, status = 200) => Response.json(o, { status, headers: { ...OPEN, "cache-control": "no-store" } }), "json");
var CODE = new RegExp(`^/room/([${LETTERS}]{4})$`);
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: OPEN });
    const code = CODE.exec(url.pathname);
    if (code) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return json({ no: "websocket" }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(code[1])).fetch(request);
    }
    if (["/laps", "/lap", "/forget"].includes(url.pathname)) return env.BOARD.get(env.BOARD.idFromName("board")).fetch(request);
    if (url.pathname === "/") return json({ game: "zx6r-online", v: 1 });
    return json({ no: "page" }, 404);
  }
};
var BIG = 4096;
var FAST = 40;
var RoomServer = class extends DurableObject {
  static {
    __name(this, "RoomServer");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.pace = /* @__PURE__ */ new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.room = new Room({
        send: /* @__PURE__ */ __name((id, m) => this.#send(id, JSON.stringify(m)), "send"),
        all: /* @__PURE__ */ __name((m, but) => this.#pass(JSON.stringify(m), but), "all"),
        drop: /* @__PURE__ */ __name((id) => this.#sockets(id).forEach((ws) => ws.close(1e3, "bye")), "drop")
      }, await ctx.storage.get("room"));
    });
  }
  #sockets(id) {
    return this.ctx.getWebSockets(String(id));
  }
  #send(id, text) {
    for (const ws of this.#sockets(id)) try {
      ws.send(text);
    } catch {
    }
  }
  #pass(text, but) {
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== but) try {
      ws.send(text);
    } catch {
    }
  }
  async #save(now) {
    const { room, ctx } = this;
    if (room.empty) {
      await ctx.storage.deleteAll();
      await ctx.storage.deleteAlarm();
      room.state = new Room(null).state;
      return;
    }
    await ctx.storage.put("room", room.state);
    const next = room.next(now);
    if (next) await ctx.storage.setAlarm(next);
  }
  async fetch(request) {
    const [mine, theirs] = Object.values(new WebSocketPair());
    const answer = /* @__PURE__ */ __name(() => new Response(null, { status: 101, webSocket: mine }), "answer");
    const refuse = /* @__PURE__ */ __name((no2) => {
      theirs.accept();
      theirs.send(JSON.stringify({ t: "no", why: no2 }));
      theirs.close(4e3, no2);
      return answer();
    }, "refuse");
    let hello;
    try {
      hello = JSON.parse(new URL(request.url).searchParams.get("hello"));
    } catch {
    }
    if (!hello || typeof hello.key !== "string" || hello.key.length < 16 || hello.key.length > 64) return refuse("hello");
    const now = Date.now();
    this.room.net.seat = (id) => {
      for (const ws of this.#sockets(id)) {
        try {
          ws.send(JSON.stringify({ t: "no", why: "again" }));
          ws.close(4001, "again");
        } catch {
        }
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
    if (typeof text !== "string" || text.length > BIG) return ws.close(1009, "big");
    const now = Date.now();
    const second = Math.floor(now / 1e3);
    const [s, n] = this.pace.get(id) || [];
    this.pace.set(id, [second, s === second ? n + 1 : 1]);
    if (s === second && n > FAST) return ws.close(1008, "fast");
    if (text[0] === ".") {
      if (text.length < 200) this.#pass(id + text, id);
      return;
    }
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    this.room.hear(id, m, now);
    if (m.t !== "ping" && m.t !== "say") await this.#save(now);
  }
  async webSocketClose(ws, code) {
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
};
var SHOWN = 50;
var KEPT = 3e3;
var idOf = /* @__PURE__ */ __name(async (key) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`zx6r ${key}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""), "idOf");
var BoardServer = class extends DurableObject {
  static {
    __name(this, "BoardServer");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS laps (place TEXT, who TEXT, ms INTEGER, name TEXT, look TEXT, path TEXT, at INTEGER, PRIMARY KEY (place, who)) WITHOUT ROWID`);
    this.sql.exec("CREATE INDEX IF NOT EXISTS fast ON laps (place, ms)");
    this.last = /* @__PURE__ */ new Map();
  }
  async fetch(request) {
    const url = new URL(request.url);
    const q = url.searchParams;
    const { sql } = this;
    if (request.method === "POST") {
      let o;
      try {
        const text = await request.text();
        o = text.length < 16e3 ? JSON.parse(text) : null;
      } catch {
      }
      if (!o || typeof o.key !== "string" || o.key.length < 16 || o.key.length > 64) return json({ no: "hello" }, 400);
      const who2 = await idOf(o.key);
      if (url.pathname === "/forget") {
        sql.exec("DELETE FROM laps WHERE who = ?", who2);
        return json({ ok: true });
      }
      const { lap, no } = judge(o);
      if (no) return json({ no }, 400);
      const now = Date.now();
      if (now - (this.last.get(who2) || 0) < 3e3) return json({ no: "fast" }, 429);
      if (this.last.size > 5e3) this.last.clear();
      this.last.set(who2, now);
      const place2 = `${lap.course}/${lap.mode}`;
      const [was] = sql.exec("SELECT ms FROM laps WHERE place = ? AND who = ?", place2, who2).toArray();
      if (!was || lap.ms < was.ms) {
        sql.exec("INSERT OR REPLACE INTO laps VALUES (?, ?, ?, ?, ?, ?, ?)", place2, who2, lap.ms, lap.name, JSON.stringify(lap.look), JSON.stringify(lap.path), now);
        if (!was) {
          const [{ n }] = sql.exec("SELECT COUNT(*) AS n FROM laps WHERE place = ?", place2).toArray();
          if (n > KEPT) sql.exec("DELETE FROM laps WHERE place = ? AND who = (SELECT who FROM laps WHERE place = ? ORDER BY ms DESC LIMIT 1)", place2, place2);
        }
      } else sql.exec("UPDATE laps SET name = ? WHERE place = ? AND who = ?", lap.name, place2, who2);
      return json(this.#list(place2, who2));
    }
    const course = q.get("course");
    if (!course || !PLACE.test(course)) return json({ no: "place" }, 400);
    const place = `${course}/${q.get("real") === "1" ? "real" : "easy"}`;
    const who = q.get("who") || "";
    if (url.pathname === "/lap") {
      const [r] = sql.exec("SELECT name, ms, look, path FROM laps WHERE place = ? AND who = ?", place, who).toArray();
      return r ? json({ name: r.name, ms: r.ms, look: JSON.parse(r.look), lap: JSON.parse(r.path) }) : json({ no: "none" }, 404);
    }
    return json(this.#list(place, who));
  }
  #list(place, who) {
    const { sql } = this;
    const top = sql.exec("SELECT who, name, ms, look, at FROM laps WHERE place = ? ORDER BY ms LIMIT ?", place, SHOWN).toArray().map((r) => ({ ...r, look: JSON.parse(r.look) }));
    const [me] = who ? sql.exec("SELECT ms, name FROM laps WHERE place = ? AND who = ?", place, who).toArray() : [];
    const [{ n }] = sql.exec("SELECT COUNT(*) AS n FROM laps WHERE place = ?", place).toArray();
    return { place, count: n, top, who, me: me ? { ...me, rank: 1 + sql.exec("SELECT COUNT(*) AS n FROM laps WHERE place = ? AND ms < ?", place, me.ms).toArray()[0].n } : null };
  }
};

// ../../wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-JSKfue/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-JSKfue/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  BoardServer,
  RoomServer,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
