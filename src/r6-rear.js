// Rear half of the Yamaha YZF-R6 (2017 on): rider seat, magnesium subframe,
// tail with its two wings, pillion pad and strap, tail light, plate holder.
import * as THREE from 'three';
import { cage } from './cage.js';
import { merge, mirrorZ, rod, rbox, place, loft, extrude, shape, tube, latheZ } from './geom.js';
import { PT } from './r6-points.js';
import { UV } from './r6-paint.js';

const V = (q) => new THREE.Vector3(...q);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
const both = (g) => merge([g, mirrorZ(g)]);
// a flat plate from a side-view outline: inner face at z, `t` thick, mirrored
const slab = (pts, z, t, holes = [], bevel = 0.002) => {
  const g = extrude(shape(pts, holes), t, bevel);
  g.translate(0, 0, z + t / 2);
  return g;
};

// a flat band over the pillion pad: section [x, height over the pad], laid on
// the pad's surface from one side to the other
export function seatStrap(pad, section, { span = 1.66, y = 0.95, lean = 0.012 } = {}) {
  const src = new THREE.Mesh(pad);
  src.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const rows = [];
  for (let i = 0; i <= 22; i++) {
    const a = ((i / 22) * 2 - 1) * span;
    const d = V([0, Math.cos(a), Math.sin(a)]);
    const row = [];
    for (const [x0, h] of section) {
      const x = x0 + Math.abs(Math.sin(a)) * lean;
      ray.set(V([x, y, 0]).addScaledVector(d, 0.2), d.clone().negate());
      const hit = ray.intersectObject(src)[0];
      const at = hit ? hit.point : V([x, y, 0]).addScaledVector(d, 0.1);
      row.push(at.addScaledVector(d, h).toArray());
    }
    rows.push(row);
  }
  return loft(rows, { closed: true, su: 1, sv: 2 });
}

