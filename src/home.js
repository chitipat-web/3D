// The title screen: the way into a race, what it will be like, the times to
// beat, and the camera that moves round the bike meanwhile.
import * as THREE from 'three';
import { drawMap } from './track-map.js';

const $ = (sel) => document.querySelector(sel);
const clock = (t) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––.––');

// ---------------------------------------------------------------- camera
// yaw from the front towards the right side of the bike, pitch above the floor,
// both in degrees and from the start of a shot to its end
const SHOTS = [
  { yaw: [20, 42], pitch: [2.6, 4.6], at: [0.02, 0.56, 0] },
  { yaw: [126, 147], pitch: [5.5, 3], at: [-0.04, 0.57, 0] },
  { yaw: [-24, -45], pitch: [2.4, 5], at: [0.02, 0.56, 0] },
  { yaw: [100, 78], pitch: [2, 3.2], at: [0, 0.56, 0] },
];
const LONG = 11; // s
const FADE = 0.45;
const IDLE = 9; // s until the camera moves on its own again

export class Shots {
  // fit(dir, target): how far away the camera has to be; free(): put the view
  // over the part of the screen that is left for the bike
  constructor({ camera, controls, cover, still, fit }) {
    Object.assign(this, { camera, controls, cover, still, fit });
    this.on = false;
    this.wait = 0; // s before it takes over again, after a hand has been on it
    this.k = 0;
    this.t = 0;
  }

  start(k = 0) {
    this.on = true;
    this.wait = 0;
    this.k = k;
    this.t = this.still ? LONG * 0.55 : 0;
    this.measure();
    this.place();
  }

  stop() {
    this.on = false;
    this.cover.classList.remove('on');
  }

  hold(s = IDLE) {
    this.wait = s;
    this.cover.classList.remove('on');
  }

  // where the shot begins and ends, for the size of the screen
  measure() {
    const s = SHOTS[this.k];
    this.at = new THREE.Vector3(...s.at);
    this.far = [0, 1].map((i) => this.fit(this.dir(i), this.at));
  }

  dir(q) {
    const s = SHOTS[this.k];
    const [a, b] = [s.yaw, s.pitch].map(([x, y]) => THREE.MathUtils.degToRad(x + (y - x) * q));
    return new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
  }

  place() {
    const q = this.t / LONG;
    this.controls.target.copy(this.at);
    this.camera.position.copy(this.at).addScaledVector(this.dir(q), this.far[0] + (this.far[1] - this.far[0]) * q);
  }

  update(dt) {
    if (!this.on) return;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait < FADE && !this.still) this.cover.classList.add('on');
      if (this.wait <= 0) this.start(0);
      return;
    }
    if (!this.still) {
      this.t += dt;
      this.cover.classList.toggle('on', this.t > LONG - FADE);
      if (this.t >= LONG) this.start((this.k + 1) % SHOTS.length);
    }
    this.place();
  }
}

// ---------------------------------------------------------------- the page
// scale: from empty to full; less: less of it is better
const BARS = [
  { key: 'top', name: 'ความเร็วสูงสุด', unit: 'km/h', digits: 0, scale: [150, 290], cars: [200, 360], better: 1 },
  { key: 'ps', name: 'กำลัง', unit: 'แรงม้า', digits: 0, scale: [60, 150], cars: [500, 1100], better: 1 },
  { key: 't200', name: '0–200 km/h', unit: 'วิ', digits: 2, scale: [18, 6], cars: [9, 4], better: -1 },
  { key: 'kg', name: 'น้ำหนัก', unit: 'กก.', digits: 1, scale: [250, 170], cars: [900, 740], better: -1 },
];

// when: in which mode it helps, and with a bike or the car only
const TIPS = [
  ['real', 'เบรกให้เสร็จก่อนเลี้ยว เบรกแรงตอนรถเอียงทำให้ล้อหน้าลื่น', 'bike'],
  ['real', 'แถบใต้ความเร็วบอกแรงที่ยางใช้ เหลืองคือใกล้หมด แดงคือไถล'],
  ['real', 'ออกจากโค้งให้รถตั้งขึ้นก่อน แล้วค่อยบิดหมด', 'bike'],
  ['', 'ยิ่งเร็วลมยิ่งกดรถติดถนน โค้งเร็วจึงเข้าได้แรงกว่าที่คิด แต่โค้งช้าไม่มีแรงกดช่วย', 'car'],
  ['', 'เบรกได้ช้ากว่ามอเตอร์ไซค์มาก รอป้ายระยะแล้วกดเต็มแรง ค่อยผ่อนเมื่อรถเริ่มช้าลง', 'car'],
  ['', 'แบตเตอรี่ชาร์จกลับตอนเบรกและผ่อนคันเร่ง แล้วดันรถออกจากโค้งให้เอง', 'car'],
  ['real', 'กดคันเร่งทีละนิดตอนออกโค้งช้า กดหมดทันทีท้ายจะปัด', 'car'],
  ['easy', 'คล่องแล้วลองเปลี่ยนเป็นโหมดสมจริง ต้องคุมแรงเบรกกับคันเร่งเอง'],
  ['', 'จบรอบแล้วกดดูรีเพลย์ได้ มีกล้องถ่ายทอดสดรอบสนาม และบันทึกเป็นวิดีโอได้'],
  ['', 'ของแต่งทุกชิ้นมีผลกับเวลาต่อรอบ ดูตัวเลขได้ในหน้าแต่งรถ'],
  ['', 'รถเงาคือคู่แข่ง ชนะรถเดิมได้แล้วเลือกแข่งกับสถิติตัวเองต่อ'],
];

