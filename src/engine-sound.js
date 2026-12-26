// Plays the engine model (engine-dsp.js) in the page: on the browser's audio
// thread where allowed, otherwise on the page's own. No recordings.
import { makeEngineDSP } from './engine-dsp.js';
import { Crowd, loops } from './crowd.js';
import { gravel, kerb, KERB_TEETH, people, RATE } from './ground-sounds.js';
import { RevModel } from './engine-rev.js';
import { BIKES, bikeOf } from './bikes.js';

const NAME = 'zx6r-engine';
const TOP = 0.95;
const LOUD = 0.52; // the engine into the limiter below: full throttle just reaches it, the rest keeps its dynamics
const WORKLET = `const make = ${makeEngineDSP.toString()};
registerProcessor('${NAME}', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.e = new (make(o.processorOptions))(sampleRate);
    this.port.onmessage = ({ data }) => {
      if (data.engine) this.e = Object.assign(new (make(data.engine))(sampleRate), { p: this.e.p });
      else this.e.set(data);
    };
  }
  process(_, outs) {
    const o = outs[0];
    if (!this.e.still() && o.length > 2) this.e.process(o, o[0].length);
    return true;
  }
});`;

// echo of a place: a few early reflections and a fading tail
function echo(ctx, seconds, first, density, damp) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = Math.floor(first * ctx.sampleRate * (1 + 0.13 * c)); i < n; i++) {
      const t = i / n;
      const x = Math.random() < density * (0.15 + t) ? (Math.random() * 2 - 1) * (1 - t) * Math.exp(-5.5 * t) : 0;
      lp += damp * (1 - 0.7 * t) * (x - lp);
      d[i] = lp;
    }
  }
  return buf;
}

// what is played over and over, made once for all: [kerb, gravel], and the people
let ground = null;
let voices = null;
const soon = () => new Promise((r) => setTimeout(r, 12));
const sheet = (ctx, data) => {
  const b = ctx.createBuffer(1, data.length, RATE);
  b.getChannelData(0).set(data);
  return b;
};

export class EngineSound {
  constructor() {
    this.ctx = null;
    this.running = false;
    this.rpm = 0;
    this.throttle = 0; // 0..1, the rider's hand
    // while riding, from the riding model: { rpm, load, speed, cut, off: engine
    // stopped by a fall, squeal: sliding tyres, scrape: metal on the road, 0..1,
    // on: what the wheels run over, motor: how hard the car's electric one works, 0..1 }
    this.drive = null;
    this.spot = null; // walls, roof and people round about, see ride-ears.js
    this.muted = false;
    this.levels = { volume: 1, engine: 1, wind: 1, others: 1 }; // as set by the player, 0–1
    this.open = 0; // which exhaust: 0 as built, 1 slip-on, 2 short and open, 3 complete system
    this.quiet = false; // with the insert that quietens it
    this.bike = BIKES.zx6r;
    this.revs = new RevModel(this.bike);
    this.mode = ''; // 'worklet' or 'page' once it plays
    this.q = {};
    this.aims = new Map(); // where each knob was last told to go
  }

  // another engine, at rest
  setBike(bike) {
    if (bike === this.bike) return;
    this.bike = bike;
    const { rpm, throttle, state, time } = this.revs;
    this.revs = Object.assign(new RevModel(bike), { rpm, throttle, state, time });
    this.send?.({ engine: bike.sound });
  }

  // Must be called from a user gesture (browsers block audio otherwise).
  // Without audio the engine still turns, silently, and this throws.
  async start() {
    if (this.running) return;
    this.running = true;
    try {
      await this.#wake();
    } finally {
      if (this.running) this.revs.start();
    }
  }

