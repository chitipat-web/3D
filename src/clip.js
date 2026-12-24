// Makes a video of the replay. The pictures are drawn for the film one by one,
// each a sixtieth of a second after the last, however long that takes: so the
// video is smooth and sharp also when the phone is not. The sound is worked out
// to match, and everything stays on this device.
import { Mp4 } from './mp4.js';
import { SoundTake } from './engine-sound.js';
import { webkit } from './beat.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms) => Promise.race([promise, wait(ms).then(() => { throw new Error('took too long'); })]);

export const canFilm = typeof VideoEncoder === 'function' && typeof VideoFrame === 'function' && typeof OfflineAudioContext === 'function';

// ---------------------------------------------------------------- pictures
// [short side, pictures a second, megabits a second, level for H.264, for VP9]
const SIZES = [
  [1080, 60, 14, '2a', '41'],
  [720, 60, 8, '20', '40'],
  [1080, 30, 9, '28', '40'],
  [720, 30, 5, '1f', '31'],
];
const QUICK = [ // twice as many pictures, where the device can pack them
  [1080, 120, 24, '33', '51'],
  [720, 120, 13, '2a', '41'],
];
// Safari never delivers the better profile unless it is asked to hurry
// (https://bugs.webkit.org/show_bug.cgi?id=334769).
const WAYS = webkit
  ? [['avc1.6400', 'realtime'], ['avc1.42e0', 'quality'], ['avc1.42e0', 'realtime']]
  : [['avc1.6400', 'quality'], ['avc1.42e0', 'quality'], ['avc1.42e0', 'realtime'], ['vp09.00.', 'quality']];

function sketch(width, height) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  return canvas;
}

// Browsers say yes to more than they can do, so each way is tried first.
async function works(config, patience) {
  let encoder = null;
  let got = 0;
  let told = config.codec.startsWith('vp09');
  let why = '';
  const since = performance.now();
  try {
    if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('not here');
    encoder = new VideoEncoder({
      output(chunk, meta) {
        got++;
        told ||= !!meta?.decoderConfig?.description;
      },
      error: (e) => (why = `${e.name} ${e.message}`),
    });
    encoder.configure(config);
    const canvas = sketch(config.width, config.height);
    const g = canvas.getContext('2d', { alpha: false });
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#5cb81c', '#15171a', '#f1f3f4', '#d8322a'][i];
      g.fillRect(0, 0, config.width, config.height / (i + 1));
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / config.framerate) });
      encoder.encode(frame, { keyFrame: !i });
      frame.close();
    }
    await within(encoder.flush(), patience);
    if (got && told) return true;
  } catch (e) {
    why ||= e.message;
  } finally {
    if (encoder && encoder.state !== 'closed') encoder.close();
  }
  console.info(`video: not as ${config.codec} ${config.width}x${config.height} ${config.latencyMode}: ${why || 'incomplete'}, ${got} pictures, ${told ? '' : 'not '}described, ${Math.round(performance.now() - since)} ms`);
  return false;
}

let found = {}; // what worked here, so that it is tried once
const stopped = new Set(); // what worked when tried, but stopped halfway through a film
const called = (c) => `${c.codec} ${c.width}x${c.height}@${c.framerate} ${c.latencyMode}`;
export async function findWay({ tall, light, quick = false }) {
  const key = `${tall}|${light}|${quick}`;
  if (found[key]) return found[key];
  for (const [side, fps, rate, h264, vp9] of light ? SIZES.slice(3) : quick ? [...QUICK, ...SIZES] : SIZES) {
    const long = (side * 16) / 9;
    for (const [codec, latencyMode] of WAYS) {
      const vp = codec.startsWith('vp09');
      const config = {
        codec: vp ? `${codec}${vp9}.08` : codec + h264, latencyMode, framerate: fps, bitrate: rate * 1e6,
        width: tall ? side : long, height: tall ? long : side,
        ...(vp ? {} : { avc: { format: 'avc' } }),
      };
      // nothing smaller to turn to: there a slow phone gets its time
      if (!stopped.has(called(config)) && await works(config, side === 720 && fps === 30 ? 9000 : 3000)) return (found[key] = config);
    }
  }
  return null;
}

// ---------------------------------------------------------------- sound
const bytes = (chunk) => {
  const b = new Uint8Array(chunk.byteLength);
  chunk.copyTo(b);
  return b;
};

