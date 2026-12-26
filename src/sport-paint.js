// Paint for the R6 and the CBR: every painted panel has a material of its own,
// plain or with artwork drawn at runtime over a side projection of its box.
import * as THREE from 'three';
import { paintShader } from './materials.js';
import { scrap } from './scrap.js';

export const boxUV = (b) => (p) => [(p[0] - b[0]) / (b[1] - b[0]), (p[1] - b[2]) / (b[3] - b[2])];
export function paint(name, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#888', roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, ...o });
  m.name = name;
  paintShader(m);
  return m;
}
export function setPaint(m, s) {
  m.color.set(s.color);
  m.metalness = s.metalness ?? 0.1;
  m.roughness = s.roughness ?? 0.32;
  m.ior = s.ior || 1.5;
  m.specularColor?.set(s.shine || '#ffffff');
  if (m.clearcoat !== undefined) m.clearcoat = s.coat ?? 1;
}
// a canvas over the box [x0, x1, y0, y1] with `ppm` pixels to the metre;
// flip: the panel is looked at from the left, so writing runs the other way
export function artwork(box, ppm, base, draw, flip = false) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.round((box[1] - box[0]) * ppm);
  c.height = Math.round((box[3] - box[2]) * ppm);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(ppm, 0, 0, -ppm, -box[0] * ppm, box[3] * ppm); // draw in metres
  const poly = (pts, fill, holes = []) => {
    g.beginPath();
    for (const l of [pts, ...holes]) {
      l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    }
    g.fillStyle = fill;
    g.fill('evenodd');
  };
  // text h metres high, w wide (null: natural), centred
  const text = (s, x, y, h, w, fill, font, rot = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(flip ? -1 : 1, -1);
    g.scale(h / 100, h / 100);
    g.font = font.replace('$', '100px');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = fill;
    if (w) g.scale(w / (g.measureText(s).width * (h / 100)), 1);
    g.fillText(s, 0, 6);
    g.restore();
  };
  draw({ g, poly, text });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.ppm = ppm;
  return t;
}
// the artwork of a livery: { material key: texture or null }
export function setArt(M, art) {
  for (const [k, t] of Object.entries(art)) {
    const m = M[k];
    if (m.map !== t) scrap(m.map);
    m.map = t;
    if (t) m.color.set('#ffffff');
    m.needsUpdate = true;
  }
}

// 2x2 twill: bright warp and darker weft tows, each shaded round its width
export function twill() {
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
