// Bodywork of the Honda CBR600RR (2021 on), sculpted as creased subdivision
// cages on the points measured in cbr-points.js (see cage.js).
import * as THREE from 'three';
import { cage } from './cage.js';
import { mirrorZ, loft } from './geom.js';
import { both, slab, bolt, socket, merge } from './sport-parts.js';
import { FA } from './layout.js';
import { SH } from './cbr-shapes.js';
import { PT } from './cbr-points.js';
import { UV } from './cbr-paint.js';

const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
const pair = (grp, g, mR, mL, name) => grp.add(mesh(g, mR, name + 'Right'), mesh(mirrorZ(g), mL, name + 'Left'));
// points of one panel, by the first letter of their names
const some = (pre) => Object.fromEntries(Object.entries(PT).filter(([k]) => k.startsWith(pre)).map(([k, v]) => [k.slice(pre.length), v]));
const F = (s) => s.trim().split(/\s*;\s*/).filter(Boolean).map((f) => f.trim().split(/\s+/));

// ------------------------------------------------- side panel with its vent
const SIDE = {
  pts: PT, levels: 4, thick: 0.007, round: 0.0015, relax: 120, tension: 0.004, hold: 0.06, uv: UV.side, out: [0.1, 0.1, 1],
  faces: F(`w0 t1 cr1 w1; t1 t2 cr2 cr1; t2 t3 cr3 cr2; t3 t4 cr4 cr3; t4 t5 t6 cr5 cr4; t6 t7 cr6 cr5; t7 t8 cr6; t8 t9 cr7 cr6;
    w1 cr1 i1 w2; cr1 cr2 i2 i1; cr2 cr3 i3 i2; cr3 cr4 i4 i3; cr4 cr5 vu1 i4; i4 vu1 vr1 vr2; i3 i4 vr2 vr3; i2 i3 vr3 vr4;
    w2 i1 j1 w3; i1 i2 j2 j1; i2 vr4 j2; j2 vr4 vt lw2; j1 j2 lw2 lw1; w3 j1 lw1;
    cr5 cr6 vu2 vu1; cr6 cr7 vu3 vu2; cr7 hs1 vu4 vu3; hs1 hs2 hs3 vu5 vu4; hs3 hs4 fm1 vu5; hs4 hs5 f1 fm1; vu5 fm1 vf1; fm1 f1 f2 fm2; fm1 fm2 vf2 vf1; fm2 f2 f3 fm3; fm2 fm3 vf3 vf2; fm3 f3 f4 f5 fm4; fm3 fm4 vf4 vf3;
    vf4 fm4 fm5 lw2 vt; fm4 f5 f6 f7 fm5; fm5 f7 f8 ls3; lw1 lw2 fm5 k1; w3 lw1 k1 w4; w4 k1 ls2; k1 fm5 ls3 ls2`),
  crease: [[2.6, 'w1', 'cr1', 'cr2', 'cr3', 'cr4', 'cr5', 'cr6', 'cr7'], [1.6, 'lw1', 'lw2', 'vt']],
  corner: ['w0', 'w4', 't9', 'hs3', 'hs4', 'hs5', 'f1', 'f8', 'vt', 'vu5', 'vu1', 'vr1', 'cr7', 'w1'],
};

