// What can be fitted to the Kawasaki Ninja ZX-6R: name and note for the page, the
// stock parts each item replaces, and the pieces it is made of. What is different
// on the Yamaha and the Honda is in accessory-others.js.
import * as THREE from 'three';
import { PT } from './points.js';
import * as P from './accessory-parts.js';
import * as C from './accessory-chassis.js';
import * as F from './accessory-fittings.js';
import * as X from './accessory-extras.js';
import { merge } from './geom.js';
import { BIKE, FA, RA } from './layout.js';
import { markGlass } from './rear-view.js';

export function mirrorSoup(geometry) {
  const g = geometry.clone();
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k];
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i));
  }
  // swap two corners of every triangle to keep it facing out
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let d = 0; d < n; d++) {
      const [p, q] = [(i + 1) * n + d, (i + 2) * n + d];
      [a.array[p], a.array[q]] = [a.array[q], a.array[p]];
    }
  }
  return g;
}

const AFTER = ['Silencer', 'SilencerEndCap', 'SilencerRecess', 'SilencerFace', 'SilencerOutlet', 'SilencerPipe', 'SilencerCover', 'GuardBolts', 'GuardBoltWells', 'GuardSlots', 'SilencerClamp', 'LinkPipe'];
const MIRRORS = ['MirrorStalks', 'MirrorHousings', 'MirrorGlass', 'MirrorScrews'];
const ARM = ['PlateHolderArm', 'LicencePlateBack', 'LicencePlate', 'RearReflector', 'RearSignalStalks', 'RearSignalReflectors', 'RearSignalBulbs', 'RearSignals'];

export const GROUPS = {
  exhaust: 'ท่อ เครื่อง', wheels: 'ล้อ ยาง', brakes: 'เบรก', body: 'แฟริ่ง', hands: 'แฮนด์', ride: 'ช่วงล่าง', guard: 'การ์ด', light: 'ไฟ', gear: 'อุปกรณ์',
};

