// Small parts that lie on the panels of the YZF-R6: the seam and the slots of
// the tank, its round badge, the bolts. Each point was projected from the
// studio photos onto the modelled surface: [x, y, z, normal].
import * as THREE from 'three';
import { mesh, both, merge, latheZ, tube, V } from './sport-parts.js';
import { fuelCap } from './rear.js';

const SEAM = [[-0.0101,0.8246,0.1625,-0.28,-0.34,0.9],[0.0037,0.8354,0.1707,-0.31,-0.29,0.9],[0.0174,0.8471,0.1791,-0.31,-0.24,0.92],[0.0312,0.8579,0.1858,-0.3,-0.12,0.95],[0.0449,0.8687,0.1909,-0.3,-0.01,0.95],[0.0586,0.8796,0.1946,-0.27,0.1,0.96],[0.0722,0.8906,0.1966,-0.23,0.2,0.95],[0.0859,0.9017,0.1965,-0.17,0.32,0.93],[0.0977,0.9119,0.1941,-0.12,0.43,0.9],[0.1059,0.9194,0.1906,-0.07,0.53,0.84],[0.1104,0.9261,0.186,-0.02,0.63,0.78],[0.1113,0.9337,0.1792,0.01,0.7,0.71],[0.1094,0.9444,0.1673,0.04,0.79,0.61],[0.1057,0.9553,0.1515,0.05,0.86,0.51],[0.1019,0.9655,0.1318,0.05,0.92,0.4],[0.0981,0.9762,0.103,0.06,0.96,0.28],[0.0953,0.9832,0.0757,0.07,0.98,0.2]];
const SLOTS = [[0.142,0.9599,0.1339,0.15,0.9,0.4],[0.1562,0.9607,0.1258,0.19,0.91,0.38],[0.1663,0.9625,0.1154,0.21,0.92,0.33],[0.1845,0.958,0.1153,0.25,0.9,0.35],[0.1712,0.9565,0.1275,0.23,0.89,0.4],[0.1559,0.9571,0.1341,0.19,0.9,0.4],[0.1646,0.9533,0.1379,0.21,0.88,0.42],[0.1828,0.9533,0.1277,0.25,0.89,0.39],[0.1951,0.9553,0.1143,0.27,0.9,0.34],[0.2122,0.9499,0.1143,0.3,0.89,0.35],[0.199,0.9484,0.1281,0.28,0.88,0.39],[0.1803,0.9488,0.139,0.24,0.87,0.43],[0.188,0.9445,0.143,0.25,0.86,0.45],[0.2064,0.9456,0.1288,0.29,0.87,0.4],[0.2197,0.9487,0.1109,0.31,0.88,0.35],[0.2327,0.9437,0.1115,0.34,0.88,0.35],[0.221,0.9402,0.13,0.3,0.87,0.4],[0.204,0.9396,0.1431,0.28,0.86,0.43],[0.2077,0.9368,0.1463,0.27,0.86,0.43],[0.2256,0.9379,0.1315,0.31,0.86,0.4],[0.2361,0.9419,0.113,0.34,0.88,0.35],[0.2466,0.9369,0.1147,0.38,0.86,0.34],[0.2369,0.9329,0.1329,0.34,0.85,0.4],[0.2225,0.9319,0.1464,0.3,0.86,0.42],[0.2255,0.929,0.1502,0.31,0.85,0.43],[0.2358,0.9299,0.1402,0.35,0.84,0.4],[0.2434,0.9317,0.1296,0.36,0.85,0.39],[0.2503,0.9306,0.1253,0.4,0.83,0.38],[0.2466,0.9269,0.1366,0.4,0.82,0.41],[0.2381,0.9261,0.1461,0.37,0.83,0.42]];
const BADGE = [[0.1259,0.8971,0.2052,-0.12,0.45,0.88],[0.1258,0.9204,0.1907],[0.126,0.8736,0.2156],[0.1024,0.8971,0.2011],[0.149,0.8971,0.2083]];
const BOLTS = [[0.0525,0.6563,0.194,-0.37,-0.04,0.93],[-0.0168,0.3214,0.1957,0.09,-0.51,0.85],[-0.1302,0.3044,0.153,-0.23,0.09,0.97],[0.1098,0.2387,0.1418,-0.06,-0.62,0.78],[0.2404,0.2181,0.1329,0.53,-0.37,0.77],[0.3007,0.7907,0.1839,-0.26,0.58,0.77],[0.6916,0.4469,0.1133,0.49,0.07,0.87],[0.7048,0.3972,0.1112,0.59,0.14,0.8]];

export const lift = (q, h) => [q[0] + q[3] * h, q[1] + q[4] * h, q[2] + q[5] * h];

// fan of a small outline on the surface, h above it
export function patch(ring, h) {
  const pos = [];
  const mid = ring.reduce((s, q) => s.map((v, i) => v + q[i] / ring.length), [0, 0, 0, 0, 0, 0]);
  ring.forEach((q, i) => pos.push(...lift(mid, h), ...lift(ring[(i + 1) % ring.length], h), ...lift(q, h)));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

// a turned part (axis +z) set on the surface
export const setOnto = (g, q, h = 0) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(q[3], q[4], q[5]).normalize())).translate(...lift(q, h));

