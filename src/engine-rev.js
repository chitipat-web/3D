// How the engine speeds up and slows down when nobody is riding: starter,
// first fire, idle, blips, rev limiter, switching off. No page or audio here.
import { BIKES } from './bikes.js';

const CUT = 150; // ignition off so far below the limit ...
const BACK = 550; // ... and on again here
const INERTIA = 0.0185; // the ZX-6R's crankshaft, clutch and gears in neutral, kg m2
// its torque; the others' engines are taken to pull in the same way, up to their own peak and limit
const TORQUE = [[0, 30], [1500, 42], [3000, 48], [6000, 58], [9000, 65], [11000, 70.8], [13500, 66], [16000, 52]];

function torque(rpm) {
  for (let i = 1; i < TORQUE.length; i++) {
    const [a, b] = [TORQUE[i - 1], TORQUE[i]];
    if (rpm <= b[0]) return a[1] + ((b[1] - a[1]) * (rpm - a[0])) / (b[0] - a[0]);
  }
  return 45;
}

export class RevModel {
  constructor(bike = BIKES.zx6r) {
    this.bike = bike;
    this.high = 16000 / bike.limit;
    this.pull = Math.max(...bike.torque.map(([, nm]) => nm)) / 70.8;
    this.inertia = (INERTIA * bike.cc) / 636;
    this.heavy = bike.car ? 4 : 1; // friction, and what holds it at idle
    this.rpm = 0;
    this.throttle = 0; // where the hand is, 0..1
    this.state = 'off'; // off, crank, run
    this.time = 0; // seconds in this state
    this.limit = false;
  }

  start() {
    this.state = 'crank';
    this.time = 0;
    this.throttle = 0;
    this.limit = false;
  }

  stop() {
    this.state = 'off';
    this.time = 0;
  }

  // hand: wanted throttle 0..1. Returns what the sound model needs.
  update(dt, hand = 0) {
    for (let left = Math.min(dt, 0.25); left > 0; left -= 0.004) this.#step(Math.min(left, 0.004), hand);
    const run = this.state === 'run';
    return {
      rpm: this.rpm,
      throttle: run ? this.throttle : 0,
      spark: run && !this.limit ? 1 : 0,
      // the injectors rest while the bike slows the engine
      fuel: run && !(this.throttle < 0.015 && this.rpm > 6500) ? 1 : 0,
      starter: this.state === 'crank' ? 1 : 0,
    };
  }

  #step(dt, hand) {
    this.time += dt;
    if (this.state === 'crank') {
      this.rpm += (285 - this.rpm) * Math.min(1, dt * 14);
      if (this.time > 0.85) {
        this.state = 'run';
        this.time = 0;
      }
      return;
    }
    const run = this.state === 'run';
    // a hand takes a moment to turn the grip
    const step = dt * (hand > this.throttle ? 9 : 12);
    this.throttle += Math.max(-step, Math.min(step, (run ? hand : 0) - this.throttle));
    const w = this.rpm;
    const { idle: slow, limit } = this.bike;
    let T = -(2.2 + 0.00095 * w + (w > 700 ? 3.2 * (1 - this.throttle) : 0)) * this.heavy;
    if (run) {
      if (w > limit - CUT) this.limit = true;
      else if (w < limit - BACK) this.limit = false;
      if (!this.limit) T += torque(w * this.high) * this.pull * this.throttle ** 0.75;
      // idle control, with a flare after the first fire
      const idle = slow + 700 * Math.exp(-this.time / 0.9);
      if (this.throttle < 0.05 && w < idle + 150) T += Math.max(-2, Math.min(11, 5.6 + (idle - w) * 0.022)) * this.heavy;
    }
    this.rpm = Math.max(0, w + ((T / this.inertia) * dt * 60) / (2 * Math.PI));
    if (!run && this.rpm < 90) this.rpm = 0;
  }
}