// ------------------------------------------------------------- belly pan
const BELLY = {
  pts: { ...PT, w4: [PT.w4[0], PT.w4[1] - 0.0012, PT.w4[2]], ls2: [PT.ls2[0], PT.ls2[1] - 0.0012, PT.ls2[2]], ls3: [PT.ls3[0], PT.ls3[1] - 0.0012, PT.ls3[2]], f8: [PT.f8[0], PT.f8[1] - 0.0012, PT.f8[2]] },
  levels: 4, thick: 0.005, round: 0.0014, relax: 80, tension: 0.004, hold: 0.06, uv: UV.belly, out: { from: [0.05, 0.4, 0] },
  faces: F(`b12 b13 bn0 bn1; b11 b12 bn1; b11 bn1 bn2 bm2; bm2 bn2 bn3 bm4 bm3; bm4 bn3 bn4 o4 o3; o4 bn4 o8; o8 bn4 bn5 g1 o7;
    bn0 bd0 bd1 bn1; bn1 bd1 bd2 bn2; bn2 bd2 bd3 bn3; bn3 bd3 bd4 bn4; bn4 bd4 bd5 bn5; bd0 be0 be1 bd1; bd1 be1 be2 bd2; bd2 be2 be3 bd3; bd3 be3 be4 bd4; bd4 be4 be5 bd5;
    b7 b8 b9 bm2; b9 b10 bm2; b10 b11 bm2; b7 bm2 bm3 b6; b6 bm3 bm4 b5; b5 bm4 o3 b3 b4; b3 o3 o2 b2; b2 o2 o1 b1; b1 o1 ls2 bw; bw ls2 w4; ls2 ls3 o6 o5 o1; ls3 f8 o6; o6 f8 g1 o7; o1 o5 o8 o4`),
  crease: [[1.4, 'b11', 'bm2', 'b7'], [1.3, 'b11', 'bn1'], [1, 'bd0', 'bd1', 'bd2', 'bd3', 'bd4', 'bd5'], [1, 'bm4', 'o3']],
  corner: ['b13', 'bd0', 'w4', 'f8', 'be0', 'be5', 'o1', 'o5', 'o4', 'o8', 'o7', 'bd5', 'b11'],
};

// ----------------------------------------- red front cowl with its winglet
const H = some('h_');
const COWL = {
  pts: H, levels: 4, thick: 0.006, round: 0.0014, relax: 100, tension: 0.004, hold: 0.06, uv: UV.cowl, out: [0.2, 0.1, 1],
  faces: F(`r0 r1 q1 q0; r1 r2 q2 q1; r2 r3 q3 q2; r3 r4 q4 q3; r4 r5 r6 q5 q4;
    q0 q1 hs1; q1 q2 a1 hs2 hs1; q2 q3 a2 a1; q3 q4 a3 a2; q4 q5 q6 a3; a1 a2 x2 x1; hs2 a1 x1 x0; a2 a3 x3 x2; a3 q6 q7 a4; a3 a4 x4 x3; q7 q8 a4; a4 q8 q9 u1; q9 rl rl2 u1; a4 u1 u2 x4; x4 u2 u3 y5;
    x0 x1 L1 y0; x1 x2 L2 L1; x2 x3 y5 L2; x3 x4 y5; y0 L1 yk y1; L1 L2 y3 yk; L2 y5 y3; y1 yk yl y2; yk y3 y4 yl`),
  crease: [[2.4, 'q0', 'q1', 'q2', 'q3', 'q4', 'q5'], [2, 'x0', 'x1', 'x2', 'x3', 'x4'], [2.6, 'y0', 'L1', 'L2', 'y5'], [2.6, 'y1', 'yk', 'y3']],
  corner: ['r0', 'r6', 'q5', 'rl', 'rl2', 'u3', 'x0', 'y0', 'y1', 'y2', 'y4', 'hs1'],
};
H.hs1 = [PT.hs1[0] + 0.001, PT.hs1[1], PT.hs1[2]];
H.hs2 = [PT.hs2[0] + 0.001, PT.hs2[1], PT.hs2[2]];

