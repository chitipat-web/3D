// Tank, seats and tail cowl of the 2019 ZX-6R, sculpted as creased
// subdivision cages on the triangulated points in points.js.
import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { cage } from './cage.js';
import { mirrorZ, place, cyl, merge, rod, rbox, loft, flipGeometry } from './geom.js';
import { splitByZ } from './panel.js';
import { sideUV, TAIL_DECAL } from './livery.js';
import { PT } from './points.js';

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
const pair = (grp, g, mR, mL, name) => grp.add(mesh(g, mR, name + 'Right'), mesh(mirrorZ(g), mL, name + 'Left'));

// ------------------------------------------------------------------- tank
// Columns run from the nose to the seat. Rows: centre line (C), channel (N),
// ridge beside the filler cap (R), shoulder (H), hollow of the flank (K) and
// lower edge (J). The knee crease (Hk-J4) divides the flank from the rear
// facet that turns in to the seat; ahead of the cap the central hump ends in
// a V-shaped step.
export function buildTank(M) {
  const p = { ...PT };
  const col = [
    // C, N, R, H, J, hollow
    [PT.TC1, [0.298, 0.914, 0.024], [0.291, 0.91, 0.052], PT.H1, PT.J1, 0],
    [PT.TC2, [0.236, 0.9385, 0.052], [0.232, 0.942, 0.094], PT.H2, PT.J2, -0.012],
    [[0.126, 0.9765, 0], [0.156, 0.96, 0.066], [0.15, 0.966, 0.112], PT.H3, PT.J3, -0.02],
    [[0.108, 0.9705, 0], [0.118, 0.9675, 0.066], [0.105, 0.976, 0.103], mix(PT.H3, PT.Hk, 0.55), mix(PT.J3, PT.J4, 0.5), -0.012],
    [[0.052, 0.978, 0], [0.052, 0.975, 0.062], [0.05, 0.985, 0.09], PT.Hk, PT.J4, -0.002],
    [[-0.02, 0.981, 0], [-0.022, 0.9775, 0.054], [-0.03, 0.9845, 0.08], PT.H5, PT.J5, 0.012],
    [PT.TC6, null, null, PT.H6, PT.J6, 0.012],
    [PT.TC7, null, null, PT.H7, PT.J7, 0.008],
    [PT.TC8, null, null, PT.H8, add(PT.J7, [-0.022, -0.004, -0.014]), 0],
    // carried on down inside the seat's nose
    [add(PT.TC8, [-0.018, -0.036, 0]), null, null, add(PT.H8, [-0.012, -0.036, 0.002]), add(PT.J7, [-0.036, -0.024, -0.026]), 0],
  ];
  const n = col.length;
  const R = (k) => Array.from({ length: n }, (_, i) => k + i);
  const [C, N, T, H, K, B] = ['c', 'n', 'r', 'h', 'k', 'j'].map((k) => R('t' + k));
  col.forEach(([c, nn, r, h, j, hollow], i) => {
    p[C[i]] = c;
    p[H[i]] = h;
    p[B[i]] = j;
    const t = (u, v) => [c[0] + (h[0] - c[0]) * u, c[1] + (h[1] - c[1]) * v, c[2] + (h[2] - c[2]) * u];
    p[N[i]] = nn || t(0.33, 0.1);
    p[T[i]] = r || t(0.66, 0.42);
    const m = mix(h, j, 0.5);
    m[2] += hollow;
    p[K[i]] = m;
  });
  const faces = [['TC0', C[0], N[0], 'Nz'], ['Nz', N[0], T[0], H[0]], ['Nz', H[0], K[0], B[0]]];
  for (let i = 0; i < n - 1; i++) {
    for (const [a, b] of [[C, N], [N, T], [T, H], [H, K], [K, B]]) faces.push([a[i], a[i + 1], b[i + 1], b[i]]);
  }
  p.TN = add(PT.TC0, [-0.004, -0.022, 0]);
  p.NB = add(PT.Nz, [-0.004, -0.02, 0.004]);
  faces.push(['TC0', 'Nz', 'NB', 'TN'], ['Nz', B[0], 'NB']);
  const g = cage({
    pts: p, faces, mirror: 'join', levels: 4, out: { from: [0.06, 0.86, 0] }, thick: 0.004, round: 0.0014, fair: 1,
    pin: [...C, ...N, ...T, ...H, ...K, 'Nz'],
    crease: [
      [1.9, T[1], T[2], T[3], T[4], T[5], T[6]], [1.1, T[0], T[1]],
      [0.8, H[0], H[1], H[2], H[3], H[4]], [2, H[4], H[5], H[6], H[7], H[8], H[9]],
      [1.9, H[4], K[4], B[4]], [2, C[2], N[2]], [1.2, C[3], N[3]], [1.2, N[2], N[3], N[4], N[5]],
    ],
    corner: [B[9]],
  });
  const grp = new THREE.Group();
  grp.name = 'Tank';
  const [gr, gl] = splitByZ(g);
  const tR = mesh(gr, M.tank, 'FuelTankRight');
  const tL = mesh(gl, M.tank, 'FuelTankLeft');
  grp.add(tR, tL);
  // "Kawasaki" wordmark along both shoulders
  for (const [s, m] of [[1, tR], [-1, tL]]) {
    m.updateMatrixWorld(true);
    const c = V([0.13, 0.95, s * 0.144]);
    const n = V([0.03, 0.74, s * 0.66]).normalize();
    const look = new THREE.Object3D();
    look.position.copy(c);
    look.lookAt(c.clone().add(n));
    look.rotateZ(s * -0.255);
    const dg = new DecalGeometry(m, look.position, look.rotation, new THREE.Vector3(0.218, 0.0385, 0.1));
    const dm = mesh(dg, M.tankLogo, s > 0 ? 'TankLogoRight' : 'TankLogoLeft');
    dm.renderOrder = 1;
    grp.add(dm);
  }
  const cap = fuelCap(M);
  cap.position.set(0.0385, 0.9825, 0);
  cap.rotation.z = -0.062;
  grp.add(cap);
  return grp;
}

