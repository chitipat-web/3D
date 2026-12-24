// Chassis, engine and exhaust of the Yamaha YZF-R6 (2017 on). Outlines traced
// from the calibrated studio photos of both sides, depths triangulated with
// the three-quarter views.
import * as THREE from 'three';
import { V, mesh, both, slab, bolt, socket, cover, canister, weld, footpeg, heelGuard, axleBlocks, rod, tube, rbox, cyl, place, merge, mirrorZ, sweep, rrect, latheZ, loft, lerp } from './sport-parts.js';
import { buildRadiator } from './engine.js';
import { buildR6Yoke } from './r6-cockpit.js';
import { buildFrontEnd } from './chassis.js';
import { hoseRuns } from './brakes.js';
import { FA, forkAt, PIVOT, steerAt, S_LOWER_CLAMP, S_UPPER_CLAMP, CRANK } from './layout.js';

export const R6_WHEEL = {
  front: Array.from({ length: 5 }, (_, k) => [0.32 + (k * 2 * Math.PI) / 5, 0.32 + (k * 2 * Math.PI) / 5]),
  rear: Array.from({ length: 5 }, (_, k) => [0.95 + (k * 2 * Math.PI) / 5, 0.95 + (k * 2 * Math.PI) / 5]),
  spoke: { hub: 0.0165, rim: 0.0125, root: 0.012, foot: 0.02, valley: 0.005 },
  disc: { R: 0.16, Ri: 0.124, bobbins: 10, lobes: 30, holes: [[0.1535, 0], [0.1425, 0.5], [0.1315, 0]], carrier: 'engineBlack', bars: { spread: 0.314 } },
};

// the casting leans in towards the top
const lean = (x, y) => -0.085 * Math.max(0, y - 0.45);

export function buildR6Frame(M) {
  const grp = new THREE.Group();
  grp.name = 'Frame';
  const g = [];
  // pivot casting, from the lower engine mount up to where the spar joins
  const P = [[-0.125, 0.618], [-0.149, 0.601], [-0.167, 0.573], [-0.174, 0.531], [-0.179, 0.482], [-0.179, 0.443], [-0.174, 0.408], [-0.161, 0.375], [-0.154, 0.35], [-0.148, 0.33], [-0.13, 0.322], [-0.112, 0.33], [-0.106, 0.35], [-0.105, 0.378], [-0.103, 0.41], [-0.108, 0.443], [-0.111, 0.473], [-0.105, 0.506], [-0.094, 0.537], [-0.07, 0.565], [-0.04, 0.585], [-0.01, 0.6], [0.02, 0.612], [0.032, 0.67], [0.018, 0.712], [-0.012, 0.698], [-0.067, 0.661], [-0.107, 0.634]];
  g.push(slab(P, 0.118, 0.156, { bevel: 0.009, seg: 4, lean, r: 0.02 }));
  // spar: hollow beam round the engine to the steering head
  const spar = [[-0.045, 0.636, 0.124], [0.02, 0.668, 0.134], [0.1, 0.712, 0.15], [0.19, 0.755, 0.155], [0.28, 0.794, 0.128], [0.345, 0.816, 0.086], [0.395, 0.803, 0.052], [0.43, 0.798, 0.02]];
  g.push(sweep(spar.map((p) => V(p)), (t) => rrect(lerp(0.098, 0.12, Math.min(1, t * 1.4)) - 0.016 * Math.max(0, t - 0.8) / 0.2, lerp(0.04, 0.048, t), 0.013, 4), { steps: 48, up: V(0, 1, 0) }));
  // engine hanger under the spar
  g.push(slab([[0.13, 0.69], [0.27, 0.75], [0.3, 0.72], [0.27, 0.64], [0.235, 0.58], [0.2, 0.575], [0.185, 0.61], [0.165, 0.65]], 0.128, 0.146, { bevel: 0.004, r: 0.014 }));
  g.push(slab([[0.0, 0.64], [0.05, 0.665], [0.095, 0.68], [0.09, 0.65], [0.062, 0.62], [0.045, 0.606], [0.01, 0.604]], 0.124, 0.142, { bevel: 0.005 }));
  const head = [rod(steerAt(S_LOWER_CLAMP + 0.022), steerAt(S_UPPER_CLAMP - 0.012), 0.031, 24), place(rbox(0.05, 0.05, 0.215, 0.01), { p: [-0.1, 0.61, 0] }), place(rbox(0.035, 0.04, 0.24, 0.01), { p: [-0.13, 0.355, 0] })];
  grp.add(mesh(merge([both(merge(g)), ...head]), M.frame, 'MainFrame'));
  // the seam where casting and beam are welded together
  const seam = weld([[-0.002, 0.703, 0.128], [0.007, 0.684, 0.135], [0.016, 0.66, 0.14], [0.024, 0.635, 0.142], [0.028, 0.616, 0.142]], 0.0034);
  grp.add(mesh(both(seam), M.frame, 'FrameWelds'));
  // plugs, pivot nuts, mount bolts
  const plug = [];
  const nut = [];
  const bo = [];
  for (const [x, y, z, r] of [[-0.084, 0.566, 0.1475, 0.0135]]) plug.push(latheZ([[0.0001, 0.0005], [r * 0.72, 0.0005], [r * 0.86, 0.0022], [r, 0.0014], [r, -0.002]].reverse(), 28).translate(x, y, z));
  nut.push(latheZ([[0.012, 0.0035], [0.02, 0.0035], [0.0225, 0.0022], [0.0225, -0.001]].reverse(), 40).translate(PIVOT.x, PIVOT.y, 0.156), place(new THREE.TorusGeometry(0.0118, 0.0042, 10, 6), { p: [PIVOT.x, PIVOT.y, 0.1605] }));
  bo.push(bolt(0.045, 0.648, 0.131, 0.0085, 0.008));
  grp.add(mesh(both(merge(plug)), M.engineBlack, 'FramePlugs'));
  grp.add(mesh(both(merge(nut)), M.alu, 'PivotNuts'));
  grp.add(mesh(both(merge(bo)), M.bolt, 'EngineMountBolts'));
  return grp;
}

