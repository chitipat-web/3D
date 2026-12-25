// Chassis, engine and exhaust of the Honda CBR600RR (2021 on). Outlines traced
// from the calibrated photos of both sides (cbr-shapes.js), depths triangulated
// with the three-quarter views.
import * as THREE from 'three';
import { V, mesh, both, slab, bolt, socket, weld, footpeg, heelGuard, axleBlocks, canister, rod, tube, rbox, cyl, place, merge, mirrorZ, sweep, rrect, latheZ, loft, lerp } from './sport-parts.js';
import { buildRadiator } from './engine.js';
import { buildFrontEnd } from './chassis.js';
import { hoseRuns } from './brakes.js';
import { buildCBRYoke } from './cbr-cockpit.js';
import { FA, RA, PIVOT, steerAt, S_LOWER_CLAMP, S_UPPER_CLAMP, CRANK } from './layout.js';
import { SH } from './cbr-shapes.js';

const DEG = Math.PI / 180;
export const CBR_WHEEL = {
  tree: { n: 6, front: 34 * DEG, rear: 26.5 * DEG, fork: 0.112, spread: 17.6 * DEG, stem: 0.0066, arm: 0.0023 },
  abs: { front: [0.045, 0.054, 48, 0.079, 'engineBlack'], rear: [0.05, 0.0615, 50, 0.0885, 'silver'] },
  rearHub: 'silver',
  rearHoles: [[0.1025, 0, 26, 0.0041], [0.0885, 0.5, 26, 0.0041]],
  disc: { R: 0.155, Ri: 0.1185, bobbins: 10, lobes: 30, holes: [[0.1495, 0], [0.1385, 0.5], [0.128, 0]], carrier: 'goldAnodised', bars: { n: 10, spread: 0, w: 0.0088, single: true } },
};
const mv = (pts, dx, dy = 0) => pts.map(([x, y, c]) => [x + dx, y + dy, c]);

export function buildCBRFrame(M) {
  const grp = new THREE.Group();
  grp.name = 'Frame';
  const lean = (x, y) => -0.06 * Math.max(0, y - 0.45);
  const g = [slab(SH.frameR, 0.112, 0.15, { bevel: 0.009, seg: 4, lean, r: 0.02 })];
  // spar: hollow beam under the black covers to the steering head
  const spar = [[-0.09, 0.615, 0.118], [-0.02, 0.645, 0.13], [0.07, 0.7, 0.148], [0.16, 0.745, 0.152], [0.25, 0.78, 0.13], [0.325, 0.8, 0.088], [0.38, 0.795, 0.052], [0.415, 0.79, 0.02]];
  g.push(sweep(spar.map((p) => V(p)), (t) => rrect(lerp(0.075, 0.115, Math.min(1, t * 1.5)) - 0.014 * Math.max(0, t - 0.8) / 0.2, lerp(0.036, 0.046, t), 0.012, 4), { steps: 48, up: V(0, 1, 0) }));
  // engine hanger, ribbed, in front of the casting
  g.push(slab([[0.1, 0.68], [0.24, 0.735], [0.27, 0.7], [0.24, 0.62], [0.205, 0.565], [0.17, 0.565], [0.155, 0.6], [0.135, 0.64]], 0.126, 0.144, { bevel: 0.004, r: 0.014 }));
  for (let i = 0; i < 3; i++) g.push(rod(V(-0.02 + i * 0.018, 0.628 - i * 0.012, 0.139), V(0.06 + i * 0.018, 0.668 - i * 0.012, 0.15), 0.0042, 10));
  const head = [rod(steerAt(S_LOWER_CLAMP + 0.022), steerAt(S_UPPER_CLAMP - 0.012), 0.031, 24), place(rbox(0.05, 0.05, 0.21, 0.01), { p: [-0.07, 0.6, 0] }), place(rbox(0.035, 0.04, 0.22, 0.01), { p: [-0.13, 0.345, 0] })];
  grp.add(mesh(merge([both(merge(g)), ...head]), M.frame, 'MainFrame'));
  // castellated nuts at the engine mount and the swing-arm pivot
  const nuts = [];
  const dark = [];
  for (const [x, y, z, r] of [[-0.1155, 0.5775, 0.142, 0.0155], [PIVOT.x, PIVOT.y, 0.148, 0.0188]]) {
    nuts.push(latheZ([[r * 0.42, 0.0005], [r * 0.42, 0.0022], [r * 0.6, 0.0028], [r * 0.64, 0.005], [r * 0.95, 0.0055], [r, 0.0045], [r, -0.003]].reverse(), 44).translate(x, y, z));
    dark.push(latheZ([[0.0001, 0.0008], [r * 0.43, 0.0008]].reverse(), 6).translate(x, y, z));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI + 0.2; dark.push(place(rbox(r * 0.2, r * 0.13, 0.0016, 0.0003), { p: [x + r * 0.82 * Math.cos(a), y + r * 0.82 * Math.sin(a), z + 0.0052], r: [0, 0, a] })); }
  }
  grp.add(mesh(both(merge(nuts)), M.alu, 'PivotNuts'));
  grp.add(mesh(both(merge(dark)), M.ventDark, 'FramePlugs'));
  // black cover behind the frame, over the exhaust pipe (right)
  const cov = slab(SH.coverR, 0.112, 0.1465, { bevel: 0.008, seg: 4, r: 0.018 });
  grp.add(mesh(cov, M.plastic, 'FrameCover'));
  grp.add(mesh(merge([bolt(...SH.coverBolt[0], 0.1455, 0.0095, 0.004)]), M.engineBlack, 'EngineMountBolts'));
  return grp;
}

