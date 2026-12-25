// Small parts on the panels of the CBR600RR: the round badge of the tank, the
// maker's word above the intake, the panel bolts. Points on the modelled
// surface under the marks of the studio photos: [x, y, z, normal].
import * as THREE from 'three';
import { mesh, both, merge, latheZ } from './sport-parts.js';
import { fuelCap } from './rear.js';
import { badgeDisc, setOnto, patch } from './r6-details.js';
import { MARKS } from './cbr-marks.js';

const BADGE = [[0.2106, 0.8877, 0.1733, 0.26, 0.51, 0.82], [0.2106, 0.906, 0.1611], [0.2106, 0.869, 0.1841], [0.192, 0.8877, 0.1789], [0.229, 0.8877, 0.167]];
const BOLTS = [[-0.217, 0.613, 0.1405, 0.27, -0.16, 0.95], [0.074, 0.588, 0.2585, -0.12, -0.09, 0.99], [0.188, 0.385, 0.2155, 0.14, -0.46, 0.88], [0.338, 0.334, 0.1461, 0.31, -0.45, 0.84], [0.105, 0.292, 0.1769, 0.04, -0.57, 0.82], [-0.131, 0.295, 0.1516, -0.15, -0.33, 0.93]];
// the band of the nose that carries the word: lower and upper edge from the
// middle outwards, 14 mm apart
const BAND = [[[0.7416, 0.8515, 0], [0.74, 0.8508, 0.014], [0.7379, 0.849, 0.028], [0.7357, 0.847, 0.042]], [[0.7368, 0.8615, 0], [0.7357, 0.8608, 0.014], [0.7337, 0.859, 0.028], [0.7311, 0.857, 0.042]]];

// the slot in the nose beside the screen (rear end, top edge, front end, lower edge)
const SLOT = [[0.4228, 1.0445, 0.1458, 0.25, 0.66, 0.71], [0.4453, 1.0388, 0.1429, 0.28, 0.74, 0.61], [0.4677, 1.0317, 0.1405, 0.32, 0.75, 0.58], [0.4859, 1.023, 0.1417, 0.34, 0.75, 0.56], [0.4941, 1.0167, 0.1446, 0.34, 0.7, 0.63], [0.4839, 1.0177, 0.1487, 0.31, 0.66, 0.69], [0.4589, 1.0254, 0.1514, 0.25, 0.64, 0.73], [0.4341, 1.034, 0.1514, 0.19, 0.58, 0.79]];

const drawn = (w, h, draw) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const wing = (left) => drawn(256, 256, (g) => {
  // (on the left the disc's own axes are turned half round)
  if (left) {
    g.translate(256, 256);
    g.rotate(Math.PI);
  }
  g.fillStyle = '#d6d6d4';
  g.fillRect(0, 0, 256, 256);
  const red = g.createRadialGradient(118, 96, 10, 128, 128, 116);
  red.addColorStop(0, '#d0262c');
  red.addColorStop(1, '#8f1016');
  g.fillStyle = red;
  g.beginPath();
  g.arc(128, 128, 114, 0, 7);
  g.fill();
  g.fillStyle = '#f2f2f0';
  g.save();
  g.translate(130, 104);
  g.scale(left ? -4300 : 4300, -4300);
  const c = MARKS.wing.flat().reduce((s, [x, y], _, a) => [s[0] + x / a.length, s[1] + y / a.length], [0, 0]);
  g.rotate(-0.1);
  g.translate(-c[0], -c[1]);
  for (const l of MARKS.wing) {
    g.beginPath();
    l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  }
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.translate(128, 184);
  g.scale(1.3, 1);
  g.font = '700 34px "Rokkitt", Rockwell, Georgia, serif';
  g.fillText('HONDA', 0, 0);
  g.restore();
});