// domed disc following the surface: c centre with normal, e four points on the
// surface up, down, back and forward of it; r radius
export function badgeDisc(c, e, r, rise = 0.0012) {
  const n = new THREE.Vector3(c[3], c[4], c[5]).normalize();
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize();
  const y = new THREE.Vector3().crossVectors(n, x);
  const at = (q) => { const d = new THREE.Vector3(q[0] - c[0], q[1] - c[1], q[2] - c[2]); return [d.dot(x), d.dot(y), d.dot(n)]; };
  const [u, d, b, f] = e.map(at);
  const ky = (u[2] / u[1] ** 2 + d[2] / d[1] ** 2) / 2;
  const kx = (b[2] / b[0] ** 2 + f[2] / f[0] ** 2) / 2;
  const rows = 7;
  const seg = 48;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const q = i === rows ? r : (r * 0.99 * i) / (rows - 1);
    const a = (j / seg) * 2 * Math.PI;
    const [s, t] = [q * Math.cos(a), q * Math.sin(a)];
    const h = kx * s * s + ky * t * t + (i === rows ? -0.0006 : rise * (1 - 0.25 * (q / r) ** 4));
    const p = new THREE.Vector3(c[0], c[1], c[2]).addScaledVector(x, s).addScaledVector(y, t).addScaledVector(n, h);
    pos.push(p.x, p.y, p.z);
    uv.push(0.5 + (0.5 * s) / r, 0.5 + (0.5 * t) / r);
    if (i < rows && j < seg) { const k = i * (seg + 1) + j; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  o.setIndex(idx);
  o.computeVertexNormals();
  for (let j = 0; j <= seg; j++) o.attributes.normal.setXYZ(j, n.x, n.y, n.z); // the middle, where the triangles are thinnest
  return o;
}

// round mark of three crossed forks, drawn from plain strokes
function forks() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9d8d6';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2b2b2d';
  g.beginPath();
  g.arc(128, 128, 103, 0, 7);
  g.fill();
  g.strokeStyle = '#e6e5e3';
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    g.save();
    g.translate(128, 128);
    g.rotate((i * 2 * Math.PI) / 3);
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(0, -94); g.lineTo(0, -40);
    g.moveTo(-14, -26); g.quadraticCurveTo(0, -56, 14, -26);
    g.moveTo(-14, -26); g.lineTo(-14, 66);
    g.moveTo(14, -26); g.lineTo(14, 66);
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildR6TankDetails(M) {
  const grp = new THREE.Group();
  grp.name = 'TankDetails';
  const s = SEAM.map((q) => V(lift(q, 0)));
  const end = V([0.0945, SEAM[SEAM.length - 1][1] + 0.0042, 0]);
  const line = [...s, V([0.0947, end.y - 0.0012, 0.04]), end];
  grp.add(mesh(both(tube(line, 0.0007, 60, 6)), M.ventDark, 'TankSeam'));
  const dark = [];
  const lip = [];
  for (let i = 0; i < SLOTS.length; i += 6) {
    const q = SLOTS.slice(i, i + 6);
    // (shallow: only the part under the lip is dark)
    const under = { 4: q[2], 5: q[1] };
    dark.push(patch(q.map((p, k) => (under[k] ? p.map((v, c) => v + (under[k][c] - v) * 0.35) : p)), 0.0008));
    lip.push(tube(q.slice(0, 4).map((p) => V(lift(p, 0.0002))), 0.0019, 16, 8));
  }
  grp.add(mesh(both(merge(dark)), M.ventDark, 'TankSlots'), mesh(both(merge(lip)), M.tank, 'TankSlotLips'));
  M.tankBadge = new THREE.MeshPhysicalMaterial({ name: 'tankBadge', map: forks(), roughness: 0.28, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  for (const m of [1, -1]) {
    const flip = (p) => [p[0], p[1], p[2] * m, ...(p.length > 3 ? [p[3], p[4], p[5] * m] : [])];
    grp.add(mesh(badgeDisc(flip(BADGE[0]), BADGE.slice(1).map(flip), 0.0212), M.tankBadge, m > 0 ? 'TankLogoRight' : 'TankLogoLeft'));
  }
  const cap = fuelCap(M);
  cap.position.set(0.024, 0.9902, 0);
  cap.rotation.z = 0.05;
  grp.add(cap);
  return grp;
}

export function buildR6Bolts(M) {
  const head = BOLTS.map((q) => setOnto(latheZ([[0.0034, 0.0012], [0.0036, 0.0024], [0.0055, 0.0026], [0.0068, 0.0016], [0.007, -0.0004]].reverse(), 24), q));
  const bore = BOLTS.map((q) => setOnto(latheZ([[0.0001, 0.001], [0.0037, 0.001]].reverse(), 6), q));
  const grp = new THREE.Group();
  grp.name = 'PanelBolts';
  grp.add(mesh(both(merge(head)), M.bolt, 'PanelBoltHeads'), mesh(both(merge(bore)), M.ventDark, 'PanelBoltBores'));
  return grp;
}
