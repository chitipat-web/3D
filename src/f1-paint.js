// Paint, carbon and writing of the Formula One car. Three liveries of an
// invented Thai team; everything on the car is drawn here at run time.
import * as THREE from 'three';
import { paint, twill } from './sport-paint.js';
import { scrap } from './scrap.js';
import { rearGlass } from './rear-view.js';
import { readable } from './gauge.js';

const TAU = Math.PI * 2;
const FONT = '$ Kanit, "Arial Black", sans-serif';
export const NUMBER = '96';
let no = NUMBER; // the one that is being painted

export const F1_LIVERIES = {
  naga: {
    id: 'naga', name: 'นาคราช (Naga)', colors: 'เขียวมรกต / เขียวเข้ม / ทอง ลายเกล็ดนาค', motif: 'scales',
    base: '#04302d', main: '#00806f', bright: '#10b79f', metal: '#d8a546', ink: '#f4f1e6', carbon: '#0c0d0e', number: '#f4f1e6',
    helmet: ['#04302d', '#0a9c88', '#d8a546', '#f4f1e6'], suit: ['#052a27', '#00806f', '#d8a546'], nut: '#d8a546', halo: '#101213', shine: 0.26, metalness: 0.42,
  },
  agni: {
    id: 'agni', name: 'อัคนี (Agni)', colors: 'แดงเพลิง / ดำ / เหลืองทอง ลายเปลวไฟ', motif: 'flames',
    base: '#121316', main: '#e8361a', bright: '#ff9d1f', metal: '#ffd257', ink: '#ffffff', carbon: '#0c0d0e', number: '#ffffff',
    helmet: ['#16171a', '#ef4a1d', '#ffb62e', '#ffffff'], suit: ['#15161a', '#e23c1c', '#ffb62e'], nut: '#ff6a1c', halo: '#101213', shine: 0.3, metalness: 0.2,
  },
  chang: {
    id: 'chang', name: 'ช้างเผือก (White Elephant)', colors: 'ขาวงาช้าง / ม่วง / ทอง ลายผ้าไหม', motif: 'silk',
    base: '#eceae4', main: '#4a2886', bright: '#8a5fd0', metal: '#c9a24a', ink: '#ffffff', carbon: '#0c0d0e', number: '#4a2886',
    helmet: ['#f1efe9', '#4a2886', '#c9a24a', '#ffffff'], suit: ['#e9e7e1', '#4a2886', '#c9a24a'], nut: '#8a5fd0', halo: '#f1efe9', shine: 0.3, metalness: 0.12,
  },
};

// Tyres of three softnesses, told apart by the ring on their walls.
export const COMPOUNDS = { soft: '#e8232a', medium: '#f6c81e', hard: '#f2f3f4' };

const std = (o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, ...o });
const phys = (o) => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: 0.4, ...o });

