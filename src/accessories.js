// The accessory kit: what can be fitted to the bike, which stock parts each
// item replaces, and where it is attached so that it moves with the steering,
// the wheels and the exploded view. The stock model itself is never changed:
// replaced parts are only hidden, and come back when the accessory is removed.
import * as THREE from 'three';
import { PT } from './points.js';
import * as P from './accessory-parts.js';
import * as C from './accessory-chassis.js';
import * as F from './accessory-fittings.js';
import { merge } from './geom.js';
import { TYRE, tyrePicture } from './chassis.js';
import { FA, RA, withLayout } from './layout.js';
import { bikeOf } from './bikes.js';
import { scrap } from './scrap.js';
import { markGlass } from './rear-view.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

// colours of the anodised parts, and of the wheels
export const ANOD = {
  gold: { name: 'ทอง', color: '#b08c3c' },
  red: { name: 'แดง', color: '#b3161a' },
  green: { name: 'เขียว', color: '#3f9c1f' },
  blue: { name: 'น้ำเงิน', color: '#1f4fb8' },
  black: { name: 'ดำ', color: '#232326' },
  silver: { name: 'เงิน', color: '#c9cbce' },
};
// and the light that goes with them
const GLOW = { gold: '#ff9d1c', red: '#ff1a1a', green: '#37e01c', blue: '#1d5bff', black: '#8a3cff', silver: '#e8f2ff' };
export const WHEELS = {
  stock: { name: 'เดิม' },
  gold: { name: 'ทอง', color: '#a08549', metalness: 0.85, roughness: 0.32 },
  green: { name: 'เขียว', color: '#46a322', metalness: 0.15, roughness: 0.32 },
  red: { name: 'แดง', color: '#b01217', metalness: 0.2, roughness: 0.32 },
  white: { name: 'ขาว', color: '#e4e5e6', metalness: 0.05, roughness: 0.34 },
  blue: { name: 'น้ำเงิน', color: '#1b49ad', metalness: 0.3, roughness: 0.32 },
};

