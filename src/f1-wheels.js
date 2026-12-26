// Wheels, brakes and suspension of the Formula One car. Every wheel turns in a
// group of its own (FrontWheelR ...); the front ones stand in uprights that
// steer (FrontHubR ...), and the wishbones of a corner hang in FrontArmR ...
import * as THREE from 'three';
import { P, blade, mesh, sheet, wing, plate, cap } from './f1-geom.js';
import { merge, mirrorZ, latheZ, sweep, cyl, place, extrude, shape, circlePts, lerp, clamp, rbox } from './geom.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// overall radius and half width of the tyres, where their middles run (m)
export const TYRES = {
  front: { R: 0.3525, w: 0.14, z: 0.81, rim: 0.167 },
  rear: { R: 0.355, w: 0.1875, z: 0.7625, rim: 0.21 },
};
const SIDE = 0.336; // up to here the sidewall, beyond it the tread

function tyreHalf({ R, w }) { // from the bead over the shoulder to the middle of the tread
  return [[0.238, w - 0.016], [0.246, w - 0.007], [0.256, w - 0.0015], [0.272, w + 0.002], [0.292, w + 0.0025], [0.312, w - 0.001], [0.326, w - 0.007], [SIDE, w - 0.0145], [R - 0.0095, w - 0.0245], [R - 0.0045, w - 0.036], [R - 0.0015, w - 0.056], [R - 0.0004, w - 0.09], [R, 0]];
}
const fine = (pts, n) => {
  const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p)));
  return Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n)).map((p) => [p.x, p.y]);
};

function wheel(M, front, side) {
  const g = new THREE.Group();
  const T = front ? TYRES.front : TYRES.rear;
  const put = (geo, m, name) => {
    const o = side > 0 ? geo : mirrorZ(geo);
    g.add(mesh(o, m, name));
    return o;
  };
  // tyre: tread and inner wall in one, the outer wall with its writing apart
  const half = fine(tyreHalf(T), 40);
  const cut = half.findIndex(([r]) => r >= SIDE - 0.0005);
  const tread = [...half.map(([r, z]) => [r, -z]), ...half.slice(cut, -1).reverse()];
  put(latheZ(tread, 96), M.tread, 'Tyre');
  const wall = latheZ(half.slice(0, cut + 1).reverse(), 96);
  const o = put(wall, front ? M.wallFront : M.wallRear, 'TyreWall');
  const [p, uv] = [o.attributes.position, o.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (side * p.getX(i)) / 0.72, 0.5 + p.getY(i) / 0.72);

  // rim: lip, well and barrel; a dished face with ten pairs of spokes
  const out = T.w - 0.004;
  const inn = out - 2 * T.rim;
  put(latheZ([
    [0.2, inn + 0.004], [0.24, inn], [0.248, inn + 0.004], [0.248, inn + 0.012], [0.234, inn + 0.02], [0.229, inn + 0.05], [0.226, 0], [0.228, out - 0.04], [0.235, out - 0.014], [0.2475, out - 0.007], [0.2485, out - 0.001], [0.2455, out + 0.0015], [0.24, out - 0.001], [0.232, out - 0.012], [0.224, out - 0.03], [0.219, out - 0.06], [0.218, 0], [0.2, inn + 0.03],
  ], 96), M.rim, 'Rim');
  put(latheZ([[0.2485, out - 0.001], [0.2462, out + 0.0017], [0.2425, out + 0.0004]], 96), M.rimEdge, 'RimEdge');
  const parts = [];
  const N = 10;
  for (let k = 0; k < N; k++) for (const s of [-1, 1]) {
    const a = (k / N) * TAU;
    const [a0, a1] = [a + s * 0.1, a + s * 0.215];
    const path = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const r = lerp(0.052, 0.2275, t);
      const b = lerp(a0, a1, t ** 1.4);
      path.push(V(Math.cos(b) * r, Math.sin(b) * r, out - 0.064 + 0.044 * t ** 1.7));
    }
    parts.push(sweep(path, (t) => {
      const w = lerp(0.0078, 0.0054, Math.min(1, t * 1.6)) + 0.005 * Math.max(0, t - 0.85) / 0.15;
      const d = lerp(0.013, 0.0085, t);
      return [[d, -w * 0.55], [d, w * 0.55], [d * 0.5, w], [-d, w * 0.85], [-d, -w * 0.85], [d * 0.5, -w]];
    }, { spline: false, up: V(0, 0, 1) }));
  }
  parts.push(latheZ([[0.03, out - 0.09], [0.062, out - 0.09], [0.064, out - 0.066], [0.06, out - 0.053], [0.05, out - 0.05], [0.04, out - 0.052], [0.03, out - 0.06]], 60));
  put(merge(parts), M.rim, 'Spokes');
  // the one nut, with its hexagon and locking pins
  put(merge([
    place(cyl(0.0335, 0.036, 0.034, 6), { r: [Math.PI / 2, 0, 0], p: [0, 0, out - 0.042] }),
    latheZ([[0.024, out - 0.03], [0.0245, out - 0.018], [0.02, out - 0.014], [0.0165, out - 0.016], [0.0165, out - 0.045]], 40),
  ]), side > 0 ? M.nutRight : M.nutLeft, 'WheelNut');
  put(latheZ([[0.0166, out - 0.018], [0.0166, out - 0.05], [0.0001, out - 0.05]].reverse(), 24), M.inside, 'NutHole');
  put(place(cyl(0.05, 0.05, 0.05, 40), { r: [Math.PI / 2, 0, 0], p: [0, 0, out - 0.1] }), M.aluDark, 'WheelHub');

  // brake disc of carbon, drilled right through its edge
  const D = front ? [0.165, 0.103, 0.016] : [0.137, 0.085, 0.016];
  const z = out - 0.125;
  put(latheZ([[D[1], z - D[2]], [D[0] - 0.0015, z - D[2]], [D[0], z - D[2] + 0.0015], [D[0], z + D[2] - 0.0015], [D[0] - 0.0015, z + D[2]], [D[1], z + D[2]], [D[1], z - D[2]]], 96), M.brakeCarbon, 'BrakeDisc');
  const holes = [];
  for (let k = 0; k < 90; k++) for (const q of [-0.0085, 0, 0.0085]) {
    const a = ((k + (q ? 0.5 : 0)) / 90) * TAU;
    holes.push(place(cyl(0.0027, 0.0027, 0.0008, 6), { r: [0, 0, a - Math.PI / 2], p: [Math.cos(a) * D[0], Math.sin(a) * D[0], z + q] }));
  }
  put(merge(holes), M.inside, 'BrakeDiscHoles');
  put(extrude(shape(circlePts(0, 0, D[1] + 0.004, 60), [circlePts(0, 0, 0.046, 30, true), ...Array.from({ length: 12 }, (_, k) => circlePts(Math.cos((k / 12) * TAU) * (D[1] + 0.05) / 2, Math.sin((k / 12) * TAU) * (D[1] + 0.05) / 2, 0.0105, 14, true))]), 0.006, 0.0006, 1, 4).translate(0, 0, z), M.titanium, 'BrakeBell');
  return g;
}

