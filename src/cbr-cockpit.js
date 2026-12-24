// Cockpit of the CBR600RR: the colour screen in its housing, the upper yoke
// with the blue Showa fork caps, the white reservoir of the front brake
// (press close-ups of the dash and of both switch boxes, side photo).
import * as THREE from 'three';
import { extrude, rbox, shape, rrect, sweep, tube } from './geom.js';
import { V, mesh, merge, rod, cyl, place, round } from './sport-parts.js';
import { SD, PF, OFFSET, FORK_Z, S_UPPER_CLAMP, S_FORK_TOP, forkAt, steerAt } from './layout.js';
import { createCBRGauge, gaugeFace, CBR_BOX } from './sport-gauge.js';

const DEG = Math.PI / 180;
const K = 0.054; // metres per unit of the dash (half the width of its screen)

export function buildCBRInstruments(M) {
  const grp = new THREE.Group();
  grp.name = 'Instruments';
  const inner = new THREE.Group();
  const k = (pts) => pts.map(([x, y, c]) => [x * K, y * K, c]);
  const outer = [[-1.56, 0.42], [-1.43, 0.82], [-1.2, 1.14], [-0.95, 1.27], [-0.37, 1.34], [0.82, 1.29], [1.12, 1.1], [1.36, 0.8], [1.5, 0.56], [1.5, -0.52], [1.38, -0.78], [1.12, -0.82], [0.96, -0.7], [-0.96, -0.7], [-1.12, -0.82], [-1.38, -0.78], [-1.55, -0.48]];
  const lens = [[-1.44, 0.42], [-1.32, 0.76], [-1.1, 1.0], [-0.86, 1.08], [-0.52, 1.1], [1.03, 1.1], [1.22, 0.8], [1.37, 0.54], [1.37, -0.48], [1.27, -0.645], [-1.27, -0.645], [-1.43, -0.42]];
  const black = [extrude(shape(round(k(outer), 0.006)), 0.03, 0.005, 3, 2).translate(0, 0, -0.0175)];
  black.push(extrude(shape(round(k(outer), 0.006), [round(k(lens), 0.004)]), 0.0058, 0.0016, 2, 2).translate(0, 0, -0.0005));
  // hood along the top, thicker towards the rider
  black.push(extrude(shape(round(k([[-1.32, 0.93], [-1.17, 1.17], [-0.95, 1.29], [-0.37, 1.36], [0.82, 1.31], [1.13, 1.12], [1.05, 1.07], [0.8, 1.17], [-0.4, 1.2], [-0.88, 1.13], [-1.12, 1.02]]), 0.004)), 0.0125, 0.0028, 3, 2).translate(0, 0, 0.0035));
  const gauge = createCBRGauge();
  M.gauge = gauge;
  const face = gaugeFace(gauge, CBR_BOX, new THREE.ShapeGeometry(shape(round(k(lens), 0.004))).translate(0, 0, 0.0006), K);
  if (gauge) {
    gauge.needle.scale.setScalar(K);
    gauge.needle.position.z = 0.0009;
    inner.add(gauge.needle);
  }
  // rubber bushes and the stay that carries the housing
  black.push(place(rbox(0.09, 0.036, 0.024, 0.006), { p: [0, -0.012, -0.036] }), place(cyl(0.011, 0.011, 0.03, 20), { r: [Math.PI / 2, 0, 0], p: [-0.062, -0.026, -0.04] }), place(cyl(0.011, 0.011, 0.03, 20), { r: [Math.PI / 2, 0, 0], p: [0.062, -0.026, -0.04] }));
  inner.add(mesh(merge(black), M.plastic, 'GaugeHousing'), face);
  inner.rotation.y = -Math.PI / 2; // +z -> -x, +x -> +z
  grp.add(inner);
  grp.position.set(0.5636, 0.932, 0);
  grp.rotation.z = -30 * DEG;
  return grp;
}

