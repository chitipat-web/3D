// What each accessory does to the way a bike rides. Weight and power of the
// exhausts follow makers' figures for each bike. ZX-6R: slip-on 2.8 kg lighter,
// +1.9 PS at 9,000 rpm, +1.7 Nm at 7,500 rpm; short can 3.6 kg lighter, +3.2 hp;
// full titanium system about 8 kg lighter, +7.7 hp. R6 and CBR600RR: see OWN.
// Forged wheels are 16-33% lighter than cast ones, carbon ones another 1.4 kg
// lighter. The rest are careful estimates, there is no published measurement.
// No page code in here, so it runs in node too (tools/check-tuning.mjs).
import { along } from './bikes.js';
import { RideSim, Track, RIDER, STOP, stockOf, torqueAt } from './ride-physics.js';
import { MOTOR } from './ride-car.js';
import { LAYOUTS } from './layout.js';

// kg       change of weight
// spin     further kg saved (or added) in turning parts, felt when speeding up
// cda      change of drag area, share of the stock bike's
// down     downforce area, m2
// torque   [rpm, Nm] added to the engine's curve
// turn     how much quicker the bike answers the bars, share
// bite     how much quicker the brakes build up, share
// damping  share of critical damping in the steering
// grip     how much better the tyres hold, share
// warm     C the tyres are warmer at the start (realistic mode)
// teeth    [front, rear] teeth more or less on the sprockets
// shift    share of the stock time that changing up and down takes
// nothing at all: it is there for the looks
export const EFFECTS = {
  exhaust: { kg: -2.8, torque: [[4500, 0], [6000, 1.2], [7500, 1.7], [9000, 1.5], [11000, 1.3], [13500, 1], [16000, 0.8]] },
  tail: { kg: -0.6, cda: -0.005 },
  screen: { kg: 0.15, cda: -0.03 },
  seat: { kg: -0.3, cda: -0.005 },
  levers: { kg: 0.1, bite: 0.15 },
  sliders: { kg: 1.1, cda: 0.005 },
  damper: { kg: 0.45, turn: -0.02, damping: 0.3 },
  wings: { kg: 0.35, cda: 0.015, down: 0.02 }, // about 6 kg at 250 km/h
  carbon: { kg: -1.1 },
  pads: { kg: 0.2, turn: 0.04 },
  forged: { kg: -2.2, spin: -1.2, turn: 0.06 },
  chain: { kg: -0.9, spin: -0.3 },
  shorty: { kg: -3.6, torque: [[4500, 0], [7000, 0.8], [9000, 1.4], [11000, 1.7], [13500, 1.7], [16000, 1.2]] },
  insert: { kg: 0.1, torque: [[5000, 0], [8000, -0.2], [11000, -0.5], [13500, -0.7], [16000, -0.8]] },
  fullsys: { kg: -8, torque: [[3500, 0], [6000, 2.4], [8000, 3], [10000, 3.6], [12000, 4.1], [13500, 4.1], [16000, 3]] },
  carbonwheel: { kg: -3.6, spin: -2.1, turn: 0.09 },
  slicks: { kg: -0.6, grip: 0.06 },
  letters: {},
  discs: { kg: -0.4, spin: -0.2, bite: 0.04 },
  calipers: { kg: -0.5, bite: 0.08 },
  lines: { kg: -0.1, bite: 0.06 },
  ducts: { kg: 0.3, cda: 0.005 },
  fork: { kg: -0.4, turn: 0.02, grip: 0.01 },
  shock: { kg: -0.4, grip: 0.01 },
  belly: { kg: 0.9, cda: -0.01 },
  armcarbon: { kg: 0.25 },
  numbers: {},
  blockoffs: { kg: -0.9, cda: -0.02 },
  leverguard: { kg: 0.2 },
  grips: { kg: 0.05, turn: 0.01 },
  yoke: { kg: -0.25 },
  rearsets: { kg: -0.4, turn: 0.03 },
  fuelcap: { kg: -0.15 },
  barmirrors: { kg: -0.5, cda: -0.005 },
  cases: { kg: 0.6 },
  radguard: { kg: 0.3, cda: 0.003 },
  smoketail: {},
  yellow: {},
  glow: { kg: 0.2 },
  phone: { kg: 0.35, cda: 0.003 },
  laptimer: { kg: 0.2 },
  camera: { kg: 0.2, cda: 0.004 },
  bag: { kg: 2.4 },
  stands: {},
  warmers: { warm: 22 },
  filter: { kg: -0.05, torque: [[5000, 0], [8000, 0.2], [11000, 0.4], [13500, 0.5], [16000, 0.5]] },
  ecu: { torque: [[4000, 0], [6500, 0.8], [9000, 1.2], [11500, 1.8], [13500, 2.1], [16000, 2.1]] }, // see the README
  battery: { kg: -2.1 },
  cooling: { kg: 0.4 },
  oilcap: {},
  gearing: { kg: 0.05, teeth: [-1, 2] },
  stripes: {},
  racepads: { bite: 0.09 },
  forkguard: { kg: 0.15 },
  pegs: { kg: -0.9, cda: -0.003 },
  clipons: { kg: -0.3, turn: 0.02 },
  raceswitch: { kg: -0.35 },
  hotgrips: { kg: 0.35 },
  reservoir: { kg: 0.05 },
  quickshift: { kg: 0.15, shift: [0.85, 0.5] },
  usb: { kg: 0.1 },
  stacks: { kg: 0.15, torque: [[7000, 0], [9000, -0.3], [11500, 0.5], [13500, 1.1], [16300, 1.2]] },
  // of the racing car; it stands there on medium tyres
  f1soft: { grip: 0.022, warm: 4 },
  f1hard: { grip: -0.02, warm: -8 },
  f1low: { cda: -0.09, down: -0.55 },
  f1high: { cda: 0.08, down: 0.4 },
};