const AZ = (x) => lerp(0.13, 0.148, THREE.MathUtils.clamp((-0.2 - x) / 0.5, 0, 1)); // outer face of the arms
export function buildR6Swingarm(M) {
  const grp = new THREE.Group();
  grp.name = 'Swingarm';
  const T = 0.034;
  const L = { lean: (x) => AZ(x), bevel: 0.0065, seg: 4, r: 0.018 };
  // braced arms: a low beam from the pivot to the axle and a triangle on top
  const right = [[-0.11, 0.47], [-0.16, 0.476], [-0.242, 0.513], [-0.301, 0.534], [-0.36, 0.548], [-0.405, 0.559], [-0.424, 0.557], [-0.44, 0.541], [-0.515, 0.489], [-0.592, 0.44], [-0.68, 0.38], [-0.742, 0.345], [-0.748, 0.332, 1], [-0.748, 0.279, 1], [-0.73, 0.268], [-0.694, 0.276], [-0.642, 0.285], [-0.6, 0.303], [-0.551, 0.33], [-0.462, 0.358], [-0.359, 0.367], [-0.256, 0.378], [-0.16, 0.39], [-0.11, 0.4]];
  const left = [[-0.11, 0.47], [-0.183, 0.477], [-0.272, 0.519], [-0.332, 0.54], [-0.369, 0.556], [-0.403, 0.564], [-0.421, 0.553], [-0.519, 0.505], [-0.579, 0.464], [-0.647, 0.408], [-0.7, 0.364], [-0.745, 0.336], [-0.749, 0.282], [-0.694, 0.288], [-0.64, 0.296], [-0.6, 0.318], [-0.527, 0.328], [-0.378, 0.363], [-0.303, 0.374], [-0.183, 0.386], [-0.11, 0.4]];
  const slot = [[-0.664, 0.335], [-0.664, 0.297], [-0.724, 0.293], [-0.724, 0.331]];
  const win = [[-0.27, 0.45], [-0.302, 0.478], [-0.369, 0.518], [-0.407, 0.521], [-0.497, 0.471], [-0.538, 0.442], [-0.543, 0.415], [-0.527, 0.397], [-0.497, 0.399], [-0.377, 0.43], [-0.287, 0.441]];
  const arms = [slab(right, -T, 0, { ...L, holes: [slot] }), mirrorZ(slab(left, -T, 0, { ...L, holes: [win.slice().reverse(), slot] }))];
  // raised field on the brace, and the weld round the axle casting
  arms.push(slab([[-0.508, 0.497], [-0.438, 0.553], [-0.41, 0.548], [-0.437, 0.505], [-0.43, 0.425], [-0.478, 0.437], [-0.489, 0.463], [-0.507, 0.484]], -0.002, 0.0022, { lean: L.lean, bevel: 0.0018, r: 0.007 }));
  arms.push(mirrorZ(slab([[-0.41, 0.552], [-0.36, 0.55], [-0.36, 0.532], [-0.42, 0.531], [-0.52, 0.482], [-0.585, 0.437], [-0.592, 0.45], [-0.52, 0.499]], -0.002, 0.0022, { lean: L.lean, bevel: 0.0018, r: 0.007 })));
  const w = [[-0.688, 0.363], [-0.662, 0.362], [-0.642, 0.345], [-0.636, 0.32], [-0.632, 0.297]];
  arms.push(both(weld(w.map(([x, y]) => [x, y, AZ(x) - 0.0005]), 0.0042)));
  // pivot tube, cross member, linkage lug
  arms.push(place(cyl(0.034, 0.034, 0.21, 28), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, 0] }));
  arms.push(place(rbox(0.09, 0.08, 0.24, 0.016), { p: [-0.235, 0.43, 0], r: [0, 0, -0.12] }), place(rbox(0.05, 0.06, 0.24, 0.014), { p: [-0.33, 0.49, 0], r: [0, 0, -0.35] }));
  grp.add(mesh(merge(arms), M.frame, 'SwingarmBody'));
  axleBlocks(M, grp, 0.145, [0.048, 0.034]);
  // hugger over the tyre
  const rows = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const a = lerp(80, 16, t) * (Math.PI / 180);
    const R = 0.336 + 0.016 * (1 - t) ** 2;
    const wd = lerp(0.03, 0.098, Math.min(1, t * 2.2));
    const drop = lerp(0.02, 0.085, Math.min(1, t * 1.6));
    const P = (r, z) => [-0.6875 + r * Math.cos(a), 0.315 + r * Math.sin(a), z];
    rows.push([[R - drop, -wd], [R - drop * 0.45, -wd * 0.98], [R - 0.012, -wd * 0.8], [R, -wd * 0.4], [R + 0.003, 0], [R, wd * 0.4], [R - 0.012, wd * 0.8], [R - drop * 0.45, wd * 0.98], [R - drop, wd]].map(([r, z]) => P(r, z)));
  }
  const top = slab([[-0.633, 0.667, 1], [-0.566, 0.63], [-0.484, 0.603], [-0.41, 0.585], [-0.36, 0.565], [-0.41, 0.56], [-0.47, 0.57], [-0.535, 0.56], [-0.581, 0.594]], -0.035, 0.035, { bevel: 0.004, r: 0.02 });
  void top;
  const flap = loft([[-0.633, 0.667, 0.028], [-0.566, 0.63, 0.06], [-0.484, 0.602, 0.088], [-0.41, 0.582, 0.1], [-0.34, 0.552, 0.102]].map(([x, y, z]) => [[x + 0.035, y - 0.075, -z], [x + 0.01, y - 0.03, -z], [x, y - 0.004, -z * 0.7], [x, y, 0], [x, y - 0.004, z * 0.7], [x + 0.01, y - 0.03, z], [x + 0.035, y - 0.075, z]]), { su: 3, sv: 4 });
  grp.add(mesh(merge([loft(rows, { su: 2, sv: 2 }), flap]), M.plastic, 'RearHugger'));
  // chain guard behind the brace, and the rubbing strip
  const blade = [];
  for (const [x, y, d] of [[-0.56, 0.476, 0.02], [-0.62, 0.468, 0.03], [-0.7, 0.459, 0.032], [-0.78, 0.45, 0.022], [-0.83, 0.442, 0.006]]) blade.push([[x, y - 0.004, -0.084], [x, y, -0.092], [x, y + 0.002, -0.106], [x, y - 0.002, -0.117], [x, y - d, -0.12]]);
  grp.add(mesh(loft(blade, { su: 2, sv: 3 }), M.plastic, 'ChainGuard'));
  grp.add(mesh(place(rbox(0.24, 0.012, 0.03, 0.004), { p: [-0.27, 0.472, -0.106], r: [0, 0, -0.1] }), M.plastic, 'ChainSlider'));
  // hoses clipped along the right arm to the rear brake
  const hose = [];
  for (const k of [0, 1]) hose.push(tube([[-0.21, 0.57 - 0.01 * k, 0.12], [-0.27, 0.565 - 0.009 * k, 0.118], [-0.33, 0.573 - 0.004 * k, 0.108], [-0.375, 0.6 - 0.004 * k, 0.1], [-0.42, 0.602 - 0.006 * k, 0.104], [-0.47, 0.565 - 0.008 * k, 0.12], [-0.54, 0.505, 0.134 + 0.005 * k], [-0.6, 0.455, 0.142], [-0.645, 0.425 + 0.01 * k, 0.125]].map((p) => V(p)), k ? 0.0032 : 0.0044, 70, 8));
  for (const [x, y, z, a] of [[-0.345, 0.583, 0.106, 0.5], [-0.475, 0.56, 0.121, 0.8], [-0.56, 0.488, 0.138, 0.7]]) hose.push(place(rbox(0.016, 0.022, 0.014, 0.003), { p: [x, y, z], r: [0, 0, a] }));
  grp.add(mesh(merge(hose), M.rubber, 'RearBrakeHose'));
  return { grp };
}

