// The bikes, and the racing car, as the riding model, the sound and the pages know them. No
// page code and no shapes in here, so it runs in node and on the server too.
//
// gears, power, weight and wheelbase are the makers' figures. The curves between
// them, the drag areas and the rev limits are fitted: the ZX-6R's to road tests
// of that bike, the others' to what is known of theirs (see the README).
import { SOUNDS } from './bike-sounds.js';

const bike = (o) => ({ ...o, ratio: o.gears.map((g) => o.primary * o.final * g) }); // whole ratios

export const BIKES = {
  zx6r: bike({
    id: 'zx6r', name: 'ZX-6R', full: 'Kawasaki Ninja ZX-6R', over: 'NINJA', year: '2019', file: 'kawasaki-zx6r-2019', cc: 636, number: '636', aid: 'KTRC',
    liveries: ['krt', 'gray', 'green27', 'silver27', 'blue27', 'black27', 'gray26'],
    // 2019 ZX636G: primary 76/40, final 43/15
    primary: 76 / 40, final: 43 / 15, gears: [37 / 13, 33 / 15, 37 / 20, 32 / 20, 27 / 19, 26 / 20],
    // Nm at the crank: 70.8 at 11,000 rpm, 130 PS at 13,500. Below that it is
    // fitted to roll-on times measured in top gear.
    torque: [[0, 0], [1300, 30], [3000, 44], [5000, 54], [7000, 57], [9000, 65], [11000, 70.8], [12500, 69.6], [13500, 67.6], [15000, 59], [16000, 48], [16400, 0]],
    idle: 1300, limit: 16000,
    up: [5600, 9700], down: [3000, 4600], guard: 13500, launch: 8800, // when it changes gear, and pulls away
    kg: 196, cda: 0.335,
    // Centre of gravity of bike and rider: ahead of the rear axle, above the road.
    // The bike alone (196 kg) stands 50.6 % on the front wheel, as weighed by PS
    // magazine; the rider (85 kg) sits further back and higher.
    cg: { b: 0.642, h: 0.69, L: 1.4 },
    sound: SOUNDS.zx6r,
  }),
  r6: bike({
    id: 'r6', name: 'YZF-R6', full: 'Yamaha YZF-R6', over: 'YAMAHA', year: '2017', file: 'yamaha-yzf-r6-2017', cc: 599, number: '6', aid: 'TCS',
    liveries: ['r6blue', 'r6white', 'r6black'],
    // 85/41, 45/16
    primary: 85 / 41, final: 45 / 16, gears: [31 / 12, 32 / 16, 30 / 18, 26 / 18, 27 / 21, 23 / 20],
    // 61.7 Nm at 10,500 rpm, 87.1 kW (118.4 PS) at 14,500
    torque: [[0, 0], [1300, 23], [3000, 35], [5000, 44], [7000, 50.5], [9000, 59.5], [10500, 61.7], [12500, 60.3], [14500, 57.35], [15500, 52], [16300, 45], [16700, 0]],
    idle: 1300, limit: 16300,
    up: [5700, 9900], down: [3100, 4800], guard: 14000, launch: 11800,
    kg: 190, cda: 0.305,
    cg: { b: 0.632, h: 0.69, L: 1.375 },
    sound: SOUNDS.r6,
  }),
  cbr600rr: bike({
    id: 'cbr600rr', name: 'CBR600RR', full: 'Honda CBR600RR', over: 'HONDA', year: '2021', file: 'honda-cbr600rr-2021', cc: 599, number: '1', aid: 'HSTC',
    liveries: ['cbrred', 'cbrblack'],
    primary: 2.111, final: 2.625, gears: [2.615, 2, 1.666, 1.444, 1.304, 1.208],
    // 63 Nm at 11,500 rpm, 89 kW (121 PS) at 14,250
    torque: [[0, 0], [1300, 26], [3000, 39], [5000, 48], [7000, 54], [9000, 60], [11500, 63], [13000, 61.8], [14250, 59.64], [15000, 55], [15500, 49], [15900, 0]],
    idle: 1300, limit: 15500,
    up: [5500, 9400], down: [3000, 4500], guard: 13200, launch: 11000,
    kg: 194, cda: 0.315,
    cg: { b: 0.63, h: 0.69, L: 1.37 },
    sound: SOUNDS.cbr600rr,
  }),
  // A Formula One car to the rules of 2026. `kg` is the least that the rules let
  // it weigh, driver and tyres included; grip and downforce are in ride-car.js.
  f1: bike({
    id: 'f1', name: 'F1', full: 'Formula One', over: 'FORMULA', year: '2026', file: 'formula-one-2026', cc: 1600, number: '96', aid: 'TC',
    car: true, tyre: 0.351, wheelR: [0.3525, 0.355],
    liveries: ['naga', 'agni', 'chang'],
    primary: 1.6, final: 3.2, gears: [2.81, 2.09, 1.662, 1.393, 1.209, 1.07, 0.963, 0.879],
    // the engine alone: 400 kW from 10,500 rpm, where the rules let it burn no
    // more fuel; the electric motor's 350 kW come on top
    torque: [[0, 0], [4000, 215], [6000, 296], [8000, 345], [9500, 361], [10500, 364], [11500, 333], [12500, 303], [13200, 240], [13600, 0]],
    idle: 4000, limit: 13000,
    up: [7600, 4500], down: [4300, 3300], guard: 12300, launch: 9800, pause: 0.15,
    closed: [30, 95], through: 0.95, wheels: 46, crank: 0.045,
    kg: 768, load: 32, cda: 1.22, down4: 4.3, stop: 50,
    cg: { b: 1.55, h: 0.29, L: 3.4 },
    sound: SOUNDS.f1,
  }),
};
export const BIKE_IDS = Object.keys(BIKES);
export const TWO_WHEELS = BIKE_IDS.filter((id) => !BIKES[id].car);
export const isBike = (id) => Object.hasOwn(BIKES, id);
export const bikeOf = (id) => BIKES[isBike(id) ? id : 'zx6r'];
// which bike wears that paint? Looks from before there were three name only the paint.
export const bikeOfPaint = (paint) => BIKES[BIKE_IDS.find((id) => BIKES[id].liveries.includes(paint)) || 'zx6r'];
// and which one is it that somebody else rides? look: as it goes over the line
export const bikeOfLook = (look) => (isBike(look?.bike) ? BIKES[look.bike] : bikeOfPaint(look?.paint));

// a curve given as points, straight in between
export function along(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}
