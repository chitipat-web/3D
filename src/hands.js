// The thumbs on the screen: a pad or two buttons to steer, brake and throttle.
// Each finger is followed by itself, from wherever near a button it comes down
// until it is lifted; one that slides from the brake to the throttle takes the
// throttle. What the fingers say reaches the bike without jumps.
import { settings } from './settings.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const REACH = 62; // CSS pixels from the middle to full steering
const STILL = 3; // that a resting thumb may roll without steering

export class Hands {
  // real(): in the realistic mode; used(): a finger came down or moved
  constructor({ pad, knob, pedals, gas, brake, real, used }) {
    Object.assign(this, { pad, knob, pedals, real, used });
    this.on = [['throttle', gas], ['brake', brake]];
    this.fingers = new Map(); // pointer id -> { what: 'steer' or 'pedal', ... }
    this.to = { throttle: 0, brake: 0, steer: 0 }; // what the fingers say
    this.throttle = this.brake = this.steer = 0; // what reaches the bike
    this.dir = 0; // with two buttons: -1, 0, 1
    for (const [el, what] of [[pad, 'steer'], [pedals, 'pedal']]) {
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {} // lifted already
        const f = { what, x: e.clientX, y: e.clientY };
        if (what === 'steer') f.base = this.#base(e.clientX);
        this.fingers.set(e.pointerId, f);
        this.#read();
      });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    window.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX;
      f.y = e.clientY;
      this.#read();
    });
    const up = (e) => this.fingers.delete(e.pointerId) && this.#read();
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, up, true);
    // a phone does not always say that a finger was lifted, while a call comes
    // in for one: with none left on the glass, none is on a button
    for (const ev of ['touchend', 'touchcancel']) window.addEventListener(ev, (e) => !e.touches.length && this.fingers.size && setTimeout(() => this.drop()), true);
  }

  // Where the middle is for a finger that comes down at x. Near the middle of the
  // pad: right there. Farther out it steers at once, but only half way.
  #base(x) {
    const r = this.pad.getBoundingClientRect();
    const reach = this.#reach();
    const off = x - (r.left + r.width / 2);
    return x - (Math.abs(off) < reach * 0.4 ? 0 : clamp(off, -reach * 0.55, reach * 0.55));
  }

  #reach() {
    return (REACH * settings.size) / settings.turn;
  }

  // the pedal under a finger, or the nearest; the one it is on already holds it a little
  #pedal(f) {
    let best = null;
    let least = Infinity;
    for (const [name, el] of this.on) {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - f.x, 0, f.x - r.right), Math.max(r.top - f.y, 0, f.y - r.bottom) * 0.5) + (f.name && f.name !== name ? 7 : 0);
      if (d < least) [best, least, f.press] = [name, d, (r.bottom - f.y) / r.height];
    }
    f.name = best;
    return best;
  }

  #read() {
    const to = { throttle: 0, brake: 0, steer: 0 };
    let dir = 0;
    let knob = 0;
    const r = this.pad.getBoundingClientRect();
    for (const f of this.fingers.values()) {
      if (f.what === 'steer') {
        if (settings.steer === 'keys') {
          dir = f.x < r.left + r.width / 2 ? -1 : 1;
          continue;
        }
        const reach = this.#reach();
        // past full steering the middle comes along, so that turning back works at once
        f.base = clamp(f.base, f.x - reach, f.x + reach);
        const off = f.x - f.base;
        const s = (Math.sign(off) * Math.max(0, Math.abs(off) - STILL)) / (reach - STILL);
        knob = s;
        to.steer = Math.sign(s) * Math.abs(s) ** 1.3;
      } else {
        const name = this.#pedal(f);
        // the higher up the pedal, the harder; the upper part is all of it
        to[name] = Math.max(to[name], this.real() && settings.gas === 'feel' ? clamp(0.3 + (0.7 * f.press) / 0.6, 0.3, 1) : 1);
      }
    }
    this.to = to;
    this.dir = dir;
    if (this.fingers.size) this.used();
    this.knob.style.transform = `translate(calc(-50% + ${(knob * 52).toFixed(1)}px), -50%)`;
    this.pad.dataset.dir = dir || '';
    for (const [name, el] of this.on) {
      el.classList.toggle('held', to[name] > 0);
      if (to[name]) el.style.setProperty('--press', to[name].toFixed(2));
    }
  }

  get any() {
    return this.fingers.size > 0;
  }

  // once a frame
  update(dt) {
    const real = this.real();
    for (const k of ['throttle', 'brake']) {
      const by = this.to[k] - this[k];
      this[k] = real ? this[k] + clamp(by, -12 * dt, 7 * dt) : this.to[k];
    }
    // fingers tremble, and are told of in whole pixels
    this.steer += (this.to.steer - this.steer) * (1 - Math.exp(-dt / 0.035));
    if (Math.abs(this.steer) < 0.001 && !this.to.steer) this.steer = 0;
  }

  // nothing is held any more
  drop() {
    this.fingers.clear();
    this.throttle = this.brake = this.steer = 0;
    this.#read();
  }
}