// flush filler cap: ring with its screws, sunk lid with the lock flap (y = 0 is the tank)
export function fuelCap(M) {
  const cap = new THREE.Group();
  cap.name = 'FuelCap';
  const lathe = (prof) => new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 72);
  cap.add(mesh(lathe([[0.0632, -0.014], [0.0632, -0.001], [0.0622, 0], [0.0605, 0.0002]]), M.dashPanel, 'FuelCapSeat'));
  cap.add(mesh(lathe([[0.0606, -0.004], [0.0604, 0.0016], [0.0594, 0.0026], [0.0415, 0.0032], [0.0402, 0.0024], [0.0398, -0.001]]), M.controlBlack, 'FuelCapRing'));
  cap.add(mesh(lathe([[0.0398, 0.0002], [0.0378, 0.0004], [0.0368, 0.0018], [0.034, 0.0026], [0.0001, 0.0029]]), M.leverBlack, 'FuelCapLid'));
  const screws = [];
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI * 2;
    screws.push(place(cyl(0.0034, 0.0036, 0.0022, 16), { p: [0.0505 * Math.cos(a), 0.0034, 0.0505 * Math.sin(a)] }));
  }
  cap.add(mesh(merge(screws), M.engineDark, 'FuelCapScrews'));
  cap.add(mesh(place(rbox(0.03, 0.0032, 0.017, 0.0014), { p: [-0.006, 0.004, 0] }), M.controlBlack, 'FuelCapFlap'));
  return cap;
}

