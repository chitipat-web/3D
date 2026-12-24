// Cockpit of the YZF-R6: the dash, the black upper yoke with the KYB fork caps
// (outlines traced from the press photo taken over the tank).
import * as THREE from 'three';
import { merge, shape, extrude, rbox } from './geom.js';
import { SD, PF, OFFSET, FORK_Z, S_UPPER_CLAMP, S_FORK_TOP, forkAt, steerAt } from './layout.js';
import { createR6Gauge, gaugeFace, R6_BOX } from './sport-gauge.js';

const DEG = Math.PI / 180;
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
const R = 0.0465; // metres per unit of the dash (radius of the tachometer face)

export function buildR6Instruments(M) {
  const grp = new THREE.Group();
  grp.name = 'Instruments';
  const inner = new THREE.Group();
  const k = (pts) => pts.map(([x, y]) => [x * R, y * R]);
  const ring = (cx, cy, r, n = 56) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
  const arc = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((a0 + ((a1 - a0) * i) / n) * DEG), r * Math.sin((a0 + ((a1 - a0) * i) / n) * DEG)]);
  const at = (g, x, y, z = 0) => g.translate(x * R, y * R, z);
  // tub behind everything
  const tub = [...arc(1.22, 92, 268, 26), [0.6, -1.24], [1.78, -1.22], [2.42, -0.2], [2.4, 1.1], [2.24, 1.27], [0.92, 1.56], [0.6, 1.62], [0.3, 1.6]];
  const black = [extrude(shape(k(tub)), 0.036, 0.004, 3, 2).translate(0, 0, -0.0235)];
  // wing frame round lamps and LCD, sloping hood along its top
  const wing = [...arc(1.1, -52, 56, 16), [0.92, 1.53], [2.22, 1.25], [2.38, 1.08], [2.4, -0.18], [1.76, -1.2], [0.72, -1.22]];
  const lcd = [...arc(1.135, -44, 50, 16), [0.96, 1.3], [2.12, 1.09], [2.23, 0.98], [2.25, -0.12], [1.67, -1.06], [0.84, -1.06]];
  black.push(extrude(shape(k(wing), [k(lcd)]), 0.0068, 0.0016, 2, 2).translate(0, 0, 0.0034));
  const hood = [...arc(1.12, 146, 92, 12).reverse()];
  black.push(extrude(shape(k([...arc(1.36, 92, 148, 14), ...hood.reverse()])), 0.012, 0.0028, 3, 2).translate(0, 0, 0.004));
  black.push(extrude(shape(k([[0.86, 1.56], [2.25, 1.27], [2.44, 1.08], [2.36, 1.02], [2.2, 1.15], [0.86, 1.41]])), 0.0125, 0.0024, 3, 2).translate(0, 0, 0.0055));
  // shift light in its turned pod
  const pod = (prof, n = 48) => at(new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r * R, z)), n).rotateX(Math.PI / 2), 0.47, 1.29);
  black.push(pod([[0.0001, -0.02], [0.42, -0.02], [0.46, -0.008], [0.455, 0.006], [0.41, 0.0105], [0.37, 0.0112], [0.345, 0.0098], [0.33, 0.0115], [0.3, 0.012], [0.235, 0.009], [0.2, 0.0062], [0.2, 0.0005]]));
  // knurled ring round the tachometer
  const turned = (prof) => new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r * R, z)), 96).rotateX(Math.PI / 2);
  black.push(turned([[1.0, 0.0006], [1.004, 0.006], [1.012, 0.0072]]), turned([[1.075, 0.0072], [1.095, 0.0055], [1.1, -0.002]]));
  const kn = [];
  const n = 150;
  for (let i = 0; i < n; i++) kn.push([(1.0935 + (i % 2 ? 0 : 0.006)) * Math.cos((i / n) * 2 * Math.PI), (1.0935 + (i % 2 ? 0 : 0.006)) * Math.sin((i / n) * 2 * Math.PI)]);
  const knurl = [extrude(shape(k(kn), [k(ring(0, 0, 1.01, 90))]), 0.0066, 0.0004, 1, 1).translate(0, 0, 0.0036)];
  // SELECT / RESET keys on the left
  const keys = [];
  for (const [y0, y1, s] of [[0.02, 0.44, 1], [-0.4, -0.82, -1]]) {
    keys.push(at(rbox(0.5 * R, Math.abs(y1 - y0) * R, 0.009, 0.0022).rotateZ(-s * 0.32), -1.42, (y0 + y1) / 2 + 0.03 * s, 0.002));
    keys.push(at(rbox(0.28 * R, 0.2 * R, 0.006, 0.002).rotateZ(-s * 0.32), -1.42, (y0 + y1) / 2 + 0.03 * s, 0.0072));
  }
  black.push(extrude(shape(k([[-0.98, 0.62], [-1.5, 0.48], [-1.86, -0.1], [-1.8, -0.5], [-1.3, -0.98], [-0.86, -0.88]])), 0.012, 0.0026, 3, 2).translate(0, 0, -0.0055));
  const gauge = createR6Gauge();
  M.gauge = gauge;
  const sheet = (pts, z, holes = []) => new THREE.ShapeGeometry(shape(k(pts), holes)).translate(0, 0, z);
  const plates = [sheet(ring(0, 0, 1.0, 80), 0.0012), sheet([...arc(1.08, -52, 58, 16), [0.9, 1.36], [2.2, 1.14], [2.3, 1.0], [2.32, -0.14], [1.7, -1.12], [0.7, -1.12]], 0.0006), sheet(ring(0.47, 1.29, 0.205, 40), 0.0055), sheet([[-1.62, -0.02], [-1.19, 0.005], [-1.17, -0.115], [-1.6, -0.14]], 0.0033), sheet([[-1.62, -0.265], [-1.19, -0.24], [-1.17, -0.36], [-1.6, -0.385]], 0.0033)];
  const face = gaugeFace(gauge, R6_BOX, merge(plates), R);
  if (gauge) {
    gauge.needle.scale.setScalar(R);
    gauge.needle.position.z = 0.0042;
    inner.add(gauge.needle);
  }
  black.push(new THREE.CylinderGeometry(0.15 * R, 0.165 * R, 0.0042, 36).rotateX(Math.PI / 2).translate(0, 0, 0.0033));
  inner.add(mesh(merge(black), M.plastic, 'GaugeHousing'), face, mesh(merge([...knurl, ...keys]), M.engineBlack, 'GaugeFrames'));
  inner.rotation.y = -Math.PI / 2; // +z -> -x, +x -> +z
  grp.add(inner);
  grp.position.set(0.578, 0.936, -0.03);
  grp.rotation.z = -40 * DEG;
  return grp;
}