export function buildCBRSwingarm(M) {
  const grp = new THREE.Group();
  grp.name = 'Swingarm';
  const T = 0.034;
  const Z = 0.136;
  const L = { bevel: 0.0068, seg: 4, r: 0.018 };
  const arms = [slab(SH.armR, Z - T, Z, { ...L, holes: [SH.armWin, SH.armSlot] }), mirrorZ(slab(SH.armL, Z - T, Z, { ...L, holes: [SH.winL, [[-0.66, 0.334], [-0.66, 0.298], [-0.715, 0.296], [-0.715, 0.332]]] }))];
  // welds round the window, the axle box and the braces
  const ring = [...SH.armWin, SH.armWin[0]].map(([x, y]) => [x, y, Z - 0.002]);
  const c = SH.armWin.reduce((s, q) => [s[0] + q[0] / SH.armWin.length, s[1] + q[1] / SH.armWin.length], [0, 0]);
  arms.push(weld(ring.map(([x, y, z]) => [c[0] + (x - c[0]) * 1.07, c[1] + (y - c[1]) * 1.12, z]), 0.0036), weld(SH.weldR.map(([x, y]) => [x, y, Z - 0.0008]), 0.0042));
  arms.push(mirrorZ(slab(SH.braceL, Z - 0.004, Z + 0.002, { bevel: 0.002, r: 0.008 })));
  // raised field in the middle of the right arm
  arms.push(slab([[-0.31, 0.51], [-0.265, 0.522], [-0.24, 0.5], [-0.232, 0.41], [-0.25, 0.375], [-0.285, 0.37], [-0.29, 0.44]], Z - 0.003, Z + 0.0025, { bevel: 0.0024, r: 0.014 }));
  arms.push(place(cyl(0.034, 0.034, 0.21, 28), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, 0] }));
  arms.push(place(rbox(0.09, 0.08, 0.24, 0.016), { p: [-0.23, 0.425, 0], r: [0, 0, -0.12] }), place(rbox(0.05, 0.06, 0.24, 0.014), { p: [-0.32, 0.48, 0], r: [0, 0, -0.35] }));
  grp.add(mesh(merge(arms), M.frame, 'SwingarmBody'));
  axleBlocks(M, grp, 0.144, [0.043, 0.043], true);
  // dark ground of the slot for the axle
  grp.add(mesh(both(slab(SH.armSlot.map(([x, y]) => [x + (x < -0.67 ? -0.004 : 0.004), y]), 0.108, 0.114, { bevel: 0.0005 })), M.engineBlack, 'AxleSlots'));
  // hugger over the front of the tyre
  const rows = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = lerp(60, 6, t) * DEG;
    const R = 0.332 + 0.028 * Math.sin(Math.PI * Math.min(1, t * 1.3)) ** 2;
    const wd = lerp(0.05, 0.098, Math.min(1, t * 2.4));
    const drop = lerp(0.03, 0.09, Math.min(1, t * 1.8));
    const P = (r, z) => [RA.x + r * Math.cos(a), RA.y + r * Math.sin(a), z];
    rows.push([[R - drop, -wd], [R - drop * 0.45, -wd * 0.98], [R - 0.012, -wd * 0.8], [R, -wd * 0.4], [R + 0.003, 0], [R, wd * 0.4], [R - 0.012, wd * 0.8], [R - drop * 0.45, wd * 0.98], [R - drop, wd]].map(([r, z]) => P(r, z)));
  }
  grp.add(mesh(loft(rows, { su: 2, sv: 2 }), M.plastic, 'RearHugger'));
  // chain guard: a long blade with a flat top, over the upper run
  const G = SH.guardL;
  grp.add(mesh(merge([slab(G, -0.121, -0.117, { bevel: 0.0008, r: 0.004 }), slab([G[0], G[1], G[2], G[3], G[4], [G[3][0], G[3][1] - 0.004], [G[2][0], G[2][1] - 0.004], [G[1][0], G[1][1] - 0.004], [G[0][0], G[0][1] - 0.004]], -0.119, -0.086, { bevel: 0.0008, r: 0.003 })]), M.plastic, 'ChainGuard'));
  grp.add(mesh(place(rbox(0.24, 0.012, 0.03, 0.004), { p: [-0.26, 0.462, -0.106], r: [0, 0, 0.06] }), M.plastic, 'ChainSlider'));
  // hose and sensor lead along the right arm to the rear brake
  const hose = [tube([[-0.2, 0.545, 0.1], [-0.28, 0.548, 0.108], [-0.36, 0.532, 0.118], [-0.42, 0.51, 0.13], [-0.47, 0.482, 0.137], [-0.52, 0.456, 0.136], [-0.57, 0.442, 0.13], [-0.625, 0.435, 0.12]].map((p) => V(p)), 0.0068, 70, 10), tube([[-0.24, 0.56, 0.1], [-0.33, 0.556, 0.112], [-0.4, 0.535, 0.128], [-0.45, 0.5, 0.14], [-0.5, 0.462, 0.142], [-0.56, 0.432, 0.138], [-0.62, 0.42, 0.136], [-0.68, 0.415, 0.13], [-0.722, 0.405, 0.122], [-0.728, 0.38, 0.118], [-0.7, 0.362, 0.116]].map((p) => V(p)), 0.0028, 80, 8)];
  for (const [x, y, z, a] of [[-0.29, 0.55, 0.109, 0.1], [-0.455, 0.492, 0.137, 0.75], [-0.6, 0.436, 0.128, 0.1]]) hose.push(place(rbox(0.016, 0.024, 0.016, 0.003), { p: [x, y, z], r: [0, 0, a] }));
  hose.push(place(cyl(0.0115, 0.0115, 0.016, 20), { r: [Math.PI / 2, 0, 0], p: [-0.698, 0.364, 0.112] }));
  grp.add(mesh(merge(hose), M.rubber, 'RearBrakeHose'));
  return { grp };
}