// 2x2 twill: bright warp and darker weft tows, each shaded round its width
function twill() {
  if (typeof document === 'undefined') return null;
  const n = 8;
  const px = 32;
  const c = document.createElement('canvas');
  c.width = c.height = n * px;
  const g = c.getContext('2d');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const warp = (((i + j) % 4) + 4) % 4 < 2;
    const [a, b] = warp ? ['#1b1c1e', '#3b3d40'] : ['#0c0d0e', '#1d1f21'];
    const q = warp ? g.createLinearGradient(i * px, 0, (i + 1) * px, 0) : g.createLinearGradient(0, j * px, 0, (j + 1) * px);
    q.addColorStop(0, a);
    q.addColorStop(0.5, b);
    q.addColorStop(1, a);
    g.fillStyle = q;
    g.fillRect(i * px, j * px, px, px);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function etching() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 900 128px "Kanit", "Arial Black", Arial, sans-serif';
  g.fillText('TITANIUM', 512, 104);
  g.font = '600 44px "Kanit", Arial, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '12px';
  g.fillText('SLIP-ON 636', 516, 208);
  g.fillRect(96, 205, 190, 5);
  g.fillRect(742, 205, 190, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// woven steel wire under a clear sleeve
function braid() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#4c4c50';
  g.fillRect(0, 0, 64, 64);
  for (const [dir, shift] of [[1, 0], [-1, 16]]) for (let k = -2; k < 4; k++) {
    for (const [w, col] of [[13, '#6c6d72'], [9, '#b9babd'], [3, '#f1f1f2']]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(k * 32 + shift, dir > 0 ? 0 : 64);
      g.lineTo(k * 32 + shift + 64, dir > 0 ? 64 : 0);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// one line of lettering on a clear ground
function lettering(text, { w = 512, h = 96, size = 70, color = '#ffffff' } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `italic 900 ${size}px "Kanit", "Arial Black", Arial, sans-serif`;
  if ('letterSpacing' in g) g.letterSpacing = '6px';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const decal = (map, o = {}) => std({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.5, ...o });

// a repeating picture, or one for a small screen: draw(g, w, h)
function picture(w, h, draw, repeat = false) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const FONT = '"Kanit", "Arial Black", Arial, sans-serif';

// honeycomb cut out of a black sheet; one picture is two cells wide
function honeycomb(g, w, h) {
  g.fillStyle = '#17181a';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const r = w / 3; // corner radius of a cell on this grid
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
    g.beginPath();
    for (let k = 0; k < 6; k++) g.lineTo(x * w + r * 0.84 * Math.cos((k * Math.PI) / 3), y * h + r * 0.84 * Math.sin((k * Math.PI) / 3));
    g.fill();
  }
}
// woven bag cloth
function cloth(g, w) {
  g.fillStyle = '#1d1e20';
  g.fillRect(0, 0, w, w);
  const s = w / 16;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    g.fillStyle = (i + j) % 2 ? '#26282b' : '#141517';
    g.fillRect(i * s + 0.5, j * s + 0.5, s - 1, s - 1);
  }
}
// quilted heating blanket
function quilt(g, w) {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, w);
  const q = g.createLinearGradient(0, 0, w, w);
  for (const [k, c] of [[0, '#6a6a6a'], [0.12, '#dcdcdc'], [0.5, '#ffffff'], [0.88, '#c4c4c4'], [1, '#6a6a6a']]) q.addColorStop(k, c);
  g.fillStyle = q;
  g.fillRect(0, 0, w, w);
  g.strokeStyle = '#3a3a3a';
  g.lineWidth = w / 26;
  g.setLineDash([w / 12, w / 20]);
  g.strokeRect(0, 0, w, w);
}
// a map with the way to go
function mapScreen(g, w, h) {
  g.fillStyle = '#10161c';
  g.fillRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const road = (pts, col, lw) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(x * w, y * h));
    g.stroke();
  };
  g.fillStyle = '#14301f';
  g.fillRect(w * 0.62, 0, w * 0.38, h * 0.36);
  g.fillStyle = '#12304a';
  g.fillRect(0, h * 0.72, w * 0.36, h * 0.28);
  for (const q of [[[0, 0.3], [1, 0.42]], [[0.2, 0], [0.28, 1]], [[0.74, 0], [0.7, 1]], [[0, 0.66], [1, 0.8]]]) road(q, '#33414d', 13);
  road([[0.46, 1], [0.45, 0.72], [0.47, 0.36], [0.72, 0.4], [0.74, 0]], '#3fa2ff', 17);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (const [x, y] of [[0.455, 0.66], [0.49, 0.8], [0.455, 0.765], [0.42, 0.8]]) g.lineTo(x * w, y * h);
  g.fill();
  g.fillStyle = '#0c7d4a';
  g.fillRect(w * 0.03, h * 0.06, w * 0.34, h * 0.26);
  g.fillStyle = '#ffffff';
  g.font = `700 ${h * 0.15}px ${FONT}`;
  g.fillText('↱ 300 m', w * 0.055, h * 0.24);
}
// a lap timer's figures
function timerScreen(g, w, h) {
  g.fillStyle = '#06090b';
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.fillStyle = '#f2f5f2';
  g.font = `700 ${h * 0.5}px ${FONT}`;
  g.fillText('1:27.4', w * 0.5, h * 0.62);
  g.fillStyle = '#35d04a';
  g.fillRect(w * 0.04, h * 0.74, w * 0.55, h * 0.18);
  g.fillStyle = '#062b0b';
  g.font = `700 ${h * 0.17}px ${FONT}`;
  g.fillText('-0.32', w * 0.3, h * 0.89);
  g.fillStyle = '#9fb0b8';
  g.fillText('LAP 6', w * 0.8, h * 0.89);
}
// an action camera's front display
function cameraScreen(g, w, h) {
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff3226';
  g.beginPath();
  g.arc(w * 0.17, h * 0.3, h * 0.12, 0, 7);
  g.fill();
  g.fillStyle = '#f2f5f2';
  g.textAlign = 'center';
  g.font = `700 ${h * 0.34}px ${FONT}`;
  g.fillText('REC', w * 0.56, h * 0.42);
  g.fillText('02:14', w * 0.5, h * 0.84);
}
// soft pool of light
function pool(g, w, h) {
  g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [k, a] of [[0, 0.62], [0.35, 0.5], [0.6, 0.24], [0.82, 0.06], [1, 0]]) q.addColorStop(k, `rgba(255,255,255,${a})`);
  g.fillStyle = q;
  g.fillRect(-1, -1, 2, 2);
}
// a race number on a white plate
function number(text) {
  return picture(512, 410, (g, w, h) => {
    g.fillStyle = '#f3f3f1';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#0d0e10';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 372;
    do g.font = `italic 900 ${(size -= 8)}px ${FONT}`;
    while (g.measureText(text).width > w * 0.84);
    g.fillText(text, w * 0.49, h * 0.54);
  });
}