function capPrint() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e6edf6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 800 30px Kanit, Arial, sans-serif';
  g.fillText('SHOWA', 128, 84);
  g.font = '500 22px Kanit, Arial, sans-serif';
  for (const [s, x, y] of [['TEN', 84, 166], ['COM', 172, 166], ['H ·· S', 128, 190]]) g.fillText(s, x, y);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildCBRYoke(M, grp) {
  const basis = new THREE.Matrix4().makeBasis(PF, new THREE.Vector3(0, 0, -1), SD);
  const put = (g, sAx) => {
    const c = steerAt(sAx);
    return g.applyMatrix4(basis).translate(c.x, c.y, 0);
  };
  // plate: two rings, a cast bridge that runs forward to the ignition lock
  const right = [];
  for (let i = 0; i <= 16; i++) {
    const a = (-78 + (244 * i) / 16) * DEG;
    right.push([OFFSET + 0.0355 * Math.cos(a), FORK_Z + 0.0355 * Math.sin(a)]);
  }
  const half = [[0.082, 0], [0.081, 0.02], [0.066, 0.0335], [0.052, 0.05], ...right, [-0.014, 0.064], [-0.027, 0.034]];
  const outline = [...half, [-0.032, 0], ...half.slice(1).reverse().map(([u, v]) => [u, -v])];
  const ring = (u, v, r, n = 44) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((i / n) * 2 * Math.PI), v + r * Math.sin((i / n) * 2 * Math.PI)]);
  const pocket = [[0.05, 0.052], [0.022, 0.066], [-0.004, 0.05], [0.004, 0.034], [0.03, 0.036]];
  const plate = [extrude(shape(outline, [ring(OFFSET, FORK_Z, 0.0262), ring(OFFSET, -FORK_Z, 0.0262)]), 0.018, 0.0032, 3, 6)];
  grp.add(mesh(put(merge(plate), S_UPPER_CLAMP), M.yokeBlack, 'UpperTripleClamp'));
  const turn = (prof, n = 40) => new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n).rotateX(Math.PI / 2);
  // pockets cast into the plate, pinch bolts beside the fork tubes
  const dips = [];
  for (const s of [1, -1]) dips.push(new THREE.ShapeGeometry(shape(round(pocket.map(([u, v]) => [u, v * s]), 0.006))).translate(0, 0, 0.0092));
  const bolts = [];
  for (const s of [1, -1]) bolts.push(put(place(cyl(0.0062, 0.0062, 0.012, 20), { r: [0, 0, Math.PI / 2], p: [-0.004, s * 0.116, 0] }), S_UPPER_CLAMP));
  grp.add(mesh(put(merge(dips), S_UPPER_CLAMP), M.engineBlack, 'YokePockets'));
  grp.add(mesh(merge([
    put(merge([turn([[0.0215, 0], [0.0215, 0.004], [0.02, 0.0052], [0.019, 0.0052]], 6).translate(0, 0, 0.009), turn([[0.019, 0.004], [0.0186, 0.0072], [0.0165, 0.0082], [0.0112, 0.0082], [0.0106, 0.007], [0.0104, -0.004]]).translate(0, 0, 0.009)]), S_UPPER_CLAMP),
    ...bolts,
  ]), M.alu, 'StemNut'));
  grp.add(mesh(put(turn([[0.0001, 0.001], [0.0106, 0.001]]).translate(0, 0, 0.009), S_UPPER_CLAMP), M.ventDark, 'YokeBolts'));
  // fork tubes stand proud, ringed, under blue hexagon caps
  const black = [];
  const blue = [];
  const silver = [];
  const prints = [];
  for (const side of [-1, 1]) {
    const c = forkAt(S_FORK_TOP);
    const onCap = (g, a, b, h) => { // a to the right, b forward
      g.translate(b, -a, h);
      return g.applyMatrix4(basis).translate(c.x, c.y, side * FORK_Z);
    };
    const prof = [[0.0256, -0.02]];
    for (let i = 0; i < 5; i++) prof.push([0.0256, 0.001 + i * 0.0034], [0.0247, 0.0014 + i * 0.0034], [0.0247, 0.0024 + i * 0.0034], [0.0256, 0.0028 + i * 0.0034]);
    prof.push([0.0256, 0.0175], [0.0001, 0.0175]);
    black.push(onCap(turn(prof, 48), 0, 0, 0));
    const hex = Array.from({ length: 6 }, (_, i) => [0.0288 * Math.cos((i / 6) * 2 * Math.PI + 0.3), 0.0288 * Math.sin((i / 6) * 2 * Math.PI + 0.3)]);
    // the corners of the hexagon are turned off: hexagon and cone in one
    const g = extrude(shape(round(hex, 0.004)), 0.0082, 0.0016, 2, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getY(i));
      if (r > 0.0262) p.setXY(i, (p.getX(i) * 0.0262) / r, (p.getY(i) * 0.0262) / r);
    }
    g.computeVertexNormals();
    blue.push(onCap(g, 0, 0, 0.0212), onCap(turn([[0.0001, 0.0012], [0.0185, 0.0012], [0.02, 0.0004], [0.0205, -0.001]], 48), 0, 0, 0.0255));
    for (const s of [-1, 1]) silver.push(onCap(turn([[0.0001, 0.0012], [0.0034, 0.0012], [0.0038, 0.0008], [0.0038, 0]], 24), s * 0.0078, -0.001, 0.0268));
    prints.push(onCap(new THREE.PlaneGeometry(0.036, 0.036).rotateZ(-Math.PI / 2), 0, 0, 0.0271));
  }
  grp.add(mesh(merge(black), M.engineBlack, 'ForkCapNuts'));
  grp.add(mesh(merge(blue), M.blueAnodised, 'ForkCaps'));
  grp.add(mesh(merge(silver), M.alu, 'ForkPreloadPins'));
  const tex = capPrint();
  if (tex) {
    const o = mesh(merge(prints), new THREE.MeshStandardMaterial({ name: 'capPrint', map: tex, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), 'ForkCapPrint');
    o.castShadow = false;
    grp.add(o);
  }
}

