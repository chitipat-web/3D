// Keeps the ride smooth: watches how long each frame takes, and gives up
// sharpness as soon as they come late, a step at a time. When there is time to
// spare again it goes back up, more and more carefully if that did not hold.
import { SIXTY, QUICK } from './beat.js';
const LATE = 1.17; // times what a frame should take: under about 51 a second, or 103
const EASY = 1.056;

// The steps for a screen, sharpest first: { ratio: pixels per CSS pixel, glow, fast }.
// fast: the upper steps once more in front, there to be drawn 120 times a second.
export function ladder({ width, height, dpr, small, fast = false }) {
  const most = small ? 1.1e6 : 3.4e6; // pixels in a frame
  const top = Math.min(dpr, small ? 1.6 : 2, Math.max(0.8, Math.sqrt(most / (width * height))));
  const list = small ? [] : [{ ratio: top, glow: true }];
  for (const k of [1, 0.84, 0.7, 0.58, 0.48]) {
    const ratio = top * k;
    if (k < 1 && ratio < (small ? 0.62 : 0.5)) break;
    list.push({ ratio, glow: false });
  }
  if (fast) list.unshift(...list.filter((s) => s.ratio > top * 0.69).map((s) => ({ ...s, fast: true })));
  return list;
}

export class Pace {
  // apply(step): use this step from now on
  constructor(steps, { start = 0, mode = 'auto', apply }) {
    this.apply = apply;
    this.fps = 0; // over the last second
    this.best = QUICK; // ms a frame on the fast steps
    this.span = 0;
    this.count = 0;
    this.load(steps, start, mode);
  }

  load(steps, start = this.at, mode = this.mode) {
    this.steps = steps;
    this.mode = mode;
    const last = steps.length - 1;
    this.quick = steps.filter((s) => s.fast).length;
    // sharp stays at the top; smooth keeps to the lower half, or to the fast steps' last
    this.top = mode === 'smooth' ? (this.quick ? this.quick - 1 : Math.max(1, Math.floor(last / 2))) : 0;
    this.hold = 5; // seconds of ease before trying a sharper step
    this.ease = 0;
    this.stuck = 0;
    this.#go(mode === 'sharp' ? 0 : Math.min(last, Math.max(this.top, start)));
  }

  #go(at) {
    this.was = this.at;
    this.at = at;
    this.skip = 0.35; // the change itself takes a moment
    this.list = [];
    this.since = 0;
    this.apply(this.steps[at]);
  }

  get fast() {
    return !!this.steps[this.at].fast;
  }

  // Sharp has only the full picture, 120 times a second or else 60 times.
  #below(n) {
    if (this.mode === 'sharp') return this.at < this.quick ? this.quick : this.at;
    return Math.min(this.steps.length - 1, this.at + n);
  }

  // dt: seconds since the last frame
  frame(dt) {
    if (!(dt > 0)) return;
    // One long wait: was out of sight, or a hiccup. One after another: this slow.
    const long = dt > 0.4;
    if (dt > 1.5 || (long && !this.long)) {
      this.long = dt <= 1.5;
      return;
    }
    this.long = long;
    this.span += dt;
    if (++this.count && this.span >= 1) {
      this.fps = this.count / this.span;
      this.span = this.count = 0;
    }
    if (this.mode === 'sharp' && !this.quick) return;
    if (this.skip > 0) {
      this.skip -= dt;
      return;
    }
    this.since += dt;
    this.stuck = Math.max(0, this.stuck - dt);
    this.list.push(dt * 1000);
    if (this.since < 0.6 || (this.list.length < 8 && this.since < 1.5)) return;
    const ms = this.list.reduce((s, x) => s + x) / this.list.length;
    this.since = 0;
    this.list = [];
    const aim = this.fast ? this.best : SIXTY;
    if (ms > aim * LATE) {
      this.ease = 0;
      // Came back late after a step up: wait longer before the next try.
      if (this.up && performance.now() - this.up < 8000) this.hold = Math.min(160, this.hold * 2);
      this.up = 0;
      // Some screens are held at 30 by a power saver, where fewer pixels gain
      // nothing: after two steps that made no difference, go back and stay.
      if (this.down && ms < 45 && ms > this.down.ms * 0.93) {
        if (++this.down.idle >= 2) {
          this.stuck = 30;
          const { from } = this.down;
          this.down = null;
          this.#go(from);
          return;
        }
      } else if (this.down) this.down = null;
      const to = this.#below(ms > aim * 1.92 ? 2 : 1);
      if (this.stuck || this.at === to) return;
      this.down ??= { ms, from: this.at, idle: 0 };
      this.#go(to);
    } else {
      this.down = null;
      this.ease = ms < aim * EASY ? this.ease + 0.6 : 0;
      if (this.ease > this.hold && this.at > this.top) {
        this.ease = 0;
        this.up = performance.now();
        this.#go(this.mode === 'sharp' ? 0 : this.at - 1);
      }
    }
  }
}
