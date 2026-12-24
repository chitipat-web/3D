// The small window over the replay that makes a video of it: how long and which
// way up, then how far it has come, then the video itself with what to do with it.
import { ClipMaker, canFilm } from './clip.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const CHOICE = 'zx6r-clip'; // key of the saved choice
const LONGEST = 150; // seconds; more would not fit into the memory of a phone
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const MB = (n) => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;

export class ClipPanel {
  // stage: see ClipMaker
  // save(file, tell): keeps it where files go here; tell(text) says how that went
  // app: the phone's side of the app, if this is one
  constructor({ ride, engine, canvas, stage, save, app, picky }) {
    this.ride = ride;
    this.save = save;
    this.app = app;
    this.picky = picky; // where the page may only hand files to its host
    this.el = $('#clip');
    this.maker = new ClipMaker({ ride, engine, canvas, stage });
    this.choice = { seconds: 20, tall: false, labels: true, quick: false };
    try {
      const c = JSON.parse(localStorage.getItem(CHOICE));
      for (const k of Object.keys(this.choice)) if (typeof c?.[k] === typeof this.choice[k]) this.choice[k] = c[k];
    } catch {}
    const on = (sel, f) => $(sel).addEventListener('click', f);
    const choose = (what) => {
      Object.assign(this.choice, what);
      this.#choices();
      try {
        localStorage.setItem(CHOICE, JSON.stringify(this.choice));
      } catch {}
    };
    for (const b of $$('[data-clip-s]')) b.addEventListener('click', () => choose({ seconds: +b.dataset.clipS })); // 0: a whole lap
    for (const b of $$('[data-clip-tall]')) b.addEventListener('click', () => choose({ tall: b.dataset.clipTall === '1' }));
    on('#clip-labels', () => choose({ labels: !this.choice.labels }));
    on('#clip-quick', () => choose({ quick: !this.choice.quick }));
    on('#film-video', () => this.open());
    on('#clip-go', () => this.#make());
    on('#clip-stop', () => this.back());
    on('#clip-share', () => this.#share());
    on('#clip-keep', () => this.#keep());
    for (const b of $$('.clip-shut')) b.addEventListener('click', () => this.close());
    // a page that may not show it can still save it
    $('#clip-video').addEventListener('error', () => ($('#clip-video').hidden = true));
  }

  get filming() {
    return this.maker.filming;
  }

  // The lap on show, or else the last one: from line to line, all of it on film.
  #lap() {
    const { film, show } = this.ride;
    const laps = film.laps.map(({ t, lap }, i, all) => ({ from: t, to: all[i + 1]?.lap === lap + 1 ? all[i + 1].t : NaN })).filter((q) => q.from >= film.start && q.to - q.from < LONGEST);
    return laps.find((q) => show.t >= q.from && show.t < q.to) ?? laps[laps.length - 1];
  }

  #choices() {
    const { tall, labels, quick } = this.choice;
    this.lap = this.#lap();
    $('[data-clip-s="0"]').hidden = !this.lap;
    const seconds = this.choice.seconds || (this.lap ? 0 : 60);
    for (const b of $$('[data-clip-s]')) b.setAttribute('aria-pressed', String(+b.dataset.clipS === seconds));
    for (const b of $$('[data-clip-tall]')) b.setAttribute('aria-pressed', String((b.dataset.clipTall === '1') === tall));
    $('#clip-labels').setAttribute('aria-pressed', String(labels));
    $('#clip-quick').setAttribute('aria-pressed', String(quick));
  }

  // step: 'ask', 'run' or 'done'
  #show(step) {
    this.step = step;
    this.el.hidden = !step;
    this.el.dataset.step = step;
    document.documentElement.classList.toggle('clipping', !!step);
    document.documentElement.classList.toggle('filming', step === 'run');
    this.#say('');
  }

