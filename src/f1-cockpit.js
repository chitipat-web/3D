// Where the driver sits: the opening's lining and headrest, dashboard, steering
// wheel, belts, the halo above, mirrors and cameras; and the driver.
import * as THREE from 'three';
import { P, sheet, cap, blade, plate, mesh, wing } from './f1-geom.js';
import { tubAt, HOOP } from './f1-body.js';
import { markGlass } from './rear-view.js';
import { kf, merge, mirrorZ, sweep, rbox, cyl, place, lerp, smooth, clamp, tube, extrude, shape, circlePts, latheZ } from './geom.js';

const both = (g) => merge([g, mirrorZ(g)]);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const { DEG2RAD } = THREE.MathUtils;

export const EYE = P(1596, 0, 752); // between the driver's eyes
export const WHEEL = { at: P(1318, 0, 590), tilt: 24 * DEG2RAD };
export const TCAM = P(2010, 0, 1062); // the camera on the roll hoop

export function buildCockpit(M) {
  const g = new THREE.Group();
  g.name = 'Cockpit';
  // lining: from the skin's edge over a round lip and down
  const xs = [1053, 1056, 1062, 1072, 1086, 1104, 1130, 1165, 1210, 1280, 1360, 1450, 1540, 1620, 1700, 1780, 1850, 1920, 1972];
  const rows = xs.map((x) => {
    const [[y, z]] = tubAt(Math.max(1050.5, x));
    const w = Math.max(0.5, y);
    return [[0, 0], [-3, 5], [-9, 7], [-16, 4], [-20, -6], [-22, -40], [-24, -130], [-60, -260], [-120, -360]].map(([a, b]) => P(x, Math.max(0, w + Math.min(0, a * Math.min(1, w / 60))), z + b));
  });
  g.add(mesh(both(sheet(rows)), M.cockpit, 'CockpitLining'));
  g.add(mesh(both(sheet([[1054, 612, 215], [1054, 560, 236], [1054, 420, 250], [1054, 260, 236]].map(([x, z, w]) => [0, 0.5, 1].map((q) => P(x, w * q, z))), { flip: true })), M.cockpit, 'CockpitFront'));

  // headrest: a horseshoe of foam round the helmet, high at its back
  const rest = [];
  const path = [[1500, 226], [1560, 224], [1640, 217], [1720, 208], [1800, 190], [1862, 158], [1898, 100], [1908, 0]];
  const line = new THREE.CatmullRomCurve3([...path.map(([x, y]) => V(x, y, 0)), ...path.slice(0, -1).reverse().map(([x, y]) => V(x, -y, 0))], false, 'centripetal').getSpacedPoints(64);
  const mid = V(1660, 0, 0);
  line.forEach((p, i) => {
    const t = i / 64;
    const fade = Math.min(1, Math.min(t, 1 - t) / 0.05);
    const at = V(p.x, p.y, 0);
    const n = V(line[Math.min(64, i + 1)].y - line[Math.max(0, i - 1)].y, -(line[Math.min(64, i + 1)].x - line[Math.max(0, i - 1)].x), 0).normalize();
    if (n.dot(V(mid.x - p.x, mid.y - p.y, 0)) < 0) n.negate();
    const top = tubAt(clamp(p.x, 1100, 1900))[0][1] + 10 + 22 * smooth(1700, 1900, p.x);
    const wide = 58 * (0.4 + 0.6 * fade);
    rest.push([[-6, -12], [2, 4], [14, 9], [wide * 0.6, 7], [wide * 0.9, -2], [wide, -18], [wide * 0.97, -70], [wide * 0.85, -150], [wide * 0.6, -180]].map(([a, b]) => P(at.x + n.x * a, at.y + n.y * a, top + b * (b > 0 ? fade : 1))));
  });
  g.add(mesh(merge([sheet(rest), cap(rest[0], false), cap(rest[64], true)]), M.headrest, 'Headrest'));
  // the deck between headrest and roll hoop
  const deck = [1890, 1920, 1950, HOOP + 4].map((x) => [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((q) => P(x, 196 * q, 746 - 60 * smooth(1905, HOOP, x) * (1 - Math.abs(q) ** 3) - 16 * Math.abs(q) ** 3)));
  g.add(mesh(sheet(deck, { flip: true }), M.carbon, 'HeadrestDeck'));

  // under the cowl: dashboard with its hoop
  g.add(mesh(merge([place(rbox(0.09, 0.05, 0.3, 0.012), { p: P(1118, 0, 604).toArray(), r: [0, 0, -0.5] }), place(rbox(0.012, 0.045, 0.012, 0.003), { p: P(1090, 120, 628).toArray() })]), M.cockpit, 'Dash'));
  // seat of carbon
  const seat = [1420, 1520, 1600, 1680, 1760, 1840, 1900].map((x) => {
    const z = kf([[1420, 300], [1520, 262], [1600, 300], [1680, 385], [1760, 480], [1840, 580], [1900, 640]])(x);
    return [-1, -0.92, -0.7, 0, 0.7, 0.92, 1].map((q) => P(x, 196 * q, z + 130 * Math.max(0, Math.abs(q) - 0.7) / 0.3));
  });
  g.add(mesh(sheet(seat, { flip: true }), M.carbon, 'Seat'));

  // ---- halo: a hoop on one pillar in front and two feet behind the driver
  const right = [[1062, 0, 884], [1066, 62, 885], [1090, 130, 887], [1140, 192, 888], [1230, 246, 888], [1360, 279, 882], [1520, 290, 868], [1680, 286, 842], [1800, 278, 802], [1875, 270, 754], [1905, 264, 696]];
  const hoop = [...right.slice(1).reverse().map(([x, y, z]) => P(x, -y, z)), ...right.map(([x, y, z]) => P(x, y, z))];
  const oval = (a, b, n = 20) => Array.from({ length: n }, (_, k) => [a * Math.cos((k / n) * TAU), b * Math.sin((k / n) * TAU)]);
  g.add(mesh(merge([
    sweep(hoop, () => oval(0.0215, 0.027), { steps: 110, up: V(0, 1, 0) }),
    sweep([P(952, 0, 640), P(978, 0, 700), P(1008, 0, 770), P(1040, 0, 838), P(1068, 0, 878)], (t) => oval(lerp(0.036, 0.026, t), lerp(0.0125, 0.0175, t)), { steps: 26, up: V(1, 0, 0) }),
    ...[1, -1].flatMap((s) => [place(cyl(0.034, 0.042, 0.03, 28), { p: P(1906, s * 264, 700).toArray() })]),
    place(rbox(0.12, 0.018, 0.07, 0.006), { p: P(958, 0, 646).toArray(), r: [0, 0, -0.13] }),
  ]), M.halo, 'Halo'));
  // its cover: a small wing along the top
  const crest = right.slice(0, 9).map(([x, y, z]) => P(x - 6, y, z + 20));
  const shell = [...crest.slice(1).reverse().map((p) => V(p.x, p.y, -p.z)), ...crest];
  g.add(mesh(sweep(shell, (t) => {
    const e = Math.sin(Math.PI * clamp(t, 0.004, 0.996)) ** 0.25;
    return [[0.0125 * e, 0.004], [0.014 * e, 0.013], [0.008 * e, 0.0225], [-0.002, 0.0285], [-0.006, 0.022], [-0.004, 0], [-0.006, -0.024], [-0.002, -0.03], [0.007 * e, -0.02], [0.011 * e, -0.008]];
  }, { steps: 90, up: V(0, 1, 0) }), M.haloCover, 'HaloCover'));

  // ---- mirrors on their stays
  const glass = [];
  const pods = [];
  const stays = [];
  {
    const [x0, y0, z0] = [1205, 575, 686];
    const ring = (x, w, h) => Array.from({ length: 33 }, (_, k) => {
      const a = (k / 32) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return P(x, y0 + w * Math.sign(s) * Math.abs(s) ** 0.5, z0 + h * Math.sign(c) * Math.abs(c) ** 0.62);
    });
    const shape_ = [[-62, 40, 8], [-58, 62, 16], [-44, 82, 25], [-20, 94, 31], [10, 100, 34], [40, 102, 34.5], [48, 101.5, 34], [48, 98, 31], [40, 97, 30]].map(([dx, w, h]) => ring(x0 + dx, w, h));
    pods.push(sheet(shape_, { flip: true }), cap(shape_[0].slice(0, -1), false));
    glass.push(cap(shape_[8].slice(0, -1), true));
    stays.push(blade(P(1212, 500, 662), P(1190, 250, 612), 0.05, 0.009), blade(P(1212, 640, 660), P(1330, 640, 592), 0.045, 0.008), blade(P(1200, 478, 690), P(1168, 236, 652), 0.034, 0.007));
  }
  g.add(mesh(both(merge(pods)), M.mirrorShell, 'MirrorPods'));
  g.add(mesh(markGlass(both(merge(glass))), M.mirror, 'MirrorGlass'));
  g.add(mesh(both(merge(stays)), M.carbonGloss, 'MirrorStays'));

  // ---- cameras: on the roll hoop, beside the nose; the pitot tube, aerials
  const pod = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const e = Math.sin(Math.PI * (0.03 + 0.94 * t) ** 0.6) ** 0.55;
    pod.push(Array.from({ length: 25 }, (_, k) => {
      const a = (k / 24) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return P(1968 + 150 * t, 52 * e * Math.sign(s) * Math.abs(s) ** 0.7, 1016 + 19 * e * Math.sign(c) * Math.abs(c) ** 0.7);
    }));
  }
  const cams = [sheet(pod, { flip: true }), cap(pod[0].slice(0, -1), false), cap(pod[18].slice(0, -1), true)];
  g.add(mesh(merge(cams), M.tcam, 'CameraPod'));
  g.add(mesh(merge([plate([[1998, 950], [2070, 944], [2082, 1004], [1990, 1004]], () => 0, 14, { step: 40 }), ...[1, -1].map((s) => place(cyl(0.0105, 0.0105, 0.004, 24), { r: [0, 0, Math.PI / 2], p: P(1968, s * 24, 1016).toArray() }))]), M.carbonGloss, 'CameraStem'));
  const small = [];
  for (const s of [1, -1]) small.push(wing([0, 0.5, 1].map((t) => t), (t) => ({ y: s * (154 + 66 * t), x0: -350, z0: 404, x1: -262, z1: 410, hollow: 0, thick: 0.3 })));
  g.add(mesh(merge(small.map((q, i) => (i ? flipped(q) : q))), M.carbonGloss, 'NoseCameras'));
  g.add(mesh(merge([
    tube([P(-140, 0, 520), P(-160, 0, 590), P(-175, 0, 606), P(-235, 0, 606)], 0.0032, 20, 8),
    place(cyl(0.0012, 0.002, 0.11, 8), { p: P(420, 0, 660).toArray() }), place(cyl(0.0012, 0.002, 0.07, 8), { p: P(560, 60, 645).toArray() }),
    place(cyl(0.012, 0.016, 0.008, 16), { p: P(420, 0, 610).toArray() }),
  ]), M.carbonGloss, 'Pitot'));
  // vent on the chassis top and the brake fluid hatch: panel lines
  g.add(mesh(merge([hatch(330, 90, 70, 60), hatch(640, 118, 96, 70)]), M.seam, 'HatchSeams'));
  return g;
}

