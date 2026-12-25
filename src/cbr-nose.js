// Face of the Honda CBR600RR (2021 on): screen, the lamps under the red lip
// with their black blade, the M-shaped air intake, mirrors, turn signals.
import * as THREE from 'three';
import { cage } from './cage.js';
import { merge, latheZ, tube, rbox, flipGeometry, sweep, rrect, place, rod } from './geom.js';
import { mesh, both, bolt, slab } from './sport-parts.js';
import { PT } from './cbr-points.js';
import { NOSE_POINTS as N } from './cbr-body.js';
import { markGlass } from './rear-view.js';

const V = (q) => new THREE.Vector3(...q);
const add = (a, b) => a.map((v, k) => v + b[k]);
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const H = Object.fromEntries(Object.entries(PT).filter(([k]) => k.startsWith('h_')).map(([k, v]) => [k.slice(2), v]));
const F = (s) => s.trim().split(/\s*;\s*/).filter(Boolean).map((f) => f.trim().split(/\s+/));

// ---------------------------------------------------------------- screen
// One clear pane: its lower edge lies under the rim of the nose cowl.
const TOP = [[0.4335, 1.1285, 0], [0.4305, 1.1255, 0.04], [0.4215, 1.1155, 0.078], [0.407, 1.099, 0.108], [0.3935, 1.0815, 0.13], [0.3895, 1.0705, 0.139]];
const MID = [[0.4335, 1.1285, 0], [0.4805, 1.0975, 0], [0.529, 1.0585, 0], [0.5745, 1.023, 0], [0.6145, 0.997, 0], [0.6455, 0.984, 0]];
export function buildCBRScreen(M) {
  const grp = new THREE.Group();
  grp.name = 'Windscreen';
  const E = [N.a0, N.e2, N.e4, N.e5, N.e6, N.e7].map((q) => add(q, [-0.001, 0.0015, -0.002]));
  const p = {};
  const f = [];
  const T = [0, 0.3, 0.56, 0.78, 0.94, 1];
  for (let i = 0; i < 6; i++) T.forEach((t, k) => {
    if (!i) { p[`p0${k}`] = TOP[k]; return; }
    const d = t ** 2.3;
    p[`p${i}${k}`] = [MID[i][0] + (E[i][0] - MID[i][0]) * d, MID[i][1] + (E[i][1] - MID[i][1]) * d, E[i][2] * t * (1 + 0.1 * Math.sin(Math.PI * t))];
  });
  for (let i = 1; i < 6; i++) for (let k = 1; k < 6; k++) f.push([`p${i - 1}${k - 1}`, `p${i}${k - 1}`, `p${i}${k}`, `p${i - 1}${k}`]);
  const s = mesh(cage({ pts: p, faces: f, mirror: 'join', levels: 3, out: [0.7, 0.7, 0], fair: 2, relax: 20 }), M.screen, 'ScreenGlass');
  s.renderOrder = 4;
  s.castShadow = false;
  grp.add(s);
  const half = TOP.map(V);
  const edge = mesh(tube([...half.slice().reverse(), ...half.slice(1).map((q) => V([q.x, q.y, -q.z]))], 0.0017, 90, 7), M.screenEdge, 'ScreenEdge');
  edge.renderOrder = 5;
  grp.add(edge);
  const heads = [];
  const bores = [];
  for (const [q, n] of [[[0.5535, 1.0045, 0.1125], [0.42, 0.72, 0.55]], [[0.407, 1.053, 0.1465], [0.3, 0.72, 0.62]]]) {
    const turn = new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V(n).normalize());
    heads.push(latheZ([[0.0024, 0.0015], [0.0028, 0.0028], [0.0052, 0.0024], [0.0064, 0.0008], [0.0064, -0.001]].reverse(), 22).applyQuaternion(turn).translate(...add(q, n.map((v) => v * 0.003))));
    bores.push(latheZ([[0.0027, 0.0016], [0.0001, 0.0016]].reverse(), 6).applyQuaternion(turn).translate(...add(q, n.map((v) => v * 0.003))));
  }
  grp.add(mesh(both(merge(heads)), M.alu, 'ScreenBolts'), mesh(both(merge(bores)), M.ventDark, 'ScreenBoltSockets'));
  return grp;
}

