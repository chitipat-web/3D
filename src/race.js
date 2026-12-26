// A race against friends or computer riders: their bikes on the circuit, the
// lights, who is where, and the times. The ride itself (src/ride.js) stays as it is; the room
// on the server (server/) keeps the clock that everybody shares.
import * as THREE from 'three';
import { GONE, EVERY, Follow, Mileage, draft, falling, pack, smoothS, standing, stateOf, unpack } from './net-move.js';
import { Rival, Shadows, apart, drop, modelOf } from './rival.js';
import { BIKE_IDS, bikeOfLook } from './bikes.js';
import { Loan } from './loan.js';
import { Bots } from './bots.js';
import { box } from './grid.js';
import { CAR_WHEELS } from './car-rig.js';
import { Revs, heardFrom } from './crowd.js';

const $ = (sel) => document.querySelector(sel);
const { clamp } = THREE.MathUtils;
const wheel = new THREE.Vector3();
const way = new THREE.Vector3();
export const COLORS = ['#ffd12e', '#4cc3ff', '#ff6b5e', '#c58bff', '#ff9f3a', '#5fe8c0', '#e8edf2', '#8fb4ff', '#ffb3c7', '#c9e265', '#d9b48a']; // by seat, then the computer riders
export const time = (ms) => (ms > 0 ? `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}` : '–:––.––');

const text = (el, v) => {
  if (el.textContent !== v) el.textContent = v;
};
// when somebody was s metres into the race; log: words in the order of time
function whenAt(log, s) {
  let [lo, hi] = [0, log.length - 1];
  if (hi < 1 || s <= log[0].s || s > log[hi].s) return null;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (log[m].s < s) lo = m;
    else hi = m;
  }
  const [a, b] = [log[lo], log[hi]];
  return a.t + ((b.t - a.t) * (s - a.s)) / Math.max(0.01, b.s - a.s);
}

export class Race {
  // line: { now(), send(o), open }, see net.js and solo.js; room: how things
  // are, see Room.view in server/src/room.js
  // alone: nobody but computer riders
  constructor({ line, room, alone = false }) {
    Object.assign(this, { line, room, alone });
    this.run = room.run;
    this.laps = room.race.laps;
    this.you = room.you;
    this.rivals = [];
    this.done = 0; // laps
    this.times = []; // ms since the lights, at the end of each of them
    this.best = 0;
    this.trail = []; // where this phone's own bike was: { t, s }
    this.shifts = []; // the race's time against the film's: [film's, difference]
    this.sent = 0;
  }

  get me() {
    return this.room.riders.find((r) => r.id === this.you);
  }
  // seconds since the lights went out; null as long as nobody knows when they will
  get t() {
    return this.room.at ? (this.line.now() - this.room.at) / 1000 : null;
  }
  get held() {
    const { t } = this;
    return t === null || t < 0;
  }
  // is anybody else to be told where the bikes are?
  get friends() {
    return this.room.riders.some((r) => !r.bot && !r.away && r.id !== this.you);
  }
  // through the last lap; over: that, or the room has stopped waiting
  get home() {
    return this.done >= this.laps;
  }
  get over() {
    return this.home || !!this.cut;
  }

