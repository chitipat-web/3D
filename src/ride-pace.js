// Keeps the frames even: watches how long each one takes, and gives up some
// sharpness as soon as they come late. When there is time to spare again it goes
// back up, a little at a time, and more and more carefully if that did not hold.
import { SIXTY, QUICK } from './beat.js';
const LATE = 1.17; // times what a frame should take: under about 51 a second, or 103
const EASY = 1.056;
const STEP = 0.93; // from one share of the pixels to the next, along an edge

// The shares of the screen's own pixels to choose from, sharpest first.
// sharp: 'auto', or the share asked for; hold: may go lower when it cannot keep up
export function ladder({ width, height, dpr, small, sharp = 'auto', hold = true }) {
  const all = width * height * dpr * dpr;
  const most = Math.sqrt((sharp === 'auto' ? (small ? 3.4e6 : 5.2e6) : 9.5e6) / all);
  const top = Math.min(1, sharp === 'auto' ? 1 : sharp, most);
  if (!hold) return [top];
  const low = sharp === 'auto' ? Math.max(0.24, Math.sqrt(0.15e6 / all)) : Math.max(0.5, top * 0.6);
  const list = [top];
  while (list.at(-1) * STEP > low) list.push(list.at(-1) * STEP);
  return list;
}

export class Pace {
  // apply({ share, fast }): draw like this from now on
  // rate: 30, 60 or 120, or 'auto' for 120 while that comes easily
  constructor(steps, { share = 1, rate = 60, apply }) {
    this.apply = apply;
    this.fps = 0; // over the last second
    this.best = QUICK; // ms a frame at 120
    this.span = 0;
    this.count = 0;
    this.load(steps, { share, rate });
  }

  load(steps, { share = this.share, rate = this.rate } = {}) {
    this.steps = steps;
    this.rate = rate;
    this.fast = rate === 120 || rate === 'auto';
    this.hold = 3; // seconds of ease before trying a sharper step
    this.ease = 0;
    this.stuck = 0;
    this.down = null;
    this.up = 0;
    let at = steps.findIndex((s) => s <= share + 0.001);
    if (at < 0) at = steps.length - 1;
    this.#go(at);
  }

  get share() {
    return this.steps?.[this.at] ?? 1;
  }

  // ms from one picture to the next, as it should be
  get aim() {
    return this.fast ? this.best : this.rate === 30 ? 2 * SIXTY : SIXTY;
  }

  #go(at) {
    this.at = at;
    this.skip = 0.25; // the pictures that are under way
    this.list = [];
    this.since = 0;
    this.apply({ share: this.steps[at], fast: this.fast });
  }

  // Not quick enough for 120: evenly 60 instead, and that is the end of it. A
  // rate that goes up and down is worse than either.
  #settle() {
    this.fast = false;
    this.down = null;
    this.#go(0);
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
    if (this.skip > 0) {
      this.skip -= dt;
      return;
    }
    this.since += dt;
    this.stuck = Math.max(0, this.stuck - dt);
    this.list.push(dt * 1000);
    if (this.since < 0.5 || (this.list.length < 8 && this.since < 1.5)) return;
    const ms = this.list.reduce((s, x) => s + x) / this.list.length;
    const { aim } = this;
    const last = this.steps.length - 1;
    this.list = [];
    if (ms > aim * LATE) {
      this.since = 0;
      this.ease = 0;
      // Came back late after a step up: wait longer before the next try.
      if (this.up && performance.now() - this.up < 8000) this.hold = Math.min(240, this.hold * 2.5);
      this.up = 0;
      // Some screens are held at 30 by a power saver, where fewer pixels gain
      // nothing: after two steps that made no difference, go back and stay.
      if (this.down && ms < 45 && ms > this.down.ms * 0.93) {
        if (++this.down.idle >= 2) {
          const { from } = this.down;
          this.down = null;
          if (this.fast) return this.#settle();
          this.stuck = 30;
          return this.#go(from);
        }
      } else if (this.down) this.down = null;
      if (this.stuck) return;
      const to = Math.min(last, this.at + (ms > aim * 2.4 ? 6 : ms > aim * 1.5 ? 3 : 2));
      // 120 only as long as the picture stays about as sharp as it could be
      if (this.fast && (to === this.at || this.steps[to] < this.steps[0] * (this.rate === 120 ? 0.6 : 0.78))) return this.#settle();
      if (this.at === to) return;
      this.down ??= { ms, from: this.at, idle: 0 };
      this.#go(to);
    } else {
      this.down = null;
      this.ease = ms < aim * EASY ? this.ease + this.since : 0;
      this.since = 0;
      if (this.ease > this.hold && this.at > 0) {
        this.ease = 0;
        this.up = performance.now();
        this.#go(this.at - 1);
      }
    }
  }
}