// floating caliper over the arm, on its bracket
export function buildCBRRearBrake(M) {
  const grp = new THREE.Group();
  grp.name = 'RearCaliper';
  const at = (u, v) => [RA.x + (u - 721) / 1535, RA.y - (v - 1860) / 1535]; // pixels of the side photo
  const O = (pts) => pts.map(([u, v, c]) => [...at(u, v), c]);
  const g = [
    slab(O([[722, 1640], [776, 1642], [800, 1650], [810, 1690], [792, 1730], [752, 1748], [724, 1744], [708, 1700], [712, 1665]]), 0.07, 0.118, { bevel: 0.007, seg: 4, r: 0.014 }),
    latheZ([[0.0001, 0.124], [0.0215, 0.124], [0.0235, 0.122], [0.0245, 0.112]].reverse(), 40).translate(...at(752, 1718), 0),
    rod(V(...at(712, 1684), 0.094), V(...at(712, 1684), 0.116), 0.0092, 20), rod(V(...at(818, 1700), 0.094), V(...at(818, 1700), 0.118), 0.0098, 20), rod(V(...at(724, 1760), 0.1), V(...at(724, 1760), 0.115), 0.0088, 18),
    slab(O([[676, 1790], [688, 1722], [730, 1735], [742, 1772], [716, 1822], [690, 1830]]), 0.1, 0.108, { bevel: 0.002, r: 0.01 }),
  ];
  const copper = [slab(O([[690, 1668], [716, 1660], [722, 1700], [738, 1748], [800, 1736], [822, 1702], [812, 1748], [742, 1776], [712, 1762], [700, 1690]]), 0.09, 0.104, { bevel: 0.003, r: 0.006 })];
  grp.add(mesh(merge(copper), M.caliper, 'RearCaliperBracket'));
  grp.add(mesh(merge(g), M.engineBlack, 'RearCaliperBody'));
  const st = [bolt(...at(706, 1684), 0.115, 0.007, 0.007), bolt(...at(734, 1660), 0.112, 0.0052, 0.007), rod(V(...at(781, 1642), 0.1), V(...at(781, 1664), 0.1), 0.0085, 6), rod(V(...at(781, 1634), 0.1), V(...at(781, 1642), 0.1), 0.0045, 12)];
  grp.add(mesh(merge(st), M.bolt, 'RearCaliperBolts'));
  grp.add(mesh(merge([slab(O([[712, 1700], [724, 1744], [752, 1752], [792, 1738], [812, 1712], [800, 1730], [752, 1762], [716, 1750]]), 0.086, 0.0885, { bevel: 0.0004, r: 0.003 }), slab(O([[712, 1700], [724, 1744], [752, 1752], [792, 1738], [812, 1712], [800, 1730], [752, 1762], [716, 1750]]), 0.0965, 0.099, { bevel: 0.0004, r: 0.003 })]), M.brakePad, 'RearBrakePads'));
  return grp;
}

export function buildCBRShock(M) {
  const grp = new THREE.Group();
  grp.name = 'RearShock';
  const top = V(-0.17, 0.63, 0);
  const bot = V(-0.225, 0.34, 0);
  const d = bot.clone().sub(top).normalize();
  const at = (s) => top.clone().addScaledVector(d, s);
  grp.add(mesh(merge([rod(at(0), at(0.13), 0.024, 24), rod(at(0.1), bot, 0.0075, 14)]), M.engineDark, 'ShockBody'));
  const coil = [];
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
  for (let i = 0; i <= 160; i++) coil.push(V(0.034 * Math.cos((i / 24) * 2 * Math.PI), 0.055 + 0.18 * (i / 160), 0.034 * Math.sin((i / 24) * 2 * Math.PI)).applyQuaternion(q).add(top));
  grp.add(mesh(tube(coil, 0.0055, 160, 8), M.engineDark, 'ShockSpring'));
  // reservoir across the bike behind the frame, its bright cap on the left
  const R = [-0.334, 0.568];
  grp.add(mesh(place(cyl(0.0245, 0.0245, 0.17, 32), { r: [Math.PI / 2, 0, 0], p: [...R, -0.03] }), M.engineBlack, 'ShockReservoir'));
  grp.add(mesh(mirrorZ(latheZ([[0.0001, 0.1225], [0.0185, 0.1225], [0.0205, 0.121], [0.021, 0.115]].reverse(), 36).translate(...R, 0)), M.alu, 'ShockReservoirCap'));
  const link = [slab([[-0.215, 0.355], [-0.242, 0.352], [-0.28, 0.32], [-0.27, 0.298], [-0.22, 0.292], [-0.204, 0.325]], -0.03, -0.018, { bevel: 0.002 })];
  link.push(mirrorZ(link[0]), rod(V(-0.225, 0.3, 0.042), V(-0.13, 0.28, 0.042), 0.009, 10), rod(V(-0.225, 0.3, -0.042), V(-0.13, 0.28, -0.042), 0.009, 10));
  grp.add(mesh(merge(link), M.frame, 'Linkage'));
  return grp;
}