  async #wake() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-audio');
    if (!this.ctx) {
      let ctx;
      try {
        ctx = new AC({ sampleRate: 48000, latencyHint: 'balanced' });
      } catch {
        ctx = new AC();
      }
      this.ctx = ctx;
      this.building = this.build(ctx);
      // no engine droning on from a tab nobody looks at
      const on = () => document.hidden || ctx.state === 'running' || ctx.state === 'closed' || ctx.resume().catch(() => {});
      document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend().catch(() => {}) : on()));
      // a call or an alarm takes the sound away on an iPhone, and nobody gives it back
      for (const ev of ['pointerup', 'touchend']) window.addEventListener(ev, on, { capture: true, passive: true });
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    await this.building;
  }

  // Straight from a tap: browsers allow sound only then. For a race that
  // begins by itself later on.
  unlock() {
    this.#wake().catch(() => {});
  }

  stop() {
    this.running = false;
    this.throttle = 0;
    this.revs.stop();
  }

  // The model as an audio node with three channels: exhaust, intake, machine.
  async source(ctx) {
    if (ctx.audioWorklet && window.AudioWorkletNode) {
      const blob = () => URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      for (const make of [blob, () => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(WORKLET)]) {
        try {
          await ctx.audioWorklet.addModule(make());
          const node = new AudioWorkletNode(ctx, NAME, { numberOfInputs: 0, outputChannelCount: [3], processorOptions: this.bike.sound });
          this.send = (q) => node.port.postMessage(q);
          this.mode = 'worklet';
          return node;
        } catch {} // a strict host can forbid it: try the next way
      }
    }
    let e = new (makeEngineDSP(this.bike.sound))(ctx.sampleRate);
    // phones draw more slowly: leave them more time between two deliveries
    const node = ctx.createScriptProcessor(window.matchMedia?.('(pointer: coarse)').matches ? 4096 : 2048, 0, 3);
    node.onaudioprocess = (ev) => {
      const b = ev.outputBuffer;
      const o = [0, 1, 2].map((c) => b.getChannelData(c));
      if (e.still()) o.forEach((x) => x.fill(0));
      else e.process(o, b.length);
    };
    this.send = (q) => (q.engine ? (e = Object.assign(new (makeEngineDSP(q.engine))(ctx.sampleRate), { p: e.p })) : e.set(q));
    this.mode = 'page';
    return node;
  }

  async build(ctx) {
    const gain = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const filter = (type, f, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const node = await this.source(ctx);
    const split = ctx.createChannelSplitter(3);
    node.connect(split);
    const master = gain(0);
    const mix = ctx.createChannelMerger(2);
    // every source reaches the two ears with its own loudness
    this.ears = [0, 1, 2].map((c) => {
      const tone = filter('lowpass', 18000);
      split.connect(tone, c);
      const [l, r] = [gain(), gain()];
      tone.connect(l).connect(mix, 0, 0);
      tone.connect(r).connect(mix, 0, 1);
      return { tone, l, r };
    });
    // a microphone close to an engine is always a little overdriven
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 1024 - 1) * 4) * 0.8) / 0.8 / 1.25;
    shaper.curve = curve;
    shaper.oversample = '2x';
    const pre = gain(0.25);
    this.own = gain(this.levels.engine);
    mix.connect(pre).connect(shaper).connect(this.own).connect(master);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -11;
    comp.knee.value = 8;
    comp.ratio.value = 8;
    comp.attack.value = 0.002;
    comp.release.value = 0.12;
    const out = gain(TOP * this.levels.volume); // bangs slip past the compressor: leave them room
    this.out = out;
    comp.connect(out).connect(ctx.destination);
    master.connect(filterChain(filter('highpass', 28), comp));
    // the studio, or the open air by the track
    this.rooms = [echo(ctx, 0.55, 0.006, 0.5, 0.45), echo(ctx, 1.5, 0.022, 0.02, 0.25)].map((buffer) => {
      const c = ctx.createConvolver();
      c.buffer = buffer;
      const g = gain();
      master.connect(c).connect(g).connect(comp);
      return g;
    });

    // wind and tyres: noise, different in each ear
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    // rain: a hiss all round, and duller on the helmet
    this.wet = filter('bandpass', 3200, 0.35);
    this.wetGain = gain();
    noise.connect(this.wet).connect(this.wetGain).connect(comp);
    this.wind = filter('lowpass', 300, 0.4);
    this.windGain = gain();
    noise.connect(this.wind).connect(this.windGain).connect(comp);
    this.tyre = filter('bandpass', 700, 0.8);
    this.tyreGain = gain();
    noise.connect(this.tyre).connect(this.tyreGain).connect(comp);
    // a sliding tyre sings in two narrow bands, metal grates in wide ones
    this.squeal = [filter('bandpass', 980, 14), filter('bandpass', 1530, 18)];
    this.squealGain = gain();
    for (const f of this.squeal) noise.connect(f).connect(this.squealGain);
    this.squealGain.connect(comp);
    this.scrapeGain = gain();
    for (const [f, q] of [[520, 1.6], [1900, 2.2], [4300, 1.2]]) noise.connect(filter('bandpass', f, q)).connect(this.scrapeGain);
    this.scrapeGain.connect(comp);
    // the grass, and what flies about in it
    this.grass = gain();
    noise.connect(filter('bandpass', 210, 0.5)).connect(this.grass).connect(comp);
    noise.start();
    ground ??= [kerb(), gravel()];
    const round = (data, to, from = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = sheet(ctx, data);
      s.loop = true;
      s.connect(to);
      s.start(0, from);
      return s;
    };
    this.kerbGain = gain();
    this.kerbTone = filter('lowpass', 900, 0.5);
    this.kerb = round(ground[0], this.kerbTone);
    this.kerbTone.connect(this.kerbGain).connect(comp);
    this.stones = gain();
    this.gravel = round(ground[1], this.stones);
    this.stones.connect(comp);
    // walls on the left and on the right throw the sound back
    this.walls = [0, 1].map((side) => {
      const wait = ctx.createDelay(0.5);
      wait.delayTime.value = 0.06;
      const back = gain();
      const both = ctx.createChannelMerger(2);
      const [near, far] = [gain(0.95), gain(0.4)];
      master.connect(wait).connect(filter('lowpass', 3400, 0.5)).connect(back);
      back.connect(near).connect(both, 0, side);
      back.connect(far).connect(both, 0, 1 - side);
      both.connect(comp);
      return { wait: wait.delayTime, back: back.gain };
    });
    // the people: the same voices for both ears, but not at the same time
    this.folk = [gain(), gain()];
    this.folkTone = filter('lowpass', 5000, 0.5);
    {
      const both = ctx.createChannelMerger(2);
      this.folk.forEach((g, i) => g.connect(both, 0, i));
      both.connect(this.folkTone).connect(comp);
      const sit = (data) => this.folk.forEach((g, i) => round(data, g, i * 2.7));
      if (voices?.length) sit(voices);
      else this.seat = () => {
        this.seat = null;
        voices ??= people(soon).then((data) => (voices = data));
        Promise.resolve(voices).then(sit);
      };
    }
    this.master = master;
    this.place();
  }

  // before a ride: the people on the stands
  crowdAhead() {
    this.seat?.();
  }

  // before a race: everything to hear the other bikes with. wait(): a pause
  // for the page between two pieces of work; kinds: which bikes are in it
  async company(wait, kinds = ['zx6r']) {
    if (!this.ctx) return;
    const all = new Map();
    for (const id of new Set(kinds)) all.set(id, await loops(this.ctx.sampleRate, wait, bikeOf(id)));
    this.loops = all;
  }

  // The other bikes, see Crowd.hear; null when there are none any more.
  others(bikes) {
    if (!bikes) {
      this.crowd?.stop();
      this.crowd = null;
      return;
    }
    if (!this.master || !this.loops) return;
    if (!this.theirs) {
      this.theirs = this.ctx.createGain();
      this.theirs.gain.value = this.levels.others;
      this.theirs.connect(this.master);
    }
    this.crowd ??= new Crowd(this.ctx, this.theirs, this.loops, (knob, v, tau) => this.#aim(knob, v, tau));
    this.crowd.hear(this.running ? bikes : [], this.helmet);
  }

  // how loud everything is: { volume, engine, wind, others }, 0–1
  level(more) {
    Object.assign(this.levels, more);
    const { volume, engine, others } = this.levels;
    if (this.out) this.#aim(this.out.gain, TOP * volume, 0.05);
    if (this.own) this.#aim(this.own.gain, engine, 0.05);
    if (this.theirs) this.#aim(this.theirs.gain, others, 0.05);
  }

  get now() {
    return this.ctx.currentTime;
  }

  // Turns a knob towards v, unless that would not be heard: the browser keeps a
  // list of all it is told, and sixty times a second for twenty knobs is a lot.
  #aim(knob, v, tau) {
    const was = this.aims.get(knob);
    if (was !== undefined && Math.abs(v - was) <= 0.012 * Math.max(Math.abs(was), 0.02) && (v || !was)) return;
    this.aims.set(knob, v);
    knob.setTargetAtTime(v, this.now, tau);
  }

  // Where the listener stands. Each of exhaust, intake and machine:
  // { d: metres away, pan: -1 left .. 1 right, tone: low-pass in Hz }.
  place(ex = { d: 2.6, pan: -0.25 }, into = { d: 2.6, pan: 0.2 }, mech = { d: 2.4, pan: 0 }, { outdoor = false, helmet = false } = {}) {
    if (!this.ears) return;
    this.helmet = helmet;
    // the intake is the quieter one but the rider sits right above it
    const base = [1, 2.4, 1.5];
    [ex, into, mech].forEach((s, i) => {
      const g = base[i] * Math.min(1.9, (2.4 / Math.max(0.5, s.d)) ** 0.75);
      const a = ((Math.max(-1, Math.min(1, s.pan)) * 0.7 + 1) * Math.PI) / 4;
      const e = this.ears[i];
      this.#aim(e.l.gain, g * Math.cos(a), 0.06);
      this.#aim(e.r.gain, g * Math.sin(a), 0.06);
      this.#aim(e.tone.frequency, Math.min(s.tone || 18000, this.ctx.sampleRate * 0.45), 0.06);
    });
    // under a bridge it is a room for a moment
    const roof = (outdoor && this.spot?.roof) || 0;
    this.#aim(this.rooms[0].gain, outdoor ? (helmet ? 0.6 : 1.1) * roof : 0.5, outdoor ? 0.03 : 0.1);
    this.#aim(this.rooms[1].gain, outdoor && !helmet ? 0.45 * (1 - 0.6 * roof) : 0, 0.1);
  }

  // the ground, the walls and the people
  #here(loud, t) {
    const d = this.muted ? null : this.drive;
    const spot = d && this.spot;
    const v = d ? d.speed : 0;
    const go = Math.min(1, v / 25);
    const ear = this.helmet ? 0.6 : 1;
    this.#aim(this.kerbGain.gain, d?.on === 'kerb' ? loud * ear * (this.bike.car ? 0.85 : 0.6) * go : 0, 0.02);
    if (d?.on === 'kerb') {
      // a tooth every 60 cm
      this.#aim(this.kerb.playbackRate, Math.min(5, Math.max(0.3, v / (0.6 * KERB_TEETH))), 0.03);
      this.#aim(this.kerbTone.frequency, 500 + 14 * v, 0.05);
    }
    this.#aim(this.stones.gain, d?.on === 'gravel' ? loud * ear * 0.95 * go : 0, 0.05);
    this.#aim(this.gravel.playbackRate, 0.75 + Math.min(1, v / 50) * 0.6, 0.05);
    this.#aim(this.grass.gain, d?.on === 'grass' ? loud * ear * 0.65 * go : d?.on === 'gravel' ? loud * ear * 0.35 * go : 0, 0.05);
    this.walls.forEach((w, i) => {
      const q = spot && (i ? spot.right : spot.left);
      this.#aim(w.back, q ? q.k * (this.helmet ? 0.7 : 1) : 0, 0.05);
      if (q) this.#aim(w.wait, q.wait, 0.08);
    });
    const many = spot ? spot.crowd : 0;
    if (many > 0.02) this.seat?.();
    // they rise as one comes near
    const cheer = 0.75 + 0.35 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 2) + 0.4 * Math.max(0, many - 0.6);
    const a = ((1 + 0.6 * (spot ? spot.pan : 0)) * Math.PI) / 4;
    this.#aim(this.folk[0].gain, loud * ear * 0.45 * many * cheer * Math.cos(a), 0.15);
    this.#aim(this.folk[1].gain, loud * ear * 0.45 * many * cheer * Math.sin(a), 0.15);
    this.#aim(this.folkTone.frequency, this.helmet ? 1900 : 5000, 0.2);
  }

  // Advance the simulation; returns the current rpm.
  update(dt) {
    const q = this.q;
    if (this.drive && this.running && this.revs.state === 'run') {
      const d = this.drive;
      q.rpm = Math.max(d.rpm, d.off ? 0 : 600);
      q.throttle = d.load;
      q.spark = d.cut || d.off ? 0 : 1;
      q.fuel = d.off || (d.load < 0.015 && d.rpm > 6500) ? 0 : 1;
      q.starter = 0;
      q.speed = d.speed;
      q.motor = d.motor || 0;
      this.revs.rpm = d.rpm;
    } else {
      Object.assign(q, this.revs.update(dt, this.throttle));
      q.speed = this.drive ? this.drive.speed : 0;
    }
    q.open = +this.open;
    q.quiet = +this.quiet;
    this.rpm = q.rpm;
    if (!this.master) return this.rpm;
    // sixty times a second is plenty for all that follows
    this.idle = (this.idle ?? 1) + dt;
    if (this.idle < 0.0125) return this.rpm;
    this.idle = 0;
    const t = this.now;
    this.send({ ...q });
    const air = this.drive && !this.muted ? Math.min(1, this.drive.speed / 72) : 0;
    const gust = 1 + 0.22 * Math.sin(t * 1.7) * Math.sin(t * 0.61 + 1) + 0.12 * Math.sin(t * 5.3);
    const loud = this.levels.wind;
    this.#aim(this.windGain.gain, loud * (this.helmet ? 0.85 : 0.4) * air ** 1.7 * gust, 0.12);
    this.#aim(this.wind.frequency, (this.helmet ? 180 : 320) + 1100 * air * gust, 0.12);
    // on a wet road the tyres hiss as they throw the water out
    const rain = this.drive && !this.muted ? this.rain || 0 : 0;
    this.#aim(this.wetGain.gain, loud * rain * (0.035 + 0.05 * air), 0.3);
    this.#aim(this.wet.frequency, this.helmet ? 1500 : 3200, 0.2);
    this.#aim(this.tyreGain.gain, loud * (0.09 + 0.16 * rain) * air, 0.1);
    this.#aim(this.tyre.frequency, (450 + 700 * air) * (1 + 1.4 * rain), 0.1);
    const { squeal = 0, scrape = 0 } = this.muted ? {} : this.drive || {};
    this.#aim(this.squealGain.gain, loud * 1.5 * squeal, 0.05);
    if (squeal) {
      const pitch = 1 - 0.12 * squeal + 0.05 * Math.sin(t * 9.1) * Math.sin(t * 3.7);
      this.squeal.forEach((f, i) => this.#aim(f.frequency, [980, 1530][i] * pitch, 0.04));
    }
    this.#here(loud, t);
    this.#aim(this.scrapeGain.gain, loud * scrape * (0.55 + 0.3 * Math.sin(t * 23) * Math.sin(t * 7.3 + 1) + 0.15 * Math.sin(t * 61)), 0.02);
    this.#aim(this.master.gain, this.muted ? 0 : LOUD, 0.03);
    return this.rpm;
  }
}

