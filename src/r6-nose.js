// Face of the Yamaha YZF-R6 (2017 on): screen, light strips in the slots at
// the sides, the two projector lamps under them, air intake, chin, mirrors
// with their indicators.
import * as THREE from 'three';
import { cage } from './cage.js';
import { merge, mirrorZ, rod, place, loft, tube, latheZ, rbox, flipGeometry } from './geom.js';
import { PT } from './r6-points.js';
import { markGlass } from './rear-view.js';

const V = (q) => new THREE.Vector3(...q);
const add = (a, b) => a.map((v, k) => v + b[k]);
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
const both = (g) => merge([g, mirrorZ(g)]);

// ---------------------------------------------------------------- screen
export function buildR6Screen(M) {
  const grp = new THREE.Group();
  grp.name = 'Windscreen';
  const C = [[0.486, 1.157, 0], [0.541, 1.099, 0], [0.585, 1.054, 0], [0.639, 0.998, 0], [0.702, 0.9375, 0]];
  const E = [PT.e0, PT.e1, PT.e2, PT.e3, PT.e4];
  const p = {};
  const f = [];
  const T = [0, 0.27, 0.5, 0.72, 0.9, 1];
  for (let i = 0; i < 5; i++) T.forEach((t, k) => {
    // round across: it falls away from the middle ever faster
    const q = i ? 2.1 : 1.7;
    const d = Math.pow(t, q);
    p[`p${i}${k}`] = [C[i][0] + (E[i][0] - C[i][0]) * d, C[i][1] + (E[i][1] - C[i][1]) * d + 0.002, E[i][2] * t * (1 + 0.12 * Math.sin(Math.PI * t) * (i < 3 ? 1 : 0.4)) - (k === 5 ? 0.004 : 0)];
    if (i && k) f.push([`p${i - 1}${k - 1}`, `p${i}${k - 1}`, `p${i}${k}`, `p${i - 1}${k}`]);
  });
  // the top edge measured in the photos
  Object.assign(p, { p01: [0.479, 1.151, 0.054], p02: [0.452, 1.131, 0.1], p03: [0.425, 1.11, 0.14], p04: [0.4, 1.0895, 0.17], p05: [0.386, 1.08, 0.18] });
  const g = cage({ pts: p, faces: f, mirror: 'join', levels: 3, out: [0.7, 0.7, 0], fair: 2, relax: 20 });
  const s = mesh(g, M.screen, 'ScreenGlass');
  s.renderOrder = 4;
  s.castShadow = false;
  grp.add(s);
  const top = ['p05', 'p04', 'p03', 'p02', 'p01', 'p00'].map((n) => V(p[n]));
  const rim = [...top, ...top.slice(0, -1).reverse().map((q) => V([q.x, q.y, -q.z]))];
  const e = mesh(tube(rim, 0.0019, 90, 7), M.screenEdge, 'ScreenEdge');
  e.renderOrder = 5;
  grp.add(e);
  const b = [];
  for (const [q, n] of [[[0.4085, 1.0715, 0.1785], [0.4, 0.6, 0.7]], [[0.553, 1.0025, 0.19], [0.55, 0.5, 0.66]]]) {
    const h = latheZ([[0.0001, 0.0026], [0.004, 0.0026], [0.0062, 0.0012], [0.0066, 0]], 18);
    h.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V(n).normalize()));
    h.translate(...add(q, n.map((v) => v * 0.003)));
    b.push(h);
  }
  grp.add(mesh(both(merge(b)), M.controlBlack, 'ScreenBolts'));
  return grp;
}