// What is different on the other bikes. R6: slip-ons 1.0 to 1.6 kg lighter and
// little more power, the stock engine is let down by its catalyst; a full titanium
// system 6.1 kg lighter, +6.9 Nm at 9,050 rpm, +7.8 kW at 12,700. CBR600RR:
// slip-on 1.6 kg lighter, +1.0 Nm at 7,500 rpm, +1.0 kW at 7,600; full system 4.7
// kg lighter, +2.7 Nm at 6,000, +5.2 kW at 14,000. The short ones are estimates.
const OWN = {
  r6: {
    exhaust: { kg: -1.2, torque: [[4500, 0], [9000, 0.4], [11000, 0.5], [13700, 0.4], [16300, 0.3]] },
    shorty: { kg: -1.7, torque: [[4500, 0], [7000, 0.3], [9000, 0.7], [11000, 1.1], [13700, 1.2], [16300, 0.8]] },
    fullsys: { kg: -6.1, torque: [[3500, 0], [6000, 3], [7500, 5.4], [9050, 6.9], [11000, 6.3], [12700, 5.9], [14500, 2.7], [16300, 1.6]] },
  },
  cbr600rr: {
    exhaust: { kg: -1.6, torque: [[4500, 0], [6000, 0.7], [7500, 1], [9500, 0.7], [12000, 0.5], [15300, 0.4]] },
    shorty: { kg: -3.4, torque: [[4500, 0], [7000, 0.6], [9500, 1.1], [12000, 1.6], [14000, 1.6], [15300, 1.2]] },
    fullsys: { kg: -4.7, torque: [[3500, 0], [6000, 2.7], [8000, 2.4], [10500, 2.9], [12500, 3.4], [14000, 3.6], [15300, 2.8]] },
  },
};
export const effectOf = (id, bike = 'zx6r') => OWN[bike]?.[id] || EFFECTS[id];

// the same accessories always give the same name, in any order; those without
// an effect do not count
export const setupKey = (ids) => [...ids].filter((id) => EFFECTS[id] && Object.keys(EFFECTS[id]).length).sort().join('+');