const AFTER = ['Silencer', 'SilencerEndCap', 'SilencerRecess', 'SilencerFace', 'SilencerOutlet', 'SilencerPipe', 'SilencerCover', 'GuardBolts', 'GuardBoltWells', 'GuardSlots', 'SilencerClamp', 'LinkPipe'];
const MIRRORS = ['MirrorStalks', 'MirrorHousings', 'MirrorGlass', 'MirrorScrews'];
const ARM = ['PlateHolderArm', 'LicencePlateBack', 'LicencePlate', 'RearReflector', 'RearSignalStalks', 'RearSignalReflectors', 'RearSignalBulbs', 'RearSignals'];

export const GROUPS = {
  exhaust: 'ท่อ', wheels: 'ล้อ ยาง', brakes: 'เบรก', body: 'แฟริ่ง', hands: 'แฮนด์', ride: 'ช่วงล่าง', guard: 'การ์ด', light: 'ไฟ', gear: 'อุปกรณ์',
};

// Each item: name and note for the page, the stock meshes it replaces, and
// make(M, A, find) -> [parent, name, geometry, material] rows. `see` is the
// close-up the page shows when the item goes on: camera side, target, distance.
// Of the items with the same `one` only one can be on. `pipe`: which exhaust
// the sound model plays, see engine-dsp.js. `park` items stay in the
// garage: they come off for a ride. `wear` gives stock
// meshes another finish: (M, A) => { mesh name: material, or mesh => material }.
const canRows = (name, g, M, A, label = A.etched) => [
  ['Can', g.can, A.titanium], ['Bands', g.bands, A.bandSteel], ['Carbon', g.cap, A.carbon], ['Steel', g.steel, A.bandSteel], ['Welds', g.welds, A.weld], ['Bolts', g.bolts, M.bolt], ['Dark', g.dark, M.ventDark],
  ['Bore', g.bore, M.exhaustHot2], ['Pipe', g.pipe, A.heated], ['Label', g.label, label], ['Seal', g.seal, M.rubber],
].filter(([, shape]) => shape).map(([part, ...rest]) => ['Exhaust', name + part, ...rest]);
const shortRows = (g, M, A) => [
  ['ShortCan', g.body, A.heated], ['ShortCanCone', g.cone, A.carbon], ['ShortCanBands', g.bands, A.bandSteel], ['ShortCanNet', g.mesh, M.exhaustHot2], ['ShortCanPipe', g.pipe, A.heated], ['ShortCanSteel', g.steel, A.bandSteel],
  ['ShortCanStrap', g.strap, A.satin], ['ShortCanBolts', g.bolts, M.bolt],
].map((row) => ['Exhaust', ...row]);
// the insert, in the outlet of whichever can is fitted
const LONG = ['exhaust', 'fullsys'];
const insertRows = (can, short, M, A) => [[LONG, 'Insert', P.insert(...P.canEnd(can))], [['shorty'], 'ShortInsert', P.insert(...F.shortEnd(short))]].flatMap(([fits, name, g]) => [
  ['Exhaust', name, g.plate, A.bandSteel, { fits }], ['Exhaust', name + 'Bolt', g.bolt, M.bolt, { fits }], ['Exhaust', name + 'Bore', g.bore, M.exhaustHot2, { fits }], ['Exhaust', name + 'Dark', g.dark, M.ventDark, { fits }],
]);
const headerRows = (h, M, A) => [['RaceHeaders', h.pipes, A.heated], ['RaceHeaderWelds', h.welds, A.weld], ['RaceHeaderFlanges', h.steel, A.bandSteel], ['RaceHeaderBolts', h.bolts, M.bolt]].map((row) => ['Exhaust', ...row]);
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
    id: 'damper', group: 'ride', name: 'กันสะบัด', note: 'โช้คกันสะบัดหน้าถัง ขยับตามแฮนด์จริงตอนขี่', hide: [], see: [[-0.55, 1, 0.28], [0.36, 0.9, 0], 1.0],
    make: (M, A) => {
      const g = P.damper();
      return [
        ['damperBody', 'DamperBody', g.body, A.anod], ['damperBody', 'DamperCaps', g.caps, A.satin], ['damperBody', 'DamperKnob', g.knob, M.bolt], ['damperRod', 'DamperRod', g.rod, M.chrome], ['damperRod', 'DamperEye', g.eye, M.bolt],
        ['MainFrame', 'DamperBracket', g.bracket, A.satin], ['MainFrame', 'DamperNuts', g.nuts, M.bolt], ['UpperTripleClamp', 'DamperArm', g.arm, A.satin],
      ];
    },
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
    id: 'grips', group: 'hands', name: 'ปลอกแฮนด์', note: 'ปลอกยางลายวงแหวนกันลื่น ล็อกด้วยปลอกอะโนไดซ์', hide: ['Grips'], see: [[-0.65, 0.7, 0.5], [0.38, 0.87, 0.24], 0.75],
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
    make: (M, A) => {
      const g = F.rearsets();
      return [['FootControls', 'BilletRearsets', g.alu, A.anod], ['FootControls', 'BilletRearsetArms', g.black, A.satin], ['FootControls', 'BilletHeelGuards', g.carbon, A.carbon], ['FootControls', 'BilletRearsetBolts', g.steel, M.bolt], ['FootControls', 'BilletShiftRod', g.rods, M.bolt]];
    },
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
    make: (M, A) => {
      const g = F.caseGuards();
      return [['Engine', 'CaseGuards', g.shell, A.nylon], ['Engine', 'CaseGuardPlates', g.plate, A.anod], ['Engine', 'CaseGuardBolts', g.bolts, M.bolt]];
    },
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
    make: (M, A, find) => {
      const g = F.actionCamera(find('UpperCowl'));
      return [['UpperCowl', 'ActionCam', g.body, A.nylon], ['UpperCowl', 'ActionCamMount', g.mount, A.satin], ['UpperCowl', 'ActionCamLens', g.lens, M.plasticGloss], ['UpperCowl', 'ActionCamLcd', g.lcd, A.rec], ['UpperCowl', 'ActionCamLamp', g.light, A.recLed]];
    },
  },
  {
    id: 'bag', group: 'gear', one: 'pillion', name: 'กระเป๋าท้าย', note: 'กระเป๋าผ้ากันน้ำรัดบนเบาะซ้อน', hide: [], see: [[-0.5, 0.35, 0.95], [-0.7, 1.05, 0], 1.3],
    make: (M, A) => {
      const g = F.tailBag();
      return [['Seats', 'TailBag', g.body, A.cloth], ['Seats', 'TailBagPiping', g.piping, A.satin], ['Seats', 'TailBagZip', g.zip, A.anod], ['Seats', 'TailBagStraps', g.straps, A.nylon], ['Seats', 'TailBagBuckles', g.buckles, A.nylon]];
    },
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
];