// { kind, rate, channels, bitrate, skip, packets: [[bytes, samples]] }
async function packSound(buffer, length) {
  const rate = buffer.sampleRate;
  const ears = [0, 1].map((c) => buffer.getChannelData(c));
  const base = { rate, channels: 2, bitrate: 192000, skip: 0 };
  for (const [kind, codec] of typeof AudioEncoder === 'function' && !globalThis.zx6rRawSound ? [['aac', 'mp4a.40.2'], ['opus', 'opus']] : []) {
    let encoder = null;
    try {
      const config = { codec, sampleRate: rate, numberOfChannels: 2, bitrate: base.bitrate };
      if (!(await AudioEncoder.isConfigSupported(config)).supported) continue;
      const packets = [];
      let failed = null;
      let skip = 0;
      encoder = new AudioEncoder({
        output(chunk, meta) {
          const d = meta?.decoderConfig?.description;
          if (d && kind === 'opus') skip = new DataView(d.buffer ?? d, d.byteOffset ?? 0).getUint16(10, true);
          packets.push([bytes(chunk), kind === 'aac' ? 1024 : Math.round(((chunk.duration || 20000) * rate) / 1e6)]);
        },
        error: (e) => (failed = e),
      });
      encoder.configure(config);
      const n = rate / 10;
      for (let at = 0; at < length && !failed; at += n) {
        const count = Math.min(n, length - at);
        const data = new Float32Array(count * 2);
        ears.forEach((e, c) => data.set(e.subarray(at, at + count), c * count));
        const piece = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: count, numberOfChannels: 2, timestamp: Math.round((at * 1e6) / rate), data });
        encoder.encode(piece);
        piece.close();
        if (encoder.encodeQueueSize > 40) await wait(0);
      }
      await within(encoder.flush(), 15000);
      if (failed || !packets.length) throw failed || new Error('no sound');
      return { ...base, kind, skip, packets };
    } catch (e) {
      console.warn('sound as ' + codec, e);
    } finally {
      if (encoder && encoder.state !== 'closed') encoder.close();
    }
  }
  // iPhones before iOS 26: as it is, in the kind of file a QuickTime player knows
  const packets = [];
  for (let at = 0, n = rate / 2; at < length; at += n) {
    const count = Math.min(n, length - at);
    const data = new Int16Array(count * 2);
    for (let i = 0; i < count; i++) for (let c = 0; c < 2; c++) data[i * 2 + c] = Math.max(-1, Math.min(1, ears[c][at + i])) * 32767;
    packets.push([new Uint8Array(data.buffer), count]);
  }
  return { ...base, kind: 'pcm', packets };
}

// ---------------------------------------------------------------- figures on the picture
const DISPLAY = "'Kanit', system-ui, sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, Menlo, monospace";
const DARK = 'rgba(16, 19, 22, 0.74)';
const lapClock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

// the browser's own round corners came late to some phones
function plate(g, x, y, w, h, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.fill();
}