  #say(text) {
    $('#clip-said').textContent = text;
  }

  open() {
    const { show } = this.ride;
    if (!show) return;
    show.playing = false;
    this.#choices();
    this.#show('ask');
    $('#clip-go').disabled = !canFilm;
    if (!canFilm) this.#say('เบราว์เซอร์นี้ยังทำวิดีโอไม่ได้ ลองอัปเดต หรือใช้การอัดหน้าจอของเครื่องแทน');
    $('#clip-go').focus({ preventScroll: true });
  }

  close() {
    if (!this.step) return;
    this.maker.cancel();
    this.#drop();
    this.#show('');
  }

  // one step back; true if there was one
  back() {
    if (!this.step) return false;
    if (this.step === 'run') {
      this.maker.cancel();
      this.#show('ask');
    } else this.close();
    return true;
  }

  #drop() {
    const video = $('#clip-video');
    if (this.url) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(this.url);
    }
    this.url = this.file = null;
    this.kept = false;
  }

  async #make() {
    this.#drop();
    this.#show('run');
    this.tell();
    const turn = (this.turn = {});
    const over = () => turn !== this.turn || this.step !== 'run'; // cancelled
    let file = null;
    try {
      const how = { ...this.choice, seconds: this.choice.seconds || 60 };
      if (!this.choice.seconds && this.lap) {
        const { from, to } = this.lap;
        const { film, show } = this.ride;
        const falls = film.falls.filter(({ t }) => t > from && t < to).length; // each a while in slow motion
        Object.assign(how, { from, to, seconds: Math.min(LONGEST, (to - from) / show.rate + 8 * falls + 1) });
      }
      file = await this.maker.make(how);
    } catch (e) {
      if (over()) return;
      console.error('video', e);
      this.#show('ask');
      this.#say(document.hidden ? 'หยุดกลางคัน เพราะหน้านี้ไม่ได้เปิดอยู่ ลองอีกครั้งครับ' : 'ทำวิดีโอไม่สำเร็จ ลองให้สั้นลงแล้วกดอีกครั้ง');
      return;
    }
    if (!file || over()) return;
    this.file = file;
    const { seconds, width, height, fps } = file.clip;
    $('#clip-about').textContent = `${Math.round(seconds)} วินาที · ${width}×${height} · ${fps} ภาพ/วินาที · ${MB(file.size)}`;
    this.sharing = !this.app && !this.picky && !!navigator.canShare?.({ files: [file] });
    // the iPhone app's own window holds both
    $('#clip-share').hidden = !(this.sharing || this.app);
    $('#clip-share').textContent = this.app?.share || !this.app ? 'แชร์' : 'แชร์หรือบันทึก';
    $('#clip-keep').hidden = !!this.app && !this.app.share;
    $('#clip-keep').textContent = this.app ? 'บันทึกลงเครื่อง' : 'ดาวน์โหลด';
    this.#show('done');
    const video = $('#clip-video');
    video.hidden = false;
    video.style.aspectRatio = `${width} / ${height}`;
    video.src = this.url = URL.createObjectURL(file);
    video.play().catch(() => {}); // it has controls
  }

  async #keep() {
    if (this.busy) return;
    this.busy = true;
    this.#say('กำลังบันทึก…');
    try {
      this.kept = !!(await this.save(this.file, (text) => this.#say(text)));
    } finally {
      this.busy = false;
    }
  }

  async #share() {
    if (this.app) {
      if (!this.kept) await this.#keep(); // shared from where it is kept
      if (this.kept && this.app.share && !(await this.app.share())) this.#say('แชร์จากตรงนี้ไม่ได้ เปิดไฟล์จากคลังภาพแล้วแชร์แทนครับ');
      return;
    }
    try {
      await navigator.share({ files: [this.file] });
    } catch (e) {
      if (e?.name !== 'AbortError') this.#say('แชร์จากหน้านี้ไม่ได้ กดดาวน์โหลดแทนครับ');
    }
  }

  // once a picture, while it is open
  tell() {
    if (!this.step) return;
    const { ride, maker } = this;
    if (this.step === 'ask' && ride.show) {
      const { show, film } = ride;
      const camera = `กล้อง${$('#film-cam .cam-name').textContent}`;
      this.lap = this.#lap();
      const from = show.t > film.end - 1 ? show.from : show.t;
      const whole = !this.choice.seconds && this.lap;
      const text = whole ? `ทั้งรอบ ${clock(whole.to - whole.from)} นาที · ${camera}` : `เริ่มจาก ${clock(from - film.start)} · ${camera}`;
      if (text !== this.said) $('#clip-from').textContent = this.said = text;
    }
    if (this.step !== 'run') return;
    const { left, state, done } = maker;
    const k = state === 'sound' ? 1 : done;
    $('#clip-bar').style.transform = `scaleX(${k.toFixed(3)})`;
    const text = state === 'sound' ? 'กำลังใส่เสียงเครื่อง…' : state === 'filming' ? `กำลังถ่าย ${Math.floor(k * 100)}%${left === null ? '' : ` · อีกราว ${Math.ceil(left)} วิ`}` : 'กำลังเตรียม…';
    if (text !== this.doing) $('#clip-doing').textContent = this.doing = text;
  }

  // true if the key was for this window
  key(e) {
    if (!this.step) return false;
    if (e.code === 'Escape') this.back();
    // the timeline still works while choosing where to begin
    else if (this.step === 'ask' && /^Arrow(Left|Right)$|^KeyC$/.test(e.code)) return false;
    // buttons are pressed with these
    return !/^(Space|Enter|Tab)$/.test(e.code) || this.step === 'run';
  }
}