// Each item: name and note for the page, the stock meshes it replaces, and
// make(M, A, find) -> [parent, name, geometry, material] rows. `see` is the
// close-up the page shows when the item goes on: camera side, target, distance.
// Of the items with the same `one` only one can be on. `pipe`: which exhaust
// the sound model plays, see engine-dsp.js. `park` items stay in the
// garage: they come off for a ride. `wear` gives stock
// meshes another finish: (M, A) => { mesh name: material, or mesh => material }.
export const canRows = (name, g, M, A, label = A.etched) => [
  ['Can', g.can, A.titanium], ['Bands', g.bands, A.bandSteel], ['Carbon', g.cap, A.carbon], ['Steel', g.steel, A.bandSteel], ['Welds', g.welds, A.weld], ['Bolts', g.bolts, M.bolt], ['Dark', g.dark, M.ventDark],
  ['Bore', g.bore, M.exhaustHot2], ['Pipe', g.pipe, A.heated], ['Label', g.label, label], ['Seal', g.seal, M.rubber],
].filter(([, shape]) => shape).map(([part, ...rest]) => ['Exhaust', name + part, ...rest]);
export const shortRows = (g, M, A) => [
  ['ShortCan', g.body, A.heated], ['ShortCanCone', g.cone, A.carbon], ['ShortCanBands', g.bands, A.bandSteel], ['ShortCanNet', g.mesh, M.exhaustHot2], ['ShortCanPipe', g.pipe, A.heated], ['ShortCanSteel', g.steel, A.bandSteel],
  ['ShortCanStrap', g.strap, A.satin], ['ShortCanBolts', g.bolts, M.bolt],
].map((row) => ['Exhaust', ...row]);
// the insert, in the outlet of whichever can is fitted
const LONG = ['exhaust', 'fullsys'];
export const insertRows = (can, short, M, A) => [[LONG, 'Insert', P.insert(...P.canEnd(can))], [['shorty'], 'ShortInsert', P.insert(...F.shortEnd(short))]].flatMap(([fits, name, g]) => [
  ['Exhaust', name, g.plate, A.bandSteel, { fits }], ['Exhaust', name + 'Bolt', g.bolt, M.bolt, { fits }], ['Exhaust', name + 'Bore', g.bore, M.exhaustHot2, { fits }], ['Exhaust', name + 'Dark', g.dark, M.ventDark, { fits }],
]);
export const headerRows = (h, M, A) => [['RaceHeaders', h.pipes, A.heated], ['RaceHeaderWelds', h.welds, A.weld], ['RaceHeaderFlanges', h.steel, A.bandSteel], ['RaceHeaderBolts', h.bolts, M.bolt]].map((row) => ['Exhaust', ...row]);
export const damperRows = (g, M, A) => [
  ['damperBody', 'DamperBody', g.body, A.anod], ['damperBody', 'DamperCaps', g.caps, A.satin], ['damperBody', 'DamperKnob', g.knob, M.bolt], ['damperRod', 'DamperRod', g.rod, M.chrome], ['damperRod', 'DamperEye', g.eye, M.bolt],
  ['MainFrame', 'DamperBracket', g.bracket, A.satin], ['MainFrame', 'DamperNuts', g.nuts, M.bolt], ['FrontFork', 'DamperArm', g.arm, A.satin],
];
export const rearsetRows = (g, M, A) => [['FootControls', 'BilletRearsets', g.alu, A.anod], ['FootControls', 'BilletRearsetArms', g.black, A.satin], ['FootControls', 'BilletHeelGuards', g.carbon, A.carbon], ['FootControls', 'BilletRearsetBolts', g.steel, M.bolt], ['FootControls', 'BilletShiftRod', g.rods, M.bolt]];
export const caseRows = (g, M, A) => [['Engine', 'CaseGuards', g.shell, A.nylon], ['Engine', 'CaseGuardPlates', g.plate, A.anod], ['Engine', 'CaseGuardBolts', g.bolts, M.bolt]];
export const cameraRows = (g, to, M, A) => [[to, 'ActionCam', g.body, A.nylon], [to, 'ActionCamMount', g.mount, A.satin], [to, 'ActionCamLens', g.lens, M.plasticGloss], [to, 'ActionCamLcd', g.lcd, A.rec], [to, 'ActionCamLamp', g.light, A.recLed]];
export const bagRows = (g, M, A) => [['Seats', 'TailBag', g.body, A.cloth], ['Seats', 'TailBagPiping', g.piping, A.satin], ['Seats', 'TailBagZip', g.zip, A.anod], ['Seats', 'TailBagStraps', g.straps, A.nylon], ['Seats', 'TailBagBuckles', g.buckles, A.nylon]];
// Where the pieces that are inside the bike or on its engine sit: place and tip on each.
const SPOT = {
  filter: { zx6r: [[0.17, 0.79], 0.3], r6: [[0.13, 0.79], 0.2], cbr600rr: [[0.13, 0.78], 0.2] },
  ecu: { zx6r: [[-0.67, 0.955], -0.12], r6: [[-0.51, 0.81], 0, true], cbr600rr: [[-0.66, 0.915], 0] },
  battery: { zx6r: [[-0.25, 0.74], 0], r6: [[-0.37, 0.763], 0], cbr600rr: [[-0.37, 0.755], 0] },
  oilcap: { zx6r: [-0.009, 0.445], r6: [0, 0.558], cbr600rr: [0.027, 0.497] },
  shift: {
    zx6r: { p: [-0.132, 0.3195, -0.16], along: [1, 0.028, 0.148], lead: [[-0.13, 0.345, -0.158], [-0.1, 0.4, -0.14], [-0.09, 0.47, -0.12]] },
    r6: { p: [-0.0265, 0.305, -0.155], along: [0.25, 1, 0.1], lead: [[-0.05, 0.33, -0.15], [-0.09, 0.38, -0.135], [-0.11, 0.44, -0.12]] },
    cbr600rr: { p: [-0.0835, 0.437, -0.155], along: [0.12, 1, 0.065], lead: [[-0.105, 0.47, -0.15], [-0.12, 0.52, -0.13], [-0.13, 0.57, -0.11]] },
  },
};
export const ITEMS = [
  {
    id: 'exhaust', group: 'exhaust', one: 'can', pipe: 1, name: 'ท่อไทเทเนียม', note: 'ท่อสลิปออนปลายคาร์บอน เสียงดุขึ้น', hide: AFTER, see: [[-0.35, 0.16, 1], [-0.56, 0.45, 0.17], 1.55],
    make: (M, A, find) => canRows('SlipOn', P.exhaust(find('HeatGuards')), M, A),
  },
  {
    id: 'tail', group: 'body', name: 'ท้ายสั้น', note: 'ขายึดป้ายชิดไฟท้าย ไฟเลี้ยว LED เส้นบาง', hide: ARM, see: [[-1, 0.32, 0.62], [-0.8, 0.88, 0], 1.5],
    make: (M, A) => {
      const g = P.tailTidy();
      return [['TailEnd', 'TailTidy', g.black, A.satin], ['TailEnd', 'TidyPlate', g.face, M.plate], ['TailEnd', 'TidyLamp', g.lamp, M.led], ['TailEnd', 'TidyReflector', g.reflector, M.reflector], ['TailEnd', 'TidySignals', g.strips, A.amberLed], ['TailEnd', 'TidyBolts', g.bolts, M.bolt]];
    },
  },
  {
    id: 'screen', group: 'body', name: 'ชิลด์สูง', note: 'ชิลด์ทรงดับเบิลบับเบิลสีควัน สูงขึ้น 6 ซม.', hide: ['ScreenGlass', 'ScreenEdge', 'ScreenLogo'], see: [[0.75, 0.3, 0.8], [0.62, 0.98, 0], 1.5],
    make: (M, A) => {
      const g = P.screen(PT);
      return [['Windscreen', 'TallScreen', g.glass, A.smoke], ['Windscreen', 'TallScreenEdge', g.edge, A.smokeEdge], ['Windscreen', 'TallScreenBolts', g.heads, A.anod], ['Windscreen', 'TallScreenSockets', g.sockets, M.engineDark]];
    },
  },
  {
    id: 'seat', group: 'body', one: 'pillion', name: 'ครอบเบาะเดี่ยว', note: 'ฝาครอบสีตัวถังแทนเบาะซ้อน มีแผ่นรองหลัง', hide: ['PillionSeat', 'PillionSeam'], see: [[-0.45, 0.42, 0.9], [-0.68, 0.98, 0], 1.55],
    make: (M) => {
      const g = P.seatCowl(PT);
      return [['Seats', 'SeatCowl', g.shell, M.tank], ['Seats', 'SeatCowlPad', g.pad, M.seat]];
    },
  },
  {
    id: 'levers', group: 'hands', name: 'ก้านเบรก CNC', note: 'ก้านเบรกและคลัตช์สั้นพับได้ พร้อมตุ้มปลายแฮนด์', hide: ['Levers'], see: [[-0.5, 0.75, 0.62], [0.44, 0.88, 0.2], 1.0],
    make: (M, A) => {
      const g = P.levers();
      return [['Controls', 'CncLeverRoots', g.root, A.anod], ['Controls', 'CncLeverBlades', g.blade, A.satin], ['Controls', 'CncKnobsBarEnds', g.knob, A.anod], ['Controls', 'CncLeverPins', g.steel, M.bolt], ['Controls', 'CncLeverSlots', g.slots, M.ventDark]];
    },
  },
  {
    id: 'sliders', group: 'guard', name: 'กันล้ม', note: 'กันล้มเฟรม แกนล้อหน้าและหลัง กับปุ่มยกสแตนด์', hide: [], see: [[0.25, 0.12, 1], [0.12, 0.45, 0.2], 2.3],
    make: (M, A) => {
      const g = P.sliders();
      return [
        ['MainFrame', 'FrameSliderBosses', g.frame.alu, A.anod], ['MainFrame', 'FrameSliders', g.frame.nylon, A.nylon], ['MainFrame', 'FrameSliderBolts', g.frame.steel, M.bolt], ['MainFrame', 'FrameSliderWells', g.frame.dark, M.ventDark],
        ['ForkFeet', 'FrontAxleSliderRings', g.front.alu, A.anod], ['ForkFeet', 'FrontAxleSliders', g.front.nylon, A.nylon], ['ForkFeet', 'FrontAxleSliderBolts', g.front.steel, M.bolt],
        ['SwingarmBody', 'RearAxleSliderRings', g.rear.alu, A.anod], ['SwingarmBody', 'RearAxleSliders', g.rear.nylon, A.nylon], ['SwingarmBody', 'RearAxleSliderBolts', g.rear.steel, M.bolt],
      ];
    },
  },
  {
    id: 'damper', group: 'ride', by: [0, 0], name: 'กันสะบัด', note: 'โช้คกันสะบัดหน้าถัง ขยับตามแฮนด์จริงตอนขี่', hide: [], see: [[-0.55, 1, 0.28], [0.36, 0.9, 0], 1.0],
    make: (M, A) => damperRows(P.damper(P.damperAt()), M, A),
  },
  {
    id: 'wings', group: 'body', name: 'วิงเล็ต', note: 'ปีกคาร์บอนสองข้างแฟริ่ง', hide: [], see: [[0.85, 0.2, 0.75], [0.62, 0.79, 0.16], 1.6],
    make: (M, A) => {
      const g = P.winglet();
      return [['UpperSideCowlRight', 'WingletRight', g, A.carbon], ['UpperSideCowlLeft', 'WingletLeft', mirrorSoup(g), A.carbon]];
    },
  },
  {
    id: 'carbon', group: 'body', name: 'ชุดคาร์บอน', note: 'บังโคลนหน้า บังโคลนหลัง กันร้อนท่อ และบังโซ่คาร์บอน', hide: ['Fender', 'RearHugger', 'HeatGuards', 'ChainGuard'], see: [[0.7, 0.16, 0.9], [0.62, 0.5, 0], 1.9],
    make: (M, A, find) => [
      ['FrontFender', 'CarbonFender', P.weaveRound(find('Fender').geometry, FA, 0.318), A.carbon], ['Frame', 'CarbonHugger', P.weaveRound(find('RearHugger').geometry, RA, 0.33), A.carbon],
      ['Exhaust', 'CarbonHeatGuards', P.weave(find('HeatGuards').geometry), A.carbon], ['Swingarm', 'CarbonChainGuard', P.weave(find('ChainGuard').geometry), A.carbon],
    ],
  },
  {
    id: 'pads', group: 'guard', name: 'แผ่นกันรอยถัง', note: 'แผ่นคาร์บอนกลางถังกับยางหนีบเข่า', hide: [], see: [[-0.8, 0.72, 0.62], [-0.05, 0.9, 0.03], 1.35],
    make: (M, A, find) => {
      const tank = [find('FuelTankRight'), find('FuelTankLeft')];
      const [r, l] = P.kneePads(tank);
      return [['Tank', 'TankPad', P.tankPad(tank), A.carbon], ['Tank', 'KneePadRight', r, M.hexPad], ['Tank', 'KneePadLeft', l, M.hexPad]];
    },
  },
  {
    id: 'forged', group: 'wheels', one: 'wheel', name: 'ล้อฟอร์จ', note: 'ล้อก้านคู่บาง 10 ก้าน น้ำหนักเบา', hide: ['Rim', 'Spokes'], see: [[0.3, 0.1, 1], [0, 0.42, 0], 3.1],
    make: (M) => ['FrontWheel', 'RearWheel'].flatMap((w) => {
      const g = P.forgedWheel(w === 'FrontWheel');
      return [[w, 'ForgedRim', g.rim, M.wheel], [w, 'ForgedSpokes', g.spokes, M.wheel]];
    }),
  },
  {
    id: 'carbonwheel', group: 'wheels', one: 'wheel', name: 'ล้อคาร์บอน', note: 'ล้อคาร์บอน 5 ก้านปลายแฉก ดุมอะลูมิเนียม', hide: ['Rim', 'Spokes', 'RimStripe', 'RimTapeText'], see: [[0.3, 0.1, 1], [0, 0.42, 0], 3.1],
    make: (M, A) => ['FrontWheel', 'RearWheel'].flatMap((w) => {
      const g = C.carbonWheel(w === 'FrontWheel');
      return [[w, 'CarbonRim', g.rim, A.carbon], [w, 'CarbonSpokes', g.spokes, A.carbon], [w, 'CarbonHub', g.hub, A.anod]];
    }),
  },
  { id: 'slicks', group: 'wheels', one: 'tyre', name: 'ยางสลิก', note: 'ยางสนามไม่มีดอก ตัวหนังสือเหลือง', hide: [], see: [[0.75, 0.12, 0.8], [0.62, 0.34, 0], 1.7], wear: (M, A) => ({ Tyre: (m) => A.tyre(m, { slick: true, ink: '#e8bf17' }) }), make: () => [] },
  { id: 'letters', group: 'wheels', one: 'tyre', name: 'ยางตัวหนังสือขาว', note: 'ตัวหนังสือแก้มยางสีขาว ดอกยางเดิม', hide: [], see: [[0.75, 0.12, 0.8], [0.62, 0.34, 0], 1.7], wear: (M, A) => ({ Tyre: (m) => A.tyre(m, { ink: '#eceae6' }) }), make: () => [] },
  {
    id: 'discs', group: 'brakes', name: 'จานเบรกโฟลตติ้ง', note: 'จานกลมเจาะรู แกนจานสีอะโนไดซ์ 10 หมุด', hide: ['BrakeDiscs', 'DiscCarriers', 'DiscBobbins', 'DiscBobbinCores'], see: [[0.35, 0.08, 1], [0.7, 0.3, 0.07], 1.1],
    make: (M, A) => {
      const g = C.floatingDiscs();
      return [['FrontWheel', 'FloatRotors', g.rotors, M.disc], ['FrontWheel', 'FloatCarriers', g.carriers, A.anod], ['FrontWheel', 'FloatBobbins', g.steel, M.bolt], ['FrontWheel', 'FloatCores', g.dark, M.engineDark]];
    },
  },
  {
    id: 'calipers', group: 'brakes', name: 'คาลิเปอร์โมโนบล็อก', note: 'คาลิเปอร์กัดจากอะลูมิเนียมก้อนเดียว ชุบนิกเกิล', hide: ['Caliper', 'CaliperBolts', 'CaliperBoltSockets', 'NissinLogo'], see: [[-0.05, 0.12, 1], [0.6, 0.34, 0.1], 0.75],
    make: (M, A) => {
      const g = C.calipers();
      return [['FrontCalipers', 'BilletCalipers', g.body, A.nickel], ['FrontCalipers', 'BilletCaliperRings', g.rings, A.anod], ['FrontCalipers', 'BilletCaliperBolts', g.bolts, M.bolt], ['FrontCalipers', 'BilletCaliperSockets', g.dark, M.engineDark], ['FrontCalipers', 'BilletCaliperWord', g.label, A.monobloc]];
    },
  },
  {
    id: 'lines', group: 'brakes', name: 'สายเบรกถัก', note: 'สายสแตนเลสถัก หัวสายสีอะโนไดซ์', hide: ['BrakeHoses'], see: [[0.1, 0.1, 1], [0.6, 0.5, 0.1], 1.1],
    make: (M, A) => {
      const g = C.brakeLines();
      return [['FrontCalipers', 'BraidedLines', g.front.braid, A.braid], ['FrontCalipers', 'BraidedEnds', g.front.ends, A.anod], ['FrontCalipers', 'SensorLeads', g.front.leads, M.rubber], ['Controls', 'BraidedBarLine', g.bar.braid, A.braid], ['Controls', 'BraidedBarEnd', g.bar.ends, A.anod]];
    },
  },
  {
    id: 'ducts', group: 'brakes', name: 'ท่อลมเบรก', note: 'ช่องดักลมคาร์บอนเป่าคาลิเปอร์', hide: [], see: [[0.5, 0.12, 0.9], [0.69, 0.36, 0.14], 1.0],
    make: (M, A) => {
      const g = C.brakeDucts();
      return [['FrontCalipers', 'BrakeDucts', g.shell, A.carbon], ['FrontCalipers', 'BrakeDuctLips', g.lip, A.satin], ['FrontCalipers', 'BrakeDuctStays', g.stay, M.bolt]];
    },
  },
  {
    id: 'fork', group: 'ride', name: 'โช้คหน้าทอง', note: 'กระบอกทอง แกนเคลือบไทเทเนียมไนไตรด์ ปรับหัวโช้คได้', hide: ['ForkCapNuts'], see: [[0.8, 0.12, 0.7], [0.58, 0.55, 0], 1.6],
    wear: (M, A) => ({ ForkOuterTubes: A.forkGold, ForkStanchions: A.nitride }),
    make: (M, A) => {
      const g = C.forkCaps();
      return [['FrontFork', 'ForkCapRings', g.ring, A.forkGold], ['FrontFork', 'ForkCapKnobs', g.knob, A.anod]];
    },
  },
  {
    id: 'shock', group: 'ride', name: 'โช้คหลังซับแท็งก์', note: 'โช้คหลังปรับได้ สปริงเหลือง กระปุกแยก', hide: ['ShockBody', 'ShockSpring', 'ShockReservoir', 'ReservoirCap'], see: [[-0.25, 0.1, -1], [-0.24, 0.53, 0], 0.95],
    make: (M, A) => {
      const g = C.rearShock();
      return [['RearShock', 'GasShock', g.gold, A.forkGold], ['RearShock', 'GasShockTrim', g.black, M.engineDark], ['RearShock', 'GasShockCollars', g.collar, A.anod], ['RearShock', 'GasShockRod', g.rod, M.chrome], ['RearShock', 'GasShockSpring', g.spring, A.spring]];
    },
  },
  {
    id: 'shorty', group: 'exhaust', one: 'can', pipe: 2, name: 'ท่อสั้น GP', note: 'ปลายท่อสั้นทรงโทรโข่งแบบรถแข่ง เสียงดังที่สุด', hide: AFTER, hear: [-0.62, 0.46, 0.21], see: [[-0.3, 0.12, 1], [-0.44, 0.36, 0.17], 1.35],
    make: (M, A) => shortRows(F.shortCan(), M, A),
  },
  {
    id: 'fullsys', group: 'exhaust', one: 'can', pipe: 3, name: 'ท่อไทเทเนียมทั้งเส้น', note: 'คอท่อไทเทเนียม 4-2-1 ไล่สีจากความร้อน ถอดหม้อพักใต้เครื่องออก', hide: [...AFTER, 'Headers', 'PreChamber', 'HeatGuards', 'ShieldBolts', 'HeatGuardBolts', 'CarbonHeatGuards'], see: [[0.45, -0.02, 1], [0.0, 0.36, 0.05], 2.1],
    make: (M, A) => [...headerRows(F.headers(), M, A), ...canRows('Race', P.exhaust(null), M, A, A.racing)],
  },
  {
    id: 'insert', group: 'exhaust', needs: 'can', name: 'ไส้ลดเสียง', note: 'ไส้ลดเสียง (dB killer) ขันในปลายท่อ เสียงเบาลงราว 4–5 เดซิเบล แลกกับแรงม้ารอบสูงนิดหน่อย', hide: [], see: [[-1, 0.4, 0.42], [-0.86, 0.56, 0.2], 0.9],
    make: (M, A) => insertRows(undefined, undefined, M, A),
  },
  {
    id: 'belly', group: 'body', name: 'อกล่างปิด', note: 'อกล่างคาร์บอนแบบสนาม รองน้ำมันใต้เครื่อง', hide: [], see: [[0.25, 0.02, 1], [0.04, 0.24, 0.05], 1.7],
    make: (M, A) => {
      const g = F.bellyPan();
      return [['LowerFairing', 'BellyPan', g.shell, A.carbon], ['LowerFairing', 'BellyPanLip', g.lip, A.satin], ['LowerFairing', 'BellyPanPlugs', g.plugs, A.anod]];
    },
  },
  {
    id: 'armcarbon', group: 'body', name: 'ครอบสวิงอาร์มคาร์บอน', note: 'แผ่นคาร์บอนครอบสวิงอาร์มสองข้าง', hide: [], see: [[-0.2, 0.1, -1], [-0.48, 0.38, -0.1], 1.25],
    make: (M, A, find) => F.armGuards(find('SwingarmBody')).map((g, i) => ['SwingarmBody', i ? 'ArmGuardLeft' : 'ArmGuardRight', g, A.carbon]),
  },
  {
    id: 'numbers', group: 'body', name: 'เบอร์แข่ง', note: 'ป้ายเบอร์สองข้างแฟริ่ง พิมพ์เบอร์ที่ชอบได้', hide: [], see: [[0.3, 0.1, 1], [0.34, 0.5, 0.2], 1.4],
    make: (M, A, find) => F.numberPlates([find('MidSideCowlRight'), find('MidSideCowlLeft')]).map((g, i) => ['SideCowls', i ? 'NumberLeft' : 'NumberRight', g, A.number]),
  },
  {
    id: 'leverguard', group: 'hands', one: 'barend', name: 'การ์ดก้านเบรก', note: 'การ์ดกันก้านเบรกและคลัตช์โดนรถคันอื่นเกี่ยว', hide: [], see: [[0.6, 0.5, 0.75], [0.42, 0.87, 0.25], 0.9],
    make: (M, A) => {
      const g = F.leverGuards();
      return [['Controls', 'LeverGuards', g.arm, A.nylon], ['Controls', 'LeverGuardClamps', g.clamp, A.anod], ['Controls', 'LeverGuardBolts', g.bolts, M.bolt]];
    },
  },
  {
    id: 'grips', group: 'hands', one: 'grip', name: 'ปลอกแฮนด์', note: 'ปลอกยางลายวงแหวนกันลื่น ล็อกด้วยปลอกอะโนไดซ์', hide: ['Grips'], see: [[-0.65, 0.7, 0.5], [0.38, 0.87, 0.24], 0.75],
    make: (M, A) => {
      const g = F.grips();
      return [['Controls', 'RaceGrips', g.rubber, M.rubber], ['Controls', 'RaceGripRings', g.rings, A.anod], ['Controls', 'RaceGripScrews', g.screws, M.ventDark]];
    },
  },
  {
    id: 'yoke', group: 'hands', name: 'แผงคอ CNC', note: 'แผงคอบนกัดจากอะลูมิเนียม น็อตคอสีอะโนไดซ์', hide: ['UpperTripleClamp', 'StemNut'], see: [[-0.6, 1, 0.2], [0.42, 0.89, 0], 0.8],
    make: (M, A) => {
      const g = F.topYoke();
      return [['FrontFork', 'BilletYoke', g.plate, A.anod], ['FrontFork', 'BilletStemNut', g.nut, A.satin], ['FrontFork', 'BilletYokeBolts', g.bolts, M.bolt]];
    },
  },
  {
    id: 'rearsets', group: 'hands', name: 'เกียร์โยง CNC', note: 'พักเท้าปรับตำแหน่งได้ กันส้นคาร์บอน', hide: ['Rearsets', 'PegRubbers', 'RearsetHangers'], see: [[-0.2, 0.12, 1], [-0.27, 0.41, 0.17], 0.95],
    make: (M, A) => rearsetRows(F.rearsets(), M, A),
  },
  {
    id: 'fuelcap', group: 'hands', name: 'ฝาถังควิกล็อก', note: 'ฝาถังหมุนล็อกแบบรถแข่ง ไม่ใช้กุญแจ', hide: ['FuelCapRing', 'FuelCapLid', 'FuelCapScrews', 'FuelCapFlap'], see: [[-0.5, 1, 0.35], [0.04, 0.98, 0], 0.6],
    make: (M, A) => {
      const g = F.fuelCap();
      return [['FuelCap', 'QuickCapRing', g.ring, A.satin], ['FuelCap', 'QuickCap', g.knob, A.anod], ['FuelCap', 'QuickCapScrews', g.screws, M.bolt], ['FuelCap', 'QuickCapDark', g.dark, M.ventDark]];
    },
  },
  {
    id: 'barmirrors', group: 'hands', one: ['mirror', 'barend'], name: 'กระจกปลายแฮนด์', note: 'กระจกกลมปลายแฮนด์ ถอดกระจกเดิม ปิดรูด้วยแผ่นคาร์บอน', hide: MIRRORS, see: [[-0.9, 0.35, 0.45], [0.42, 0.88, 0], 1.5],
    make: (M, A, find) => {
      const g = F.barMirrors();
      const b = F.blockOffs(find('UpperCowl'));
      return [['Controls', 'BarMirrors', g.shell, A.satin], ['Controls', 'BarMirrorClamps', g.ring, A.anod], ['Controls', 'BarMirrorGlass', markGlass(g.glass), M.mirrorGlass], ...b.plates.map((q, i) => ['UpperCowl', 'MirrorPlate' + i, q, A.carbon]), ['UpperCowl', 'MirrorPlateBolts', merge(b.bolts), M.bolt]];
    },
  },
  {
    id: 'blockoffs', group: 'body', one: 'mirror', name: 'ถอดกระจก ปิดรู', note: 'ถอดกระจกแบบรถสนาม ปิดรูด้วยแผ่นคาร์บอน ลู่ลมขึ้น', hide: MIRRORS, see: [[0.8, 0.5, 0.7], [0.68, 0.92, 0.05], 1.1],
    make: (M, A, find) => {
      const b = F.blockOffs(find('UpperCowl'));
      return [...b.plates.map((q, i) => ['UpperCowl', 'BlockOff' + i, q, A.carbon]), ['UpperCowl', 'BlockOffBolts', merge(b.bolts), A.anod]];
    },
  },
  {
    id: 'cases', group: 'guard', name: 'การ์ดฝาเครื่อง', note: 'ฝาครอบกันกระแทกแคร้งเครื่องสามจุด', hide: [], see: [[0.1, 0.06, 1], [0.03, 0.43, 0.18], 0.95],
    make: (M, A) => caseRows(F.caseGuards(), M, A),
  },
  {
    id: 'radguard', group: 'guard', name: 'การ์ดหม้อน้ำ', note: 'ตะแกรงรังผึ้งกันหินหน้าหม้อน้ำ', hide: [], see: [[1, -0.02, 0.5], [0.36, 0.5, 0], 1.25],
    make: (M, A, find) => {
      const g = F.radiatorGuard(find('RadiatorCore'));
      return [['Radiator', 'RadiatorNet', g.net, A.net], ['Radiator', 'RadiatorNetFrame', g.frame, A.anod], ['Radiator', 'RadiatorNetBolts', g.bolts, M.bolt]];
    },
  },
  { id: 'smoketail', group: 'light', name: 'ไฟท้ายสโมก', note: 'เลนส์ไฟท้ายสีควัน ไฟเบรกยังเห็นชัด', hide: [], see: [[-1, 0.3, 0.5], [-0.82, 0.96, 0], 0.9], wear: (M, A) => ({ TailLightLens: A.smokeRed }), make: () => [] },
  { id: 'yellow', group: 'light', name: 'ไฟหน้าเหลือง', note: 'ไฟหน้าสีเหลืองแบบรถแข่งเอนดูรานซ์', hide: [], see: [[1, 0.1, 0.45], [0.8, 0.78, 0], 1.2], wear: (M, A) => ({ HeadlightLensRight: A.yellowLens, HeadlightLensLeft: A.yellowLens, HeadlightLEDRight: A.yellowLed, HeadlightLEDLeft: A.yellowLed }), make: () => [] },
  {
    id: 'glow', group: 'light', name: 'ไฟใต้ท้อง', note: 'ไฟเส้น LED ใต้แฟริ่ง สีเดียวกับชุดแต่ง', hide: [], see: [[0.35, 0.12, 1], [0.02, 0.3, 0], 2.4],
    make: (M, A) => {
      const g = F.glow();
      return [['Frame', 'GlowStrips', g.strips, A.glow], ['Frame', 'GlowPool', g.pool, A.pool, { park: true }]];
    },
  },
  {
    id: 'phone', group: 'gear', one: 'dash', name: 'ที่จับมือถือ', note: 'ที่จับมือถือบนแผงคอ เปิดแผนที่นำทาง', hide: [], see: [[-0.75, 0.75, 0.1], [0.42, 0.97, 0], 0.75],
    make: (M, A) => {
      const g = F.phone();
      return [['FrontFork', 'Phone', g.body, A.satin], ['FrontFork', 'PhoneScreen', g.glass, A.map], ['FrontFork', 'PhoneHolder', g.holder, A.nylon], ['FrontFork', 'PhoneArm', g.arm, A.anod]];
    },
  },
  {
    id: 'laptimer', group: 'gear', one: 'dash', name: 'จอจับเวลา GPS', note: 'จอจับเวลาต่อรอบแบบสนามแข่ง', hide: [], see: [[-0.75, 0.75, 0.1], [0.42, 0.96, 0], 0.7],
    make: (M, A) => {
      const g = F.lapTimer();
      return [['FrontFork', 'LapTimer', g.body, A.satin], ['FrontFork', 'LapTimerScreen', g.glass, A.timer], ['FrontFork', 'LapTimerKeys', g.keys, A.anod], ['FrontFork', 'LapTimerArm', g.arm, A.anod], ['Frame', 'LapTimerLead', g.lead, M.rubber]];
    },
  },
  {
    id: 'camera', group: 'gear', name: 'กล้องแอ็กชัน', note: 'กล้องติดข้างชิลด์ ถ่ายไปข้างหน้า', hide: [], see: [[0.9, 0.35, -0.55], [0.67, 0.97, -0.15], 0.6],
    make: (M, A, find) => cameraRows(F.actionCamera(find('UpperCowl')), 'UpperCowl', M, A),
  },
  {
    id: 'bag', group: 'gear', one: 'pillion', name: 'กระเป๋าท้าย', note: 'กระเป๋าผ้ากันน้ำรัดบนเบาะซ้อน', hide: [], see: [[-0.5, 0.35, 0.95], [-0.7, 1.05, 0], 1.3],
    make: (M, A) => bagRows(F.tailBag(), M, A),
  },
  {
    id: 'stands', group: 'gear', name: 'สแตนด์ยกรถ', note: 'สแตนด์แพดด็อกหน้าหลัง อยู่ในโรงรถ ถอดให้เองตอนขี่', park: true, hide: [], see: [[-0.35, 0.18, 1], [0, 0.35, 0], 3.4],
    make: (M, A) => {
      const g = F.paddockStands();
      return [['Frame', 'PaddockStands', g.frame, A.anod], ['Frame', 'PaddockStandWheels', g.wheels, A.nylon], ['Frame', 'PaddockStandPads', g.rubber, M.rubber], ['Frame', 'PaddockStandSteel', g.steel, M.bolt]];
    },
  },
  {
    id: 'warmers', group: 'gear', name: 'ผ้าวอร์มยาง', note: 'ผ้าห่มไฟฟ้าอุ่นยางก่อนลงสนาม ถอดให้เองตอนขี่', park: true, hide: [], see: [[0.3, 0.14, 1], [0, 0.34, 0], 3.1],
    make: (M, A) => F.tyreWarmers().flatMap((g, i) => [[i ? 'RearWheel' : 'FrontWheel', 'WarmerCloth', g.cloth, A.warmer], [i ? 'RearWheel' : 'FrontWheel', 'WarmerTrim', g.trim, A.nylon], [i ? 'RearWheel' : 'FrontWheel', 'WarmerLead', g.lead, M.rubber]]),
  },
  { id: 'chain', group: 'wheels', name: 'โซ่ทอง', note: 'โซ่ทองกับสเตอร์หลังสีเดียวกับชุดอะโนไดซ์', hide: [], see: [[-0.2, 0.1, -1], [-0.55, 0.36, -0.1], 1.6], make: () => [] },
  {
    id: 'filter', group: 'exhaust', name: 'กรองอากาศซิ่ง', note: 'กรองผ้าฝ้ายล้างได้ ลมเข้าง่ายขึ้น อยู่ในกล่องกรองใต้ถัง จึงไม่เห็นจากข้างนอก', hide: [], see: [[-0.55, 0.8, 0.6], [0.12, 0.85, 0], 1.7],
    make: (M, A) => {
      const g = X.airFilter(...SPOT.filter[BIKE]);
      return [['Frame', 'RaceFilterRim', g.rim, A.silicone], ['Frame', 'RaceFilterPleats', g.pleats, A.cotton], ['Frame', 'RaceFilterNet', g.wire, M.bolt]];
    },
  },
  {
    id: 'ecu', group: 'exhaust', name: 'กล่อง ECU แข่ง', note: 'กล่องควบคุมเครื่องจูนใหม่ ปลดข้อจำกัดของรถถนน ซ่อนอยู่ใต้เบาะ', hide: [], see: [[-0.6, 0.8, 0.6], [-0.62, 0.9, 0], 1.3],
    make: (M, A) => {
      const g = X.racePlug(...SPOT.ecu[BIKE]);
      return [['Frame', 'RaceEcu', g.body, A.satin], ['Frame', 'RaceEcuPlugs', g.plug, A.nylon], ['Frame', 'RaceEcuBolts', g.steel, M.bolt], ['Frame', 'RaceEcuLabel', g.label, A.ecu], ...(g.loom ? [['Frame', 'RaceEcuLoom', g.loom, M.rubber]] : [])];
    },
  },
  {
    id: 'battery', group: 'exhaust', name: 'แบตเตอรี่ลิเทียม', note: 'แบตลิเทียมเบากว่าของเดิมราวสองกิโล ซ่อนอยู่ใต้เบาะ', hide: [], see: [[-0.6, 0.7, 0.7], [-0.3, 0.8, 0], 1.3],
    make: (M, A) => {
      const g = X.battery(...SPOT.battery[BIKE]);
      return [['Frame', 'LithiumBattery', g.box, A.satin], ['Frame', 'LithiumPosts', g.posts, A.forkGold], ['Frame', 'LithiumScrews', g.steel, M.bolt], ['Frame', 'LithiumLabel', g.label, A.lithium]];
    },
  },
  { id: 'cooling', group: 'exhaust', name: 'ชุดหม้อน้ำแข่ง', note: 'หม้อน้ำอะลูมิเนียมเชื่อม กับท่อยางซิลิโคนสีเดียวกับชุดแต่ง', hide: [], see: [[0.5, 0.05, -1], [0.3, 0.5, -0.1], 1.4], wear: (M, A) => ({ RadiatorTanks: A.alloy, CoolantHoses: A.silicone }), make: () => [] },
  {
    id: 'oilcap', group: 'exhaust', name: 'ฝาน้ำมันเครื่อง', note: 'ฝาปิดช่องเติมน้ำมันเครื่องกัดจากอะลูมิเนียม มีรูร้อยลวดกันคลาย', hide: [], see: [[0.25, 0.25, 1], [0, 0.48, 0.18], 0.6],
    make: (M, A, find) => {
      const g = X.oilCap(find('EngineCovers'), SPOT.oilcap[BIKE]);
      return [['Engine', 'BilletOilCap', g.cap, A.anod], ['Engine', 'BilletOilCapDark', g.dark, M.ventDark]];
    },
  },
  {
    id: 'gearing', group: 'wheels', name: 'สเตอร์ทดจัด', note: 'สเตอร์หน้าลบ 1 หลังบวก 2 ฟัน ออกตัวและออกโค้งแรงขึ้น แลกกับความเร็วต่อเกียร์', hide: ['ChainPlates', 'ChainRollers', 'FrontSprocket', 'RearSprocket'], see: [[-0.2, 0.1, -1], [-0.55, 0.36, -0.1], 1.6],
    make: (M) => {
      const g = X.gearing();
      return [['Drive', 'GearedPlates', g.plates, M.chain], ['Drive', 'GearedRollers', g.rollers, M.chainPin], ['Drive', 'GearedFront', g.front, M.sprocket], ['RearWheel', 'GearedRear', g.rear, M.sprocket]];
    },
  },
  { id: 'stripes', group: 'wheels', name: 'เทปขอบล้อ', note: 'เทปสะท้อนแสงรอบขอบล้อสีเดียวกับชุดแต่ง', hide: ['RimStripe', 'RimTapeText'], see: [[0.45, 0.1, 1], [0, 0.42, 0], 3.1], make: (M, A) => [['FrontWheel', 'RimTapeFront', X.rimTape(true), A.tape], ['RearWheel', 'RimTapeRear', X.rimTape(false), A.tape]] },
  { id: 'racepads', group: 'brakes', name: 'ผ้าเบรกแข่ง', note: 'ผ้าเบรกซินเทอร์เนื้อสนาม กัดจานแรงตั้งแต่แตะก้าน', hide: [], see: [[0.45, -0.05, 1], [0.58, 0.33, 0.08], 0.55], wear: (M, A) => ({ BrakePads: A.sinter }), make: () => [] },
  {
    id: 'forkguard', group: 'guard', name: 'การ์ดแกนโช้ค', note: 'ครอบคาร์บอนกันหินโดนแกนโช้คหน้า', hide: [], see: [[0.9, 0.12, 0.75], [0.66, 0.42, 0.1], 0.9],
    make: (M, A) => {
      const g = X.forkGuards();
      return [['ForkFeet', 'ForkGuards', g.shell, A.carbon], ['ForkFeet', 'ForkGuardBands', g.bands, A.nylon]];
    },
  },
  {
    id: 'pegs', group: 'body', name: 'ถอดพักเท้าซ้อน', note: 'ถอดพักเท้าคนซ้อนออก เบาลงแบบรถสนาม', hide: ['PillionPegs', 'PillionPegMounts'], see: [[-0.6, 0.12, 1], [-0.5, 0.63, 0.18], 1.0], make: () => [],
  },
  {
    id: 'clipons', group: 'hands', name: 'แฮนด์จับโช้ค CNC', note: 'แฮนด์จับโช้คปรับองศาได้ ท่อแฮนด์ถอดเปลี่ยนได้เมื่อล้ม', hide: ['ClipOns'], see: [[-0.6, 1, 0.5], [0.42, 0.9, 0.1], 0.95],
    make: (M, A) => {
      const g = X.clipOns();
      return [['Controls', 'BilletClipOns', g.clamps, A.anod], ['Controls', 'BilletBarTubes', g.bars, A.satin], ['Controls', 'BilletClipOnBolts', g.bolts, M.bolt]];
    },
  },
  {
    id: 'raceswitch', group: 'hands', name: 'สวิตช์แข่ง', note: 'ชุดปุ่มกดเล็กแบบรถแข่งแทนประกับเดิม ถอดไฟเลี้ยวไฟสูงออก', hide: ['Switchgear', 'KillSwitch', 'SwitchLabel'], see: [[-0.75, 0.75, 0.25], [0.42, 0.89, 0.1], 0.9],
    make: (M, A) => {
      const g = X.raceSwitches();
      return [['Controls', 'RaceSwitches', g.pods, A.nylon], ['Controls', 'RaceButtonsRed', g.red, A.buttonRed], ['Controls', 'RaceButtonsGreen', g.green, A.buttonGreen], ['Controls', 'RaceButtonsBlue', g.blue, A.buttonBlue], ['Controls', 'RaceButtonsYellow', g.yellow, A.buttonYellow]];
    },
  },
  {
    id: 'hotgrips', group: 'hands', one: 'grip', name: 'ปลอกแฮนด์อุ่นมือ', note: 'ปลอกแฮนด์ไฟฟ้า มีปุ่มปรับระดับความร้อนข้างประกับซ้าย', hide: ['Grips'], see: [[-0.65, 0.7, -0.5], [0.38, 0.87, -0.2], 0.75],
    make: (M, A) => {
      const g = X.heatedGrips();
      return [['Controls', 'HeatedGrips', g.rubber, M.rubber], ['Controls', 'HeatedGripUnit', g.unit, A.nylon], ['Controls', 'HeatedGripKey', g.key, A.satin], ['Controls', 'HeatedGripLamps', g.lamps, A.amberLed]];
    },
  },
  {
    id: 'reservoir', group: 'hands', name: 'กระปุกน้ำมันเบรก', note: 'กระปุกกัดจากอะลูมิเนียม มีช่องกระจกดูระดับน้ำมัน', hide: ['ReservoirCup', 'BrakeFluid'], see: [[-0.8, 0.5, 0.45], [0.5, 0.98, 0.11], 0.6],
    make: (M, A) => {
      const g = X.reservoir([0.5005, 0.9545, 0.1135]);
      return [['Controls', 'BilletReservoir', g.body, A.anod], ['Controls', 'BilletReservoirLid', g.lid, A.satin], ['Controls', 'BilletReservoirGlass', g.glass, A.amberLed]];
    },
  },
  {
    id: 'quickshift', group: 'hands', name: 'ควิกชิฟเตอร์สองทาง', note: 'เซนเซอร์แรงกดที่ก้านเกียร์ เข้าเกียร์ขึ้นลงได้ไวโดยไม่ต้องบีบคลัตช์', hide: [], see: [[-0.05, 0.25, -1], [-0.1, 0.36, -0.16], 0.7],
    make: (M, A) => {
      const g = X.shiftSensor(SPOT.shift[BIKE]);
      return [['FootControls', 'ShiftSensor', g.body, A.anod], ['FootControls', 'ShiftSensorEnds', g.ends, M.bolt], ['FootControls', 'ShiftSensorLead', g.wire, M.rubber]];
    },
  },
  {
    id: 'usb', group: 'gear', name: 'ช่องชาร์จ USB-C', note: 'ช่องชาร์จกันน้ำข้างแผงคอ ชาร์จมือถือตอนขี่', hide: [], see: [[-0.7, 0.8, -0.15], [0.41, 0.93, -0.06], 0.5],
    make: (M, A) => {
      const g = X.usbSocket();
      return [['Controls', 'UsbSocket', g.body, A.nylon], ['Controls', 'UsbPorts', g.ports, M.ventDark], ['Controls', 'UsbFrame', g.frame, A.glow], ['Controls', 'UsbStay', g.stay, A.anod], ['Controls', 'UsbLead', g.lead, M.rubber]];
    },
  },
];
