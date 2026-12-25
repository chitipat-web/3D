// The beat the ride is drawn to: 60 pictures a second, 30 to spare a phone, or as
// many as the screen can show, up to 120.
//
// An iPhone calls a web page only 60 times a second, in every browser and in
// apps, also where its screen shows 120 (https://bugs.webkit.org/show_bug.cgi?id=294338).
// But a canvas that was handed over with transferControlToOffscreen goes to the
// screen without waiting for the next call. So there the page draws twice: once
// when it is called, and once more half way to the next call. That has its price:
// WebKit copies every such picture two or three times on its way to the screen
// (OffscreenCanvas::commitToPlaceholderCanvas), and the page waits meanwhile.
//
// The iPhone app has a better way. Both pictures are drawn when the page is called,
// one above the other in an ordinary canvas twice as tall as the screen, which goes
// there without being copied. The lower one is out of sight, until the app moves it
// up at the next beat of the screen (Turns in app/ios/ZX6R/PageController.swift).
const RATES = [144, 120, 90, 60, 30].map((n) => 1000 / n);
const nice = (ms) => RATES.find((r) => Math.abs(ms / r - 1) < 0.1) ?? ms; // some clocks tick in whole ms

export const SIXTY = 1000 / 60;
export const QUICK = 1000 / 120;

const ua = globalThis.navigator?.userAgent ?? '';
export const webkit = /AppleWebKit/.test(ua) && !/Chrome\//.test(ua);

// Can the canvas be handed over here, and drawn on afterwards?
export const canHandOver = () => webkit && typeof OffscreenCanvas === 'function' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;
function works() {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

// { view: what is on the page, paper: what is drawn on }
export function canvases(fast) {
  const view = document.createElement('canvas');
  let paper = view;
  try {
    if (fast && canHandOver() && works()) paper = view.transferControlToOffscreen();
  } catch (e) {
    console.warn('60 pictures a second:', e);
  }
  return { view, paper };
}

export class Beat {
  // draw(time in ms); pace(): 'quick', 'steady' for 60, 'slow' for 30, or 'free'
  // for whenever the browser calls. twice: the canvas was handed over, or, pair:
  // the app shows two pictures for each call, then draw(time, lower) tells which.
  // stuck(error): one picture after another has failed
  constructor({ draw, pace, twice, pair = false, stuck }) {
    Object.assign(this, { pace, twice: twice || pair, pair });
    let bad = 0;
    // A picture that fails must not be the last one: three.js asks for the next
    // call only once this one is through.
    this.draw = (t, low) => {
      try {
        draw(t, low);
        bad = 0;
      } catch (e) {
        if (++bad < 4) console.error(e);
        if (bad === 30) stuck(e);
      }
    };
    this.gap = Infinity; // ms between two calls, when nothing holds them up
    this.lately = SIXTY; // and as they come now
    this.gaps = [];
    this.last = 0;
    this.drawn = -Infinity;
    this.seen = 0; // when the last picture was meant to be seen
    this.over = 0; // ms not yet worked off, see even()
    this.ask = 0; // calls still to go without a second picture, see #measure()
    this.wait = this.patience = 1;
  }

  // the browser itself is quick
  get native() {
    return this.gap < 11.5;
  }

  // ms from one picture to the next at best
  get best() {
    const gap = Number.isFinite(this.gap) ? this.gap : SIXTY;
    return Math.max(QUICK, this.twice && !this.native ? gap / 2 : gap);
  }

  // Draws half way to the next call as well: for 120, or for 60 while a power
  // saver holds the calls at 30.
  half(pace = this.pace()) {
    return this.twice && !this.native && (pace === 'quick' || (pace === 'steady' && this.lately > 25));
  }

  // the browser calls
  call(t) {
    clearTimeout(this.timer);
    this.#measure(t - this.last);
    this.last = t;
    const pace = this.pace();
    // some calls are left out: every other one for 60 on a screen that shows 120
    const every = Math.floor((pace === 'slow' ? 2 * SIXTY : pace === 'steady' ? SIXTY : 0) / this.lately + 0.2);
    if (every > 1 && t - this.drawn < (every - 0.3) * this.lately) return;
    this.drawn = t;
    if (this.pair && this.half(pace)) {
      if (this.ask > 0) {
        this.ask--;
        this.draw(t, null); // both alike
        return;
      }
      this.draw(t, false);
      this.draw(t + this.lately / 2, true);
      return;
    }
    this.draw(t);
    if (!this.half(pace)) return;
    if (this.ask > 0) return void this.ask--;
    const gap = this.lately;
    const at = t + gap / 2;
    this.timer = setTimeout(() => {
      // too late: the next call is about to come
      if (performance.now() < t + gap * 0.95) this.draw(at);
    }, Math.max(0, at - performance.now()));
  }

  // Seconds from the last picture to this one, meant to be seen at t. The times
  // that browsers give are off by up to a millisecond, more when a call comes
  // late, and what moves by such steps trembles. Pictures are seen at whole
  // beats: counts those, and works off slowly what is left over.
  even(t) {
    const gap = t - this.seen;
    this.seen = t;
    const beat = this.half() ? this.lately / 2 : this.lately;
    const steps = Math.max(1, Math.round(gap / beat)) * beat;
    this.over += gap - steps;
    if (!(gap > 0 && gap < 250) || Math.abs(this.over) > beat * 0.6) {
      this.over = 0;
      return gap / 1000;
    }
    const some = this.over * 0.06;
    this.over -= some;
    return (steps + some) / 1000;
  }

  #measure(gap) {
    if (!(gap > 2 && gap < 60)) return;
    if (this.asked && gap < this.gap * 1.25) { // yes: it was our own doing
      this.asked = false;
      this.ask = 0;
      this.lately = this.gap;
      this.gaps = [];
      return;
    }
    this.gaps.push(gap);
    if (this.gaps.length < 40) return;
    const mean = this.gaps.reduce((s, x) => s + x) / this.gaps.length;
    this.gaps.sort((a, b) => a - b);
    this.lately = nice(this.gaps[10]);
    // A busy iPhone calls late, and then the next time all the sooner: 22 ms, 11,
    // 22, 11. That is still 60 a second, unless all of them together are quicker.
    if (webkit && this.lately < 15 && mean > 13) this.lately = SIXTY;
    // Where calls come with the beat of the screen, a few close together tell
    // how quick it is, however long the pictures between take. An iPhone's do not.
    this.gap = Math.min(this.gap, webkit ? this.lately : nice(this.gaps[3]));
    this.gaps = [];
    // Calls that come half as often as they could: a power saver, or our own second
    // picture, which half way to a call that late holds up the one before it. That
    // would go on for ever, so leave the second one out now and then, and see.
    this.asked = false;
    if (this.lately < this.gap * 1.5) this.wait = this.patience = 1;
    else if (--this.wait <= 0) {
      this.ask = 3;
      this.asked = true;
      this.wait = this.patience = Math.min(32, this.patience * 2);
    }
  }
}