function flipped(g) {
  const a = g.index.array;
  for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
  const n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  return g;
}

// the dark line round a lid on the top of the nose
function hatch(x, long, w0, w1) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [px, py] = [x + long * Math.sign(c) * Math.abs(c) ** 0.4, lerp(w0, w1, 0.5) * Math.sign(s) * Math.abs(s) ** 0.4];
    pts.push([px, py]);
  }
  const z = (px, py) => {
    const [[, z0], [y1, z1]] = tubAt(px);
    return z0 + (z1 - z0) * Math.min(1, Math.abs(py) / y1) ** 2 + 0.6;
  };
  return sheet([pts.map(([px, py]) => P(px, py, z(px, py))), pts.map(([px, py]) => { const [qx, qy] = [x + (px - x) * 0.985, py * 0.965]; return P(qx, qy, z(qx, qy)); })], { flip: true });
}

// ---- steering wheel: a flat box with two grips, a screen, knobs and buttons.
// It lies in its own plane: x to the driver's right, y up, z towards the driver.
export function buildSteeringWheel(M) {
  const g = new THREE.Group();
  g.name = 'SteeringWheel';
  g.position.copy(WHEEL.at);
  const face = new THREE.Group(); // turns
  face.name = 'SteeringFace';
  g.rotation.set(0, -Math.PI / 2, 0); // looks backwards
  g.rotateX(-WHEEL.tilt);
  const outline = [[0, 0.083], [0.062, 0.084], [0.098, 0.08], [0.114, 0.066], [0.106, 0.052], [0.1, 0.02], [0.101, -0.018], [0.108, -0.044], [0.1, -0.062], [0.068, -0.076], [0.03, -0.083], [0, -0.084]];
  const all = [...outline, ...outline.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const curve = new THREE.CatmullRomCurve3(all.map(([x, y]) => V(x, y, 0)), true, 'centripetal').getPoints(120).slice(0, -1).map((p) => [p.x, p.y]).reverse();
  face.add(mesh(extrude(shape(curve), 0.026, 0.004, 3, 4).translate(0, 0, -0.012), M.carbonGloss, 'WheelBody'));
  const grips = [1, -1].map((s) => sweep([[0.112, 0.072], [0.126, 0.05], [0.132, 0.018], [0.131, -0.018], [0.124, -0.044], [0.108, -0.06]].map(([x, y]) => V(s * x, y, 0)), (t) => {
    const e = Math.sin(Math.PI * clamp(t, 0.03, 0.97)) ** 0.3;
    return Array.from({ length: 14 }, (_, k) => [0.0135 * e * Math.cos((k / 14) * TAU), 0.017 * e * Math.sin((k / 14) * TAU)]);
  }, { steps: 26, up: V(1, 0, 0) }));
  face.add(mesh(merge(grips), M.grip, 'WheelGrips'));
  // screen: its picture is drawn by the page (see f1-paint.js)
  const scr = new THREE.PlaneGeometry(0.098, 0.056);
  scr.translate(0, 0.036, 0.0185);
  face.add(mesh(scr, M.dashScreen, 'WheelScreen'));
  face.add(mesh(place(rbox(0.108, 0.066, 0.006, 0.004), { p: [0, 0.036, 0.0145] }), M.cockpit, 'WheelScreenFrame'));
  const lamps = [];
  for (let i = 0; i < 15; i++) lamps.push(place(cyl(0.0024, 0.0024, 0.003, 10), { r: [Math.PI / 2, 0, 0], p: [(i - 7) * 0.0066, 0.0735, 0.018] }));
  const strip = [lamps.slice(0, 5), lamps.slice(5, 10), lamps.slice(10)];
  strip.forEach((l, i) => face.add(mesh(merge(l), M[['ledGreen', 'ledRed', 'ledBlue'][i]], 'ShiftLights')));
  const knob = (x, y, r, m) => {
    face.add(mesh(merge([place(cyl(r, r * 1.08, 0.011, 24), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.0205] }), place(rbox(0.0022, r * 1.1, 0.002, 0.0005), { p: [x, y + r * 0.35, 0.0265] })]), m, 'WheelKnobs'));
  };
  knob(-0.034, -0.047, 0.0125, M.knobA);
  knob(0.034, -0.047, 0.0125, M.knobB);
  knob(0, -0.058, 0.0145, M.knobC);
  const sets = { btnRed: [[-0.082, 0.06]], btnGreen: [[0.082, 0.06]], btnYellow: [[-0.082, 0.034], [0.06, -0.012]], btnBlue: [[0.082, 0.034], [-0.06, -0.012]], btnWhite: [[-0.084, 0.008], [0.084, 0.008], [-0.03, -0.012]], btnOrange: [[-0.08, -0.02], [0.08, -0.02], [0.03, -0.012]] };
  const rims = [];
  for (const [k, list] of Object.entries(sets)) {
    face.add(mesh(merge(list.map(([x, y]) => place(cyl(0.0062, 0.0066, 0.008, 18), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.0205] }))), M[k], 'WheelButtons'));
    for (const [x, y] of list) rims.push(latheZ([[0.0066, 0.016], [0.0098, 0.016], [0.0098, 0.022], [0.0082, 0.0225], [0.0066, 0.0215]], 20).translate(x, y, 0));
  }
  for (const s of [1, -1]) rims.push(place(cyl(0.0075, 0.0075, 0.014, 20), { r: [0, 0, 0], p: [s * 0.096, -0.034, 0.015] }));
  face.add(mesh(merge(rims), M.aluDark, 'WheelRims'));
  // paddles behind: gears above, clutch below
  const pads = [];
  for (const s of [1, -1]) {
    pads.push(place(rbox(0.06, 0.034, 0.003, 0.0012), { p: [s * 0.083, 0.022, -0.03], r: [0, s * 0.25, s * 0.1] }), place(rbox(0.055, 0.022, 0.003, 0.0012), { p: [s * 0.08, -0.03, -0.034], r: [0, s * 0.25, -s * 0.2] }));
  }
  face.add(mesh(merge(pads), M.titanium, 'WheelPaddles'));
  face.add(mesh(place(cyl(0.021, 0.026, 0.1, 28), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.065] }), M.aluDark, 'SteeringColumn'));
  g.add(face);
  return g;
}

