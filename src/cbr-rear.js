// Rear of the Honda CBR600RR (2021 on): seats, the clear tail light in the end
// of the red tail, undertail, pillion hangers, plate holder and rear signals.
import * as THREE from 'three';
import { cage } from './cage.js';
import { merge, mirrorZ, rod, rbox, place, loft, latheZ, rrect, sweep } from './geom.js';
import { mesh, both, slab, bolt, socket, V } from './sport-parts.js';
import { seatStrap } from './r6-rear.js';
import { SH } from './cbr-shapes.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export function buildCBRSeat(M) {
  const grp = new THREE.Group();
  grp.name = 'Seats';
  const p = {
    c1: [-0.558, 0.861, 0], c2: [-0.55, 0.864, 0], c3: [-0.524, 0.866, 0], c4: [-0.49, 0.862, 0], c5: [-0.43, 0.849, 0], c6: [-0.353, 0.834, 0], c7: [-0.289, 0.825, 0], c8: [-0.246, 0.827, 0], c9: [-0.214, 0.83, 0], c10: [-0.204, 0.8, 0],
    s1: [-0.552, 0.858, 0.078], s2: [-0.543, 0.86, 0.092], s3: [-0.52, 0.858, 0.104], s4: [-0.485, 0.85, 0.113], s5: [-0.43, 0.835, 0.118], s6: [-0.353, 0.821, 0.112], s7: [-0.289, 0.814, 0.095], s8: [-0.246, 0.815, 0.076], s9: [-0.214, 0.814, 0.06],
    b1: [-0.551, 0.85, 0.086], b2: [-0.538, 0.845, 0.108], b3: [-0.516, 0.828, 0.13], b4: [-0.475, 0.797, 0.143], b5: [-0.43, 0.779, 0.144], b6: [-0.353, 0.77, 0.134], b7: [-0.288, 0.768, 0.118], b8: [-0.243, 0.769, 0.098], b9: [-0.21, 0.775, 0.076], b10: [-0.2, 0.788, 0.05],
  };
  const f = [];
  for (let i = 1; i < 9; i++) f.push([`c${i}`, `c${i + 1}`, `s${i + 1}`, `s${i}`], [`s${i}`, `s${i + 1}`, `b${i + 1}`, `b${i}`]);
  f.push(['c9', 'c10', 'b10', 's9'], ['s9', 'b10', 'b9']);
  for (const i of range(1, 10)) p['u' + i] = [p['b' + i][0], p['b' + i][1] - 0.014, p['b' + i][2] - 0.024];
  for (let i = 1; i < 10; i++) f.push([`b${i}`, `b${i + 1}`, `u${i + 1}`, `u${i}`]);
  grp.add(mesh(cage({ pts: p, faces: f, mirror: 'join', levels: 3, out: { from: [-0.38, 0.77, 0] }, fair: 1, crease: [[1.4, ...range(1, 9).map((i) => 's' + i)], [2, ...range(1, 10).map((i) => 'b' + i)]] }), M.seat, 'RiderSeat'));
  // pillion pad: rounded front with the strap sewn round it
  const q = {
    c1: [-0.872, 1.013, 0], c2: [-0.854, 1.0215, 0], c3: [-0.811, 1.0165, 0], c4: [-0.752, 1.0085, 0], c5: [-0.685, 1.0025, 0], c6: [-0.625, 1.003, 0], c7: [-0.593, 0.998, 0], c8: [-0.578, 0.99, 0], c9: [-0.569, 0.962, 0], c10: [-0.57, 0.934, 0],
    e1: [-0.868, 1.011, 0.044], e2: [-0.849, 1.0165, 0.062], e3: [-0.808, 1.01, 0.077], e4: [-0.751, 1.001, 0.088], e5: [-0.685, 0.995, 0.093], e6: [-0.625, 0.9945, 0.093], e7: [-0.594, 0.99, 0.087], e8: [-0.578, 0.982, 0.074], e9: [-0.567, 0.958, 0.078], e10: [-0.567, 0.933, 0.09],
    b1: [-0.867, 1.006, 0.05], b2: [-0.847, 1.002, 0.075], b3: [-0.808, 0.98, 0.095], b4: [-0.753, 0.97, 0.103], b5: [-0.684, 0.954, 0.106], b6: [-0.625, 0.943, 0.106], b7: [-0.592, 0.937, 0.104],
  };
  const g = [];
  for (let i = 1; i < 7; i++) g.push([`c${i}`, `c${i + 1}`, `e${i + 1}`, `e${i}`], [`e${i}`, `e${i + 1}`, `b${i + 1}`, `b${i}`]);
  g.push(['c7', 'c8', 'e8', 'e7'], ['c8', 'c9', 'e9', 'e8'], ['c9', 'c10', 'e10', 'e9'], ['e7', 'e8', 'e9'], ['e7', 'e9', 'e10', 'b7']);
  const B = [...range(1, 7).map((i) => 'b' + i), 'e10', 'c10'];
  B.forEach((k, i) => { q['v' + i] = [q[k][0] + (i > 6 ? -0.02 : 0), q[k][1] - 0.012, Math.max(0, q[k][2] - 0.018)]; if (i) g.push([B[i - 1], k, 'v' + i, 'v' + (i - 1)]); });
  const pad = cage({ pts: q, faces: g, mirror: 'join', levels: 3, out: { from: [-0.7, 0.965, 0] }, fair: 0, crease: [[1.5, ...range(1, 8).map((i) => 'e' + i)], [2.2, ...B], [1.2, 'e8', 'e9', 'e10']] });
  grp.add(mesh(pad, M.seat, 'PillionSeat'));
  grp.add(mesh(seatStrap(pad, [[-0.624, 0.0004], [-0.6235, 0.0026], [-0.5985, 0.0026], [-0.598, 0.0004]], { span: 1.6, y: 0.94, lean: 0.016 }), M.seat, 'PillionStrap'));
  return grp;
}

