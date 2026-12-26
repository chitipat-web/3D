// A trial inside the iPhone app: how much smoother would the same ride be if the
// app drew it by itself, with Metal, instead of the browser? This page is opened
// for it with "?record": it starts a race against five others, measures how long
// the browser takes, writes down some seconds of what the graphics card is told
// (record.js), and hands that to the app, which draws it again (app/ios/ZX6R/RidePlayer.swift).
// To be the first import of viewer.js: what the others read when they begin is set here.
import { letGo, Recorder, watch } from './record.js';

const asked = new URLSearchParams(location.search).get('record');
export const recording = asked !== null && !!window.ZX6RApp?.play;

const PICTURES = Number(asked) || 480; // four seconds at 120
const SHOT = Math.min(200, PICTURES - 1); // this one is kept as it is on the screen here, to compare
const ROW = 48; // pictures one after the other, to see how long one takes

if (recording) {
  watch();
  // Always the same race, whatever the player has chosen, chance included; and nothing of it is kept.
  let seed = 636;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const kept = new Map(Object.entries({
    'zx6r-bike': 'zx6r',
    'zx6r-ride-course': 'buriram',
    'zx6r-ride-light': 'day',
    'zx6r-settings': '{"look":"best","fps":60,"volume":0}',
    'zx6r-solo': '{"laps":2,"bots":5,"level":"mid"}',
  }));
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, `${v}`), removeItem: (k) => void kept.delete(k) },
  });
}

const breath = () => new Promise((r) => setTimeout(r));

// The file, in pieces of the size the app takes them. Written out by hand: btoa and
// all the strings on the way to it left four times as much behind to be swept up.
const LETTERS = new TextEncoder().encode('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/');
class Post {
  constructor(app) {
    this.app = app;
    this.box = new Uint8Array(3 << 18); // a multiple of 3, so that they join
    this.n = 0;
    this.letters = new Uint8Array(4 << 18);
    this.read = new TextDecoder('latin1');
  }

  async #give(bytes) {
    const { letters } = this;
    const n = bytes.length;
    let k = 0;
    for (let i = 0; i < n; i += 3) {
      const b = i + 1 < n ? bytes[i + 1] : 0;
      const c = i + 2 < n ? bytes[i + 2] : 0;
      letters[k++] = LETTERS[bytes[i] >> 2];
      letters[k++] = LETTERS[((bytes[i] & 3) << 4) | (b >> 4)];
      letters[k++] = i + 1 < n ? LETTERS[((b & 15) << 2) | (c >> 6)] : 61;
      letters[k++] = i + 2 < n ? LETTERS[c & 63] : 61;
    }
    const text = this.read.decode(letters.subarray(0, k));
    if (!(await this.app.add(text))) throw new Error('ที่ว่างในเครื่องไม่พอ');
  }

  async put(bytes) {
    for (let at = 0; at < bytes.length;) {
      const some = bytes.subarray(at, at + this.box.length - this.n);
      this.box.set(some, this.n);
      this.n += some.length;
      at += some.length;
      if (this.n < this.box.length) break;
      await this.#give(this.box);
      this.n = 0;
    }
  }

  async end() {
    if (this.n) await this.#give(this.box.subarray(0, this.n));
    this.n = 0;
  }
}