// ------------------------------------------------------------- nose cowl
// The middle of the nose: the side photo looks at it a little from behind, so
// its outline there touches the face about 5 cm to the side of the middle; the
// points of the centre line lie that much further back.
const NP = some('n_');
for (const [k, d] of [['c1', 0.004], ['c2', 0.0065], ['c3', 0.008], ['c4', 0.0085], ['c5', 0.0085], ['c6', 0.0085], ['mn', 0.007]]) NP[k] = [NP[k][0] - d, NP[k][1], 0];
NP.mp = [0.7425, 0.8295, 0.049];
NP.g2 = [0.7165, 0.8695, 0.07];
export const NOSE_POINTS = NP;
const NOSE = {
  pts: NP, mirror: 'join', levels: 4, thick: 0.006, round: 0.0014, relax: 80, tension: 0.004, hold: 0.06, uv: UV.nose, out: [1, 0.6, 0.2],
  faces: F(`a0 e1 m0 a1; a1 m0 a2; a2 m0 p1 p0; e1 e2 m1 m0; m0 m1 p2 p1; e2 e3 m2 m1; m1 m2 p3 p2; e3 e4 e5 m3 m2; m2 m3 p4 p3; e5 e6 m4 m3; m3 m4 p5 p4; e6 e7 ml m4; e7 c1 c2 ml; c2 c3 g1 ml; c3 c4 g2 g1; c4 c5 mp g2; c5 c6 mn mp;
    m4 ml wi wo p5; p5 wo p6; wo s1 p8 p7 p6; ml g1 wi; g1 g2 wi2 wi; g2 mp wi3 wi2; mp mq wi4 wi3; wo wi wi2 s1; s1 wi2 wi3 s2; s2 wi3 wi4 s3; s3 wi4 mq h4; p8 s1 hb p9; p9 hb q5 pa; s1 s2 h1 hb; s2 h2 h1; s2 s3 h3 h2; s3 h4 h3`),
  crease: [[2.6, 'ml', 'g1', 'g2', 'mp'], [1.6, 's1', 's2', 's3']],
  corner: ['a0', 'pa', 'q5', 'mq', 'mp', 'mn', 'c1', 'h2'],
};

// ------------------------------------------------------------------ tank
const TK = some('k_');
const TANK = {
  pts: TK, mirror: 'join', levels: 4, thick: 0, relax: 100, tension: 0.004, hold: 0.06, uv: UV.tank, out: { from: [0, 0.8, 0] },
  faces: F(`c1 c2 a1; c2 c3 c4 a2 a1; c4 c5 a3 a2; c5 c6 c7 a4 a3; c7 c8 sa a4; a1 a2 R1; a2 a3 R2 R1; a3 a4 R3 R2; a4 sa R4 R3; sa s1 R4;
    a1 R1 k0; R1 R2 k1 k0; R2 R3 k2 k1; R3 R4 k3 k2; R4 s1 s2 k4 k3; s2 s3 k4; s3 s4 k4; c1 a1 k0 pw; k0 k1 j1 pw; k1 k2 j2 j1; k2 k3 j3 j2; k3 k4 j4 j3; k4 s4 s5 j4;
    pw j1 q1 q0; j1 j2 q3 q2 q1; j2 l5 l6 q4 q3; j2 j3 l4 l5; j3 j4 l2 l3 l4; j4 s5 s6 l1 l2`),
  crease: [[1.2, 'k1', 'k2', 'k3', 'k4', 's5']],
  corner: ['q0', 'l6', 's5', 's6', 'l5'],
};
const TANKFRONT = {
  pts: TK, mirror: 'join', levels: 4, thick: 0, relax: 80, tension: 0.004, hold: 0.06, out: { from: [0.18, 0.8, 0] },
  faces: F(`c8 f1 n1 sa; f1 f2 n2 n1; f2 f3 n3 n2; f3 f4 n4 n3; f4 f5 n5 n4; f5 f6 S4 n5; sa n1 s1; n1 n2 S1 s2 s1; n2 n3 S2 S1; n3 n4 S3 S2; n4 n5 S4 S3; f6 f7 T4 S4;
    s2 S1 s3; S1 S2 T2 s4 s3; s4 T2 s5; S2 S3 T3 T2; S3 S4 T4 T3; s5 T2 B2 s6; T2 T3 B3 B2; T3 T4 B4 B3; T4 f7 B4`),
  crease: [[1.3, 'S1', 'S2', 'S3', 'S4'], [2.2, 's5', 'T2', 'T3', 'T4']],
  corner: ['s5', 's6', 'B4'],
};

