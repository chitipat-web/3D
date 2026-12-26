// The sound of the other bikes. A second and third engine worked out sample by
// sample (engine-dsp.js) would be too much for a phone, so each is played from
// four short loops of that model at steady revs, faded into each other and run
// faster or slower: by the revs, and by how fast the bike comes or goes.
import { makeEngineDSP } from './engine-dsp.js';
import { rpmAt } from './ride-physics.js';
import { BIKES } from './bikes.js';

const { abs, exp, log, max, min, round, sign, sqrt, PI, cos, sin } = Math;
const clamp = (v, a, b) => min(b, max(a, v));

const REVS = [[1700, 0.07], [5200, 1], [8300, 1], [13000, 1]]; // rpm, throttle; the last three with the ZX-6R's limit
const LOUD = 0.55; // against the engine you sit on, at the same distance
const ROUND = 2.6;
const VOICES = 3; // the nearest ones are heard
const HEARD = 160; // m

// One loop without a seam: whole turns of the engine, its end faded into its
// beginning.
export function loop(fs, rpm, throttle, bike = BIKES.zx6r) {
  const turns = round((0.5 * rpm) / 120); // of the four-stroke cycle
  const n = round((turns * 120 * fs) / rpm);
  const real = (turns * 120 * fs) / n;
  const engine = new (makeEngineDSP(bike.sound))(fs);
  engine.set({ rpm: real, throttle, spark: 1, fuel: 1, starter: 0, speed: 0, open: 0, sway: 0 });
  const warm = round(0.28 * fs);
  const fade = round(0.07 * fs);
  const all = [0, 1, 2].map(() => new Float32Array(warm + n + fade));
  engine.process(all, all[0].length);
  const out = new Float32Array(n);
  // mostly the silencer; the car's sharp bangs are rounded off, as they are for one's own engine
  const at = (i) => ROUND * Math.tanh((0.85 * all[0][i] + 0.4 * all[1][i] + 0.5 * all[2][i]) / ROUND);
  for (let i = 0; i < n; i++) {
    const k = min(1, i / fade);
    out[i] = at(warm + i) * k + (k < 1 ? at(warm + n + i) * (1 - k) : 0);
  }
  return { rpm: real, data: out };
}

const made = new Map(); // sample rate and bike -> loops
export async function loops(fs, wait = () => {}, bike = BIKES.zx6r) {
  const key = `${fs} ${bike.id}`;
  if (!made.has(key)) {
    const list = [];
    for (const [rpm, thr] of REVS) {
      await wait();
      list.push(loop(fs, thr < 1 ? max(rpm, bike.idle) : (rpm * bike.limit) / 16000, thr, bike));
    }
    made.set(key, list);
  }
  return made.get(key);
}

// The revs of a bike of which only speed and throttle are known: it changes
// gear as the riding model does.
export class Revs {
  constructor(bike = BIKES.zx6r) {
    this.bike = bike;
    this.gear = 1;
    this.pace = 0;
    this.rpm = bike.idle;
    this.cut = 0;
    this.since = 9;
  }
  update({ v, thr, brk, flags }, dt) {
    const { bike } = this;
    const { up, down, guard, idle, limit } = bike;
    this.pace += (thr - this.pace) * min(1, (thr > this.pace ? 3 : 0.12) * dt);
    this.since += dt;
    this.cut = max(0, this.cut - dt);
    if (this.since > 0.35) {
      const now = rpmAt(v, this.gear, bike);
      const d = this.gear < bike.gears.length && now > up[0] + up[1] * max(thr, this.pace * 0.9) ? 1 : this.gear > 1 && now < down[0] + down[1] * this.pace + (brk > 0.1 ? 1600 : 0) && rpmAt(v, this.gear - 1, bike) < guard ? -1 : 0;
      if (d) {
        this.gear += d;
        this.since = 0;
        this.cut = 0.07;
      }
    }
    const want = flags & 16 ? idle + thr * 9000 : max(rpmAt(v, this.gear, bike), this.gear === 1 ? idle + (bike.car ? bike.launch - idle : 7500) * thr : idle);
    this.rpm += (min(want, limit) - this.rpm) * min(1, 24 * dt);
    return this.rpm;
  }
}

