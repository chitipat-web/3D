// The pages for a race: against computer riders, in a room with friends, and the
// board of the fastest laps. The line to the server is in net.js, the race
// itself in race.js, a race without a network in solo.js.
import { COURSES } from './ride-courses.js';
import { Solo } from './solo.js';
import { skillOf } from './bots.js';
import { Line, board, cleanCode, newCode, server } from './net.js';
import { COLORS, Race, time } from './race.js';
import { bikeOfLook } from './bikes.js';
import { phoneApp } from './app.js';

const $ = (sel) => document.querySelector(sel);
const HOME = 'https://chitipat-web.github.io/3D/'; // where a friend can open the game
const NAME = 'zx6r-name';
const SEND = 'zx6r-send'; // may laps go to the board?
const ALONE = 'zx6r-solo'; // the last race against computer riders
const LAPS = [1, 2, 3, 5, 8];
const LEVELS = { own: 'พอดีมือคุณ', easy: 'เบามือ', mid: 'กลาง', hard: 'เก่ง' };
const crew = (n) => (n ? `${n} คัน` : 'ไม่มี');
const WHY = {
  none: 'ไม่มีห้องนี้ ลองดูรหัสอีกที',
  full: 'ห้องเต็มแล้ว (6 คน)',
  again: 'เข้าห้องนี้จากอีกหน้าจอแล้ว',
  hello: 'เข้าห้องไม่ได้ ลองใหม่อีกครั้ง',
  line: 'ต่อกับห้องแข่งไม่ได้ ดูว่าเครื่องต่อเน็ตอยู่ไหม แล้วลองใหม่',
  late: 'ไม่ทันรอบนี้ รอรอบต่อไปได้เลย',
};
const saved = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k) || '';
    localStorage.setItem(k, v);
  } catch {}
  return v || '';
};
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const nameOf = (s) => [...String(s).replace(/[<>\p{C}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');

export class Online {
  // open(page): goes there; ride(race): into the circuit; look(): what the bike
  // wears; sound(): keeps the sound ready, straight from a tap; busy(): a ride is
  // about to begin
  constructor({ ride, open, start, look, sound, busy }) {
    Object.assign(this, { ride, open, start, look, sound, busy });
    this.room = null;
    this.race = null;
    this.tab = 'solo';
    this.at = { course: ride.track.course.id, real: ride.sim.real }; // what the board shows
    this.pick = { course: ride.track.course.id, real: ride.sim.real, laps: 2, bots: 0, level: 'own' }; // for a new room
    this.duel = { ...this.pick, bots: 5 }; // against computer riders
    this.main = { ...this.at }; // the title screen, as it was seen last
    try {
      const o = JSON.parse(saved(ALONE) || '{}');
      if (LAPS.includes(o.laps)) this.duel.laps = o.laps;
      if (o.bots >= 1 && o.bots <= 5) this.duel.bots = Math.round(o.bots);
      if (LEVELS[o.level]) this.duel.level = o.level;
    } catch {}
    this.#wire();
    const code = cleanCode(new URLSearchParams(location.search).get('room'));
    if (code.length === 4) {
      $('#net-code').value = code;
      this.invited = Online.on;
      if (Online.on) this.tab = 'room';
    }
  }

  // not where the page is alone with itself (tools/build-artifact.mjs)
  static get on() {
    return !!server() && !window.__ZX6R_ALONE;
  }

  // the bike wears something else: the friends will see it too
  dressed() {
    if (!this.room) return;
    clearTimeout(this.soon);
    this.soon = setTimeout(() => this.line?.send({ t: 'look', name: this.name, look: this.look() }), 400);
  }

  // ---------------------------------------------------------------- pages
  #wire() {
    const click = (sel, f) => $(sel).addEventListener('click', f);
    const name = $('#net-name');
    name.value = saved(NAME);
    name.addEventListener('change', () => {
      name.value = saved(NAME, nameOf(name.value));
      this.line?.send({ t: 'look', name: this.name, look: this.look() });
    });
    click('#menu-net', () => this.open('online'));
    click('#net-home', () => this.open('home'));
    for (const t of ['solo', 'room', 'board']) click(`#net-tab-${t}`, () => this.show(t));
    click('#net-make', () => this.enter(newCode(), true));
    $('#net-enter').addEventListener('submit', (e) => {
      e.preventDefault();
      $('#net-code').blur();
      this.enter(cleanCode($('#net-code').value));
    });
    $('#net-code').addEventListener('input', ({ target }) => {
      const v = cleanCode(target.value);
      if (target.value !== v) target.value = v;
    });
    click('#net-leave', () => this.leave());
    click('#net-share', () => this.#invite());
    click('#net-go', () => {
      this.sound();
      this.line?.send({ t: 'go' });
    });
    const all = Object.keys(COURSES);
    const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
    const levels = Object.keys(LEVELS);
    const set = (o) => {
      Object.assign(this.pick, o);
      this.line?.send({ t: 'set', ...o, skill: this.#skill({ ...this.room.race, ...o }) });
    };
    // against computer riders: circuit and mode as on the first page
    const { duel } = this;
    const want = (o) => {
      Object.assign(duel, o);
      saved(ALONE, JSON.stringify({ laps: duel.laps, bots: duel.bots, level: duel.level }));
      this.#lineup();
    };
    click('#solo-course', () => want({ course: next(all, duel.course) }));
    click('#solo-mode', () => want({ real: !duel.real }));
    click('#solo-laps', () => want({ laps: next(LAPS, duel.laps) }));
    click('#solo-bots', () => want({ bots: (duel.bots % 5) + 1 }));
    click('#solo-level', () => want({ level: next(levels, duel.level) }));
    click('#solo-go', () => this.alone());
    click('#net-bots', () => set({ bots: ((this.room.race.bots || 0) + 1) % 6 }));
    click('#net-level', () => set({ level: next(levels, this.room.race.level || 'own') }));
    click('#net-course', () => set({ course: next(all, this.room.race.course) }));
    click('#net-mode', () => set({ real: !this.room.race.real }));
    click('#net-laps', () => set({ laps: next(LAPS, this.room.race.laps) }));
    click('#board-course', () => this.#list({ course: next(all, this.at.course) }));
    click('#board-mode', () => this.#list({ real: !this.at.real }));
    click('#board-again', () => this.#list());
    click('#board-send', () => this.#may(saved(SEND) !== 'on'));
    // at the end of a race
    click('#race-more', () => this.line?.send({ t: 'go' }));
    click('#race-film', () => this.ride.watch());
    click('#race-back', () => this.ride.exit());
    for (const ev of ['online', 'focus']) window.addEventListener(ev, () => this.line?.wake());
    document.addEventListener('visibilitychange', () => document.hidden || this.line?.wake());
  }

  get name() {
    return nameOf($('#net-name').value) || 'นักบิด';
  }

  // how fast the computer riders have to be, as a share of what the bike can do
  #skill({ level = 'own', course, real }) {
    return skillOf(level, course, real, this.ride.fastest(course, real)?.t, this.ride.kind.car);
  }

  show(tab = this.tab) {
    if (!Online.on) tab = 'solo';
    // what was chosen on the title screen since the last time holds here as well
    const now = { course: this.ride.track.course.id, real: this.ride.sim.real };
    if (tab === 'solo') {
      for (const k of ['course', 'real']) if (now[k] !== this.main[k]) this.duel[k] = now[k];
      this.main = now;
    }
    this.tab = tab;
    $('#net-solo').hidden = tab !== 'solo';
    if (tab === 'solo') this.#lineup();
    for (const t of ['solo', 'room', 'board']) $(`#net-tab-${t}`).setAttribute('aria-selected', String(t === tab));
    $('#net-board').hidden = tab !== 'board';
    const room = this.room && !this.solo;
    $('#net-door').hidden = tab !== 'room' || room;
    $('#net-room').hidden = tab !== 'room' || !room;
    if (tab === 'board') this.#list();
    else this.#draw();
  }

  // ---------------------------------------------------------------- against computer riders
  #lineup() {
    const { duel, last } = this;
    const put = (id, text) => ($(`${id} b`).textContent = text);
    put('#solo-course', COURSES[duel.course].name);
    put('#solo-mode', duel.real ? 'สมจริง' : 'ขี่ง่าย');
    put('#solo-laps', `${duel.laps} รอบ`);
    put('#solo-bots', crew(duel.bots));
    put('#solo-level', LEVELS[duel.level]);
    const best = this.ride.fastest(duel.course, duel.real)?.t;
    const busy = !!this.line && !this.solo;
    $('#solo-go').disabled = busy;
    $('#solo-note').textContent = busy ? 'คุณอยู่ในห้องออนไลน์ ออกจากห้องก่อนถึงจะแข่งกับคอมได้'
      : duel.level !== 'own' ? 'เลือก “พอดีมือคุณ” ให้คู่แข่งเร็วตามเวลาของคุณเอง'
      : best ? `คู่แข่งวิ่งใกล้เคียงเวลาที่ดีที่สุดของคุณ ${time(best * 1000)}` : 'คุณยังไม่มีเวลาในสนามนี้ รอบแรกคู่แข่งจะวิ่งเบามือก่อน';
    $('#solo-last').hidden = !last;
    if (last) $('#solo-list').replaceChildren(...last.map((r, i) => {
      const li = el('li', { className: r.you ? 'you' : 'bot' });
      li.style.setProperty('--c', COLORS[r.id]);
      li.append(el('b', { textContent: r.name }), el('em', { textContent: r.bike }), el('span', { textContent: r.ms ? (i ? `+${((r.ms - last[0].ms) / 1000).toFixed(2)}` : time(r.ms)) : 'ไม่จบ' }));
      return li;
    }));
  }

  // without the server: the room is in here
  alone() {
    if (this.line) return;
    this.sound();
    this.solo = true;
    this.run = 0;
    const race = { ...this.duel, skill: this.#skill(this.duel) };
    this.line = new Solo({ name: this.name, look: this.look(), race }, { room: (view) => this.#told(view) });
    this.line.send({ t: 'go' });
  }

  // ---------------------------------------------------------------- the room
  enter(code, make = false) {
    if (this.line) return;
    if (code.length !== 4) {
      this.#why('รหัสห้องมีตัวอักษรอังกฤษ 4 ตัว');
      return;
    }
    this.sound();
    saved(NAME, nameOf($('#net-name').value));
    this.#why('');
    this.#busy(true);
    this.run = 0; // the last race this phone went to
    this.line = new Line(code, () => ({ name: this.name, look: this.look(), make, race: { ...this.pick, skill: this.#skill(this.pick) } }), {
      room: (view) => this.#told(view),
      where: (id, word) => this.race?.hear(id, word),
      line: () => {
        this.#draw();
        if (this.race) this.race.dirty = true;
      },
      no: (why) => {
        this.line = null;
        // four letters somebody else has already taken: others, then
        if (why === 'taken' && make) {
          this.#busy(false);
          this.enter(newCode(), true);
          return;
        }
        this.#gone(WHY[why] || WHY.hello);
      },
    });
  }

  leave() {
    this.line?.close();
    this.line = null;
    this.#gone('');
  }

  #gone(why) {
    this.room = null;
    this.#busy(false);
    this.#why(why);
    if (this.race && this.ride.active) this.ride.exit();
    this.show('room');
  }

  #busy(on) {
    $('#net-door').dataset.busy = on ? 'yes' : 'no';
    for (const b of document.querySelectorAll('#net-door button')) b.disabled = on;
  }

  #why(text) {
    $('#net-why').textContent = text;
  }

  // How things are in the room now.
  #told(view) {
    const first = !this.room;
    this.room = view;
    if (first && !this.solo) {
      this.#busy(false);
      this.show('room');
    }
    const me = view.riders.find((r) => r.id === view.you);
    if (view.phase === 'load' && me?.in && !me.here && this.run !== view.run) this.#race(view);
    else if (this.race) {
      this.race.told(view);
      if (this.race.lost && this.ride.active) {
        this.ride.exit();
        this.#why(WHY.late);
      }
    }
    this.#draw();
  }

  async #race(view) {
    const { ride } = this;
    this.run = view.run;
    while (ride.loading || this.busy()) await new Promise((r) => setTimeout(r, 100));
    if (ride.active) ride.exit(); // still at the one before
    if (!this.room || this.run !== view.run) return;
    const race = (this.race = new Race({ line: this.line, room: this.room, alone: this.solo }));
    this.was ??= { course: ride.track.course.id, real: ride.sim.real };
    ride.setCourse(view.race.course, false);
    ride.sim.real = view.race.real;
    await this.start(race);
    if (this.race !== race || !ride.active) return;
    if (!this.room) ride.exit(); // the line went for good on the way in: no lights would come
    else if (race.lost) {
      ride.exit();
      this.#why(WHY.late);
    } else this.line?.send({ t: 'here', run: race.run });
  }

  // back from the circuit; -> the page to go to, or null for the usual one
  left() {
    const { race, was, ride } = this;
    if (!race) return null;
    this.line?.send({ t: race.over ? 'back' : 'out', run: race.run });
    this.race = null;
    // the next race may be on its way already
    if (this.solo && this.room.phase !== 'load') {
      if (race.over) this.last = race.order().map((r) => ({ id: r.id, name: r.name, bike: bikeOfLook(r.look).name, ms: r.ms, you: r.id === race.you }));
      this.line.close();
      this.line = this.room = null;
      this.solo = false;
    }
    if (was) {
      this.was = null;
      ride.setCourse(was.course, false);
      ride.sim.real = was.real;
    }
    return 'online';
  }

  #draw() {
    const { room } = this;
    if (!room || this.solo || $('#net-room').hidden) return;
    const { race, riders, you, phase } = room;
    const host = room.host === you;
    const busy = phase === 'load' || phase === 'race';
    $('#net-letters').textContent = this.line?.code || '';
    const past = !busy && riders.some((r) => r.ms);
    const people = riders.filter((r) => !r.bot).length;
    const order = past || busy ? [...riders].sort((a, b) => (a.ms || 1e12) - (b.ms || 1e12) || a.id - b.id) : riders;
    $('#net-riders').replaceChildren(...order.map((r, i) => {
      const li = el('li', { className: `${r.id === you ? 'you' : r.bot ? 'bot' : ''}${r.away ? ' away' : ''}` });
      li.style.setProperty('--c', COLORS[r.id]);
      const what = r.bot && !r.ms ? (busy ? 'กำลังแข่ง' : 'พร้อม') : r.away ? 'หลุดจากห้อง' : r.ms ? `${past ? `อันดับ ${i + 1} · ` : ''}${time(r.ms)}` : busy && r.in && !r.out ? 'กำลังแข่ง' : r.id === room.host ? 'หัวหน้าห้อง' : 'พร้อม';
      li.append(el('b', { textContent: r.name }), el('em', { textContent: bikeOfLook(r.look).name }), el('span', { textContent: what }));
      return li;
    }), ...(people < 6 ? [el('li', { className: 'free' }, el('b', { textContent: `ว่างอีก ${6 - people} ที่${race.bots && !riders.some((r) => r.bot) ? ` · คอมช่วยเติม ${Math.min(race.bots, 6 - people)} คัน` : ''}` }))] : []));
    const put = (id, text, note) => {
      $(`${id} b`).textContent = text;
      if (note !== undefined) $(`${id} small`).textContent = note;
      $(id).disabled = !host || busy;
    };
    const c = COURSES[race.course] || COURSES.hills;
    put('#net-course', c.name);
    put('#net-mode', race.real ? 'สมจริง' : 'ขี่ง่าย');
    put('#net-laps', `${race.laps} รอบ`);
    put('#net-bots', crew(race.bots));
    put('#net-level', LEVELS[race.level] || LEVELS.own);
    const go = $('#net-go');
    go.disabled = !host || busy || !this.line?.open;
    const alone = riders.filter((r) => !r.away && !r.bot).length < 2;
    go.querySelector('b').textContent = host ? 'เริ่มแข่ง' : busy ? 'กำลังแข่งอยู่' : 'รอเริ่มแข่ง';
    $('#net-note').textContent = !this.line?.open ? 'หลุดจากเน็ต กำลังต่อใหม่…'
      : busy ? 'จบรอบนี้แล้วได้ลงแข่งด้วยกัน'
      : host ? (alone ? `ยังมีคุณคนเดียว ส่งรหัสให้เพื่อนก่อน หรือ${race.bots ? 'แข่งกับคอม' : 'เริ่มซ้อม'}เลยก็ได้` : 'ทุกคนพร้อมแล้ว กดเริ่มได้เลย')
      : `${riders.find((r) => r.id === room.host)?.name || 'หัวหน้าห้อง'}เลือกสนามและกดเริ่ม`;
  }

  async #invite() {
    const code = this.line?.code;
    if (!code) return;
    const url = `${HOME}?room=${code}`;
    const text = `มาแข่งรถกัน รหัสห้อง ${code}`;
    if (phoneApp?.invite) {
      phoneApp.invite(`${text}\n${url}`);
      return;
    }
    if (navigator.share) try {
      await navigator.share({ title: 'แข่งซูเปอร์สปอร์ต 600', text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    const b = $('#net-share span');
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      b.textContent = 'คัดลอกลิงก์แล้ว';
    } catch {
      b.textContent = 'บอกรหัสนี้กับเพื่อนได้เลย';
    }
    setTimeout(() => (b.textContent = 'ส่งลิงก์ให้เพื่อน'), 2500);
  }

  // ---------------------------------------------------------------- the board
  // racing cars have a table of their own
  #table(course) {
    return this.ride.kind.car ? `${course}-f1` : course;
  }

  async #list(o = {}) {
    Object.assign(this.at, o);
    const { course, real } = this.at;
    $('#board-course b').textContent = COURSES[course].name;
    $('#board-mode b').textContent = real ? 'สมจริง' : 'ขี่ง่าย';
    this.#sending();
    const list = $('#board-list');
    const say = $('#board-say');
    const asked = (this.asked = {});
    say.textContent = 'กำลังโหลด…';
    $('#board-again').hidden = true;
    let got;
    try {
      got = await board.list(this.#table(course), real, saved('zx6r-who'));
    } catch {
      if (asked !== this.asked) return;
      list.replaceChildren();
      say.textContent = 'ต่อกับตารางเวลาไม่ได้ ดูว่าเครื่องต่อเน็ตอยู่ไหม';
      $('#board-again').hidden = false;
      return;
    }
    if (asked === this.asked) this.#rows(got);
  }

  #rows({ top, count, me }) {
    const who = saved('zx6r-who');
    const best = this.ride.fastest(this.at.course, this.at.real)?.t;
    $('#board-list').replaceChildren(...top.map((r, i) => {
      const b = el('button', { type: 'button' }, el('i', { textContent: i + 1 }), el('b', { textContent: r.name }), el('em', { textContent: bikeOfLook(r.look).name }), el('span', { textContent: time(r.ms) }), el('small', { textContent: 'แข่งกับเงา' }));
      b.addEventListener('click', () => this.#against(r, b));
      const li = el('li', { className: r.who === who ? 'you' : '' }, b);
      return li;
    }));
    $('#board-say').textContent = (this.ride.kind.car ? 'ตารางของรถ F1 · ' : '') + (!top.length ? 'ยังไม่มีใครทำเวลาไว้ เป็นคนแรกได้เลย'
      : me ? `คุณอยู่อันดับ ${me.rank} จาก ${count} คน · ${time(me.ms)}`
      : best ? `เวลาของคุณ ${time(best * 1000)} ยังไม่ขึ้นตาราง` : `มี ${count} คนในตาราง ลองทำเวลาดู`);
  }

  // their lap as the ghost of the next ride
  async #against(r, b) {
    const note = b.querySelector('small');
    note.textContent = 'กำลังโหลด…';
    this.sound();
    try {
      const { course, real } = this.at;
      const { name, lap } = await board.lap(this.#table(course), real, r.who);
      const { ride } = this;
      if (ride.active || ride.loading) return;
      ride.setCourse(course);
      ride.setMode(real);
      ride.invite({ name, lap });
      note.textContent = 'แข่งกับเงา';
      this.open('home');
      this.start(null);
    } catch {
      note.textContent = 'โหลดไม่ได้';
    }
  }

  // laps go to the board only once the rider says so
  #sending() {
    const on = saved(SEND) === 'on';
    const b = $('#board-send');
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('b').textContent = on ? 'ส่งเวลาอัตโนมัติ: เปิด' : 'ส่งเวลาของฉันขึ้นตาราง';
    b.querySelector('small').textContent = on ? `ใช้ชื่อ “${this.name}” กดเพื่อปิดและลบเวลาออก` : `ทุกคนที่เล่นจะเห็นชื่อ “${this.name}” กับเวลาที่ดีที่สุด`;
  }

  async #may(on) {
    saved(SEND, on ? 'on' : 'off');
    this.#sending();
    try {
      if (on) await this.best();
      else await board.forget();
    } catch {}
    this.#list();
  }

  // The best lap of this circuit and mode to the board. Quiet when it fails:
  // the next best lap, or the switch, takes it along.
  async best({ course, real } = this.at) {
    if (!server() || saved(SEND) !== 'on') return;
    const lap = this.ride.fastest(course, real);
    if (!lap) return;
    const got = await board.send({ name: this.name, look: this.look(), course: this.#table(course), real, ms: Math.round(lap.t * 1000), len: +this.ride.lengthOf(course).toFixed(1), s: lap.s, o: lap.o, lead: lap.lead });
    if (got.who) saved('zx6r-who', got.who);
    return got;
  }
}
