// Checks what the accessories do to the ride: every one has an effect in the
// right direction, sets add up in any order, and the tuned bike keeps to the
// road.  node tools/check-tuning.mjs   (prints the table used in the README)
import { itemsFor, SETS } from '../src/accessories.js';
import { course, track } from './each-course.mjs';
import { RideSim, STOCK, ROAD_HALF } from '../src/ride-physics.js';
import { CAR_ITEMS } from '../src/car-kit.js';
import { EFFECTS, bench, effectText, pilotLap, setupKey, tune } from '../src/tuning.js';

let bad = 0;
const ok = (good, m) => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'FAIL', m);
};
const stock = bench(tune([]), track);
const line = (name, r) => {
  const d = (k, n) => `${r[k] >= stock[k] ? '+' : ''}${(r[k] - stock[k]).toFixed(n)}`;
  console.log(`     ${name.padEnd(16)} ${d('kg', 2)} kg  ${d('ps', 1)} PS  0-200 ${d('t200', 3)} s  top ${d('top', 1)} km/h  lap ${d('lap', 3)} s`);
};
console.log(`     stock: ${stock.kg} kg, ${stock.ps.toFixed(1)} PS, 0-100 ${stock.t100.toFixed(2)} s, 0-200 ${stock.t200.toFixed(2)} s, ${stock.top.toFixed(0)} km/h, lap ${stock.lap.toFixed(2)} s`);
ok(JSON.stringify(tune([])) === JSON.stringify(STOCK) && setupKey([]) === '', 'no accessories: the stock bike');
ok(stock.lap < pilotLap(STOCK, track).t, 'the limit lap is quicker than the autopilot');
const lists = [...['zx6r', 'r6', 'cbr600rr'].map((bike) => [bike, itemsFor(bike)]), ['f1', CAR_ITEMS]].map(([bike, list]) => [bike, list.map((q) => q.id)]);
ok(lists.every(([bike, ids]) => ids.every((id) => EFFECTS[id] && effectText(id, bike).length > 5)) && Object.keys(EFFECTS).length === new Set(lists.flatMap(([, ids]) => ids)).size, 'every accessory has an effect and says so');

const one = {};
for (const id of lists[0][1]) line(id, (one[id] = bench(tune([id]), track)));
ok(lists[0][1].every((id) => Math.abs(one[id].kg - stock.kg - (EFFECTS[id].kg || 0)) < 1e-9), 'weights');
// the exhausts against the makers' figures: [bike, exhaust, kg, [rpm, Nm or kW]...]
for (const [bike, id, kg, ...at] of [
  ['zx6r', 'exhaust', -2.8, [7500, 1.7, 'Nm'], [9000, 1.4, 'kW']], ['r6', 'exhaust', -1.2], ['r6', 'fullsys', -6.1, [9050, 6.9, 'Nm'], [12700, 7.8, 'kW']],
  ['cbr600rr', 'exhaust', -1.6, [7500, 1, 'Nm'], [7600, 0.8, 'kW']], ['cbr600rr', 'fullsys', -4.7, [6000, 2.7, 'Nm'], [14000, 5.2, 'kW']],
]) {
  const [s, was] = [tune([id], bike), tune([], bike)];
  const got = at.map(([rpm, want, unit]) => [unit === 'Nm' ? s.torque(rpm) : (s.torque(rpm) * rpm) / 9549, want, unit, rpm]);
  ok(Math.abs(s.mass - was.mass - kg) < 1e-9 && got.every(([v, want]) => Math.abs(v - want) < 0.15), `${bike} ${id}: ${kg} kg${got.map(([v, , unit, rpm]) => `, +${v.toFixed(1)} ${unit} at ${rpm}`).join('')}`);
}
// lighter or stronger must never be slower, and the other way round
for (const id of ['exhaust', 'tail', 'seat', 'carbon', 'forged', 'chain']) ok(one[id].lap < stock.lap && one[id].t200 < stock.t200, `${id}: quicker`);
ok(one.sliders.lap > stock.lap && one.sliders.t200 > stock.t200, 'sliders: weight costs a little time');
ok(one.screen.top > stock.top + 1, 'screen: higher top speed');
ok(one.ecu.lap < one.filter.lap && one.filter.lap < stock.lap, 'filter and race ECU: quicker, the ECU more so');
ok(one.gearing.t200 < stock.t200 && one.gearing.top < stock.top - 10, 'short gearing: quicker to 200, lower top speed');
ok(one.quickshift.t200 < stock.t200, 'quickshifter: quicker to 200');
ok(one.wings.top < stock.top && one.wings.lap < stock.lap, 'winglets: lower top speed, quicker lap');

