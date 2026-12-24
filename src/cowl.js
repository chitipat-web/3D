// Front bodywork of the 2019 ZX-6R, sculpted as creased subdivision cages on
// the triangulated points in points.js: nose cowl with its two V arms, ram-air
// mask, headlights, chin, upper side cowl with the vent blade, mid cowl with
// the turn signal, and the windscreen.
import * as THREE from 'three';
import { cage } from './cage.js';
import { loft, mirrorZ, merge, rod } from './geom.js';
import { sideUV } from './livery.js';
import { PT } from './points.js';
import { signalParts } from './signal.js';

const V = (a) => new THREE.Vector3(...a);
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const add = (a, b) => a.map((v, k) => v + b[k]);
const sUV = (p) => sideUV(p[0], p[1]);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
// right-hand geometry -> both sides
const pair = (grp, g, mR, mL, name, tweak) => {
  const r = mesh(g, mR, name + 'Right');
  const l = mesh(mirrorZ(g), mL, name + 'Left');
  if (tweak) [r, l].forEach(tweak);
  grp.add(r, l);
};
const move = (names, d, tag) => Object.fromEntries(names.map((n) => [n + tag, add(PT[n], d)]));

// ------------------------------------------------------------- nose cowl
const NOSE = {
  thin: ['br', 'bb'],
  taper: 0.07,
  relax: 60,
  pts: PT,
  mirror: 'join',
  levels: 4,
  thick: 0.011,
  round: 0.0016,
  out: [1, 0.6, 0],
  faces: [
    ['i0', 'i1', 'R1', 'n1'], ['n1', 'R1', 'li', 'n2'], ['n2', 'li', 'lj', 'n3'], ['n3', 'lj', 'lb', 'n4'], ['n4', 'lb', 'A1', 'e0'],
    ['i1', 'i2', 'R2', 'R1'], ['R1', 'R2', 'l3', 'li'], ['i2', 'i3', 'R3', 'R2'], ['R2', 'R3', 'l2', 'l3'], ['i3', 'i4', 'R4', 'R3'], ['R3', 'R4', 'l1', 'l2'],
    ['i4', 'ic', 'R5', 'R4'], ['R4', 'br', 'bb', 'l1'], ['R4', 'R5', 'br'], ['sp', 's1', 'ic'], ['ic', 's1', 'R6', 'R5'], ['R5', 'R6', 'b2', 'br'],
    ['s1', 's2', 'R7', 'R6'], ['R6', 'R7', 'b2'], ['s2', 's3', 'R8', 'R7'], ['R7', 'R8', 'b1', 'b2'], ['s3', 'ct', 'cm', 'R8'], ['R8', 'cm', 'cl', 'b1'],
  ],
  crease: [[2.4, 'n2', 'R1', 'R2', 'R3', 'R4', 'br']],
  corner: ['ic', 'sp', 'cl', 'ct', 'A1', 'lb', 'li', 'bb', 'br'],
};

// --------------------------------------------------------- headlight cover
const LENS_FACES = [
  ['li', 'l3', 'lb', 'lj'], ['l3', 'l2', 'lbn', 'lb'], ['l2', 'l1', 'lbm', 'lbn'], ['l1', 'bb', 'lo', 'lbm'], ['bb', 'lu1', 'S0', 'lo'], ['lu1', 'lu2', 'le', 'S0'], ['lu2', 'lt', 'le'],
];
const LENS_LOOP = ['li', 'l3', 'l2', 'l1', 'bb', 'lu1', 'lu2', 'lt', 'le', 'S0', 'lo', 'lbm', 'lbn', 'lb', 'lj'];

// ------------------------------------------------------------------- chin
const CHIN = {
  thin: ['cu_', 'lo_'],
  pts: { ...PT, ...move(['lb', 'lbn', 'lbm', 'lo'], [0.001, -0.003, 0], '_'), cu_: add(PT.cu, [0, -0.0022, 0]), cv_: add(PT.cv, [0, -0.002, 0.001]) },
  mirror: 'join',
  levels: 4,
  thick: 0.011,
  round: 0.0014,
  out: [1, 0, 0.3],
  faces: [
    ['e0', 'A1', 'fd', 'fa'], ['fa', 'fd', 'fe', 'fz'],
    ['A1', 'lb_', 'lbn_', 'B1', 'fd'], ['lbn_', 'lbm_', 'B2', 'B1'], ['lbm_', 'lo_', 'ch', 'B2'], ['lo_', 'cu_', 'cp', 'ch'], ['cu_', 'cv_', 'cr', 'cp'],
    ['fd', 'B1', 'U1', 'fe'], ['B1', 'B2', 'U2', 'U1'], ['B2', 'ch', 'U3', 'U2'], ['ch', 'cp', 'cr', 'cq', 'U3'],
  ],
  crease: [[3, 'fa', 'fd', 'B1', 'B2', 'ch', 'cp', 'cr'], [2.5, 'A1', 'fd', 'fe'], [1.6, 'ch', 'U3'], [1.4, 'lo_', 'ch'], [1.2, 'lbn_', 'B1', 'U1'], [1.2, 'lbm_', 'B2', 'U2'], [1.6, 'cu_', 'cp']],
  corner: ['lo_', 'cu_', 'cr', 'cq', 'A1', 'fe', 'fd'],
};

