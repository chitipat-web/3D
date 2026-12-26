// Checks of the circuit's hills and banked corners, and what they do to a bike.
//   node tools/check-track.mjs
import { course, track as t } from './each-course.mjs';
import { RideSim, STOCK, ROAD_HALF } from '../src/ride-physics.js';
import { REACH, WALL, bedEnd, bedStart, country, footing, shoulder } from '../src/ride-ground.js';

const fails = [];
const check = (name, value, lo, hi, unit = '') => {
  const ok = value >= lo && value <= hi;
  if (!ok) fails.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${Number(value).toFixed(3)}${unit} (${lo} to ${hi})`);
};
const max = (a) => a.reduce((m, v) => Math.max(m, v), -Infinity);
const min = (a) => a.reduce((m, v) => Math.min(m, v), Infinity);

const tight = course.id === 'monza'; // its first chicane turns within 14 m

// how high it goes, m, how steeply, %, its longest straight, m, and how round its crests are, m
const LIE = { hills: [[25, 45], [6, 11], [300, 900], [700, 4000]], straight: [[15, 30], [2, 6], [1150, 1500], [700, 4000]], buriram: [[1, 5], [0.05, 1], [850, 1100], [4000, 1e6]], monza: [[11, 16], [0.8, 4], [1000, 1500], [700, 1e6]] }[course.id];
check('highest above the lowest point', max(t.h) - min(t.h), ...LIE[0], ' m');
check('steepest climb', max(t.climb) * 100, ...LIE[1], ' %');
check('steepest way down', -min(t.climb) * 100, ...LIE[1], ' %');
{
  // the longest stretch without a corner, and how fast the line is there
  const bends = t.corners.map((c, k, all) => ({ from: c.b, to: all[k + 1]?.a ?? all[0].a + t.n }));
  const long = bends.reduce((m, q) => (q.to - q.from > m.to - m.from ? q : m));
  check('longest straight', (long.to - long.from) * t.step, ...LIE[2], ' m');
}
check('sharpest crest', -1 / min(t.hollow), ...LIE[3], ' m radius');
check('deepest dip', 1 / max(t.hollow), ...LIE[3], ' m radius');
check('level by the stands', max([...Array(76).keys()].map((i) => Math.abs(t.h[t.at(i - 38)]))), 0, 0.03, ' m');

// corners fall away to the inside
let wrong = 0;
let help = 0;
t.k.forEach((k, i) => {
  if (Math.abs(k) > 1 / 90 && t.bank[i] * k <= 0) wrong++;
  help = Math.max(help, Math.abs(t.bank[i]));
});
check('tight corners banked the wrong way', wrong, 0, 0, ' samples');
check('steepest banking', help * 100, 5, 10, ' %');

// one smooth surface: the bike's height is the mesh's, without steps
let step = 0;
let gap = 0;
let slope = 0;
for (let i = 0; i < t.n; i++) for (const off of [1 - t.wall(i, -1), -ROAD_HALF, 0, ROAD_HALF, t.wall(i, 1) - 1]) {
  const [x0, z0] = t.point(i, off);
  const [x1, z1] = t.point(i + 1, off);
  let last = null;
  for (let q = 0; q <= 10; q++) {
    const p = t.locate(x0 + ((x1 - x0) * q) / 10, z0 + ((z1 - z0) * q) / 10, i);
    const s = t.surface(p);
    if (q % 10 === 0) gap = Math.max(gap, Math.abs(s.y - t.height(i + q / 10, off)));
    if (last) {
      step = Math.max(step, Math.abs(s.y - last.y));
      slope = Math.max(slope, Math.abs(s.climb - last.climb));
    }
    last = { ...s };
  }
}
check('bike above or below the road as drawn', gap, 0, 0.002, ' m');
check('largest step in 20 cm', step, 0, 0.02, ' m');
check('largest change of slope in 20 cm', slope * 100, 0, tight ? 1.2 : 0.4, ' %'); // the most of it far off the road, inside the chicane

// the shoulder runs into the country round it
let edge = 0;
let steep = 0;
for (let i = 0; i < t.n; i += 5) for (const s of [-1, 1]) {
  const far = t.wall(i, s) + REACH;
  const [x, z] = t.point(i, s * far);
  edge = Math.max(edge, Math.abs(shoulder(t, i, s * far) - country(t, x, z).y));
  for (let d = 6; d < far; d += 2) steep = Math.max(steep, Math.abs(shoulder(t, i, s * (d + 2)) - shoulder(t, i, s * d)) / 2);
}
check('shoulder meets the grass', edge, 0, 0.001, ' m');
check('steepest shoulder', steep * 100, 0, 25, ' %');

// barriers: never on the road, further back outside corners, in smooth lines
{
  const both = [...t.edge.l, ...t.edge.r];
  check('barrier nearest to the road', min(both), ROAD_HALF + 3, WALL, ' m');
  check('sharpest turn of the barrier line', max([t.edge.l, t.edge.r].flatMap((e) => [...e].map((v, i) => Math.abs(e[t.at(i + 1)] - v) / t.step))), 0, tight ? 1 : 0.6);
  check('least run-off outside a corner', min(t.corners.map((c) => max(Array.from({ length: c.b - c.a }, (_, j) => t.wall(c.a + j, c.out))))), 20, 40, ' m');
  // behind the barrier there is room before the next part of the circuit
  let room = 60;
  for (let i = 0; i < t.n; i += 3) for (const s of [-1, 1]) {
    const [x, z] = t.point(i, s * t.wall(i, s));
    for (let j = 45; j < t.n - 45; j += 3) {
      const o = t.at(i + j);
      const d = Math.hypot(t.x[o] - x, t.z[o] - z);
      if (d < 60) room = Math.min(room, d - t.wall(o, (x - t.x[o]) * Math.sin(t.yaw[o]) + (z - t.z[o]) * Math.cos(t.yaw[o])));
    }
  }
  check('room between two barriers', room, 12, 1e4, ' m');
  const on = (i, off) => footing(t, { i: t.at(i), off });
  const wrongs = t.corners.filter((c) => {
    const i = (c.a + c.b) >> 1;
    return on(i, 0) !== 'road' || on(i, c.out * 6.5) !== 'kerb' || on(i, c.out * (bedStart(c, i) + 1)) !== c.kind || on(i, c.out * (bedEnd(t, c, i) - 1)) !== c.kind || on(i, -c.out * 9) !== 'grass';
  });
  check('corners without kerb, bed or grass where they belong', wrongs.length, 0, 0);
}

// rolling to a stop from 25 m/s without touching the brakes
{
  const reach = (kind) => {
    const c = t.corners.find((q) => q.kind === (kind === 'gravel' ? 'gravel' : 'paved'));
    const s = new RideSim(t, STOCK, false);
    s.reset((c.a + c.b) >> 1);
    let [x, v] = [0, 25];
    for (; v > 0.5 && x < 2000; x += v / 120) {
      Object.assign(s, { ground: kind, off: kind !== 'paved' });
      s.v = v;
      v -= (s.drag(v) + s.soft(v)) / 120;
    }
    return x;
  };
  const [gravel, grass, paved] = ['gravel', 'grass', 'paved'].map(reach);
  check('rolls from 90 km/h in gravel', gravel, 40, 110, ' m');
  check('  on grass', grass / gravel, 1.3, 5, ' times as far');
  check('  on tarmac', paved / grass, 1.3, 40, ' times as far');
}

// a bike rolling without power gains what the hill gives, and stands still on it
{
  const s = new RideSim(t, { ...STOCK, cda: 0 }, false);
  const at = t.climb.indexOf(min(t.climb));
  const speed = (i, v) => {
    s.reset(i);
    s.auto = false;
    Object.assign(s, { v, gear: 6, neutral: true });
    s.sinceShift = -1e9;
    const [h0, d0] = [s.road.y, s.dist];
    for (let k = 0; k < 240; k++) {
      s.neutral = true;
      s.step(1 / 240);
    }
    // energy per kg, less the tyres' rolling
    return [(s.v ** 2 - v ** 2) / 2 + 0.15 * (s.dist - d0), 9.81 * (h0 - s.road.y)];
  };
  const [gained, given] = speed(at, 20);
  check('speed gained rolling downhill, against the height lost', gained / given, 0.95, 1.05);
  s.reset(at);
  for (let k = 0; k < 120; k++) s.step(1 / 60);
  check('stands still on the hill', s.v + s.dist, 0, 0);
}

// Weight over crests and through dips, and that every mode copes with them.
for (const real of [false, true]) {
  const s = new RideSim(t, STOCK, real);
  s.auto = true;
  let [lo, hi, falls] = [9, 0, 0];
  for (let T = 0; T < 240 && s.lap < 2; T += 1 / 60) {
    s.step(1 / 60);
    lo = Math.min(lo, s.road.weight);
    hi = Math.max(hi, s.road.weight);
    if (s.fall) falls++;
  }
  const name = real ? 'realistic' : 'easy';
  check(`${name}: least weight on the tyres`, lo, ...(course.id === 'buriram' || tight ? [0.95, 1] : [0.65, 0.95]));
  check(`${name}: most`, hi, 1.05, 1.3);
  check(`${name}: falls`, falls, 0, 0);
}

// the autopilot takes over anywhere, off the line and at any speed
{
  let seed = 5;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  let falls = 0;
  for (let q = 0; q < 160; q++) {
    const s = new RideSim(t, STOCK, true);
    s.auto = true;
    const i = Math.floor(rnd() * t.n);
    s.reset(i, (rnd() - 0.5) * 9);
    s.yaw += (rnd() - 0.5) * 0.08;
    Object.assign(s, { v: Math.max(5, s.lineV[i] * (0.4 + rnd() * 0.55)), neutral: false, gear: 3 });
    for (let T = 0; T < 10 && !s.fall; T += 1 / 60) s.step(1 / 60);
    if (s.fall) falls++;
  }
  check('falls when the autopilot takes over', falls, 0, 3, ' of 160');
}
console.log(fails.length ? `FAILED: ${fails.join(', ')}` : 'track OK');
process.exit(fails.length ? 1 : 0);
