// Sounds of the ground and of the people, made here once and then played over
// and over by engine-sound.js. No recordings. All of them: Float32Arrays that
// end where they begin.
const { PI, exp, floor, random, sin, sqrt } = Math;
const TAU = 2 * PI;

export const RATE = 24000;
export const KERB_TEETH = 24; // in one round of the kerb's sound

const even = (x, to) => {
  let sum = 0;
  for (const v of x) sum += v * v;
  const k = to / sqrt(sum / x.length + 1e-12);
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
};
// adds a sound of n samples from sample `at` on; what runs over the end goes on at the beginning
const lay = (x, at, n, f) => {
  for (let i = 0; i < n; i++) x[(at + i) % x.length] += f(i / RATE, i / n);
};

// Tyres over the teeth of a kerb: a dull blow for each, no two quite alike.
export function kerb() {
  const x = new Float32Array(RATE);
  const each = RATE / KERB_TEETH;
  let lp = 0;
  for (let k = 0; k < KERB_TEETH; k++) {
    const hard = 0.75 + 0.5 * random();
    const f = 88 + 14 * random();
    lay(x, floor((k + 0.08 * random()) * each), floor(RATE * 0.07), (t) => {
      lp += 0.22 * (random() * 2 - 1 - lp);
      return hard * (exp(-t * 62) * sin(TAU * f * t) + 0.55 * exp(-t * 150) * sin(TAU * 310 * t) + 1.1 * lp * exp(-t * 90));
    });
  }
  return even(x, 0.2);
}

// Gravel: stones against tyres, belly and each other, over a dull grinding.
export function gravel() {
  const x = new Float32Array(RATE * 2);
  let [a, b] = [0, 0];
  for (let i = 0; i < x.length; i++) {
    a += 0.09 * (random() * 2 - 1 - a);
    b += 0.02 * (a - b);
    x[i] = 1.1 * (a - b);
  }
  for (let k = 0; k < 1500; k++) {
    const f = 700 + 4600 * random() ** 2;
    const loud = 0.02 + 0.5 * random() ** 5;
    const fall = 260 + 700 * random();
    lay(x, floor(random() * x.length), floor(RATE * 0.012), (t) => loud * exp(-t * fall) * sin(TAU * f * t));
  }
  for (let i = 0; i < 400; i++) { // no step where it starts again
    const k = i / 400;
    x[i] = x[i] * k + x[x.length - 400 + i] * (1 - k);
  }
  return even(x.slice(0, x.length - 400), 0.2);
}

// People on a stand: a murmur, clapping, and shouts that rise and fall, each
// with a throat of its own. In small pieces of work, so that nothing stutters.
export async function people(wait = () => {}) {
  const x = new Float32Array(RATE * 6);
  let [a, b] = [0, 0];
  for (let i = 0; i < x.length; i++) {
    a += 0.2 * (random() * 2 - 1 - a);
    b += 0.06 * (a - b);
    x[i] = 0.55 * (a - b);
  }
  for (let k = 0; k < 90; k++) {
    if (k % 2 === 0) await wait();
    const pitch = (random() < 0.4 ? 230 : 135) * (0.85 + 0.6 * random());
    const long = 0.35 + 1.1 * random();
    const up = 1.1 + 0.45 * random();
    const [f1, f2] = [480 + 420 * random(), 1000 + 900 * random()];
    const loud = 0.05 + 0.12 * random() ** 2;
    let turn = random();
    const tune = Array.from({ length: 7 }, (_, h) => {
      const f = pitch * 1.25 * (h + 1);
      return exp(-(((f - f1) / 190) ** 2)) + 0.5 * exp(-(((f - f2) / 260) ** 2)) + 0.03;
    });
    lay(x, floor(random() * x.length), floor(RATE * long), (t, u) => {
      turn += (pitch * (1 + (up - 1) * sin(PI * u)) * (1 + 0.012 * sin(TAU * 5.5 * t))) / RATE;
      let s = 0;
      for (let h = 0; h < 7; h++) s += tune[h] * sin(TAU * turn * (h + 1));
      return loud * sin(PI * u) ** 0.7 * s;
    });
  }
  await wait();
  for (let k = 0; k < 420; k++) { // hands
    const loud = 0.03 + 0.12 * random() ** 3;
    const f = 900 + 900 * random();
    lay(x, floor(random() * x.length), floor(RATE * 0.014), (t) => loud * exp(-t * 330) * (sin(TAU * f * t) + 0.8 * (random() * 2 - 1)));
  }
  for (let i = 0; i < 1200; i++) {
    const k = i / 1200;
    x[i] = x[i] * k + x[x.length - 1200 + i] * (1 - k);
  }
  return even(x.slice(0, x.length - 1200), 0.16);
}