export function buildCBREngine(M) {
  const grp = new THREE.Group();
  grp.name = 'Engine';
  const [covers, bolts, dark, silver, black, bore] = [[], [], [], [], [], []];
  dark.push(slab([[0.225, 0.3], [0.226, 0.37], [0.21, 0.435], [0.18, 0.48], [0.1, 0.52], [0.05, 0.55], [0.0, 0.565], [-0.06, 0.56], [-0.095, 0.52], [-0.105, 0.47], [-0.1, 0.38], [-0.095, 0.315], [-0.04, 0.285], [0.18, 0.28]], -0.128, 0.138, { bevel: 0.016, seg: 3, r: 0.02 }));
  dark.push(place(rbox(0.19, 0.05, 0.13, 0.014), { p: [0.06, 0.225, 0] }), place(rbox(0.26, 0.07, 0.21, 0.02), { p: [0.07, 0.262, 0] }));
  const tilt = (g, d, f) => g.rotateZ(-Math.PI / 6).translate(CRANK.x + 0.5 * d + 0.866 * f, CRANK.y + 0.866 * d - 0.5 * f, 0);
  silver.push(tilt(rbox(0.08, 0.15, 0.25, 0.012), 0.13, 0.0), tilt(rbox(0.095, 0.085, 0.252, 0.014), 0.235, -0.004));
  black.push(tilt(rbox(0.094, 0.05, 0.245, 0.018), 0.295, -0.004));
  // airbox and what stands behind the cylinders
  black.push(slab([[0.27, 0.72], [0.27, 0.8], [0.2, 0.84], [-0.05, 0.84], [-0.12, 0.78], [-0.12, 0.68], [-0.07, 0.6], [0.05, 0.585], [0.17, 0.62]], -0.1, 0.1, { bevel: 0.01 }));
  black.push(place(rbox(0.17, 0.1, 0.2, 0.012), { p: [-0.02, 0.59, 0] }));

  // ---- right: one cover for clutch and crank end, its flange bolted all round
  covers.push(slab(SH.flange, 0.13, 0.156, { bevel: 0.004, r: 0.012 }));
  const [cx, cy] = SH.clutch[0];
  const dome = [[0.0835, 0.15], [0.0835, 0.166], [0.081, 0.1745], [0.0765, 0.1785], [0.045, 0.1862], [0.0365, 0.1874], [0.0355, 0.1868], [0.0345, 0.189], [0.0332, 0.1898], [0.0001, 0.1905]];
  covers.push(latheZ(dome, 96).translate(cx, cy, 0));
  const [sx, sy] = SH.small[0];
  covers.push(latheZ([[0.047, 0.15], [0.0455, 0.198], [0.0438, 0.203], [0.0405, 0.2045], [0.0345, 0.2045], [0.034, 0.2]], 72).translate(sx, sy, 0));
  covers.push(latheZ([[0.0332, 0.198], [0.0332, 0.2072], [0.0318, 0.2085], [0.0145, 0.2085], [0.0138, 0.2068]], 60).translate(sx, sy, 0));
  bore.push(latheZ([[0.0137, 0.207], [0.0098, 0.207]], 6).translate(sx, sy, 0), latheZ([[0.0099, 0.2035], [0.0001, 0.2035]], 6).translate(sx, sy, 0), latheZ([[0.0345, 0.2015], [0.033, 0.2015]], 60).translate(sx, sy, 0));
  // blocks that brace the two: the raised web and the facetted lug in front
  covers.push(slab([[0.026, 0.505], [0.07, 0.522], [0.108, 0.49], [0.075, 0.44], [0.045, 0.43]], 0.15, 0.172, { bevel: 0.006, r: 0.012 }), slab(SH.fin1, 0.165, 0.184, { bevel: 0.0035, r: 0.002 }));
  covers.push(slab([[0.075, 0.447], [0.115, 0.452], [0.156, 0.425], [0.15, 0.4], [0.125, 0.376], [0.1, 0.37], [0.09, 0.4]], 0.15, 0.192, { bevel: 0.0075, r: 0.007 }));
  covers.push(slab([[-0.085, 0.412], [-0.06, 0.39], [0.0, 0.392], [0.04, 0.39], [0.04, 0.352], [0.0, 0.345], [-0.05, 0.35], [-0.072, 0.372]], 0.148, 0.168, { bevel: 0.007, r: 0.01 }));
  for (const [x, y] of SH.fBolts) {
    covers.push(latheZ([[0.0095, 0.13], [0.0092, 0.158], [0.008, 0.16], [0.0001, 0.16]], 22).translate(x, y, 0));
    bolts.push(latheZ([[0.0074, 0.159], [0.0074, 0.1612], [0.0058, 0.162]], 20).translate(x, y, 0), latheZ([[0.0052, 0.161], [0.0052, 0.1658], [0.0046, 0.1664], [0.0001, 0.1664]], 6).translate(x, y, 0));
  }
  // clutch arm with its spring, cable and adjuster
  const [ax, ay] = SH.arm[0];
  black.push(place(rbox(0.02, 0.034, 0.018, 0.003), { p: [ax, ay - 0.004, 0.178] }), rod(V(ax, ay - 0.01, 0.182), V(ax, ay - 0.05, 0.182), 0.0085, 18), slab([[ax - 0.02, ay - 0.036], [ax + 0.018, ay - 0.036], [ax + 0.012, ay - 0.062], [ax, ay - 0.07], [ax - 0.012, ay - 0.06]], 0.17, 0.189, { bevel: 0.004, r: 0.006 }));
  for (let i = 0; i < 5; i++) dark.push(new THREE.TorusGeometry(0.0095, 0.0012, 6, 22).rotateX(Math.PI / 2).translate(ax, ay - 0.018 - i * 0.0042, 0.182));
  const cab = [[ax + 0.008, ay + 0.002, 0.176], [ax + 0.04, ay + 0.0055, 0.174], [0.028, 0.568, 0.172]];
  silver.push(tube(cab.map((p) => V(p)), 0.0016, 12, 6), rod(V(0.02, 0.5675, 0.172), V(0.075, 0.5685, 0.17), 0.0036, 12), place(cyl(0.0068, 0.0068, 0.007, 6), { r: [0, 0, Math.PI / 2], p: [0.034, 0.568, 0.1715] }));
  black.push(place(rbox(0.026, 0.022, 0.02, 0.004), { p: [0.054, 0.568, 0.166] }), rod(V(0.012, 0.567, 0.172), V(0.024, 0.5675, 0.172), 0.0062, 14));

  // ---- left: alternator cover of flat facets round a boss, sprocket cover
  const [lx, ly] = [0.0752, 0.4015];
  const lob = 7;
  const facet = (r, n, z, a0 = 0) => Array.from({ length: n }, (_, i) => [lx + r * Math.cos((i / n) * 2 * Math.PI + a0), ly + r * Math.sin((i / n) * 2 * Math.PI + a0), z]);
  covers.push(mirrorZ(latheZ([[0.0755, 0.13], [0.0755, 0.186], [0.0735, 0.19], [0.071, 0.191]], 80).translate(lx, ly, 0)));
  const fan = [];
  const outer = facet(0.0712, lob * 6, 0.191);
  const mid = facet(0.045, lob, 0.2125, 0.3);
  const push = (...p) => p.forEach((q) => fan.push(q[0], q[1], -q[2]));
  for (let i = 0; i < lob; i++) {
    const m0 = mid[i];
    const m1 = mid[(i + 1) % lob];
    const j0 = Math.round((((i / lob) * 2 * Math.PI + 0.3) / (2 * Math.PI)) * outer.length);
    const j1 = j0 + 6;
    const jm = Math.floor((j0 + j1) / 2);
    for (let j = j0; j < j1; j++) push(j < jm ? m0 : m1, outer[(j + 1) % outer.length], outer[j % outer.length]);
    push(m0, m1, outer[jm % outer.length]);
    push([lx, ly, 0.2155], m1, m0);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fan, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((fan.length / 3) * 2), 2));
  fg.computeVertexNormals();
  covers.push(fg);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 2 * Math.PI + 0.2;
    covers.push(mirrorZ(latheZ([[0.0085, 0.128], [0.008, 0.152], [0.0001, 0.152]], 18).translate(lx + 0.0835 * Math.cos(a), ly + 0.0835 * Math.sin(a), 0)));
    bolts.push(mirrorZ(bolt(lx + 0.0835 * Math.cos(a), ly + 0.0835 * Math.sin(a), 0.152, 0.0062, 0.006)));
  }
  black.push(mirrorZ(slab(SH.spro, 0.112, 0.134, { bevel: 0.006, r: 0.014 })));
  for (const [x, y] of [[-0.05, 0.5], [-0.112, 0.485], [-0.108, 0.385], [-0.05, 0.36]]) bolts.push(mirrorZ(bolt(x, y, 0.134, 0.006, 0.006)));
  // coolant hoses arching round the alternator cover
  const hose = [tube([[0.0, 0.33, -0.142], [-0.035, 0.37, -0.15], [-0.045, 0.42, -0.152], [-0.03, 0.47, -0.15], [0.01, 0.51, -0.145], [0.08, 0.545, -0.135]].map((p) => V(p)), 0.0125, 50, 12), tube([[-0.01, 0.52, -0.142], [0.03, 0.55, -0.14], [0.1, 0.57, -0.13]].map((p) => V(p)), 0.009, 30, 10), tube([[-0.08, 0.63, 0.12], [-0.07, 0.6, 0.135], [-0.045, 0.585, 0.15], [0.0, 0.59, 0.15], [0.05, 0.6, 0.14]].map((p) => V(p)), 0.005, 30, 8), tube([[-0.09, 0.44, 0.15], [-0.095, 0.47, 0.158], [-0.085, 0.5, 0.16], [-0.09, 0.53, 0.15]].map((p) => V(p)), 0.0058, 24, 8)];
  // black boards beside the airbox close the view through the vents
  black.push(both(slab([[-0.02, 0.62], [0.1, 0.55], [0.28, 0.49], [0.42, 0.61], [0.5, 0.72], [0.42, 0.8], [0.2, 0.8], [0.02, 0.72]], 0.108, 0.112, { bevel: 0.0005 })));
  black.push(place(cyl(0.033, 0.033, 0.075, 28), { r: [0, 0, -1.1], p: [0.21, 0.29, 0.04] }));
  grp.add(mesh(merge(dark), M.engineDark, 'Crankcase'));
  grp.add(mesh(merge(silver), M.engine, 'CylinderBlock'));
  grp.add(mesh(merge(covers), M.engineCover, 'EngineCovers'));
  grp.add(mesh(merge(black), M.engineBlack, 'EngineBlack'));
  grp.add(mesh(merge(bore), M.ventDark, 'EngineCoverBores'));
  grp.add(mesh(merge(bolts), M.bolt, 'EngineBolts'));
  grp.add(mesh(merge(hose), M.hose, 'EngineHoses'));
  const rad = buildRadiator(M);
  rad.position.set(-0.012, 0.012, 0);
  rad.scale.z = 0.88;
  grp.add(rad);
  return grp;
}