// what stands still beside a wheel: drum, scoop, caliper
function hub(M, front, side) {
  const T = front ? TYRES.front : TYRES.rear;
  const out = T.w - 0.004;
  const inn = out - 2 * T.rim;
  const put = [];
  const drum = latheZ([[0.04, inn - 0.018], [0.15, inn - 0.018], [0.192, inn - 0.006], [0.196, inn + 0.02], [0.196, inn + 0.12], [0.19, inn + 0.124]], 64);
  put.push([drum, M.carbon, 'BrakeDrum']);
  // caliper over the disc's edge
  const z = out - 0.125;
  const a0 = front ? Math.PI * 1.02 : Math.PI * 0.96; // behind the axle in front, ahead of it at the rear
  const r = front ? 0.152 : 0.126;
  const at = front ? a0 : a0 - Math.PI;
  const cal = [];
  for (const s of [-1, 1]) {
    const arc = [];
    for (let i = 0; i <= 14; i++) {
      const a = at - 0.42 + (0.84 * i) / 14;
      arc.push(V(Math.cos(a) * r, Math.sin(a) * r, z + s * 0.031));
    }
    cal.push(sweep(arc, () => [[0.026, -0.012], [0.03, 0], [0.026, 0.012], [-0.022, 0.013], [-0.028, 0], [-0.022, -0.013]], { spline: false, up: V(Math.cos(at), Math.sin(at), 0) }));
    for (let k = -1; k <= 1; k++) cal.push(place(cyl(0.0125, 0.013, 0.008, 20), { r: [Math.PI / 2, 0, 0], p: [Math.cos(at + k * 0.26) * r, Math.sin(at + k * 0.26) * r, z + s * 0.045] }));
  }
  for (const k of [-0.36, 0, 0.36]) cal.push(place(rbox(0.018, 0.024, 0.07, 0.004), { p: [Math.cos(at + k) * (r + 0.024), Math.sin(at + k) * (r + 0.024), z], r: [0, 0, at + k] }));
  put.push([merge(cal), M.caliper, 'BrakeCaliper']);
  // scoop on the inside, open to the front
  const scoop = [];
  const ring = (x, w, h, y0, z0) => Array.from({ length: 25 }, (_, k) => {
    const q = (k / 24) * TAU;
    const [c, s] = [Math.cos(q), Math.sin(q)];
    return V(x, y0 + h * Math.sign(s) * Math.abs(s) ** 0.55, z0 + w * Math.sign(c) * Math.abs(c) ** 0.55);
  });
  const zi = inn - 0.03;
  const rows = front
    ? [ring(0.245, 0.03, 0.095, 0.045, zi - 0.012), ring(0.2, 0.034, 0.1, 0.04, zi - 0.006), ring(0.12, 0.034, 0.095, 0.02, zi + 0.004), ring(0.02, 0.02, 0.07, 0, zi + 0.012), ring(-0.08, 0.008, 0.04, 0, zi + 0.012)]
    : [ring(0.235, 0.034, 0.075, 0.06, zi - 0.01), ring(0.18, 0.036, 0.08, 0.05, zi - 0.004), ring(0.1, 0.032, 0.075, 0.03, zi + 0.004), ring(0, 0.02, 0.055, 0, zi + 0.012), ring(-0.08, 0.008, 0.03, 0, zi + 0.012)];
  const inner = rows.slice(0, 3).map((q) => q.map((p) => { const c = q.reduce((s, v) => s.add(v), V(0, 0, 0)).divideScalar(q.length); return c.lerp(p, 0.9); }));
  scoop.push(sheet(rows), sheet(inner, { flip: true }), sheet([inner[0], rows[0]]));
  put.push([merge(scoop), M.carbonGloss, 'BrakeScoop']);
  put.push([cap(inner[2].slice(0, -1), false), M.inside, 'BrakeScoopDark']);
  // vanes on the inner face
  const vanes = [];
  const lift = front ? [[-0.16, 0.05], [-0.2, 0.0], [-0.21, -0.055]] : [[0.19, 0.02], [0.155, 0.02], [0.12, 0.02], [0.08, 0.02], [0.04, 0.02], [-0.02, 0.01], [-0.07, 0], [-0.12, 0]];
  for (const [y, tilt] of lift) {
    const [long, wide] = front ? [0.15, 0.05] : [0.2, 0.085];
    const x = front ? -0.03 : -0.05;
    const row = (q) => Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return V(x + long / 2 - long * t, y + tilt * t + 0.016 * Math.sin(Math.PI * t), inn - 0.012 - wide * q * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t + 0.25))));
    });
    const [a, b] = [[0, 0.5, 1].map(row), [0, 0.5, 1].map(row).map((q) => q.map((p) => p.add(V(0, -0.0035, 0))))];
    vanes.push(sheet(a, { flip: true }), sheet(b), sheet([a[2], b[2]], { flip: true }), sheet([a.map((q) => q[0]), b.map((q) => q[0])]), sheet([a.map((q) => q[8]), b.map((q) => q[8])], { flip: true }));
  }
  if (!front) vanes.push(place(rbox(0.21, 0.36, 0.004, 0.0015), { p: [-0.05, 0.035, inn - 0.096] }));
  put.push([merge(vanes), M.carbonGloss, 'BrakeVanes']);
  return put.map(([g, m, name]) => mesh(side > 0 ? g : mirrorZ(g), m, name));
}