// ------------------------------------------- upper side cowl + vent blade
const UPPER = {
  thin: ['br', 'bb', 'sd2', 'sc3', 'sh', 'sd0', 'S5'],
  taper: 0.028,
  relax: 200,
  tension: 0.03,
  pts: { ...PT, la: mix(PT.lt, PT.le, 0.5), lc: mix(PT.le, PT.S0, 0.5) },
  levels: 4,
  thick: 0.009,
  round: 0.0013,
  uv: sUV,
  out: [0.2, 0.3, 1],
  faces: [
    // ledge over the lamp, the sunk band under it, and the bevel beside the lens
    ['bb', 'br', 'w1', 'lu1'], ['lu1', 'w1', 'w2', 'lu2'], ['br', 'b2', 'w1'], ['b2', 'b1', 'w2', 'w1'], ['lu2', 'w2', 'w3', 'lt'], ['b1', 'wx', 'w3', 'w2'], ['b1', 'M1', 'wx'],
    ['b1', 'cl', 'de', 'M1'], ['M1', 'de', 'dm', 'M2'], ['wx', 'M1', 'ow0'], ['ow0', 'M1', 'M2', 'ow1'], ['M2', 'dm', 'dc', 'fa1'], ['M2', 'fa1', 'fa2'], ['ow1', 'M2', 'fa2', 'fa3'], ['ow1', 'fa3', 'ow3', 'ow2'],
    ['lt', 'w3', 'wx', 'ow0'], ['lt', 'ow0', 'ow1'], ['lt', 'ow1', 'ow2', 'la'], ['la', 'ow2', 'ow3', 'le'], ['le', 'ow3', 'ow4', 'lc'], ['lc', 'ow4', 'ow5', 'S0'],
    // lit face under the fold that runs from the lamp to the corner of the edge
    ['ow3', 'fa3', 'S2', 'S1'], ['ow3', 'S1', 'ow4'], ['S1', 'ow5', 'ow4'], ['fa3', 'fa2', 'dt', 'S2'], ['fa2', 'fa1', 'dt'], ['fa1', 'dc', 'dt'], ['dt', 'S3', 'S2'],
    ['dc', 't1', 'c1', 'dt'], ['dt', 'c1', 'S4', 'S3'], ['c1', 'c2', 'S45', 'S4'], ['t1', 't2', 'c2', 'c1'], ['t2', 't3', 'c3', 'c2'], ['c2', 'c3', 'S5', 'S45'],
    ['t3', 't4', 'c4', 'c35', 'c3'], ['t4', 't5', 'c5', 'c4'], ['c4', 'c5', 'vl', 'vc2'], ['c5', 't5', 't6'], ['c5', 't6', 't7', 'vl'],
    ['vl', 't7', 't8', 'vm'], ['vm', 't8', 'vt'], ['vc2', 'vl', 've3', 've2', 'sc4', 'sb4', 'sa4'], ['vl', 'vm', 've4', 've3'], ['vm', 'vt', 've4'],
    // valley under the top edge and the lit facet below it
    ['c3', 'sv1', 'sv0', 'S5'], ['c3', 'c35', 'sv2', 'sv1'], ['c35', 'c4', 'sv2'],
    ['sv0', 'sv1', 'vc1', 'vsp'], ['sv1', 'sv2', 'svm', 'vc1'], ['sv2', 'c4', 'vc2', 'svm'],
    // fan of ribs with two slots
    ['sh', 'vsp', 'sa1', 'sa0'], ['vsp', 'vc1', 'sa2', 'sa1'], ['vc1', 'svm', 'sa3', 'sa2'], ['svm', 'vc2', 'sa4', 'sa3'],
    ['sb0', 'sb1', 'sc1', 'sc0'], ['sb1', 'sb2', 'sc2', 'sc1'], ['sb2', 'sb3', 'sc3', 'sc2'], ['sb3', 'sb4', 'sc4', 'sc3'],
    ['sd0', 'sd1', 'sve', 'vf'], ['sd1', 'sd2', 've1', 'sve'], ['sc3', 'sc4', 've2', 've1', 'sd2'],
    ['sh', 'sa0', 'sb0', 'sc0', 'sd0', 'vf'],
  ],
  crease: [[4, 'dc', 'dt', 'c1', 'c2', 'c3', 'c4', 'c5'], [4, 'br', 'w1', 'w2', 'w3'], [2, 'w3', 'wx'], [4, 'ow0', 'ow1', 'ow2', 'ow3', 'ow4', 'ow5'], [4, 'dc', 'fa1', 'fa2', 'fa3', 'ow3'], [3.4, 'vsp', 'vc1', 'svm', 'vc2'], [2.6, 'vc2', 'vl', 'vm', 'vt'], [1.6, 'sv0', 'sv1', 'sv2', 'c4']],
  pin: ['c35', 'svm', 'sv0', 'sv1', 'sv2', 'vc1', 'sh', 'vsp', 'sa0', 'sa1', 'sa2', 'sa3', 'sa4', 'sb0', 'sb1', 'sb2', 'sb3', 'sb4', 'sc0', 'sc1', 'sc2', 'sc3', 'sc4', 'sd0', 'sd1', 'sd2', 'sve'],
  corner: ['cl', 'de', 'dc', 'S0', 'S5', 'vf', 'vt', 't8', 'vsp', 'sh', 'sd0', 'sc0', 'sd2', 'lt', 'bb', 'br', 'ow5', 'ow0', 'wx'],
};