// ------------------------------------- black panel between tank and fairing
const COVER = {
  pts: some('v_'), levels: 4, thick: 0.005, round: 0.0014, relax: 60, tension: 0.004, hold: 0.06, out: [0, 0.2, 1],
  faces: F(`c1 c2 f2 f1; c1 f1 u1; f1 f2 u2 u1; f2 f3 u3 u2; f3 f4 u4 u3; f4 f5 u5 u4; f5 f6 u6 u5; f6 f7 u8 u7 u6; c2 l1 f3 f2; l1 l2 f4 f3; l2 l3 f5 f4; l3 l4 l5 f6 f5; l5 l6 l7 k2 f7 f6; f7 k2 k1 u8; l7 k3 k2; l7 l8 k4 k3; l8 l9 k5 k4; l9 la k6 k5; la lb k7 k6; lb lc k8 k7; lc ld le k9 k8`),
  crease: [[1.8, 'c1', 'f1', 'f2', 'f3', 'f4', 'f5'], [0.8, 'f5', 'f6', 'f7']],
  corner: ['c1', 'c2', 'u8', 'k9', 'le', 'u1'],
};

// ------------------------------------------------------ side cover and tail
const SIDECOVER = {
  pts: some('s_'), levels: 4, thick: 0.005, round: 0.0014, relax: 80, tension: 0.004, hold: 0.06, uv: UV.tail, out: [0, 0.2, 1],
  faces: F(`c0 c1 s1 s0; c1 c2 s2 s1; c2 c3 s3 s2; c3 c4 q1 q2 s3; s3 q2 q3 s4; q3 q4 l6 s4; s4 l6 d5; s4 d5 d4 s5; s3 s4 s5; s2 s3 s5 e5 e6; s1 s2 e6 e7; s0 s1 e7 e8 e9; s5 d4 d3; s5 d3 d2; s5 d2 d1 d0 e5`),
  crease: [[1.1, 's0', 's1', 's2', 's3', 's4']],
  corner: ['c0', 'l6', 'd5', 'e9', 'd1', 'd2', 'c4'],
};
const TAIL = {
  pts: some('t_'), mirror: 'join', levels: 4, thick: 0.006, round: 0.0016, relax: 80, tension: 0.004, hold: 0.06, uv: UV.tail, out: { from: [-0.68, 0.86, 0] },
  faces: F(`z0 z1 T0 b0; b0 T0 R0 b1; z1 z2 P1 T0; T0 P1 R1 R0; b1 R0 b2; R0 R1 b3 b2; R1 R2 b4 b3; R2 R3 m1 b5 b4; P1 P2 R1; P2 P3 R2 R1; P3 P4 R3 R2; P4 P5 R4 R3; P5 V1 R4; P5 E1 V1; E1 E2 V2 V1; E2 E3 V3 V2; E3 c0 R8 R7 V3;
    R3 R4 R5 m1; m1 R5 m2 b6 b5; R5 R6 m2; m2 R6 R7 m3 b7 b6; m3 b8 b7; R7 R8 m3; R8 c0 s0 b9 m3; m3 b9 b8; s0 ba b9; H1 E1 P5; H1 H2 E2 E1; H2 H3 E3 E2`),
  crease: [[1.8, 'R0', 'R1', 'R2', 'R3', 'R4'], [1.6, 'R7', 'R8', 'c0'], [1.8, 'E1', 'E2', 'E3']],
  corner: ['z2', 'P1', 'R4', 'V1', 'V3', 'R7', 'c0', 'ba', 'E1', 'E3', 'b1'],
};