export function buildR6Shock(M) {
  const grp = new THREE.Group();
  grp.name = 'RearShock';
  const top = V(-0.175, 0.66, 0);
  const bot = V(-0.245, 0.36, 0);
  const d = bot.clone().sub(top).normalize();
  const at = (s) => top.clone().addScaledVector(d, s);
  grp.add(mesh(merge([rod(at(0), at(0.13), 0.024, 24), rod(at(0.1), bot, 0.0075, 14)]), M.engineDark, 'ShockBody'));
  const coil = [];
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
  for (let i = 0; i <= 160; i++) coil.push(V(0.034 * Math.cos((i / 24) * 2 * Math.PI), 0.06 + 0.185 * (i / 160), 0.034 * Math.sin((i / 24) * 2 * Math.PI)).applyQuaternion(q).add(top));
  grp.add(mesh(tube(coil, 0.0055, 160, 8), M.engineDark, 'ShockSpring'));
  // reservoir lying across under the seat, its bright cap on the left
  grp.add(mesh(place(cyl(0.024, 0.024, 0.13, 32), { r: [Math.PI / 2, 0, 0], p: [-0.262, 0.6, -0.002] }), M.engineBlack, 'ShockReservoir'));
  grp.add(mesh(mirrorZ(latheZ([[0.0001, 0.069], [0.018, 0.069], [0.0195, 0.0675], [0.0205, 0.069], [0.0235, 0.0675], [0.024, 0.064]].reverse(), 36).translate(-0.262, 0.6, 0)), M.alu, 'ShockReservoirCap'));
  const link = [slab([[-0.235, 0.375], [-0.262, 0.372], [-0.3, 0.34], [-0.29, 0.318], [-0.24, 0.312], [-0.224, 0.345]], -0.03, -0.018, { bevel: 0.002 })];
  link.push(mirrorZ(link[0]), rod(V(-0.245, 0.32, 0.042), V(-0.15, 0.29, 0.042), 0.009, 10), rod(V(-0.245, 0.32, -0.042), V(-0.15, 0.29, -0.042), 0.009, 10));
  grp.add(mesh(merge(link), M.frame, 'Linkage'));
  return grp;
}