export function buildCBRExhaust(M) {
  const grp = new THREE.Group();
  grp.name = 'Exhaust';
  const pipes = [];
  [-0.105, -0.035, 0.035, 0.105].forEach((z, k) => {
    const f = [0.018, 0.006, -0.006, -0.018][k];
    pipes.push(tube([[0.214, 0.55, z], [0.25, 0.52, z], [0.268, 0.46, z], [0.272, 0.39, z * 0.96], [0.284 + f, 0.32, z * 0.9], [0.28 + f, 0.26, z * 0.8], [0.255 + f, 0.225, z * 0.66], [0.2, 0.202, z * 0.42], [0.11, 0.196, z * 0.24], [0.06, 0.198, z * 0.18]].map((p) => V(p)), 0.0168, 60, 14));
  });
  grp.add(mesh(merge(pipes), M.exhaustHot, 'Headers'));
  const box = (x, w, t, b, z = 0) => [[x, t, z], [x, t - 0.006, z + w * 0.75], [x, (t + b) / 2, z + w], [x, b + 0.008, z + w * 0.8], [x, b, z], [x, b + 0.008, z - w * 0.8], [x, (t + b) / 2, z - w], [x, t - 0.006, z - w * 0.75]];
  grp.add(mesh(loft([box(0.1, 0.028, 0.212, 0.182), box(0.04, 0.036, 0.222, 0.182), box(-0.02, 0.046, 0.236, 0.182), box(-0.1, 0.05, 0.244, 0.185), box(-0.18, 0.048, 0.244, 0.188), box(-0.24, 0.036, 0.24, 0.2)], { closed: true, su: 4, sv: 3 }), M.chamber, 'PreChamber'));
  // the bright bend with the valve box, behind the right footrest
  const E = [[-0.2545, 0.482, 0.0885, 0.0232], [-0.2505, 0.515, 0.0855, 0.0222], [-0.28, 0.57, 0.082, 0.021], [-0.342, 0.617, 0.08, 0.021], [-0.42, 0.664, 0.074, 0.021], [-0.507, 0.708, 0.06, 0.0215], [-0.6, 0.765, 0.03, 0.0235], [-0.675, 0.827, 0.006, 0.026]];
  const Q = [[-0.18, 0.212, 0.03, 0, 1, 0.024, 0.024], [-0.243, 0.224, 0.05, -0.3, 0.95, 0.029, 0.027], [-0.284, 0.25, 0.064, -0.78, 0.62, 0.048, 0.029], [-0.289, 0.287, 0.082, -0.98, 0.2, 0.054, 0.032], [-0.275, 0.322, 0.102, -1, 0, 0.048, 0.037], [-0.2665, 0.36, 0.109, -1, -0.03, 0.0455, 0.0375], [-0.264, 0.412, 0.104, -1, 0, 0.0425, 0.034], [-0.268, 0.4485, 0.096, -1, -0.12, 0.031, 0.029], [-0.2565, 0.478, 0.089, -1, -0.1, 0.0235, 0.0235]];
  const rings = Q.map(([x, y, z, u, v, a, b]) => Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * 2 * Math.PI; const c = a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.86; const l = Math.hypot(u, v); return [x + (u / l) * c, y + (v / l) * c, z + b * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.86]; }));
  grp.add(mesh(merge([loft(rings, { closed: true, su: 1, sv: 5, flip: true }), sweep(E.map((p) => V(p[0], p[1], p[2])), (t) => { const i = Math.min(E.length - 2, Math.floor(t * (E.length - 1))); const r = lerp(E[i][3], E[i + 1][3], t * (E.length - 1) - i); return Array.from({ length: 22 }, (_, k) => [r * Math.cos((k / 22) * 2 * Math.PI), r * Math.sin((k / 22) * 2 * Math.PI)]); }, { steps: 60, up: V(0, 0, 1) })]), M.chamber, 'LinkPipe'));
  grp.add(mesh(merge([place(new THREE.TorusGeometry(0.0238, 0.0026, 8, 36), { p: [-0.2535, 0.492, 0.0878], r: [1.5, 0, 0] })]), M.alu, 'HeatGuards'));

  // black shield on the inner side of the pipe, towards the chain
  const way = [[-0.262, 0.43, 0.1, 0.032], ...E.slice(0, 7), [-0.66, 0.815, 0.012, 0.025]];
  grp.add(mesh(loft(way.map(([x, y, z, r], i) => {
    const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u, v] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return [[1.5, -0.1], [1.25, -0.9], [0, -1.15], [-1.25, -0.9], [-1.5, -0.1]].map(([k, d]) => [x + u * r * k, y + v * r * k, z + r * d]);
  }), { closed: false, su: 2, sv: 3 }), M.undertail, 'PipeShield'));
  // silencer under the seat: carbon-look can, cast end cap cut into facets
  const A = [-0.7, 0.861, 0];
  const B = [-0.972, 0.918, 0];
  const ax = V(B).sub(V(A)).normalize();
  const up = V(0, 1, 0).addScaledVector(ax, -ax.y).normalize();
  const F = { across: V(0, 0, 1), up };
  const at = (t, du = 0) => V(A).lerp(V(B), t).addScaledVector(up, du).toArray();
  grp.add(mesh(canister([[[-0.675, 0.835, 0], 0.028, 0.0265, 0.05], [at(0.08, -0.004), 0.029, 0.0265, 0.05], [at(0.2), 0.043, 0.0325, 0.2], [at(0.33), 0.062, 0.0385, 0.4], [at(0.46), 0.0705, 0.0415, 0.5], [at(0.79), 0.0715, 0.0425, 0.5]], F), M.can, 'Silencer'));
  grp.add(mesh(canister([[at(0.775), 0.0732, 0.044, 0.5], [at(0.79), 0.0735, 0.0443, 0.5], [at(0.87), 0.0705, 0.0435, 0.46], [at(0.94), 0.062, 0.0415, 0.35], [at(0.98), 0.0525, 0.0385, 0.2], [at(1.0), 0.0445, 0.0355, 0.1], [at(1.006), 0.036, 0.032, 0.05], [at(1.006), 0.0285, 0.0285, 0], [at(0.99), 0.0272, 0.0272, 0], [at(0.87), 0.0268, 0.0268, 0]], F), M.silver, 'SilencerCap'));
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), ax);
  grp.add(mesh(latheZ([[0.0265, -0.06], [0.0265, 0.001], [0.0278, 0.0025], [0.0295, 0.001], [0.0295, -0.03]].reverse(), 44).applyQuaternion(turn).translate(...at(1.008)), M.exhaustTip, 'SilencerTip'));
  grp.add(mesh(merge([latheZ([[0.0001, 0], [0.0285, 0]], 30).applyQuaternion(turn).translate(...at(0.95)), ...[1, -1].map((s) => { // slot in each flank of the cap
    const g = latheZ([[0.0098, 0], [0.0001, 0.0005]].reverse(), 28).scale(1.45, 1, 1);
    if (s < 0) g.rotateY(Math.PI);
    return g.rotateY(-s * 0.32).rotateZ(-0.24).translate(-0.9425, 0.9145, s * 0.0708);
  })]), M.ventDark, 'SilencerBore'));
  return grp;
}