  // ---------------------------------------------------------------- set-up
  // The friends' bikes. Those of the same kind are made from this one: it puts
  // on each one's paint and accessories for a moment. For another kind such a
  // bike is built, and thrown away again. On the way into the ride, at rest in
  // its rig.
  async build(ride, wait) {
    this.ride = ride;
    const { track, hooks, parts, rider, light, bike, kind, scene, renderer } = ride;
    const others = this.room.riders.filter((r) => r.in && r.id !== this.you);
    // racing cars stand further apart, on every phone alike
    const cars = this.room.riders.some((r) => r.in && bikeOfLook(r.look).car);
    this.boxOf = (k) => box(k, cars);
    const models = (ride.models ??= new Map()); // kept from one race to the next
    const own = hooks.look();
    const wheels = kind.car ? CAR_WHEELS.map((n) => bike.getObjectByName(n)) : [parts.FrontWheel, parts.RearWheel];
    const need = new Map(others.map((r) => [JSON.stringify(r.look), r.look]));
    for (const [k, m] of models) if (!need.has(k)) {
      drop(m);
      models.delete(k);
    }
    const spins = wheels.map((w) => w.rotation.z);
    const put = (k, m) => {
      m.users++; // the map's own
      models.set(k, m);
    };
    try {
      for (const id of BIKE_IDS) {
        const some = [...need].filter(([k, look]) => !models.has(k) && bikeOfLook(look).id === id);
        if (!some.length) continue;
        const loan = id === kind.id ? null : new Loan(id, kind.car ? await hooks.biker() : rider);
        for (const [k, look] of some) {
          await wait();
          if (loan) {
            put(k, loan.with(look, (other, on) => modelOf({ bike: other, rider: on, light })));
            continue;
          }
          hooks.dress(look);
          for (const w of wheels) w.rotation.z = 0;
          ride.stillChain(true);
          put(k, modelOf({ bike, rider, light }));
        }
        loan?.end();
      }
    } finally {
      wheels.forEach((w, i) => (w.rotation.z = spins[i]));
      if (need.size) hooks.dress(own);
      ride.stillChain(false);
    }
    this.rivals = others.map((r) => {
      const bike = new Rival(track, models.get(JSON.stringify(r.look)), { id: r.id, name: r.name, color: COLORS[r.id] });
      scene.add(bike.group);
      return { id: r.id, bot: !!r.bot, bike, kind: bikeOfLook(r.look), revs: new Revs(bikeOfLook(r.look)), d: null, follow: new Follow(track), s: -1e9, car: bikeOfLook(r.look).car, box: this.boxOf(r.grid) };
    });
    this.shadows = new Shadows(renderer, this.rivals.length);
    scene.add(this.shadows.group);
    this.world = {
      ground: (x, z) => track.surface(track.locate(x, z), (this.under ??= {})).y,
      fence: (p, d) => {
        const spot = track.locate(p.x, p.z);
        const over = Math.abs(spot.off) - (track.wall(spot.i, spot.off) - d);
        if (over <= 0) return false;
        p.x -= Math.sin(spot.yaw) * Math.sign(spot.off) * over;
        p.z -= Math.cos(spot.yaw) * Math.sign(spot.off) * over;
        return true;
      },
      beds: ride.beds, scene, clock: 0, calm: ride.reducedMotion,
    };
    this.#lamps();
    this.#panel();
    if (others.length) await ride.engine.company(wait, this.rivals.map((r) => r.kind.id)).catch(() => {}); // without sound it is a race too
  }