for (const [k, s] of Object.entries(SETS)) {
  const r = bench(tune(s.on), track);
  line(`set: ${k}`, r);
  // slicks and a full system are worth a few seconds, luggage costs a little
  const [gain, loss] = { track: [0.045, 0], street: [0.01, 0], tour: [0, 0.005] }[k];
  ok(r.lap < stock.lap * (1 + loss) && r.lap > stock.lap * (1 - gain), `${k} set: believable`);
  ok(setupKey(s.on) === setupKey([...s.on].reverse()) && Math.abs(bench(tune([...s.on].reverse()), track).lap - r.lap) < 1e-6, `${k} set: the order does not matter`);
}

// quicker steering and brakes, calmer bars
const all = tune(SETS.track.on);
const answer = (spec, input, done) => {
  const s = new RideSim(track, spec);
  s.reset(20);
  Object.assign(s, { v: 40, neutral: false, gear: 4 });
  Object.assign(s.input, input);
  let t = 0;
  while (!done(s) && t < 3) {
    s.step(1 / 240);
    t += 1 / 240;
  }
  return t;
};
const leanTo = (spec) => answer(spec, { steer: 1 }, (s) => Math.abs(s.lean) > 0.5);
ok(leanTo(tune(['forged'])) < leanTo(STOCK), `leans to 29 deg in ${leanTo(tune(['forged'])).toFixed(3)} s on forged wheels, ${leanTo(STOCK).toFixed(3)} s stock`);
const biteTo = (spec) => answer(spec, { brake: 1 }, (s) => s.brk > 0.9);
ok(biteTo(tune(['levers'])) < biteTo(STOCK), `brakes build up in ${biteTo(tune(['levers'])).toFixed(3)} s with the levers, ${biteTo(STOCK).toFixed(3)} s stock`);
const twitch = (spec) => {
  const s = new RideSim(track, spec);
  s.reset(track.n - 7);
  s.input.throttle = 1;
  let sum = 0;
  for (let i = 0; i < 60 * 7; i++) {
    s.step(1 / 60);
    sum += s.shake.x ** 2;
  }
  return (Math.sqrt(sum / 420) * 180) / Math.PI;
};
ok(twitch(tune(['damper'])) < twitch(STOCK) * 0.6, `bars twitch ${twitch(tune(['damper'])).toFixed(2)} deg with the damper, ${twitch(STOCK).toFixed(2)} stock`);

// a lap of the tuned bike against the stock one, as ride mode shows it
const ref = pilotLap(STOCK, track).s;
const sim = new RideSim(track, all);
sim.auto = true;
const from = track.n - Math.round(course.runup / track.step);
sim.reset(from);
Object.assign(sim, { v: sim.lineV[from] * 0.9, neutral: false, gear: 3 });
let off = 0;
let jump = 0;
let last = null;
let holes = 0;
for (let i = 0; i < 60 * 240 && !sim.last; i++) {
  sim.step(1 / 60);
  if (sim.last) break;
  off = Math.max(off, Math.abs(sim.pos.off));
  const g = sim.gap(ref);
  if (sim.lapOn && g === null) holes++;
  if (g !== null && last !== null) jump = Math.max(jump, Math.abs(g - last));
  last = g;
}
ok(off < ROAD_HALF, `stays on the road, ${off.toFixed(1)} m from the centre at most`);
ok(ref.every((v, i) => v >= 0 && (!i || v > ref[i - 1])), 'times along the lap only go up');
ok(holes === 0 && jump < 0.06, `the gap is there all the way round and moves smoothly (${jump.toFixed(3)} s at most)`);
ok(Math.abs(last - (sim.last - ref.at(-1))) < 0.05, `it ends at ${(sim.last - ref.at(-1)).toFixed(2)} s`);
console.log(bad ? `${bad} problem(s)` : 'tuning OK');
process.exit(bad ? 1 : 0);
