// The thumbs on the screen: a pad or two buttons to steer, brake and throttle.
// Each finger is followed by itself, from wherever near a button it comes down
// until it is lifted; one that slides from the brake to the throttle takes the
// throttle. Putting the thumb on the pad does not steer yet: what counts is how
// far it slides from there.
//
// Fingers are heard as touches, a mouse or a pen as pointers: an iPhone tells of
// touches in thirds of a pixel and of pointers in whole ones, and with every
// touch it names all fingers on the glass, so that none is lost or stays held.
import { settings } from './settings.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const REACH = 88; // CSS pixels from where the thumb came down to full steering
const STILL = 2; // that a resting thumb may roll without steering
const EDGE = 8; // from the edge of the screen: as far out as a thumb gets
const SOFT = [0.2, 0.45, 0.65]; // for settings.fine: how much of the steering is kept for the last of the way
const TRAVEL = 110; // CSS pixels from nothing to all of a pedal
const SPARE = 9; // that a thumb may slip back before a full pedal eases
const LEAST = 0.05; // of a pedal with a finger on it

// How much of the way to a finger is made up in dt, with `gap` pixels to go: it
// rests under one that trembles, and is right behind one that moves.
const follow = (gap, dt) => 1 - Math.exp(-2 * Math.PI * (2.5 + 3 * Math.abs(gap)) * dt);