// ----------------------------------------------------- lights and intake
const LENS = { A: [0.6725, 0.7855, 0.195], B: [0.7075, 0.772, 0.158], C: [0.7435, 0.7535, 0.1135], D: [0.7125, 0.7375, 0.1405], E: [0.6785, 0.7535, 0.1745] };
export function buildCBRFace(M) {
  const grp = new THREE.Group();
  grp.name = 'Headlight';
  // black surround: from the red lip above and the red cowl below in to the
  // lens, running out into the blade under it and the lip of the chin
  const back = (q, d) => add(q, [-d * 0.8, 0, -d * 0.6]);
  const S = {
    hb: back(N.hb, 0.002), h1: back(N.h1, 0.002), h2: back(N.h2, 0.002), h3: back(N.h3, 0.002), h4: back(N.h4, 0.002), mq: back(N.mq, 0.002),
    q5: back(H.q5, 0.001), q6: add(H.q6, [0.0012, 0.001, 0.0005]), q7: add(H.q7, [0.0014, 0.001, 0.0005]), q8: add(H.q8, [0.0014, 0.001, 0.0004]), q9: add(H.q9, [0.0014, 0.001, 0]), rl: add(H.rl, [0.0014, 0.001, 0]),
    ...Object.fromEntries(Object.entries(LENS).map(([k, q]) => [k, back(q, 0.0035)])),
    a: back(mix(N.h1, H.q6, 0.5), 0.006), r: [0.7575, 0.7265, 0.03], r0: [0.7595, 0.7255, 0], m0: [0.7745, 0.751, 0], t0: [0.7785, 0.7085, 0], t1: [0.764, 0.7025, 0.032],
    u0: [0.735, 0.699, 0], u1: [0.722, 0.695, 0.032], u2: [0.712, 0.692, 0.052], rk: add(H.rl2, [-0.002, -0.001, -0.002]),
  };
  grp.add(mesh(cage({
    pts: S, mirror: 'join', levels: 3, thick: 0.002, round: 0.0006, fair: 0, out: { from: [0.62, 0.74, 0.08] },
    faces: F(`hb h1 a q5; q5 a q6; h1 h2 A a; a A E q7 q6; h2 h3 B A; h3 h4 C B; E D q8 q7; C h4 mq r; C r q9 D; D q9 q8; q9 r t1 rl; mq m0 r0 r; r r0 t0 t1; t0 u0 u1 t1; t1 u1 u2 rk; rl t1 rk`),
    crease: [[2.4, 'A', 'B', 'C', 'D', 'E', 'A'], [2, 't0', 't1', 'rl'], [1.2, 'mq', 'r', 't1'], [1, 'E', 'D', 'q9']],
    corner: ['A', 'C', 'D', 'E', 'hb', 'q5', 'rl', 'rk', 't0', 'u2', 'mq'],
  }), M.plastic, 'HeadlightBezel'));
  // floor under the nose, from the chin back between the cowl's lower edges
  const G = { u0: S.u0, u1: S.u1, u2: S.u2, a1: add(H.u1, [-0.001, -0.0035, -0.0045]), a2: add(H.u2, [-0.001, -0.0035, -0.0045]), a3: add(H.u3, [-0.001, -0.0035, -0.0045]), k3: [0.585, 0.665, 0.13], k2: [0.6, 0.683, 0.07], k0: [0.6, 0.69, 0], m0: [0.67, 0.692, 0], m1: [0.668, 0.688, 0.05] };
  grp.add(mesh(cage({ pts: G, mirror: 'join', levels: 2, thick: 0.002, fair: 0, out: [0, -1, 0], faces: F('u0 u1 m1 m0; u1 u2 a1 m1; m1 a1 a2; m1 a2 a3 k2; m0 m1 k2 k0; a3 k3 k2'), corner: ['a1', 'a3', 'k3', 'u2'] }), M.plastic, 'NoseFloor'));
  // lens, dark frame inside it, the two reflectors with their LEDs
  const glass = (d, l) => cage({ pts: Object.fromEntries(Object.entries(LENS).map(([k, q]) => [k, back(q, d)])), faces: [['A', 'B', 'D', 'E'], ['B', 'C', 'D']], levels: l, out: [1, 0, 0.6], fair: 0, corner: ['A', 'C', 'D', 'E'], crease: [[1, 'A', 'B', 'C']] });
  const pane = mesh(both(glass(0.0022, 3)), M.lens, 'HeadlightLens');
  pane.renderOrder = 3;
  grp.add(pane);
  const deep = Object.fromEntries(Object.entries(LENS).flatMap(([k, q]) => [[k, back(q, 0.004)], [k + '_', add(q, [-0.034, 0, -0.022])]]));
  const O = ['A', 'B', 'C', 'D', 'E'];
  grp.add(mesh(both(cage({ pts: deep, faces: [...O.map((k, i) => [k, O[(i + 1) % 5], O[(i + 1) % 5] + '_', k + '_']), ['A_', 'B_', 'D_', 'E_'], ['B_', 'C_', 'D_']], levels: 1, out: { from: [0.78, 0.76, 0.24] }, fair: 0, crease: [[3, ...O.map((k) => k + '_'), 'A_'], ...O.map((k) => [3, k, k + '_'])], corner: O })), M.hood, 'HeadlightHousing'));
  const aim = new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V([1, -0.05, 0.16]).normalize());
  const [bowls, eyes, leds] = [[], [], []];
  for (const [q, w, h] of [[[0.668, 0.763, 0.163], 0.0215, 0.0125], [[0.692, 0.753, 0.128], 0.0185, 0.0115]]) {
    const put = (g) => g.scale(w / 0.02, h / 0.02, 1).applyQuaternion(aim).translate(...q);
    bowls.push(put(latheZ([[0.0204, 0.013], [0.0185, 0.004], [0.0135, -0.005], [0.006, -0.0095], [0.0001, -0.0105]], 30)));
    eyes.push(put(latheZ([[0.0088, -0.004], [0.0075, 0.0015], [0.0045, 0.004], [0.0001, 0.005]], 24)));
    leds.push(put(latheZ([[0.0066, -0.0045], [0.0001, -0.004]], 18)));
  }
  grp.add(mesh(both(merge(bowls)), M.headlightInner, 'ProjectorBowl'), mesh(both(merge(eyes)), M.lens, 'ProjectorGlass'), mesh(both(merge(leds)), M.led, 'ProjectorLED'));
  // position light: a thin bar along the upper edge of each lamp
  const bar = [[0.671, 0.781, 0.19], [0.6995, 0.7705, 0.156], [0.7325, 0.756, 0.1185]].map((q) => V(back(q, 0.004)));
  grp.add(mesh(both(tube(bar, 0.0017, 24, 6)), M.led, 'PositionLight'));
  // intake: walls running back into the dark, upright vanes deep inside
  const I = { a: add(N.mn, [-0.002, 0.001, 0]), b: add(N.mp, [-0.002, 0.001, 0]), c: add(N.mq, [-0.001, 0, 0]), d: [0.7735, 0.7515, 0] };
  const J = Object.fromEntries(Object.entries(I).map(([k, q]) => [k + '_', add(q, [-0.085, -0.006, k === 'b' ? 0.004 : k === 'c' ? 0.006 : 0])]));
  grp.add(mesh(cage({ pts: { ...I, ...J }, mirror: 'join', levels: 2, out: { from: [0.77, 0.9, 0] }, fair: 0, faces: [['a', 'b', 'b_', 'a_'], ['b', 'c', 'c_', 'b_'], ['c', 'd', 'd_', 'c_'], ['a_', 'b_', 'c_', 'd_']], crease: [[3, 'b', 'b_'], [3, 'c', 'c_'], [3, 'a_', 'b_', 'c_', 'd_']], corner: ['a', 'b', 'c'] }), M.ventDark, 'IntakeDuct'));
  // red bead round the M
  const bead = [N.mn, mix(N.mn, N.mp, 0.5), N.mp, mix(N.mp, N.mq, 0.5), N.mq].map((q) => V(add(q, [0.0008, 0.0002, 0])));
  const line = (a, b) => rod(a, b, 0.0017, 8);
  grp.add(mesh(both(merge([line(bead[0], bead[2]), line(bead[2], bead[4]), ...bead.map((q) => new THREE.SphereGeometry(0.0017, 8, 6).translate(q.x, q.y, q.z))])), M.fender, 'IntakeBead'));
  // brackets, ducts and horn that show under the nose between the forks
  const r = [];
  r.push(place(rbox(0.09, 0.045, 0.09, 0.008), { p: [0.64, 0.7, 0] }), place(rbox(0.05, 0.03, 0.17, 0.006), { p: [0.615, 0.72, 0] }));
  for (const s of [1, -1]) r.push(place(rbox(0.012, 0.09, 0.02, 0.003), { p: [0.6, 0.66, s * 0.05], r: [0, 0, 0.35] }));
  grp.add(mesh(merge(r), M.plastic, 'NoseDuct'));
  // black panels that close the cowl towards the rider: from its edge inwards
  const rim = [N.p3, N.p4, N.p5, N.p6, N.p7, N.p8, N.p9, H.r4, H.r3, H.r2, H.r1, H.r0].map((q) => add(q, [0.002, -0.003, -0.007]));
  const ins = [[0.53, 0.955, 0.118], [0.545, 0.93, 0.12], [0.55, 0.905, 0.126], [0.548, 0.88, 0.134], [0.542, 0.856, 0.14], [0.53, 0.832, 0.142], [0.518, 0.812, 0.142], [0.502, 0.79, 0.14], [0.476, 0.765, 0.138], [0.45, 0.745, 0.136], [0.425, 0.735, 0.134], [0.4, 0.73, 0.132]];
  const low = ins.map(([x, y, z]) => [x + 0.02, y - 0.05, z - 0.02]);
  const K = { ...Object.fromEntries(rim.map((q, i) => ['r' + i, q])), ...Object.fromEntries(ins.map((q, i) => ['i' + i, q])), ...Object.fromEntries(low.map((q, i) => ['l' + i, q])) };
  const kf = [];
  for (let i = 1; i < rim.length; i++) kf.push([`r${i - 1}`, `r${i}`, `i${i}`, `i${i - 1}`], [`i${i - 1}`, `i${i}`, `l${i}`, `l${i - 1}`]);
  const board = cage({ pts: K, faces: kf, levels: 3, thick: 0.002, out: { from: [0.62, 0.8, 0.1] }, fair: 0, crease: [[1.6, ...ins.map((_, i) => 'i' + i)]] });
  // and the bulkhead between them, ahead of the steering
  const wall = place(rbox(0.004, 0.2, 0.25, 0.001), { p: [0.592, 0.812, 0], r: [0, 0, 0.1] });
  grp.add(mesh(merge([both(board), wall]), M.plastic, 'CockpitPanels'));
  return grp;
}