export function buildR6Engine(M) {
  const grp = new THREE.Group();
  grp.name = 'Engine';
  const C = { cover: [], bolt: [] };
  const dark = [];
  const silver = [];
  const black = [];
  // cases, sump
  const cases = [[0.247, 0.3], [0.248, 0.37], [0.23, 0.435], [0.2, 0.47], [0.12, 0.49], [0.06, 0.51], [0.02, 0.54], [-0.05, 0.545], [-0.085, 0.51], [-0.1, 0.47], [-0.1, 0.38], [-0.095, 0.315], [-0.04, 0.285], [0.2, 0.28]];
  dark.push(slab(cases, -0.13, 0.138, { bevel: 0.016, seg: 3, r: 0.02 }));
  dark.push(place(rbox(0.19, 0.05, 0.13, 0.014), { p: [0.08, 0.225, 0] }), place(rbox(0.26, 0.07, 0.21, 0.02), { p: [0.09, 0.262, 0] }));
  // bank of cylinders and head, tilted forward
  const tilt = (g, d, f) => g.rotateZ(-Math.PI / 6).translate(CRANK.x + 0.5 * d + 0.866 * f, CRANK.y + 0.866 * d - 0.5 * f, 0);
  silver.push(tilt(rbox(0.08, 0.15, 0.25, 0.012), 0.13, -0.017), tilt(rbox(0.095, 0.085, 0.252, 0.014), 0.245, -0.0225));
  black.push(tilt(rbox(0.094, 0.05, 0.245, 0.018), 0.305, -0.022));
  black.push(slab([[0.27, 0.72], [0.27, 0.8], [0.2, 0.84], [-0.05, 0.86], [-0.1, 0.8], [-0.1, 0.66], [-0.07, 0.6], [0.05, 0.585], [0.17, 0.62]], -0.105, 0.105, { bevel: 0.01 }));
  black.push(place(rbox(0.17, 0.1, 0.2, 0.012), { p: [-0.005, 0.585, 0] }));
  // clutch cover: a big plain dome, its lower half moulded in black, three
  // short fins and the oil filler above
  const face = cover(C, { x: -0.006, y: 0.489, z: 0.142, r: 0.083, depth: 0.043, n: 9, a0: 0.25, boss: 0.3 });
  const fin = (a) => {
    const pts = [];
    for (let i = 0; i <= 5; i++) {
      const r = lerp(0.03, 0.06, i / 5);
      const x = -0.006 + r * Math.cos(a);
      const y = 0.489 + r * Math.sin(a);
      pts.push(V(x, y, face(x, y) + 0.001));
    }
    return sweep(pts, (t) => rrect(lerp(0.004, 0.013, Math.sin(Math.PI * t)), 0.008, 0.002, 2), { steps: 12, up: V(0, 0, 1) });
  };
  for (const a of [2.5, 3.7, 0.95]) C.cover.push(fin(a));
  const fill = [0.0, 0.558];
  const fz = 0.166;
  C.cover.push(latheZ([[0.021, -0.02], [0.021, 0.004], [0.019, 0.008], [0.0001, 0.008]], 32).translate(fill[0], fill[1], fz));
  black.push(latheZ([[0.0175, 0.008], [0.0175, 0.013], [0.0165, 0.0145], [0.0001, 0.0145]], 28).translate(fill[0], fill[1], fz), place(rbox(0.007, 0.03, 0.011, 0.002), { p: [fill[0], fill[1], fz + 0.0175], r: [0, 0, -0.25] }));
  // pickup cover behind the opening of the fairing (right), alternator (left)
  black.push(slab([[0.1, 0.415], [0.05, 0.4], [0.045, 0.375], [0.07, 0.325], [0.125, 0.318], [0.165, 0.375], [0.15, 0.4]], 0.14, 0.198, { bevel: 0.006, r: 0.02 }));
  black.push(latheZ([[0.024, 0.19], [0.024, 0.2], [0.022, 0.2025], [0.0001, 0.2025]], 40).translate(0.098, 0.378, 0), place(rbox(0.022, 0.0035, 0.004, 0.001), { p: [0.098, 0.378, 0.2035], r: [0, 0, -0.1] }));
  for (const [x, y] of [[0.12, 0.404], [0.056, 0.385], [0.079, 0.342], [0.131, 0.335], [0.156, 0.378]]) C.bolt.push(bolt(x, y, 0.198, 0.006, 0.005));
  cover(C, { x: 0.106, y: 0.38, z: 0.135, r: 0.07, depth: 0.066, s: -1, n: 7, a0: 0.5, boss: 0.62 });
  C.cover.push(mirrorZ(latheZ([[0.0001, 0.2015], [0.011, 0.2015], [0.0125, 0.2]].reverse(), 28).translate(0.106, 0.38, 0)));
  // left: sprocket cover, clutch cable arm, water pump, shift shaft
  const L = [];
  L.push(slab([[-0.125, 0.5], [-0.09, 0.515], [-0.04, 0.505], [0.01, 0.47], [0.02, 0.43], [-0.01, 0.4], [-0.07, 0.395], [-0.12, 0.42]], 0.118, 0.136, { bevel: 0.005, r: 0.016 }));
  black.push(...L.map((g) => mirrorZ(g)));
  silver.push(mirrorZ(latheZ([[0.02, 0.13], [0.02, 0.15], [0.017, 0.154], [0.0001, 0.154]], 28).translate(-0.01, 0.512, 0)), mirrorZ(rod(V(-0.03, 0.516, 0.145), V(0.012, 0.545, 0.142), 0.006, 12)));
  for (const [x, y] of [[-0.013, 0.478], [-0.035, 0.538], [-0.1, 0.44], [-0.058, 0.41]]) C.bolt.push(mirrorZ(bolt(x, y, 0.136, 0.006, 0.006)));
  silver.push(place(cyl(0.028, 0.028, 0.12, 24), { r: [Math.PI / 2, 0, 0], p: [-0.045, 0.566, 0.03] }));
  silver.push(mirrorZ(latheZ([[0.034, 0.1], [0.034, 0.135], [0.03, 0.142], [0.0001, 0.142]], 32).translate(0.02, 0.3, 0)));
  black.push(place(cyl(0.033, 0.033, 0.075, 28), { r: [0, 0, -1.1], p: [0.23, 0.29, 0.04] }));
  // wiring and hoses that show round the covers
  const hose = [tube([[0.02, 0.33, -0.14], [0.05, 0.36, -0.152], [0.1, 0.45, -0.15], [0.2, 0.52, -0.14], [0.3, 0.56, -0.13]].map((p) => V(p)), 0.012, 40, 10), tube([[-0.05, 0.42, 0.15], [-0.055, 0.45, 0.158], [-0.03, 0.42, 0.175], [-0.045, 0.39, 0.165], [-0.06, 0.36, 0.14]].map((p) => V(p)), 0.004, 30, 8), tube([[0.06, 0.6, 0.125], [0.03, 0.59, 0.14], [0.04, 0.55, 0.16], [0.09, 0.52, 0.15]].map((p) => V(p)), 0.0045, 30, 8), tube([[-0.02, 0.545, -0.143], [-0.02, 0.59, -0.15], [0.04, 0.63, -0.13], [0.12, 0.66, -0.11]].map((p) => V(p)), 0.0045, 30, 8)];
  // oil pressure switch in its boot, by the frame
  black.push(rod(V(-0.036, 0.437, 0.178), V(-0.052, 0.41, 0.182), 0.0085, 14), rod(V(-0.018, 0.45, 0.176), V(-0.036, 0.437, 0.178), 0.006, 12));
  // black boards beside the airbox close the view through the vents; a bright
  // coolant pipe crosses the left one
  const board = [slab([[-0.02, 0.62], [0.1, 0.55], [0.3, 0.5], [0.43, 0.62], [0.5, 0.72], [0.42, 0.8], [0.2, 0.8], [0.02, 0.72]], 0.108, 0.112, { bevel: 0.0005 })];
  black.push(both(board[0]));
  const pipe = [[0.36, 0.664, -0.138], [0.292, 0.65, -0.146], [0.235, 0.627, -0.149], [0.19, 0.604, -0.146], [0.168, 0.59, -0.14]].map((p) => V(p));
  silver.push(sweep(pipe, (t) => { const r = (0.0185 + 0.003 * t) * (t > 0.86 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.86) / 0.14) ** 2)) : 1); return Array.from({ length: 24 }, (_, i) => [r * Math.cos((i / 24) * 2 * Math.PI), r * Math.sin((i / 24) * 2 * Math.PI)]); }, { steps: 40, up: V(0, 0, 1) }));
  for (const f of [0.02, 0.14]) { const c = pipe[1].clone().lerp(pipe[2], f); black.push(rod(c, c.clone().add(V(0.007, 0.0026, 0)), 0.0205, 28)); }
  grp.add(mesh(merge(dark), M.engineDark, 'Crankcase'));
  grp.add(mesh(merge(silver), M.engine, 'CylinderBlock'));
  grp.add(mesh(merge(C.cover), M.engineCover, 'EngineCovers'));
  grp.add(mesh(merge(black), M.engineBlack, 'EngineBlack'));
  grp.add(mesh(merge(C.bolt), M.bolt, 'EngineBolts'));
  grp.add(mesh(merge(hose), M.hose, 'EngineHoses'));
  const rad = buildRadiator(M);
  rad.position.set(-0.012, 0.012, 0);
  rad.scale.z = 0.9;
  grp.add(rad);
  return grp;
}