// As on television: revs, speed and gear low on the left, the lap on top.
function figures(g, W, H, { rpm, v, gear, neutral, lean, lapOn, lapTime, fall }, kind, slow) {
  const tall = H > W;
  const u = Math.min(W, H) / 1080;
  g.save();
  // on a tall picture the apps it is shown in cover the lowest part
  g.translate(56 * u, H - (tall ? 380 : 56) * u);
  g.scale(u, u);
  g.textBaseline = 'alphabetic';
  plate(g, 0, -206, 474, 206, 18, DARK);
  const BARS = 24;
  const lit = Math.round(Math.min(1, rpm / kind.limit) * BARS);
  for (let i = 0; i < BARS; i++) {
    g.fillStyle = i >= lit ? 'rgba(255, 255, 255, 0.16)' : i > 21 ? '#ff4a3f' : i > 18 ? '#ffb02e' : '#7cd335';
    g.fillRect(24 + i * 17.8, -184, 13.6, 20);
  }
  g.fillStyle = '#f1f3f4';
  g.font = `italic 800 118px ${DISPLAY}`;
  g.textAlign = 'right';
  g.fillText(String(Math.round(v * 3.6)), 252, -50);
  g.font = `500 26px ${DISPLAY}`;
  g.fillStyle = '#aab2b8';
  g.fillText('km/h', 250, -18);
  g.textAlign = 'center';
  g.fillText('GEAR', 322, -18);
  g.fillText('LEAN', 414, -18);
  g.fillStyle = '#f1f3f4';
  g.font = `italic 800 72px ${DISPLAY}`;
  g.fillText(neutral ? 'N' : String(gear), 320, -52);
  g.font = `italic 700 50px ${DISPLAY}`;
  g.fillText(fall ? '–' : `${Math.round(Math.abs(lean) * 57.3)}°`, 418, -54);
  g.restore();

  g.save();
  g.translate(56 * u, (tall ? 190 : 56) * u);
  g.scale(u, u);
  g.textBaseline = 'middle';
  const name = `${kind.over} ${kind.name}`;
  const time = lapOn ? lapClock(Math.max(0, lapTime)) : '';
  g.font = `600 32px ${MONO}`;
  const late = time && g.measureText('0:00.00').width + 38;
  g.font = `italic 800 34px ${DISPLAY}`;
  const wide = g.measureText(name).width + 38;
  if (time) plate(g, 0, 0, wide + late, 58, 12, DARK);
  plate(g, 0, 0, wide, 58, 12, '#7cd335');
  g.fillStyle = '#0e1a05';
  g.fillText(name, 17, 31);
  if (time) {
    g.font = `600 32px ${MONO}`;
    g.fillStyle = '#f1f3f4';
    g.fillText(time, wide + 18, 31);
  }
  if (slow) {
    g.font = `600 28px ${DISPLAY}`;
    const x = wide + (late || 0) + 14;
    plate(g, x, 0, g.measureText('SLOW').width + 36, 58, 12, '#d8322a');
    g.fillStyle = '#fff';
    g.fillText('SLOW', x + 18, 31);
  }
  g.restore();
}

// ---------------------------------------------------------------- the maker
export class ClipMaker {
  // stage: { draw(), size(w, h) or size() to put it back, ears(engine), light(): a slow device }
  constructor({ ride, engine, canvas, stage }) {
    Object.assign(this, { ride, engine, canvas, stage });
    this.state = ''; // 'getting ready', 'filming', 'sound'
    this.done = 0; // 0..1
  }

  get filming() {
    return this.state === 'filming';
  }

  // Films `seconds` of video from where the replay stands, or from one time on
  // the film to another. Gives a File, or null if it was cancelled.
  async make(how) {
    for (;;) {
      try {
        return await this.#film(how);
      } catch (e) {
        if (!e.way || stopped.size > 5) throw e;
        console.info(`video: ${called(e.way)} stopped: ${e.message}, once more another way`);
        stopped.add(called(e.way));
        found = {};
      }
    }
  }