// stage: { ride, renderer, picture, draw(), app, stop(): the page's own loop, shaders: address of the translated ones }
export async function record({ ride, renderer, picture, draw, app, stop, shaders = 'metal.json' }) {
  const line = Object.assign(document.createElement('div'), { id: 'record-said' });
  line.style.cssText = 'position:fixed;z-index:99;left:50%;bottom:9%;transform:translateX(-50%);padding:10px 20px;border-radius:12px;background:rgba(6,8,7,.86);color:#fff;font:600 15px/1.5 "IBM Plex Sans Thai",sans-serif;text-align:center';
  document.body.append(line);
  const say = (text) => {
    line.textContent = text;
    app.doing?.(text); // should the phone end this page, the app still knows where
  };
  // The phone can take the drawing alone away as well: not a case for starting again (lost.js).
  let lost = () => {};
  const gone = new Promise((_, no) => {
    lost = () => no(new Error('เครื่องหยุดการวาดของหน้าเกมกลางทาง'));
  });
  gone.catch(() => {});
  window.addEventListener('webglcontextlost', (e) => {
    e.stopImmediatePropagation();
    lost();
  }, true);
  const alive = (what) => Promise.race([what, gone]);
  const tell = (text) => {
    say(text);
    return alive(breath());
  };
  await tell('กำลังเปิดสนาม…');
  let library = await (await fetch(shaders)).json();
  // the lights count down as soon as all is there
  for (const t = performance.now(); !ride.active || !ride.race?.room.at; await alive(new Promise((r) => setTimeout(r, 200)))) if (performance.now() - t > 240000) throw new Error('การแข่งไม่เริ่ม');
  stop();
  const gl = renderer.getContext();
  const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  picture.share = 1;
  ride.quick = true;
  ride.sim.auto = true;
  // From here on time goes by the pictures, however long each of them takes.
  const real = performance.now.bind(performance);
  let time = real();
  performance.now = () => time;
  const move = (s) => {
    time += s * 1000;
    ride.update(s);
  };
  const next = () => {
    move(1 / 120);
    draw();
  };
  await tell('กำลังออกรถ…');
  for (let i = 0; !(ride.race.t > 5) && i < 3000; i++) {
    move(1 / 60);
    if (i % 100 === 99) await breath();
  }
  // As the browser does it: one picture after the other, with the card waited for
  // only at the end. page: ms that this page needs for one, game: of that without drawing
  const pixel = new Uint8Array(4);
  const through = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const web = { row: Infinity, page: 0, game: 0 };
  for (let i = 0; i < 12; i++) next();
  through();
  for (let round = 0; round < 3; round++) {
    await tell(`วัดแบบเดิม (เว็บ) ${round + 1}/3`);
    const t = real();
    let own = 0;
    let game = 0;
    let n = 0;
    while (n < ROW && real() - t < 4000) {
      const a = real();
      move(1 / 120);
      const b = real();
      draw();
      game += b - a;
      own += real() - a;
      n++;
    }
    through();
    const row = (real() - t) / n;
    if (row < web.row) Object.assign(web, { row, page: own / n, game: game / n });
    if (row > 60) break; // no use in measuring this any better
  }
  // ---- written down
  if (!(await app.save('ride.zxm', ''))) throw new Error('ที่ว่างในเครื่องไม่พอ');
  const post = new Post(app);
  const tape = new Recorder(gl, library);
  library = null;
  let shot = null;
  tape.start();
  try {
    for (let i = 0; i < PICTURES; i++) {
      next();
      tape.frame();
      if (i === SHOT) {
        shot = new Uint8Array(w * h * 4);
        tape.look(0, 0, w, h, shot);
      }
      await alive(post.put(tape.taken()));
      if (i % 12 === 0) await tell(`กำลังบันทึกการแข่ง ${Math.round((i / PICTURES) * 100)}%`);
    }
  } finally {
    tape.stop();
  }
  if (tape.lack.size) console.warn('shaders nobody has translated:', [...tape.lack.keys()].join(' '));
  if (tape.odd.size) console.warn('not written down:', JSON.stringify([...tape.odd]));
  letGo();
  await tell('กำลังส่งให้แอป…');
  let said = 0;
  const file = tape.file({ size: [w, h], hz: 120, web, lack: Object.fromEntries(tape.lack), odd: [...tape.odd.keys()] }, { frame: SHOT, pixels: shot }, (share) => {
    if (share - said < 0.04 && share < 1) return;
    said = share;
    say(`กำลังส่งให้แอป ${Math.round(share * 100)}%`);
  });
  for await (const piece of file) await alive(post.put(piece));
  await post.end();
  await tell('กำลังเปิดตัววาดใหม่…');
  // its memory is for the app now
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  await app.play();
}