export function buildR6Exhaust(M) {
  const grp = new THREE.Group();
  grp.name = 'Exhaust';
  const pipes = [];
  [-0.105, -0.035, 0.035, 0.105].forEach((z, k) => {
    const f = [0.018, 0.006, -0.006, -0.018][k];
    pipes.push(tube([[0.236, 0.55, z], [0.27, 0.52, z], [0.285, 0.46, z], [0.288, 0.39, z * 0.96], [0.3 + f, 0.32, z * 0.9], [0.296 + f, 0.26, z * 0.8], [0.27 + f, 0.215, z * 0.7], [0.22, 0.185, z * 0.5], [0.13, 0.172, z * 0.3], [0.08, 0.172, z * 0.24]].map((p) => V(p)), 0.0178, 60, 14));
  });
  grp.add(mesh(merge(pipes), M.exhaustHot, 'Headers'));
  const box = (x, w, t, b) => [[x, t, 0], [x, t - 0.006, w * 0.75], [x, (t + b) / 2, w], [x, b + 0.008, w * 0.8], [x, b, 0], [x, b + 0.008, -w * 0.8], [x, (t + b) / 2, -w], [x, t - 0.006, -w * 0.75]];
  grp.add(mesh(loft([box(0.12, 0.035, 0.195, 0.158), box(0.06, 0.042, 0.2, 0.15), box(0.02, 0.055, 0.21, 0.143), box(-0.03, 0.066, 0.225, 0.139), box(-0.12, 0.07, 0.24, 0.142), box(-0.24, 0.074, 0.245, 0.15), box(-0.3, 0.07, 0.25, 0.165), box(-0.322, 0.05, 0.24, 0.185)], { closed: true, su: 4, sv: 3 }), M.chamber, 'PreChamber'));
  // up to the silencer behind its guard
  const pipe = tube([[-0.2, 0.2, 0.06], [-0.25, 0.225, 0.095], [-0.29, 0.27, 0.115], [-0.34, 0.31, 0.135]].map((p) => V(p)), 0.028, 24, 18);
  grp.add(mesh(pipe, M.exhaustHot, 'LinkPipe'));
  // silencer: a short can with rounded-trapezoid section, splayed outwards
  const A = [-0.316, 0.304, 0.124];
  const B = [-0.636, 0.427, 0.234];
  const ax = V(B).sub(V(A)).normalize();
  const up = V(0, 1, 0).addScaledVector(ax, -ax.y).normalize();
  const ac = new THREE.Vector3().crossVectors(up, ax).normalize();
  if (ac.z < 0) ac.negate();
  const F = { across: ac, up };
  const at = (t, du = 0, da = 0) => V(A).lerp(V(B), t).addScaledVector(up, du).addScaledVector(ac, da).toArray();
  grp.add(mesh(canister([[at(-0.02), 0.052, 0.057, 0.55], [at(0.1), 0.053, 0.0585, 0.55], [at(0.6), 0.054, 0.0595, 0.55], [at(0.88), 0.054, 0.0595, 0.55]], F), M.can || M.brushed, 'Silencer'));
  // cast end cap, cut off slanting: it reaches back further below and inside,
  // so that the outlet looks up and out
  const cut = (g, from, len) => {
    const p = g.attributes.position;
    const o = V(at(from));
    const q = V();
    const e = V();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      e.copy(q).sub(o);
      const s = THREE.MathUtils.clamp(e.dot(ax) / len, 0, 1);
      q.addScaledVector(ax, -s * (0.34 * e.dot(up) + 0.62 * e.dot(ac)));
      p.setXYZ(i, q.x, q.y, q.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const ring = [[at(0.875), 0.0555, 0.061, 0.55], [at(0.9), 0.0558, 0.0613, 0.55], [at(0.98), 0.0552, 0.0606, 0.55], [at(1.07), 0.0535, 0.0585, 0.52], [at(1.082), 0.0515, 0.0565, 0.5], [at(1.085), 0.048, 0.053, 0.48], [at(1.079), 0.0385, 0.0425, 0.3], [at(1.072), 0.0335, 0.037, 0.1], [at(1.05), 0.032, 0.035, 0], [at(0.95), 0.0315, 0.0335, 0]];
  grp.add(mesh(cut(canister(ring, F), 0.9, 0.045), M.titanCap || M.alu, 'SilencerCap'));
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), ax);
  grp.add(mesh(latheZ([[0.0265, -0.12], [0.0265, 0], [0.028, 0.0015], [0.0295, 0], [0.0295, -0.12]].reverse(), 40).applyQuaternion(turn).translate(...at(1.035)), M.exhaustTip, 'SilencerTip'));
  grp.add(mesh(latheZ([[0.034, 0], [0.0001, 0]], 30).applyQuaternion(turn).translate(...at(0.93)), M.ventDark, 'SilencerBore'));
  // black guard over its front, tapering in to the frame
  grp.add(mesh(canister([[[-0.165, 0.262, 0.098], 0.022, 0.034, 0.4], [[-0.19, 0.265, 0.103], 0.038, 0.044, 0.45], [[-0.235, 0.276, 0.111], 0.048, 0.055, 0.5], [[-0.285, 0.292, 0.118], 0.0535, 0.0605, 0.55], [at(0.04), 0.056, 0.0625, 0.55], [at(0.055), 0.0545, 0.061, 0.55]], F), M.exhaust, 'HeatGuards'));
  const bolts = [];
  const put = (t, du, da, r) => {
    const n = ac.clone();
    const g = bolt(0, 0, 0, r, 0.004).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n));
    return g.translate(...at(t, du, da));
  };
  bolts.push(put(0.92, 0.031, 0.0535, 0.0042), put(0.955, -0.03, 0.054, 0.0042), put(0.0, 0.037, 0.0525, 0.0045), put(-0.02, -0.04, 0.0505, 0.0045), put(-0.235, -0.002, 0.0478, 0.0085));
  grp.add(mesh(merge(bolts), M.bolt, 'HeatGuardBolts'));
  // hanger to the footrest plate
  grp.add(mesh(merge([place(cyl(0.019, 0.019, 0.026, 28), { r: [Math.PI / 2, 0, 0], p: [-0.37, 0.41, 0.153] }), slab([[-0.39, 0.42], [-0.35, 0.43], [-0.33, 0.39], [-0.345, 0.355], [-0.385, 0.37]], 0.138, 0.146, { bevel: 0.002 })]), M.frame, 'SilencerHanger'));
  grp.add(mesh(bolt(-0.37, 0.41, 0.166, 0.0115, 0.007), M.bolt, 'SilencerHangerBolt'));
  return grp;
}