  async #film({ seconds = 20, tall = false, labels = true, quick = false, from = null, to = null }) {
    const { ride } = this;
    const run = (this.run = {}); // cancelled as soon as another takes its place
    this.done = 0;
    this.state = 'getting ready';
    try {
      const way = await findWay({ tall, quick, light: this.stage.light() });
      if (!way) throw new Error('no way to pack the pictures');
      const take = new SoundTake(this.engine, seconds);
      await take.ready;
      if (labels && document.fonts) await within(Promise.all([`italic 800 40px ${DISPLAY}`, `600 40px ${MONO}`].map((f) => document.fonts.load(f, 'NINJA 0:12'))), 4000).catch(() => {});
      if (run !== this.run || !ride.show) return null;
      Object.assign(run, { way, take, labels, from, to, n: 0, total: Math.round(seconds * way.framerate), chunks: [], paper: sketch(way.width, way.height) });
      run.g = run.paper.getContext('2d', { alpha: false });
      run.encoder = new VideoEncoder({
        output(chunk, meta) {
          if (meta?.decoderConfig) run.how ??= meta.decoderConfig;
          run.chunks.push([bytes(chunk), chunk.timestamp, chunk.type === 'key']);
          run.moved = performance.now();
        },
        error: (e) => run.fail?.(Object.assign(new Error(`${e.name} ${e.message}`), { way })),
      });
      run.encoder.configure(seconds > 60 ? { ...way, bitrate: way.bitrate * 0.75 } : way); // a long one stays small enough to send
      const filmed = new Promise((good, fail) => Object.assign(run, { good, fail }));
      this.#begin(run);
      try {
        await filmed;
      } finally {
        this.#end(run);
      }
      if (run !== this.run) return null;
      await within(run.encoder.flush(), 20000).catch((e) => { throw Object.assign(new Error(e.message), { way }); });
      this.state = 'sound';
      const time = run.n / way.framerate;
      const sound = await packSound(await within(take.finish(), 20000 + time * 1000), Math.round(time * 48000));
      if (run !== this.run) return null;
      const { how } = run;
      const file = new Mp4({ codec: way.codec, width: way.width, height: way.height, description: new Uint8Array(how.description?.buffer ?? how.description ?? 0, how.description?.byteOffset ?? 0, how.description?.byteLength ?? 0), colorSpace: how.colorSpace }, sound);
      for (const c of run.chunks) file.picture(...c);
      for (const c of sound.packets) file.sound(...c);
      const raw = sound.kind === 'pcm';
      const day = new Date();
      const stamp = [day.getFullYear(), day.getMonth() + 1, day.getDate(), day.getHours(), day.getMinutes(), day.getSeconds()].map((q) => String(q).padStart(2, '0'));
      const name = `${this.ride.kind.id}-${stamp.slice(0, 3).join('')}-${stamp.slice(3).join('')}.${raw ? 'mov' : 'mp4'}`;
      const out = new File(file.finish(time), name, { type: raw ? 'video/quicktime' : 'video/mp4' });
      return Object.assign(out, { clip: { seconds: time, width: way.width, height: way.height, fps: way.framerate, codec: way.codec, sound: sound.kind } });
    } finally {
      if (run.encoder && run.encoder.state !== 'closed') run.encoder.close();
      if (run === this.run) this.state = '';
    }
  }

  cancel() {
    const { run } = this;
    this.run = null;
    this.state = '';
    if (!run) return;
    this.#end(run); // now: the ride may be over in a moment
    run.good?.();
  }

  #begin(run) {
    const { ride, engine, stage } = this;
    const { show, film } = ride;
    run.before = { t: show.t };
    if (run.from !== null) show.t = run.from;
    // already at the end: the whole of what was just seen
    else if (show.t > film.end - 1) show.t = Math.max(film.start, Math.min(show.from, film.end - 1.5));
    show.seek = true;
    show.playing = true;
    engine.drive = { rpm: 0, load: 0, speed: 0, cut: true, off: true }; // hushed meanwhile
    ride.engine = run.take;
    stage.size(run.way.width, run.way.height);
    run.began = run.moved = run.called = performance.now();
    this.state = 'filming';
  }

  #end(run) {
    if (!run.before) return;
    const { before } = run;
    run.before = null;
    const { ride, engine, stage } = this;
    ride.engine = engine;
    if (ride.show) Object.assign(ride.show, { t: before.t, playing: false, seek: true });
    stage.size();
  }

  // Called by the page once a picture; draws as many as there is time for.
  step() {
    const { ride, stage, run } = this;
    if (!run) return;
    const { way, take, encoder, g, paper } = run;
    const dt = 1 / way.framerate;
    const since = performance.now();
    try {
      do {
        if (encoder.encodeQueueSize > 4) { // let it catch up, but not for ever
          if (since - run.called > 1000) run.moved = since; // the page was away
          run.called = since;
          if (since - run.moved > 10000) run.fail(Object.assign(new Error(`nothing for 10 s after ${run.chunks.length} of ${run.n} pictures`), { way }));
          return;
        }
        run.called = run.moved = since;
        ride.update(dt);
        take.update(dt);
        stage.ears(take);
        stage.draw();
        g.drawImage(this.canvas, 0, 0, paper.width, paper.height);
        if (run.labels) figures(g, paper.width, paper.height, ride.actor, ride.kind, ride.show.pace < 0.95);
        const frame = new VideoFrame(paper, { timestamp: Math.round(run.n * dt * 1e6), duration: Math.round(dt * 1e6) });
        encoder.encode(frame, { keyFrame: run.n % (way.framerate * 2) === 0 });
        frame.close();
        run.n++;
        const { t, playing } = ride.show;
        this.done = run.to === null ? run.n / run.total : (t - run.from) / (run.to - run.from);
        if (run.n >= run.total || !playing || (run.to !== null && t >= run.to)) {
          this.state = 'sound';
          run.good();
          return;
        }
      } while (performance.now() - since < 7);
    } catch (e) {
      run.fail(e);
    }
  }

  // seconds still to go, once that can be told
  get left() {
    const { run } = this;
    if (!this.filming || run.n < 20 || !(this.done > 0)) return null;
    return ((performance.now() - run.began) * (1 / this.done - 1)) / 1000 + 1;
  }
}