export function buildCBRTail(M) {
  const grp = new THREE.Group();
  grp.name = 'TailInside';
  // black body between the tail's panels, over the silencer, on to the seat
  const S = [
    // x, top, half width at the top, bottom, half width at the bottom
    [-0.9185, 0.972, 0.062, 0.966, 0.05], [-0.905, 0.981, 0.08, 0.955, 0.062], [-0.86, 0.978, 0.092, 0.947, 0.074], [-0.8, 0.952, 0.105, 0.931, 0.088], [-0.74, 0.928, 0.116, 0.902, 0.096], [-0.69, 0.905, 0.124, 0.884, 0.098],
    [-0.63, 0.862, 0.13, 0.8, 0.088], [-0.56, 0.808, 0.136, 0.768, 0.09], [-0.49, 0.77, 0.134, 0.735, 0.09], [-0.43, 0.758, 0.128, 0.71, 0.09], [-0.35, 0.748, 0.12, 0.68, 0.09], [-0.26, 0.742, 0.1, 0.65, 0.085], [-0.2, 0.736, 0.085, 0.64, 0.08],
  ];
  const p = {};
  const f = [];
  S.forEach(([x, t, a, b, w], i) => {
    Object.assign(p, { ['t' + i]: [x, t, 0], ['e' + i]: [x, t - 0.002, a * 0.92], ['h' + i]: [x, t - (t - b) * 0.25, a], ['w' + i]: [x, b + (t - b) * 0.12, w], ['b' + i]: [x, b, 0] });
    if (i) for (const [m, n] of [['t', 'e'], ['e', 'h'], ['h', 'w'], ['w', 'b']]) f.push([m + (i - 1), m + i, n + i, n + (i - 1)]);
  });
  f.push(['t0', 'e0', 'h0', 'w0', 'b0']);
  grp.add(mesh(cage({ pts: p, faces: f, mirror: 'join', levels: 3, out: { from: [-0.62, 0.86, 0] }, fair: 0, crease: [[1.6, ...S.map((_, i) => 'h' + i)], [1.6, ...S.map((_, i) => 'w' + i)], [2, 'e0', 'h0', 'w0', 'b0']] }), M.undertail, 'Undertail'));
  // tail light: a shallow V across the end, wrapped round both corners
  const T = [[-0.9485, 1.0115, 0], [-0.9385, 1.005, 0.036], [-0.93, 0.997, 0.06], [-0.9035, 0.9755, 0.0905]];
  const L = [[-0.9245, 0.9775, 0], [-0.921, 0.9735, 0.034], [-0.9145, 0.9685, 0.056], [-0.897, 0.9665, 0.083]];
  const at = (u, v, d = 0) => { // u 0..1 from the middle outwards, v 0..1 from the top down
    const i = Math.min(2, Math.floor(u * 3));
    const k = u * 3 - i;
    return [0, 1, 2].map((c) => { const [a, b] = [T, L].map((r) => r[i][c] + (r[i + 1][c] - r[i][c]) * k); return a + (b - a) * v; }).map((q, c) => q + d * [-0.86, -0.42, 0.3 * u][c]);
  };
  const face = (d, n = 12, z = 1) => loft(Array.from({ length: 2 * n + 1 }, (_, j) => { const u = Math.abs(j - n) / n; const s = j < n ? -1 : 1; return [0, 0.15, 0.5, 0.85, 1].map((v) => { const q = at(u * 0.985, 0.03 + v * 0.94, d + 0.002 * Math.sin(Math.PI * v)); return [q[0], q[1], q[2] * s * z]; }); }), { closed: false, su: 1, sv: 2, flip: true });
  grp.add(mesh(face(-0.0075), M.headlightInner, 'TailLightReflector'));
  // rows of square cells, each with its own small red LED
  const led = [];
  const cell = [];
  for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) {
    const u = 0.05 + i * 0.122;
    const q = at(u, 0.2 + r * 0.3, -0.0045);
    const turn = s * [0.28, 0.32, 0.36, 0.42, 0.5, 0.58, 0.66, 0.7][i];
    led.push(place(new THREE.BoxGeometry(0.0014, 0.0024, 0.0032), { p: [q[0], q[1], q[2] * s], r: [0, turn, 0.42] }));
    if (r < 2) { const w = at(u, 0.35 + r * 0.3, -0.005); cell.push(place(new THREE.BoxGeometry(0.004, 0.0009, 0.0115), { p: [w[0], w[1], w[2] * s], r: [0, turn, 0.42] })); }
    if (i) { const w = [0.02, 0.98].map((v) => at(u - 0.061, v, -0.005)); cell.push(rod(V(w[0][0], w[0][1], w[0][2] * s), V(w[1][0], w[1][1], w[1][2] * s), 0.00055, 5)); }
  }
  grp.add(mesh(merge(cell), M.headlightInner, 'TailLightCells'), mesh(merge(led), M.ledRed, 'TailLightLED'));
  const lens = mesh(face(0.0012), M.lens, 'TailLightLens');
  lens.renderOrder = 3;
  grp.add(lens);
  // small vanes in the slot between tail and seat (the dark duct behind it)
  const vane = [];
  for (const [x, y, z] of [[-0.5735, 0.8925, 0.126], [-0.555, 0.862, 0.128]]) vane.push(place(rbox(0.021, 0.0028, 0.012, 0.001), { p: [x, y, z], r: [0.2, 0.25, 0.18] }));
  grp.add(mesh(both(merge(vane)), M.plastic, 'TailDuctVanes'));
  const wall = slab([[-0.6, 0.915], [-0.577, 0.917], [-0.549, 0.873], [-0.518, 0.823], [-0.505, 0.805], [-0.53, 0.82], [-0.57, 0.865]], 0.117, 0.12, { bevel: 0.0006, r: 0.001 });
  grp.add(mesh(both(wall), M.ventDark, 'TailDuct'));
  return grp;
}