export class Hands {
  // real(): in the realistic mode; used(): a finger came down or moved
  constructor({ pad, knob, pedals, gas, brake, real, used }) {
    Object.assign(this, { pad, knob, pedals, real, used });
    this.on = [['throttle', gas], ['brake', brake]];
    this.fingers = new Map(); // id -> { what: 'steer' or 'pedal', x, y, ... }
    this.to = { throttle: 0, brake: 0, slid: 0 }; // what the fingers say
    this.throttle = this.brake = 0; // what reaches the bike
    this.slid = 0; // of the way to full steering, -1..1
    this.steer = 0; // and what that gives
    this.dir = 0; // with two buttons: -1, 0, 1
    this.touched = false; // this browser tells of touches
    this.drawn = {};
    const areas = [[pad, 'steer'], [pedals, 'pedal']];
    for (const [el, what] of areas) {
      el.addEventListener('pointerdown', (e) => {
        const touch = e.pointerType === 'touch';
        if (e.button > 0 || (touch && this.touched)) return;
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {} // lifted already
        this.#down(e.pointerId, what, e, touch);
      });
      el.addEventListener('touchstart', (e) => {
        if (e.cancelable) e.preventDefault(); // or an iPhone brings up its glass for picking text
        if (!this.touched) for (const [id, f] of this.fingers) if (f.touch) this.fingers.delete(id); // the same finger
        this.touched = true;
        for (const t of e.changedTouches ?? []) this.#down('t' + t.identifier, what, t);
      }, { passive: false });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    window.addEventListener('pointermove', (e) => this.fingers.has(e.pointerId) && this.#move(e.pointerId, e));
    const up = (e) => this.fingers.delete(e.pointerId) && this.#read();
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, up, true);
    window.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches ?? []) {
        const id = 't' + t.identifier;
        if (this.fingers.has(id)) this.#move(id, t);
        // still there after the screen was taken away for a moment: it goes on from here
        else if (this.touched) for (const [el, what] of areas) if (el.contains(t.target)) this.#down(id, what, t);
      }
    }, { capture: true, passive: true });
    // whoever is not on the glass any more is on no button either: a phone does
    // not always say so, as when a call comes in
    for (const ev of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(ev, (e) => {
      if (!e.touches) return;
      const here = new Set([...e.touches].map((t) => 't' + t.identifier));
      let gone = false;
      for (const [id, f] of this.fingers) if (typeof id === 'string' ? !here.has(id) : f.touch && !here.size) gone = this.fingers.delete(id);
      if (gone) this.#read();
    }, { capture: true, passive: true });
  }

  #down(id, what, { clientX: x, clientY: y }, touch = false) {
    // where the buttons are; they stay there while a finger is on them
    const r = this.pad.getBoundingClientRect();
    this.middle = r.left + r.width / 2;
    this.boxes = this.on.map(([name, el]) => [name, el.getBoundingClientRect()]);
    const f = { what, x, y, touch, off: 0, name: null, press: 0 };
    if (what === 'pedal') this.#pedal(f);
    this.fingers.set(id, f);
    this.#read();
  }

  // Past full steering or a full pedal nothing is counted, so that going back
  // works at once from wherever the thumb is.
  #move(id, { clientX: x, clientY: y }) {
    const f = this.fingers.get(id);
    const [dx, dy] = [x - f.x, y - f.y];
    f.x = x;
    f.y = y;
    if (f.what === 'steer') {
      const base = x - f.off - dx; // where it steers straight on
      f.left = this.#room(base - EDGE);
      f.right = this.#room(window.innerWidth - EDGE - base);
      f.off = clamp(f.off + dx, -f.left, f.right);
    } else {
      f.press = clamp(f.press - dy / (TRAVEL * settings.size), LEAST, this.#full());
      this.#pedal(f);
    }
    this.#read();
  }

  // how far to full steering; less beside the edge of the screen
  #room(most) {
    const reach = (REACH * settings.size) / settings.turn;
    return clamp(most, reach * 0.4, reach);
  }

  #full() {
    return 1 + SPARE / (TRAVEL * settings.size);
  }

  // the pedal under a finger, or the nearest; the one it is on already holds it a little
  #pedal(f) {
    let best = null;
    let least = Infinity;
    let high = 0;
    for (const [name, r] of this.boxes) {
      const d = Math.hypot(Math.max(r.left - f.x, 0, f.x - r.right), Math.max(r.top - f.y, 0, f.y - r.bottom) * 0.5) + (f.name && f.name !== name ? 7 : 0);
      if (d < least) [best, least, high] = [name, d, (r.bottom - f.y) / r.height];
    }
    if (best === f.name) return;
    f.name = best;
    // The higher up it comes down, the harder; from there on it is how far it
    // slides, up or down. Who rides the easy way starts with all of it.
    f.press = this.real() ? clamp(0.3 + (0.7 * high) / 0.6, 0.3, this.#full()) : this.#full();
  }

  #read() {
    const to = { throttle: 0, brake: 0, slid: 0 };
    let dir = 0;
    for (const f of this.fingers.values()) {
      if (f.what === 'pedal') to[f.name] = Math.max(to[f.name], settings.gas === 'feel' ? Math.min(1, f.press) : 1);
      else if (settings.steer === 'keys') dir = f.x < this.middle ? -1 : 1;
      else to.slid = (Math.sign(f.off) * Math.max(0, Math.abs(f.off) - STILL)) / ((f.off < 0 ? f.left : f.right) - STILL || 1);
    }
    this.to = to;
    this.dir = dir;
    if (this.fingers.size) this.used();
  }

  // what is seen of it, and only what has changed
  #draw() {
    const { drawn } = this;
    const put = (key, v, f) => {
      if (drawn[key] === v) return;
      drawn[key] = v;
      f(v);
    };
    put('knob', (this.to.slid * 52).toFixed(1), (v) => { this.knob.style.transform = `translate(calc(-50% + ${v}px), -50%)`; });
    put('dir', this.dir || '', (v) => { this.pad.dataset.dir = v; });
    for (const [name, el] of this.on) {
      const v = this.to[name];
      put(name + ' held', v > 0, (on) => el.classList.toggle('held', on));
      if (v) put(name, v.toFixed(2), (s) => el.style.setProperty('--press', s));
    }
  }

  get any() {
    return this.fingers.size > 0;
  }

  // once a frame
  update(dt) {
    const pixels = { throttle: TRAVEL * settings.size, brake: TRAVEL * settings.size, slid: this.#room(Infinity) };
    for (const k in pixels) {
      const by = this.to[k] - this[k];
      this[k] = Math.abs(by) < 1e-4 ? this.to[k] : this[k] + by * follow(by * pixels[k], dt);
    }
    // finer round the middle than far out
    const soft = SOFT[settings.fine];
    this.steer = (1 - soft) * this.slid + soft * this.slid ** 3;
    this.#draw();
  }

  // nothing is held any more
  drop() {
    this.fingers.clear();
    this.#read();
    this.throttle = this.brake = this.slid = this.steer = 0;
    this.#draw();
  }
}