export function buildCBRFootControls(M) {
  const grp = new THREE.Group();
  grp.name = 'FootControls';
  const [alu, dark, hang, steel, guard, black, cup, fluid] = [[], [], [], [], [], [], [], []];
  hang.push(both(slab(SH.hang, 0.15, 0.163, { bevel: 0.003, r: 0.006 })));
  SH.hangBolts.forEach(([x, y], i) => {
    const big = i !== 2 && i !== 3;
    steel.push(both(bolt(x, y, 0.163, big ? 0.0095 : 0.0068, big ? 0.0075 : 0.005)));
    dark.push(both(socket(x, y, 0.163, big ? 0.0095 : 0.0068, big ? 0.0075 : 0.005)));
    if (i < 2) hang.push(both(latheZ([[0.0135, 0.15], [0.0135, 0.1645], [0.012, 0.166], [0.0001, 0.166]], 30).translate(x, y, -0.001)));
  });
  const [px, py] = SH.peg[0];
  for (const s of [1, -1]) footpeg(steel, dark, [px, py, 0.166], [px - 0.012, py + 0.008, 0.252], s);
  guard.push(both(heelGuard(SH.guard, 0.158, 0.1615, SH.holes.map(([x, y]) => [x, y, 0.0006, 0, 0.0043]))));
  // brake pedal, master cylinder and its reservoir under the tail (right)
  alu.push(sweep(SH.pedal.map(([x, y], i) => V(x, y, 0.172 + 0.002 * i)), (t) => rrect(0.007, lerp(0.018, 0.012, t), 0.0025, 3), { steps: 26, up: V(0, 0, 1) }), slab(SH.toe, 0.176, 0.212, { bevel: 0.002, r: 0.004 }));
  alu.push(place(cyl(0.015, 0.015, 0.012, 28), { r: [Math.PI / 2, 0, 0], p: [px, py, 0.174] }), place(cyl(0.0125, 0.0125, 0.012, 24), { r: [Math.PI / 2, 0, 0], p: [...SH.pedalBolt[0], 0.168] }), rod(V(...SH.pedalBolt[0], 0.168), V(px, py, 0.17), 0.0075, 14));
  steel.push(bolt(...SH.pedalBolt[0], 0.174, 0.0085, 0.005), rod(V(...SH.master[3], 0.16), V(...SH.master[2], 0.16), 0.0045, 12), place(cyl(0.0085, 0.0085, 0.008, 6), { p: [...SH.master[2], 0.16] }));
  const master = [];
  master.push(rod(V(...SH.master[2], 0.16), V(...SH.master[1], 0.158), 0.0125, 20), rod(V(...SH.master[1], 0.158), V(SH.master[0][0], SH.master[0][1] + 0.012, 0.155), 0.0165, 22));
  master.push(tube(SH.hose.map(([x, y], i) => V(x, y, [0.06, 0.09, 0.105, 0.112, 0.115, 0.118, 0.124, 0.138, 0.152][i])), 0.0082, 60, 12));
  const R = [-0.525, 0.71, 0.062];
  cup.push(place(rbox(0.056, 0.036, 0.04, 0.005), { p: R }));
  fluid.push(place(rbox(0.0575, 0.024, 0.0415, 0.005), { p: [R[0], R[1] - 0.007, R[2]] }));
  black.push(place(rbox(0.06, 0.008, 0.044, 0.003), { p: [R[0], R[1] + 0.0215, R[2]] }));
  const stay = slab([[R[0] - 0.034, R[1] - 0.004], [R[0] + 0.05, R[1] - 0.002], [R[0] + 0.1, R[1] + 0.004], [R[0] + 0.1, R[1] - 0.012], [R[0] + 0.04, R[1] - 0.02], [R[0] - 0.034, R[1] - 0.012]], 0.086, 0.089, { bevel: 0.0008, r: 0.004 });
  // gear lever: a long silver rod from the shaft down to the lever (left)
  const [r0, r1] = SH.rod;
  alu.push(rod(V(...r0, -0.148), V(...r1, -0.162), 0.0055, 14), sweep([[SH.rodArm[0][0], SH.rodArm[0][1], -0.138], [(SH.rodArm[0][0] + r0[0]) / 2, r0[1] + 0.001, -0.146], [r0[0], r0[1], -0.148]].map((p) => V(p)), () => rrect(0.008, 0.014, 0.0025, 3), { steps: 8, up: V(0, 0, 1) }));
  steel.push(place(new THREE.SphereGeometry(0.0085, 14, 10), { p: [...r0, -0.15] }), place(new THREE.SphereGeometry(0.0085, 14, 10), { p: [...r1, -0.164] }), mirrorZ(bolt(...SH.rodArm[0], 0.142, 0.0075, 0.006)));
  alu.push(sweep(SH.shift.map(([x, y], i) => V(x, y, -0.162 - 0.004 * i)), (t) => rrect(0.0075, lerp(0.019, 0.012, t), 0.003, 3), { steps: 22, up: V(0, 0, 1) }), place(cyl(0.0125, 0.0125, 0.014, 24), { r: [Math.PI / 2, 0, 0], p: [...SH.shift[0], -0.164] }));
  black.push(rod(V(...SH.shiftPeg[0], -0.17), V(...SH.shiftPeg[0], -0.212), 0.0092, 18));
  for (let i = 0; i < 5; i++) black.push(new THREE.TorusGeometry(0.0092, 0.0014, 5, 18).translate(...SH.shiftPeg[0], -0.182 - i * 0.0062));
  steel.push(mirrorZ(bolt(...SH.shift[0], 0.171, 0.0085, 0.005)));
  // side stand, folded up along the belly (left)
  black.push(mirrorZ(slab(SH.stand, 0.118, 0.142, { bevel: 0.003, r: 0.008 })));
  black.push(sweep([[-0.105, 0.258, -0.15], [-0.18, 0.258, -0.16], [-0.28, 0.27, -0.172], [-0.345, 0.28, -0.18]].map((p) => V(p)), (t) => rrect(lerp(0.024, 0.015, t), 0.013, 0.005, 3), { steps: 18, up: V(0, 1, 0) }), slab([[-0.33, 0.268], [-0.363, 0.29], [-0.357, 0.297], [-0.325, 0.281]], -0.2, -0.165, { bevel: 0.002 }));
  steel.push(mirrorZ(bolt(-0.105, 0.257, 0.158, 0.0115, 0.008)));
  grp.add(mesh(merge(alu), M.alu, 'Rearsets'));
  grp.add(mesh(merge(steel), M.bolt, 'FootrestSteel'));
  grp.add(mesh(merge(dark), M.engineDark, 'FootrestSockets'));
  grp.add(mesh(merge(hang), M.silver, 'RearsetHangers'));
  grp.add(mesh(merge(guard), M.silver, 'HeelGuards'));
  grp.add(mesh(merge(black), M.engineBlack, 'SideStand'));
  grp.add(mesh(merge(master), M.engineBlack, 'RearMaster'));
  grp.add(mesh(stay, M.bolt, 'ReservoirStay'));
  grp.add(mesh(merge(cup), M.fluidCup, 'RearReservoir'));
  grp.add(mesh(merge(fluid), M.brakeFluid, 'RearBrakeFluid'));
  return grp;
}