// fluid reservoir of the front brake: a white box on a bright bracket
export function buildCBRReservoir(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontReservoir';
  const box = (w, d, r) => rrect(w, d, r, 5);
  const Z = 0.121;
  const level = (rows) => sweep(rows.map(([x, y]) => V(x, y, Z)), (t) => { const q = rows[Math.min(rows.length - 1, Math.round(t * (rows.length - 1)))]; return box(q[2], q[3], q[4]); }, { steps: rows.length - 1, up: V(1, 0, 0), spline: false });
  const cup = level([[0.4055, 0.9795, 0.038, 0.034, 0.009], [0.4055, 0.981, 0.0405, 0.037, 0.0095], [0.405, 0.997, 0.0415, 0.038, 0.0095], [0.4045, 1.0165, 0.0425, 0.039, 0.0095]]);
  const lid = level([[0.4045, 1.0155, 0.048, 0.044, 0.01], [0.4045, 1.0175, 0.051, 0.0465, 0.011], [0.4045, 1.031, 0.051, 0.0465, 0.011], [0.4045, 1.0335, 0.0475, 0.043, 0.01], [0.4045, 1.0341, 0.036, 0.032, 0.008]]);
  const grooves = [];
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) grooves.push(rbox(0.0018, 0.0125, 0.0012, 0.0004).translate(0.4045 - 0.018 + i * 0.0045, 1.0245, Z + s * 0.0234));
  const bracket = [sweep([[0.401, 0.938, 0.128], [0.4015, 0.956, 0.133], [0.418, 0.966, 0.136], [0.4195, 0.982, 0.142], [0.4195, 1.004, 0.1425]].map((p) => V(p)), () => rrect(0.017, 0.0028, 0.0012, 3), { steps: 30, up: V(1, 0, 0) })];
  const rubber = [place(cyl(0.0098, 0.0098, 0.0175, 26), { r: [Math.PI / 2, 0, 0], p: [0.4195, 0.989, 0.148] }), place(cyl(0.0115, 0.0115, 0.003, 26), { r: [Math.PI / 2, 0, 0], p: [0.4195, 0.989, 0.141] }), place(cyl(0.0115, 0.0115, 0.003, 26), { r: [Math.PI / 2, 0, 0], p: [0.4195, 0.989, 0.1555] })];
  rubber.push(tube([[0.407, 0.984, Z], [0.409, 0.971, 0.127], [0.421, 0.969, 0.138], [0.44, 0.9725, 0.15], [0.455, 0.968, 0.156], [0.4605, 0.957, 0.158], [0.4585, 0.94, 0.158]].map((p) => V(p)), 0.0062, 50, 12), rod(V(0.459, 0.952, 0.158), V(0.458, 0.936, 0.158), 0.0083, 18));
  const steel = [place(cyl(0.0058, 0.0058, 0.0045, 6), { r: [Math.PI / 2, 0, 0], p: [0.4195, 0.989, 0.158] }), place(cyl(0.0062, 0.0062, 0.005, 20), { r: [Math.PI / 2, 0, 0], p: [0.4015, 0.951, 0.136] })];
  grp.add(mesh(cup, M.fluidWhite, 'ReservoirCup'), mesh(merge([lid, ...grooves]), M.engineBlack, 'ReservoirLid'), mesh(merge(bracket), M.silver, 'ReservoirStay'), mesh(merge(rubber), M.rubber, 'ReservoirHose'), mesh(merge(steel), M.bolt, 'ReservoirBolts'));
  return grp;
}