export function buildR6FootControls(M) {
  const grp = new THREE.Group();
  grp.name = 'FootControls';
  const [alu, dark, hang, steel, guard, black, cup, fluid] = [[], [], [], [], [], [], [], []];
  // forged hangers: two arms from the frame to the footrest
  const H = [[-0.176, 0.484], [-0.203, 0.488], [-0.3, 0.428], [-0.333, 0.417], [-0.338, 0.395], [-0.318, 0.385], [-0.19, 0.382], [-0.174, 0.39], [-0.174, 0.41], [-0.2, 0.415], [-0.254, 0.41], [-0.262, 0.423], [-0.194, 0.462], [-0.176, 0.466]];
  hang.push(both(slab(H, 0.148, 0.16, { bevel: 0.003, r: 0.007 })));
  for (const [x, y] of [[-0.193, 0.472], [-0.185, 0.398]]) {
    const b = bolt(x, y, 0.16, 0.0095, 0.0075);
    steel.push(both(b));
    dark.push(both(socket(x, y, 0.16, 0.0095, 0.0075)));
  }
  for (const s of [1, -1]) footpeg(steel, dark, [-0.322, 0.404, 0.164], [-0.331, 0.41, 0.252], s);
  // guards screwed to the swing arm's brace
  const G = [[-0.404, 0.524], [-0.381, 0.527], [-0.3, 0.497], [-0.288, 0.483], [-0.31, 0.453], [-0.343, 0.442], [-0.36, 0.453]];
  const slots = [];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 4; r++) {
    const x = -0.39 + r * 0.014 + c * 0.0275;
    const y = 0.5155 - r * 0.0175 - c * 0.0075;
    if (x < -0.302 && !(c === 0 && r === 3)) slots.push([x, y, 0.0095, 0.55, 0.0028]);
  }
  guard.push(both(heelGuard(G, 0.142, 0.147, slots)));
  for (const [x, y] of [[-0.386, 0.523], [-0.315, 0.462]]) dark.push(both(place(cyl(0.0042, 0.0042, 0.012, 12), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.138] })));
  // brake pedal, master cylinder and its reservoir (right)
  alu.push(sweep([[-0.327, 0.404, 0.172], [-0.29, 0.399, 0.176], [-0.24, 0.378, 0.179], [-0.2, 0.355, 0.18], [-0.182, 0.348, 0.18]].map((p) => V(p)), (t) => rrect(0.0065, lerp(0.019, 0.013, t), 0.0025, 3), { steps: 26, up: V(0, 0, 1) }));
  alu.push(place(rbox(0.034, 0.011, 0.034, 0.003), { p: [-0.19, 0.353, 0.196], r: [0, 0, -0.4] }), place(cyl(0.013, 0.013, 0.012, 24), { r: [Math.PI / 2, 0, 0], p: [-0.327, 0.404, 0.174] }));
  steel.push(rod(V(-0.332, 0.415, 0.166), V(-0.307, 0.435, 0.168), 0.0048, 12), place(cyl(0.0078, 0.0078, 0.009, 6), { r: [0, 0, -0.9], p: [-0.319, 0.4255, 0.167] }));
  alu.push(rod(V(-0.306, 0.436, 0.168), V(-0.228, 0.497, 0.168), 0.0105, 20), rod(V(-0.299, 0.4415, 0.168), V(-0.262, 0.47, 0.168), 0.0135, 20), place(rbox(0.022, 0.024, 0.02, 0.005), { p: [-0.224, 0.499, 0.168], r: [0, 0, 0.6] }), slab([[-0.275, 0.45], [-0.225, 0.47], [-0.215, 0.455], [-0.265, 0.42], [-0.28, 0.43]], 0.158, 0.165, { bevel: 0.0015 }));
  for (const [x, y] of [[-0.266, 0.432], [-0.226, 0.459]]) steel.push(bolt(x, y, 0.166, 0.0078, 0.006));
  cup.push(place(rbox(0.037, 0.044, 0.029, 0.005), { p: [-0.224, 0.577, 0.12] }));
  fluid.push(place(rbox(0.0385, 0.028, 0.0305, 0.005), { p: [-0.224, 0.571, 0.12] }), place(cyl(0.008, 0.009, 0.012, 14), { p: [-0.224, 0.552, 0.12] }));
  for (let i = 0; i < 24; i++) black.push(place(rbox(0.002, 0.009, 0.003, 0.0006), { p: [-0.224 + 0.0215 * Math.cos((i / 12) * Math.PI), 0.603, 0.12 + 0.0215 * Math.sin((i / 12) * Math.PI)], r: [0, (-i / 12) * Math.PI, 0] }));
  black.push(latheZ([[0.0001, 0], [0.0215, 0], [0.0215, 0.011], [0.02, 0.013], [0.0001, 0.013]].reverse(), 40).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, 1, 0))).translate(-0.224, 0.5975, 0.12));
  black.push(tube([[-0.224, 0.555, 0.12], [-0.224, 0.535, 0.13], [-0.232, 0.515, 0.155], [-0.245, 0.497, 0.168]].map((p) => V(p)), 0.0062, 20, 10), slab([[-0.2, 0.575], [-0.175, 0.585], [-0.17, 0.605], [-0.2, 0.6]], 0.112, 0.118, { bevel: 0.001 }));
  steel.push(bolt(-0.196, 0.579, 0.122, 0.006, 0.005));
  // gear lever with its linkage, side stand (left)
  const Lz = -0.165;
  alu.push(sweep([[-0.196, 0.336, Lz - 0.003], [-0.15, 0.318, Lz], [-0.085, 0.29, Lz], [-0.033, 0.28, Lz + 0.002]].map((p) => V(p)), (t) => rrect(0.0065, lerp(0.013, 0.012, t), 0.0025, 3), { steps: 22, up: V(0, 0, 1) }));
  alu.push(place(cyl(0.0125, 0.0125, 0.014, 24), { r: [Math.PI / 2, 0, 0], p: [-0.085, 0.29, Lz] }));
  black.push(rod(V(-0.196, 0.336, Lz - 0.004), V(-0.197, 0.337, Lz - 0.042), 0.0092, 18));
  for (let i = 0; i < 5; i++) black.push(new THREE.TorusGeometry(0.0092, 0.0014, 5, 18).translate(-0.1965, 0.3365, Lz - 0.012 - i * 0.0062));
  steel.push(mirrorZ(bolt(-0.085, 0.29, 0.172, 0.009, 0.006)), rod(V(-0.033, 0.28, Lz + 0.006), V(-0.02, 0.33, -0.15), 0.0045, 10), place(new THREE.SphereGeometry(0.0085, 14, 10), { p: [-0.033, 0.28, Lz + 0.004] }));
  black.push(slab([[-0.05, 0.31], [-0.09, 0.318], [-0.14, 0.3], [-0.16, 0.265], [-0.12, 0.243], [-0.07, 0.262]], -0.15, -0.132, { bevel: 0.003 }));
  black.push(sweep([[-0.124, 0.27, -0.158], [-0.2, 0.268, -0.166], [-0.3, 0.282, -0.178], [-0.36, 0.294, -0.186]].map((p) => V(p)), (t) => rrect(lerp(0.024, 0.015, t), 0.013, 0.005, 3), { steps: 18, up: V(0, 1, 0) }), slab([[-0.345, 0.282], [-0.378, 0.304], [-0.372, 0.311], [-0.34, 0.295]], -0.205, -0.17, { bevel: 0.002 }));
  black.push(rod(V(-0.165, 0.292, -0.163), V(-0.24, 0.292, -0.17), 0.0095, 14));
  steel.push(mirrorZ(bolt(-0.124, 0.268, 0.165, 0.0115, 0.008)), mirrorZ(bolt(-0.056, 0.275, 0.15, 0.007, 0.006)), mirrorZ(bolt(-0.079, 0.266, 0.15, 0.006, 0.006)));
  grp.add(mesh(merge(alu), M.alu, 'Rearsets'));
  grp.add(mesh(merge(steel), M.bolt, 'FootrestSteel'));
  grp.add(mesh(merge(dark), M.engineDark, 'FootrestSockets'));
  grp.add(mesh(merge(hang), M.frame, 'RearsetHangers'));
  grp.add(mesh(merge(guard), M.magnesium || M.frame, 'HeelGuards'));
  grp.add(mesh(merge(black), M.engineBlack, 'SideStand'));
  grp.add(mesh(merge(cup), M.fluidCup, 'RearReservoir'));
  grp.add(mesh(merge(fluid), M.brakeFluid, 'RearBrakeFluid'));
  return grp;
}