export function buildR6Seat(M) {
  const grp = new THREE.Group();
  grp.name = 'Seats';
  const p = {
    c0: [-0.574, 0.886, 0], c1: PT.sc2, c2: PT.sc3, c3: PT.sc4, c4: PT.sc5, c5: PT.sc6, c6: PT.sc7, c7: PT.sc8, c8: [-0.226, 0.822, 0], c9: [-0.214, 0.8, 0],
    s0: [-0.57, 0.882, 0.08], s1: [-0.55, 0.885, 0.094], s2: [-0.53, 0.875, 0.108], s3: [-0.5, 0.858, 0.119], s4: [-0.453, 0.839, 0.125], s5: [-0.384, 0.825, 0.118], s6: [-0.315, 0.82, 0.1], s7: [-0.255, 0.821, 0.076], s8: [-0.228, 0.812, 0.062],
    b0: [-0.573, 0.868, 0.088], b1: [-0.556, 0.861, 0.108], b2: [-0.533, 0.848, 0.127], b3: [-0.49, 0.822, 0.141], b4: [-0.44, 0.798, 0.144], b5: [-0.37, 0.777, 0.138], b6: [-0.3, 0.765, 0.131], b7: [-0.262, 0.764, 0.124], b8: [-0.232, 0.773, 0.114], b9: [-0.212, 0.788, 0.094],
  };
  const faces = [];
  for (let i = 0; i < 8; i++) faces.push([`c${i}`, `c${i + 1}`, `s${i + 1}`, `s${i}`], [`s${i}`, `s${i + 1}`, `b${i + 1}`, `b${i}`]);
  faces.push(['c8', 'c9', 'b9', 's8'], ['s8', 'b9', 'b8']);
  for (let i = 0; i < 9; i++) faces.push([`b${i}`, `b${i + 1}`, `u${i + 1}`, `u${i}`]);
  for (let i = 0; i < 10; i++) p['u' + i] = [p['b' + i][0], p['b' + i][1] - 0.014, p['b' + i][2] - 0.028];
  grp.add(mesh(cage({ pts: p, faces, mirror: 'join', levels: 4, out: { from: [-0.4, 0.78, 0] }, fair: 1, crease: [[1.3, 's0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'], [2, ...Array.from({ length: 10 }, (_, i) => 'b' + i)]] }), M.seat, 'RiderSeat'));
  // black moulding under the seat's edge, carrying on from the tail's wing
  const t = { ...p, m0: [-0.572, 0.853, 0.1], m1: [-0.552, 0.836, 0.13], m2: [-0.527, 0.806, 0.148], m3: [-0.486, 0.789, 0.153], m4: [-0.433, 0.773, 0.149], m5: [-0.37, 0.765, 0.14], m6: [-0.3, 0.756, 0.131], k0: [-0.572, 0.866, 0.092], k1: [-0.554, 0.858, 0.112], k2: [-0.531, 0.845, 0.131], k3: [-0.488, 0.818, 0.145], k4: [-0.438, 0.794, 0.148], k5: [-0.37, 0.773, 0.141], k6: [-0.3, 0.761, 0.133] };
  const tf = [];
  for (let i = 0; i < 6; i++) tf.push([`k${i}`, `k${i + 1}`, `m${i + 1}`, `m${i}`]);
  grp.add(mesh(both(cage({ pts: t, faces: tf, levels: 3, thick: 0.004, round: 0.0014, out: [0, -0.1, 1], fair: 0 })), M.plastic, 'SeatBase'));
  // pillion pad: flat top, bevelled front with the key lock, strap across it
  const q = {
    c1: [-0.875, 1.012, 0], c2: [-0.857, 1.0205, 0], c3: PT.pc3, c4: PT.pc4, c5: PT.pc5, c6: PT.pc6, c7: [-0.644, 1.013, 0], f1: [-0.621, 0.99, 0], f2: [-0.612, 0.955, 0], f3: [-0.607, 0.922, 0],
    e1: [-0.872, 1.0095, 0.03], e2: [-0.852, 1.0155, 0.048], e3: [-0.81, 1.017, 0.066], e4: [-0.7635, 1.018, 0.078], e5: [-0.7122, 1.016, 0.084], e6: [-0.676, 1.012, 0.083], e7: [-0.644, 1.004, 0.074], g1: [-0.618, 0.982, 0.052], g2: [-0.608, 0.95, 0.054], g3: [-0.606, 0.926, 0.02],
    b1: [-0.873, 1.004, 0.034], b2: [-0.848, 1.004, 0.058], b3: [-0.81, 1.0, 0.08], b4: [-0.7635, 0.996, 0.096], b5: [-0.7122, 0.988, 0.104], b6: [-0.676, 0.981, 0.105], b7: [-0.643, 0.971, 0.097], b8: [-0.621, 0.951, 0.075],
  };
  const qf = [];
  for (let i = 1; i < 7; i++) qf.push([`c${i}`, `c${i + 1}`, `e${i + 1}`, `e${i}`], [`e${i}`, `e${i + 1}`, `b${i + 1}`, `b${i}`]);
  qf.push(['c7', 'f1', 'g1', 'e7'], ['f1', 'f2', 'g2', 'g1'], ['f2', 'f3', 'g3', 'g2'], ['e7', 'g1', 'b8', 'b7'], ['g1', 'g2', 'b8'], ['g2', 'g3', 'b8']);
  for (let i = 1; i <= 8; i++) q['v' + i] = [q['b' + i][0], q['b' + i][1] - 0.014, q['b' + i][2] - 0.016];
  for (let i = 1; i < 8; i++) qf.push([`b${i}`, `b${i + 1}`, `v${i + 1}`, `v${i}`]);
  const pad = cage({ pts: q, faces: qf, mirror: 'join', levels: 4, out: { from: [-0.73, 0.98, 0] }, fair: 0, crease: [[1.5, 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'], [2, 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8'], [2, 'c7', 'e7'], [2.2, 'e7', 'g1', 'g2', 'g3']] });
  grp.add(mesh(pad, M.seat, 'PillionSeat'));
  // the grab strap: a flat band over the pad, just behind its front edge
  grp.add(mesh(seatStrap(pad, [[-0.678, 0.0005], [-0.677, 0.0042], [-0.645, 0.0042], [-0.644, 0.0005]]), M.rubber, 'PillionStrap'));
  const lock = latheZ([[0.0001, 0.0045], [0.0075, 0.0045], [0.0085, 0.0035], [0.0095, 0.0045], [0.0125, 0.0035], [0.0132, 0]], 28);
  lock.rotateY(Math.PI / 2);
  grp.add(mesh(place(lock, { p: [-0.6115, 0.957, 0], r: [0, 0, 0.18] }), M.steel, 'SeatLock'));
  return grp;
}