// ----------------------------------------------------- lights and intake
export function buildR6Face(M) {
  const grp = new THREE.Group();
  grp.name = 'Headlight';
  // slot between cowl and side cowl: a dark recess with a row of small prisms
  const back = (q, d = 0.012) => add(q, [-d * 0.75, -d * 0.1, -d * 0.7]);
  const top = [PT.h1, PT.h2, PT.h3, PT.h4, PT.h5, PT.nL];
  const bot = [PT.k1, PT.k2, PT.k3, PT.k4, [0.76, 0.752, 0.118], [0.771, 0.739, 0.082]];
  const S = {};
  const sf = [];
  top.forEach((q, i) => {
    S['a' + i] = q;
    S['b' + i] = back(mix(q, bot[i], 0.15), i > 4 ? 0.002 : 0.013);
    S['c' + i] = back(mix(q, bot[i], 0.85), i > 4 ? 0.002 : 0.013);
    S['d' + i] = add(bot[i], [-0.002, 0, -0.002]);
    if (i) for (const [m, n] of [['a', 'b'], ['b', 'c'], ['c', 'd']]) sf.push([m + (i - 1), m + i, n + i, n + (i - 1)]);
  });
  grp.add(mesh(both(cage({ pts: S, faces: sf, levels: 2, out: [0.6, 0.1, 0.7], fair: 0, crease: [[1.5, 'b0', 'b1', 'b2', 'b3', 'b4'], [1.5, 'c0', 'c1', 'c2', 'c3', 'c4']] })), M.hood, 'HeadlightBezel'));
  // the strip
  const L = new THREE.CatmullRomCurve3([[0.676, 0.81, 0.207], [0.702, 0.7925, 0.189], [0.731, 0.778, 0.162], [0.754, 0.768, 0.131], [0.77, 0.759, 0.107]].map(V));
  const cells = [];
  const glow = [];
  for (let i = 0; i < 26; i++) {
    const a = L.getPointAt((i + 0.12) / 26);
    const b = L.getPointAt((i + 0.88) / 26);
    const r = 0.0056 * (0.75 + 0.25 * Math.sin((Math.PI * (i + 0.5)) / 26));
    cells.push(rod(a, b, r, 6));
    glow.push(rod(a.clone().add(V([-0.002, 0, -0.002])), b.clone().add(V([-0.002, 0, -0.002])), r * 0.62, 5));
  }
  grp.add(mesh(both(merge(cells)), M.lens, 'PositionLightLens'));
  grp.add(mesh(both(merge(glow)), M.led, 'PositionLight'));
  // projector lamps, looking out from under the slots
  const at = [0.682, 0.713, 0.12];
  const aim = new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V([1, -0.06, 0.1]).normalize());
  const put = (g) => {
    g.applyQuaternion(aim);
    g.translate(...at);
    return g;
  };
  grp.add(mesh(both(put(latheZ([[0.036, -0.05], [0.037, -0.004], [0.0345, 0.002], [0.0325, -0.002], [0.031, -0.012]], 36))), M.hood, 'ProjectorHousing'));
  grp.add(mesh(both(put(latheZ([[0.032, 0], [0.028, -0.014], [0.018, -0.026], [0.0001, -0.03]], 36))), M.headlightInner, 'ProjectorBowl'));
  grp.add(mesh(both(put(latheZ([[0.0265, -0.012], [0.024, -0.003], [0.0175, 0.0035], [0.009, 0.0068], [0.0001, 0.008]], 30))), M.lens, 'ProjectorGlass'));
  grp.add(mesh(both(put(latheZ([[0.0215, -0.013], [0.0001, -0.011]], 24))), M.led, 'ProjectorLED'));
  const dome = mesh(both(put(latheZ([[0.0345, 0.0015], [0.031, 0.008], [0.02, 0.0135], [0.0001, 0.016]], 36))), M.lens, 'HeadlightLens');
  dome.renderOrder = 3;
  grp.add(dome);
  // middle column of the nose, from the cowl down to the chin
  const N = { c4: PT.c4, m3: add(PT.m3, [0.001, 0.001, 0]), a: [0.8145, 0.77, 0], a1: [0.805, 0.768, 0.031], b: [0.823, 0.739, 0], b1: [0.814, 0.738, 0.026], d: [0.79, 0.768, 0.037], e: [0.795, 0.737, 0.03], g: [0.766, 0.81, 0.045] };
  grp.add(mesh(cage({ pts: N, faces: [['c4', 'm3', 'a1', 'a'], ['a', 'a1', 'b1', 'b'], ['m3', 'g', 'd', 'a1'], ['a1', 'd', 'e', 'b1']], mirror: 'join', levels: 3, out: [1, 0, 0.1], fair: 0, crease: [[2, 'm3', 'a1', 'b1']], corner: ['m3', 'b1', 'g', 'e'] }), M.plastic, 'NoseColumn'));
  // intake: walls running back into the dark
  const I = { i: PT.iL, j1: PT.j1, j2: PT.j2, n: add(PT.nL, [-0.003, 0.001, 0]), m: PT.m3 };
  const J = {};
  for (const k of Object.keys(I)) J[k + '_'] = add(I[k], [-0.075, -0.004, k === 'm' || k === 'n' ? 0 : -0.012]);
  J.n_ = [0.72, 0.742, 0.03];
  grp.add(mesh(both(cage({ pts: { ...I, ...J }, faces: [['m', 'i', 'i_', 'm_'], ['i', 'j1', 'j1_', 'i_'], ['j1', 'j2', 'j2_', 'j1_'], ['j2', 'n', 'n_', 'j2_'], ['m_', 'i_', 'j1_', 'j2_', 'n_']], levels: 2, out: { from: [0.74, 0.78, 0.2] }, fair: 0, crease: [[3, 'i', 'i_'], [3, 'n', 'n_'], [3, 'm_', 'i_', 'j1_', 'j2_', 'n_', 'm_']] })), M.ventDark, 'IntakeDuct'));
  // chin: a blade under the lamps, swept back at the sides
  const K = {
    a: [0.825, 0.738, 0], b: [0.807, 0.7365, 0.052], c: [0.771, 0.737, 0.084], d: [0.722, 0.739, 0.135], e: [0.69, 0.742, 0.165],
    m: [0.79, 0.727, 0], m1: [0.77, 0.7235, 0.04], m2: [0.735, 0.723, 0.08], m3: [0.7, 0.729, 0.112], m4: [0.672, 0.738, 0.14],
    g: [0.73, 0.712, 0], g1: [0.715, 0.712, 0.04], g2: [0.69, 0.717, 0.07], g3: [0.655, 0.725, 0.1], g4: [0.64, 0.735, 0.125],
  };
  grp.add(mesh(cage({ pts: K, faces: [['a', 'b', 'm1', 'm'], ['b', 'c', 'm2', 'm1'], ['c', 'd', 'm3', 'm2'], ['d', 'e', 'm4', 'm3'], ['m', 'm1', 'g1', 'g'], ['m1', 'm2', 'g2', 'g1'], ['m2', 'm3', 'g3', 'g2'], ['m3', 'm4', 'g4', 'g3']], mirror: 'join', levels: 3, thick: 0.004, out: [0.1, -1, 0], fair: 0, crease: [[1.4, 'm', 'm1', 'm2', 'm3', 'm4']], corner: ['e'] }), M.plastic, 'NoseChin'));
  // ribbed ducts and brackets that show between the lamps
  const r = [];
  for (let i = 0; i < 6; i++) r.push(place(rbox(0.05, 0.003, 0.052, 0.0012), { p: [0.66 - i * 0.004, 0.702 - i * 0.0105, 0.052], r: [0, 0, 0.1] }));
  r.push(place(rbox(0.03, 0.05, 0.1, 0.006), { p: [0.625, 0.69, 0.045] }), place(rbox(0.012, 0.03, 0.02, 0.002), { p: [0.665, 0.688, 0.012] }));
  grp.add(mesh(both(merge(r)), M.plastic, 'NoseDuct'));
  return grp;
}