// ---- the driver
const HEAD = P(1688, 0, 712);
// radius of the shell towards longitude a (0: forwards) and latitude b
function shell(a, b) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const up = Math.sin(b);
  const flat = Math.cos(b);
  // half axes: forwards, backwards, aside, up, down
  const fx = c > 0 ? 0.143 : 0.146;
  const e = 2.25;
  const r = (Math.abs((flat * c) / fx) ** e + Math.abs((flat * s) / 0.121) ** e + Math.abs(up / (up > 0 ? 0.129 : 0.142)) ** e) ** (-1 / e);
  const chin = c > 0 ? 0.017 * Math.exp(-(((b + 0.62) / 0.33) ** 2)) * c * c : 0;
  return r + chin;
}
const onHead = (a, b, out = 0) => {
  const r = shell(a, b) + out;
  return V(Math.cos(b) * Math.cos(a) * r, Math.sin(b) * r, Math.cos(b) * Math.sin(a) * r);
};
const patch = (a0, a1, b0, b1, n, m, out = 0, uv = true) => sheet(
  Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => onHead(lerp(a0, a1, i / n), lerp(typeof b0 === 'function' ? b0(lerp(a0, a1, i / n)) : b0, typeof b1 === 'function' ? b1(lerp(a0, a1, i / n)) : b1, j / m), out))),
  { uv: uv ? (p, i, j) => [i, j] : null },
);