export function buildR6Tail(M) {
  const grp = new THREE.Group();
  grp.name = 'TailCowl';
  // the hollow middle of the tail, between the wings
  const S = [
    // x, top, half width at the top, bottom, half width at the bottom
    [-0.926, 1.009, 0.016, 1.003, 0.014], [-0.9, 1.006, 0.036, 0.982, 0.024], [-0.868, 1.002, 0.054, 0.957, 0.031], [-0.81, 0.994, 0.072, 0.909, 0.034], [-0.75, 0.984, 0.083, 0.869, 0.04], [-0.69, 0.965, 0.086, 0.85, 0.05],
    [-0.63, 0.905, 0.088, 0.817, 0.058], [-0.56, 0.848, 0.1, 0.777, 0.064], [-0.49, 0.805, 0.112, 0.737, 0.07], [-0.43, 0.776, 0.11, 0.714, 0.08], [-0.33, 0.752, 0.1, 0.679, 0.09],
  ];
  const p = {};
  const f = [];
  S.forEach(([x, t, a, b, w], i) => {
    Object.assign(p, { ['t' + i]: [x, t, 0], ['e' + i]: [x, t - 0.003, a * 0.9], ['h' + i]: [x, t - Math.min(0.012, (t - b) * 0.2), a], ['w' + i]: [x, b + (t - b) * 0.12, w], ['b' + i]: [x, b, 0] });
    if (i) for (const [m, n] of [['t', 'e'], ['e', 'h'], ['h', 'w'], ['w', 'b']]) f.push([m + (i - 1), m + i, n + i, n + (i - 1)]);
  });
  f.push(['t0', 'e0', 'h0', 'w0', 'b0']);
  grp.add(mesh(cage({ pts: p, faces: f, mirror: 'join', levels: 3, out: { from: [-0.7, 0.9, 0] }, fair: 0, crease: [[1.6, ...S.map((_, i) => 'h' + i)], [1.6, ...S.map((_, i) => 'w' + i)], [2, 'e0', 'h0', 'w0', 'b0']] }), M.undertail, 'Undertail'));
  // two little fins on each flank
  const fin = (x, y, z, l) => place(extrude(shape([[0, 0], [-l, 0.007], [-l * 0.2, -0.004]]), 0.026, 0.0008), { p: [x, y, z], r: [0.3, 0.2, 0] });
  grp.add(mesh(both(merge([fin(-0.7, 0.939, 0.062, 0.05), fin(-0.64, 0.887, 0.062, 0.05)])), M.undertail, 'TailFins'));
  // wings: from the pad out, over and down to the seat
  const W = { ...PT, w1: [-0.77, 0.984, 0.1], w2: [-0.7, 0.96, 0.137], w3: [-0.655, 0.925, 0.152], w4: [-0.62, 0.885, 0.158], w5: [-0.585, 0.85, 0.152], tc: [-0.76, 0.991, 0.078], i1: [-0.867, 0.996, 0.052], i2: [-0.76, 0.98, 0.076], i3: [-0.652, 0.968, 0.094] };
  grp.add(mesh(both(cage({
    pts: W, uv: UV.tail, levels: 4, thick: 0.008, round: 0.0018, relax: 30, out: [0, 0.25, 1],
    faces: [['ta1', 'tc', 'w1', 'tb7'], ['tc', 'ta2', 'ta3', 'w2', 'w1'], ['tb7', 'w1', 'tb6'], ['w1', 'w2', 'tb5', 'tb6'], ['w2', 'ta3', 'ta4', 'w3'], ['w2', 'w3', 'tb4', 'tb5'], ['w3', 'ta4', 'ta5', 'w4'], ['w3', 'w4', 'tb3', 'tb4'], ['w4', 'ta5', 'ta6', 'w5'], ['w4', 'w5', 'tb2', 'tb3'], ['w5', 'ta6', 'ta7', 'tb1', 'tb2'], ['ta7', 'ta8', 'ta9', 'tb1']],
    crease: [[2.4, 'tb7', 'w1', 'w2', 'ta3']], corner: ['ta1', 'ta2', 'ta3', 'ta8', 'ta9', 'tb1'],
  })), M.tail, 'TailCowlPanels'));
  // the light: a tall pentagon in the rear face
  const at = (x, y, z, d = 0) => [x - 0.62 * d, y - 0.78 * d, z];
  const N = (d, k = 1) => ({ a: at(-0.9235, 0.998, 0, d), b: at(-0.912, 0.988, 0.028 * k, d), c: at(-0.84, 0.93, 0.0275 * k, d), e: at(-0.79, 0.891, 0.018 * k, d), g: at(-0.786, 0.888, 0, d), m: at(-0.875, 0.957, 0, d + 0.004) });
  const lf = [['a', 'b', 'm'], ['b', 'c', 'm'], ['c', 'e', 'g', 'm']];
  const lens = (d, k) => cage({ pts: N(d, k), faces: lf, mirror: 'join', levels: 2, out: [-0.7, -0.7, 0], fair: 0, crease: [[2, 'a', 'b', 'c', 'e', 'g']], corner: ['b', 'c', 'e'] });
  grp.add(mesh(lens(0.0015, 0.94), M.tailInner, 'TailLightReflector'));
  const led = [rod(V(at(-0.915, 0.988, 0, 0.003)), V(at(-0.8, 0.899, 0, 0.003)), 0.0026, 8)];
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) led.push(rod(V(at(-0.895 + i * 0.022, 0.975 - i * 0.0172, s * 0.009, 0.0024)), V(at(-0.89 + i * 0.022, 0.971 - i * 0.0172, s * 0.021, 0.0024)), 0.0018, 6));
  grp.add(mesh(merge(led), M.ledRed, 'TailLightLED'));
  const l = mesh(lens(0.0045, 0.97), M.lensRed, 'TailLightLens');
  l.renderOrder = 2;
  grp.add(l);
  return grp;
}