const LEG = {
  pts: PT,
  levels: 3,
  thick: 0.003,
  round: 0.0012,
  uv: sUV,
  out: [0, -0.2, 1],
  faces: [['vt', 'lg5', 'lg2'], ['lg2', 'lg5', 'lg4', 'lg3']],
  crease: [],
  corner: ['vt', 'lg3', 'lg4'],
};

// ------------------------ panel under the tank, and the deck sheet ahead of it
const UNDER = {
  relax: 80,
  pts: PT,
  levels: 4,
  thick: 0.003,
  round: 0.0013,
  uv: sUV,
  out: [0, 0.2, 1],
  faces: [
    ['ua', 'ub', 'x_b', 'vb2', 'va'], ['ub', 'uc', 'x_c', 'x_b'], ['x_b', 'x_c', 'vc', 'vb2'], ['uc', 'ud', 'x_d', 'x_c'], ['x_c', 'x_d', 'vd', 'vc'],
    ['ud', 'ue', 'x_e', 'x_d'], ['x_d', 'x_e', 've', 'vd'], ['ue', 'uf', 'ug', 'x_g', 'x_e'], ['x_e', 'x_g', 'vg', 've'], ['ug', 'uh', 'vi', 'vg', 'x_g'], ['uh', 'ui', 'vi'],
  ],
  corner: ['ua', 'va', 've', 'ui', 'vi'],
};
const SHEET = {
  pts: PT,
  levels: 3,
  thick: 0.003,
  round: 0.0012,
  out: [0, 1, 0.4],
  // with the pointed groove both side photos show in it
  faces: [['da', 'db', 'df', 'dd'], ['db', 'vgr0', 'df'], ['db', 'dg', 'vgr1', 'vgr0'], ['dg', 'vgr2', 'vgr1'], ['df', 'vgr0', 'vgr3', 'dh'], ['vgr3', 'vgr2', 'dh'], ['dg', 'ua', 'va', 'dh', 'vgr2']],
  corner: ['da', 'dd', 'ua', 'va', 'db', 'vgr0', 'vgr2'],
  pin: ['vgr0', 'vgr1', 'vgr2', 'vgr3'],
};

// ----------------------------------------------- mid cowl ("Ninja" panel)
const MID = {
  relax: 200,
  tension: 0.03,
  pts: { ...PT, ...move(['S0', 'S1', 'S2', 'S3', 'S4'], [0, -0.0026, -0.003], 'm'), cu_: add(PT.cu, [-0.004, 0.002, -0.002]), cv_: add(PT.cv, [-0.002, 0.003, -0.001]) },
  levels: 4,
  thick: 0.003,
  round: 0.0014,
  uv: sUV,
  out: [0.2, 0, 1],
  faces: [
    ['S0m', 'lo', 'om1', 'om0'], ['lo', 'cu_', 'om1'], ['S1m', 'om0', 'om1', 'cu_'], ['S1m', 'cu_', 'cv_', 'S2m'], ['S2m', 'cv_', 'cr'], ['S2m', 'cr', 'r1', 'S3m'], ['S3m', 'r1', 'r2', 'S4m'], ['S4m', 'r2', 'q1'],
    // flat face round the turn signal, then the panel behind the fold
    ['cr', 'cq', 'sT'], ['cr', 'sT', 'kA'], ['sT', 'sU', 'kB', 'kA'], ['kB', 'sU', 'kU'], ['kU', 'sU', 'kV'], ['kV', 'sU', 'sW', 'kW'], ['kW', 'sW', 'kX'], ['kX', 'sW', 'sB', 'kY'],
    ['cr', 'kA', 'r1'], ['r1', 'kA', 'kB', 'kU'], ['r1', 'kU', 'kV', 'r2'], ['r2', 'kV', 'x1'], ['r2', 'x1', 'q2', 'q1'], ['kV', 'kW', 'x2', 'x1'], ['kW', 'kX', 'x2'], ['x1', 'x2', 'q3', 'q2'],
    ['kX', 'kY', 'x3', 'x2'], ['kY', 'sB', 'x3'], ['x2', 'x3', 'q4', 'q3'], ['sB', 'f1', 'f2', 'x3'], ['cq', 'f0', 'sT'], ['sT', 'f0', 'f1', 'sB'],
    ['x3', 'f2', 'f3', 'x4'], ['x3', 'x4', 'q5', 'q4'], ['x4', 'f3', 'bm', 'q5'], ['q5', 'bm', 'q6'],
  ],
  crease: [[2.6, 'om0', 'om1', 'cu_'], [4, 'cr', 'kA', 'kB', 'kU'], [4, 'kU', 'kV', 'kW', 'kX', 'kY', 'sB']],
  corner: ['S0m', 'om0', 'cu_', 'lo', 'cr', 'cq', 'f3', 'q6', 'q1', 'S4m', 'sT', 'sU', 'sB', 'sW'],
};
// dark plate that closes the corner between the two cowls ahead of the fan
const BRIDGE = {
  pts: { ...PT, k4: add(PT.S4, [0.012, 0.006, -0.0075]), k45: add(PT.S45, [0, 0.007, -0.007]), k5: add(PT.S5, [0, 0.006, -0.008]), kq: add(PT.q1, [0.01, 0.002, -0.006]), kv: add(PT.vf, [0.008, -0.004, -0.007]) },
  levels: 3, thick: 0.002, round: 0.0008, uv: sUV, out: [0.2, 0, 1], fair: 0,
  faces: [['k4', 'k45', 'vbk2', 'kq'], ['k45', 'k5', 'vbk1', 'vbk2'], ['vbk2', 'vbk3', 'kv', 'kq']],
  corner: ['k4', 'k5', 'kq', 'vbk1', 'vbk3', 'kv'],
};
const SIGNAL = { faces: [['sT', 'sU', 'sW', 'sB']], corner: ['sT', 'sU', 'sW', 'sB'] };