function helmet(M) {
  const g = new THREE.Group();
  g.name = 'Helmet';
  const full = (a, b) => [0.5 - a / TAU, (b + 1.05) / (1.05 + Math.PI / 2)];
  const rows = [];
  const [n, m] = [72, 44];
  for (let i = 0; i <= n; i++) rows.push(Array.from({ length: m + 1 }, (_, j) => onHead(-Math.PI + (TAU * i) / n, lerp(-1.05, Math.PI / 2 - 0.0001, j / m))));
  const skin = sheet(rows, { uv: (p, i, j) => full(-Math.PI + TAU * i, lerp(-1.05, Math.PI / 2, j)) });
  g.add(mesh(skin, M.helmet, 'HelmetShell'));
  // the narrow window, its glass and the strip above
  const lo = (a) => -0.2 + 0.045 * Math.cos(a * 1.35);
  const hi = (a) => 0.215 + 0.02 * Math.cos(a * 1.35);
  g.add(mesh(patch(-1.24, 1.24, lo, hi, 48, 12, 0.0028), M.visor, 'Visor'));
  g.add(mesh(patch(-1.26, 1.26, (a) => hi(a) - 0.075, (a) => hi(a) + 0.02, 48, 5, 0.0042), M.visorStrip, 'VisorStrip'));
  const seam = [];
  for (const [f, w] of [[lo, -0.018], [hi, 0.018]]) seam.push(patch(-1.29, 1.29, (a) => Math.min(f(a), f(a) + w), (a) => Math.max(f(a), f(a) + w), 48, 2, 0.0015));
  for (const s of [1, -1]) seam.push(place(cyl(0.013, 0.014, 0.008, 24), { r: [Math.PI / 2, 0, 0], p: onHead(s * 1.36, 0.02, -0.001).toArray() }));
  g.add(mesh(merge(seam), M.carbonGloss, 'VisorSeal'));
  // vents on chin and brow, a lip behind
  const vents = [];
  for (const [a, b, w, h] of [[0, -0.66, 0.16, 0.05], [0.42, -0.62, 0.1, 0.04], [-0.42, -0.62, 0.1, 0.04], [0.18, 0.5, 0.09, 0.03], [-0.18, 0.5, 0.09, 0.03]]) vents.push(patch(a - w, a + w, b - h, b + h, 8, 4, 0.0018));
  g.add(mesh(merge(vents), M.inside, 'HelmetVents'));
  const lip = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + lerp(-0.85, 0.85, i / 24);
    const e = Math.cos(lerp(-0.85, 0.85, i / 24) * 1.7);
    lip.push([onHead(a, 0.42, 0.0005), onHead(a, 0.3, 0.004 + 0.016 * Math.max(0, e)), onHead(a, 0.27, 0.004 + 0.015 * Math.max(0, e)), onHead(a, 0.2, 0.0005)]);
  }
  g.add(mesh(sheet(lip), M.carbonGloss, 'HelmetLip'));
  g.add(mesh(place(new THREE.CylinderGeometry(0.095, 0.1, 0.05, 40, 1, true), { p: [-0.004, -0.128, 0], s: [1.12, 1, 1] }), M.inside, 'HelmetEdge'));
  g.position.copy(HEAD);
  return g;
}

