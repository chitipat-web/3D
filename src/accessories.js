// The accessory kit: what can be fitted to the bike, which stock parts each
// item replaces, and where it is attached so that it moves with the steering,
// the wheels and the exploded view. The stock model itself is never changed:
// replaced parts are only hidden, and come back when the accessory is removed.
import * as THREE from 'three';
import { PT } from './points.js';
import * as P from './accessory-parts.js';
import { FA, RA } from './layout.js';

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

const AFTER = ['Silencer', 'SilencerEndCap', 'SilencerRecess', 'SilencerFace', 'SilencerOutlet', 'SilencerPipe', 'SilencerCover', 'GuardBolts', 'GuardBoltWells', 'GuardSlots', 'SilencerClamp', 'LinkPipe'];
const ARM = ['PlateHolderArm', 'LicencePlateBack', 'LicencePlate', 'RearReflector', 'RearSignalStalks', 'RearSignalReflectors', 'RearSignalBulbs', 'RearSignals'];

// Each item: name and note for the page, the stock meshes it replaces, and
// make(M, A, find) -> [parent, name, geometry, material] rows. `see` is the
// close-up the page shows when the item goes on: camera side, target, distance.
export const ITEMS = [
  {
    id: 'exhaust', name: 'ท่อไทเทเนียม', note: 'ท่อสลิปออนปลายคาร์บอน เสียงดุขึ้น', hide: AFTER, see: [[-0.35, 0.16, 1], [-0.56, 0.45, 0.17], 1.55],
    make: (M, A, find) => {
      const g = P.exhaust(find('HeatGuards'));
      return [['Exhaust', 'SlipOnCan', g.can, A.titanium], ['Exhaust', 'SlipOnBands', g.bands, A.bandSteel], ['Exhaust', 'SlipOnCarbon', g.cap, A.carbon], ['Exhaust', 'SlipOnSteel', g.steel, A.bandSteel], ['Exhaust', 'SlipOnWelds', g.welds, A.weld], ['Exhaust', 'SlipOnBolts', g.bolts, M.bolt], ['Exhaust', 'SlipOnDark', g.dark, M.ventDark], ['Exhaust', 'SlipOnBore', g.bore, M.exhaustHot2], ['Exhaust', 'SlipOnPipe', g.pipe, A.heated], ['Exhaust', 'SlipOnLabel', g.label, A.etched], ['Exhaust', 'SlipOnSeal', g.seal, M.rubber]];
    },
  },
  {
    id: 'tail', name: 'ท้ายสั้น', note: 'ขายึดป้ายชิดไฟท้าย ไฟเลี้ยว LED เส้นบาง', hide: ARM, see: [[-1, 0.32, 0.62], [-0.8, 0.88, 0], 1.5],
    make: (M, A) => {
      const g = P.tailTidy();
      return [['TailEnd', 'TailTidy', g.black, A.satin], ['TailEnd', 'TidyPlate', g.face, M.plate], ['TailEnd', 'TidyLamp', g.lamp, M.led], ['TailEnd', 'TidyReflector', g.reflector, M.reflector], ['TailEnd', 'TidySignals', g.strips, A.amberLed], ['TailEnd', 'TidyBolts', g.bolts, M.bolt]];
    },
  },
  {
    id: 'screen', name: 'ชิลด์สูง', note: 'ชิลด์ทรงดับเบิลบับเบิลสีควัน สูงขึ้น 6 ซม.', hide: ['ScreenGlass', 'ScreenEdge', 'ScreenLogo'], see: [[0.75, 0.3, 0.8], [0.62, 0.98, 0], 1.5],
    make: (M, A) => {
      const g = P.screen(PT);
      return [['Windscreen', 'TallScreen', g.glass, A.smoke], ['Windscreen', 'TallScreenEdge', g.edge, A.smokeEdge], ['Windscreen', 'TallScreenBolts', g.heads, A.anod], ['Windscreen', 'TallScreenSockets', g.sockets, M.engineDark]];
    },
  },
  {
    id: 'seat', name: 'ครอบเบาะเดี่ยว', note: 'ฝาครอบสีตัวถังแทนเบาะซ้อน มีแผ่นรองหลัง', hide: ['PillionSeat', 'PillionSeam'], see: [[-0.45, 0.42, 0.9], [-0.68, 0.98, 0], 1.55],
    make: (M) => {
      const g = P.seatCowl(PT);
      return [['Seats', 'SeatCowl', g.shell, M.primary], ['Seats', 'SeatCowlPad', g.pad, M.seat]];
    },
  },
  {
    id: 'levers', name: 'ก้านเบรก CNC', note: 'ก้านเบรกและคลัตช์สั้นพับได้ พร้อมตุ้มปลายแฮนด์', hide: ['Levers'], see: [[-0.5, 0.75, 0.62], [0.44, 0.88, 0.2], 1.0],
    make: (M, A) => {
      const g = P.levers();
      return [['Controls', 'CncLeverRoots', g.root, A.anod], ['Controls', 'CncLeverBlades', g.blade, A.satin], ['Controls', 'CncKnobsBarEnds', g.knob, A.anod], ['Controls', 'CncLeverPins', g.steel, M.bolt], ['Controls', 'CncLeverSlots', g.slots, M.ventDark]];
    },
  },
  {
    id: 'sliders', name: 'กันล้ม', note: 'กันล้มเฟรม แกนล้อหน้าและหลัง กับปุ่มยกสแตนด์', hide: [], see: [[0.25, 0.12, 1], [0.12, 0.45, 0.2], 2.3],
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
    id: 'damper', name: 'กันสะบัด', note: 'โช้คกันสะบัดหน้าถัง ขยับตามแฮนด์จริงตอนขี่', hide: [], see: [[-0.55, 1, 0.28], [0.36, 0.9, 0], 1.0],
    make: (M, A) => {
      const g = P.damper();
      return [
        ['damperBody', 'DamperBody', g.body, A.anod], ['damperBody', 'DamperCaps', g.caps, A.satin], ['damperBody', 'DamperKnob', g.knob, M.bolt], ['damperRod', 'DamperRod', g.rod, M.chrome], ['damperRod', 'DamperEye', g.eye, M.bolt],
        ['MainFrame', 'DamperBracket', g.bracket, A.satin], ['MainFrame', 'DamperNuts', g.nuts, M.bolt], ['UpperTripleClamp', 'DamperArm', g.arm, A.satin],
      ];
    },
  },
  {
    id: 'wings', name: 'วิงเล็ต', note: 'ปีกคาร์บอนสองข้างแฟริ่ง', hide: [], see: [[0.85, 0.2, 0.75], [0.62, 0.79, 0.16], 1.6],
    make: (M, A) => {
      const g = P.winglet();
      return [['UpperSideCowlRight', 'WingletRight', g, A.carbon], ['UpperSideCowlLeft', 'WingletLeft', mirrorSoup(g), A.carbon]];
    },
  },
  {
    id: 'carbon', name: 'ชุดคาร์บอน', note: 'บังโคลนหน้า บังโคลนหลัง กันร้อนท่อ และบังโซ่คาร์บอน', hide: ['Fender', 'RearHugger', 'HeatGuards', 'ChainGuard'], see: [[0.7, 0.16, 0.9], [0.62, 0.5, 0], 1.9],
    make: (M, A, find) => [
      ['FrontFender', 'CarbonFender', P.weaveRound(find('Fender').geometry, FA, 0.318), A.carbon], ['Frame', 'CarbonHugger', P.weaveRound(find('RearHugger').geometry, RA, 0.33), A.carbon],
      ['Exhaust', 'CarbonHeatGuards', P.weave(find('HeatGuards').geometry), A.carbon], ['Swingarm', 'CarbonChainGuard', P.weave(find('ChainGuard').geometry), A.carbon],
    ],
  },
  {
    id: 'pads', name: 'แผ่นกันรอยถัง', note: 'แผ่นคาร์บอนกลางถังกับยางหนีบเข่า', hide: [], see: [[-0.8, 0.72, 0.62], [-0.05, 0.9, 0.03], 1.35],
    make: (M, A, find) => {
      const tank = [find('FuelTankRight'), find('FuelTankLeft')];
      const [r, l] = P.kneePads(tank);
      return [['Tank', 'TankPad', P.tankPad(tank), A.carbon], ['Tank', 'KneePadRight', r, M.hexPad], ['Tank', 'KneePadLeft', l, M.hexPad]];
    },
  },
  {
    id: 'forged', name: 'ล้อฟอร์จ', note: 'ล้อก้านคู่บาง 10 ก้าน น้ำหนักเบา', hide: ['Rim', 'Spokes'], see: [[0.3, 0.1, 1], [0, 0.42, 0], 3.1],
    make: (M) => ['FrontWheel', 'RearWheel'].flatMap((w) => {
      const g = P.forgedWheel(w === 'FrontWheel');
      return [[w, 'ForgedRim', g.rim, M.wheel], [w, 'ForgedSpokes', g.spokes, M.wheel]];
    }),
  },
  { id: 'chain', name: 'โซ่ทอง', note: 'โซ่ทองกับสเตอร์หลังสีเดียวกับชุดอะโนไดซ์', hide: [], see: [[-0.2, 0.1, -1], [-0.55, 0.36, -0.1], 1.6], make: () => [] },
];