export function buildCBRSubframe(M) {
  const grp = new THREE.Group();
  grp.name = 'Subframe';
  // cast rail under the side cover
  const rail = [[-0.47, 0.742], [-0.4, 0.738], [-0.3, 0.726], [-0.21, 0.712], [-0.12, 0.69], [-0.09, 0.672], [-0.1, 0.65], [-0.14, 0.636], [-0.2, 0.652], [-0.28, 0.672], [-0.36, 0.692], [-0.44, 0.712]];
  grp.add(mesh(both(slab(rail, 0.1, 0.116, { bevel: 0.003, r: 0.008 })), M.frame, 'SubframeRails'));
  // pillion hangers: a silver Y, leaning out to the folded footrest
  const lean = new THREE.Matrix4().makeShear(0, 0, 0, -0.36, 0, 0).setPosition(0, 0, 0.36 * 0.715 + 0.139);
  const h = slab(SH.pill, 0, 0.013, { bevel: 0.0028, seg: 3, r: 0.006 });
  const eyes = SH.pillBolts.map(([x, y]) => latheZ([[0.0165, 0], [0.0165, 0.0135], [0.0145, 0.0155], [0.0001, 0.0155]].reverse(), 36).translate(x, y, 0));
  const hang = merge([h, ...eyes]).applyMatrix4(lean);
  const heads = merge(SH.pillBolts.map(([x, y]) => bolt(x, y, 0.0155, 0.0092, 0.004))).applyMatrix4(lean);
  const pits = merge(SH.pillBolts.map(([x, y]) => socket(x, y, 0.0155, 0.0092, 0.004))).applyMatrix4(lean);
  grp.add(mesh(both(hang), M.silver, 'PillionHangers'), mesh(both(heads), M.steel, 'SubframeBolts'), mesh(both(pits), M.ventDark, 'SubframeBoltSockets'));
  const [a, b, c] = SH.pillPeg;
  const zz = (y) => 0.36 * (0.715 - y) + 0.139;
  const mount = [];
  const peg = [];
  mount.push(place(rbox(0.026, 0.03, 0.02, 0.004), { p: [a[0] - 0.003, a[1] + 0.003, zz(a[1]) + 0.02], r: [0, 0, 0.65] }), rod(V(a[0], a[1], zz(a[1]) - 0.002), V(a[0], a[1], zz(a[1]) + 0.034), 0.0055, 14));
  const [P, Q, R] = [[...a, zz(a[1]) + 0.021], [...b, zz(b[1]) + 0.036], [...c, zz(c[1]) + 0.052]].map((q) => V(q));
  peg.push(sweep([P, Q, R], (t) => rrect(0.013 + 0.004 * t, 0.022 - 0.008 * t, 0.004, 4), { steps: 16, up: V(0, 0, 1) }));
  grp.add(mesh(both(merge(mount)), M.alu, 'PillionPegMounts'), mesh(both(merge(peg)), M.silver, 'PillionPegs'));
  return grp;
}