// ---------------------------------------------------------- front fender
const FN = some('f_');
const FENDER = {
  pts: FN, mirror: 'join', levels: 3, thick: 0.0035, round: 0.0012, relax: 60, tension: 0.004, hold: 0.06, out: { from: [0.70, 0.44, 0] },
  faces: F(`c0 c1 u1; c1 c2 u2 u1; c2 c3 u3 u2; c3 c4 u4 u3; c4 c5 u5 u4; c5 c6 u6 u5; c6 c7 u7 u6; c7 c8 u7; c0 u1 r1; u1 u2 r2 r1; u2 u3 r3 r2; u3 u4 r4 r3; u4 u5 r5 r4; u5 u6 r6 r5; u6 u7 r7 r6; u7 c8 r7;
    r1 r2 s2 s1; r2 r3 s4 s3 s2; r3 r4 k3 s5 s4; r4 r5 k4 k3; r5 r6 k4; s5 k3 k2 b4; b4 k2 k1 b2 b3; b2 k1 k b1; k k1 p1 n1; k1 k2 e3 e2 p1; k2 k3 e4 e3; k3 k4 e5 e4; k4 r6 e6 e5; r6 r7 e7 e6; r7 c8 e7;
    n1 p1 n2; n2 p1 p2 n3; p1 e2 e1; p1 e1 l1 p2; p2 l1 l2; n3 p2 m2 m1; p2 p3 m3 m2; p2 l2 l3 p3; m3 p3 m4; p3 l3 l4 p4; p3 p4 m5 m4; p4 l4 l5; p4 l5 l6 m6; p4 m6 m5`),
  crease: [[1.5, 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'], [1.8, 'k', 'k1', 'k2', 'k3', 'k4', 'r6'], [1.2, 'c0', 'c1', 'c2', 'c3', 'c4']],
  corner: ['c0', 'c8', 's1', 'b1', 'k', 'l6', 'm3', 'm2', 's5'],
};
// inner half behind the fork: hugs the tyre, with a leg down to the caliper
function fenderRear(M) {
  const grp = [];
  const rows = [];
  for (let i = 0; i <= 14; i++) {
    const a = ((103 + (i / 14) * 51) * Math.PI) / 180;
    const R = 0.3205 - 0.004 * Math.sin((Math.PI * i) / 14);
    const at = (r, z) => [FA.x + r * Math.cos(a), FA.y + r * Math.sin(a), z];
    const w = 0.073 - 0.008 * Math.max(0, (i - 10) / 4);
    rows.push([[R - 0.05, w], [R - 0.024, w * 0.99], [R - 0.008, w * 0.84], [R, w * 0.5], [R + 0.0015, 0], [R, -w * 0.5], [R - 0.008, -w * 0.84], [R - 0.024, -w * 0.99], [R - 0.05, -w]].map(([r, z]) => at(r, z)));
  }
  grp.push(loft(rows, { su: 3, sv: 2, flip: true }));
  const g = merge([both(slab(SH.legR.map(([x, y, c]) => [x + 0.0087, y, c]), 0.0725, 0.0765, { bevel: 0.0015, r: 0.01 })), ...grp]);
  return g;
}

export function buildCBRBody(M) {
  const grp = new THREE.Group();
  grp.name = 'Bodywork';
  pair(grp, cage(SIDE), M.sideR, M.sideL, 'SideCowl');
  pair(grp, cage(BELLY), M.bellyR, M.bellyL, 'BellyPan');
  pair(grp, cage(COWL), M.cowlR, M.cowlL, 'UpperCowl');
  grp.add(mesh(cage(NOSE), M.nose, 'NoseCowl'));
  grp.add(mesh(cage(TANK), M.tank, 'FuelTank'));
  grp.add(mesh(cage(TANKFRONT), M.tankBlack, 'TankCover'));
  pair(grp, cage(COVER), M.cover, M.cover, 'TankSideCover');
  pair(grp, cage(SIDECOVER), M.tail, M.tail, 'SeatSideCover');
  grp.add(mesh(cage(TAIL), M.tail, 'TailCowl'));
  const fender = new THREE.Group();
  fender.name = 'FrontFender';
  fender.add(mesh(cage(FENDER), M.fender, 'FenderFront'), mesh(fenderRear(M), M.fender, 'FenderRear'));
  const heads = [];
  const bores = [];
  for (const [x, y, z] of [[0.6795, 0.4145, 0.1172], [0.7045, 0.359, 0.1165], [SH.legBolt[0][0] + 0.0087, SH.legBolt[0][1], 0.0765]]) {
    heads.push(bolt(x, y, z, 0.0085, 0.005));
    bores.push(socket(x, y, z, 0.0085, 0.005));
  }
  fender.add(mesh(both(merge(heads)), M.bolt, 'FenderBolts'), mesh(both(merge(bores)), M.engineDark, 'FenderBoltSockets'));
  grp.add(fender);
  return grp;
}