// ------------------------------------------------------------------ seats
export function buildSeats(M) {
  const grp = new THREE.Group();
  grp.name = 'Seats';
  {
    const p = { ...PT };
    const c = ['k0', 'k1', 'k2', 'k3', 'k4', 'k5'];
    const e = ['e_0', 'e_1', 'e_2', 'e_3', 'e_4', 'e_5'];
    const b = ['b_1', 'b_3', 'b_4', 'b_5', 'b_6', 'b_7'];
    p.e_5 = add(PT.b_6, [-0.008, 0.012, -0.03]);
    p.b_7 = add(PT.b_6, [-0.012, -0.012, -0.03]);
    // the front dips under the tank
    p.k0 = add(PT.k0, [0, 0.0015, 0]);
    p.e_0 = [-0.192, 0.812, 0.07];
    p.e_1 = add(PT.e_1, [0, 0.002, -0.004]);
    p.k_ = add(PT.k0, [0.05, -0.006, 0]);
    p.e_ = [-0.128, 0.79, 0.082];
    p.k5_ = add(PT.k5, [-0.006, -0.03, 0]);
    const faces = [['k_', 'k0', 'e_0', 'e_'], ['e_', 'e_0', 'n_1', 'n_0'], ['n_0', 'n_1', 'b_1', 'b_0']];
    // the nose bulges out to the tank's rear corner
    p.n_1 = [-0.192, 0.782, 0.1015];
    p.n_0 = [-0.14, 0.772, 0.092];
    for (let i = 0; i < 5; i++) faces.push([c[i], c[i + 1], e[i + 1], e[i]], i ? [e[i], e[i + 1], b[i + 1], b[i]] : ['e_0', 'e_1', 'b_3', 'b_1', 'n_1']);
    faces.push(['k5', 'k5_', 'b_7', 'e_5']);
    // rolled underside
    const lo = ['b_0', ...b].map((n) => {
      p[n + 'u'] = add(p[n], [0, -0.012, -0.03]);
      return n;
    });
    for (let i = 0; i < lo.length - 1; i++) faces.push([lo[i], lo[i + 1], lo[i + 1] + 'u', lo[i] + 'u']);
    grp.add(mesh(cage({ pts: p, faces, mirror: 'join', levels: 4, out: { from: [-0.33, 0.77, 0] }, fair: 1, pin: ['e_1', 'e_2', 'e_3', 'e_4'], crease: [[1.6, 'e_', 'e_0', 'e_1', 'e_2', 'e_3', 'e_4', 'e_5'], [1.2, 'b_0', ...b], [1.5, 'k5', 'e_5']] }), M.seat, 'RiderSeat'));
  }
  {
    // pillion pad: a six-sided front face, a flat top and bevelled flanks
    const p = {
      f0: PT.p_0, f1: add(PT.te5, [0.004, 0.004, -0.006]), a0: PT.p_1, a1: mix(PT.te4, PT.p_1, 0.3).map((v, k) => (k === 2 ? 0.098 : v)),
      a2: [PT.p_2[0] - 0.004, PT.p_2[1] - 0.012, 0.074], c2: PT.p_2, c3: PT.p_3, c4: PT.p_4, c5: PT.p_5,
      m3: [PT.p_3[0], PT.p_3[1] - 0.008, 0.074], m4: [PT.p_4[0], PT.p_4[1] - 0.007, 0.056], m5: [PT.p_5[0], PT.p_5[1] - 0.006, 0.034],
      s2: add(PT.te3, [0.002, 0.006, -0.003]), s3: add(PT.te2, [0.008, 0.006, -0.003]), s4: add(PT.te1, [0, 0.006, -0.003]), s5: add(PT.ta0, [0.004, 0.006, -0.002]),
    };
    const under = ['f1', 'a1', 's2', 's3', 's4', 's5'];
    for (const n of under) p[n + 'u'] = add(p[n], [0, -0.016, -0.018]);
    const faces = [
      ['f0', 'a0', 'a1', 'f1'], ['a0', 'c2', 'a2', 'a1'], ['a1', 'a2', 's2'], ['c2', 'c3', 'm3', 'a2'], ['a2', 'm3', 's3', 's2'], ['c3', 'c4', 'm4', 'm3'], ['m3', 'm4', 's4', 's3'], ['c4', 'c5', 'm5', 'm4'], ['m4', 'm5', 's5', 's4'],
    ];
    for (let i = 0; i < under.length - 1; i++) faces.push([under[i], under[i + 1], under[i + 1] + 'u', under[i] + 'u']);
    grp.add(mesh(cage({ pts: p, faces, mirror: 'join', levels: 4, out: { from: [-0.7, 0.98, 0] }, fair: 0, pin: Object.keys(p), crease: [[1.8, 'a2', 'm3', 'm4', 'm5'], [2.2, 'c2', 'a2', 'a1'], [1.6, 'f1', 'a1', 's2', 's3', 's4', 's5']], corner: ['f1', 's5'] }), M.seat, 'PillionSeat'));
    // stitched seam between the front pad and the top
    const seam = [p.c2, p.a2, p.a1].map((q) => add(q, [0.004, 0.0015, 0.001]));
    const line = [];
    const pts = new THREE.CatmullRomCurve3([...seam.slice().reverse().map((q) => V([q[0], q[1], -q[2]])), ...seam.slice(1).map(V)]).getPoints(40);
    // laid onto the cover from in front and above
    const pad = grp.getObjectByName('PillionSeat');
    const ray = new THREE.Raycaster();
    for (const q of pts) {
      const n = V([0.62, 0.7, 0.36 * THREE.MathUtils.clamp(q.z / 0.07, -1, 1)]).normalize();
      ray.set(q.clone().addScaledVector(n, 0.05), n.clone().negate());
      const h = ray.intersectObject(pad)[0];
      if (h && h.distance < 0.075) q.copy(h.point);
      else q.x = NaN;
    }
    for (let i = pts.length - 1; i >= 0; i--) if (Number.isNaN(pts[i].x)) pts.splice(i, 1);
    for (let i = 0; i < pts.length - 1; i++) line.push(rod(pts[i], pts[i + 1], 0.0012, 5));
    grp.add(mesh(merge(line), M.seatStitch, 'PillionSeam'));
  }
  return grp;
}