// magnesium subframe with its ribs, and the pillion footrests' hangers
export function buildR6Subframe(M) {
  const grp = new THREE.Group();
  grp.name = 'Subframe';
  const out = [[-0.44, 0.772], [-0.371, 0.774], [-0.297, 0.76], [-0.232, 0.738], [-0.158, 0.708], [-0.1, 0.702], [-0.076, 0.694], [-0.078, 0.676], [-0.1, 0.668], [-0.13, 0.65], [-0.156, 0.622], [-0.164, 0.6], [-0.185, 0.594], [-0.208, 0.604], [-0.226, 0.64], [-0.27, 0.664], [-0.324, 0.676], [-0.38, 0.706]];
  const g = [slab(out, 0.098, 0.014, [], 0.003)];
  for (const [o, w] of [[0, 0.0035], [-0.012, 0.0025]]) g.push(tube([[-0.42, 0.768 + o, 0.112], [-0.36, 0.768 + o, 0.112], [-0.297, 0.753 + o, 0.112], [-0.232, 0.73 + o, 0.112], [-0.158, 0.7 + o, 0.112], [-0.12, 0.692 + o, 0.112]].map(V), w, 40, 8));
  grp.add(mesh(both(merge(g)), M.magnesium, 'SubframeRails'));
  const bolts = [];
  for (const [x, y] of [[-0.091, 0.683], [-0.179, 0.609]]) {
    const b = latheZ([[0.0042, 0.004], [0.0042, 0.0095], [0.0085, 0.0095], [0.0098, 0.008], [0.0098, 0.003], [0.0135, 0.0025], [0.0138, 0]], 24);
    b.translate(x, y, 0.112);
    bolts.push(b);
  }
  grp.add(mesh(both(merge(bolts)), M.bolt, 'SubframeBolts'));
  // hanger: a Y of two forged arms
  const H = [[-0.463, 0.782], [-0.432, 0.772], [-0.436, 0.752], [-0.462, 0.706], [-0.507, 0.64], [-0.516, 0.628], [-0.538, 0.63], [-0.536, 0.648], [-0.5, 0.703], [-0.488, 0.73], [-0.503, 0.76], [-0.519, 0.79], [-0.512, 0.8], [-0.497, 0.8], [-0.476, 0.752]];
  const hang = slab(H, 0, 0.018, [], 0.003);
  const loop = slab([[-0.459, 0.728], [-0.442, 0.716], [-0.5, 0.634], [-0.514, 0.634]], -0.012, 0.012, [], 0.002);
  const h = merge([hang, loop]);
  // leans outwards going down
  h.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, -0.32, 0, 0).setPosition(0, 0, 0.32 * 0.79 + 0.128));
  grp.add(mesh(both(h), M.magnesium, 'PillionHangers'));
  const peg = [];
  const ends = [];
  for (const s of [1, -1]) {
    peg.push(place(rbox(0.026, 0.03, 0.022, 0.004), { p: [-0.531, 0.64, s * 0.196], r: [0, 0, 0.6] }));
    // folded up and back, as parked
    ends.push(place(rbox(0.085, 0.0145, 0.02, 0.005), { p: [-0.569, 0.676, s * 0.2], r: [0, 0, -0.74] }));
    for (let i = 0; i < 9; i++) ends.push(place(rbox(0.003, 0.018, 0.022, 0.001), { p: [-0.541 - i * 0.0068, 0.65 + i * 0.0062, s * 0.2], r: [0, 0, -0.74] }));
  }
  grp.add(mesh(merge(peg), M.alu, 'PillionPegMounts'));
  grp.add(mesh(merge(ends), M.steel, 'PillionPegs'));
  return grp;
}