// ---- the other two bikes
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
for (const id of ['levers', 'leverguard', 'grips']) COMMON[id] = { make: bars(item(id).make) };
for (const id of ['phone', 'laptimer']) COMMON[id] = { make: bars((...q) => item(id).make(...q).filter(([to]) => to === 'FrontFork').map(([, ...rest]) => ['Controls', ...rest])) };
COMMON.carbonwheel = { hide: item('carbonwheel').hide.filter((n) => n !== 'RimStripe') };
for (const id of ['forged', 'slicks', 'letters', 'chain', 'radguard', 'smoketail', 'glow', 'stands', 'warmers']) COMMON[id] = {};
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
  },
  cbr600rr: {
    ...COMMON,
    exhaust: { note: 'ท่อสลิปออนใต้เบาะ ปลายคาร์บอน เสียงดุขึ้น', hide: STOCK_CAN, see: [[-0.9, 0.35, 0.75], [-0.85, 0.88, 0], 1.3], make: (M, A) => canRows('SlipOn', P.exhaust(null, CBR_CAN), M, A) },
    insert: { see: [[-1, 0.3, 0.4], [-0.98, 0.92, 0], 0.9], make: (M, A) => insertRows(CBR_CAN, CBR_SHORT, M, A) },
    shorty: { note: 'ย้ายท่อจากใต้เบาะลงข้างพักเท้าแบบรถแข่ง เสียงดังที่สุด', hide: CBR_AFTER, hear: [-0.62, 0.46, 0.21], see: [[-0.3, 0.12, 1], [-0.42, 0.36, 0.17], 1.35], make: (M, A) => shortRows(F.shortCan(CBR_SHORT), M, A) },
    fullsys: { hide: [...CBR_AFTER, 'Headers', 'PreChamber'], make: (M, A) => [...headerRows(F.headers({ back: 0.018, lift: 0.015, tuck: 0.034 }), M, A), ...canRows('Race', P.exhaust(null, { ...CBR_CAN, run: CBR_UP }), M, A, A.racing)] },
    tail: { ...COMMON.tail, hide: [...PLATE, 'PlateHolderBolts', 'PlateHolderSockets'] },
    discs: {},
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
const lists = { zx6r: ITEMS };
// what can be fitted to that bike
export const itemsFor = (kind) => (lists[kind] ??= ITEMS.filter((q) => OTHERS[kind][q.id]).map((q) => ({ ...q, ...OTHERS[kind][q.id] })));

// ready-made sets for the page
export const SETS = {
  track: {
    name: 'ชุดสนาม', color: 'gold', wheel: 'gold',
    on: ['fullsys', 'tail', 'screen', 'seat', 'levers', 'sliders', 'damper', 'wings', 'carbon', 'pads', 'forged', 'chain', 'slicks', 'discs', 'calipers', 'lines', 'fork', 'shock', 'belly', 'numbers', 'blockoffs', 'leverguard', 'grips', 'yoke', 'rearsets', 'fuelcap', 'cases', 'radguard', 'laptimer'],
  },
  street: { name: 'ชุดถนน', color: 'green', wheel: 'stock', on: ['exhaust', 'tail', 'screen', 'levers', 'sliders', 'pads', 'chain', 'letters', 'lines', 'yoke', 'cases', 'radguard', 'smoketail'] },
  tour: { name: 'ชุดเดินทาง', color: 'black', wheel: 'stock', on: ['screen', 'sliders', 'cases', 'radguard', 'pads', 'grips', 'leverguard', 'phone', 'camera', 'bag'] },
};

// parts that turn too fast to be seen in ride mode
const BLURRED = new Set(['ForgedSpokes', 'CarbonSpokes', 'FloatRotors']);

function mirrorSoup(geometry) {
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

const clash = (a, b) => [].concat(a.one || []).some((k) => [].concat(b.one || []).includes(k));

export class Kit {
  // onAdd(mesh, parent): called once for every part when it is first made
  constructor(bike, { onAdd = null } = {}) {
    this.bike = bike;
    this.items = itemsFor(bike.userData.bike || 'zx6r');
    this.M = bike.userData.materials;
    this.onAdd = onAdd;
    this.on = new Set();
    this.parts = new Map(); // id -> meshes
    this.color = 'gold';
    this.wheel = 'stock';
    this.number = bikeOf(bike.userData.bike).number; // on the race plates
    this.parked = true;
    this.angle = 0;
    const { M } = this;
    this.stock = {};
    for (const k of ['wheel', 'chain', 'sprocket']) this.stock[k] = { color: M[k].color.clone(), metalness: M[k].metalness, roughness: M[k].roughness };
  }

  #materials() {
    if (this.A) return this.A;
    const A = {
      anod: std({ color: ANOD[this.color].color, metalness: 0.9, roughness: 0.3 }),
      satin: std({ color: '#201f20', metalness: 0.55, roughness: 0.38 }),
      nylon: std({ color: '#161617', metalness: 0, roughness: 0.55 }),
      titanium: phys({ color: '#8f8880', metalness: 1, roughness: 0.34 }),
      bandSteel: std({ color: '#c2beb9', metalness: 1, roughness: 0.24 }),
      weld: std({ color: '#7d6f86', metalness: 1, roughness: 0.4 }),
      heated: std({ color: '#ffffff', metalness: 1, roughness: 0.26, vertexColors: true }),
      carbon: phys({ color: '#ffffff', map: twill(), metalness: 0.15, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
      smoke: phys({ color: '#14171a', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.56, side: THREE.DoubleSide, depthWrite: false }),
      smokeEdge: std({ color: '#2a3036', metalness: 0.2, roughness: 0.15 }),
      etched: std({ color: '#2a2521', map: etching(), metalness: 0.2, roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      amberLed: std({ color: '#ffb44a', emissive: '#ff8a10', emissiveIntensity: 0.9, roughness: 0.3 }),
    };
    Object.assign(A, {
      nickel: std({ color: '#b3ada1', metalness: 1, roughness: 0.3 }),
      braid: std({ color: '#ffffff', map: braid(), metalness: 0.75, roughness: 0.36 }),
      forkGold: std({ color: '#a8853f', metalness: 0.92, roughness: 0.33 }),
      nitride: std({ color: '#c5a96c', metalness: 1, roughness: 0.12 }),
      spring: std({ color: '#d8ae07', metalness: 0.05, roughness: 0.34 }),
      monobloc: decal(lettering('MONOBLOC', { color: '#a3181b' })),
      racing: decal(lettering('FULL TITANIUM', { w: 1024, h: 256, size: 112, color: '#ffffff' }), { color: '#2a2521', metalness: 0.2 }),
      net: std({ color: '#ffffff', map: picture(128, 74, honeycomb, true), metalness: 0.4, roughness: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }),
      smokeRed: phys({ color: '#1c0708', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
      yellowLens: phys({ color: '#ffc414', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
      yellowLed: std({ color: '#ffdc6b', emissive: '#ffc02a', emissiveIntensity: this.M.led.emissiveIntensity, roughness: 0.3 }),
      glow: std({ color: '#ffffff', emissive: '#37e01c', emissiveIntensity: 3.2, roughness: 0.4 }),
      pool: new THREE.MeshBasicMaterial({ color: '#37e01c', map: picture(256, 128, pool), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
      map: std({ color: '#0a0c0e', emissive: '#ffffff', emissiveMap: picture(512, 240, mapScreen), emissiveIntensity: 0.9, roughness: 0.12 }),
      timer: std({ color: '#0a0c0e', emissive: '#ffffff', emissiveMap: picture(256, 120, timerScreen), emissiveIntensity: 0.9, roughness: 0.15 }),
      rec: std({ color: '#0a0c0e', emissive: '#ffffff', emissiveMap: picture(128, 90, cameraScreen), emissiveIntensity: 0.9, roughness: 0.15 }),
      recLed: std({ color: '#ff3a2a', emissive: '#ff1c10', emissiveIntensity: 3, roughness: 0.4 }),
      cloth: std({ color: '#ffffff', map: picture(64, 64, cloth, true), metalness: 0, roughness: 0.88 }),
      warmer: std({ color: '#ffffff', map: picture(64, 64, quilt, true), metalness: 0, roughness: 0.78, side: THREE.DoubleSide }),
      number: std({ color: '#ffffff', map: number(this.number), metalness: 0, roughness: 0.3 }),
    });
    for (const [k, m] of Object.entries(A)) m.name = 'kit-' + k;
    // tyres with coloured lettering: a picture of their own for each wheel
    const tyres = new Map();
    A.tyre = (mesh, look) => {
      const T = mesh.parent.name === 'FrontWheel' ? TYRE.front : TYRE.rear;
      const key = `${mesh.parent.name} ${look.slick} ${look.ink}`;
      if (!tyres.has(key)) {
        const map = tyrePicture(T, look);
        tyres.set(key, Object.assign(std({ color: map ? '#ffffff' : '#211e1c', map, bumpMap: tyrePicture(T, { ...look, heights: true }), bumpScale: 1.6, roughness: look.slick ? 0.6 : 0.68 }), { name: 'kit-tyre' }));
      }
      return tyres.get(key);
    };
    return (this.A = A);
  }

  #build(item) {
    const A = this.#materials();
    const find = (n) => this.bike.getObjectByName(n);
    const list = [];
    for (const [to, name, geometry, material, { park = item.park, fits = null } = {}] of item.make(this.M, A, find)) {
      if (!geometry) continue;
      const m = new THREE.Mesh(geometry, material);
      m.name = name;
      m.castShadow = !material.transparent;
      m.receiveShadow = true;
      if (material === A.smoke) m.renderOrder = 2;
      if (BLURRED.has(name)) m.userData.spokes = true;
      if (park) m.userData.park = true;
      m.userData.fits = fits;
      let parent = find(to);
      if (!parent && to.startsWith('damper')) {
        // two frames that swing with the steering
        parent = new THREE.Group();
        parent.name = to;
        find('Frame').add(parent);
        this[to] = parent;
      }
      parent.add(m);
      list.push(m);
      if (this.onAdd) this.onAdd(m, parent);
    }
    this.parts.set(item.id, list);
  }

  // Makes the parts of an item ahead, out of sight, so that fitting several does
  // not hold up the pictures. Gives the new meshes, none if they were there.
  make(id) {
    const item = this.items.find((q) => q.id === id);
    if (!item || this.parts.has(id)) return [];
    this.#build(item);
    const list = this.parts.get(id);
    for (const m of list) m.visible = m.userData.fit = false;
    return list;
  }

  // is there what this item goes on?
  ready(item, on = this.on) {
    return !item.needs || this.items.some((q) => q.one === item.needs && on.has(q.id));
  }

  // fit exactly these items; { color, wheel, number } are optional
  set(ids, { color = this.color, wheel = this.wheel, number: no = this.number } = {}) {
    this.on = new Set();
    for (const id of ids) {
      const item = this.items.find((q) => q.id === id);
      if (!item) continue;
      // of the parts that go in the same place the last one stays
      for (const q of this.items) if (q !== item && clash(q, item)) this.on.delete(q.id);
      this.on.add(id);
    }
    // an insert is nothing without a can to put it in
    for (const item of this.items) if (!this.ready(item)) this.on.delete(item.id);
    if (ANOD[color]) this.color = color;
    if (WHEELS[wheel]) this.wheel = wheel;
    this.#number(no);
    const off = new Set();
    for (const item of this.items) {
      const on = this.on.has(item.id);
      if (on && !this.parts.has(item.id)) this.#build(item);
      if (on) item.hide.forEach((n) => off.add(n));
    }
    for (const item of this.items) for (const m of this.parts.get(item.id) || []) {
      m.userData.fit = this.on.has(item.id) && !off.has(m.name) && (!m.userData.fits || m.userData.fits.some((id) => this.on.has(id)));
      m.visible = m.userData.fit && (this.parked || !m.userData.park);
    }
    this.#dress();
    const own = new Set([...this.parts.values()].flat());
    const names = new Set(this.items.flatMap((q) => q.hide));
    this.bike.traverse((o) => {
      if (!o.isMesh || !names.has(o.name) || own.has(o)) return;
      if (o.userData.off && !off.has(o.name)) o.visible = true;
      o.userData.off = off.has(o.name);
      if (o.userData.off) o.visible = false;
    });
    this.steer(this.angle);
    this.#paint();
  }

  // stock parts in another finish, and back in their own
  #dress() {
    const wear = new Map();
    for (const item of this.items) if (item.wear && this.on.has(item.id)) for (const [name, m] of Object.entries(item.wear(this.M, this.#materials()))) wear.set(name, m);
    this.bike.traverse((o) => {
      if (!o.isMesh || !(o.userData.own || wear.has(o.name))) return;
      const m = wear.get(o.name);
      o.userData.own ??= o.material;
      o.material = !m ? o.userData.own : m.isMaterial ? m : m(o);
      if (!m) delete o.userData.own;
    });
  }

  toggle(id, on = !this.on.has(id)) {
    const next = new Set(this.on);
    if (on) next.add(id);
    else next.delete(id);
    this.set([...next]);
  }

  #number(no) {
    const text = String(no).replace(/\D/g, '').slice(0, 3);
    if (!text || text === this.number) return;
    this.number = text;
    if (!this.A) return;
    scrap(this.A.number.map);
    this.A.number.map = number(text);
  }

  // is there a part on the bike in the colour of the kit?
  coloured() {
    const { anod, glow, warmer } = this.A || {};
    return this.on.has('chain') || [...this.on].some((id) => (this.parts.get(id) || []).some((m) => [anod, glow, warmer].includes(m.material)));
  }

  // stands and tyre warmers are only there while the bike is parked
  park(parked) {
    this.parked = parked;
    for (const m of [...this.parts.values()].flat()) if (m.userData.park) m.visible = m.userData.fit && parked;
  }

  // the headlights go on or off, those in another colour too
  lights() {
    if (this.A) this.A.yellowLed.emissiveIntensity = this.M.led.emissiveIntensity;
  }

  // after a new livery: the wheels may come in another colour
  repaint() {
    this.#paint();
  }

  #paint() {
    const { M, stock } = this;
    if (this.A) {
      const { anod, glow, warmer, pool: light } = this.A;
      anod.color.set(ANOD[this.color].color);
      warmer.color.set(ANOD[this.color].color);
      glow.emissive.set(GLOW[this.color]);
      light.color.set(GLOW[this.color]);
    }
    const put = (m, to) => {
      m.color.set(to.color);
      m.metalness = to.metalness;
      m.roughness = to.roughness;
    };
    put(M.wheel, this.wheel === 'stock' ? M.wheel.userData.livery || stock.wheel : WHEELS[this.wheel]);
    const chain = this.on.has('chain');
    put(M.chain, chain ? { color: '#bd9b48', metalness: 1, roughness: 0.3 } : stock.chain);
    put(M.sprocket, chain ? { color: ANOD[this.color].color, metalness: 0.9, roughness: 0.3 } : stock.sprocket);
  }

  // the wheel spokes that blur away at speed (ride mode)
  spokes() {
    return [...this.on].flatMap((id) => (this.parts.get(id) || []).filter((m) => m.userData.spokes));
  }

  // the damper follows the bars (angle: as ride mode turns the steering head)
  steer(angle) {
    this.angle = angle;
    if (!this.damperBody || !this.on.has('damper')) return;
    const { hold, pin, axis, stem } = P.DAMPER;
    const q = pin.clone().sub(stem).applyAxisAngle(axis, angle).add(stem);
    const rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), q.clone().sub(hold).normalize());
    this.damperBody.position.copy(hold);
    this.damperRod.position.copy(q);
    this.damperBody.quaternion.copy(rot);
    this.damperRod.quaternion.copy(rot);
  }
}