// -------------------------------------------------------------- tail cowl
export function buildTail(M, R, L) {
  const grp = new THREE.Group();
  grp.name = 'TailCowl';
  const TAILC = {
    pts: PT, levels: 4, thick: 0.004, round: 0.0014, uv: sUV, out: [0, 0.15, 1], fair: 1,
    faces: [
      ['ta0', 'te1', 'uc1'], ['te1', 'te2', 'uc2', 'uc1'], ['te2', 'te3', 'uc3', 'uc2'], ['te3', 'te4', 'uc4', 'uc3'], ['te4', 'te5', 'uc5', 'uc4'],
      ['ta0', 'uc1', 'be1'], ['uc1', 'uc2', 'be2', 'be1'], ['uc2', 'lc0', 'be3', 'be2'], ['lc0', 'lc1', 'be4', 'be3'], ['lc1', 'lc2', 'be5', 'be4'], ['lc2', 'lc3', 'be6', 'be5'],
      ['lc2', 'ft2', 'lc3'], ['ft2', 'fb2', 'be6', 'lc3'], ['ft2', 'ft3', 'fb3', 'fb2'], ['ft3', 'ft4', 'fb3'],
      ['uc2', 'uc3', 'rc1', 'lc0'], ['uc3', 'uc4', 'rc2', 'rc1'], ['uc4', 'uc5', 'rc2'], ['lc0', 'rc1', 'rc2', 'lc1'], ['lc1', 'rc2', 'lc2'],
    ],
    crease: [[2.6, 'uc1', 'uc2', 'uc3', 'uc4', 'uc5'], [2.6, 'uc2', 'lc0', 'lc1', 'lc2'], [1.2, 'lc2', 'lc3'], [1.2, 'uc3', 'rc1', 'rc2']],
    pin: ['rc1', 'rc2', 'uc1'],
    corner: ['ta0', 'ft4', 'te5', 'uc5', 'lc2', 'uc2', 'lc0'],
  };
  const cowl = cage(TAILC);
  pair(grp, cowl, M.decalTail, M.decalTail, 'TailCowl');
  // model graphic on the cowl's upper face, laid along its outer edge
  {
    const A = V(PT.uc1);
    const u = V(PT.uc2).sub(A);
    const len = u.length();
    u.normalize();
    const n = V(PT.te2).sub(A).cross(u).normalize();
    if (n.y < 0) n.negate();
    const w = new THREE.Vector3().crossVectors(n, u).normalize();
    if (w.z > 0) w.negate();
    const size = [TAIL_DECAL.len * len, TAIL_DECAL.wid * len];
    const c = A.clone().addScaledVector(u, size[0] / 2).addScaledVector(w, size[1] / 2);
    const m4 = new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(n, u), n);
    const flip = new THREE.Vector3().crossVectors(n, u).dot(w) < 0;
    const eu = new THREE.Euler().setFromRotationMatrix(m4);
    const src = new THREE.Mesh(cowl);
    src.updateMatrixWorld(true);
    const dg = new THREE.BufferGeometry().copy(new DecalGeometry(src, c, eu, new THREE.Vector3(size[0], size[1], 0.05)));
    if (flip) for (let i = 0; i < dg.attributes.uv.count; i++) dg.attributes.uv.setY(i, 1 - dg.attributes.uv.getY(i));
    // canvas rows run in from the edge
    for (let i = 0; i < dg.attributes.uv.count; i++) dg.attributes.uv.setY(i, 1 - dg.attributes.uv.getY(i));
    const r = mesh(dg, M.tailMark, 'TailMarkRight');
    const l = mesh(mirrorZ(dg), M.tailMarkL, 'TailMarkLeft');
    r.renderOrder = l.renderOrder = 1;
    grp.add(r, l);
  }
  // inner wall between the rider seat and the cowl
  const q = (n, d) => add(PT[n], d);
  const wall = {
    pts: { a: q('uc5', [0, 0.004, -0.004]), b: PT.rc2, c: PT.lc2, d: PT.ft2, e: q('b_6', [0.004, -0.02, -0.02]), f: q('b_5', [0.004, -0.03, -0.03]), g: q('b_4', [0, -0.03, -0.03]) },
    faces: [['a', 'b', 'e'], ['b', 'c', 'f', 'e'], ['c', 'd', 'g', 'f']], levels: 2, out: [0.5, 0.5, 0.6], thick: 0.003,
  };
  pair(grp, cage(wall), M.plastic, M.plastic, 'TailInnerWall');
  // black tail tip behind the pillion pad
  const t = PT.ta0;
  const tip = {
    pts: {
      a: add(PT.p_5, [-0.001, 0, 0]), b: [PT.tail[0] - 0.002, PT.tail[1] + 0.002, 0], c: [PT.p_5[0], PT.p_5[1] - 0.006, 0.035], d: add(t, [0.002, 0.002, 0.001]), e: [PT.tail[0], PT.tail[1], 0.024], f: [PT.tail[0] + 0.016, PT.tail[1] - 0.02, 0.034], g: [PT.tail[0] + 0.012, PT.tail[1] - 0.024, 0],
    },
    faces: [['a', 'b', 'e', 'c'], ['c', 'e', 'f', 'd'], ['b', 'g', 'f', 'e']], mirror: 'join', levels: 3, out: [-0.3, 1, 0.2], thick: 0.003, crease: [[2, 'c', 'e'], [2, 'b', 'e', 'f']], corner: ['d', 'e'],
  };
  grp.add(mesh(cage(tip), M.plastic, 'TailTip'));
  return grp;
}