const filterChain = (a, b) => {
  a.connect(b);
  return a;
};

// The same sound for a video: worked out instead of played, so that it keeps
// step with the pictures however long each of them takes.
export class SoundTake extends EngineSound {
  constructor(like, seconds) {
    super();
    this.ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
    this.open = like.open;
    this.quiet = like.quiet;
    this.bike = like.bike;
    this.loops = like.loops;
    Object.assign(this.levels, like.levels, { volume: 1 });
    this.running = true;
    this.revs.state = 'run';
    this.at = 0; // seconds worked out so far
    this.ready = this.build(this.ctx);
  }

  get now() {
    return this.at;
  }

  async source(ctx) {
    this.dsp = new (makeEngineDSP(this.bike.sound))(ctx.sampleRate);
    this.tape = ctx.createBuffer(3, ctx.length, ctx.sampleRate);
    this.tracks = [0, 1, 2].map((c) => this.tape.getChannelData(c));
    this.player = ctx.createBufferSource();
    this.send = (q) => this.dsp.set(q);
    return this.player;
  }

  update(dt) {
    super.update(dt);
    const { sampleRate, length } = this.ctx;
    // the pipes are full of sound when it begins
    if (!this.at) this.dsp.process([0, 1, 2].map(() => new Float32Array(sampleRate / 4)), sampleRate / 4);
    const from = Math.min(length, Math.round(this.at * sampleRate));
    this.at += dt;
    const to = Math.min(length, Math.round(this.at * sampleRate));
    if (to > from) this.dsp.process(this.tracks.map((q) => q.subarray(from, to)), to - from);
    return this.rpm;
  }

  // both ears, as an AudioBuffer; only the first `at` seconds count
  finish() {
    this.player.buffer = this.tape;
    this.player.start();
    this.out.gain.setTargetAtTime(0, Math.max(0, this.at - 0.2), 0.05);
    return this.ctx.startRendering();
  }
}
