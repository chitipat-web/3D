// Wings of the Formula One car. Both have flaps that lie down on the straights:
// FrontFlap and RearFlap turn on their own axis.
import * as THREE from 'three';
import { P, wing, plate, blade, mesh, sheet, cap } from './f1-geom.js';
import { kf, merge, mirrorZ, lerp, smooth, cyl, place } from './geom.js';

const both = (g) => merge([g, mirrorZ(g)]);
// the same with a picture of its own for each side: the lower half of the
// canvas on the right, the upper one on the left
const sided = (g) => {
  const l = mirrorZ(g);
  for (const [q, up] of [[g, 0], [l, 0.5]]) {
    const { uv } = q.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 2 + up);
  }
  return merge([g, l]);
};
// writing across a wing: the upper half of its canvas on top, read from in
// front, the lower one underneath, read from behind; v runs along the chord
const across = (wide, x0, x1) => (x, z, up) => {
  const v = Math.min(0.99, Math.max(0.01, (x - x0) / (x1 - x0)));
  return [0.5 + ((up ? -z : z) * 1000) / wide, v / 2 + (up ? 0.5 : 0)];
};
// both halves of a wing that was made for the right side
const winged = (list, place) => {
  const parts = [];
  for (const g of list) for (const q of [g, mirrorZ(g)]) {
    const { position: p, uv } = q.attributes;
    for (let i = 0; i < p.count; i++) uv.setXY(i, ...place((1.7 - p.getX(i)) * 1000, p.getZ(i), uv.getY(i) < 0.5));
    parts.push(q);
  }
  return merge(parts);
};
const ys = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

// ---- in front
const LE = kf([[0, -1222], [110, -1206], [300, -1150], [520, -1068], [690, -996]]);
const TE = kf([[0, -850], [110, -842], [300, -792], [520, -736], [690, -704]]);
const LOW = kf([[0, 88], [120, 86], [260, 78], [420, 74], [560, 82], [690, 112]]); // its front edge
const HIGH = kf([[0, 122], [120, 132], [220, 178], [380, 226], [560, 238], [690, 224]]); // its back edge
const FRONT_END = 676;
// element from share a to share b of the chord
const slice = (a, b, lift, o) => (y) => {
  const [x0, x1, z0, z1] = [LE(y), TE(y), LOW(y), HIGH(y)];
  const z = (t) => z0 + (z1 - z0) * t ** 1.75;
  return { x0: lerp(x0, x1, a), z0: z(a) + lift, x1: lerp(x0, x1, b), z1: z(b), ...o };
};
export const FRONT_FLAP = { x: lerp(LE(400), TE(400), 0.43), z: 128, tilt: 0.2 };
export const REAR_FLAP = { x: 3858, z: 902, tilt: 0.62 };