// inner end, outer end (rule-book millimetres, right side), wide, thick (m)
const LEGS = {
  front: [
    [[-215, 150, 452], [6, 700, 462], 0.062, 0.017], [[345, 176, 432], [34, 700, 462], 0.058, 0.017],
    [[-190, 140, 268], [-6, 706, 196], 0.066, 0.017], [[430, 184, 262], [28, 706, 196], 0.06, 0.017],
    [[-70, 150, 384], [-92, 690, 352], 0.058, 0.016], // track rod
    [[52, 150, 500], [14, 676, 226], 0.044, 0.02], // push rod
  ],
  rear: [
    [[2960, 150, 400], [3380, 640, 478], 0.066, 0.018], [[3470, 80, 430], [3420, 640, 478], 0.06, 0.018],
    [[2930, 190, 196], [3372, 650, 196], 0.064, 0.018], [[3540, 70, 224], [3420, 650, 196], 0.06, 0.018],
    [[3560, 66, 320], [3508, 630, 306], 0.055, 0.016], // toe link
    [[3180, 130, 214], [3388, 626, 452], 0.042, 0.02], // pull rod
    [[3400, 70, 292], [3400, 650, 313], 0.085, 0.036], // round the drive shaft
  ],
};

export function buildCorners(M) {
  const g = new THREE.Group();
  g.name = 'Corners';
  for (const front of [true, false]) for (const side of [1, -1]) {
    const T = front ? TYRES.front : TYRES.rear;
    const name = (k) => `${front ? 'Front' : 'Rear'}${k}${side > 0 ? 'R' : 'L'}`;
    const h = new THREE.Group();
    h.name = name('Hub');
    h.position.set(front ? 1.7 : -1.7, T.R, side * T.z);
    h.add(...hub(M, front, side));
    const w = wheel(M, front, side);
    w.name = name('Wheel');
    h.add(w);
    g.add(h);
    // the wishbones turn about a line beside the body
    const arm = new THREE.Group();
    arm.name = name('Arm');
    const pivot = V(front ? 1.7 : -1.7, T.R, side * 0.14);
    arm.position.copy(pivot);
    const legs = LEGS[front ? 'front' : 'rear'].map(([a, b, wide, thick]) => blade(P(...a), P(...b), wide, thick, { end: 0.86 }));
    const all = merge(legs).translate(-pivot.x, -pivot.y, -Math.abs(pivot.z));
    arm.add(mesh(side > 0 ? all : mirrorZ(all), M.legs, 'Wishbones'));
    g.add(arm);
  }
  return g;
}