export function f1Materials() {
  const weave = twill();
  const M = {};
  for (const k of ['tub', 'cover', 'fin', 'nosePaint', 'wingMain', 'wingFlap', 'endplate', 'rearMain', 'rearFlap', 'rearEndplate', 'haloCover', 'mirrorShell', 'tcam', 'helmet']) M[k] = paint(k);
  Object.assign(M, {
    carbon: phys({ color: '#d8d8d8', map: weave, metalness: 0.12, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    carbonGloss: phys({ color: '#e6e6e6', map: weave, metalness: 0.15, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 }),
    lip: phys({ color: '#0b0c0d', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
    inside: std({ color: '#040505', roughness: 0.95 }),
    core: std({ color: '#2a2c2f', roughness: 0.6, metalness: 0.7 }),
    rainLight: std({ color: '#ff2418', emissive: '#ff1206', emissiveIntensity: 0.35, roughness: 0.3 }),
    pipe: std({ color: '#8a7462', roughness: 0.32, metalness: 1 }),
    titanium: std({ color: '#a49c94', roughness: 0.36, metalness: 1 }),
    plank: std({ color: '#5b4a38', roughness: 0.85 }),
    tread: std({ color: '#1b1b1c', roughness: 0.78 }),
    wallFront: std({ color: '#ffffff', roughness: 0.72 }),
    wallRear: std({ color: '#ffffff', roughness: 0.72 }),
    rim: phys({ color: '#16171a', roughness: 0.36, metalness: 0.75, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
    rimEdge: std({ color: '#d8a546', roughness: 0.3, metalness: 0.8 }),
    nutRight: std({ color: '#d8a546', roughness: 0.28, metalness: 0.9 }),
    nutLeft: std({ color: '#d8a546', roughness: 0.28, metalness: 0.9 }),
    aluDark: std({ color: '#3a3b3e', roughness: 0.42, metalness: 0.8 }),
    // its heat shows: see F1 brakes in ride-car.js
    brakeCarbon: std({ color: '#26262a', roughness: 0.62, metalness: 0.25, emissive: '#ff4a10', emissiveIntensity: 0 }),
    caliper: std({ color: '#8f8a80', roughness: 0.34, metalness: 0.9 }),
    legs: phys({ color: '#d0d0d0', map: weave, metalness: 0.12, roughness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    cockpit: std({ color: '#141518', roughness: 0.82 }),
    headrest: std({ color: '#1a1b1e', roughness: 0.88 }),
    halo: phys({ color: '#101213', roughness: 0.42, metalness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    mirror: rearGlass(std({ color: '#ffffff', roughness: 0.02, metalness: 1 })),
    seam: std({ color: '#060708', roughness: 0.9 }),
    grip: std({ color: '#26282b', roughness: 0.9 }),
    dashScreen: std({ color: '#ffffff', roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 0.55 }),
    visor: phys({ color: '#23262c', roughness: 0.05, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.7, iridescenceIOR: 1.6 }),
    visorStrip: std({ color: '#08090a', roughness: 0.5 }),
    suitDark: std({ color: '#141518', roughness: 0.9 }),
    suit: std({ color: '#ffffff', roughness: 0.86 }),
    belts: std({ color: '#141414', roughness: 0.8 }),
    gloves: std({ color: '#17181a', roughness: 0.82 }),
    gloveCuff: std({ color: '#ffffff', roughness: 0.84 }),
  });
  for (const [k, c, e] of [['knobA', '#c92c2c'], ['knobB', '#2a62c9'], ['knobC', '#e6e7e9'], ['btnRed', '#dd2424'], ['btnGreen', '#1fae4b'], ['btnYellow', '#f0c21b'], ['btnBlue', '#2563d6'], ['btnWhite', '#eceded'], ['btnOrange', '#f1741c'], ['ledGreen', '#20e05a', 1], ['ledRed', '#ff2a20', 1], ['ledBlue', '#3a66ff', 1]]) {
    M[k] = std({ color: e ? '#111' : c, roughness: 0.42, ...(e && { emissive: c, emissiveIntensity: 0 }) });
  }
  for (const [k, m] of Object.entries(M)) m.name = k;
  // lamps that the bikes have, for the pages that switch them
  for (const k of ['led', 'ledRed', 'lampFacets', 'lampCut']) M[k] = std({ name: k });
  const screen = f1Screen();
  if (screen) {
    M.dashScreen.map = M.dashScreen.emissiveMap = screen.tex;
    M.f1Screen = screen;
  }
  return M;
}

// ---- drawing on a skin (see Skin in f1-geom.js)
function onSkin(skin, w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const span = skin.x1 - skin.x0;
  const long = skin.rows.map((row) => row.reduce((s, p, j) => (j ? s + Math.hypot(p[0] - row[j - 1][0], p[1] - row[j - 1][1]) : 0), 0));
  const tall = (x) => { // the section's length at X, mm
    const i = skin.xs.findIndex((q) => q >= x);
    return i < 1 ? long[0] : long[i - 1] + ((long[i] - long[i - 1]) * (x - skin.xs[i - 1])) / (skin.xs[i] - skin.xs[i - 1] || 1);
  };
  const v = (k) => {
    const q = Math.min(skin.m - 1, Math.max(0, k * skin.res));
    const i = Math.min(skin.m - 2, Math.floor(q));
    return skin.v[i] + (skin.v[i + 1] - skin.v[i]) * (q - i);
  };
  for (const side of [1, -1]) {
    const at = (x, k) => [((x - skin.x0) / span) * w, side > 0 ? h - (v(k) * h) / 2 : (v(k) * h) / 2];
    g.save();
    g.beginPath();
    g.rect(0, side > 0 ? h / 2 : 0, w, h / 2);
    g.clip();
    const poly = (pts, fill) => {
      g.beginPath();
      pts.forEach(([x, k], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, k)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    // between two lines k(x), from x0 to x1
    const band = (x0, x1, a, b, fill, n = 60) => {
      const f = (q) => (typeof q === 'function' ? q : () => q);
      const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
      poly([...xs.map((x) => [x, f(a)(x)]), ...xs.slice().reverse().map((x) => [x, f(b)(x)])], fill);
    };
    const local = (x, k, turn, f) => { // draw in millimetres, upright for who looks at this side
      g.save();
      g.translate(...at(x, k));
      if (side > 0) g.rotate(Math.PI);
      g.scale(w / span, h / 2 / tall(x));
      g.rotate((side > 0 ? 1 : -1) * turn);
      f(g);
      g.restore();
    };
    const text = (s, x, k, size, fill, { turn = 0, wide = 0, line = null, slant = 0 } = {}) => local(x, k, turn, () => {
      g.font = `italic 900 ${size}px ${FONT.slice(2)}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (slant) g.transform(1, 0, slant, 1, 0, 0);
      if (wide) g.scale(wide / g.measureText(s).width, 1);
      if (line) {
        g.lineWidth = size * 0.09;
        g.lineJoin = 'round';
        g.strokeStyle = line;
        g.strokeText(s, 0, size * 0.06);
      }
      g.fillStyle = fill;
      g.fillText(s, 0, size * 0.06);
    });
    draw({ g, side, at, poly, band, local, text, w, h, mm: w / span, tall, fillAll: (f) => { g.fillStyle = f; g.fillRect(0, 0, w, h); }, along: (x0, x1) => g.createLinearGradient(at(x0, 0)[0], 0, at(x1, 0)[0], 0) });
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function flat(w, h, draw, own = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const text = (s, x, y, size, fill, { wide = 0, turn = 0, flip = 1, up = 1, font = `italic 900 ${size}px ${FONT.slice(2)}`, line = null } = {}) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(flip, up);
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (wide) g.scale(wide / g.measureText(s).width, 1);
    if (line) {
      g.lineWidth = size * 0.1;
      g.lineJoin = 'round';
      g.strokeStyle = line;
      g.strokeText(s, 0, size * 0.06);
    }
    g.fillStyle = fill;
    g.fillText(s, 0, size * 0.06);
    g.restore();
  };
  draw({ g, w, h, text, fillAll: (f) => { g.fillStyle = f; g.fillRect(0, 0, w, h); } });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return Object.assign(t, own);
}

const seeded = (n) => () => (n = (n * 48271) % 2147483647) / 2147483647;
const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

// a naga's scales in rows, in millimetres; fade(x) -> 0..1
function scales(o, L, { x0, x1, size, fade, clip }) {
  const { g, mm, w, h, tall } = o;
  g.save();
  clip();
  const px = size * mm;
  const py = (size * 0.86 * h) / 2 / tall((x0 + x1) / 2);
  const [a, b] = [o.at(x0, 0)[0], o.at(x1, 0)[0]];
  const top = o.side > 0 ? h / 2 : 0;
  let row = 0;
  for (let y = top - py; y < top + h / 2 + py; y += py * 0.5, row++) {
    for (let x = a - px; x < b + px; x += px) {
      const cx = x + (row % 2 ? px / 2 : 0);
      const f = fade((cx - a) / (b - a), (y - top) / (h / 2));
      if (f <= 0.02) continue;
      const q = g.createLinearGradient(cx - px * 0.5, 0, cx + px * 0.55, 0);
      q.addColorStop(0, L.main);
      q.addColorStop(0.55, L.bright);
      q.addColorStop(1, L.base);
      g.globalAlpha = f * 0.85;
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(cx - px * 0.45, y);
      g.quadraticCurveTo(cx - px * 0.2, y - py * 0.56, cx + px * 0.5, y);
      g.quadraticCurveTo(cx - px * 0.2, y + py * 0.56, cx - px * 0.45, y);
      g.fill();
      g.globalAlpha = f * 0.75;
      g.strokeStyle = L.metal;
      g.lineWidth = Math.max(0.8, px * 0.028);
      g.beginPath();
      g.moveTo(cx - px * 0.45, y);
      g.quadraticCurveTo(cx - px * 0.2, y - py * 0.56, cx + px * 0.5, y);
      g.stroke();
    }
  }
  g.restore();
  g.globalAlpha = 1;
}
// tongues of fire drawn backwards by the wind: k0 is where they come from
function flames(o, { x0, x1, k0, k1, n, seed, colours, reach }) {
  const r = seeded(seed);
  colours.forEach((c, l) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * ((i + r() * 0.7) / n);
      const k = k0 + (k1 - k0) * r();
      const long = reach * (0.55 + 0.8 * r()) * (1 - l * 0.2);
      const thick = (0.34 + 0.3 * r()) * (1 - l * 0.24);
      const up = (r() - 0.5) * 0.9;
      const pts = [];
      for (let q = 0; q <= 12; q++) {
        const t = q / 12;
        pts.push([x + long * t, k + up * t * t - thick * (1 - t) ** 0.8 * Math.sin(Math.PI * Math.min(1, t * 1.8 + 0.15)) + 0.1 * Math.sin(t * 5 + i)]);
      }
      for (let q = 12; q >= 0; q--) {
        const t = q / 12;
        pts.push([x + long * t, k + up * t * t + thick * (1 - t) ** 1.1 * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.2)) + 0.1 * Math.sin(t * 5 + i)]);
      }
      o.poly(pts, c);
    }
  });
}
// woven silk: a lattice of lozenges with a dot in each
function silk(o, L, { x0, x1, size, clip, colour, alpha }) {
  const { g, mm, h, tall } = o;
  g.save();
  clip();
  const px = size * mm;
  const py = (size * h) / 2 / tall((x0 + x1) / 2);
  const [a, b] = [o.at(x0, 0)[0], o.at(x1, 0)[0]];
  const top = o.side > 0 ? h / 2 : 0;
  g.strokeStyle = g.fillStyle = colour;
  for (let j = 0, y = top; y < top + h / 2 + py; y += py / 2, j++) for (let x = a + (j % 2 ? px / 2 : 0); x < b; x += px) {
    g.globalAlpha = alpha * Math.min(1, Math.max(0, ((x - a) / (b - a)) * 1.6 - 0.1));
    for (const [s, lw] of [[0.44, 0.045], [0.24, 0.03]]) {
      g.lineWidth = Math.max(0.7, px * lw);
      g.beginPath();
      g.moveTo(x - px * s, y);
      g.lineTo(x, y - py * s);
      g.lineTo(x + px * s, y);
      g.lineTo(x, y + py * s);
      g.closePath();
      g.stroke();
    }
    g.fillRect(x - px * 0.05, y - py * 0.05, px * 0.1, py * 0.1);
  }
  g.restore();
  g.globalAlpha = 1;
}

function flag(g, x, y, w, h) { // the Thai flag, centred
  const c = ['#a51931', '#f4f5f8', '#2d2a4a', '#f4f5f8', '#a51931'];
  const t = [1, 1, 2, 1, 1];
  let at = y - h / 2;
  c.forEach((q, i) => {
    g.fillStyle = q;
    g.fillRect(x - w / 2, at, w, (h * t[i]) / 6 + 0.5);
    at += (h * t[i]) / 6;
  });
}

function paintTub(skin, L) {
  return onSkin(skin, 4096, 2048, (o) => {
    const { g, band, text, along, fillAll, at } = o;
    const q = along(-1200, 1500);
    if (L.motif === 'silk') {
      q.addColorStop(0, L.base);
      q.addColorStop(1, L.base);
    } else if (L.motif === 'flames') {
      q.addColorStop(0, L.main);
      q.addColorStop(0.28, mix(L.main, L.base, 0.25));
      q.addColorStop(0.62, L.base);
      q.addColorStop(1, L.base);
    } else {
      q.addColorStop(0, L.base);
      q.addColorStop(0.45, mix(L.base, L.main, 0.55));
      q.addColorStop(1, L.main);
    }
    fillAll(q);
    const clipTo = (a, b, x0, x1) => () => {
      const xs = Array.from({ length: 41 }, (_, i) => x0 + ((x1 - x0) * i) / 40);
      g.beginPath();
      xs.forEach((x, i) => g[i ? 'lineTo' : 'moveTo'](...at(x, a(x))));
      xs.slice().reverse().forEach((x) => g.lineTo(...at(x, b(x))));
      g.closePath();
      g.clip();
    };
    const low = (x) => 4.35 - 0.55 * Math.max(0, Math.min(1, (x + 200) / 1500)) ** 1.4;
    if (L.motif === 'scales') {
      scales(o, L, { x0: -500, x1: 2100, size: 62, fade: (t, v) => Math.max(0, Math.min(1, t * 1.7 - 0.15)) * (0.35 + 0.65 * Math.min(1, v * 2.4)), clip: clipTo(() => 1.3, () => 6, -500, 2100) });
      // a band of the dark green over the nose with gold along it
      band(-1204, 1100, 0, (x) => 1.55 - 0.55 * ((x + 1204) / 2300), L.base);
      band(-1204, 1100, (x) => 1.55 - 0.55 * ((x + 1204) / 2300), (x) => 1.62 - 0.55 * ((x + 1204) / 2300), L.metal);
    } else if (L.motif === 'flames') {
      flames(o, { x0: -1150, x1: 900, k0: 0.4, k1: 4.2, n: 26, seed: 7, colours: [L.main, L.bright, L.metal], reach: 640 });
      band(-1204, -700, 0, 6, L.main);
      flames(o, { x0: -900, x1: -350, k0: 0, k1: 4.4, n: 16, seed: 21, colours: [L.main, L.bright], reach: 560 });
    } else {
      silk(o, L, { x0: -200, x1: 2100, size: 58, colour: L.metal, alpha: 0.6, clip: clipTo(() => 2.2, () => 4.4, -200, 2100) });
      band(-1204, 1200, (x) => 1.4 + 0.75 * ((x + 1204) / 2400), (x) => 1.85 + 1.15 * ((x + 1204) / 2400), L.main);
      band(-1204, 1200, (x) => 1.92 + 1.15 * ((x + 1204) / 2400), (x) => 1.99 + 1.17 * ((x + 1204) / 2400), L.metal);
      band(1200, 2120, 2.15, 3, L.main);
      band(1200, 2120, 3.07, 3.16, L.metal);
    }
    // bare carbon underneath
    band(-1204, 2120, low, 6, L.carbon);
    band(-1204, 2120, (x) => low(x) - 0.05, low, L.metal);
    const at_ = L.motif === 'silk' ? 3.45 : 3.05;
    text('SIAM GP', 640, at_, L.motif === 'silk' ? 110 : 128, L.motif === 'silk' ? L.main : L.ink, { turn: 0.02, wide: 520 });
    text(no, 1120, at_ - 0.05, L.motif === 'silk' ? 118 : 150, L.number, { line: L.motif === 'silk' ? null : 'rgba(0,0,0,0.35)' });
  });
}

// the number on the nose lies across the middle, so it is put on afterwards
function noseNumber(texture, skin, L) {
  if (!texture) return texture;
  const c = texture.image;
  const g = c.getContext('2d');
  const x = -760;
  const i = skin.xs.findIndex((q) => q >= x);
  const row = skin.rows[i];
  const long = row.reduce((s, p, j) => (j ? s + Math.hypot(p[0] - row[j - 1][0], p[1] - row[j - 1][1]) : 0), 0);
  const px = ((x - skin.x0) / (skin.x1 - skin.x0)) * c.width;
  // it is cut in two by the picture's edge: half on the lower side, half on the upper
  for (const y of [c.height, 0]) {
    g.save();
    g.translate(px, y);
    g.scale(c.width / (skin.x1 - skin.x0), c.height / 2 / long);
    g.rotate(Math.PI / 2);
    g.font = `italic 900 118px ${FONT.slice(2)}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = L.number;
    g.fillText(no, 0, 8);
    g.restore();
  }
  return texture;
}

function paintCover(skin, L) {
  return onSkin(skin, 4096, 2048, (o) => {
    const { g, band, text, along, fillAll, at } = o;
    const q = along(1262, 3690);
    const c = L.motif === 'silk' ? [L.base, L.base, L.base] : L.motif === 'flames' ? [L.base, L.base, mix(L.base, L.main, 0.2)] : [L.main, mix(L.main, L.base, 0.45), L.base];
    q.addColorStop(0, c[0]);
    q.addColorStop(0.5, c[1]);
    q.addColorStop(1, c[2]);
    fillAll(q);
    const clipTo = (a, b, x0, x1) => () => {
      const xs = Array.from({ length: 41 }, (_, i) => x0 + ((x1 - x0) * i) / 40);
      g.beginPath();
      xs.forEach((x, i) => g[i ? 'lineTo' : 'moveTo'](...at(x, a(x))));
      xs.slice().reverse().forEach((x) => g.lineTo(...at(x, b(x))));
      g.closePath();
      g.clip();
    };
    const low = (x) => 7.15 - 0.75 * Math.max(0, Math.min(1, (x - 1262) / 1700)) ** 1.2 + 0.5 * Math.max(0, (x - 3000) / 700);
    if (L.motif === 'scales') {
      scales(o, L, { x0: 1262, x1: 3690, size: 84, fade: (t, v) => Math.min(1, 0.2 + v * 1.4) * (1 - 0.75 * t), clip: clipTo(() => 3.2, () => 7.3, 1262, 3690) });
      band(1960, 3690, 0, (x) => 1.5 + 1.1 * ((x - 1960) / 1730), L.base);
      band(1960, 3690, (x) => 1.5 + 1.1 * ((x - 1960) / 1730), (x) => 1.57 + 1.1 * ((x - 1960) / 1730), L.metal);
    } else if (L.motif === 'flames') {
      flames(o, { x0: 1150, x1: 2500, k0: 4.2, k1: 7, n: 26, seed: 11, colours: [L.main, L.bright, L.metal], reach: 1000 });
      flames(o, { x0: 1900, x1: 2500, k0: 0, k1: 2.4, n: 12, seed: 5, colours: [L.main, L.bright], reach: 900 });
    } else {
      silk(o, L, { x0: 1262, x1: 3690, size: 76, colour: L.metal, alpha: 0.75, clip: clipTo(() => 4.4, () => 7.2, 1262, 3690) });
      band(1262, 3690, (x) => 5.2 - 2.4 * ((x - 1262) / 2430) ** 0.8, (x) => 6.15 - 1.1 * ((x - 1262) / 2430), L.main);
      band(1262, 3690, (x) => 6.24 - 1.1 * ((x - 1262) / 2430), (x) => 6.33 - 1.1 * ((x - 1262) / 2430), L.metal);
      band(1960, 3690, 0, (x) => 0.9 + 0.6 * ((x - 1960) / 1730), L.main);
    }
    band(1262, 3690, low, 9, L.carbon);
    band(1262, 3690, (x) => low(x) - 0.06, low, L.metal);
    text('SIAM', 2010, 5.72, 236, L.ink, { turn: 0.075, wide: 760, line: L.motif === 'flames' ? 'rgba(10,10,12,0.9)' : null });
    text('RACING', 2700, 5.0, 92, L.motif === 'silk' ? L.main : L.metal, { turn: 0.2, wide: 370 });
    text(no, 2230, 2.1, 190, L.number, { turn: 0.11 });
    // louvres that let the hot air out, low on the shoulder
    o.local(2640, 3.25, 0.2, () => {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = '#050606';
        g.beginPath();
        g.ellipse(-150 + i * 50, 0, 15, 46, 0.5, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.16)';
        g.lineWidth = 2;
        g.stroke();
      }
    });
    // the joints of the panels
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = 2.2;
    for (const [x, a, b] of [[2140, 0, 9], [3180, 0, 9]]) {
      g.beginPath();
      for (let i = 0; i <= 40; i++) g[i ? 'lineTo' : 'moveTo'](...at(x + 30 * Math.sin((i / 40) * Math.PI), a + ((b - a) * i) / 40));
      g.stroke();
    }
  });
}

const wall = (T, words) => flat(1024, 1024, ({ g, fillAll }) => {
  fillAll('#1a1a1b');
  const mm = 1024 / 720;
  g.translate(512, 512);
  const ring = (r, w, c) => {
    g.beginPath();
    g.arc(0, 0, r * mm, 0, TAU);
    g.lineWidth = w * mm;
    g.strokeStyle = c;
    g.stroke();
  };
  ring(252, 3, '#101011');
  ring(321, 2, '#101011');
  // a broad arc of the softness' colour on two sides, the name between
  for (const s of [0, Math.PI]) {
    g.beginPath();
    g.arc(0, 0, 291 * mm, s - 0.62, s + 0.62);
    g.lineWidth = 15 * mm;
    g.strokeStyle = T;
    g.stroke();
  }
  const write = (s, r, mid, size, fill, gap = 1) => {
    g.font = `italic 900 ${size * mm}px ${FONT.slice(2)}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = fill;
    const wide = [...s].map((q) => (g.measureText(q).width * gap) / (r * mm));
    let a = mid - wide.reduce((x, y) => x + y, 0) / 2;
    [...s].forEach((q, i) => {
      g.save();
      g.rotate(a + wide[i] / 2);
      g.translate(0, -r * mm);
      g.fillText(q, 0, 0);
      g.restore();
      a += wide[i];
    });
  };
  for (const s of [0, Math.PI]) {
    write(words[0], 289, s, 46, T, 1.04);
    write(words[1], 262, s, 11, '#8d8e90', 1.1);
  }
});

function helmetArt(L) {
  const [a, b, c, d] = L.helmet;
  return flat(1024, 512, ({ g, w, h, text, fillAll }) => {
    fillAll(a);
    // u: round the head, 0.5 in front; v: up to the crown
    const y = (t) => h - t * h;
    const curve = (f, fill, f2) => {
      g.beginPath();
      for (let i = 0; i <= 100; i++) g[i ? 'lineTo' : 'moveTo']((i / 100) * w, y(f(i / 100 - 0.5)));
      for (let i = 100; i >= 0; i--) g.lineTo((i / 100) * w, y(f2(i / 100 - 0.5)));
      g.fillStyle = fill;
      g.fill();
    };
    const wave = (u) => 0.62 + 0.13 * Math.cos(u * TAU * 1) + 0.05 * Math.cos(u * TAU * 3);
    curve((u) => wave(u), b, (u) => wave(u) + 0.15);
    curve((u) => wave(u) + 0.165, c, (u) => wave(u) + 0.185);
    curve((u) => 0.34 - 0.08 * Math.cos(u * TAU), b, () => 0);
    curve((u) => 0.36 - 0.08 * Math.cos(u * TAU), c, (u) => 0.385 - 0.08 * Math.cos(u * TAU));
    for (let i = 0; i < 24; i++) { // rays on the crown
      g.fillStyle = i % 2 ? b : a;
      g.fillRect((i / 24) * w, 0, w / 24, h * 0.1);
    }
    for (const x of [0.2, 0.8]) text(no, x * w, y(0.52), 96, d, { line: 'rgba(0,0,0,0.4)' });
    text('SIAM', 0.5 * w, y(0.17), 44, d);
  });
}

const suitArt = (L) => flat(256, 256, ({ g, fillAll }) => {
  const [a, b, c] = L.suit;
  fillAll(a);
  g.fillStyle = b;
  g.fillRect(0, 0, 256, 34);
  g.fillRect(0, 222, 256, 34);
  g.fillStyle = c;
  g.fillRect(0, 36, 256, 6);
  g.fillRect(0, 214, 256, 6);
  const r = seeded(5);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.045)`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 26, 1);
  }
});

export const COLOURED = ['tub', 'cover', 'fin', 'rearMain', 'rearFlap', 'rearEndplate', 'wingFlap', 'endplate', 'wallFront', 'wallRear', 'helmet', 'suit'];

const tyreWalls = (T) => ({
  wallFront: wall(T, ['SIAM SLICK', '280/705-18  TUBELESS  FOR RACING USE ONLY']),
  wallRear: wall(T, ['SIAM SLICK', '375/710-18  TUBELESS  FOR RACING USE ONLY']),
});
export function paintTyres(M, compound) {
  for (const [k, t] of Object.entries(tyreWalls(COMPOUNDS[compound] || COMPOUNDS.medium))) {
    scrap(M[k].map);
    M[k].map = t;
    M[k].needsUpdate = true;
  }
}
export function applyF1Livery(M, id, skins, compound = 'medium', number = NUMBER) {
  no = String(number);
  const L = F1_LIVERIES[id] || F1_LIVERIES.naga;
  const T = COMPOUNDS[compound] || COMPOUNDS.soft;
  const pictures = {
    tub: noseNumber(paintTub(skins.tub, L), skins.tub, L),
    cover: paintCover(skins.cover, L),
    // two pictures in one: of the right side below, of the left side above
    fin: flat(1024, 680, ({ g, w, h, text, fillAll }) => {
      fillAll(L.motif === 'silk' ? L.main : L.base);
      for (const s of [1, -1]) {
        const y = s > 0 ? h / 2 : 0;
        g.fillStyle = L.metal;
        g.fillRect(0, y + h * 0.05, w, 6);
        text('SIAM GP', w * 0.42, y + h * 0.2, 118, L.ink, { wide: 460, flip: -s });
        flag(g, w * 0.74, y + h * 0.19, 92, 62);
      }
    }),
    // and here of the top above, of the underside below. Nothing is written on
    // top: lying flat it is seen from behind, where it would stand on its head
    rearFlap: flat(1024, 352, ({ g, w, h, text, fillAll }) => {
      fillAll(L.motif === 'naga' || L.motif === 'scales' ? L.base : L.main);
      for (const y of [0, h / 2]) {
        g.fillStyle = L.metal;
        g.fillRect(0, y, w, 8);
        if (y) text('SIAM GP', w / 2, y + h * 0.27, 118, L.ink, { wide: 560 });
        else for (const [x, q] of [[0, 1], [w, -1]]) for (let k = 0; k < 3; k++) {
          g.fillStyle = [L.metal, L.bright, L.metal][k];
          g.beginPath();
          for (const [a, b] of [[70 + k * 46, 8], [96 + k * 46, 8], [56 + k * 46, h / 2], [30 + k * 46, h / 2]]) g.lineTo(x + q * a, b);
          g.fill();
        }
      }
    }),
    rearMain: flat(1024, 512, ({ text, w, h, fillAll }) => {
      fillAll(L.carbon);
      for (const y of [0, h / 2]) text('BURIRAM', w / 2, y + h * 0.25, 130, L.motif === 'silk' ? L.metal : L.bright, { wide: 560 });
    }),
    rearEndplate: flat(512, 1024, ({ g, w, h, text }) => {
      for (const s of [1, -1]) {
        const y = s > 0 ? h / 2 : 0;
        const q = g.createLinearGradient(0, y + h / 2, 0, y);
        q.addColorStop(0, L.carbon);
        q.addColorStop(0.45, L.motif === 'silk' ? L.main : L.base);
        q.addColorStop(1, L.main);
        g.fillStyle = q;
        g.fillRect(0, y, w, h / 2);
        g.fillStyle = L.metal;
        g.fillRect(0, y + h * 0.024, w, 5);
        g.save();
        g.translate(w * 0.52, y + h * 0.1);
        g.scale(1, 512 / 744);
        text(no, 0, 0, 128, L.ink, { flip: -s });
        g.restore();
      }
    }),
    endplate: flat(512, 448, ({ g, w, h, text, fillAll }) => {
      fillAll(L.motif === 'scales' ? L.base : L.main);
      for (const s of [1, -1]) {
        const y = s > 0 ? h / 2 : 0;
        g.fillStyle = L.metal;
        g.fillRect(0, y + h / 2 - 12, w, 6);
        text('SIAM', w * 0.56, y + h * 0.26, 96, L.ink, { wide: 230, flip: -s });
      }
    }),
    wingFlap: flat(1024, 512, ({ g, w, h, text, fillAll }) => {
      fillAll(L.motif === 'silk' ? L.base : L.main);
      for (const x of [0.24, 0.76]) text('SIAM', w * x, h * 0.18, 92, L.motif === 'silk' ? L.main : L.ink, { wide: 210 });
      g.fillStyle = L.metal;
      g.fillRect(0, 0, w, 12);
    }),
    ...tyreWalls(T),
    helmet: helmetArt(L),
    suit: suitArt(L),
  };
  for (const [k, t] of Object.entries(pictures)) {
    if (M[k].map !== t) scrap(M[k].map);
    M[k].map = t;
    M[k].color.set(t ? '#ffffff' : k === 'wingFlap' ? L.main : L.base);
    M[k].needsUpdate = true;
  }
  const plain = { nosePaint: L.motif === 'flames' ? L.main : L.motif === 'silk' ? L.base : L.base, wingMain: L.carbon, haloCover: L.halo, mirrorShell: L.main, tcam: '#f6c81e' };
  for (const [k, c] of Object.entries(plain)) M[k].color.set(c);
  for (const k of ['tub', 'cover', 'fin', 'nosePaint', 'wingFlap', 'endplate', 'rearFlap', 'rearEndplate', 'mirrorShell', 'helmet']) {
    M[k].metalness = L.metalness;
    M[k].roughness = L.shine;
  }
  M.rimEdge.color.set(L.motif === 'silk' ? L.bright : L.metal);
  M.nutRight.color.set(L.nut);
  M.nutLeft.color.set(L.nut);
  M.belts.color.set(L.motif === 'silk' ? '#4a2886' : L.motif === 'flames' ? '#c92f19' : '#0b7a68');
  M.gloveCuff.color.set(L.suit[1]);
  return L;
}

// ---- the screen on the steering wheel
export function f1Screen() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 448;
  c.height = 256;
  const g = c.getContext('2d', readable);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const say = (s, x, y, size, fill, align = 'center') => {
    g.font = `italic 900 ${size}px ${FONT.slice(2)}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = fill;
    g.fillText(s, x, y);
  };
  let last = '';
  const set = ({ gear = 'N', speed = 0, rpm = 0, charge = 1, lap = '', wing = false } = {}) => {
    const key = [gear, speed, Math.round(charge * 50), lap, wing, Math.round(rpm / 250)].join();
    if (key === last) return false;
    last = key;
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#11161c';
    g.fillRect(8, 52, 128, 92);
    g.fillRect(312, 52, 128, 92);
    g.fillRect(8, 152, 128, 44);
    g.fillRect(312, 152, 128, 44);
    // revs along the top
    const t = Math.max(0, Math.min(1, (rpm - 4000) / 8500));
    g.fillStyle = '#1c232b';
    g.fillRect(8, 10, 432, 30);
    g.fillStyle = t > 0.9 ? '#4a6cff' : t > 0.72 ? '#ff3b2e' : '#22d267';
    g.fillRect(8, 10, 432 * t, 30);
    say(String(gear), 224, 128, 168, '#ffffff');
    say(String(speed), 72, 92, 58, '#ffffff');
    say('km/h', 72, 130, 18, '#7f8a96');
    say(lap || '--', 376, 92, lap.length > 5 ? 30 : 40, '#ffe04a');
    say('LAP', 376, 130, 18, '#7f8a96');
    say(wing ? 'STRAIGHT' : 'CORNER', 72, 174, 23, wing ? '#22d267' : '#8f99a5');
    say(`${Math.round(rpm / 100) / 10}k`, 376, 174, 27, '#c7d0d9');
    g.fillStyle = '#1c232b';
    g.fillRect(8, 208, 432, 38);
    g.fillStyle = charge > 0.25 ? '#18b7ff' : '#ff8a1e';
    g.fillRect(8, 208, 432 * Math.max(0, Math.min(1, charge)), 38);
    say(`ERS ${Math.round(charge * 100)}%`, 224, 228, 26, '#ffffff');
    tex.needsUpdate = true;
    return true;
  };
  set();
  return { tex, set };
}
