// Left side of the engine: alternator cover, sprocket cover, coolant hoses,
// the round cover behind them and the gear-change shaft. Every part sits on
// points triangulated from the left side and rear 3/4 studio photos. Built
// for z > 0 and mirrored at the end.
import * as THREE from 'three';
import { castSlab } from './castings.js';
import { cyl, extrude, latheZ, merge, mirrorZ, place, rbox, rod, shape, tube } from './geom.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const FACE = [Math.PI / 2, 0, 0]; // cylinder axis along z
const disc = (x, y, z, r, h, seg = 28, r2 = r) => place(cyl(r2, r, h, seg), { r: FACE, p: [x, y, z] });

export function buildEngineLeft(M, mesh) {
  const cover = [];
  const dark = [];
  const black = [];
  const silver = [];
  const bolts = [];
  const hoses = [];
  const clamps = [];

  // ---- alternator cover: a domed cap with a raised keyhole pad whose neck
  // (the cable outlet) runs up to the rim
  const A = { x: 0.1078, y: 0.4182, r: 0.0655, z: 0.15 };
  const cap = latheZ([
    [A.r, 0], [A.r, 0.034], [A.r * 0.985, 0.0385], [A.r * 0.95, 0.0415], [A.r * 0.88, 0.0445], [A.r * 0.75, 0.0485], [A.r * 0.55, 0.0525], [A.r * 0.3, 0.055], [0.0001, 0.056],
  ], 72);
  cap.translate(A.x, A.y, A.z);
  cover.push(cap);
  const pad = [];
  const pc = [0.1079, 0.4113];
  const pr = 0.0305;
  // clockwise round the pad from the neck's front edge to its rear edge
  for (let i = 0; i <= 26; i++) {
    const e = 0.76 - (i / 26) * 4.97;
    pad.push([pc[0] + pr * Math.cos(e), pc[1] + pr * Math.sin(e)]);
  }
  const key = [...pad, [0.1035, 0.4475], [0.1125, 0.4655], [0.1185, 0.4805], [0.1395, 0.4735], [0.1372, 0.4665], [0.1345, 0.45]];
  const kg = extrude(shape(key), 0.02, 0.0016, 2, 4);
  const kp = kg.attributes.position;
  kg.computeBoundingBox();
  const top = kg.boundingBox.max.z;
  for (let i = 0; i < kp.count; i++) {
    const y = kp.getY(i);
    kp.setZ(i, kp.getZ(i) - top + 0.2105 - (y - 0.411) * 0.13);
  }
  kg.computeVertexNormals();
  cover.push(kg);
  // cast flange round it with its bolts on scalloped bosses
  dark.push(disc(A.x, A.y, 0.164, 0.0685, 0.028, 64));
  for (const [x, y] of [[0.1093, 0.4872], [0.0648, 0.4712], [0.0385, 0.432], [0.0581, 0.3635], [0.105, 0.3465], [0.1538, 0.3645], [0.1762, 0.4423], [0.1538, 0.4725]]) {
    dark.push(disc(x, y, 0.166, 0.0088, 0.03, 20));
    bolts.push(disc(x, y, 0.1835, 0.0058, 0.005, 24), disc(x, y, 0.1865, 0.0046, 0.004, 6));
  }

  // ---- sprocket cover: a broad smooth casting with a raised band that
  // turns back on itself, leaving a shallow dish towards the frame
  dark.push(castSlab([
    [-0.016, 0.485], [-0.03, 0.505], [-0.054, 0.511], [-0.085, 0.507], [-0.13, 0.498, 1], [-0.13, 0.325, 1], [-0.085, 0.32], [-0.053, 0.326], [-0.034, 0.345], [-0.026, 0.385], [-0.02, 0.44],
  ], 1, (x, y) => 0.147 + 0.006 * THREE.MathUtils.smoothstep(-x, 0.02, 0.07) - 0.004 * THREE.MathUtils.smoothstep(y, 0.47, 0.5), 0.03, 0.006));
  dark.push(castSlab([
    [-0.13, 0.4745, 1], [-0.09, 0.4665], [-0.056, 0.4535], [-0.036, 0.436], [-0.026, 0.4215], [-0.034, 0.4065], [-0.05, 0.394], [-0.085, 0.384], [-0.13, 0.374, 1],
    [-0.13, 0.4, 1], [-0.1, 0.4035], [-0.068, 0.4085], [-0.049, 0.4225], [-0.066, 0.4405], [-0.1, 0.4485], [-0.13, 0.4525, 1],
  ], 1, 0.159, 0.014, 0.0035));
  for (const [x, y] of [[-0.044, 0.498], [-0.045, 0.337]]) bolts.push(disc(x, y, 0.1535, 0.0062, 0.005, 24), disc(x, y, 0.157, 0.0048, 0.004, 6));

  // ---- hoses: the thick one from the radiator, over the alternator cover
  // through a joint with clamps and down to the water pump; the second one
  // close behind it; a branch up to the head
  const main = [[0.3, 0.468, 0.118], [0.255, 0.477, 0.142], [0.209, 0.489, 0.172], [0.163, 0.506, 0.196], [0.1187, 0.5144, 0.206], [0.08, 0.5125, 0.204], [0.052, 0.497, 0.197], [0.029, 0.468, 0.187], [0.01, 0.427, 0.179], [0.0052, 0.385, 0.1713], [0.002, 0.33, 0.163], [0, 0.28, 0.15]].map((p) => v3(...p));
  hoses.push(tube(main, 0.0142, 90, 18));
  const second = [[0.062, 0.57, 0.12], [0.046, 0.532, 0.142], [0.024, 0.495, 0.152], [0.002, 0.455, 0.152], [-0.0135, 0.414, 0.15], [-0.018, 0.369, 0.148], [-0.019, 0.325, 0.142], [-0.02, 0.275, 0.13]].map((p) => v3(...p));
  hoses.push(tube(second, 0.0122, 70, 16));
  hoses.push(tube([v3(0.0995, 0.512, 0.204), v3(0.0945, 0.538, 0.2), v3(0.078, 0.575, 0.183), v3(0.06, 0.61, 0.155)], 0.0128, 30, 16));
  // stiffer joint between the clamps
  black.push(tube([v3(0.119, 0.5144, 0.206), v3(0.099, 0.5146, 0.206), v3(0.08, 0.5125, 0.204)], 0.0158, 12, 18));
  // clamps: a flat band with a screw block
  const clamp = (curve, t, r, turn) => {
    const c = new THREE.CatmullRomCurve3(curve);
    const p = c.getPointAt(t);
    const d = c.getTangentAt(t);
    const band = new THREE.CylinderGeometry(r, r, 0.0075, 32, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d);
    clamps.push(band.applyQuaternion(q).translate(p.x, p.y, p.z));
    const n = v3(0, 0, 1).addScaledVector(d, -d.z).normalize().applyAxisAngle(d, turn);
    const s = p.clone().addScaledVector(n, r + 0.0015);
    const side = d.clone().cross(n);
    clamps.push(rod(s.clone().addScaledVector(side, -0.0065), s.clone().addScaledVector(side, 0.0065), 0.0036, 14));
  };
  const frac = (curve, x, y) => {
    const c = new THREE.CatmullRomCurve3(curve);
    let best = [9, 0];
    for (let i = 0; i <= 300; i++) {
      const p = c.getPointAt(i / 300);
      best = [Math.min(best[0], Math.hypot(p.x - x, p.y - y)), Math.hypot(p.x - x, p.y - y) < best[0] ? i / 300 : best[1]];
    }
    return best[1];
  };
  clamp(main, frac(main, 0.1187, 0.5144), 0.0166, 0.9);
  clamp(main, frac(main, 0.08, 0.5125), 0.0166, -0.9);
  clamp(main, frac(main, 0.0052, 0.3847), 0.0153, 0.9);
  clamp(second, frac(second, -0.017, 0.378), 0.0133, 0.5);
  clamp([v3(0.0995, 0.512, 0.204), v3(0.0945, 0.538, 0.2), v3(0.078, 0.575, 0.183)], 0.45, 0.0139, 0.6);
  // thin breather and wiring in front of the round cover
  hoses.push(
    tube([v3(0.02, 0.605, 0.14), v3(0.024, 0.58, 0.162), v3(0.027, 0.553, 0.17), v3(0.018, 0.515, 0.171), v3(0.006, 0.482, 0.17), v3(-0.004, 0.455, 0.166)], 0.0034, 40, 8),
    tube([v3(0.046, 0.6, 0.15), v3(0.054, 0.572, 0.17), v3(0.06, 0.55, 0.18), v3(0.054, 0.525, 0.186), v3(0.042, 0.505, 0.184)], 0.0034, 34, 8),
    tube([v3(0.0515, 0.4666, 0.17), v3(0.036, 0.436, 0.172), v3(0.029, 0.404, 0.17), v3(0.036, 0.365, 0.166), v3(0.044, 0.34, 0.158)], 0.0044, 34, 8),
  );

  // ---- round black cover high up behind the hoses, turned inside a ring
  const B = [0.0202, 0.5283];
  const drum = latheZ([[0.036, -0.06], [0.036, 0.086], [0.0345, 0.0895], [0.031, 0.0905], [0.0295, 0.0885], [0.0275, 0.0885], [0.025, 0.0915], [0.012, 0.0945], [0.0001, 0.095]], 48);
  drum.translate(B[0], B[1], 0);
  black.push(drum);
  for (const e of [0.35, 2.5, 4.6]) bolts.push(disc(B[0] + 0.0375 * Math.cos(e), B[1] + 0.0375 * Math.sin(e), 0.086, 0.0042, 0.008, 6));
  // bright castings of the throttle bodies beside and above it
  silver.push(extrude(shape([[-0.038, 0.539], [-0.06, 0.538], [-0.088, 0.531], [-0.089, 0.509], [-0.06, 0.505], [-0.032, 0.497], [-0.026, 0.515]]), 0.05, 0.003, 2, 4).translate(0, 0, 0.066));
  silver.push(extrude(shape([[0.05, 0.572], [0.03, 0.579], [-0.01, 0.574], [-0.038, 0.56], [-0.044, 0.535], [-0.03, 0.53], [-0.018, 0.545], [0.0, 0.562], [0.03, 0.567]]), 0.03, 0.003, 2, 4).translate(0, 0, 0.066));
  silver.push(place(new THREE.TorusGeometry(0.0112, 0.0022, 10, 32), { p: [-0.0745, 0.5475, 0.1] }));
  black.push(disc(-0.0745, 0.5475, 0.08, 0.0104, 0.04, 28));
  bolts.push(disc(-0.046, 0.5525, 0.094, 0.0048, 0.01, 6), disc(-0.034, 0.532, 0.098, 0.0046, 0.008, 6));
  // coolant outlet on the head
  silver.push(rod(v3(0.128, 0.53, 0.15), v3(0.118, 0.565, 0.145), 0.0125, 20), rod(v3(0.145, 0.527, 0.155), v3(0.185, 0.512, 0.15), 0.0085, 16));

  // ---- gear-change shaft with its clamped arm, under the sprocket cover
  silver.push(place(rbox(0.017, 0.021, 0.013, 0.003), { p: [-0.0575, 0.331, 0.148], r: [0, 0, 0.12] }), place(rbox(0.014, 0.012, 0.011, 0.003), { p: [-0.042, 0.314, 0.146], r: [0, 0, -0.6] }));
  silver.push(disc(-0.0575, 0.331, 0.156, 0.0052, 0.004, 20));
  bolts.push(disc(-0.039, 0.336, 0.15, 0.0042, 0.006, 6), disc(-0.043, 0.323, 0.152, 0.0042, 0.006, 6));

  const grp = new THREE.Group();
  grp.name = 'EngineLeft';
  const add = (list, m, name) => grp.add(mesh(mirrorZ(merge(list)), m, name));
  add(cover, M.engineCover, 'AlternatorCover');
  add(dark, M.engineDark, 'SprocketCover');
  add(black, M.engineBlack, 'EngineLeftBlack');
  add(silver, M.engineCover, 'EngineLeftCastings');
  add(bolts, M.bolt, 'EngineLeftBolts');
  add(hoses, M.hose, 'CoolantHosesLeft');
  add(clamps, M.alu, 'HoseClamps');
  return grp;
}
