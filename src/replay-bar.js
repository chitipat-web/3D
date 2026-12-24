// The controls of a replay: play, a timeline to drag along, speed and camera.
// They fade away while the replay plays and nobody touches anything.
const $ = (sel) => document.querySelector(sel);
const RATES = [1, 0.5, 0.25];
const RATE_NAMES = { 1: '1×', 0.5: '½×', 0.25: '¼×' };
const QUIET = 3.5; // seconds until they fade
const SKIP = 3; // seconds, with the arrow keys
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class ReplayBar {
  constructor(ride, canvas) {
    this.ride = ride;
    this.el = $('#film');
    this.at = $('#film-at');
    this.idle = 0;
    const on = (sel, f) => $(sel).addEventListener('click', (e) => {
      f();
      this.idle = 0;
      e.currentTarget.blur(); // so that Space plays and pauses
    });
    on('#film-play', () => this.toggle());
    on('#film-rate', () => this.rate());
    on('#film-cam', () => ride.nextView());
    on('#film-close', () => ride.unwatch());
    this.at.addEventListener('input', () => {
      const { film, show } = ride;
      if (!show) return;
      this.idle = 0;
      this.seek(film.start + (this.at.value / this.at.max) * (film.end - film.start));
    });
    // held still while it is being dragged
    const grab = (down) => () => {
      const { show } = ride;
      if (!show || this.held === down) return;
      this.held = down;
      this.idle = 0;
      if (down) this.was = show.playing;
      show.playing = down ? false : this.was && show.t < ride.film.end;
      if (!down) this.at.blur();
    };
    this.at.addEventListener('pointerdown', grab(true));
    for (const ev of ['pointerup', 'pointercancel', 'change']) this.at.addEventListener(ev, grab(false));
    // a tap on the picture shows or hides them; dragging looks around
    let from = null;
    canvas.addEventListener('pointerdown', (e) => (from = ride.show ? [e.clientX, e.clientY] : null));
    canvas.addEventListener('pointerup', (e) => {
      if (from && ride.show && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 9) this.idle = this.quiet ? 0 : QUIET;
      from = null;
    });
    window.addEventListener('pointermove', (e) => {
      if (ride.show && e.pointerType === 'mouse') this.idle = 0;
    });
  }

  open() {
    const { film } = this.ride;
    this.el.hidden = false;
    document.documentElement.classList.add('replaying');
    this.idle = 0;
    this.held = false;
    this.shown = {};
    // where a lap begins and where the bike went down
    const length = film.end - film.start;
    const mark = (kind) => ({ t }) => (t <= film.start ? '' : `<i class="${kind}" style="left:${(((t - film.start) / length) * 100).toFixed(2)}%"></i>`);
    $('#film-marks').innerHTML = film.laps.map(mark('lap')).join('') + film.falls.map(mark('fall')).join('');
  }

  close() {
    this.el.hidden = true;
    document.documentElement.classList.remove('replaying');
  }

  toggle() {
    const { show, film } = this.ride;
    if (!show.playing && show.t >= film.end - 0.05) this.seek(show.from); // once more
    show.playing = !show.playing;
  }

  seek(t) {
    const { show, film } = this.ride;
    show.t = Math.min(film.end, Math.max(film.start, t));
    show.seek = true;
  }

  rate() {
    const { show } = this.ride;
    show.rate = RATES[(RATES.indexOf(show.rate) + 1) % RATES.length];
  }

  // true if the key was for the replay
  key(e) {
    if (this.clip?.key(e)) return true;
    const { ride } = this;
    const { show } = ride;
    const skip = { ArrowLeft: -SKIP, ArrowRight: SKIP }[e.code];
    const act = { Space: () => this.toggle(), KeyC: () => ride.nextView(), KeyS: () => this.rate(), KeyV: () => ride.unwatch(), Escape: () => ride.unwatch() }[e.code];
    if (skip) this.seek(show.t + skip);
    else if (act) e.repeat || act();
    else return false;
    this.idle = 0;
    return true;
  }

  // once a frame
  tell(show, film, dt) {
    const set = (key, value, to) => {
      if (this.shown[key] === value) return;
      this.shown[key] = value;
      to(value);
    };
    this.idle = show.playing && !this.clip?.step ? this.idle + dt : 0;
    this.quiet = this.idle >= QUIET;
    set('quiet', this.quiet, (q) => this.el.classList.toggle('quiet', q));
    set('playing', show.playing, (p) => {
      $('#film-play').dataset.on = p;
      $('#film-play').setAttribute('aria-label', p ? 'หยุดชั่วคราว' : 'เล่น');
    });
    const slow = show.playing && show.pace < 0.95 && show.rate === 1;
    set('rate', slow ? 'ช้า' : RATE_NAMES[show.rate], (n) => ($('#film-rate').textContent = n));
    const length = film.end - film.start;
    const k = length > 0 ? (show.t - film.start) / length : 0;
    set('at', Math.round(k * this.at.max), (v) => {
      if (!this.held) this.at.value = v;
      this.at.style.setProperty('--at', `${(k * 100).toFixed(2)}%`);
    });
    set('time', `${clock(show.t - film.start)} / ${clock(length)}`, (s) => {
      $('#film-time').textContent = s;
      this.at.setAttribute('aria-valuetext', s);
    });
  }
}