// ready-made sets for the page
export const SETS = {
  track: { name: 'ชุดสนาม', on: ['exhaust', 'tail', 'screen', 'seat', 'levers', 'sliders', 'damper', 'wings', 'carbon', 'pads', 'forged', 'chain'], color: 'gold', wheel: 'gold' },
  street: { name: 'ชุดถนน', on: ['exhaust', 'tail', 'screen', 'levers', 'sliders', 'pads', 'chain'], color: 'green', wheel: 'stock' },
};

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

export class Kit {
  // onAdd(mesh, parent): called once for every part when it is first made
  constructor(bike, { onAdd = null } = {}) {
    this.bike = bike;
    this.M = bike.userData.materials;
    this.onAdd = onAdd;
    this.on = new Set();
    this.parts = new Map(); // id -> meshes
    this.color = 'gold';
    this.wheel = 'stock';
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
    for (const [k, m] of Object.entries(A)) m.name = 'kit-' + k;
    return (this.A = A);
  }

  #build(item) {
    const A = this.#materials();
    const find = (n) => this.bike.getObjectByName(n);
    const list = [];
    for (const [to, name, geometry, material] of item.make(this.M, A, find)) {
      if (!geometry) continue;
      const m = new THREE.Mesh(geometry, material);
      m.name = name;
      m.castShadow = !material.transparent;
      m.receiveShadow = true;
      if (material === A.smoke) m.renderOrder = 2;
      if (name === 'ForgedSpokes') m.userData.spokes = true;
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
    if (item.id === 'damper') this.steer(this.angle);
  }

