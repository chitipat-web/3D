// Keeps the frames even: watches how long each one takes, and as soon as they
// come late gives up first what is only trimming (reflections), then some
// sharpness. When there is time to spare again it goes back up, a little at a
// time, and more and more carefully if that did not hold.
import { SIXTY, QUICK } from './beat.js';
const LATE = 1.17; // times what a frame should take: under about 51 a second, or 103
const EASY = 1.056;
const STEP = 0.93; // from one share of the pixels to the next, along an edge
const NEAR = 1.3; // who asks for 120 gets what the phone can do down to 92
const GRACE = 3; // seconds before 120 is given up: the first pictures of a ride cost the most
const AGAIN = 20; // seconds of 60 before 120 is tried once more
const WAITS = [3, 2, 1.4, 1]; // seconds of ease before each step up, as long as they all hold
const PATIENT = 3; // half seconds in a row that are too slow, before 120 is given up
const IDLE = 0.6; // of a picture's time: a card that needs less is not what holds it up
const LEAST = { 120: 0.55, auto: 0.66 }; // of the sharpness there could be, before 120 is given up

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
  // apply({ share, lean, fast }): draw like this from now on; lean: without trimming
  // rate: 30, 60 or 120, or 'auto' for 120 while that comes easily
  // settled(slow): it was too slow for 120, or tries again
  constructor(steps, { share = 1, rate = 60, apply, settled = () => {} }) {
    this.apply = apply;
    this.settled = settled;
    this.fps = 0; // over the last second
    this.best = QUICK; // ms a frame at 120
    this.card = 0; // ms a frame that the graphics card needs, where that is known
    this.span = 0;
    this.count = 0;
    this.load(steps, { share, rate });
  }

  load(steps, { share = this.share, rate = this.rate, lean = this.lean } = {}) {
    this.steps = steps;
    // the first of them with everything, then all of them without the trimming
    this.rungs = [{ share: steps[0], lean: false }, ...steps.map((s) => ({ share: s, lean: true }))];
    this.top = 0;
    this.rate = rate;
    this.fast = rate === 120 || rate === 'auto';
    this.grace = this.fast ? GRACE : 0;
    this.tries = this.fast ? 1 : 0; // that are left
    this.calm = 0;
    this.hold = 0; // seconds of ease before trying a sharper step, once one did not last
    this.climbs = 0; // steps up that did
    this.late = 0; // times in a row that it was far too slow for 120
    this.ease = 0;
    this.stuck = 0;
    this.down = null;
    this.up = 0;
    let at = this.rungs.findIndex((r) => r.share <= share + 0.001 && (r.lean || !lean));
    if (at < 0) at = steps.length;
    this.#go(at);
  }

  get share() {
    return this.rungs?.[this.at].share ?? 1;
  }

  get lean() {
    return this.rungs?.[this.at].lean ?? false;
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
    this.apply({ ...this.rungs[at], fast: this.fast });
  }

  // Not quick enough for 120: evenly 60 instead. A rate that goes up and down is
  // worse than either, so 120 has one more try only.
  #settle() {
    if (this.grace > 0) {
      this.stuck = this.grace;
      return;
    }
    if (this.rate === 120 && this.tries && ++this.late < PATIENT) return; // a hiccup in a busy corner is no reason
    this.steady();
  }

  // no more than 60 from now on: too slow, or the screen shows no more
  steady() {
    if (!this.fast) return;
    this.fast = false;
    this.calm = 0;
    this.down = null;
    this.top = 0;
    this.#go(0);
    this.settled(true);
  }

  #again() {
    this.tries--;
    this.fast = true;
    const some = this.card > 0 && this.card < this.best * IDLE ? 1 : this.rungs.findIndex((r) => r.lean && r.share <= this.steps[0] * 0.8);
    this.#go(some < 0 ? 1 : some);
    this.settled(false);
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
    this.grace = Math.max(0, this.grace - dt);
    this.stuck = Math.max(0, this.stuck - dt);
    this.list.push(dt * 1000);
    if (this.since < 0.5 || (this.list.length < 8 && this.since < 1.5)) return;
    const ms = this.list.reduce((s, x) => s + x) / this.list.length;
    const { aim } = this;
    const last = this.rungs.length - 1;
    this.list = [];
    if (ms > aim * LATE) {
      this.since = 0;
      this.ease = 0;
      // Came back late after a step up: wait longer before the next try.
      if (this.up && performance.now() - this.up < 8000) {
        this.hold = Math.min(240, (this.hold || 3) * 2.5);
        if (this.at === 0) this.top = 1; // reflections that come and go are worse than none
      }
      this.up = this.climbs = 0;
      // 120 was asked for, and this is not far from it
      const near = this.rate === 120 && ms < aim * NEAR;
      if (near) this.late = 0;
      // Some screens are held at 30 by a power saver, where fewer pixels gain
      // nothing: after two steps that made no difference, go back and stay.
      if (this.down && ms < 45 && ms > this.down.ms * 0.93) {
        if (++this.down.idle >= 2) {
          const { from } = this.down;
          this.down = null;
          if (this.fast && !near) return this.#settle();
          this.stuck = 30;
          return this.#go(from);
        }
      } else if (this.down) this.down = null;
      if (this.stuck) return;
      let to = Math.min(last, this.at + (ms > aim * 2.4 ? 6 : ms > aim * 1.5 ? 3 : 2));
      // the card has time to spare: fewer pixels would only look worse
      if (this.card > 0 && this.card < aim * IDLE) to = Math.max(1, this.at);
      // 120 only as long as the picture stays about as sharp as it could be
      if (this.fast) {
        const least = this.steps[0] * LEAST[this.rate];
        if (near) while (to > this.at && this.rungs[to].share < least) to--;
        else if (to === this.at || this.rungs[to].share < least) return this.#settle();
      }
      if (this.at === to) return;
      this.down ??= { ms, from: this.at, idle: 0 };
      this.#go(to);
    } else {
      this.down = null;
      this.late = 0;
      this.ease = ms < aim * EASY ? this.ease + this.since : 0;
      this.calm += this.since;
      this.since = 0;
      if (!this.fast && this.tries && this.calm > AGAIN && this.at < 2) return this.#again();
      if (this.ease > (this.hold || WAITS[Math.min(this.climbs, WAITS.length - 1)]) && this.at > this.top) {
        this.ease = 0;
        this.climbs++;
        this.up = performance.now();
        this.#go(this.at - 1);
      }
    }
  }
}