export function buildFrontWing(M) {
  const g = new THREE.Group();
  g.name = 'FrontWing';
  g.add(mesh(both(wing(ys(0, FRONT_END, 26), slice(0, 0.46, 0, { hollow: 0.07, thick: 0.1 }))), M.wingMain, 'FrontMainPlane'));
  const flap = new THREE.Group();
  flap.name = 'FrontFlap';
  const axis = P(FRONT_FLAP.x, 0, FRONT_FLAP.z);
  flap.position.copy(axis);
  const two = winged([wing(ys(122, FRONT_END - 4, 22), slice(0.43, 0.745, 11, { hollow: 0.08, thick: 0.1 })), wing(ys(128, FRONT_END - 4, 22), slice(0.72, 1, 12, { hollow: 0.07, thick: 0.1 }))], across(1400, -1080, -700));
  flap.add(mesh(two.translate(-axis.x, -axis.y, 0), M.wingFlap, 'FrontFlaps'));
  g.add(flap);

  // endplate, its foot outside and the blade on it
  const lie = (x, z) => FRONT_END + 4 + 26 * smooth(-900, -420, x) - (z - 80) * 0.05;
  const end = [[-1040, 84], [-980, 78], [-560, 78], [-505, 96], [-468, 180], [-470, 286], [-520, 330], [-640, 330], [-760, 312], [-930, 238], [-1022, 150]];
  g.add(mesh(sided(plate(end, lie, 8, { step: 24, uv: (p, side) => (side > 0 ? [((1.7 - p.x) * 1000 + 1040) / 580, (p.y * 1000 - 42 - 78) / 254] : [0.03, 0.5]) })), M.endplate, 'FrontEndplates'));
  const extra = [];
  // foot: a tunnel along the endplate's lower edge
  const rows = ys(-985, -505, 16).map((x) => {
    const t = (x + 985) / 480;
    const w = 190 * smooth(-0.05, 0.4, t);
    const y0 = lie(x, 80);
    return [0, 0.2, 0.45, 0.7, 0.9, 1].map((q) => P(x, y0 + w * q, 80 + 44 * Math.sin(Math.PI * q * 0.86) * smooth(0, 0.5, t) - 4 * q));
  });
  const lower = rows.map((r) => r.map((p) => new THREE.Vector3(p.x, p.y - 0.005, p.z)));
  extra.push(sheet(rows, { flip: true }), sheet(lower, { flip: false }), sheet(rows.map((r, i) => [r[5], lower[i][5]]), { flip: true }), sheet([rows[16], lower[16]], { flip: false }), sheet([rows[0], lower[0]], { flip: true }));
  // diveplane
  extra.push(wing(ys(0, 1, 8), (t) => {
    const x0 = lerp(-905, -800, t);
    return { y: lie(-760, 220) + t * (150 + 0), x0, z0: 196 + 8 * t, x1: x0 + lerp(330, 210, t), z1: 268 + 14 * t, hollow: 0.09, thick: 0.05 };
  }));
  // two strakes under the main plane
  for (const y of [470, 545]) extra.push(plate([[-1020, 62], [-760, 62], [-740, 120], [-880, 112], [-1000, 92]], (x) => y + (x + 1020) * 0.12, 4, { step: 50 }));
  // brackets of the flaps
  for (const y of [300, 520]) extra.push(plate([[-1010, 112], [-820, 150], [-760, 214], [-800, 214], [-905, 166], [-1010, 128]], () => y, 4, { step: 40 }));
  g.add(mesh(both(merge(extra)), M.carbonGloss, 'FrontWingParts'));

  // it hangs from the nose by two pylons
  const pylon = plate([[-1168, 96], [-985, 96], [-985, 178], [-1010, 196], [-1080, 196], [-1130, 170]], (x, z) => 76 - (z - 96) * 0.06, 14, { step: 30 });
  g.add(mesh(both(pylon), M.nosePaint, 'FrontPylons'));
  return g;
}

// ---- behind
export function buildRearWing(M) {
  const g = new THREE.Group();
  g.name = 'RearWing';
  const W = 566;
  const spoon = (y) => smooth(330, 560, y); // the main plane's front edge rises towards its ends
  const main = (y) => ({ x0: 3570 + 12 * spoon(y), z0: 736 + 42 * spoon(y) - 8 * smooth(200, 0, y), x1: 3872, z1: 846 + 10 * spoon(y), hollow: 0.1, thick: 0.1 });
  g.add(mesh(winged([wing(ys(0, W, 26), main)], across(1160, 3570, 3872)), M.rearMain, 'RearMainPlane'));
  const flap = new THREE.Group();
  flap.name = 'RearFlap';
  const axis = P(REAR_FLAP.x, 0, REAR_FLAP.z);
  flap.position.copy(axis);
  const upper = (a, b, o) => (y) => {
    const [x0, z0, x1, z1] = [3842, 862 + 6 * spoon(y), 4020, 922 + 0 * y];
    return { x0: lerp(x0, x1, a), z0: lerp(z0, z1, a ** 1.2) + (a ? 6 : 0), x1: lerp(x0, x1, b), z1: lerp(z0, z1, b ** 1.2), ...o };
  };
  const f = winged([wing(ys(0, W - 6, 20), upper(0, 0.6, { hollow: 0.09, thick: 0.11 })), wing(ys(0, W - 6, 20), upper(0.55, 1, { hollow: 0.08, thick: 0.11 }))], across(1160, 3842, 4020)).translate(-axis.x, -axis.y, 0);
  flap.add(mesh(f, M.rearFlap, 'RearFlaps'));
  g.add(flap);

  // endplates: upright beside the flaps, bent in under them, narrow below
  const wide = kf([[250, 462], [430, 456], [560, 486], [690, 552], [760, 571], [930, 571]]);
  const end = [[3558, 772], [3580, 742], [3600, 700], [3575, 600], [3560, 480], [3566, 300], [3600, 262], [3690, 254], [3860, 262], [3880, 300], [3900, 470], [3962, 640], [4022, 760], [4026, 926], [3990, 934], [3820, 930], [3600, 846]];
  g.add(mesh(sided(plate(end, (x, z) => wide(z), 9, { step: 26, uv: (p, side) => [side > 0 ? ((1.7 - p.x) * 1000 - 3558) / 468 : 0.02, (p.y * 1000 - 42 - 254) / 680] })), M.rearEndplate, 'RearEndplates'));

  const parts = [];
  // one swan-necked pylon from the gearbox over the main plane's front edge
  parts.push(plate([[3440, 380], [3560, 380], [3592, 560], [3640, 690], [3700, 760], [3790, 806], [3780, 838], [3680, 812], [3590, 762], [3520, 660], [3470, 520]], () => 0, 16, { step: 24 }));
  // the lower stay between the endplates
  parts.push(wing(ys(-456, 456, 10), () => ({ x0: 3790, z0: 322, x1: 3880, z1: 344, hollow: 0.05, thick: 0.12 })));
  // brackets that carry the flap
  for (const y of [-190, 190]) parts.push(plate([[3820, 850], [3900, 862], [3990, 900], [3985, 914], [3890, 892], [3820, 872]], () => y, 4, { step: 40 }));
  g.add(mesh(merge(parts), M.carbonGloss, 'RearWingParts'));
  // what moves the flap: a pod on the pylon's top
  const pod = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = 17 * Math.sin(Math.PI * (0.06 + 0.9 * t) ** 0.62) ** 0.7;
    pod.push(Array.from({ length: 17 }, (_, k) => P(3690 + 190 * t, r * 0.9 * Math.sin((k / 16) * Math.PI * 2), 902 + 14 * t + r * Math.cos((k / 16) * Math.PI * 2))));
  }
  g.add(mesh(merge([sheet(pod, { flip: true }), cap(pod[0].slice(0, -1), false), cap(pod[14].slice(0, -1), true), plate([[3730, 846], [3800, 860], [3800, 900], [3735, 894]], () => 0, 8, { step: 40 })]), M.carbonGloss, 'FlapActuator'));
  return g;
}