  // fit exactly these items; { color, wheel } are optional
  set(ids, { color = this.color, wheel = this.wheel } = {}) {
    this.on = new Set(ids.filter((id) => ITEMS.some((q) => q.id === id)));
    if (ANOD[color]) this.color = color;
    if (WHEELS[wheel]) this.wheel = wheel;
    const off = new Set();
    for (const item of ITEMS) {
      const on = this.on.has(item.id);
      if (on && !this.parts.has(item.id)) this.#build(item);
      for (const m of this.parts.get(item.id) || []) m.visible = on;
      if (on) item.hide.forEach((n) => off.add(n));
    }
    const names = new Set(ITEMS.flatMap((q) => q.hide));
    this.bike.traverse((o) => {
      if (!o.isMesh || !names.has(o.name)) return;
      if (o.userData.off && !off.has(o.name)) o.visible = true;
      o.userData.off = off.has(o.name);
      if (o.userData.off) o.visible = false;
    });
    this.#paint();
  }

  toggle(id, on = !this.on.has(id)) {
    const next = new Set(this.on);
    if (on) next.add(id);
    else next.delete(id);
    this.set([...next]);
  }

  #paint() {
    const { M, stock } = this;
    if (this.A) this.A.anod.color.set(ANOD[this.color].color);
    const put = (m, to) => {
      m.color.set(to.color);
      m.metalness = to.metalness;
      m.roughness = to.roughness;
    };
    put(M.wheel, this.wheel === 'stock' ? stock.wheel : WHEELS[this.wheel]);
    const chain = this.on.has('chain');
    put(M.chain, chain ? { color: '#bd9b48', metalness: 1, roughness: 0.3 } : stock.chain);
    put(M.sprocket, chain ? { color: ANOD[this.color].color, metalness: 0.9, roughness: 0.3 } : stock.sprocket);
  }

  // the wheel spokes that blur away at speed (ride mode)
  spokes() {
    return this.on.has('forged') ? this.parts.get('forged').filter((m) => m.userData.spokes) : [];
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
