// The beat the ride is drawn to: 60 pictures a second, or as many as the screen
// can show, up to 120.
//
// An iPhone calls a web page only 60 times a second, in every browser and in
// apps, also where its screen shows 120 (https://bugs.webkit.org/show_bug.cgi?id=294338).
// But a canvas that was handed over with transferControlToOffscreen goes to the
// screen without waiting for the next call. So there the page draws twice: once
// when it is called, and once more half way to the next call.
const FAST = 'zx6r-fast'; // key of the saved choice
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

let now = null; // for a page that may not keep anything
// as chosen, or else where the phone app knows of a quick screen; null: not known
export function chosen(screen = 0) {
  let saved = now;
  try {
    saved = localStorage.getItem(FAST) ?? now;
  } catch {}
  return saved === null ? (screen >= 90 ? true : null) : saved === '1';
}
// true when it is also kept for the next time
export function choose(on) {
  now = on ? '1' : '0';
  try {
    localStorage.setItem(FAST, now);
    return localStorage.getItem(FAST) !== null;
  } catch {
    return false;
  }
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
  // draw(time in ms); pace(): 'quick', 'steady' for 60, or 'free' for whenever
  // the browser calls. twice: the canvas was handed over
  constructor({ draw, pace, twice }) {
    Object.assign(this, { draw, pace, twice });
    this.gap = Infinity; // ms between two calls, when nothing holds them up
    this.lately = SIXTY; // and as they come now
    this.gaps = [];
    this.last = 0;
    this.passed = 0;
    this.seen = 0; // when the last picture was meant to be seen
    this.over = 0; // ms not yet worked off, see even()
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

  // the browser calls
  call(t) {
    clearTimeout(this.timer);
    this.#measure(t - this.last);
    this.last = t;
    const pace = this.pace();
    if (this.native && pace === 'steady' && ++this.passed < Math.round(SIXTY / this.gap)) return;
    this.passed = 0;
    this.draw(t);
    if (!this.twice || this.native || pace !== 'quick') return;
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
    const beat = this.twice && !this.native && this.pace() === 'quick' ? this.lately / 2 : this.lately;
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
    this.gaps.push(gap);
    if (this.gaps.length < 40) return;
    this.gaps.sort((a, b) => a - b);
    this.lately = nice(this.gaps[10]);
    this.gap = Math.min(this.gap, this.lately);
    this.gaps = [];
  }
}