// ------------------------------------------------------- front fork, brakes
// (traced on the side photo, moved to the axle of the layout)
const DX = 0.0087;
const F = (n) => mv(SH[n], DX, -0.0013);
function forkBottomCBR() {
  const [bu] = F('blue');
  const g = [
    slab(F('foot'), 0.086, 0.114, { bevel: 0.008, seg: 4, r: 0.012 }),
    // bracket and bosses for the caliper bolts
    slab([[0.625, 0.395], [0.6, 0.402], [0.588, 0.38], [0.606, 0.35], [0.61, 0.315], [0.59, 0.29], [0.56, 0.272], [0.565, 0.255], [0.6, 0.262], [0.64, 0.28], [0.66, 0.3], [0.65, 0.36]], 0.088, 0.106, { bevel: 0.004, r: 0.012 }),
    rod(V(0.518, 0.398, 0.098), V(0.56, 0.394, 0.098), 0.0098, 20), rod(V(0.5, 0.292, 0.098), V(0.545, 0.282, 0.098), 0.0108, 20),
    latheZ([[0.0001, 0.082], [0.0265, 0.082], [0.0265, 0.114], [0.0252, 0.1165], [0.0001, 0.1165]].reverse(), 44).translate(FA.x, FA.y, 0),
    // stop for the damping adjuster
    latheZ([[0.0132, 0.1], [0.0132, 0.1245], [0.012, 0.1258], [0.0001, 0.1258]].reverse(), 32).translate(bu[0], bu[1], 0),
  ];
  const [p] = F('pinch');
  const b = [0.094, 0.108].map((z) => rod(V(p[0] - 0.02, p[1] - 0.012, z), V(p[0] + 0.006, p[1] + 0.004, z), 0.0058, 14));
  return { body: merge(g), bolts: merge(b) };
}
export const buildCBRFork = (M) => {
  const grp = buildFrontEnd(M, { bottom: forkBottomCBR, yoke: buildCBRYoke, axle: () => [both(latheZ([[0.0001, 0.1358], [0.006, 0.1361], [0.0125, 0.1354], [0.0165, 0.1335], [0.0175, 0.1315], [0.0175, 0.125]].reverse(), 48).translate(FA.x, FA.y, 0))] });
  const [bu] = F('blue');
  const knob = [latheZ([[0.0108, 0.1245], [0.0108, 0.1272], [0.0098, 0.1283], [0.0032, 0.1283], [0.0028, 0.1272], [0.0001, 0.1272]], 36).translate(bu[0], bu[1], 0)];
  const pits = Array.from({ length: 10 }, (_, i) => latheZ([[0.0011, 0.1286], [0.0001, 0.1286]], 8).translate(bu[0] + 0.0068 * Math.cos((i / 10) * 2 * Math.PI), bu[1] + 0.0068 * Math.sin((i / 10) * 2 * Math.PI), 0));
  grp.add(mesh(both(merge(knob)), M.blueAnodised, 'ForkDampers'), mesh(both(merge(pits)), M.ventDark, 'ForkDamperPits'));
  return grp;
};