// tail of the gearbox: crash structure, light, exhaust
export function buildTail(M) {
  const g = new THREE.Group();
  g.name = 'Tail';
  const box = [];
  for (const [x, w, z0, z1] of [[3560, 86, 190, 372], [3700, 72, 214, 362], [3850, 58, 240, 352], [3990, 47, 262, 342], [4040, 44, 268, 338], [4052, 36, 276, 330]]) {
    box.push(Array.from({ length: 29 }, (_, k) => {
      const a = (k / 28) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const e = 0.42;
      return P(x, w * Math.sign(s) * Math.abs(s) ** e, (z0 + z1) / 2 + ((z1 - z0) / 2) * Math.sign(c) * Math.abs(c) ** e);
    }));
  }
  g.add(mesh(merge([sheet(box, { flip: true }), cap(box[5].slice(0, -1), true)]), M.carbonGloss, 'CrashStructure'));
  // the light: rows of red diodes behind a clear cover
  const lamp = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) lamp.push(place(cyl(0.0052, 0.0052, 0.004, 12), { r: [0, 0, Math.PI / 2], p: [1.7 - 4.0535, 0.042 + (283 + i * 10) / 1000, (j - 1) * 0.0135] }));
  g.add(mesh(merge(lamp), M.rainLight, 'RearLight'));
  // the lights on the endplates
  const side = [];
  for (const s of [1, -1]) side.push(plate([[4024, 780], [4031, 780], [4031, 905], [4024, 905]], () => s * 571, 6, { step: 60 }));
  g.add(mesh(merge(side), M.rainLight, 'RearLight'));

  // tailpipe
  const pipe = (r0, r1, x0, x1, z0, z1, y = 0) => {
    const ring = (x, z, r) => Array.from({ length: 41 }, (_, k) => P(x, y + r * Math.sin((k / 40) * Math.PI * 2), z + r * Math.cos((k / 40) * Math.PI * 2)));
    const n = 10;
    const out = Array.from({ length: n + 1 }, (_, i) => ring(lerp(x0, x1, i / n), lerp(z0, z1, i / n), r0));
    const inn = Array.from({ length: n + 1 }, (_, i) => ring(lerp(x1, x0, i / n), lerp(z1, z0, i / n), r1));
    return [sheet(out, { flip: true }), sheet(inn, { flip: true }), sheet([out[n], inn[0]], { flip: true })];
  };
  g.add(mesh(merge(pipe(58, 55.5, 3540, 3826, 452, 474)), M.pipe, 'Tailpipe'));
  const soot = Array.from({ length: 24 }, (_, k) => P(3600, 55 * Math.sin((k / 24) * Math.PI * 2), 457 + 55 * Math.cos((k / 24) * Math.PI * 2)));
  g.add(mesh(cap(soot, false), M.inside, 'TailpipeDark'));
  g.add(mesh(merge([blade(P(3700, 0, 356), P(3740, 0, 414), 0.05, 0.007), blade(P(3790, 24, 418), P(3800, 40, 346), 0.02, 0.006), blade(P(3790, -24, 418), P(3800, -40, 346), 0.02, 0.006)]), M.titanium, 'TailpipeStays'));
  return g;
}