  // the lights over the line
  #lamps() {
    const off = this.ride.world.getObjectByName('StartLights');
    if (!off) return;
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(off.geometry.attributes)) g.setAttribute(k, a);
    g.setIndex(off.geometry.index);
    this.glow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.02, 0.01), fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.glow.position.x = -0.006;
    this.glow.visible = false;
    off.add(this.glow);
  }

  // from the grid box this race gives
  start() {
    const { ride, me } = this;
    const { track, sim } = ride;
    const { back, off } = this.boxOf(Math.max(0, me.grid));
    const i = track.at(track.n - Math.round(back / track.step));
    sim.reset(i, off, track.n * track.step - back - i * track.step);
    sim.lapOn = false;
    sim.held = true;
    this.lap0 = sim.lap;
    this.way = new Mileage(track.length);
    this.way.start(smoothS(track, sim.pos));
    this.s = this.way.s;
    this.#crew();
  }

  // The computer riders are ridden by one of the phones. Another one takes over
  // when that has gone.
  #crew() {
    const { room, bots, ride } = this;
    const mine = room.pilot === this.you && room.run === this.run;
    if (!mine) this.bots = null;
    else if (!bots && this.rivals.some((r) => r.bot)) {
      const { t } = this;
      const riders = room.riders.filter((r) => r.bot && r.in);
      this.bots = new Bots(ride.track, riders, { ...room.race, run: room.run }, this.boxOf, (r) => (t > 0 && this.rivals.find((o) => o.id === r.id)?.follow.at(t)) || null);
    }
  }

  // ---------------------------------------------------------------- the line
  // what a friend's phone says about its bike
  hear(id, word) {
    const q = unpack(word);
    const r = this.rivals.find((o) => o.id === id);
    const { t } = this;
    if (q && r && t !== null) r.follow.hear(q, t);
  }

  // how things are in the room now
  told(room) {
    this.room = room;
    if (this.ride?.active) this.#crew();
    // nobody waits for the computer riders: when they would be home is worked out
    const { bots, t } = this;
    if (bots && t > 0 && room.run === this.run && room.phase === 'race') {
      const all = room.riders.filter((r) => r.in && !r.bot);
      if (all.some((r) => r.ms) && all.every((r) => r.ms || r.out || r.away)) bots.rest(t);
    }
    this.#report();
    this.dirty = true;
    if (room.run === this.run && room.phase === 'end' && !this.over && this.ride?.active) {
      this.cut = true;
      this.ride.coast();
      this.ride.tell('หมดเวลา', 'behind', 4);
      this.wait = 2.5;
    }
  }

  // Laps the room does not know of yet: also those ridden while the line was down.
  #report() {
    const { me, room, bots } = this;
    if (room.run !== this.run || room.phase !== 'race' || !me?.in) return;
    const laps = bots ? bots.news(room.riders) : [];
    if (laps.length) this.line.send({ t: 'crew', run: this.run, laps });
    for (let n = me.lap + 1; n <= this.done; n++) this.line.send({ t: 'lap', run: this.run, n, ms: this.times[n - 1], best: this.best });
  }

  // ---------------------------------------------------------------- each picture
  // before the bike moves: does it have to stand still?
  before() {
    const { sim } = this.ride;
    const { held, t } = this;
    if (sim.held && !held) this.went = t;
    sim.held = held;
    sim.tow = held ? 0 : draft({ s: this.s, off: sim.pos.off }, this.rivals.filter((r) => r.q).map((r) => Object.assign(r.q, { car: r.car })), this.ride.track.length);
  }

  after(dt) {
    const { ride, t } = this;
    const { sim, track } = ride;
    this.s = this.way.move(smoothS(track, sim.pos));
    if (t !== null && !this.over && sim.lap - this.lap0 > this.done) {
      this.done++;
      this.times.push(Math.max(1, Math.round((t - sim.lapTime) * 1000)));
      const last = Math.round(sim.last * 1000);
      this.best = this.best ? Math.min(this.best, last) : last;
      this.#report();
      this.dirty = true;
      if (this.home) this.#through();
      else ride.tell(`${time(last)}${this.done === this.laps - 1 ? ' · รอบสุดท้าย' : ''}`, 'none', 3.5);
    }
    if (t !== null) {
      if (!this.held && (!this.trail.length || t - this.trail.at(-1).t >= EVERY)) this.trail.push({ t, s: this.s });
      const { bots } = this;
      if (bots) {
        const laps = bots.laps;
        bots.update(t, [{ s: this.s, off: sim.pos.off, v: sim.v, car: sim.car }, ...this.rivals.filter((r) => !r.bot && r.q).map(({ q, car }) => ({ s: q.s, off: q.off, v: q.v, car }))]);
        if (bots.laps !== laps) this.#report();
      }
      const now = performance.now();
      if (now - this.sent >= EVERY * 1000 - 4) {
        this.sent = now;
        const words = [pack(stateOf(sim, t, this.s, { rider: ride.withRider, done: this.home }))];
        if (bots) for (const r of this.rivals) if (r.bot) {
          const q = bots.state(r.id, t);
          r.follow.hear(q, t); // for the replay and the gaps
          words.push(r.id.toString(36) + pack(q));
        }
        if (this.friends) this.line.send(words.join('|'));
      }
      const { film } = ride;
      const d = t - film.t;
      if (!this.shifts.length || Math.abs(d - this.shifts.at(-1)[1]) > 0.03) this.shifts.push([film.t, d]);
    }
    this.#place((r) => (r.bot && this.bots?.state(r.id, t || 0)) || (t === null ? null : r.follow.at(t)) || (this.held || t < 1 ? this.#waiting(r) : null), dt);
    if (this.wait > 0 && !(this.wait = Math.max(0, this.wait - dt))) this.open();
    this.#hud(t);
  }

  // in a replay: where they were then. at: the film's time
  replay(at, dt) {
    const d = [...this.shifts].reverse().find((q) => q[0] <= at) || this.shifts[0];
    this.#place((r) => (d ? r.follow.past(at + d[1]) : null) || (d && at + d[1] < 0.5 ? this.#waiting(r) : null), dt);
  }

  // on the grid, before the first word from there
  #waiting(r) {
    if (r.follow.last || this.room.riders.find((q) => q.id === r.id)?.in === false) return null;
    return { t: 0, s: -r.box.back, off: r.box.off, v: 0, a: 0, e: 0, k: 0, lean: 0, tip: 0, turn: 0, squat: 0, thr: 0, brk: 0, side: 0, flags: 4 };
  }

  #place(where, dt) {
    const { ride, world } = this;
    const { sim, camera } = ride;
    world.clock = ride.beat;
    world.plain = !!ride.show; // no names in a replay
    // all details only on the two that are nearest
    [...this.rivals].sort((a, b) => (a.bike.far ?? 1e9) - (b.bike.far ?? 1e9)).forEach((r, i) => (r.bike.fine = i < 2));
    for (const r of this.rivals) {
      const q = (r.q = where(r));
      if (q) r.s = q.s;
      r.bike.update(q, sim, camera, dt, world);
      const { dot } = r;
      if (!dot) continue;
      const seen = !!q;
      if (r.shown !== seen) dot.style.display = (r.shown = seen) ? '' : 'none';
      if (seen && ride.frame % (ride.quick ? 6 : 3) === 0) {
        dot.setAttribute('cx', r.bike.group.position.x.toFixed(0));
        dot.setAttribute('cy', r.bike.group.position.z.toFixed(0));
      }
    }
    const bikes = this.rivals.map((r) => r.bike);
    apart(bikes, camera, dt);
    this.#hear(dt);
    this.shadows.update(bikes, (x, z) => ride.casts.at(x, z), world.ground);
  }

  // On a wet road: tell(key, place, velocity) for the rear tyre of the three
  // others that are nearest to the camera.
  wake(tell, from) {
    const near = this.rivals.filter((r) => r.q && !falling(r.q) && r.bike.group.visible).map((r) => ({ r, d: r.bike.group.position.distanceTo(from) }));
    near.sort((a, b) => a.d - b.d);
    for (const { r, d } of near.slice(0, 3)) {
      if (d > 70) break;
      const { position: p, rotation } = r.bike.group;
      const [c, s] = [Math.cos(rotation.y), Math.sin(rotation.y)];
      way.set(c * r.q.v, 0, -s * r.q.v);
      const { car } = r.kind;
      const back = car ? 2 : 0.75;
      for (const w of car ? [-0.79, 0.79] : [0]) tell(`${r.id} ${w}`, wheel.set(p.x - back * c + w * s, p.y, p.z + back * s + w * c), way);
    }
  }

  // the engines of the others, from where the camera is
  #hear(dt) {
    const { ride } = this;
    const { camera, show, engine } = ride;
    const pace = show ? show.pace : 1; // slowed down in a replay, or standing still
    const right = camera.matrixWorld.elements.slice(0, 3);
    const from = camera.position;
    const list = [];
    for (const r of this.rivals) {
      const { q, bike } = r;
      if (!q) {
        r.d = null;
        continue;
      }
      const p = bike.group.position;
      const to = [p.x - from.x, p.y + 0.5 - from.y, p.z - from.z];
      const h = heardFrom(to, right, r.d, dt);
      r.d = h.d;
      r.shift = (r.shift ?? 1) + (h.shift - (r.shift ?? 1)) * Math.min(1, dt * 12);
      if (dt > 0) r.revs.update(q, dt);
      const yaw = bike.group.rotation.y;
      // its tail points at the camera when it goes away from there
      const tail = (Math.cos(yaw) * to[0] - Math.sin(yaw) * to[2]) / Math.max(0.5, h.d);
      list.push({ id: r.id, bike: r.kind.id, d: h.d, pan: h.pan, shift: r.shift * pace, rpm: r.revs.rpm, load: Math.max(0.15, q.thr), cut: r.revs.cut > 0, behind: 0.5 + 0.5 * tail });
    }
    engine.others(pace ? list : []);
  }

  // over the line for the last time: the bike rolls on by itself
  #through() {
    const { ride } = this;
    ride.coast();
    const at = this.order().findIndex((r) => r.id === this.you) + 1;
    ride.tell(at === 1 ? 'ชนะ!' : `เข้าเส้นชัยอันดับ ${at}`, 'ahead', 4);
    this.wait = 3.2; // s, then the results
  }

  // everybody who races, the first one first
  order() {
    return standing(this.room.riders.filter((r) => r.in).map((r) => {
      const mine = r.id === this.you;
      const ms = r.ms || (mine && this.home ? this.times.at(-1) : (r.bot && this.bots?.get(r.id)?.ms) || 0);
      return { ...r, ms, best: mine && this.best ? this.best : r.best, s: mine ? this.s : this.rivals.find((q) => q.id === r.id)?.s ?? -1e9 };
    }));
  }

  // ---------------------------------------------------------------- the screen
  #panel() {
    const svg = $('#ride-map');
    for (const r of this.rivals) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      const me = svg.querySelector('.me');
      c.setAttribute('r', (me.getAttribute('r') * 0.85).toFixed(0));
      c.setAttribute('class', 'them');
      c.style.fill = r.bike.color;
      svg.insertBefore(c, me);
      r.dot = c;
    }
    $('#ride').dataset.race = 'on';
    text($('#race-back'), this.alone ? 'กลับหน้าแข่ง' : 'กลับห้อง');
    this.#show(false);
    this.lit = -1;
    this.dirty = true;
  }

  #hud(t) {
    const { ride, room, laps } = this;
    // five red lights, one after another; when they go out, off you go
    const n = t === null || t >= 0 ? 0 : clamp(6 + Math.floor(t), 0, 5);
    const waiting = t === null || t < -5;
    if (n !== this.lit || waiting !== this.waited) {
      const gone = this.lit > 0 && n === 0;
      Object.assign(this, { lit: n, waited: waiting });
      const el = $('#race-lights');
      el.hidden = !this.held;
      document.documentElement.classList.toggle('on-grid', !!this.held);
      $('#ride').dataset.race = this.held ? 'wait' : 'on';
      el.dataset.n = n;
      if (this.glow) {
        this.glow.visible = n > 0;
        this.glow.geometry.setDrawRange(0, (this.glow.geometry.index.count / 5) * n);
      }
      if (gone) ride.tell('ไป!', 'ahead', 1.2);
    }
    if (waiting) {
      const on = room.riders.filter((r) => r.in && !r.away && !r.bot);
      text($('#race-lights p'), t === null && on.length > 1 ? `รอเพื่อนเข้าสนาม ${on.filter((r) => r.here).length}/${on.length}` : 'เตรียมตัว');
    } else if (this.held) text($('#race-lights p'), '');
    if (ride.frame % 6 && !this.dirty) return;
    const order = this.order();
    const at = order.findIndex((r) => r.id === this.you);
    if (at < 0) return;
    text($('#race-place'), `${at + 1}/${order.length}`);
    text($('#race-lap'), `${clamp(this.done + 1, 1, laps)}/${laps}`);
    const tow = !this.over && this.ride.sim.tow > (this.towed ? 0.25 : 0.4);
    if (tow !== this.towed) text($('#ride-near'), (this.towed = tow) ? 'ดูดลมคันหน้า' : '');
    text($('#race-time'), time(this.home ? this.times.at(-1) : Math.max(0, t || 0) * 1000 || 0));
    this.#gap($('#race-ahead'), order[at - 1], at > 0 && !this.over && !this.held, true);
    this.#gap($('#race-behind'), order[at + 1], !this.over && !this.held, false);
    if (this.dirty || ride.frame % 30 === 0) this.#results(order);
    this.dirty = false;
  }

  // seconds to the one ahead or behind: how long ago the same place was passed
  #gap(el, r, on, ahead) {
    const q = on && r && !r.ms && !r.out && this.rivals.find((o) => o.id === r.id);
    const { t } = this;
    let gap = null;
    if (q && q.follow.last && t - q.follow.last.t < GONE) {
      const then = ahead ? whenAt(q.follow.log, this.s) : whenAt(this.trail, q.s);
      if (then !== null) gap = Math.max(0, t - then);
    }
    el.hidden = gap === null;
    if (gap === null) return;
    el.style.setProperty('--c', COLORS[r.id]);
    text(el.querySelector('b'), r.name);
    text(el.querySelector('span'), `${gap.toFixed(1)} วิ`);
  }

  // the list at the end, filling up as the others come in
  #results(order) {
    const el = $('#race-end');
    if (el.hidden) return;
    const { room } = this;
    const first = order[0];
    const at = order.findIndex((r) => r.id === this.you) + 1;
    text(el.querySelector('h2'), this.home ? (at === 1 ? 'คุณชนะ!' : `คุณได้อันดับ ${at}`) : 'ผลการแข่ง');
    const list = el.querySelector('ol');
    const rows = order.map((r, i) => {
      const how = r.ms ? (i && first.ms ? `+${((r.ms - first.ms) / 1000).toFixed(2)}` : time(r.ms)) : r.out ? 'ออกจากการแข่ง' : r.away ? 'หลุดจากห้อง' : room.phase === 'end' ? 'ไม่จบ' : `รอบ ${Math.min(r.lap + 1, this.laps)}/${this.laps}`;
      return [r.id, r.name, how, r.best ? time(r.best) : '', r.id === this.you, bikeOfLook(r.look).name];
    });
    const key = JSON.stringify(rows);
    if (key !== this.listed) {
      this.listed = key;
      list.replaceChildren(...rows.map(([id, name, how, best, mine, kind]) => {
        const li = document.createElement('li');
        li.style.setProperty('--c', COLORS[id]);
        li.className = mine ? 'you' : id >= 6 ? 'bot' : '';
        for (const [tag, v] of [['b', name], ['em', kind], ['span', how], ['small', best && `ดีสุด ${best}`]]) li.append(Object.assign(document.createElement(tag), { textContent: v }));
        return li;
      }));
    }
    const all = room.phase !== 'race' && room.phase !== 'load';
    const host = room.host === this.you;
    $('#race-more').hidden = !host;
    $('#race-more').disabled = !all;
    text($('#race-note'), !this.line.open ? 'หลุดจากเน็ต กำลังต่อใหม่…' : !all ? (order.some((r) => r.id < 6 && !r.ms && !r.out && !r.away) ? 'รอเพื่อนเข้าเส้นชัย' : 'รอคู่แข่งเข้าเส้นชัย') : host ? '' : `รอ${room.riders.find((r) => r.id === room.host)?.name || 'หัวหน้าห้อง'}เริ่มรอบใหม่`);
  }

  open() {
    this.#show(true);
    this.dirty = true;
  }
  #show(on) {
    $('#race-end').hidden = !on;
    $('#ride').classList.toggle('results', on);
  }

  // has something gone wrong for good? then why
  get lost() {
    return !this.me || (!this.me.in && this.room.phase === 'race');
  }

  stop() {
    const { ride } = this;
    document.documentElement.classList.remove('on-grid');
    for (const r of this.rivals) {
      r.bike.dispose();
      r.dot?.remove();
    }
    this.rivals = [];
    ride?.engine.others(null);
    this.shadows?.group.removeFromParent();
    this.shadows?.dispose();
    this.glow?.removeFromParent();
    this.glow?.material.dispose();
    if (ride) {
      ride.sim.held = false;
      ride.sim.tow = 0;
      text($('#ride-near'), '');
      delete $('#ride').dataset.race;
    }
    $('#race-lights').hidden = true;
    this.#show(false);
  }
}