// ------------------------------------- tail light, plate holder, indicators
export function buildTailEnd(M) {
  const grp = new THREE.Group();
  grp.name = 'TailEnd';
  const L = {
    l0: [-0.763, 0.941, 0.1], u1: [-0.805, 0.965, 0.079], u2: [-0.85, 0.992, 0.056], u3: [-0.89, 1.015, 0.037],
    w1: [-0.796, 0.927, 0.067], w2: [-0.842, 0.957, 0.052], w3: [-0.886, 0.995, 0.034],
    c1: [-0.806, 0.927, 0], c2: [-0.85, 0.957, 0], c3: [-0.889, 0.994, 0], c4: [-0.895, 1.015, 0],
  };
  const lensFaces = [['l0', 'u1', 'w1'], ['u1', 'u2', 'w2', 'w1'], ['u2', 'u3', 'w3', 'w2'], ['w1', 'w2', 'c2', 'c1'], ['w2', 'w3', 'c3', 'c2'], ['u3', 'c4', 'c3', 'w3']];
  const lensDef = { pts: L, faces: lensFaces, mirror: 'join', levels: 3, out: [-0.6, -0.8, 0.1], fair: 0, crease: [[2, 'l0', 'w1', 'w2', 'w3', 'c3'], [1.6, 'w3', 'u3']], corner: ['l0', 'u3'] };
  // red reflector behind the lens: flat facets, lit by two LED strips
  const inn = {};
  for (const k of Object.keys(L)) inn[k] = [L[k][0] + 0.007, L[k][1] + 0.009, L[k][2] * 0.94];
  // its upper edge stays below the tray that meets the lens there
  for (const k of ['l0', 'u1', 'u2', 'u3', 'c4']) inn[k] = [L[k][0] + 0.004, L[k][1] - 0.006, L[k][2] * 0.86];
  const inner = cage({ ...lensDef, pts: inn, levels: 2 }).toNonIndexed();
  {
    const p = inner.attributes.position;
    let seed = 11;
    const h = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = [0, 1, 2].map((k) => Math.round(p.getComponent(i, k) * 1e4)).join();
      if (!h.has(key)) h.set(key, ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.006);
      p.setY(i, p.getY(i) + h.get(key));
    }
    inner.computeVertexNormals();
  }
  grp.add(mesh(inner, M.tailInner, 'TailLightReflector'));
  const strip = [];
  for (const [a, b, dy, end] of [['w1', 'w3', 0.006, 1], ['u1', 'u3', -0.001, 0.84]]) for (const s of [1, -1]) {
    const f = (q) => V([q[0] + 0.004, q[1] + dy, s * q[2] * 0.72]);
    strip.push(rod(f(L[a]), f(mix(L[a], L[b], end)), 0.0028, 8));
  }
  strip.push(rod(V([-0.846, 0.963, -0.03]), V([-0.846, 0.963, 0.03]), 0.0028, 8));
  grp.add(mesh(merge(strip), M.ledRed, 'TailLightLED'));
  const lens = mesh(cage(lensDef), M.lensRed, 'TailLightLens');
  lens.renderOrder = 2;
  grp.add(lens);

  // black tray between the cowl, the light and the plate arm
  const P = {
    ...L, a0: add(PT.ta0, [0, 0, -0.004]), a1: add(PT.be1, [0, 0, -0.004]), a2: add(PT.be2, [0, 0, -0.004]), a3: add(PT.be3, [0, 0, -0.004]), a4: add(PT.be4, [0, 0, -0.004]), a5: add(PT.be5, [0.02, 0.01, -0.004]),
    v1: [-0.757, 0.894, 0.074], v2: [-0.69, 0.851, 0.088], v3: [-0.6, 0.797, 0.1], v4: [-0.52, 0.744, 0.098], d1: [-0.757, 0.892, 0], d2: [-0.69, 0.849, 0], d3: [-0.6, 0.793, 0], d4: [-0.52, 0.742, 0],
  };
  const tray = cage({
    pts: P, mirror: 'join', levels: 3, out: [-0.1, -1, 0.2], fair: 0, pin: Object.keys(P),
    faces: [
      ['a0', 'u3', 'u2'], ['a0', 'u2', 'a1'], ['a1', 'u2', 'u1'], ['a1', 'u1', 'l0'], ['a1', 'l0', 'a2'], ['a2', 'l0', 'w1', 'v1'], ['w1', 'c1', 'd1', 'v1'],
      ['a2', 'v1', 'v2', 'a3'], ['v1', 'd1', 'd2', 'v2'], ['a3', 'v2', 'v3', 'a4'], ['v2', 'd2', 'd3', 'v3'], ['a4', 'v3', 'v4', 'a5'], ['v3', 'd3', 'd4', 'v4'],
    ],
    crease: [[2, 'l0', 'u1', 'u2', 'u3'], [2, 'l0', 'w1', 'c1'], [1.8, 'v1', 'v2', 'v3', 'v4'], [1.8, 'a2', 'l0'], [1.5, 'v1', 'w1'], [2, 'v1', 'd1']],
  });
  grp.add(mesh(tray, M.plastic, 'Undertray'));

  // plate arm: a flat beam from the tray back to a rounded nose
  const arm = [];
  const black = [];
  {
    const rows = [[-0.735, 0.9, 0.872, 0.052], [-0.78, 0.89, 0.866, 0.05], [-0.832, 0.879, 0.853, 0.047], [-0.88, 0.868, 0.836, 0.044], [-0.929, 0.857, 0.826, 0.04], [-0.98, 0.851, 0.823, 0.034], [-1.012, 0.844, 0.824, 0.026], [-1.029, 0.837, 0.829, 0.012]];
    const p = {};
    const f = [];
    rows.forEach(([x, t, b, w], i) => {
      Object.assign(p, { ['t' + i]: [x, t, 0], ['e' + i]: [x, t - 0.004, w * 0.72], ['s' + i]: [x, (t * 0.55 + b * 0.45), w], ['r' + i]: [x, b, w * 0.8], ['b' + i]: [x, b, 0] });
      if (i) for (const [a, c] of [['t', 'e'], ['e', 's'], ['s', 'r'], ['r', 'b']]) f.push([a + (i - 1), a + i, c + i, c + (i - 1)]);
    });
    f.push(['t7', 'b7', 'r7', 's7', 'e7']);
    arm.push(cage({ pts: p, faces: f, mirror: 'join', levels: 2, out: { from: [-0.88, 0.855, 0] }, fair: 0, pin: Object.keys(p), crease: [[1.7, ...rows.map((_, i) => 'e' + i)], [1.7, ...rows.map((_, i) => 's' + i)], [1.5, ...rows.map((_, i) => 'r' + i)]] }));
  }
  // lower strut with the wiring, and the lobe that carries the indicators
  black.push(place(rbox(0.125, 0.016, 0.075, 0.005), { p: [-0.752, 0.85, 0], r: [0, 0, 0.06] }));
  black.push(place(rbox(0.07, 0.03, 0.095, 0.01), { p: [-0.842, 0.838, 0], r: [0, 0, 0.12] }));
  // forged-look bracket down to the plate, with its open centre
  {
    const x = [[-0.882, 0.835, 0.05], [-0.905, 0.812, 0.047], [-0.935, 0.775, 0.036], [-0.962, 0.742, 0.03]];
    const n = x.length;
    const rings = x.map(([a, b, w]) => [[a, b, -w], [a - 0.012, b + 0.012, -w], [a - 0.02, b + 0.016, -w * 0.45], [a - 0.012, b + 0.01, 0], [a - 0.02, b + 0.016, w * 0.45], [a - 0.012, b + 0.012, w], [a, b, w], [a + 0.012, b - 0.008, w * 0.5], [a + 0.012, b - 0.008, -w * 0.5]]);
    void n;
    black.push(loft(rings, { closed: true, su: 2, sv: 2 }));
  }
  black.push(place(rbox(0.016, 0.03, 0.2, 0.004), { p: [-0.968, 0.742, 0] }));
  // reflector housings
  for (const s of [1, -1]) black.push(place(rbox(0.082, 0.042, 0.018, 0.003), { p: [-0.937, 0.7365, s * 0.106] }));
  black.push(place(rbox(0.012, 0.032, 0.088, 0.003), { p: [-0.973, 0.79, 0] }), place(rbox(0.02, 0.02, 0.03, 0.003), { p: [-0.965, 0.812, 0] }));
  grp.add(mesh(merge([...arm, ...black]), M.plastic, 'PlateHolderArm'));
  const tilt = -0.42;
  grp.add(mesh(place(rbox(0.0035, 0.111, 0.198, 0.0012), { p: [-1.005, 0.7075, 0], r: [0, 0, tilt] }), M.plastic, 'LicencePlateBack'));
  {
    const face = new THREE.PlaneGeometry(0.196, 0.109);
    face.rotateY(-Math.PI / 2);
    face.rotateZ(tilt);
    const nrm = V([-Math.cos(tilt), -Math.sin(tilt), 0]);
    face.translate(-1.005 + nrm.x * 0.0021, 0.7075 + nrm.y * 0.0021, 0);
    grp.add(mesh(face, M.plate, 'LicencePlate'));
  }
  const refl = [];
  for (const s of [1, -1]) refl.push(place(rbox(0.063, 0.038, 0.004, 0.0015), { p: [-0.946, 0.7365, s * 0.1155] }));
  refl.push(place(rbox(0.004, 0.027, 0.046, 0.0015), { p: [-0.98, 0.79, 0.014] }));
  grp.add(mesh(merge(refl), M.reflector, 'RearReflector'));

  // indicators: tapered clear lenses on short stalks
  const stalk = [];
  const lensG = [];
  const chrome = [];
  const bulb = [];
  for (const s of [1, -1]) {
    stalk.push(rod(V([-0.848, 0.833, s * 0.03]), V([-0.846, 0.828, s * 0.066]), 0.009, 14));
    const ring = (z, x, y, a, b, k = 1) => [[1, 0.35], [0.62, 0.95], [-0.62, 1], [-1, 0.45], [-0.95, -0.55], [-0.45, -1], [0.5, -0.95], [1, -0.45]].map(([u, v]) => [x + u * a * k, y + v * b * k, s * z]);
    const rings = (k) => [ring(0.064, -0.845, 0.826, 0.02, 0.016, k), ring(0.07, -0.844, 0.826, 0.022, 0.0175, k), ring(0.105, -0.834, 0.826, 0.02, 0.015, k), ring(0.135, -0.822, 0.829, 0.013, 0.009, k), ring(0.142, -0.818, 0.83, 0.006, 0.004, k)];
    const fix = (g) => {
      const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 5);
      const q = new THREE.Vector3().fromBufferAttribute(g.attributes.position, 5).sub(V([-0.84, 0.826, s * 0.1]));
      return n.x * q.x + n.y * q.y < 0 ? flipGeometry(g) : g;
    };
    lensG.push(fix(loft(rings(1), { closed: true, su: 2, sv: 2 })));
    chrome.push(fix(loft(rings(0.72).slice(0, 4), { closed: true, su: 1, sv: 1 })));
    bulb.push(place(new THREE.SphereGeometry(0.008, 14, 10), { p: [-0.838, 0.826, s * 0.098], s: [1, 1, 1.5] }));
  }
  grp.add(mesh(merge(stalk), M.plastic, 'RearSignalStalks'));
  grp.add(mesh(merge(chrome), M.headlightInner, 'RearSignalReflectors'));
  grp.add(mesh(merge(bulb), M.amber, 'RearSignalBulbs'));
  const ls = mesh(merge(lensG), M.lens, 'RearSignals');
  ls.renderOrder = 3;
  grp.add(ls);
  return grp;
}