// ------------------------------------------------------- front fork, brakes
// traced from the close-up of the right side; its scale about the axle
const P = (u, v) => [0.6875 + (u - 2235) / 3950, 0.3 - (v - 592) / 3950];
const O = (pts) => pts.map(([u, v, c]) => [...P(u, v), c]);

function forkBottomR6() {
  const g = [
    slab(O([[1855, 325], [1990, 305], [2075, 420], [2150, 540], [2120, 625], [2020, 615], [1965, 655], [1880, 770], [1800, 765], [1790, 650], [1858, 570], [1868, 480], [1850, 400]]), 0.089, 0.113, { bevel: 0.007, seg: 4, r: 0.012 }),
    // rib along the bracket's back edge
    slab(O([[1868, 345], [1905, 345], [1925, 480], [1905, 585], [1850, 680], [1835, 755], [1800, 750], [1800, 655], [1868, 575], [1880, 480]]), 0.108, 0.118, { bevel: 0.003, seg: 3, r: 0.008 }),
    // bosses that the calliper bolts run through
    rod(V(...P(1655, 262), 0.1), V(...P(1960, 318), 0.102), 0.0092, 20), rod(V(...P(1770, 283), 0.1005), V(...P(1812, 291), 0.101), 0.0108, 20),
    rod(V(...P(1530, 706), 0.1), V(...P(1850, 742), 0.102), 0.0112, 20), rod(V(...P(1715, 726), 0.101), V(...P(1760, 731), 0.1015), 0.0126, 20),
    // axle clamp with its split lug
    latheZ([[0.0001, 0.082], [0.0265, 0.082], [0.0265, 0.126], [0.0252, 0.1285], [0.0165, 0.1285], [0.0155, 0.1265], [0.0001, 0.122]].reverse(), 44).translate(FA.x, FA.y, 0),
    slab(O([[2140, 640], [2160, 690], [2205, 752], [2262, 742], [2262, 640]]), 0.09, 0.121, { bevel: 0.004, r: 0.006 }),
    slab(O([[2270, 640], [2270, 738], [2325, 718], [2362, 684], [2338, 600]]), 0.09, 0.121, { bevel: 0.004, r: 0.006 }),
  ];
  const b = [0.097, 0.114].map((z) => rod(V(...P(2215, 735), z), V(...P(2385, 668), z), 0.0036, 12));
  for (const z of [0.097, 0.114]) b.push(rod(V(...P(2355, 680), z), V(...P(2382, 669), z), 0.0062, 14));
  return { body: merge(g), bolts: merge(b) };
}