// maker's name on the caliper, letters of straight strokes
function strokes(word, h, w, gap, t) {
  const G = {
    T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]], O: [[[0.15, 0], [0, 0.2], [0, 0.8], [0.15, 1], [0.85, 1], [1, 0.8], [1, 0.2], [0.85, 0], [0.15, 0]]],
    K: [[[0, 0], [0, 1]], [[1, 1], [0, 0.45]], [[0.35, 0.62], [1, 0]]], I: [[[0, 0], [0, 1]]], C: [[[1, 0.8], [0.85, 1], [0.15, 1], [0, 0.8], [0, 0.2], [0.15, 0], [0.85, 0], [1, 0.2]]],
  };
  const out = [];
  let x = 0;
  for (const ch of word) {
    const lw = ch === 'I' ? 0 : w;
    for (const line of G[ch]) for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]].map(([u, v]) => [x + u * lw, v * h]);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.push(new THREE.BoxGeometry(l + t, t, 0.0008).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0));
    }
    x += lw + gap + t;
  }
  return merge(out).translate(-(x - gap - t) / 2, -h / 2, 0);
}

export function buildCBRFrontBrakes(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontCalipers';
  const axis = 0.068;
  const O = F('calBody');
  const half = [slab(O, 0.0755, 0.096, { bevel: 0.006, seg: 3, r: 0.012 })];
  const cx = 0.548;
  for (const [x, y, r] of [[cx - 0.004, 0.366, 0.021], [cx - 0.012, 0.312, 0.021]]) half.push(latheZ([[0.0001, 0.08], [r, 0.08], [r, 0.1015], [r - 0.002, 0.104], [0.0001, 0.104]].reverse(), 40).translate(x, y, 0));
  const body = [...half, ...half.map((g) => mirrorZ(g).translate(0, 0, 2 * axis))];
  body.push(slab([[0.512, 0.39], [0.498, 0.29], [0.524, 0.286], [0.53, 0.33], [0.538, 0.392]], 0.044, 0.092, { bevel: 0.004 }));
  const plate = [slab(F('cal'), 0.1005, 0.1062, { bevel: 0.0012, seg: 2, r: 0.006 })];
  const [t0, t1] = F('toki');
  const name = strokes('TOKICO', 0.0098, 0.0072, 0.0031, 0.0018);
  name.rotateZ(Math.atan2(t0[1] - t1[1], t0[0] - t1[0])).translate((t0[0] + t1[0]) / 2, (t0[1] + t1[1]) / 2, 0.1065);
  // (left: the letters turned about, to read right on that side too)
  const nameL = strokes('TOKICO', 0.0098, 0.0072, 0.0031, 0.0018).rotateY(Math.PI);
  nameL.rotateZ(Math.atan2(t0[1] - t1[1], t0[0] - t1[0]) - Math.PI).translate((t0[0] + t1[0]) / 2, (t0[1] + t1[1]) / 2, -0.1065);
  const pads = [0.0745, 0.0605].map((z) => slab([[0.565, 0.385], [0.598, 0.372], [0.596, 0.322], [0.575, 0.296], [0.555, 0.31], [0.56, 0.35]], z - 0.0025, z + 0.0025, { bevel: 0.0005 }));
  const steel = [rod(V(0.505, 0.4, 0.098), V(0.519, 0.398, 0.098), 0.0068, 18), rod(V(0.487, 0.295, 0.098), V(0.501, 0.292, 0.098), 0.0075, 18), bolt(0.522, 0.402, 0.108, 0.006, 0.006)];
  grp.add(mesh(both(merge(body)), M.engineBlack, 'Caliper'));
  grp.add(mesh(both(merge(plate)), M.caliperPlate, 'CaliperPlates'));
  grp.add(mesh(merge([name, nameL]), M.letters, 'CaliperLetters'));
  grp.add(mesh(both(merge(pads)), M.brakePad, 'BrakePads'));
  grp.add(mesh(both(merge(steel)), M.bolt, 'CaliperSteel'));
  // hoses, sensor leads, round reflectors on their brackets
  const [hoses, back, refl] = [[], [], []];
  const [r0] = F('refl');
  for (const s of [-1, 1]) {
    const { line, lead } = hoseRuns(s);
    hoses.push(tube([V(0.518, 0.355, s * 0.104), V(0.508, 0.378, s * 0.106), V(0.512, 0.42, s * 0.106), V(0.516, 0.48, s * 0.106), ...line.slice(2)], 0.0046, 60, 8), tube([V(0.655, 0.296, s * 0.112), V(0.628, 0.31, s * 0.112), V(0.6, 0.35, s * 0.104), V(0.578, 0.42, s * 0.1), V(0.55, 0.49, s * 0.104), ...lead.slice(3)], 0.0026, 50, 6));
    for (let i = 0; i < 5; i++) hoses.push(new THREE.SphereGeometry(0.0062, 10, 8).scale(1, 0.6, 1).translate(0.51, 0.39 + i * 0.0065, s * 0.106));
  }
  back.push(latheZ([[0.0001, 0.109], [0.0285, 0.109], [0.0292, 0.1105], [0.0292, 0.119], [0.0282, 0.1202], [0.0262, 0.1202], [0.0258, 0.1185]].reverse(), 48).translate(r0[0], r0[1], 0), slab([[0.575, 0.398], [0.598, 0.418], [0.628, 0.4], [0.62, 0.372], [0.592, 0.376]], 0.1, 0.109, { bevel: 0.002, r: 0.008 }));
  refl.push(latheZ([[0.0001, 0.1188], [0.0245, 0.1188], [0.0258, 0.1176]].reverse(), 48).translate(r0[0], r0[1], 0));
  grp.add(mesh(merge(hoses), M.rubber, 'BrakeHoses'));
  grp.add(mesh(both(merge(back)), M.plastic, 'HoseClips'));
  grp.add(mesh(both(merge(refl)), M.amberReflector, 'ForkReflectors'));
  return grp;
}
