// The accessory kit: what can be fitted to the bike, which stock parts each
// item replaces, and where it is attached so that it moves with the steering,
// the wheels and the exploded view. The stock model itself is never changed:
// replaced parts are only hidden, and come back when the accessory is removed.
import * as THREE from 'three';
import { TYRE, tyrePicture } from './chassis.js';
import { damperAt } from './accessory-parts.js';
import { ITEMS, GROUPS } from './accessory-items.js';
import { itemsFor } from './accessory-others.js';
import { bikeOf } from './bikes.js';
import { scrap } from './scrap.js';

export { ITEMS, GROUPS, itemsFor };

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
const TAPE = { gold: '#f0c020', red: '#e3262b', green: '#55d42a', blue: '#2f7bff', black: '#5b5f66', silver: '#eef0f2' }; // reflecting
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
// the label of the battery
function lithium(g, w, h) {
  g.fillStyle = '#e9ebec';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#17181a';
  g.fillRect(0, 0, w, h * 0.3);
  g.textAlign = 'center';
  g.fillStyle = '#7fd34a';
  g.font = `italic 900 ${h * 0.24}px ${FONT}`;
  g.fillText('LiFePO4', w / 2, h * 0.24);
  g.fillStyle = '#17181a';
  g.font = `800 ${h * 0.27}px ${FONT}`;
  g.fillText('12V 4Ah', w / 2, h * 0.63);
  g.font = `600 ${h * 0.14}px ${FONT}`;
  g.fillText('240 CCA', w / 2, h * 0.86);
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

// ready-made sets for the page
export const SETS = {
  track: {
    name: 'ชุดสนาม', color: 'gold', wheel: 'gold',
    on: ['fullsys', 'tail', 'screen', 'seat', 'levers', 'sliders', 'damper', 'wings', 'carbon', 'pads', 'forged', 'chain', 'slicks', 'discs', 'calipers', 'lines', 'fork', 'shock', 'belly', 'numbers', 'blockoffs', 'leverguard', 'grips', 'yoke', 'rearsets', 'fuelcap', 'cases', 'radguard', 'laptimer', 'filter', 'ecu', 'battery', 'cooling', 'oilcap', 'racepads', 'forkguard', 'pegs', 'clipons', 'raceswitch', 'reservoir', 'quickshift'],
  },
  street: { name: 'ชุดถนน', color: 'green', wheel: 'stock', on: ['exhaust', 'tail', 'screen', 'levers', 'sliders', 'pads', 'chain', 'letters', 'lines', 'yoke', 'cases', 'radguard', 'smoketail', 'filter', 'oilcap', 'stripes', 'reservoir', 'quickshift'] },
  tour: { name: 'ชุดเดินทาง', color: 'black', wheel: 'stock', on: ['screen', 'sliders', 'cases', 'radguard', 'pads', 'hotgrips', 'leverguard', 'phone', 'usb', 'forkguard', 'camera', 'bag'] },
};

// parts that turn too fast to be seen in ride mode
const BLURRED = new Set(['ForgedSpokes', 'CarbonSpokes', 'FloatRotors']);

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
      silicone: std({ color: '#b3161a', metalness: 0, roughness: 0.42 }),
      alloy: std({ color: '#b4b8bc', metalness: 1, roughness: 0.38 }),
      cotton: std({ color: '#a32a20', metalness: 0, roughness: 0.9, side: THREE.DoubleSide }),
      sinter: std({ color: '#b0713f', metalness: 0.7, roughness: 0.5 }),
      tape: std({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.12, metalness: 0.1, roughness: 0.32, polygonOffset: true, polygonOffsetFactor: -2 }),
      ecu: decal(lettering('RACE ECU', { w: 256, h: 96, size: 44, color: '#ffffff' })),
      lithium: decal(picture(256, 128, lithium)),
      buttonRed: std({ color: '#c8181c', roughness: 0.35 }), buttonGreen: std({ color: '#1f9e34', roughness: 0.35 }),
      buttonBlue: std({ color: '#1f5fd0', roughness: 0.35 }), buttonYellow: std({ color: '#e0b414', roughness: 0.35 }),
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
    if (item.id === 'damper') this.damper = damperAt(item.by);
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
    const { anod, glow, warmer, silicone, tape } = this.A || {};
    return this.on.has('chain') || this.on.has('cooling') || [...this.on].some((id) => (this.parts.get(id) || []).some((m) => [anod, glow, warmer, silicone, tape].includes(m.material)));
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
      const { anod, glow, warmer, silicone, tape, pool: light } = this.A;
      for (const m of [anod, warmer, silicone]) m.color.set(ANOD[this.color].color);
      tape.color.set(TAPE[this.color]);
      tape.emissive.set(TAPE[this.color]);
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
    const { hold, pin, axis, stem } = this.damper;
    const q = pin.clone().sub(stem).applyAxisAngle(axis, angle).add(stem);
    const rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), q.clone().sub(hold).normalize());
    this.damperBody.position.copy(hold);
    this.damperRod.position.copy(q);
    this.damperBody.quaternion.copy(rot);
    this.damperRod.quaternion.copy(rot);
  }
}