// ------------------------------------------------------------ ram-air mask
const MASK = {
  pts: { ...PT, ...move(['i0', 'i1', 'i2', 'i3', 'i4', 'ic', 'sp', 'mb'], [-0.006, -0.002, 0], '_') },
  mirror: 'join',
  levels: 3,
  out: [1, 0.6, 0],
  // a folded rib runs across it from the notch down to the point of the nose
  faces: [['i0_', 'i1_', 'mrC', 'm1'], ['i1_', 'i2_', 'mrC'], ['i2_', 'i3_', 'mrB', 'mrC'], ['i3_', 'i4_', 'mrA', 'mrB'], ['i4_', 'ic_', 'mrA'], ['m1', 'mrC', 'mrB', 'm2'], ['m2', 'mrB', 'mrA', 'ic_', 'sp_', 'mb_']],
  crease: [[3, 'i1_', 'mrC', 'mrB', 'mrA']],
  corner: ['ic_', 'sp_'],
};

// Offset a point of the headlight outline into the lamp
const LAMP_N = V([0.74, 0.18, 0.62]).normalize();

function headlight(M, grp) {
  const at = (n) => V(PT[n]);
  const c = LENS_LOOP.reduce((a, n) => a.add(at(n)), new THREE.Vector3()).multiplyScalar(1 / LENS_LOOP.length);
  // sunk cover, a hair under the surrounding cowl
  const pts = {};
  for (const n of LENS_LOOP) {
    const p = at(n);
    const d = c.clone().sub(p);
    p.addScaledVector(d.normalize(), 0.0025).addScaledVector(LAMP_N, -0.003);
    pts[n] = p.toArray();
  }
  const lens = cage({ pts, faces: LENS_FACES, levels: 3, corner: ['li', 'bb', 'lt', 'lo', 'lb'], out: [0.7, 0.2, 0.6] });
  pair(grp, lens, M.lens, M.lens, 'HeadlightLens', (o) => { o.renderOrder = 3; o.castShadow = false; });

  // smooth closed outline, resampled
  const loop = [];
  const hard = new Set(['li', 'lt', 'lo', 'lb']);
  const L = LENS_LOOP.length;
  LENS_LOOP.forEach((n, i) => {
    const a = V(pts[n]);
    const b = V(pts[LENS_LOOP[(i + 1) % L]]);
    const p0 = hard.has(n) ? a.clone().multiplyScalar(2).sub(b) : V(pts[LENS_LOOP[(i + L - 1) % L]]);
    const nx = LENS_LOOP[(i + 1) % L];
    const p3 = hard.has(nx) ? b.clone().multiplyScalar(2).sub(a) : V(pts[LENS_LOOP[(i + 2) % L]]);
    const cv = new THREE.CatmullRomCurve3([p0, a, b, p3], false, 'centripetal');
    for (let k = 0; k < 4; k++) loop.push(cv.getPoint((1 + k / 4) / 3));
  });
  // black housing: a rim that is widest at the inner end, then a wall going
  // back into the lamp
  const inner = at('li');
  const rim = loop.map((p) => {
    const near = Math.max(0, 1 - p.distanceTo(inner) / 0.085);
    return p.clone().addScaledVector(c.clone().sub(p).normalize(), 0.0045 + 0.006 * near * near).addScaledVector(LAMP_N, -0.006);
  });
  const deep = rim.map((p) => p.clone().addScaledVector(LAMP_N, -0.034).add(c.clone().sub(p).multiplyScalar(0.06)));
  const strip = (A, B) => {
    const n = A.length;
    const pos = [];
    const idx = [];
    for (let i = 0; i < n; i++) pos.push(...A[i].toArray(), ...B[i].toArray());
    for (let i = 0; i < n; i++) {
      const a = 2 * i;
      const b = 2 * ((i + 1) % n);
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // black flange behind the joint between the lamp and the cowl
  const out = (p, d, k) => p.clone().addScaledVector(p.clone().sub(c).normalize(), d).addScaledVector(LAMP_N, k);
  pair(grp, strip(loop.map((p) => out(p, 0.013, -0.011)), loop.map((p) => out(p, -0.002, -0.004))), M.plastic, M.plastic, 'HeadlightFlange');
  pair(grp, strip(loop.map((p) => p.clone().addScaledVector(LAMP_N, -0.0015)), rim), M.lampBezel, M.lampBezel, 'HeadlightBezel');
  pair(grp, strip(rim, deep), M.lampWall, M.lampWall, 'HeadlightReflectorWall');

  // reflector: large dished shards swirling round four cups. Every shard has
  // its own brightness, as the real ones face light or dark parts of the room.
  const U = new THREE.Vector3().subVectors(at('lt'), at('li')).normalize();
  const W = new THREE.Vector3().crossVectors(LAMP_N, U).normalize();
  const uw = (p) => [p.clone().sub(c).dot(U), p.clone().sub(c).dot(W)];
  const flat = deep.map(uw);
  const base = deep.map((p) => p.clone().sub(c).dot(LAMP_N));
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const zAt = (u, w) => {
    let q = 0;
    let t = 0;
    flat.forEach(([e, f], i) => {
      const k = 1 / ((u - e) ** 2 + (w - f) ** 2 + 1e-6);
      q += k * base[i];
      t += k;
    });
    return q / t;
  };
  const P = (u, w, d = 0) => c.clone().addScaledVector(U, u).addScaledVector(W, w).addScaledVector(LAMP_N, zAt(u, w) - d);
  // half-plane clip: keeps the side where (p - o) . n <= 0
  const clip = (poly, o, n) => {
    const r = [];
    const f = (p) => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const x = f(p);
      const y = f(q);
      if (x <= 0) r.push(p);
      if (x < 0 !== y < 0) r.push([p[0] + ((q[0] - p[0]) * x) / (x - y), p[1] + ((q[1] - p[1]) * x) / (x - y)]);
    });
    return r;
  };
  // Two half bowls under lamps at the upper edge, and the drawn-out corner,
  // each cut into mirrors that fan out in rings and turn a little from ring to
  // ring; below them, behind a bright
  // edge, the ribbed chamber of the position light.
  const edge = [[0.07, 0.019], [-0.032, 0.034]];
  const en = [edge[0][1] - edge[1][1], edge[1][0] - edge[0][0]].map((v) => -v / Math.hypot(edge[0][0] - edge[1][0], edge[0][1] - edge[1][1]));
  const main = clip(flat, edge[0], en);
  const chamber = clip(flat, edge[0], en.map((v) => -v));
  const cups = [
    { u: -0.052, w: -0.024, r: 0.066, deep: 0.03, n: [9, 13, 15], ring: [0.007, 0.024, 0.042], t: 0.3 },
    { u: 0.02, w: -0.027, r: 0.064, deep: 0.028, n: [9, 12, 14], ring: [0.007, 0.022, 0.04], t: 1.1 },
    { u: 0.09, w: -0.026, r: 0.045, deep: 0.014, n: [8, 11], ring: [0.006, 0.022], t: 0.5 },
  ];
  const depth = (u, w) => cups.reduce((m, q) => Math.max(m, q.deep * (1 - ((u - q.u) ** 2 + (w - q.w) ** 2) / q.r ** 2)), 0);
  const cells = [];
  for (const q of cups) {
    let zone = main;
    for (const o of cups) {
      if (o === q) continue;
      const d = [o.u - q.u, o.w - q.w];
      const l = Math.hypot(...d);
      const k = 0.5 + (q.r ** 2 - o.r ** 2) / (2 * l * l);
      zone = clip(zone, [q.u + d[0] * k, q.w + d[1] * k], [d[0] / l, d[1] / l]);
    }
    const R = [0, ...q.ring, 0.2];
    for (let j = 0; j + 1 < R.length; j++) {
      const n = j ? q.n[j - 1] : 1;
      if (!j) {
        let c0 = zone;
        for (let k = 0; k < 8; k++) c0 = clip(c0, [q.u + R[1] * Math.cos((k / 8) * Math.PI * 2 + q.t), q.w + R[1] * Math.sin((k / 8) * Math.PI * 2 + q.t)], [Math.cos((k / 8) * Math.PI * 2 + q.t), Math.sin((k / 8) * Math.PI * 2 + q.t)]);
        cells.push({ poly: c0, q, j });
        continue;
      }
      const D = (Math.PI * 2) / n;
      for (let k = 0; k < n; k++) {
        const e = q.t + (k + 0.5 * j) * D + 0.25 * D * Math.sin(3 * k + j);
        const f = q.t + (k + 1 + 0.5 * j) * D + 0.25 * D * Math.sin(3 * (k + 1) + j);
        const f1 = k === n - 1 ? q.t + (n + 0.5 * j) * D + 0.25 * D * Math.sin(j) : f;
        let c1 = clip(zone, [q.u, q.w], [Math.sin(e), -Math.cos(e)]);
        c1 = clip(c1, [q.u, q.w], [-Math.sin(f1), Math.cos(f1)]);
        const m = (e + f1) / 2;
        const N2 = [Math.cos(m), Math.sin(m)];
        c1 = clip(c1, [q.u + N2[0] * R[j], q.w + N2[1] * R[j]], [-N2[0], -N2[1]]);
        c1 = clip(c1, [q.u + N2[0] * R[j + 1], q.w + N2[1] * R[j + 1]], N2);
        cells.push({ poly: c1, q, j, dir: m });
      }
    }
  }
  const pos = [];
  const col = [];
  const nor = [];
  const put3 = (...f) => f.forEach(([p, n, v]) => {
    pos.push(...p.toArray());
    nor.push(...n.toArray());
    col.push(v * 0.97, v * 0.985, v);
  });
  const TONE = [1, 0.2, 1, 0.8, 0.1, 1, 0.5, 1, 0.16, 1, 1, 0.1, 0.9];
  cells.forEach(({ poly, q, j, dir }, si) => {
    if (poly.length < 3) return;
    // longer edges in short steps, so that the dish is round
    const ring = [];
    poly.forEach((p, i) => {
      const o = poly[(i + 1) % poly.length];
      const n = Math.max(1, Math.round(Math.hypot(o[0] - p[0], o[1] - p[1]) / 0.004));
      for (let k = 0; k < n; k++) ring.push([p[0] + ((o[0] - p[0]) * k) / n, p[1] + ((o[1] - p[1]) * k) / n]);
    });
    const m = ring.reduce((e, p) => [e[0] + p[0] / ring.length, e[1] + p[1] / ring.length], [0, 0]);
    const rad = Math.max(0.004, ring.reduce((e, p) => Math.max(e, Math.hypot(p[0] - m[0], p[1] - m[1])), 0));
    const bulge = j ? 0.0026 : 0.0008;
    const tilt = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
    const tone = j ? TONE[(si * 5 + 1) % TONE.length] : 0.35;
    const across = j ? [-Math.sin(dir), Math.cos(dir)] : [0, 1];
    const g = (p, t) => {
      const u = m[0] + (p[0] - m[0]) * t;
      const w = m[1] + (p[1] - m[1]) * t;
      const x = u - m[0];
      const y = w - m[1];
      const h = depth(u, w) - bulge * (1 - t * t) + tilt[0] * x + tilt[1] * y;
      // normal of the mirror: gradient of the height
      const e = 0.0008;
      const H = (a1, b1) => zAt(a1, b1) - depth(a1, b1) - tilt[0] * a1 - tilt[1] * b1 - 0.2 * (((a1 - m[0]) ** 2 + (b1 - m[1]) ** 2) / rad);
      const nn = LAMP_N.clone().addScaledVector(U, -(H(u + e, w) - H(u - e, w)) / (2 * e)).addScaledVector(W, -(H(u, w + e) - H(u, w - e)) / (2 * e)).normalize();
      const s2 = (x * across[0] + y * across[1]) / rad;
      const v = Math.min(1, Math.max(0.05, tone * (1 + 0.7 * s2)));
      return [P(u, w, h), nn, v];
    };
    const T = [1, 0.66, 0.33];
    ring.forEach((p, i) => {
      const o = ring[(i + 1) % ring.length];
      for (let k = 0; k < 2; k++) {
        const f = [g(p, T[k]), g(o, T[k]), g(o, T[k + 1]), g(p, T[k + 1])];
        put3(f[0], f[1], f[2]);
        put3(f[0], f[2], f[3]);
      }
      put3(g(p, T[2]), g(o, T[2]), g(p, 0));
    });
  });
  // the chamber: upright ribs that shorten towards the nose, standing forward
  {
    const E = [edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]];
    const el = Math.hypot(...E);
    const e1 = E.map((v) => v / el);
    const N = 22;
    const front = -0.012;
    for (let k = 0; k < N; k++) {
      const wide = k < 3 ? 1 : 0;
      const s0 = -0.02 + ((el + 0.02) * k) / N;
      const s1 = -0.02 + ((el + 0.02) * (k + 1)) / N;
      let rib = clip(chamber, [edge[0][0] + e1[0] * s0, edge[0][1] + e1[1] * s0], [-e1[0], -e1[1]]);
      rib = clip(rib, [edge[0][0] + e1[0] * s1, edge[0][1] + e1[1] * s1], e1);
      if (rib.length < 3) continue;
      const sOf = (p) => ((p[0] - edge[0][0]) * e1[0] + (p[1] - edge[0][1]) * e1[1] - s0) / (s1 - s0);
      const v3 = (p, back) => {
        const t = Math.min(1, Math.max(0, sOf(p)));
        const lean = (t - 0.5) * (wide ? 0.9 : 1.9);
        const nn = LAMP_N.clone().addScaledVector(U, lean * e1[0]).addScaledVector(W, lean * e1[1]).normalize();
        return [P(p[0], p[1], front + 0.0012 * (2 * t - 1) ** 2 + back), nn, (k % 2 ? 0.9 : 0.62) * (0.55 + 0.45 * t)];
      };
      // each rib in slices across its width
      const SL = 4;
      for (let j = 0; j < SL; j++) {
        const a1 = s0 + ((s1 - s0) * j) / SL;
        const b1 = s0 + ((s1 - s0) * (j + 1)) / SL;
        let sl = clip(rib, [edge[0][0] + e1[0] * a1, edge[0][1] + e1[1] * a1], [-e1[0], -e1[1]]);
        sl = clip(sl, [edge[0][0] + e1[0] * b1, edge[0][1] + e1[1] * b1], e1);
        for (let i = 1; i + 1 < sl.length; i++) put3(v3(sl[0], 0), v3(sl[i], 0), v3(sl[i + 1], 0));
      }
    }
    // its bright upper edge: a narrow band that turns down into the bowls
    const M2 = 24;
    const band = (t, d, off, lean, v) => {
      const p = [edge[0][0] + E[0] * t - en[0] * off, edge[0][1] + E[1] * t - en[1] * off];
      return [P(p[0], p[1], d), LAMP_N.clone().addScaledVector(U, -en[0] * lean).addScaledVector(W, -en[1] * lean).normalize(), v];
    };
    for (let k = 0; k < M2; k++) {
      const a1 = k / M2;
      const b1 = (k + 1) / M2;
      const rows = [[front, -0.0003, 0.2, 1], [front + 0.0006, 0.0016, 0.9, 1], [front + 0.006, 0.0024, 3, 0.8], [front + 0.03, 0.0032, 3, 0.25]];
      for (let j = 0; j + 1 < rows.length; j++) {
        const f = [band(a1, ...rows[j]), band(b1, ...rows[j]), band(b1, ...rows[j + 1]), band(a1, ...rows[j + 1])];
        put3(f[0], f[1], f[2]);
        put3(f[0], f[2], f[3]);
      }
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  pair(grp, rg, M.lampCut, M.lampCut, 'HeadlightReflector');
  const back = rg.clone().translate(-0.006, -0.001, -0.004);
  back.deleteAttribute('color');
  pair(grp, back, M.plastic, M.plastic, 'HeadlightBack');

  // LED chips in the cups
  const led = cups.slice(0, 2).map((q) => {
    const p = P(q.u, q.w + 0.004, q.deep - 0.002);
    return rod(p, p.clone().addScaledVector(LAMP_N, 0.003), 0.0026, 12);
  });
  pair(grp, merge(led), M.led, M.led, 'HeadlightLED');
}

export function buildNose(M) {
  const grp = new THREE.Group();
  grp.name = 'Nose';
  grp.add(mesh(cage(NOSE), M.primary, 'UpperCowl'));
  grp.add(mesh(cage(MASK), M.plastic, 'RamAirIntake'));
  // wire mesh in the open upper corners of the intake
  const Q = MASK.pts;
  const f = (p) => add(p, [0.0022, 0.0012, 0]);
  const gp = { a: f(mix(Q.ic_, Q.mrA, 0.1)), b: f(mix(Q.ic_, Q.sp_, 0.55)), c: f(mix(Q.sp_, Q.mb_, 0.35)), d: f(mix(Q.mrB, Q.m2, 0.12)), e: f(Q.mrB), g: f(Q.mrA) };
  const net = cage({ pts: gp, faces: [['a', 'b', 'g'], ['b', 'c', 'd', 'e', 'g']], levels: 3, corner: ['a', 'c', 'd', 'e', 'g'], out: [1, 0.6, 0], fair: 0, uv: (p) => [(p[1] * 0.8 - p[0] * 0.6) / 0.05, p[2] / 0.05] });
  pair(grp, net, M.grille, M.grille, 'IntakeMesh');
  grp.add(mesh(cage(CHIN), M.primary, 'ChinSpoiler'));
  headlight(M, grp);
  // black tray under the lamps, close under the chin: past its rear edge one
  // looks through to the fork and the radiator
  const ring = (dy, k, dx) => ['fe', 'U1', 'U2', 'U3', 'cq'].map((n) => add(PT[n], [dx, dy, -PT[n][2] * (1 - k)]));
  const rows = [ring(0.004, 0.97, -0.006), ring(0.002, 0.95, -0.03), ring(0.006, 0.92, -0.1)].map((r) => r.slice().reverse().map((p) => [p[0], p[1], -p[2]]).concat(r));
  grp.add(mesh(loft(rows, { su: 3, sv: 3 }), M.plastic, 'LowerDuct'));
  return grp;
}

export function buildSideCowls(M, R, L) {
  const grp = new THREE.Group();
  grp.name = 'SideCowls';
  pair(grp, cage(UPPER), R, L, 'UpperSideCowl');
  pair(grp, cage(LEG), R, L, 'VentLip');
  pair(grp, cage(UNDER), R, L, 'SideCover');
  pair(grp, cage(SHEET), M.plasticGloss, M.plasticGloss, 'DeckSheet');
  pair(grp, cage(MID), R, L, 'MidSideCowl');
  pair(grp, cage(BRIDGE), M.plasticGloss, M.plasticGloss, 'CowlBridge');
  // black flanges behind the joints, so that no light shows through them
  const back = (names, up, dn, d) => {
    const cv = new THREE.CatmullRomCurve3(names.map((k) => V(PT[k])), false, 'centripetal');
    const q = cv.getSpacedPoints(48);
    const pos = [];
    const idx = [];
    const nn = V([0.35, 0.1, 0.93]).normalize();
    q.forEach((a, i) => {
      const t = cv.getTangentAt(i / 48);
      const w = nn.clone().cross(t).normalize();
      if (w.y < 0) w.negate();
      pos.push(...a.clone().addScaledVector(w, up).addScaledVector(nn, -d).toArray(), ...a.clone().addScaledVector(w, -dn).addScaledVector(nn, -d).toArray());
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  pair(grp, merge([back(['ow5', 'S1', 'S2', 'S3', 'S4', 'S45'], 0.008, 0.0055, 0.0085), back(['cu', 'cv', 'cr'], 0.012, 0.01, 0.008)]), M.plastic, M.plastic, 'CowlFlanges');
  // turn signals, flush in the leading edge of the mid cowl
  const n = V([0.45, 0.05, 0.85]).normalize();
  const off = (d, k = 1) => {
    const c = SIGNAL.corner.reduce((a, q) => a.add(V(PT[q])), new THREE.Vector3()).multiplyScalar(0.25);
    return Object.fromEntries(SIGNAL.corner.map((q) => [q, V(PT[q]).sub(c).multiplyScalar(k).add(c).addScaledVector(n, d).toArray()]));
  };
  const lens = cage({ ...SIGNAL, pts: off(0.0015, 0.97), levels: 4, crease: [], out: [0.4, 0, 1] });
  pair(grp, lens, M.lens, M.lens, 'FrontSignalLens', (o) => { o.renderOrder = 3; o.castShadow = false; });
  const sig = signalParts(SIGNAL.corner.map((k) => PT[k]));
  pair(grp, sig.facets, M.signalCut, M.signalCut, 'FrontSignalReflector');
  pair(grp, sig.cup, M.signalCut, M.signalCut, 'FrontSignalCup');
  pair(grp, sig.steps, M.lampFacets, M.lampFacets, 'FrontSignalSteps');
  pair(grp, sig.socket, M.lampWall, M.lampWall, 'FrontSignalSocket');
  pair(grp, sig.bulb, M.amber, M.amber, 'FrontSignalBulb');
  pair(grp, sig.housing, M.plastic, M.plastic, 'FrontSignalHousing');
  return grp;
}

// Windscreen: a bubble between the cowl's inner edge and the arched top edge
export function buildWindscreen(M) {
  const grp = new THREE.Group();
  grp.name = 'Windscreen';
  const base = [PT.mb, PT.sp, PT.s1, PT.s2, PT.s3, PT.ct, mix(PT.ct, PT.sc, 0.5), PT.sc].map((p, i) => add(p, i < 6 ? [-0.004, 0.002, -0.003 * Math.min(1, i)] : [0, 0, 0]));
  const top = [0, 0.16, 0.34, 0.52, 0.69, 0.84, 0.94, 1].map((s) => {
    const z = PT.sc[2] * Math.pow(Math.sin((s * Math.PI) / 2), 0.9);
    const t = (z / PT.sc[2]) ** 2.1;
    return [PT.st[0] + (PT.sc[0] - PT.st[0]) * t, PT.st[1] + (PT.sc[1] - PT.st[1]) * t, z];
  });
  const rows = [];
  for (let j = 0; j <= 8; j++) {
    const v = j / 8;
    const half = base.map((b, i) => {
      const p = mix(b, top[i], v);
      const k = i / (base.length - 1);
      const amt = 0.02 * Math.sin(Math.PI * Math.min(1, v * 0.95)) * (1 - 0.7 * k * k);
      return [p[0] + amt * 0.55, p[1] + amt * 0.75, p[2] + amt * 0.9 * k];
    });
    half[0][2] = 0;
    rows.push(half.slice(1).reverse().map((p) => [p[0], p[1], -p[2]]).concat(half));
  }
  const g = loft(rows, { su: 4, sv: 3 });
  const o = mesh(g, M.screen, 'ScreenGlass');
  o.updateMatrixWorld(true);
  o.renderOrder = 2;
  o.castShadow = false;
  grp.add(o);
  // polished edge of the acrylic
  const edge = rows[8].map(V);
  const cv = new THREE.CatmullRomCurve3(edge).getPoints(60);
  const er = [];
  for (let i = 0; i < cv.length - 1; i++) er.push(rod(cv[i], cv[i + 1], 0.0013, 5));
  const e = mesh(merge(er), M.screenEdge, 'ScreenEdge');
  e.castShadow = false;
  grp.add(e);
  // small wordmark low on the middle of the screen
  const lg = new THREE.PlaneGeometry(0.104, 0.0195, 16, 1);
  const q = lg.attributes.position;
  const c0 = V(rows[1][base.length - 1]);
  const c1 = V(rows[2][base.length - 1]);
  const up = c1.clone().sub(c0).normalize();
  const c = c0.clone().lerp(c1, 0.35).addScaledVector(up, -0.022);
  const ray = new THREE.Raycaster();
  const nrm = new THREE.Vector3(up.y, -up.x, 0);
  for (let i = 0; i < q.count; i++) {
    const at = c.clone().addScaledVector(up, q.getY(i)).add(new THREE.Vector3(0, 0, -q.getX(i)));
    ray.set(at.clone().addScaledVector(nrm, 0.1), nrm.clone().negate());
    const h = ray.intersectObject(o)[0];
    const w = (h ? h.point : at).clone().addScaledVector(nrm, 0.0006);
    q.setXYZ(i, w.x, w.y, w.z);
  }
  lg.computeVertexNormals();
  const logo = mesh(lg, M.screenLogo, 'ScreenLogo');
  logo.renderOrder = 4;
  logo.castShadow = false;
  grp.add(logo);
  return grp;
}