function capPrint() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#dcdcda';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 21px Kanit, Arial, sans-serif';
  for (const [s, x, y] of [['PRELOAD', 128, 72], ['TEN', 172, 96], ['COMP', 98, 188], ['H ··· S', 146, 194]]) g.fillText(s, x, y);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// upper yoke, stem nut and fork caps; the photo looks down the steering axis
export function buildR6Yoke(M, grp) {
  const s = (2 * FORK_Z) / 640;
  const P = ([x, y]) => { // -> forward, right
    const [a, b] = [x - 776, y - 620];
    return [OFFSET + (-0.289 * a - 0.957 * b) * s, (0.958 * a - 0.289 * b) * s];
  };
  const basis = new THREE.Matrix4().makeBasis(PF, new THREE.Vector3(0, 0, -1), SD);
  const put = (g, sAx) => {
    const c = steerAt(sAx);
    return g.applyMatrix4(basis).translate(c.x, c.y, 0);
  };
  const flip = ([u, v]) => [u, -v]; // (the plate is drawn with z to the left)
  const outline = [[384, 712], [395, 668], [428, 638], [470, 628], [540, 630], [588, 622], [590, 565], [603, 522], [640, 504], [680, 514], [700, 545], [713, 585], [745, 608], [800, 610], [850, 596], [905, 560], [955, 508], [1000, 470], [1048, 447], [1100, 443], [1148, 464], [1170, 510], [1163, 560], [1130, 598], [1080, 616], [1025, 650], [960, 700], [905, 745], [862, 782], [815, 797], [700, 800], [560, 803], [470, 799], [415, 772], [390, 742]].map(P).map(flip);
  const holes = [[470, 712], [1083, 527]].map(P).map(flip).map(([x, y]) => Array.from({ length: 48 }, (_, i) => [x + 0.0262 * Math.cos((i / 48) * 2 * Math.PI), y + 0.0262 * Math.sin((i / 48) * 2 * Math.PI)]));
  grp.add(mesh(put(extrude(shape(outline, holes), 0.017, 0.0026, 3, 6), S_UPPER_CLAMP), M.yokeBlack, 'UpperTripleClamp'));
  const turn = (prof, n = 40) => new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n).rotateX(Math.PI / 2);
  const spot = (g, p, z) => { const [u, v] = P(p); return put(g.translate(u, -v, z), S_UPPER_CLAMP); };
  // the big polished stem nut: hexagon skirt, turned top, open bore
  const top = 0.0112;
  grp.add(mesh(merge([
    spot(turn([[0.0232, 0], [0.0232, 0.0035], [0.0215, 0.0046], [0.0205, 0.0046]], 6), [802, 706], top),
    spot(turn([[0.0205, 0.0035], [0.0203, 0.0062], [0.0188, 0.0072], [0.0152, 0.0072], [0.0142, 0.0062], [0.0128, 0.006], [0.0118, 0.0052], [0.0074, 0.0052], [0.0072, -0.004]]), [802, 706], top),
  ]), M.alu, 'StemNut'));
  const bore = [spot(turn([[0.0001, -0.003], [0.0075, -0.003]]), [802, 706], top)];
  for (const p of [[604, 722], [973, 609]]) bore.push(spot(turn([[0.0001, 0.0006], [0.0024, 0.0006], [0.0026, 0.0018], [0.0052, 0.0018], [0.0056, 0.0008], [0.0056, 0]], 24), p, top - 0.001));
  // caps: black, a flat with a step on one side, gold adjusters
  const black = [];
  const gold = [];
  const silver = [];
  const prints = [];
  for (const side of [-1, 1]) {
    const c = forkAt(S_FORK_TOP + 0.0078);
    const onCap = (g, a, b, h) => { // a to the right, b forward
      g.translate(b, -a, h);
      return g.applyMatrix4(basis).translate(c.x, c.y, side * FORK_Z);
    };
    black.push(onCap(turn([[0.0001, 0.0038], [0.0232, 0.0038], [0.0246, 0.003], [0.0249, 0.0012], [0.0249, -0.006]], 48), 0, 0, 0));
    const hex = Array.from({ length: 6 }, (_, i) => [0.0212 * Math.cos((i / 6) * 2 * Math.PI + 0.35), 0.0212 * Math.sin((i / 6) * 2 * Math.PI + 0.35)]);
    black.push(onCap(extrude(shape(hex), 0.0016, 0.0006, 2, 2), 0, 0, 0.0044));
    const q = (x, y) => [(0.958 * x - 0.289 * y) * s, (-0.289 * x - 0.957 * y) * s];
    const [p1, p2, p3] = [q(-36, -15), q(6, -10), q(-14, 20)];
    gold.push(onCap(turn([[0.0001, 0.0046], [0.0052, 0.0046], [0.0062, 0.0038], [0.0062, 0]], 6), ...p1, 0.005));
    silver.push(onCap(turn([[0.0001, 0.0075], [0.0024, 0.0075], [0.0031, 0.0068], [0.0031, 0]], 20), ...p1, 0.005));
    for (const p of [p2, p3]) {
      gold.push(onCap(turn([[0.0014, 0.0012], [0.0022, 0.0026], [0.0032, 0.0026], [0.0036, 0.002], [0.0036, 0]], 24), ...p, 0.0052));
      black.push(onCap(turn([[0.0001, 0.0011], [0.0016, 0.0011]], 12), ...p, 0.0052));
    }
    prints.push(onCap(new THREE.PlaneGeometry(0.036, 0.036).rotateZ(-Math.PI / 2), 0, 0, 0.0055));
  }
  grp.add(mesh(merge(black), M.engineBlack, 'ForkCapNuts'));
  grp.add(mesh(merge(gold), M.goldAnodised, 'ForkCaps'));
  grp.add(mesh(merge(silver), M.alu, 'ForkPreloadPins'));
  grp.add(mesh(merge(bore), M.ventDark, 'YokeBolts'));
  const tex = capPrint();
  if (tex) {
    const o = mesh(merge(prints), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), 'ForkCapPrint');
    o.castShadow = false;
    grp.add(o);
  }
}