export const ELBOW = P(1560, 236, 452); // the right one
const SHOULDER = P(1758, 172, 548);
const GRIP = [0.13, 0.004, 0.004]; // where a hand is, on the wheel
const folds = (t, k, deep = 0.0016) => deep * (Math.sin(t * 31 + 2 * Math.sin(k * 0.9)) * 0.6 + Math.sin(t * 53 + k * 1.7) * 0.4);

export function buildDriver(M) {
  const g = new THREE.Group();
  g.name = 'Driver';
  g.add(helmet(M));
  // neck and the collar that holds the helmet (HANS)
  const body = [];
  body.push(sweep([P(1716, 0, 540), P(1706, 0, 610), P(1696, 0, 660)], () => Array.from({ length: 20 }, (_, k) => [0.066 * Math.cos((k / 20) * TAU), 0.062 * Math.sin((k / 20) * TAU)]), { steps: 8, up: V(1, 0, 0) }));
  g.add(mesh(merge(body), M.suitDark, 'Neck'));
  const hans = [];
  for (const s of [1, -1]) hans.push(sweep([P(1590, s * 70, 545), P(1660, s * 82, 604), P(1725, s * 92, 620), P(1775, s * 80, 612)], () => [[0.008, 0.026], [0.011, 0], [0.008, -0.026], [-0.006, -0.028], [-0.008, 0], [-0.006, 0.028]], { steps: 18, up: V(0, 1, 0) }));
  const back = [];
  for (let i = 0; i <= 20; i++) {
    const a = lerp(-1.15, 1.15, i / 20);
    const [x, y] = [1716 + 98 * Math.cos(a), 104 * Math.sin(a)];
    back.push([P(x, y, 596), P(x + 5, y * 1.02, 650), P(x - 4, y, 700 - 20 * Math.abs(a)), P(x - 9, y * 0.96, 700 - 20 * Math.abs(a)), P(x - 8, y * 0.94, 600)]);
  }
  hans.push(sheet(back, { flip: true }));
  g.add(mesh(merge(hans), M.carbonGloss, 'Hans'));
  // chest and shoulders, as far as one sees into the cockpit
  const chest = [];
  for (const [x, z, w, h] of [[1400, 330, 170, 60], [1480, 372, 178, 100], [1560, 432, 188, 118], [1640, 494, 200, 120], [1710, 538, 212, 104], [1770, 560, 210, 78], [1830, 560, 180, 40]]) {
    chest.push(Array.from({ length: 25 }, (_, k) => {
      const a = lerp(-Math.PI / 2, Math.PI / 2, k / 24);
      const [s, c] = [Math.sin(a), Math.cos(a)];
      return P(x, w * Math.sign(s) * Math.abs(s) ** 0.8, z - 60 + (h + 10 * Math.cos(k * 1.3 + x)) * c ** 0.55 + folds(x / 90, k, 1.4));
    }));
  }
  g.add(mesh(sheet(chest, { flip: true, uv: (p, i, j) => [i, j] }), M.suit, 'Torso'));
  // belts over the shoulders to the buckle
  const belts = [];
  for (const s of [1, -1]) {
    const path = [[1800, 74, 612], [1735, 78, 616], [1660, 70, 596], [1580, 50, 540], [1500, 26, 462], [1450, 8, 414]].map(([x, y, z]) => P(x, s * y, z));
    belts.push(sweep(path, () => [[0.0015, 0.0245], [0.0015, -0.0245], [-0.001, -0.0245], [-0.001, 0.0245]], { steps: 30, up: V(0.5, 1, 0) }));
  }
  g.add(mesh(merge(belts), M.belts, 'Belts'));
  g.add(mesh(place(cyl(0.031, 0.031, 0.014, 28), { p: P(1440, 0, 414).toArray(), r: [0, 0, 0.6] }), M.titanium, 'Buckle'));

  // arms: the upper one rests, the forearm follows the hand on the wheel
  for (const s of [1, -1]) {
    const n = s > 0 ? 'R' : 'L';
    const [a, b] = [SHOULDER, ELBOW].map((p) => V(p.x, p.y, s * p.z));
    const upper = sweep([a.clone().lerp(b, -0.12), a.clone().lerp(b, 0.2), a.clone().lerp(b, 0.6), b], (t) => Array.from({ length: 18 }, (_, k) => {
      const r = lerp(0.066, 0.05, t) + folds(t * 1.2, k);
      return [r * Math.cos((k / 18) * TAU), r * Math.sin((k / 18) * TAU)];
    }), { steps: 26, up: V(0, 1, 0) });
    g.add(mesh(upper, M.suit, 'UpperArm' + n));
    const fore = new THREE.Group();
    fore.name = 'Forearm' + n;
    fore.position.copy(b);
    // along its own z, one metre long: scaled to where the hand is
    const f = sweep([V(0, 0, 0), V(0, 0, 0.35), V(0, 0, 0.7), V(0, 0, 0.93)], (t) => Array.from({ length: 18 }, (_, k) => {
      const r = (t < 0.35 ? lerp(0.05, 0.05, t / 0.35) : lerp(0.05, 0.031, (t - 0.35) / 0.65)) + folds(t * 0.9 + 0.4, k);
      return [r * Math.cos((k / 18) * TAU), r * Math.sin((k / 18) * TAU)];
    }), { steps: 26, up: V(0, 1, 0) });
    fore.add(mesh(merge([f, place(new THREE.SphereGeometry(0.0505, 18, 12), { s: [1, 1, 0.24] })]), M.suit, 'ForearmSleeve'));
    g.add(fore);
  }
  return g;
}