export function buildCBRPlateHolder(M) {
  const grp = new THREE.Group();
  grp.name = 'TailEnd';
  const p = {};
  const f = [];
  // arm: flat duct from under the tail, widening to the block of the signals
  const rows = [
    // x, top, bottom, half width
    [-0.955, 0.843, 0.775, 0.04], [-0.945, 0.844, 0.757, 0.046], [-0.915, 0.846, 0.758, 0.05], [-0.888, 0.848, 0.797, 0.055], [-0.857, 0.851, 0.804, 0.058], [-0.83, 0.869, 0.812, 0.062], [-0.797, 0.893, 0.82, 0.066], [-0.762, 0.884, 0.829, 0.07], [-0.725, 0.866, 0.84, 0.072], [-0.692, 0.851, 0.846, 0.07],
  ];
  rows.forEach(([x, t, b, w], i) => {
    Object.assign(p, { ['t' + i]: [x, t, 0], ['e' + i]: [x, t - 0.002, w * 0.86], ['s' + i]: [x, t - (t - b) * 0.3, w], ['r' + i]: [x, b + (t - b) * 0.18, w * 0.94], ['b' + i]: [x, b, w * 0.7], ['c' + i]: [x, b, 0] });
    if (i) for (const [m, n] of [['t', 'e'], ['e', 's'], ['s', 'r'], ['r', 'b'], ['b', 'c']]) f.push([m + (i - 1), m + i, n + i, n + (i - 1)]);
  });
  const end = (i) => ['t', 'e', 's', 'r', 'b', 'c'].map((k) => k + i);
  f.push(end(0), end(rows.length - 1).reverse());
  const arm = [cage({ pts: p, faces: f, mirror: 'join', levels: 2, out: { from: [-0.84, 0.825, 0] }, fair: 0, crease: [[1.8, ...rows.map((_, i) => 'e' + i)], [1.4, ...rows.map((_, i) => 's' + i)], [1.6, ...rows.map((_, i) => 'b' + i)], [2, ...end(0)]] })];
  // ribbed flap under it, down behind the plate
  const F = [[-0.918, 0.757, 0.03, 0.05], [-0.936, 0.73, 0.03, 0.05], [-0.962, 0.697, 0.028, 0.049], [-0.99, 0.66, 0.028, 0.045], [-1.014, 0.62, 0.024, 0.036], [-1.038, 0.585, 0.018, 0.024], [-1.06, 0.552, 0.008, 0.011]];
  arm.push(loft(F.map(([x, y, d, w]) => [[x, y, w], [x - d * 0.86, y + d * 0.5, w], [x - d * 0.86, y + d * 0.5, -w], [x, y, -w]]), { closed: true, su: 1, sv: 3, capStart: true, capEnd: true }));
  for (const k of [0.2, 0.45, 0.7]) arm.push(both(sweep(F.slice(1, 6).map(([x, y, d, w]) => V(x - d * 0.86 * k, y + d * 0.5 * k, w + 0.0005)), () => rrect(0.003, 0.004, 0.001, 2), { steps: 20, up: V(0, 0, 1) })));
  arm.push(slab([[-0.9635, 0.803], [-0.949, 0.806], [-0.949, 0.766], [-0.9635, 0.768]], -0.029, 0.029, { bevel: 0.002, r: 0.003 })); // reflector's holder
  // stalks of the signals
  const pod = [];
  const lens = [];
  const cups = [];
  const bulbs = [];
  const ring = (z, x, y, a, b) => Array.from({ length: 14 }, (_, i) => { const t = (i / 14) * 2 * Math.PI; return [x + a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.8, y + b * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.8, z]; });
  const pick = (r, a, b, d) => r.slice(a, b + 1).map(([x, y, z]) => [x - d, y, z]);
  const R = [ring(0.044, -0.892, 0.817, 0.026, 0.02), ring(0.062, -0.896, 0.8165, 0.021, 0.0165), ring(0.082, -0.9, 0.8165, 0.0185, 0.0145), ring(0.1, -0.904, 0.817, 0.0215, 0.0165), ring(0.125, -0.906, 0.8178, 0.0225, 0.017), ring(0.158, -0.904, 0.8185, 0.0195, 0.0148), ring(0.176, -0.9, 0.819, 0.012, 0.0095), ring(0.181, -0.898, 0.819, 0.003, 0.0025)];
  pod.push(loft(R, { closed: true, su: 2, sv: 1 }));
  lens.push(loft(R.slice(3, 7).map((r) => pick(r, 4, 10, 0.0022)), { closed: false, su: 2, sv: 2 }));
  cups.push(loft(R.slice(3, 7).map((r) => pick(r, 5, 9, 0.0009)), { closed: false, su: 2, sv: 2 }));
  bulbs.push(place(new THREE.SphereGeometry(0.004, 12, 8), { p: [-0.9285, 0.8178, 0.13], s: [0.35, 1, 2.6] }));
  grp.add(mesh(merge(arm), M.plastic, 'PlateHolderArm'));
  grp.add(mesh(both(merge(pod)), M.plastic, 'RearSignalStalks'), mesh(both(merge(cups)), M.headlightInner, 'RearSignalReflectors'), mesh(both(merge(bulbs)), M.amber, 'RearSignalBulbs'));
  const l = mesh(both(merge(lens)), M.lens, 'RearSignals');
  l.renderOrder = 3;
  grp.add(l);
  grp.add(mesh(place(rbox(0.004, 0.0325, 0.052, 0.0014), { p: [-0.9645, 0.787, 0] }), M.reflector, 'RearReflector'));
  const screws = merge([bolt(-0.93, 0.7855, 0.046, 0.0088, 0.004)]);
  grp.add(mesh(both(screws), M.bolt, 'PlateHolderBolts'), mesh(both(socket(-0.93, 0.7855, 0.046, 0.0088, 0.004)), M.ventDark, 'PlateHolderSockets'));
  return grp;
}