export function buildCBRDetails(M) {
  const grp = new THREE.Group();
  grp.name = 'TankDetails';
  const mat = (left) => new THREE.MeshPhysicalMaterial({ name: left ? 'tankBadgeLeft' : 'tankBadge', map: wing(left), roughness: 0.25, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  M.tankBadge = mat(false);
  M.tankBadgeLeft = mat(true);
  const ring = new THREE.TorusGeometry(0.0268, 0.0014, 10, 64);
  const seat = new THREE.TorusGeometry(0.0292, 0.0018, 8, 64);
  for (const m of [1, -1]) {
    const flip = (p) => [p[0], p[1], p[2] * m, ...(p.length > 3 ? [p[3], p[4], p[5] * m] : [])];
    const c = flip(BADGE[0]);
    grp.add(mesh(badgeDisc(c, BADGE.slice(1).map(flip), 0.0266, 0.002), m > 0 ? M.tankBadge : M.tankBadgeLeft, m > 0 ? 'TankLogoRight' : 'TankLogoLeft'));
    grp.add(mesh(setOnto(ring.clone(), c, 0.0004), M.chrome, m > 0 ? 'TankLogoRingRight' : 'TankLogoRingLeft'));
    grp.add(mesh(setOnto(seat.clone().scale(1, 1, 0.5), c, -0.0006), M.tankBlack, m > 0 ? 'TankLogoSeatRight' : 'TankLogoSeatLeft'));
  }
  const cap = fuelCap(M);
  cap.position.set(-0.014, 0.9785, 0);
  cap.rotation.z = 0.08;
  grp.add(cap);
  return grp;
}

export function buildCBRBolts(M) {
  const head = BOLTS.map((q) => setOnto(latheZ([[0.0034, 0.0012], [0.0036, 0.0024], [0.0055, 0.0026], [0.0068, 0.0016], [0.007, -0.0004]].reverse(), 22), q));
  const bore = BOLTS.map((q) => setOnto(latheZ([[0.0001, 0.0014], [0.0037, 0.0014]].reverse(), 6), q));
  const grp = new THREE.Group();
  grp.name = 'PanelBolts';
  grp.add(mesh(both(merge(head)), M.bolt, 'PanelBoltHeads'), mesh(both(merge(bore)), M.ventDark, 'PanelBoltBores'));
  grp.add(mesh(both(patch(SLOT, 0.0006)), M.ventDark, 'NoseSlots'));
  // the word on the nose: the traced letters laid on the band
  const L = ['bH', 'bO', 'bN', 'bD', 'bA'].map((k) => MARKS[k]);
  const all = L.flat();
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const slope = (() => { const h = MARKS.bH; const a = MARKS.bA; const low = (l) => l.reduce((m, p) => (p[1] < m[1] ? p : m)); return (low(a)[1] - low(h)[1]) / (low(a)[0] - low(h)[0]); })();
  const base = (x) => MARKS.bH.reduce((m, p) => Math.min(m, p[1] - slope * (p[0] - x0)), 9) + slope * (x - x0);
  const height = Math.max(...MARKS.bH.map((p) => p[1] - base(p[0])));
  const lay = (g) => {
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const z = -0.039 + (0.078 * (q.getX(i) - x0)) / (x1 - x0);
      const v = (q.getY(i) - base(q.getX(i))) / height;
      const a = Math.min(2.999, Math.abs(z) / 0.014);
      const k = Math.floor(a);
      const [lo, hi] = BAND.map((b) => b[k].map((s, c) => s + (b[k + 1][c] - s) * (a - k)));
      const P = lo.map((s, c) => s + (hi[c] - s) * v);
      // right side of the bike stands on the reader's left
      q.setXYZ(i, P[0] + 0.0011, P[1] + 0.0006, -Math.sign(z) * P[2]);
    }
    g.computeVertexNormals();
    return g;
  };
  const words = L.map((l, i) => {
    const s = new THREE.Shape(l.map(([x, y]) => new THREE.Vector2(x, y)));
    const hole = { 1: 'bOi', 3: 'bDi', 4: 'bAi' }[i];
    if (hole) s.holes.push(new THREE.Path(MARKS[hole].map(([x, y]) => new THREE.Vector2(x, y))));
    return lay(new THREE.ShapeGeometry(s));
  });
  const word = new THREE.MeshStandardMaterial({ name: 'noseWord', color: '#c8141c', roughness: 0.4, side: THREE.DoubleSide });
  M.noseWord = word;
  grp.add(mesh(merge(words), word, 'NoseWord'));
  return grp;
}