export class Home {
  // kit(): what is on the bike that stands there
  constructor({ ride, kit }) {
    Object.assign(this, { ride, kit });
    this.run = 0;
    const pick = (sel, f) => $(sel).addEventListener('click', () => {
      f();
      this.show();
    });
    pick('#pick-course', () => ride.nextCourse());
    pick('#pick-mode', () => ride.setMode(!ride.sim.real));
    pick('#pick-light', () => ride.nextLight());
    pick('#pick-ghost', () => ride.nextGhost());
  }

  // the circuit chosen, seen from above
  #map() {
    const { track } = this.ride;
    if (track === this.track) return;
    this.track = track;
    const map = $('#home-map');
    drawMap(map, track, (k) => `<circle r="${(24 * k).toFixed(0)}" class="me"/>`);
    this.dot = map.querySelector('.me');
    // on the loading screen the lap is drawn as far as it has got
    const load = $('#load-map');
    drawMap(load, track);
    const done = load.querySelector('.road').cloneNode();
    done.setAttribute('class', 'done');
    load.append(done);
    this.run = 0;
  }

  // what is chosen, and the times that go with it
  show() {
    this.#map();
    const c = this.ride.choices();
    const put = (sel, { name, at, of }) => {
      const b = $(sel);
      b.querySelector('b').textContent = name;
      b.querySelector('.pips').innerHTML = Array.from({ length: of }, (_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('');
    };
    put('#pick-course', c.course);
    $('#home-about').textContent = `${(this.track.length / 1000).toFixed(1)} กม. · ${c.course.about}`;
    put('#pick-mode', c.mode);
    put('#pick-light', c.light);
    put('#pick-ghost', c.ghost);
    const { car } = this.ride.kind;
    $('#start-note').textContent = c.real ? (car ? 'ฟิสิกส์จริง รถหมุนได้' : 'ฟิสิกส์จริง ล้มได้') : car ? 'คุมง่าย รถไม่หมุน' : 'คุมง่าย ไม่มีล้ม';
    $('#home-best').textContent = clock(c.best);
    const { target } = c;
    $('#home-target').textContent = clock(target);
    $('#home-track').dataset.own = c.best ? 'yes' : 'no';
    $('#home-track').dataset.won = c.best && c.best < target ? 'yes' : 'no';
    $('#home-goal').textContent = !c.best ? `ทำเวลาให้ต่ำกว่า ${clock(target)}` : c.best < target ? `เร็วกว่ารถเดิม ${(target - c.best).toFixed(2)} วิ` : `ตามรถเดิมอีก ${(c.best - target).toFixed(2)} วิ`;
    const { on, items } = this.kit();
    $('#menu-kit small').textContent = on.size ? `ใส่แล้ว ${on.size} ชิ้น` : `มี ${items.length} ชิ้น`;
  }

  // the bike's figures, next to those of the stock one
  figures(now, stock) {
    const { car } = this.ride.kind;
    $('#home-bars dl').innerHTML = BARS.map(({ key, name, unit, digits, scale, cars, better }) => {
      const [a, b] = car ? cars : scale;
      const part = (v) => Math.min(1, Math.max(0.04, (v - a) / (b - a)));
      const d = +(now[key] - stock[key]).toFixed(Math.max(1, digits));
      const text = d ? `<em class="${d * better > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(Math.max(1, digits))}</em>` : '';
      return `<div><dt>${name}</dt><dd>${text}${now[key].toFixed(digits)}<small>${unit}</small></dd><i style="--now:${part(now[key]).toFixed(3)};--was:${part(stock[key]).toFixed(3)}"></i></div>`;
    }).join('');
  }

  // on the way into the ride: what the loading screen says
  leave(race) {
    this.#map();
    const c = this.ride.choices();
    const on = race ? race.room.riders.filter((r) => r.in) : [];
    const bots = on.filter((r) => r.bot).length;
    const others = [on.length - bots > 1 && `เพื่อน ${on.length - bots - 1} คน`, bots && `คอม ${bots} คัน`].filter(Boolean).join('และ');
    const who = race ? (others ? `แข่งกับ${others}` : 'ซ้อมคนเดียว') : c.ghost.name === 'ไม่มี' ? 'ขี่คนเดียว' : `แข่งกับ${c.ghost.name}`;
    $('#load-about').textContent = `${c.course.name} · ${c.mode.name} · แสง${c.light.name} · ${who}`;
    const tips = TIPS.filter(([when, , who]) => when !== (c.real ? 'easy' : 'real') && who !== (this.ride.kind.car ? 'bike' : 'car'));
    this.tip = ((this.tip ?? Math.floor(Math.random() * tips.length)) + 1) % tips.length;
    $('#load-tip').textContent = tips[this.tip][1];
  }

  // a dot goes round the map
  update(dt) {
    const { track } = this.ride;
    this.run = (this.run + dt * 62) % track.length;
    const i = Math.floor(this.run / track.step) % track.n;
    if (i === this.was) return;
    this.was = i;
    this.dot.setAttribute('cx', track.x[i].toFixed(0));
    this.dot.setAttribute('cy', track.z[i].toFixed(0));
  }
}