// ------------------------------------------------------- front indicators
export function buildCBRSignals(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontIndicators';
  // egg-shaped black housing on a stalk, the clear lens on its front
  const ring = (x, a, b, y0, z0) => Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * 2 * Math.PI; const c = Math.cos(t); const s = Math.sin(t); return [x, y0 + b * Math.sign(s) * Math.abs(s) ** 0.62, z0 + a * Math.sign(c) * Math.abs(c) ** 0.62]; });
  const R = [[0.56, 0.0001, 0.0001], [0.5605, 0.01, 0.006], [0.565, 0.021, 0.0115], [0.574, 0.0285, 0.015], [0.587, 0.033, 0.0172], [0.597, 0.0335, 0.0168], [0.599, 0.0325, 0.0158]];
  const [cy, cz] = [0.8365, 0.2555];
  const sides = (rows, up = (x) => 0.0) => sweepRows(rows.map(([x, a, b]) => ring(x, a, b, cy + up(x), cz)));
  const stalk = sweep([[0.582, 0.836, 0.232], [0.578, 0.835, 0.206], [0.57, 0.832, 0.17]].map(V), () => rrect(0.017, 0.012, 0.004, 3), { steps: 6, up: V([0, 1, 0]) });
  grp.add(mesh(both(merge([sides(R), stalk])), M.plastic, 'FrontSignalHousings'));
  const L = [[0.5945, 0.0342, 0.0174], [0.603, 0.0332, 0.0158], [0.6095, 0.0285, 0.0125], [0.613, 0.019, 0.0078], [0.614, 0.0001, 0.0001]];
  const lens = mesh(both(sides(L)), M.lens, 'FrontSignals');
  lens.renderOrder = 3;
  grp.add(lens);
  grp.add(mesh(both(sides([[0.6015, 0.0315, 0.0145], [0.6005, 0.025, 0.011], [0.6, 0.0001, 0.0001]])), M.headlightInner, 'FrontSignalCups'));
  grp.add(mesh(both(new THREE.SphereGeometry(0.0055, 14, 10).scale(0.7, 1, 2.4).translate(0.604, cy, cz)), M.signalBulb || M.headlightInner, 'FrontSignalBulbs'));
  return grp;
}
function sweepRows(rows) {
  const n = rows[0].length;
  const pos = rows.flat(2);
  const uv = rows.flatMap((r, i) => r.map((_, j) => [j / n, i / rows.length])).flat();
  const idx = [];
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n; j++) {
    const [a, b, c, d] = [(i - 1) * n + j, (i - 1) * n + ((j + 1) % n), i * n + j, i * n + ((j + 1) % n)];
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// --------------------------------------------------------------- mirrors
const PLANE = (z, y, d = 0) => 0.546 + 0.3 * (0.36 - z) + 0.26 * (y - 1.002) + d;
const RIM = [[0.3821, 1.0343], [0.3801, 1.0507], [0.3672, 1.0586], [0.3354, 1.0624], [0.3024, 1.0618], [0.2812, 1.0549], [0.2633, 1.0372], [0.2498, 1.0191], [0.2443, 1.0029], [0.2586, 0.9807], [0.2713, 0.9705], [0.3054, 0.965], [0.3322, 0.966], [0.3578, 0.9722], [0.374, 0.9895], [0.3805, 1.0125]];
export function buildCBRMirrors(M) {
  const grp = new THREE.Group();
  grp.name = 'Mirrors';
  // housing: two faces that meet in a fold from the outer upper corner down to
  // the stalk, a rounded lip towards the rider
  const p = {};
  const lip = 0.0125;
  RIM.forEach(([z, y], i) => { p['o' + i] = [PLANE(z, y, lip), y, z]; p['w' + i] = [PLANE(z, y), y, z]; });
  const c = [0.31, 1.013];
  Object.assign(p, {
    A: [0.5665, 1.0455, 0.3685], B: [0.5905, 1.025, 0.334], C: [0.6165, 1.0005, 0.296], D: [0.612, 0.9935, 0.276],
    a1: [0.593, 1.048, 0.315], a2: [0.611, 1.027, 0.281], b1: [0.58, 0.993, 0.345], b2: [0.597, 0.9815, 0.306], S: [0.608, 0.982, 0.272],
  });
  const f = RIM.map((_, i) => { const j = (i + 1) % 16; return ['w' + i, 'w' + j, 'o' + j, 'o' + i]; });
  f.push(...F(`A o0 o1; A o1 o2; A o2 o3 a1; A a1 B; a1 o3 o4; a1 o4 o5 a2; a1 a2 C B; a2 o5 o6; a2 o6 o7 D; a2 D C; D o7 o8; D o8 o9 S; C D S; A o15 o0; A b1 o14 o15; A B b1; B C b2 b1; C S b2; b1 o13 o14; b1 b2 o12 o13; b2 o11 o12; b2 S o10 o11; S o9 o10`));
  const shell = cage({ pts: p, faces: f, levels: 3, thick: 0.0025, round: 0.0008, fair: 0, relax: 10, out: { from: [0.56, c[1], c[0]] }, crease: [[2.2, 'A', 'B', 'C'], [1, ...RIM.map((_, i) => 'o' + i), 'o0']], corner: [] });
  grp.add(mesh(both(shell), M.mirrorShell, 'MirrorShells'));
  const outline = (k) => new THREE.Shape(new THREE.SplineCurve([...RIM, RIM[0]].map(([z, y]) => new THREE.Vector2(c[0] + (z - c[0]) * k, c[1] + (y - c[1]) * k)), true).getPoints(80).slice(0, -1));
  const onPlane = (g) => { // drawn in z, y and depth
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const [z, y, d] = [q.getX(i), q.getY(i), q.getZ(i)];
      q.setXYZ(i, PLANE(z, y, d), y, z);
    }
    flipGeometry(g);
    g.computeVertexNormals();
    return g;
  };
  const sh = outline(0.995);
  sh.holes = [new THREE.Path(outline(0.95).getPoints().reverse())];
  grp.add(mesh(both(onPlane(new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0014, bevelSize: 0.0014, bevelOffset: -0.0014, bevelSegments: 2 }))), M.mirrorShell, 'MirrorRims'));
  grp.add(mesh(both(onPlane(new THREE.ExtrudeGeometry(outline(0.96), { depth: 0.002, bevelEnabled: false }).translate(0, 0, 0.005))), M.plastic, 'MirrorBacks'));
  grp.add(mesh(markGlass(both(onPlane(new THREE.ShapeGeometry(outline(0.952)).translate(0, 0, 0.0016)))), M.mirrorGlass, 'MirrorGlass'));
  // stalk: from the joint under the housing in to the foot on the cowl
  const path = [[0.6045, 0.9885, 0.279], [0.608, 0.98, 0.258], [0.6165, 0.971, 0.222], [0.627, 0.9595, 0.18], [0.6325, 0.9525, 0.146], [0.631, 0.948, 0.122]].map(V);
  const size = [[0.021, 0.026], [0.021, 0.0245], [0.018, 0.0205], [0.0195, 0.022], [0.026, 0.03], [0.028, 0.04]];
  const g = [sweep(path, (t) => { const i = Math.min(4, Math.floor(t * 5)); const k = t * 5 - i; const [a, b] = [0, 1].map((n) => size[i][n] + (size[i + 1][n] - size[i][n]) * k); return rrect(a, b, Math.min(a, b) * 0.42, 4); }, { steps: 28, up: V([0.3, 1, 0.2]).normalize() })];
  g.push(sweep([path[0], path[0].clone().lerp(path[1], 0.55)], () => rrect(0.0275, 0.0325, 0.012, 6), { steps: 2, up: V([0.3, 1, 0.2]).normalize(), spline: false }));
  // foot: a long flat oval with two sunk screws, lying on the cowl
  const [h1, h2] = [V([0.5985, 0.964, 0.1235]), V([0.6315, 0.9385, 0.107])];
  const n = V([0.56, 0.53, 0.64]).normalize();
  const x = h2.clone().sub(h1).addScaledVector(n, -h2.clone().sub(h1).dot(n)).normalize();
  const y = new THREE.Vector3().crossVectors(n, x);
  const L = h1.distanceTo(h2);
  const oval = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI / 2 + (i / 16) * Math.PI; oval.push([0.0155 * Math.cos(a), 0.0145 * Math.sin(a)]); }
  for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + (i / 16) * Math.PI; oval.push([L + 0.0155 * Math.cos(a), 0.0145 * Math.sin(a)]); }
  const place2 = (q) => q.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, n).setPosition(h1));
  g.push(place2(slab(oval, -0.006, 0.0105, { bevel: 0.0042, seg: 4, r: 0.0001, holes: [0, L].map((u) => Array.from({ length: 22 }, (_, i) => [u + 0.0078 * Math.cos((i / 22) * 2 * Math.PI), 0.0078 * Math.sin((i / 22) * 2 * Math.PI)])) })));
  grp.add(mesh(both(merge(g)), M.mirrorShell, 'MirrorFeet'));
  grp.add(mesh(both(merge([0, L].map((u) => place2(bolt(u, 0, 0, 0.0064, 0.0055))))), M.controlBlack, 'MirrorBolts'));
  // red rim of the recess that the foot sits in
  grp.add(mesh(both(place2(tube([...oval, oval[0], oval[1]].filter((_, i) => i % 2 === 0).map(([u, v]) => V([L / 2 + (u - L / 2) * 1.055, v * 1.11, 0.0002])), 0.0024, 70, 6))), M.fender, 'MirrorRecess'));
  return grp;
}