class Voice {
  constructor(ctx, out, k) {
    const gain = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    this.id = null;
    this.odd = 1 + [0, 0.012, -0.01][k % 3]; // no two are quite the same
    this.sum = gain(1);
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 6000;
    this.tone.Q.value = 0.5;
    [this.l, this.r] = [gain(), gain()];
    const ears = ctx.createChannelMerger(2);
    this.sum.connect(this.tone);
    this.tone.connect(this.l).connect(ears, 0, 0);
    this.tone.connect(this.r).connect(ears, 0, 1);
    ears.connect(out);
    this.ears = ears;
    this.parts = [];
    Object.assign(this, { ctx, k });
  }
  // the loops of the bike it plays now
  take(buffers) {
    if (this.buffers === buffers) return;
    this.buffers = buffers;
    this.hush();
    this.parts = buffers.map(({ rpm, buffer }) => {
      const s = this.ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      s.connect(g).connect(this.sum);
      s.start(0, (this.k * 0.17) % buffer.duration);
      return { rpm, s, g };
    });
  }
  hush() {
    for (const { s, g } of this.parts) {
      s.stop();
      g.disconnect();
    }
  }
  stop() {
    this.hush();
    this.ears.disconnect();
  }
}

export class Crowd {
  // aim(knob, value, seconds): turns a knob; out: where the sound goes; kinds:
  // the loops of each kind of bike
  constructor(ctx, out, kinds, aim) {
    this.aim = aim;
    this.buffers = new Map([...kinds].map(([id, list]) => [id, list.map(({ rpm, data }) => {
      const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buffer.copyToChannel(data, 0);
      return { rpm, buffer };
    })]));
    this.voices = Array.from({ length: VOICES }, (_, k) => new Voice(ctx, out, k));
  }

  // bikes: [{ id, bike: which kind, d, pan, rpm, load, shift, cut, behind }]: metres away, side
  // -1 .. 1, how much higher it sounds from coming near, whether it is
  // changing gear, and whether one hears its tail (1) or its nose (0)
  hear(bikes, helmet = false) {
    const { aim } = this;
    const near = bikes.filter((b) => b.d < HEARD).sort((a, b) => a.d - b.d).slice(0, VOICES);
    for (const v of this.voices) if (v.id !== null && !near.some((b) => b.id === v.id)) {
      v.id = null;
      aim(v.l.gain, 0, 0.05);
      aim(v.r.gain, 0, 0.05);
    }
    for (const b of near) {
      const v = this.voices.find((q) => q.id === b.id) || this.voices.find((q) => q.id === null);
      if (!v) continue;
      v.id = b.id;
      v.take(this.buffers.get(b.bike) || this.buffers.values().next().value);
      const rpm = max(700, b.rpm);
      // between which two loops
      let i = 0;
      while (i < v.parts.length - 2 && v.parts[i + 1].rpm < rpm) i++;
      const u = clamp(log(rpm / v.parts[i].rpm) / log(v.parts[i + 1].rpm / v.parts[i].rpm), 0, 1);
      v.parts.forEach((p, k) => {
        aim(p.g.gain, k === i ? cos((u * PI) / 2) : k === i + 1 ? sin((u * PI) / 2) : 0, 0.03);
        aim(p.s.playbackRate, clamp((rpm / p.rpm) * b.shift * v.odd, 0.05, 4), 0.03);
      });
      const fade = clamp((HEARD - b.d) / 40, 0, 1);
      const g = LOUD * min(1.5, (2.4 / max(1, b.d)) ** 0.72) * fade * (0.3 + 0.7 * b.load) * (b.cut ? 0.25 : 1) * (0.72 + 0.28 * b.behind) * (helmet ? 0.75 : 1);
      const a = ((clamp(b.pan, -1, 1) * 0.78 + 1) * PI) / 4;
      aim(v.l.gain, g * cos(a), 0.03);
      aim(v.r.gain, g * sin(a), 0.03);
      aim(v.tone.frequency, (helmet ? 2600 : 13000) * exp(-b.d / 90) * (0.55 + 0.45 * b.load) * (0.7 + 0.3 * b.behind) + 500, 0.05);
    }
  }

  stop() {
    for (const v of this.voices) v.stop();
  }
}

// How a bike at `to` = [x, y, z] from the camera sounds there. right: the
// camera's right hand; gone: its distance a moment (dt) ago, or null.
export function heardFrom(to, right, gone, dt) {
  const d = sqrt(to[0] ** 2 + to[1] ** 2 + to[2] ** 2);
  const side = (to[0] * right[0] + to[1] * right[1] + to[2] * right[2]) / max(0.5, d);
  const speed = gone === null || !(dt > 0) ? 0 : (d - gone) / dt; // + going away
  return { d, pan: sign(side) * min(1, abs(side) * min(1, d / 1.5)), shift: abs(speed) > 130 ? 1 : 343 / (343 + speed) };
}