// a gloved hand round a grip, in the wheel's plane; it is drawn for the right one
export function buildHands(M) {
  const out = [];
  const cuffs = [];
  for (const s of [1, -1]) {
    const parts = [];
    // four fingers round the back of the grip, their ends in front
    for (let i = 0; i < 4; i++) {
      const y = 0.036 - i * 0.0205;
      const long = [0.94, 1, 0.97, 0.84][i];
      const pts = [];
      for (let k = 0; k <= 9; k++) {
        const a = lerp(-0.55, -4.3 * long, k / 9);
        pts.push(V(0.13 + 0.0275 * Math.cos(a), y - 0.004 * (k / 9), 0.001 + 0.0305 * Math.sin(a) * 1.02));
      }
      parts.push(sweep(pts, (t) => {
        const r = lerp(0.0112, 0.0092, t) * (1 - 0.06 * Math.cos(t * 19)) * Math.min(1, 0.55 + (1 - t) * 6);
        return Array.from({ length: 10 }, (_, q) => [r * Math.cos((q / 10) * TAU), r * Math.sin((q / 10) * TAU)]);
      }, { steps: 22, up: V(0, 1, 0) }));
    }
    // back of the hand and the thumb over the front
    parts.push(sweep([V(0.136, 0.006, 0.066), V(0.151, 0.006, 0.042), V(0.161, 0.005, 0.012), V(0.157, 0.004, -0.014)], (t) => Array.from({ length: 16 }, (_, q) => [lerp(0.0165, 0.0125, t) * Math.cos((q / 16) * TAU), lerp(0.034, 0.043, t) * Math.sin((q / 16) * TAU)]), { steps: 18, up: V(1, 0, 0) }));
    parts.push(sweep([V(0.142, 0.022, 0.052), V(0.128, 0.041, 0.043), V(0.112, 0.054, 0.034), V(0.096, 0.058, 0.028)], (t) => Array.from({ length: 12 }, (_, q) => [lerp(0.0145, 0.0098, t) * Math.cos((q / 12) * TAU), lerp(0.0145, 0.0105, t) * Math.sin((q / 12) * TAU)]), { steps: 16, up: V(0, 0, 1) }));
    const cuff = sweep([V(0.137, 0.004, 0.056), V(0.128, -0.002, 0.086), V(0.121, -0.007, 0.118)], (t) => Array.from({ length: 18 }, (_, q) => [lerp(0.0265, 0.0345, t) * Math.cos((q / 18) * TAU), lerp(0.031, 0.0355, t) * Math.sin((q / 18) * TAU)]), { steps: 12, up: V(1, 0, 0) });
    const flip = (q) => { if (s > 0) return q; const r = q.clone().scale(-1, 1, 1); const a = r.index.array; for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; r.computeVertexNormals(); return r; };
    out.push(...parts.map(flip));
    cuffs.push(flip(cuff));
  }
  const g = new THREE.Group();
  g.name = 'Hands';
  g.add(mesh(merge(out), M.gloves, 'Gloves'), mesh(merge(cuffs), M.gloveCuff, 'GloveCuffs'));
  return g;
}

const [at, up] = [V(0, 0, 0), V(0, 1, 0)];
const flat = new THREE.Matrix4();
// turn: angle of the steering wheel, clockwise as the driver sees it
export function steerCockpit(root, turn) {
  const parts = (root.userData.cockpit ||= ['SteeringWheel', 'SteeringFace', 'ForearmR', 'ForearmL'].map((n) => root.getObjectByName(n)));
  const [wheel, face, ...arms] = parts;
  if (!face) return;
  face.rotation.z = -turn;
  arms.forEach((arm, i) => {
    const s = i ? -1 : 1;
    if (!arm) return;
    // where the wrist is, in the car's axes
    at.set(s * 0.121, -0.007, 0.118).applyAxisAngle(V(0, 0, 1), -turn).applyMatrix4(flat.compose(wheel.position, wheel.quaternion, V(1, 1, 1)));
    const d = at.sub(arm.position);
    arm.scale.set(1, 1, d.length() + 0.012);
    arm.quaternion.setFromUnitVectors(V(0, 0, 1), d.normalize());
  });
}
export { GRIP, up };