// The bike with these accessories fitted, as RideSim wants it.
export function tune(ids, bike = 'zx6r') {
  const s = stockOf(bike);
  const { cda } = s;
  const more = [];
  for (const id of ids) {
    const e = effectOf(id, bike);
    if (!e) continue;
    s.mass += e.kg || 0;
    s.spin += e.spin || 0;
    s.cda += cda * (e.cda || 0);
    s.down += e.down || 0;
    s.turn += e.turn || 0;
    s.bite += e.bite || 0;
    s.damping += e.damping || 0;
    s.grip += e.grip || 0;
    s.warm += e.warm || 0;
    if (e.torque) more.push(e.torque);
    if (e.shift) s.shift = e.shift;
    if (e.teeth) {
      const [front, rear] = LAYOUTS[bike].teeth;
      const k = ((rear + e.teeth[1]) / rear) * (front / (front + e.teeth[0]));
      s.bike = { ...s.bike, ratio: s.bike.ratio.map((r) => r * k) };
    }
  }
  if (more.length) s.torque = (rpm) => (rpm > s.bike.limit + 200 ? 0 : more.reduce((t, c) => t + along(c, rpm), 0));
  return s;
}

export function figures(spec) {
  let ps = 0;
  for (let rpm = 9000; rpm <= spec.bike.limit; rpm += 50) ps = Math.max(ps, ((torqueAt(rpm, spec.bike) + spec.torque(rpm)) * rpm) / 7023.5);
  // with the electric motor's; the rules weigh the car with its driver, but without fuel
  if (spec.bike.car) return { kg: spec.mass - spec.bike.load, ps: ps + MOTOR / 735.5 };
  return { kg: spec.mass - RIDER, ps };
}

// a straight road for the acceleration run
let road = null;
function straight() {
  if (road) return road;
  const n = 400;
  const zero = () => new Float64Array(n);
  road = Object.assign(Object.create(Track.prototype), { n, step: 2, length: 2 * n, x: Float64Array.from({ length: n }, (_, i) => i * 2), z: zero(), yaw: zero(), k: zero(), lineK: zero() });
  road.lineV = road.speeds();
  return road;
}

// Best lap this bike can do: the racing line taken at 90% of what the tyres
// hold, full power out of the corners, full brakes into them. Uses the same
// forces as RideSim, but without a rider's or gearshift's ups and downs, so
// that small changes can be compared.
export function limitLap(spec, track) {
  const sim = new RideSim(track, spec);
  const { n } = track;
  const X = track.lineX;
  const Z = track.lineZ;
  const v = new Float64Array(n);
  const ds = new Float64Array(n);
  const stop = spec.bike.stop ?? STOP;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ds[i] = Math.hypot(X[j] - X[i], Z[j] - Z[i]);
    v[i] = Math.min(97, sim.cornerSpeed(i, 0.9));
  }
  for (let q = 2 * n; q >= 0; q--) {
    const i = q % n;
    const j = (i + 1) % n;
    v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * ds[i] * (Math.min(stop * track.weight(j, v[j]), sim.tyres(v[j], j)) + sim.drag(v[j]) + track.uphill(j))));
  }
  for (let q = 0; q <= 2 * n; q++) {
    const i = q % n;
    const j = (i + 1) % n;
    v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * ds[i] * (Math.min(sim.pull(v[i]), sim.tyres(v[i], i)) - sim.drag(v[i]) - track.uphill(i)))));
  }
  let t = 0;
  for (let i = 0; i < n; i++) t += (2 * ds[i]) / (v[i] + v[(i + 1) % n]);
  return t;
}

