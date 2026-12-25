// The accessories of the Yamaha YZF-R6 and the Honda CBR600RR: what of the ZX-6R's
// list (accessory-items.js) goes on them, cut to their parts and put in their places.
import * as THREE from 'three';
import * as P from './accessory-parts.js';
import * as C from './accessory-chassis.js';
import * as F from './accessory-fittings.js';
import * as X from './accessory-extras.js';
import { merge } from './geom.js';
import { FA, RA, withLayout } from './layout.js';
import { markGlass } from './rear-view.js';
import { hoseRuns } from './brakes.js';
import { ITEMS, canRows, shortRows, insertRows, headerRows, damperRows, rearsetRows, caseRows, cameraRows, bagRows, mirrorSoup } from './accessory-items.js';

// They take what goes on the bars (the same as the ZX-6R's, see src/r6.js), the
// wheels, the chain and the tyres as it is; what covers or replaces a part of
// theirs is cut to that part. Whatever is made to the shape of the ZX-6R alone
// (seat cowl, screen, yoke, rearsets...) is not offered for them.
const bars = (make) => (M, A, find) => withLayout('zx6r', () => make(M, A, find));
const PLATE = ['PlateHolderArm', 'RearReflector', 'RearSignalStalks', 'RearSignalReflectors', 'RearSignalBulbs', 'RearSignals'];
const EARS = ['MirrorShells', 'MirrorRims', 'MirrorBacks', 'MirrorGlass', 'MirrorFeet'];
const EARS_R6 = [...EARS, 'MirrorSignalBed', 'MirrorSignalCups', 'FrontSignals', 'FrontSignalBulbs']; // the signals sit in them
const EARS_CBR = [...EARS, 'MirrorBolts'];
const item = (id) => ITEMS.find((q) => q.id === id);
// the plates over the holes of the mirrors, and the race numbers: where on each bike
const HOLES = {
  r6: { at: [0.662, 0.931, 0.12], out: [0.745, 0.565, 0.35], along: [-0.059, 0.041, 0.054], wide: 0.62 },
  cbr600rr: { at: [0.615, 0.951, 0.115], out: [0.62, 0.612, 0.485], along: [-0.036, 0.0235, 0.0155], wide: 1.12 },
};
const blockoffs = (kind) => (M, A, find) => {
  const b = F.blockOffs(find('NoseCowl'), HOLES[kind]);
  return [...b.plates.map((q, i) => ['Bodywork', 'BlockOff' + i, q, A.carbon]), ['Bodywork', 'BlockOffBolts', merge(b.bolts), A.anod]];
};
const barmirrors = (kind, hide) => ({
  note: 'กระจกกลมปลายแฮนด์ ถอดกระจกเดิมออกแล้วปิดรู', hide,
  make: (M, A, find) => {
    const g = withLayout('zx6r', () => F.barMirrors());
    return [['Controls', 'BarMirrors', g.shell, A.satin], ['Controls', 'BarMirrorClamps', g.ring, A.anod], ['Controls', 'BarMirrorGlass', markGlass(g.glass), M.mirrorGlass], ...blockoffs(kind)(M, A, find)];
  },
});
const numbers = (panel, where) => (M, A, find) => F.numberPlates([find(panel + 'Right'), find(panel + 'Left')], where).map((g, i) => ['Bodywork', i ? 'NumberLeft' : 'NumberRight', g, A.number]);
// The exhausts of the R6 and the CBR600RR: the same kinds of can, on the lines
// of those bikes. The Honda's comes out under the seat, but a short one ends
// beside the footpeg as on the others.
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const line = (d, side) => {
  const u = side || v3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const w = d.clone().cross(u);
  if (w.z < 0 || (side && w.y < 0)) w.negate();
  return { d, u, w };
};
const R6_CAN = { A: v3(-0.392, 0.334, 0.151), ...line(v3(-0.906, 0.35, 0.24).normalize()), less: 0.085, flat: 1, run: [v3(-0.2, 0.2, 0.06), v3(-0.25, 0.225, 0.095), v3(-0.3, 0.272, 0.124)], hang: [v3(-0.362, 0.412, 0.166), v3(-0.4, 0.414, 0.172)], up: v3(0, 1, 0) };
const R6_SHORT = { a: v3(-0.33, 0.302, 0.136), d: v3(-0.89, 0.4, 0.21).normalize(), run: [v3(-0.2, 0.2, 0.06), v3(-0.25, 0.228, 0.096), v3(-0.285, 0.263, 0.116)], hang: [v3(-0.362, 0.412, 0.166), v3(-0.4, 0.412, 0.172)], up: v3(0, 1, 0) };
const CBR_CAN = { A: v3(-0.765, 0.8745, 0), ...line(v3(-0.979, 0.205, 0).normalize(), v3(0, 0, 1)), less: 0.14, flat: 0.86, run: [v3(-0.6, 0.765, 0.03), v3(-0.655, 0.815, 0.008)], hang: null };
// from the box under the engine up behind the footpeg and along the rear frame
const CBR_UP = [v3(-0.28, 0.251, 0.061), v3(-0.301, 0.292, 0.079), v3(-0.291, 0.35, 0.099), v3(-0.268, 0.42, 0.1), v3(-0.254, 0.5, 0.087), v3(-0.28, 0.57, 0.082), v3(-0.342, 0.617, 0.08), v3(-0.42, 0.664, 0.074), v3(-0.507, 0.708, 0.06), v3(-0.6, 0.765, 0.03), v3(-0.655, 0.815, 0.008)];
const CBR_SHORT = { a: v3(-0.372, 0.336, 0.168), d: v3(-0.86, 0.45, 0.14).normalize(), run: [v3(-0.2, 0.212, 0.034), v3(-0.25, 0.229, 0.05), v3(-0.287, 0.264, 0.075), v3(-0.318, 0.301, 0.12)], hang: [v3(-0.335, 0.47, 0.166), v3(-0.38, 0.455, 0.174)], up: v3(1, 0, 0) };
const STOCK_CAN = ['Silencer', 'SilencerCap', 'SilencerTip', 'SilencerBore'];
const R6_AFTER = [...STOCK_CAN, 'HeatGuards', 'CarbonHeatGuards', 'HeatGuardBolts', 'LinkPipe'];
const CBR_AFTER = [...STOCK_CAN, 'HeatGuards', 'PipeShield', 'LinkPipe'];
const COMMON = {
  tail: { name: 'ถอดขาป้าย', note: 'ถอดขาป้ายทะเบียนกับไฟเลี้ยวหลังแบบรถสนาม', hide: PLATE, make: () => [] },
  sliders: {
    name: 'กันล้มแกนล้อ', note: 'ลูกกันล้มปลายแกนล้อหน้าและหลัง กับปุ่มยกสแตนด์',
    make: (...q) => item('sliders').make(...q).filter(([to]) => to !== 'MainFrame'),
  },
  pads: {
    make: (M, A, find) => {
      const tank = [find('FuelTank'), find('TankCover')].filter(Boolean);
      const [r, l] = P.kneePads(tank);
      return [['TankDetails', 'TankPad', P.tankPad(tank), A.carbon], ['TankDetails', 'KneePadRight', r, M.hexPad], ['TankDetails', 'KneePadLeft', l, M.hexPad]];
    },
  },
  fork: { note: 'กระบอกทอง แกนเคลือบไทเทเนียมไนไตรด์', hide: [], make: () => [] },
  yellow: { wear: (M, A) => ({ HeadlightLens: A.yellowLens, ProjectorLED: A.yellowLed, PositionLight: A.yellowLed }) },
};
for (const id of ['levers', 'leverguard', 'grips', 'clipons', 'raceswitch', 'hotgrips', 'reservoir', 'usb']) COMMON[id] = { make: bars(item(id).make) };
for (const id of ['phone', 'laptimer']) COMMON[id] = { make: bars((...q) => item(id).make(...q).filter(([to]) => to === 'FrontFork').map(([, ...rest]) => ['Controls', ...rest])) };
COMMON.stripes = { hide: [] };
COMMON.carbonwheel = { hide: item('carbonwheel').hide.filter((n) => n !== 'RimStripe') };
for (const id of ['forged', 'slicks', 'letters', 'chain', 'discs', 'ducts', 'yoke', 'fuelcap', 'radguard', 'smoketail', 'glow', 'stands', 'warmers', 'filter', 'ecu', 'battery', 'cooling', 'oilcap', 'gearing', 'racepads', 'forkguard', 'pegs', 'quickshift']) COMMON[id] = {};
// The parts below sit elsewhere on each bike, or are made from a part of its own.
// a taller screen: the stock one drawn up, see P.raised
const screen = (form) => ({
  hide: ['ScreenGlass', 'ScreenEdge'], wear: (M, A) => ({ ScreenBolts: A.anod }),
  make: (M, A, find) => {
    const g = P.raised({ glass: find('ScreenGlass').geometry, edge: find('ScreenEdge').geometry }, form);
    return [['Windscreen', 'TallScreen', g.glass, A.smoke], ['Windscreen', 'TallScreenEdge', g.edge, A.smokeEdge]];
  },
});
const seat = (hide, form, paint) => ({
  hide,
  make: (M, A, find) => {
    const g = P.seatHump(find('PillionSeat').geometry, form);
    return [['Seats', 'SeatCowl', g.shell, M[paint] || M.tank], ['Seats', 'SeatCowlPad', g.pad, M.seat]];
  },
});
const damper = (by, foot) => ({ by, make: (M, A) => damperRows(P.damper(P.damperAt(by), foot), M, A) });
// the calipers of the ZX-6R turned about the axle (degrees) and moved to their mounts
const calipers = (hide, [angle, x, y]) => ({
  hide,
  make: (M, A, find) => item('calipers').make(M, A, find).map(([to, name, g, ...rest]) => [to, name, g.translate(-FA.x, -FA.y, 0).rotateZ((angle * Math.PI) / 180).translate(FA.x + x, FA.y + y, 0), ...rest]),
});
// hoses and sensor leads: the first points are the bike's own, then as on the ZX-6R
const lines = (hose, wire, keep) => ({
  make: (M, A) => {
    const own = (s) => (q) => v3(q[0], q[1], s * q[2]);
    const g = C.brakeLines((s) => {
      const { line, lead } = hoseRuns(s);
      return { line: [...hose.map(own(s)), ...line.slice(2)], lead: [...wire.map(own(s)), ...lead.slice(keep)] };
    });
    return [['FrontCalipers', 'BraidedLines', g.front.braid, A.braid], ['FrontCalipers', 'BraidedEnds', g.front.ends, A.anod], ['FrontCalipers', 'SensorLeads', g.front.leads, M.rubber]];
  },
});
const shock = (form) => ({
  hide: ['ShockBody', 'ShockSpring', 'ShockReservoir', 'ShockReservoirCap'],
  make: (M, A) => {
    const g = C.rearShock({ more: () => [], ...form });
    return [['RearShock', 'GasShock', g.gold, A.forkGold], ['RearShock', 'GasShockTrim', g.black, M.engineDark], ['RearShock', 'GasShockCollars', g.collar, A.anod], ['RearShock', 'GasShockRod', g.rod, M.chrome], ['RearShock', 'GasShockSpring', g.spring, A.spring]];
  },
});
const rearsets = (hide, form) => ({ hide, make: (M, A) => rearsetRows(F.rearsets(form), M, A) });
const cases = (covers) => ({ make: (M, A) => caseRows(F.caseGuards(covers), M, A) });
const camera = (at) => ({ make: (M, A, find) => cameraRows(F.actionCamera(find('NoseCowl'), at), 'Bodywork', M, A) });
const bag = (form) => ({ make: (M, A) => bagRows(F.tailBag(form), M, A) });
const STEPS = ['Rearsets', 'FootrestSteel', 'FootrestSockets', 'RearsetHangers', 'HeelGuards'];
const armcarbon = (between) => ({ make: (M, A, find) => F.armGuards(find('SwingarmBody'), between).map((g, i) => ['Swingarm', i ? 'ArmGuardLeft' : 'ArmGuardRight', g, A.carbon]) });
const OTHERS = {
  r6: {
    ...COMMON,
    exhaust: { hide: R6_AFTER, see: [[-0.35, 0.16, 1], [-0.5, 0.38, 0.17], 1.4], make: (M, A) => canRows('SlipOn', P.exhaust(null, R6_CAN), M, A) },
    insert: { see: [[-1, 0.4, 0.5], [-0.62, 0.43, 0.2], 0.9], make: (M, A) => insertRows(R6_CAN, R6_SHORT, M, A) },
    shorty: { hide: R6_AFTER, hear: [-0.58, 0.41, 0.2], see: [[-0.3, 0.12, 1], [-0.42, 0.35, 0.16], 1.3], make: (M, A) => shortRows(F.shortCan(R6_SHORT), M, A) },
    fullsys: {
      hide: [...R6_AFTER, 'Headers', 'PreChamber'],
      make: (M, A) => [...headerRows(F.headers({ lift: 0.022 }), M, A), ...canRows('Race', P.exhaust(null, { ...R6_CAN, run: [v3(-0.262, 0.258, 0.095), v3(-0.31, 0.288, 0.122)] }), M, A, A.racing)],
    },
    blockoffs: { hide: EARS_R6, note: 'ถอดกระจกพร้อมไฟเลี้ยวหน้าที่ฝังอยู่ ปิดรูด้วยแผ่นคาร์บอน ลู่ลมขึ้น', make: blockoffs('r6') },
    barmirrors: barmirrors('r6', EARS_R6),
    carbon: {
      hide: ['Fender', 'RearHugger', 'HeatGuards', 'ChainGuard'],
      make: (M, A, find) => [
        ['FrontFender', 'CarbonFender', P.weaveRound(find('Fender').geometry, FA, 0.318), A.carbon], ['Swingarm', 'CarbonHugger', P.weaveRound(find('RearHugger').geometry, RA, 0.33), A.carbon],
        ['Exhaust', 'CarbonHeatGuards', P.weave(find('HeatGuards').geometry), A.carbon], ['Swingarm', 'CarbonChainGuard', P.weave(find('ChainGuard').geometry), A.carbon],
      ],
    },
    numbers: { make: numbers('LowerCowl', { x: 0.29, y: 0.465, w: 0.135, h: 0.108, climb: 0.1 }) },
    screen: screen({ d: [-0.701, 0.713], n: [0.713, 0.701], rise: 0.05, dome: 0.02, wide: 0.18 }),
    seat: seat(['PillionSeat', 'PillionStrap', 'SeatLock'], { up: [[-0.875, 0], [-0.86, 0.012], [-0.78, 0.045], [-0.7, 0.055], [-0.65, 0.045], [-0.612, 0]], pad: { x: -0.54, y: [0.975, 1.045], half: [0.07, 0.05], dir: [-1, -0.25, 0] } }, 'tank'),
    damper: damper([0.0045, 0.009]),
    wings: {
      make: (M, A) => {
        const g = P.winglet([-0.07, -0.045, 0]);
        return [['Bodywork', 'WingletRight', g, A.carbon], ['Bodywork', 'WingletLeft', mirrorSoup(g), A.carbon]];
      },
    },
    calipers: calipers(['Caliper', 'CaliperPistonCaps', 'CaliperPistonStars', 'CaliperBolts', 'CaliperBoltSockets', 'CaliperSteel'], [0, -0.009, 0]),
    lines: lines([[0.532, 0.372, 0.108], [0.526, 0.392, 0.108], [0.521, 0.43, 0.106], [0.515, 0.48, 0.106]], [[0.63, 0.33, 0.116], [0.585, 0.385, 0.118], [0.533, 0.42, 0.113], [0.523, 0.48, 0.112]], 3),
    shock: shock({ top: v3(-0.175, 0.66, 0), bot: v3(-0.245, 0.36, 0), can: [-0.262, 0.6] }),
    belly: {
      make: (M, A) => {
        const g = F.bellyPan({
          low: [[-0.36, 0.146], [-0.1, 0.142], [0.2, 0.134], [0.4, 0.131]], wide: [[-0.36, 0.07], [-0.2, 0.066], [-0.12, 0.072], [-0.04, 0.098], [0.1, 0.1], [0.24, 0.1], [0.4, 0.085]],
          high: [[-0.36, 0.165], [-0.16, 0.16], [-0.12, 0.165], [-0.04, 0.19], [0.2, 0.19], [0.3, 0.17], [0.4, 0.165]],
        });
        return [['Bodywork', 'BellyPan', g.shell, A.carbon], ['Bodywork', 'BellyPanLip', g.lip, A.satin], ['Bodywork', 'BellyPanPlugs', g.plugs, A.anod]];
      },
    },
    yoke: { hide: ['UpperTripleClamp', 'StemNut', 'YokeBolts'] },
    rearsets: rearsets(STEPS, {
      base: [0.002, 0.024], peg: [-0.009, 0.01], low: 0, bolts: [[-0.193, 0.472], [-0.185, 0.398]], brake: [-0.19, 0.353], shift: [-0.1965, 0.3365], pivot: null,
      link: [[-0.206, 0.335, -0.168], [-0.036, 0.297, -0.152], [-0.02, 0.328, -0.15]], push: [-0.262, 0.386], master: [[-0.257, 0.412], [-0.243, 0.478]],
    }),
    cases: cases([
      [-0.006, 0.489, 1, () => 0.083, 0.158, 0.203, 0.46, [0.35, 1.6, 2.85, 4.1, 5.35]],
      [0.098, 0.378, 1, () => 0.047, 0.17, 0.218, 0.56, [0.5, 2.6, 4.4]],
      [0.106, 0.38, -1, () => 0.07, 0.155, 0.219, 0.5, [0.35, 1.75, 3.5, 4.9]],
    ]),
    armcarbon: armcarbon(),
    camera: camera([0.72, -0.11]),
    stacks: {
      make: (M, A) => {
        const g = X.stacks([0.148, 0.735], 0.5);
        return [['Engine', 'VelocityStacks', g.horns, A.bandSteel], ['Engine', 'VelocityPlate', g.plate, A.anod], ['Engine', 'VelocityBolts', g.bolts, M.bolt]];
      },
    },
    bag: bag({ climb: 0, at: [-0.755, 1.018] }),
  },
  cbr600rr: {
    ...COMMON,
    exhaust: { note: 'ท่อสลิปออนใต้เบาะ ปลายคาร์บอน เสียงดุขึ้น', hide: STOCK_CAN, see: [[-0.9, 0.35, 0.75], [-0.85, 0.88, 0], 1.3], make: (M, A) => canRows('SlipOn', P.exhaust(null, CBR_CAN), M, A) },
    insert: { see: [[-1, 0.3, 0.4], [-0.98, 0.92, 0], 0.9], make: (M, A) => insertRows(CBR_CAN, CBR_SHORT, M, A) },
    shorty: { note: 'ย้ายท่อจากใต้เบาะลงข้างพักเท้าแบบรถแข่ง เสียงดังที่สุด', hide: CBR_AFTER, hear: [-0.62, 0.46, 0.21], see: [[-0.3, 0.12, 1], [-0.42, 0.36, 0.17], 1.35], make: (M, A) => shortRows(F.shortCan(CBR_SHORT), M, A) },
    fullsys: { hide: [...CBR_AFTER, 'Headers', 'PreChamber'], make: (M, A) => [...headerRows(F.headers({ back: 0.018, lift: 0.015, tuck: 0.034 }), M, A), ...canRows('Race', P.exhaust(null, { ...CBR_CAN, run: CBR_UP }), M, A, A.racing)] },
    tail: { ...COMMON.tail, hide: [...PLATE, 'PlateHolderBolts', 'PlateHolderSockets'] },
    screen: screen({ d: [-0.826, 0.563], n: [0.563, 0.826], rise: 0.05, dome: 0.018, wide: 0.139 }),
    seat: seat(['PillionSeat', 'PillionStrap'], { up: [[-0.875, 0], [-0.86, 0.012], [-0.78, 0.042], [-0.69, 0.052], [-0.63, 0.042], [-0.575, 0]], pad: { x: -0.5, y: [0.965, 1.03], half: [0.075, 0.055], dir: [-1, -0.25, 0] } }, 'tank'),
    damper: damper([-0.0097, 0.004]),
    calipers: calipers(['Caliper', 'CaliperPlates', 'CaliperLetters', 'CaliperSteel'], [-4.4, 0, 0]),
    lines: lines([[0.518, 0.355, 0.104], [0.508, 0.378, 0.106], [0.512, 0.42, 0.106], [0.516, 0.48, 0.106]], [[0.655, 0.296, 0.112], [0.628, 0.31, 0.112], [0.6, 0.35, 0.104], [0.578, 0.42, 0.1], [0.55, 0.49, 0.104]], 3),
    shock: shock({ top: v3(-0.17, 0.63, 0), bot: v3(-0.225, 0.34, 0), can: [-0.334, 0.568], ends: [-0.12, 0.055] }),
    yoke: { hide: ['UpperTripleClamp', 'YokePockets', 'StemNut', 'YokeBolts'] },
    rearsets: rearsets([...STEPS, 'RearMaster'], {
      base: [0.004, -0.024], peg: [0.037, -0.028], low: 0, bolts: [[-0.1896, 0.4161], [-0.184, 0.3586]], brake: [-0.169, 0.329], shift: [-0.1441, 0.3337], pivot: null,
      link: [[-0.153, 0.334, -0.168], [-0.0964, 0.37, -0.156], [-0.0706, 0.5438, -0.15]], push: [-0.225, 0.348], master: [[-0.222, 0.374], [-0.214, 0.44]],
      hose: [[-0.214, 0.452, 0.166], [-0.216, 0.495, 0.155], [-0.25, 0.545, 0.13], [-0.3, 0.575, 0.118], [-0.37, 0.591, 0.112], [-0.4227, 0.6247, 0.105], [-0.4751, 0.6545, 0.09], [-0.5109, 0.6876, 0.06]],
    }),
    cases: cases([
      [-0.0241, 0.4762, 1, () => 0.0835, 0.162, 0.2085, 0.46, [0.35, 1.6, 2.85, 4.1, 5.35]],
      [0.0736, 0.3984, 1, () => 0.047, 0.175, 0.2265, 0.56, [0.5, 2.6, 4.4]],
      [0.0752, 0.4015, -1, () => 0.0755, 0.17, 0.2335, 0.5, [0.35, 1.75, 3.5, 4.9]],
    ]),
    armcarbon: armcarbon([-0.43, -0.235]),
    camera: camera([0.68, -0.09]),
    // the stock one is square and stands on a stay of its own
    reservoir: {
      hide: ['ReservoirCup', 'ReservoirLid'], see: [[-0.8, 0.5, 0.45], [0.41, 1, 0.12], 0.6],
      make: (M, A) => {
        const g = X.reservoir([0.406, 0.98, 0.119], [0, 1, 0], 0.86);
        return [['FrontReservoir', 'BilletReservoir', g.body, A.anod], ['FrontReservoir', 'BilletReservoirLid', g.lid, A.satin], ['FrontReservoir', 'BilletReservoirGlass', g.glass, A.amberLed]];
      },
    },
    bag: bag({ climb: -0.077, at: [-0.735, 1.004] }),
    carbon: {
      note: 'บังโคลนหน้า บังโคลนหลัง และบังโซ่คาร์บอน', hide: ['FenderFront', 'FenderRear', 'RearHugger', 'ChainGuard'],
      make: (M, A, find) => [
        ['FrontFender', 'CarbonFender', P.weaveRound(find('FenderFront').geometry, FA, 0.318), A.carbon], ['FrontFender', 'CarbonFenderRear', P.weaveRound(find('FenderRear').geometry, FA, 0.318), A.carbon],
        ['Swingarm', 'CarbonHugger', P.weaveRound(find('RearHugger').geometry, RA, 0.33), A.carbon], ['Swingarm', 'CarbonChainGuard', P.weave(find('ChainGuard').geometry), A.carbon],
      ],
    },
    blockoffs: { hide: EARS_CBR, make: blockoffs('cbr600rr') },
    barmirrors: barmirrors('cbr600rr', EARS_CBR),
    numbers: { make: numbers('SideCowl', { x: 0.185, y: 0.6, w: 0.14, h: 0.112, climb: 0.2 }) },
  },
};
// made for one of them only
const ALONE = [
  { id: 'stacks', group: 'exhaust', name: 'ปากแตรไอดี', note: 'ปากแตรไอดีอะลูมิเนียมสองความยาว ช่วยแรงรอบปลาย อยู่ในกล่องกรองใต้ถัง จึงไม่เห็นจากข้างนอก', hide: [], see: [[-0.45, 0.8, 0.6], [0.12, 0.8, 0], 1.5] },
];
const lists = { zx6r: ITEMS };
// what can be fitted to that bike
export const itemsFor = (kind) => (lists[kind] ??= [...ITEMS, ...ALONE].filter((q) => OTHERS[kind][q.id]).map((q) => ({ ...q, ...OTHERS[kind][q.id] })));