export function buildR6PlateHolder(M) {
  const grp = new THREE.Group();
  grp.name = 'TailEnd';
  // two windowed struts down to the holder
  const strut = slab([[-0.752, 0.872], [-0.742, 0.876], [-0.682, 0.852], [-0.69, 0.842], [-0.826, 0.765], [-0.887, 0.764], [-0.89, 0.772], [-0.77, 0.846]], 0, 0.007, [[[-0.746, 0.858], [-0.714, 0.848], [-0.754, 0.842]], [[-0.772, 0.832], [-0.735, 0.834], [-0.842, 0.773], [-0.867, 0.773]]], 0.0015);
  strut.translate(0, 0, 0.026);
  const arm = [strut, mirrorZ(strut)];
  // moulded holder: roof plate with the signal arms, then the plate's bracket
  const rows = [[-1.044, 0.8, 0.792, 0.03], [-1.03, 0.815, 0.79, 0.045], [-1.0, 0.815, 0.782, 0.055], [-0.955, 0.797, 0.768, 0.06], [-0.91, 0.787, 0.756, 0.052], [-0.86, 0.774, 0.758, 0.042], [-0.822, 0.764, 0.757, 0.03]];
  const p = {};
  const f = [];
  rows.forEach(([x, t, b, w], i) => {
    Object.assign(p, { ['t' + i]: [x, t, 0], ['e' + i]: [x, t - 0.003, w * 0.8], ['s' + i]: [x, (t + b) / 2, w], ['b' + i]: [x, b, w * 0.85], ['c' + i]: [x, b, 0] });
    if (i) for (const [a, c] of [['t', 'e'], ['e', 's'], ['s', 'b'], ['b', 'c']]) f.push([a + (i - 1), a + i, c + i, c + (i - 1)]);
  });
  f.push(['t0', 'e0', 's0', 'b0', 'c0'], ['t6', 'c6', 'b6', 's6', 'e6']);
  arm.push(cage({ pts: p, faces: f, mirror: 'join', levels: 2, out: { from: [-0.93, 0.78, 0] }, fair: 0, crease: [[1.6, ...rows.map((_, i) => 's' + i)]] }));
  const bracket = slab([[-1.0, 0.79], [-0.93, 0.77], [-0.905, 0.745], [-0.918, 0.706], [-0.962, 0.672], [-1.0, 0.655], [-1.035, 0.598], [-1.047, 0.6], [-1.018, 0.672], [-1.026, 0.7], [-1.003, 0.71]], -0.006, 0.012, [], 0.003);
  for (const z of [-0.036, 0, 0.036]) {
    const b = bracket.clone();
    b.translate(0, 0, z);
    arm.push(b);
  }
  arm.push(place(rbox(0.006, 0.12, 0.085, 0.002), { p: [-1.008, 0.67, 0], r: [0, 0, -0.42] }));
  for (const s of [1, -1]) {
    arm.push(rod(V([-0.895, 0.768, s * 0.05]), V([-0.9, 0.766, s * 0.125]), 0.009, 14));
    arm.push(place(rbox(0.1, 0.04, 0.008, 0.002), { p: [-0.892, 0.705, s * 0.112], r: [0, 0, -0.03] }), rod(V([-0.88, 0.76, s * 0.05]), V([-0.88, 0.72, s * 0.108]), 0.004, 8), rod(V([-0.858, 0.76, s * 0.05]), V([-0.862, 0.72, s * 0.108]), 0.004, 8));
  }
  grp.add(mesh(merge(arm), M.plastic, 'PlateHolderArm'));
  const refl = [];
  for (const s of [1, -1]) refl.push(place(rbox(0.09, 0.032, 0.004, 0.0015), { p: [-0.892, 0.705, s * 0.1175], r: [0, 0, -0.03] }));
  refl.push(place(rbox(0.004, 0.03, 0.05, 0.0015), { p: [-1.009, 0.745, 0] }));
  grp.add(mesh(merge(refl), M.reflector, 'RearReflector'));
  // indicators: slim pods with a clear lens behind
  const pod = [];
  const lens = [];
  const bulb = [];
  const chrome = [];
  for (const s of [1, -1]) {
    const ring = (z, x, y, a, b) => [[1, 0], [0.7, 0.75], [0, 1], [-0.7, 0.8], [-1, 0], [-0.7, -0.8], [0, -1], [0.7, -0.75]].map(([u, v]) => [x + u * a, y + v * b, s * z]);
    const shell = [ring(0.12, -0.9, 0.766, 0.013, 0.013), ring(0.14, -0.9, 0.767, 0.02, 0.019), ring(0.18, -0.898, 0.768, 0.024, 0.0205), ring(0.215, -0.893, 0.768, 0.02, 0.016), ring(0.241, -0.885, 0.768, 0.01, 0.008), ring(0.245, -0.883, 0.768, 0.004, 0.003)];
    const fix = (g) => (s < 0 ? mirrorZ(g) : g);
    const R = shell.map((r) => r.map(([x, y, z]) => [x, y, Math.abs(z)]));
    pod.push(fix(loft(R, { closed: true, su: 2, sv: 2 })));
    // the lens is the rear half of the pod, set out a hair
    const half = R.slice(1, 5).map((r) => [2, 3, 4, 5, 6].map((k) => [r[k][0] - 0.0035 * [0.3, 0.8, 1, 0.8, 0.3][k - 2], r[k][1], r[k][2]]));
    lens.push(fix(loft(half, { closed: false, su: 2, sv: 2 })));
    chrome.push(place(new THREE.SphereGeometry(0.012, 16, 10), { p: [-0.912, 0.768, s * 0.176], s: [0.6, 1, 1.9] }));
    bulb.push(place(new THREE.SphereGeometry(0.0065, 12, 8), { p: [-0.918, 0.768, s * 0.176], s: [1, 1, 1.4] }));
  }
  grp.add(mesh(merge(pod), M.plastic, 'RearSignalStalks'));
  grp.add(mesh(merge(chrome), M.headlightInner, 'RearSignalReflectors'));
  grp.add(mesh(merge(bulb), M.amber, 'RearSignalBulbs'));
  const ls = mesh(merge(lens), M.lens, 'RearSignals');
  ls.renderOrder = 3;
  grp.add(ls);
  return grp;
}