// Everything the page shows about a set-up.
export function bench(spec, track) {
  const out = figures(spec);
  const run = new RideSim(straight(), spec);
  run.reset(5);
  run.input.throttle = 1;
  const dt = 1 / 240;
  for (let i = 0; i < 240 * 30 && !out.t200; i++) {
    const v0 = run.v;
    run.step(dt);
    for (const [k, v] of [['t100', 100 / 3.6], ['t200', 200 / 3.6]]) if (!out[k] && run.v >= v) out[k] = (i + (v - v0) / (run.v - v0)) * dt;
  }
  let [a, b] = [50, 105];
  while (b - a > 1e-3) {
    const v = (a + b) / 2;
    if (run.pull(v) > run.drag(v)) a = v;
    else b = v;
  }
  out.top = a * 3.6;
  out.lap = limitLap(spec, track);
  return out;
}

// The autopilot's own lap with this bike, as LapPath wants it: from a standing
// start on the grid, or flying.
export function pilotLap(spec, track, standing = false, real = false) {
  const sim = new RideSim(track, spec, real);
  sim.auto = true;
  const from = track.n - (standing ? 7 : Math.round(track.course.runup / track.step));
  sim.reset(from);
  if (!standing) Object.assign(sim, { v: sim.lineV[from] * 0.9, neutral: false, gear: 3 });
  for (let i = 0; i < 60 * 200 && !sim.last; i++) sim.step(1 / 60);
  return { t: sim.last, s: sim.lastSplit, o: sim.lastLine, lead: sim.lastLead };
}

// the effect of one accessory in words, for the page
export function effectText(id, bike) {
  const e = effectOf(id, bike);
  const pc = (v) => `${+(Math.abs(v) * 100).toFixed(1)}%`;
  const out = [];
  if (e.kg) out.push(`${e.kg < 0 ? 'เบาลง' : 'หนักขึ้น'} ${Math.abs(e.kg)} กก.`);
  if (e.torque) {
    const [up, down] = [Math.max(...e.torque.map((q) => q[1])), Math.min(...e.torque.map((q) => q[1]))];
    out.push(up > 0 ? `แรงบิดเพิ่มสูงสุด ${up} Nm` : `แรงบิดรอบสูงลดลง ${-down} Nm`);
  }
  if (e.cda) out.push(`${e.cda < 0 ? 'แรงต้านลมลดลง' : 'แรงต้านลมเพิ่มขึ้น'} ${pc(e.cda)}`);
  if (e.down && bike === 'f1') out.push(`แรงกด${e.down > 0 ? 'เพิ่ม' : 'ลด'}ราว ${Math.abs(Math.round((0.6 * e.down * (250 / 3.6) ** 2) / 98.1) * 10)} กก. ที่ 250 กม./ชม.`);
  else if (e.down) out.push(`กดหน้ารถราว ${Math.round((0.6 * e.down * (250 / 3.6) ** 2) / 9.81)} กก. ที่ 250 กม./ชม.`);
  if (e.turn) out.push(e.turn > 0 ? `พลิกรถไวขึ้น ${pc(e.turn)}` : `แฮนด์หนืดขึ้น ${pc(e.turn)}`);
  if (e.bite) out.push(`เบรกติดไวขึ้น ${pc(e.bite)}`);
  if (e.damping) out.push('แฮนด์แทบไม่สะบัด');
  if (e.grip) out.push(`${e.grip > 0 ? 'เกาะถนนขึ้น' : 'เกาะถนนน้อยลง'} ${pc(e.grip)}`);
  if (e.teeth) out.push('อัตราทดจัดขึ้น เร่งแรงขึ้นแต่เกียร์หมดเร็วขึ้น');
  if (e.shift) out.push(`เข้าเกียร์ไวขึ้น ลดเกียร์เร็วขึ้น ${pc(1 - e.shift[1])}`);
  if (e.warm) out.push(`${e.warm > 0 ? 'ยางอุ่นขึ้น' : 'ยางเย็นกว่า'} ${Math.abs(e.warm)} องศาตั้งแต่ออกตัว (โหมดสมจริง)`);
  if (!out.length) out.push('แต่งสวยงาม ไม่มีผลต่อการขี่');
  return out.join(' ');
}
