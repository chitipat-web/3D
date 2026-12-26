// Physical model of an engine as a sound source, computed sample by sample, of the
// bikes' four cylinders or the car's turbo V6: gas pressure in the cylinders over the crank angle, flow past
// the valves, pressure waves running back and forth in the exhaust and intake,
// and the noise of the moving parts. No recordings.
//
// Everything lives inside one function without outside references, because its
// source text is also what the audio thread runs (see engine-sound.js).
//
// k: what is different from the ZX-6R's, see `sound` in bikes.js. A pipe is
// [length, diameter in metres, how much of a wave is left at its end, and up to
// which pitch in Hz]: wool and holes swallow the high notes.
export function makeEngineDSP(k = {}) {
  const RAD = Math.PI / 180;
  const GAMMA = 1.35;
  const RGAS = 287;
  const PA = 101325; // outside air
  const T0 = 305; // intake air, K
  const RHO0 = PA / (RGAS * T0);
  const C0 = 350;

  // 636 cc: bore 67 mm, stroke 45.1 mm, compression 12.9; the 599 cc engines
  // have the same bore
  const BORE = k.bore || 0.067;
  const CRANK = (k.stroke || 0.0451) / 2;
  const ROD = k.rod || 0.0905;
  const PISTON = (Math.PI * BORE * BORE) / 4;
  const VC = (PISTON * CRANK * 2) / (k.squeeze ? k.squeeze - 1 : 11.9);
  // both valves of a kind: diameter, lift, and the crank angles they open and close at
  const { out: VOUT = [0.022, 0.0076, 116, 392], into: VIN = [0.027, 0.0088, 322, 608] } = k;
  // intake trumpets, and to what length they change at which revs
  const { horn: HORN = 0.105, short: SHORT = 0, shortAt: SHORT_AT = 0, duct: DUCT = [0.42, 0.068, 0.97, 5000] } = k;
  // no two cylinders are quite alike
  const TRIM = k.trim || [1.02, 0.985, 0.97, 1.025];
  // a valve lets less through the wrong way round
  const BACKWARD = 0.45;
  // teeth on the crankshaft's gear and on the rear sprocket; how loud the
  // valve gear and the gears are, and how high the castings ring
  const { teeth: TEETH = 40, rear: REAR = 43, tick: TICK = 1, whine: WHINE = 1, ring: RING = 1 } = k;
  // The exhausts, as `open` counts them: as built, slip-on silencer, short
  // open silencer, complete system without the box under the engine.
  const HEADS = { head: [0.333, 0.322, 0.327, 0.338], headD: 0.0355, pair: [0.296, 0.305], pairD: 0.042, box: [0.13, 0.1, 0.92, 2600], link: [0.66, 0.05, 0.97, 8000], jet: 0.012, pops: 0 };
  const PIPES = [
    { ...HEADS, body: [[0.105, 0.1, 0.9, 1500], [0.045, 0.045, 0.96, 3000], [0.08, 0.1, 0.9, 1700], [0.09, 0.042, 0.97, 5000]], ...k.stock },
    { ...HEADS, ...k.stock, jet: 0.045, pops: 1, body: [[0.36, 0.052, 0.86, 2600]], ...k.slip },
    { ...HEADS, ...k.stock, jet: 0.05, pops: 1.3, body: [[0.2, 0.054, 0.93, 4200]], ...k.gp },
    { ...HEADS, ...k.stock, flap: null, headD: 0.037, pairD: 0.044, box: [0.13, 0.052, 0.98, 9000], jet: 0.045, pops: 1.4, body: [[0.4, 0.054, 0.86, 2800]], ...k.full },
  ];
  // firing order 1-2-4-3: crank angle by which each cylinder runs behind no. 1
  const OFFSET = k.fire || [0, 180, 540, 360];
  const MANY = OFFSET.length;
  // which cylinders share a pipe: 1 + 4 and 2 + 3, or the banks of a vee
  const JOIN = k.join || [[0, 3], [1, 2]];
  // how many times the air outside its turbo packs in, how much air passes a
  // throttle, and how loud turbo and electric motor sing, Pa; what its turbine
  // holds back, Pa for (m3/s)2 of gas, the pressure in front of it and up to
  // which pitch it lets the pulses through; from which revs on fuel is rationed;
  // and how far the ear is from it all
  const { boost: BOOST = 1, breathe: BREATHE = 1, whistle: WHISTLE = 0, hum: HUM = 0, turbine: TURBINE = 0, press: PRESS = PA, smear: SMEAR = 2600, rich: RICH = 0, ear: EAR = 0.42, clack: CLACK = 16 } = k;

  // tables over the 720 degree cycle, 0 = top dead centre on the power stroke
  const STEP = 0.5;
  const N = 720 / STEP;
  const LNV = new Float64Array(N + 1);
  const VOL = new Float64Array(N + 1);
  const AEX = new Float64Array(N + 1);
  const AIN = new Float64Array(N + 1);
  const lift = (d, open, close) => (d <= open || d >= close ? 0 : Math.sin((Math.PI * (d - open)) / (close - open)) ** 1.7);
  for (let i = 0; i <= N; i++) {
    const d = i * STEP;
    const a = d * RAD;
    const s = CRANK * Math.sin(a);
    VOL[i] = VC + PISTON * (CRANK + ROD - (CRANK * Math.cos(a) + Math.sqrt(ROD * ROD - s * s)));
    LNV[i] = Math.log(VOL[i]);
    AEX[i] = 0.66 * 2 * Math.PI * VOUT[0] * VOUT[1] * lift(d, VOUT[2], VOUT[3]);
    AIN[i] = 0.66 * 2 * Math.PI * VIN[0] * VIN[1] * lift(d, VIN[2], VIN[3]);
  }

  // Waves under way through a pipe, each piece with the time it will arrive.
  // Strong compression travels faster than weak one, so the waves steepen on
  // the way (the rasp). What catches up with the piece before it takes it
  // along: a shock, which is where very strong waves lose their power.
  class Way {
    constructor(size) {
      this.t = new Float64Array(size);
      this.p = new Float64Array(size);
      this.mask = size - 1;
      this.a = 0; // the piece that arrived last ...
      this.b = 1; // ... and the end of the row
      this.t[0] = -1;
    }

    send(at, p) {
      const { t, mask } = this;
      let b = this.b;
      while (b - this.a > 1 && t[(b - 1) & mask] >= at) {
        b--;
        at = 0.5 * (at + t[b & mask]);
      }
      t[b & mask] = at;
      this.p[b & mask] = p;
      this.b = b + 1;
    }

    read(now) {
      const { t, p, mask } = this;
      let a = this.a;
      while (a + 1 < this.b && t[(a + 1) & mask] <= now) a++;
      this.a = a;
      const i = a & mask;
      if (a + 1 >= this.b) return p[i];
      const j = (a + 1) & mask;
      const f = (now - t[i]) / (t[j] - t[i]);
      return p[i] + (p[j] - p[i]) * (f > 1 ? 1 : f > 0 ? f : 0);
    }
  }

  // A length of pipe: one wave runs right, one left.
  class Pipe {
    constructor(fs, length, area, gain, cutoff, press) {
      this.fs = fs;
      this.length = length;
      this.area = area;
      this.gain = gain;
      this.cutoff = cutoff;
      const size = 1 << Math.ceil(Math.log2((length / 300) * fs * 2 + 16));
      this.r = new Way(size);
      this.l = new Way(size);
      this.w = 0;
      this.fr = 0;
      this.fl = 0;
      this.steep = 0.87 / (press || PA);
      this.gas(300);
    }

    // speed of sound and density follow the gas temperature
    gas(T) {
      const c = Math.sqrt(1.37 * RGAS * T);
      this.rho = PA / (RGAS * T);
      this.z = (this.rho * c) / this.area;
      this.d = Math.max(2, (this.length / c) * this.fs - 1);
      this.k = 1 - Math.exp((-2 * Math.PI * this.cutoff) / this.fs);
    }

    // waves that arrive at the right and at the left end
    pull() {
      const { k, w } = this;
      this.fr += k * (this.r.read(w) - this.fr);
      this.fl += k * (this.l.read(w) - this.fl);
      this.atR = this.fr * this.gain;
      this.atL = this.fl * this.gain;
    }

    // waves sent in at the left and at the right end
    push(fromL, fromR) {
      const { d, steep } = this;
      const w = ++this.w;
      let q = steep * fromL;
      this.r.send(w + Math.max(1, d * (1 - (q > 0.3 ? 0.3 : q < -0.3 ? -0.3 : q))), fromL);
      q = steep * fromR;
      this.l.send(w + Math.max(1, d * (1 - (q > 0.3 ? 0.3 : q < -0.3 ? -0.3 : q))), fromR);
    }
  }

  // a resonance of the castings, struck by the moving parts
  class Mode {
    constructor(fs, f, q, g) {
      const w = (2 * Math.PI * f) / fs;
      const r = Math.exp(-w / (2 * q));
      this.a = 2 * r * Math.cos(w);
      this.b = -r * r;
      this.g = g * (1 - r);
      this.y = 0;
      this.y1 = 0;
    }

    run(x) {
      const y = this.g * x + this.a * this.y + this.b * this.y1;
      this.y1 = this.y;
      this.y = y;
      return y;
    }
  }

  // flow through an opening from pressure difference d: U = k sqrt(d - z U)
  const orifice = (k, d, z) => {
    if (k <= 0) return 0;
    const s = d < 0 ? -1 : 1;
    const kk = k * k;
    const b = kk * z;
    return s * 0.5 * (Math.sqrt(b * b + 4 * kk * d * s) - b);
  };

  return class EngineDSP {
    constructor(fs, seed) {
      this.fs = fs;
      this.h = 1 / fs;
      this.seed = seed || 20190636;
      // what the rider and the engine management ask for
      this.p = { rpm: 0, throttle: 0, spark: 0, fuel: 1, open: 0, starter: 0, speed: 0, quiet: 0, motor: 0.5, sway: 1 };
      this.chain = 0;
      this.speed = 0;
      this.rpm = 0;
      this.thr = 0;
      this.phase = 0;
      this.temp = 520;
      const cyl = [];
      for (let i = 0; i < MANY; i++) {
        const deg = (720 - OFFSET[i]) % 720;
        const V = VOL[Math.round(deg / STEP)];
        cyl.push({
          deg, P: PA, m: (PA * V) / (RGAS * 400), air: 0, lnV: LNV[Math.round(deg / STEP)],
          raw: 0, Q: 0, x: 0, start: 0, dur: 55, port: PA, burnt: 1,
          trim: TRIM[i % TRIM.length],
        });
      }
      this.cyl = cyl;
      this.systems = []; // the exhausts that have been fitted
      this.fitted = -1;
      this.flap = 1;
      // intake: a trumpet per cylinder, airbox, ram duct
      this.horn = OFFSET.map(() => HORN).map((l) => this.pipe(l, 0.041, 0.985, 9000));
      this.duct = this.pipe(...DUCT);
      for (const q of this.horn.concat([this.duct])) q.gas(T0);
      this.airbox = 0;
      this.endI = { lp: 0, u: 0 };
      this.boxPrev = 0;
      // castings and moving parts
      this.modes = [[640, 9, 1.0], [1180, 12, 0.9], [1930, 14, 0.8], [2850, 16, 0.9], [4150, 18, 0.75], [5900, 18, 0.5], [7800, 16, 0.3]].map(([f, q, g]) => new Mode(fs, f * RING, q, g));
      this.fed = 1;
      this.sparked = false;
      this.tug = 0;
      this.sway = 0;
      this.tick = 0;
      this.mesh = 0;
      this.meshWob = 0;
      this.whirr = 0;
      this.motor = 0;
      this.pPrev = 0;
      this.spool = 0; // the turbo, 0..1
      this.past = 0; // the gas behind the turbine
      this.sigh = 0; // the air it is left with when the throttle shuts
      this.sing = 0;
      this.buzz = 0;
      // unburnt mixture in the exhaust and the bangs it makes
      this.wet = 0;
      this.shut = 0;
      this.rest = 0;
      this.pop = 0;
      this.popDecay = 0;
      this.n1 = 0;
      this.n2 = 0;
      this.n3 = 0;
      this.hs = 0;
      this.power = 0;
      this.level = -20;
      this.want = 1;
      this.gain = 1;
      this.count = 0;
      this.fit();
    }

    pipe(l, d, g, f, press) {
      return new Pipe(this.fs, l, (Math.PI * d * d) / 4, g, f, press);
    }

    // The exhaust that is asked for: four headers, two pairs, box under the
    // engine, link pipe, and the pieces of the silencer.
    fit() {
      const { open, quiet } = this.p;
      const n = (open > 0 ? Math.min(3, Math.round(open)) : 0) + (quiet && open > 0 ? 4 : 0);
      if (n === this.fitted) return;
      this.fitted = n;
      const s = PIPES[n & 3];
      this.x = this.systems[n] ??= (() => {
        const head = s.head.map((l) => this.pipe(l, s.headD, 0.97, 9000, PRESS));
        const pair = s.pair.map((l) => this.pipe(l, s.pairD, 0.97, 9000, PRESS));
        const box = this.pipe(...s.box, PRESS);
        const link = this.pipe(...s.link);
        // the insert that quietens an open silencer: a narrow way out
        const body = (n > 3 ? s.body.map(([l, d, g, f], i, { length }) => (i === length - 1 ? [l, d * 0.8, g * 0.86, f * 0.72] : [l, d, g, f])) : s.body).map((q) => this.pipe(...q));
        return { head, pair, box, link, body, end: { lp: 0, u: 0 }, all: [...head, ...pair, box, link, ...body], flap: s.flap, jet: n > 3 ? s.jet * 0.7 : s.jet, pops: s.pops };
      })();
      this.setGas();
    }

    rnd() {
      // xorshift: the same run every time, and no lock on the audio thread
      let s = this.seed;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      this.seed = s;
      return (s >>> 0) / 2147483648 - 1;
    }

    set(q) {
      Object.assign(this.p, q);
      this.fit();
    }

    setGas() {
      // the gas cools on its way back
      const T = this.temp;
      const { head, pair, box, link, body, flap } = this.x;
      for (const q of head) q.gas(T);
      for (const q of pair) q.gas(T * 0.95);
      box.gas(T * 0.88);
      link.gas(T * 0.8);
      for (const q of body) q.gas(T * 0.7);
      // a valve in the pipe, nearly shut at low revs
      this.flap = flap ? flap[0] + (1 - flap[0]) * Math.min(1, Math.max(0, (this.rpm - flap[1]) / (flap[2] - flap[1]))) : 1;
      // trumpets that grow shorter at high revs, within a third of a second
      if (SHORT) {
        const goal = this.rpm > SHORT_AT ? SHORT : this.rpm < SHORT_AT - 400 ? HORN : this.goal || HORN;
        this.goal = goal;
        for (const q of this.horn) if (Math.abs(goal - q.length) > 1e-5) {
          q.length += (goal - q.length) * (1 - Math.exp((-256 * this.h) / 0.11));
          q.gas(T0);
        }
      }
    }

    // open end of a pipe: the wave turns back inverted, high notes escape
    mouth(e, q, x, cut) {
      e.lp += cut * (x - e.lp);
      const back = -0.985 * e.lp;
      const u = (x - back) / q.z;
      e.out = u - e.u;
      e.u = u;
      return back;
    }

    // Fills three channels: exhaust, intake, machine. n samples.
    process(out, n) {
      const { p, h, fs, cyl, horn, modes } = this;
      const { head, pair, box, link, body, end, all, jet, pops } = this.x;
      const kr = 1 - Math.exp(-h / 0.014);
      const kt = 1 - Math.exp(-h / 0.012);
      const cutEnd = 1 - Math.exp((-2 * Math.PI * 2600) / fs);
      const cutIn = 1 - Math.exp((-2 * Math.PI * 1500) / fs);
      const tugs = 1 - Math.exp((-2 * Math.PI * 9) / fs);
      const smear = 1 - Math.exp((-2 * Math.PI * SMEAR) / fs);
      const hornSum = MANY / horn[0].z;
      const kBox = (h * RHO0 * C0 * C0) / 0.0078;
      const twoPi = 2 * Math.PI;
      for (let i = 0; i < n; i++) {
        if ((this.count++ & 255) === 0) {
          // exhaust temperature follows load and speed within a second or so
          const load = p.spark ? this.thr : 0;
          const goal = 480 + 170 * Math.min(1, this.rpm / 9000) + 420 * load * Math.min(1, this.rpm / 5000 + 0.3);
          this.temp += (goal - this.temp) * (1 - Math.exp((-256 * h) / 0.9));
          this.setGas();
          this.rest -= 256 * h;
          // throttle shut at high revs: leftovers catch fire in the pipe for a moment
          if (this.thr > 0.35) this.shut = 1.1;
          else if (this.thr < 0.06 && this.shut > 0) {
            this.shut -= 256 * h;
            if (this.rpm > 3800 && this.rnd() * 0.5 + 0.5 < 256 * h * (pops ? 9 * pops : 0.5) * Math.min(1, this.shut + 0.2)) {
              this.wet = Math.max(this.wet, (pops ? 0.5 : 0.25) * (0.5 + 0.5 * Math.abs(this.rnd())));
              this.bang();
            }
          }
        }
        this.rpm += kr * (p.rpm - this.rpm);
        this.thr += kt * (p.throttle - this.thr);
        this.speed += kt * (p.speed - this.speed);
        const rpm = this.rpm;
        // each compression holds the crank back; much on the starter, a little at idle
        const ripple = p.starter > 0 ? 0.3 : Math.min(0.12, 3e4 / (rpm * rpm + 1));
        const white = this.rnd();
        // No engine turns as evenly as a clock: tyre, chain and road tug at it,
        // and no two bursts push alike. A few thousandths, a few times a second.
        this.tug += tugs * (white - this.tug);
        this.sway += tugs * (this.tug - this.sway);
        const wdeg = rpm * 6 * h * (1 + ripple * Math.sin(2 * RAD * cyl[0].deg) + p.sway * this.sway * (this.speed > 1 ? 0.4 - 0.15 * this.thr : 0.14)); // degrees per sample
        this.n1 += 0.35 * (white - this.n1);
        this.n2 += 0.08 * (white - this.n2);
        this.n3 += 0.0015 * (white - this.n3);
        this.hs += 0.4 * (this.n1 - this.n2 - this.hs);
        const hiss = this.hs;

        const thr = this.thr < 0 ? 0 : this.thr;
        // opening of each 38 mm throttle body; closed leaves the idle air
        // (on the overrun a bypass lets in a little more)
        const At = 1.9e-6 * Math.max(1, rpm / 1700) ** 1.3 + BREATHE * 8.6e-4 * thr ** 1.7;
        let PI = PA; // in front of the throttles
        if (BOOST > 1) {
          const goal = Math.min(1, rpm / 9500) * (0.25 + 0.75 * thr);
          this.spool += (goal - this.spool) * h * (goal > this.spool ? 9 : 2.2);
          PI += PA * (BOOST * (RICH && rpm > RICH ? RICH / rpm : 1) - 1) * this.spool * thr;
          this.sigh = thr < 0.12 ? this.sigh * (1 - 5 * h) : Math.min(1, this.sigh + h * 6 * this.spool);
        }

        // dogs of the gearbox letting go and catching
        const sparked = p.spark > 0.5;
        const clack = sparked !== this.sparked && this.speed > 3 ? CLACK * (sparked ? 1 : 0.6) : 0;
        this.sparked = sparked;

        for (const q of all) q.pull();
        for (const q of horn) q.pull();
        this.duct.pull();

        let knock = 0;
        let strike = clack;
        let boxIn = 0;
        for (let c = 0; c < MANY; c++) {
          const y = cyl[c];
          const old = y.deg;
          let deg = old + wdeg;
          if (deg >= 720) deg -= 720;
          y.deg = deg;
          const t = deg / STEP;
          const j = t | 0;
          const f = t - j;
          const lnV = LNV[j] + (LNV[j + 1] - LNV[j]) * f;
          const V = VOL[j] + (VOL[j + 1] - VOL[j]) * f;
          // piston work
          const e = (GAMMA * (lnV - y.lnV)) / 2;
          y.lnV = lnV;
          let P = (y.P * (1 - e)) / (1 + e);
          // heat lost to the walls
          P -= (P - (y.m * RGAS * 430) / V) * 38 * h;

          // spark: decides how this one burns
          if (old < 690 && deg >= 690 && wdeg > 0) {
            const calm = Math.min(1, rpm / 4500) * (0.45 + 0.55 * thr);
            const rough = 0.15 - 0.115 * calm;
            const r = (this.rnd() + this.rnd() + this.rnd()) / 3;
            // shut throttle, falling revs: too little mixture to burn every time
            const lean = thr < 0.03 && rpm > 2300 && this.rnd() > 0.1;
            const lit = p.spark > 0.5 && p.fuel > 0.5 && y.air > 2.2e-6 && !lean;
            y.raw = !lit && p.fuel > 0.5 ? 1 : 0;
            y.Q = lit ? y.air * 2.25e6 * y.trim * Math.max(0.12, 1 + 1.9 * rough * r) : 0;
            y.start = 692 + 14 * rough * this.rnd() + (rpm < 2500 ? 8 : 0);
            y.dur = 52 + 26 * (1 - calm) + 40 * rough * this.rnd();
            y.x = 0;
            if (lit) {
              y.air = 0;
              // fire reaches the wet exhaust: nearly always after an ignition cut
              // under power, now and then on a shut throttle
              const odds = thr > 0.3 ? 0.9 : pops ? 0.12 * pops : 0.006;
              if (this.wet > 0.2 && this.rest <= 0 && this.rnd() * 0.5 + 0.5 < odds) this.bang();
            }
          }
          if (y.Q > 0) {
            let d = deg - y.start;
            if (d < -360) d += 720;
            if (d > 0) {
              const u = d / y.dur;
              const x = u > 1.4 ? 1 : 1 - Math.exp(-5 * u * u * u);
              const dp = ((GAMMA - 1) * y.Q * (x - y.x)) / V;
              P += dp;
              knock += dp;
              y.x = x;
              if (u > 1.4) y.Q = 0;
            }
          }

          // exhaust valve into its header
          const q = head[c];
          const ae = AEX[j] + (AEX[j + 1] - AEX[j]) * f;
          const back = q.atL;
          let U = 0;
          if (ae > 0) {
            const D = P - PA - 2 * back;
            const rho = D > 0 ? y.m / V : q.rho;
            const k = (ae * Math.sqrt(2 * rho)) / q.rho;
            const zc = (GAMMA * P * h * q.rho) / y.m;
            U = orifice(k, D, q.z + zc);
            const choke = k * Math.sqrt(0.46 * P);
            if (U > choke) U = choke;
            else if (U < 0) U = Math.max(U * BACKWARD, -k * Math.sqrt(0.46 * PA));
            const dm = U * q.rho * h;
            if (U > 0) {
              P -= (GAMMA * P * dm) / y.m;
              // mixture that never burnt goes out with it
              if (y.air > 0) {
                const s = (y.air * dm) / y.m;
                y.air -= s;
                if (y.raw) this.wet += s * 5200;
              }
            } else P -= (GAMMA * PA * U * h) / V;
            y.m = Math.max(1e-6, y.m - dm);
          }
          // turbulence behind the valve rides on the flow
          q.send = back + q.z * U * (1 + 0.12 * hiss);

          // intake valve from the port, port from the throttle and trumpet
          const g = horn[c];
          const ai = AIN[j] + (AIN[j + 1] - AIN[j]) * f;
          const zp = (GAMMA * y.port * h) / 5.5e-5;
          if (ai > 0) {
            const D = y.port - P;
            const rho = D > 0 ? y.port / (RGAS * T0) : y.m / V;
            const k = ai * Math.sqrt(2 / rho);
            let W = orifice(k, D, zp + (GAMMA * P * h) / V);
            const choke = k * Math.sqrt(0.46 * (D > 0 ? y.port : P));
            if (W > choke) W = choke;
            else if (W < -choke) W = -choke;
            const dm = W * rho * h;
            P += (GAMMA * (D > 0 ? y.port : P) * W * h) / V;
            y.port -= (GAMMA * y.port * W * h) / 5.5e-5;
            y.m = Math.max(1e-6, y.m + dm);
            y.air = Math.max(0, y.air + (dm > 0 ? dm : dm * 0.5));
          }
          const D = PI + 2 * g.atL - y.port;
          const kq = At * Math.sqrt(2 / RHO0);
          let W = orifice(kq, D, g.z + zp);
          const choke = kq * Math.sqrt(0.46 * PI);
          if (W > choke) W = choke;
          y.port += (GAMMA * PI * W * h) / 5.5e-5;
          g.send = g.atL - g.z * W * (1 + 0.1 * hiss);
          boxIn += (2 * g.atR) / g.z;

          y.P = P < 2000 ? 2000 : P;
          // valves landing on their seats, cams meeting the followers
          if ((old < 392 && deg >= 392) || (old < 608 && deg >= 608)) strike += 1 + 0.4 * this.rnd();
          else if ((old < 116 && deg >= 116) || (old < 322 && deg >= 322)) strike += 0.5 + 0.25 * this.rnd();
        }

        // ---- exhaust network
        for (let s = 0; s < 2; s++) {
          const o = pair[s];
          let flow = 0;
          let give = 0;
          for (const c of JOIN[s]) {
            const a = head[c];
            flow += a.atR / a.z;
            give += 1 / a.z;
          }
          const pj = (2 * (flow + o.atL / o.z)) / (give + 1 / o.z);
          for (const c of JOIN[s]) head[c].push(head[c].send, pj - head[c].atR);
          o.send = pj - o.atL;
        }
        // a bang in the box
        let burst = 0;
        if (this.pop > 1) {
          burst = this.pop * (0.55 + 1.5 * this.n1);
          this.pop *= this.popDecay;
        }
        const [a, b] = pair;
        let pj = (2 * (a.atR / a.z + b.atR / b.z + box.atL / box.z)) / (1 / a.z + 1 / b.z + 1 / box.z);
        a.push(a.send, pj - a.atR);
        b.push(b.send, pj - b.atR);
        const boxL = pj - box.atL + burst;
        let send;
        if (TURBINE) {
          // the blades of a turbine let through what the pressure in front of
          // them presses through, and turn the rest of a pulse back
          const s = 2 * (box.atR - link.atL);
          const z = box.z + link.z;
          const u = (Math.sqrt(z * z + 4 * TURBINE * Math.abs(s)) - z) / (2 * TURBINE) * (s < 0 ? -1 : 1);
          this.past += smear * (u - this.past); // its scroll and blades smooth what passes
          box.push(boxL, box.atR - box.z * u + burst);
          send = link.atL + link.z * this.past * (1 + 0.1 * hiss);
        } else {
          pj = (2 * (box.atR / box.z + link.atL / link.z)) / (1 / box.z + 1 / link.z);
          box.push(boxL, pj - box.atR + burst);
          send = (pj - link.atL) * this.flap;
        }
        // through the silencer, piece by piece, and out
        let last = link;
        for (const q of body) {
          pj = (2 * (last.atR / last.z + q.atL / q.z)) / (1 / last.z + 1 / q.z);
          last.push(send, pj - last.atR);
          send = pj - q.atL;
          last = q;
        }
        last.push(send, this.mouth(end, last, last.atR, cutEnd));
        const v = end.u / last.area; // speed of the jet
        let ex = end.out * fs + v * Math.abs(v) * hiss * jet;
        // sound pressure one metre away, Pa
        // (without fuel the pipes would still ring too loudly at some revs: held
        // down so that an engine that is dragged along is quieter than one that pulls)
        this.fed += kt * ((p.fuel > 0.5 ? 1 : 0.62) - this.fed);
        ex *= (this.fed * RHO0) / (4 * Math.PI);

        // ---- intake network
        const duct = this.duct;
        const air = (this.airbox + kBox * (boxIn + (2 * duct.atL) / duct.z)) / (1 + kBox * (hornSum + 1 / duct.z));
        for (let c = 0; c < MANY; c++) horn[c].push(horn[c].send, air - horn[c].atR);
        duct.push(air - duct.atL, this.mouth(this.endI, duct, duct.atR, cutIn));
        // the mouth of the duct, and the thin walls of the airbox
        const vi = this.endI.u / duct.area;
        const into = this.endI.out * fs * (RHO0 / (4 * Math.PI)) + (air - this.airbox) * fs * 7e-7 + air * 9e-4 + vi * Math.abs(vi) * hiss * 0.0012;
        this.airbox = air;

        // ---- machine: valve gear, gears, chain, combustion shaking the block
        const spin = rpm / 1000;
        this.tick = this.tick * 0.9 + strike * (0.08 + 0.05 * spin ** 1.25);
        const hit = TICK * this.tick * (1 + 0.8 * white) + knock * 2.6e-6 + (this.pop > 1 ? burst * 1e-5 : 0);
        let mech = 0;
        for (const m of modes) mech += m.run(hit);
        // straight-cut primary gear; its load wobbles
        this.mesh += (TEETH * rpm * h) / 60;
        this.mesh -= Math.floor(this.mesh);
        this.whirr += (18 * rpm * h) / 60;
        this.whirr -= Math.floor(this.whirr);
        this.meshWob += 0.0008 * (white - this.meshWob);
        const wob = 1 + 9 * this.meshWob;
        mech += WHINE * 0.0012 * spin * wob * Math.sin(twoPi * this.mesh) * (0.5 + thr) + 0.002 * spin ** 0.8 * wob * Math.sin(twoPi * this.whirr);
        if (this.speed > 0.5) {
          // drive chain running over the rear sprocket
          this.chain += (this.speed * 0.521 * REAR * h) * (1 + 0.6 * this.n3);
          this.chain -= Math.floor(this.chain);
          mech += Math.min(1, this.speed / 45) * 0.05 * (Math.sin(twoPi * this.chain) * (0.35 + thr) + 1.6 * hiss) * wob;
        }
        if (WHISTLE) {
          // the turbo's shaft, up to 125,000 a minute: its own note, and the saw
          // of its blade tips once they run faster than sound. It sighs when the throttle shuts.
          this.sing += (180 + 1900 * this.spool) * h * (1 + 0.03 * this.n3);
          this.sing -= Math.floor(this.sing);
          const s = this.spool * this.spool;
          const w = twoPi * this.sing;
          const saw = s * s;
          mech += WHISTLE * (s * Math.sin(w) + saw * (0.45 * Math.sin(2 * w + 1) + 0.5 * Math.sin(3 * w + 2) + 0.3 * Math.sin(4 * w)) + hiss * (3 * s + (thr < 0.12 ? 22 * this.sigh : 0)));
        }
        if (HUM && this.speed > 0.5) {
          // the electric motor on the crankshaft, driving or charging
          this.buzz += ((rpm / 60) * 16 * h); // it turns four times as fast, with four pairs of poles
          this.buzz -= Math.floor(this.buzz);
          const w = twoPi * this.buzz;
          mech += HUM * p.motor * (Math.sin(w) + 0.5 * Math.sin(2 * w + 0.6) + 0.3 * Math.sin(3 * w)) * wob;
        }
        if (p.starter > 0) {
          // starter motor: gears singing, slowed by each compression
          this.motor += ((560 + 1.35 * rpm) * h) * (1 + 0.5 * this.n3);
          this.motor -= Math.floor(this.motor);
          const s = Math.sin(twoPi * this.motor);
          mech += p.starter * (0.05 * s * Math.abs(s) + 0.035 * Math.sin(2 * twoPi * this.motor) + 0.02 * Math.sin(5.02 * twoPi * this.motor) + 0.035 * hiss);
        }

        this.wet *= 1 - h * 1.4;
        if (this.wet > 1) this.wet = 1;

        // The ear (and a camera's microphone) evens out loud and quiet: 40 dB
        // between idle and full throttle become about 18. It takes its time
        // about it: when the throttle shuts, the sound really falls away.
        const sum = ex + into + mech;
        this.power += sum * sum;
        if ((this.count & 63) === 0) {
          const db = 10 * Math.log10(this.power / 64 + 1e-7);
          this.power = 0;
          this.level += (db > this.level ? 0.045 : 0.0012) * (db - this.level);
          this.want = EAR * 10 ** ((-0.55 * this.level) / 20);
        }
        this.gain += 0.004 * (this.want - this.gain);
        const gain = this.gain;
        out[0][i] = ex * gain;
        out[1][i] = into * gain;
        out[2][i] = mech * gain;
        if (out[3]) out[3][i] = ex;
      }
    }

    // nothing turning: no need to compute
    still() {
      return this.p.rpm < 1 && this.rpm < 4;
    }

    bang() {
      const s = 0.35 + 0.65 * Math.abs(this.rnd());
      this.pop = this.wet * s * (this.x.pops ? 52000 : 24000);
      this.popDecay = Math.exp(-this.h / (0.0014 + 0.003 * Math.abs(this.rnd())));
      this.wet *= 0.3;
      this.rest = 0.03 + 0.09 * Math.abs(this.rnd());
    }
  };
}