export const buildR6Fork = (M) => buildFrontEnd(M, { bottom: forkBottomR6, sunk: true, yoke: buildR6Yoke });

export function buildR6FrontBrakes(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontCalipers';
  const axis = 0.068;
  const half = [
    slab(O([[1600, 215], [1552, 262], [1545, 310], [1590, 345], [1575, 400], [1597, 455], [1590, 505], [1560, 565], [1585, 640], [1528, 690], [1530, 735], [1620, 745], [1690, 722], [1745, 655], [1735, 600], [1768, 540], [1745, 480], [1792, 420], [1782, 345], [1745, 290], [1690, 238]]), 0.0755, 0.094, { bevel: 0.005, seg: 3, r: 0.01 }),
  ];
  for (const [u, v, r] of [[1687, 411, 0.0232], [1653, 571, 0.0205]]) half.push(latheZ([[0.0001, 0.08], [r, 0.08], [r, 0.1035], [r - 0.002, 0.1065], [r - 0.005, 0.1072], [0.0001, 0.1072]].reverse(), 40).translate(...P(u, v), 0));
  half.push(slab(O([[1600, 440], [1745, 440], [1735, 540], [1590, 540]]), 0.09, 0.1035, { bevel: 0.004, r: 0.01 }));
  half.push(latheZ([[0.0001, 0.085], [0.009, 0.085], [0.009, 0.104], [0.0001, 0.104]].reverse(), 24).translate(...P(1622, 315), 0));
  const body = [...half, ...half.map((g) => mirrorZ(g).translate(0, 0, 2 * axis))];
  body.push(slab(O([[1560, 250], [1545, 720], [1610, 735], [1600, 480], [1610, 250]]), 0.044, 0.092, { bevel: 0.004 }));
  // piston caps with their star recess
  const caps = [];
  const star = [];
  for (const [u, v, r] of [[1687, 411, 0.0186], [1653, 571, 0.0158]]) {
    caps.push(latheZ([[0.0001, 0.1105], [r - 0.0035, 0.1105], [r - 0.001, 0.1098], [r, 0.1085], [r, 0.106]].reverse(), 44).translate(...P(u, v), 0));
    const pts = [];
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * 2 * Math.PI;
      const q = r * (0.42 + 0.1 * Math.cos(6 * a));
      pts.push([P(u, v)[0] + q * Math.cos(a), P(u, v)[1] + q * Math.sin(a)]);
    }
    star.push(slab(pts, 0.1098, 0.1108, { bevel: 0, r: 0.0001 }));
  }
  const pads = [];
  for (const z of [0.0745, 0.0605]) pads.push(slab(O([[1700, 330], [1800, 380], [1800, 560], [1740, 650], [1690, 600], [1690, 400]]), z - 0.0025, z + 0.0025, { bevel: 0.0005 }));
  const bolts = [bolt(...P(1778, 522), 0.1, 0.0082, 0.009), bolt(...P(1622, 315), 0.104, 0.0085, 0.007)];
  const dark = [socket(...P(1778, 522), 0.1, 0.0082, 0.009), socket(...P(1622, 315), 0.104, 0.0085, 0.007)];
  const steel = [bolt(...P(1955, 222), 0.112, 0.0075, 0.007), bolt(...P(1685, 145), 0.116, 0.0068, 0.006), rod(V(...P(1520, 700), 0.1), V(...P(1500, 697), 0.1), 0.0062, 6)];
  grp.add(mesh(both(merge(body)), M.engineBlack, 'Caliper'));
  grp.add(mesh(both(merge(caps)), M.alu, 'CaliperPistonCaps'));
  grp.add(mesh(both(merge(star)), M.aluDark, 'CaliperPistonStars'));
  grp.add(mesh(both(merge(pads)), M.brakePad, 'BrakePads'));
  grp.add(mesh(both(merge(bolts)), M.engineBlack, 'CaliperBolts'));
  grp.add(mesh(both(merge(dark)), M.ventDark, 'CaliperBoltSockets'));
  grp.add(mesh(both(merge(steel)), M.bolt, 'CaliperSteel'));
  // hoses up behind the fork, and the reflectors on their brackets
  const hoses = [];
  const arms = [];
  const refl = [];
  const back = [];
  for (const s of [-1, 1]) {
    const { line, lead } = hoseRuns(s);
    const a = V(0.532, 0.372, s * 0.108);
    hoses.push(tube([a, V(0.526, 0.392, s * 0.108), V(0.521, 0.43, s * 0.106), V(0.515, 0.48, s * 0.106), ...line.slice(2)], 0.0044, 60, 8), tube([V(0.63, 0.33, s * 0.116), V(0.585, 0.385, s * 0.118), V(0.533, 0.42, s * 0.113), V(0.523, 0.48, s * 0.112), ...lead.slice(3)], 0.0026, 50, 6));
    for (let i = 0; i < 5; i++) hoses.push(new THREE.SphereGeometry(0.0062, 10, 8).scale(1, 0.6, 1).translate(0.5235 - i * 0.0005, 0.405 + i * 0.0065, s * 0.107));
  }
  const R = [[0.5275, 0.4955], [0.5535, 0.505], [0.582, 0.4335], [0.5555, 0.423]];
  refl.push(slab(R, 0.1185, 0.1235, { bevel: 0.0008, seg: 2, r: 0.003 }));
  back.push(slab(R.map(([x, y]) => [0.5548 + (x - 0.5548) * 1.13, 0.4643 + (y - 0.4643) * 1.06]), 0.1145, 0.1212, { bevel: 0.0012, r: 0.004 }));
  arms.push(slab(O([[1650, 120], [1700, 170], [1880, 175], [1940, 260], [1985, 235], [1900, 130], [1720, 115], [1690, 60], [1640, 70]]), 0.11, 0.1145, { bevel: 0.0008, r: 0.006 }));
  grp.add(mesh(merge(hoses), M.rubber, 'BrakeHoses'));
  grp.add(mesh(both(merge([...arms, ...back])), M.plastic, 'HoseClips'));
  grp.add(mesh(both(merge(refl)), M.amberReflector || M.signalAmber || M.plastic, 'ForkReflectors'));
  return grp;
}