// --------------------------------------------------------------- mirrors
// Mirrors: a housing of flat facets with a sharp fold round the front, the
// indicator let into it under the fold (corners triangulated from two photos).
const GLASS = (z, y, d = 0) => 0.5664 + 0.3 * (0.401 - z) + 0.18 * (y - 1.017) + d; // the mirror's plane, turned to the rider
export function buildR6Mirrors(M) {
  const grp = new THREE.Group();
  grp.name = 'Mirrors';
  const p = {
    k0: [0.5835, 1.028, 0.403], k1: [0.6082, 1.02, 0.3915], k2: [0.645, 1.0254, 0.3668], k3: [0.681, 1.0094, 0.2767],
    L1: [0.6201, 1.0145, 0.3862], L2: [0.6443, 1.0202, 0.3654], L3: [0.6773, 1.0045, 0.2756], L4: [0.6738, 0.9975, 0.2747], L5: [0.6476, 0.9762, 0.298],
    t0: [0.593, 1.0495, 0.3895], t1: [0.602, 1.0575, 0.35], t2: [0.618, 1.056, 0.3], i0: [0.626, 1.04, 0.258], i1: [0.625, 1.0, 0.247], b0: [0.588, 0.988, 0.369], b1: [0.592, 0.9755, 0.34], b2: [0.603, 0.9735, 0.292],
    aT: [0.652, 1.0085, 0.212], aF: [0.689, 0.989, 0.212], aB: [0.655, 0.967, 0.212], aR: [0.606, 0.989, 0.212],
    cT: [0.654, 0.995, 0.176], cF: [0.692, 0.976, 0.174], cB: [0.65, 0.95, 0.166], cR: [0.604, 0.977, 0.17],
    dT: [0.65, 0.975, 0.15], dF: [0.686, 0.96, 0.142], dB: [0.645, 0.94, 0.128], dR: [0.6, 0.963, 0.134],
  };
  const ring = (a, b) => ['T', 'F', 'B', 'R'].map((q, i) => { const n = 'TFBR'[(i + 1) % 4]; return [a + q, a + n, b + n, b + q]; });
  const shell = cage({
    pts: p, levels: 4, thick: 0.003, round: 0.0008, fair: 0, out: { from: [0.63, 1.0, 0.3] },
    faces: [
      ['k0', 'k1', 't1', 't0'], ['k1', 'k2', 't2', 't1'], ['k2', 'k3', 'i0', 't2'], ['k3', 'aF', 'aT', 'i0'],
      ['k1', 'L1', 'L2', 'k2'], ['k2', 'L2', 'L3', 'k3'], ['k3', 'L3', 'L4', 'aF'],
      ['k0', 'b0', 'L1', 'k1'], ['b0', 'b1', 'L5', 'L1'], ['b1', 'b2', 'L5'], ['b2', 'i1', 'aB', 'L5'], ['L5', 'aB', 'aF', 'L4'],
      ['i0', 'aT', 'aR', 'i1'], ['i1', 'aR', 'aB'], ...ring('a', 'c'), ...ring('c', 'd'),
    ],
    crease: [[4, 'k0', 'k1', 'k2', 'k3'], [1.5, 'k3', 'aF'], [2, 'L1', 'b0'], [2, 'k1', 'L1']],
    corner: ['L1', 'L2', 'L3', 'L4', 'L5', 'k0', 'k1'],
  });
  grp.add(mesh(both(shell), M.mirrorShell, 'MirrorShells'));
  // rim and glass on the mirror's own plane
  const O = [[0.405, 1.02], [0.4, 1.034], [0.379, 1.0585], [0.36, 1.0635], [0.31, 1.061], [0.272, 1.052], [0.254, 1.036], [0.248, 1.006], [0.262, 0.984], [0.292, 0.9705], [0.335, 0.9685], [0.36, 0.977], [0.388, 0.997]];
  const cz = 0.33;
  const cy = 1.016;
  const outline = (k) => new THREE.Shape(new THREE.SplineCurve([...O, O[0]].map(([z, y]) => new THREE.Vector2(cz + (z - cz) * k, cy + (y - cy) * k)), true).getPoints(72).slice(0, -1));
  const onPlane = (g) => { // drawn in z, y and depth
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const [z, y, d] = [q.getX(i), q.getY(i), q.getZ(i)];
      q.setXYZ(i, GLASS(z, y, d), y, z);
    }
    flipGeometry(g);
    g.computeVertexNormals();
    return g;
  };
  const sh = outline(1);
  sh.holes = [new THREE.Path(outline(0.955).getPoints().reverse())];
  const rim = onPlane(new THREE.ExtrudeGeometry(sh, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016, bevelOffset: -0.0016, bevelSegments: 2 }));
  grp.add(mesh(both(rim), M.mirrorShell, 'MirrorRims'));
  const back = onPlane(new THREE.ExtrudeGeometry(outline(0.965), { depth: 0.002, bevelEnabled: false }).translate(0, 0, 0.007));
  grp.add(mesh(both(back), M.plastic, 'MirrorBacks'));
  grp.add(mesh(markGlass(both(onPlane(new THREE.ShapeGeometry(outline(0.957)).translate(0, 0, 0.0014)))), M.mirrorGlass, 'MirrorGlass'));
  // indicator: a dark bed with a step along the bottom, three round bulbs in
  // bright cups, a clear lens flush with the shell
  const push = (d) => Object.fromEntries(['L1', 'L2', 'L3', 'L4', 'L5'].map((k) => [k, add(p[k], [d * 0.72, -d * 0.18, d * 0.67])]));
  const lens = (d, l, o = {}) => cage({ pts: push(d), faces: [['L1', 'L2', 'L5'], ['L2', 'L3', 'L4', 'L5']], levels: l, out: [1, 0, 0.6], fair: 0, corner: ['L1', 'L2', 'L3', 'L4', 'L5'], ...o });
  grp.add(mesh(both(lens(-0.011, 2)), M.lampWall, 'MirrorSignalBed'));
  const cups = [];
  const bulbs = [];
  const look = new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V([0.72, -0.12, 0.67]).normalize());
  for (const [q, r] of [[[0.643, 1.0045, 0.351], 0.0098], [[0.6545, 0.9985, 0.3215], 0.0092], [[0.6605, 0.9945, 0.3], 0.0082]]) {
    cups.push(latheZ([[0.0001, -0.004], [r * 0.45, -0.0035], [r * 0.9, 0.001], [r, 0.003], [r * 1.08, 0.003]], 26).applyQuaternion(look).translate(q[0] - 0.006, q[1], q[2] - 0.0055));
    bulbs.push(new THREE.SphereGeometry(r * 0.42, 14, 10).applyQuaternion(look).translate(q[0] - 0.0055, q[1], q[2] - 0.005));
  }
  grp.add(mesh(both(merge(cups)), M.headlightInner, 'MirrorSignalCups'));
  grp.add(mesh(both(merge(bulbs)), M.headlightInner, 'FrontSignalBulbs'));
  const gl = mesh(both(lens(0.0004, 3)), M.lens, 'FrontSignals');
  gl.renderOrder = 3;
  grp.add(gl);
  // foot, screwed through the cowl
  const F = { a: [0.608, 0.968, 0.118], b: [0.625, 0.95, 0.142], c: [0.684, 0.958, 0.142], d: [0.7, 0.933, 0.112], e: [0.668, 0.926, 0.094], f: [0.62, 0.957, 0.1] };
  const up = Object.fromEntries(Object.entries(F).map(([k, v]) => [k + '1', add(mix(v, [0.651, 0.957, 0.13], 0.2), [0.004, 0.018, 0.004])]));
  const ks = Object.keys(F);
  grp.add(mesh(both(cage({ pts: { ...F, ...up }, faces: [...ks.map((k, i) => [k, ks[(i + 1) % 6], ks[(i + 1) % 6] + '1', k + '1']), ks.map((k) => k + '1')], levels: 3, out: { from: [0.65, 0.93, 0.115] }, fair: 0, crease: [[1.2, ...ks.map((k) => k + '1'), 'a1']] })), M.mirrorShell, 'MirrorFeet'));
  return grp;
}
