// Accessories of the rolling parts: brakes, wheels and suspension. Generic
// shapes without any maker's design or marks, on the model's own mounts.
import * as THREE from 'three';
import { sweep, merge, mirrorZ, cyl, rod, tube, extrude, shape, circlePts, place, rbox, rrect, lerp, latheZ } from './geom.js';
import { both, stand, lathe, weave } from './accessory-parts.js';
import { petalRing, carrierShape, hoseRuns, forge, poly, smoothed, px, DISC_Z } from './brakes.js';
import { rimGeometry, hubGeometry } from './chassis.js';
import { armLines } from './castings.js';
import { FA, SD, FORK_Z, S_FORK_TOP, forkAt } from './layout.js';

const { smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const face = (g, x, y, z, s = 1) => place(g, { r: [(s * Math.PI) / 2, 0, 0], p: [x, y, z] }); // +Y turned to face z

// ------------------------------------------------------------- floating discs
// Round, cross-drilled rotors on ten half-round drive bobbins each, held by
// slim milled carriers.
export function floatingDiscs() {
  const tabs = 10;
  const twist = 0.2;
  const disc = extrude(petalRing({ R: 0.1555, Ri: 0.1165, lobes: 30, wave: 0, tabs, rBob: 0.1045, rTab: 0.0112, twist, hr: 0.0031, holes: [[0.1492, 0], [0.1418, 0.2], [0.1344, 0.4], [0.127, 0.6], [0.1492, 0.5], [0.1418, 0.7]] }), 0.0055, 0.0004, 1, 4).translate(0, 0, -0.00275);
  const carrier = extrude(carrierShape({ rHub: 0.034, rRing: 0.0585, rOut: 0.0965, rBob: 0.1035, lug: 0.0098, tabs, arm: 0.0092, twist }), 0.0085, 0.0012, 2, 4).translate(0, 0, -0.00425);
  const [rotors, carriers, steel, dark] = [[], [], [], []];
  for (const s of [-1, 1]) {
    const z = s * DISC_Z;
    rotors.push(disc.clone().translate(0, 0, z));
    carriers.push(carrier.clone().translate(0, 0, z - s * 0.0005), face(cyl(0.0578, 0.0578, 0.006, 48, true), 0, 0, z + s * 0.002));
    for (let k = 0; k < tabs; k++) {
      const [x, y] = pol(0.1045, (k / tabs) * TAU + twist);
      steel.push(latheZ([[0.0028, -0.0062], [0.0062, -0.0062], [0.0068, -0.0054], [0.0068, 0.0054], [0.0062, 0.0062], [0.0028, 0.0062]], 22).translate(x, y, z));
      dark.push(face(cyl(0.003, 0.003, 0.0112, 12), x, y, z));
    }
    for (let k = 0; k < 5; k++) {
      const [x, y] = pol(0.0495, (k / 5) * TAU + 0.35);
      steel.push(face(cyl(0.0066, 0.0076, 0.006, 20), x, y, z + s * 0.0068, s));
      dark.push(face(cyl(0.0033, 0.0033, 0.001, 6), x, y, z + s * 0.01));
    }
  }
  // the ring the wheel-speed sensor reads
  const slots = [circlePts(0, 0, 0.0605, 48, true)];
  for (let k = 0; k < 44; k++) slots.push(circlePts(...pol(0.0655, (k / 44) * TAU), 0.0021, 6, true));
  dark.push(extrude(shape(circlePts(0, 0, 0.0705, 64), slots), 0.0016, 0, 1, 4).translate(0, 0, -DISC_Z + 0.0075));
  return { rotors: merge(rotors), carriers: merge(carriers), steel: merge(steel), dark: merge(dark) };
}

// ------------------------------------------------------------------- calipers
// Monobloc machined from solid: two domes for the pistons on each side, a
// ribbed bridge with a window over the pads, and the stock radial mounting.
export function calipers() {
  const [body, rings, bolts, dark] = [[], [], [], []];
  const axis = DISC_Z;
  // both halves alike, but the inner one is flatter: it has to clear the spokes
  const flange = [[305, 463], [312, 457.5], [331, 456], [337, 450.5], [344.5, 453.5], [347, 463], [343.5, 473], [343.5, 498], [347.5, 508], [346.5, 519], [340, 524.5], [331, 521.5], [325, 515.5], [312, 514.5], [306, 506], [304.5, 486]];
  const half = [[306.5, 466.5], [312.5, 460.5], [327, 459.5], [334.5, 463.5], [335.5, 474], [333, 482], [333, 490], [336, 498], [335.5, 509], [327.5, 513.5], [313, 512.5], [307, 505.5], [306, 486]];
  const plate = forge(poly(smoothed(flange)), 0.0225, 0.0032, 3).translate(0, 0, 0.0755);
  const shell = forge(poly(smoothed(half)), 0.031, 0.0045, 4).translate(0, 0, 0.0765);
  body.push(plate, shell, mirrorZ(plate).translate(0, 0, 2 * axis), mirrorZ(forge(poly(smoothed(half)), 0.024, 0.0045, 3).translate(0, 0, 0.0765)).translate(0, 0, 2 * axis));
  for (const [u, v] of [[319.6, 472.8], [320.4, 500.2]]) {
    const [x, y] = px(u, v);
    // dome with a turned step, a coloured ring let into it and a flat cap
    body.push(latheZ([[0.0186, 0.1], [0.0186, 0.1088], [0.0176, 0.1106], [0.0164, 0.1112], [0.0164, 0.1126], [0.0152, 0.1138], [0.0118, 0.1144]], 44).translate(x, y, 0), latheZ([[0.0098, 0.1138], [0.0092, 0.1146], [0.0001, 0.1148]], 36).translate(x, y, 0));
    rings.push(latheZ([[0.0119, 0.1132], [0.0119, 0.1149], [0.0113, 0.1153], [0.0102, 0.1153], [0.0097, 0.1149], [0.0097, 0.1132]], 40).translate(x, y, 0));
    dark.push(latheZ([[0.0165, 0.111], [0.0165, 0.1115]], 40).translate(x, y, 0));
  }
  // cooling ribs over the back, and the bridge with its window
  for (let i = 0; i < 7; i++) {
    const v = 465 + i * 6.8;
    body.push(rod(V(...px(303.4, v), 0.09), V(...px(303.4, v), 0.1035), 0.0022, 10), rod(V(...px(303.4, v), 2 * axis - 0.09), V(...px(303.4, v), 2 * axis - 0.1), 0.0022, 10));
  }
  for (const a of [[[333, 460], [345, 458], [346, 470], [334, 473]], [[333, 501], [344, 503], [346, 516], [336, 518]]]) body.push(extrude(poly(a), 0.05, 0.002, 2, 6).translate(0, 0, axis));
  body.push(rod(V(...px(341, 487), 0.044), V(...px(341, 487), 0.092), 0.0042, 14));
  dark.push(rod(V(...px(341, 487), 0.092), V(...px(341, 487), 0.0962), 0.0056, 6));
  // radial mounting bolts, banjo, bleeder with its cap
  for (const [u, v, r, z] of [[336, 453.8, 0.0058, 0.1085], [340, 517.6, 0.0058, 0.1085], [300, 507, 0.0075, 0.1185]]) {
    const [x, y] = px(u, v);
    bolts.push(face(cyl(r * 0.92, r, 0.007, 20), x, y, z));
    dark.push(face(cyl(r * 0.48, r * 0.48, 0.001, 6), x, y, z + 0.0037));
  }
  body.push(rod(V(...px(327, 459), 0.095), V(...px(326, 444), 0.098), 0.0062, 14));
  bolts.push(rod(V(...px(321, 443), 0.1), V(...px(332, 440), 0.1), 0.0056, 6), rod(V(...px(311, 460), 0.1), V(...px(308, 452), 0.1), 0.0034, 6));
  dark.push(rod(V(...px(308, 452.4), 0.1), V(...px(305.6, 446.5), 0.1), 0.0038, 12));
  const m = (l) => merge(l.flatMap(both));
  // a word on the outer face, between the domes and the bridge
  const label = [-1, 1].map((s) => {
    const g = new THREE.PlaneGeometry(0.052, 0.0088);
    const [x, y] = px(331, 486.8);
    return s > 0 ? g.rotateZ(1.53).translate(x, y, 0.1077) : g.rotateY(Math.PI).rotateZ(-1.61).translate(x, y, -0.1077);
  });
  return { body: m(body), rings: m(rings), bolts: m(bolts), dark: m(dark), label: merge(label) };
}

// -------------------------------------------------------- braided steel lines
const wound = (points, r, steps) => {
  const g = tube(points, r, steps, 14);
  const l = new THREE.CatmullRomCurve3(points, false, 'centripetal').getLength();
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (l / 0.0052), uv.getY(i) * 4);
  return g;
};
// runs: (side) => the hose and the sensor lead of that bike
export function brakeLines(runs = hoseRuns) {
  const [braid, ends, leads] = [[], [], []];
  // a turned sleeve over the end of a line, between p and q
  const sleeve = (p, q) => {
    const n = q.clone().sub(p);
    return stand(lathe([[0.0036, 0], [0.0056, 0.0004], [0.0056, 0.0065], [0.0046, 0.0075], [0.0046, 0.0115], [0.0052, 0.012], [0.0052, 0.02], [0.0036, 0.0212]], 20), p.clone(), n);
  };
  for (const s of [-1, 1]) {
    const { line, lead } = runs(s);
    braid.push(wound(line, 0.0036, 60));
    ends.push(sleeve(line[0], line[1]));
    ends.push(rod(line[0].clone().add(V(-0.0055, -0.002, 0)), line[0].clone().add(V(0.0055, 0.002, 0)), 0.0085, 20));
    leads.push(tube(lead, 0.0026, 40, 6));
  }
  // the one from the master cylinder on the bars, over the stock hose
  const bar = [V(0.49208, 0.91936, 0.11864), V(0.52008, 0.92136, 0.10664), V(0.56, 0.875, 0.09), V(0.575, 0.8, 0.078), V(0.585, 0.71, 0.07)];
  return { front: { braid: merge(braid), ends: merge(ends), leads: merge(leads) }, bar: { braid: wound(bar, 0.005, 60), ends: sleeve(bar[0], bar[1]) } };
}

// ----------------------------------------------------- carbon brake air ducts
// A scoop beside each fork leg that leads cool air back to the caliper.
export function brakeDucts() {
  const dx = FA.x - 0.7; // they hang on the front axle
  const path = [V(0.818, 0.377, 0.139), V(0.785, 0.375, 0.1445), V(0.735, 0.369, 0.15), V(0.68, 0.361, 0.1515), V(0.628, 0.352, 0.147), V(0.592, 0.345, 0.133)].map((p) => p.setX(p.x + dx));
  // a D lying on its side: flat towards the wheel, round outside, wide open in front
  const ring = (t, d) => {
    const open = 1 - smoothstep(t, 0, 0.42);
    const h = lerp(0.043, 0.086, open) - d;
    const w = lerp(0.02, 0.036, open) + 0.006 * smoothstep(t, 0.7, 1) - d;
    return [...Array(28)].map((_, i) => {
      const a = (i / 28) * TAU;
      const [c, q] = [Math.cos(a), Math.sin(a)];
      return [(h / 2) * Math.sign(c) * Math.abs(c) ** 0.62, (w / 2) * Math.sign(q) * Math.abs(q) ** (q > 0 ? 0.42 : 0.95)];
    });
  };
  // the mouth is cut at a slant, its upper edge ahead of the lower one
  const shell = (d) => {
    const g = sweep(path, (t) => ring(t, d), { steps: 40, up: V(0, 1, 0), caps: false });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.42 * (p.getY(i) - 0.377) * smoothstep(p.getX(i) - dx, 0.735, 0.82));
    g.computeVertexNormals();
    return g;
  };
  const outer = shell(0);
  const flip = shell(0.0034);
  const n = 28;
  const { position } = outer.attributes;
  const lip = tube([...Array(n)].map((_, i) => V(position.getX(i), position.getY(i), position.getZ(i)).lerp(V(flip.attributes.position.getX(i), flip.attributes.position.getY(i), flip.attributes.position.getZ(i)), 0.5)), 0.0018, 84, 8, true);
  const ix = flip.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; // seen from inside
  flip.computeVertexNormals();
  // two stays to the fork foot
  const stay = [[0.7, 0.335], [0.652, 0.385]].map(([x, y]) => rod(V(x + dx, y, 0.118), V(x + dx, y, 0.147), 0.0045, 12));
  return { shell: weave(merge([outer, flip].flatMap(both))), lip: merge(both(lip)), stay: merge(stay.flatMap(both)) };
}

// -------------------------------------------------------------- carbon wheels
// Five hollow spokes that fork towards the rim, on an aluminium hub.
export function carbonWheel(front) {
  const spokes = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + (front ? 0.31 : 0.1);
    const at = (r, b) => V(r * Math.cos(a + b), r * Math.sin(a + b), 0);
    const oval = (w, d) => [...Array(20)].map((_, i) => {
      const q = (i / 20) * TAU;
      const [c, s] = [Math.cos(q), Math.sin(q)];
      return [(d / 2) * Math.sign(c) * Math.abs(c) ** 0.7, (w / 2) * Math.sign(s) * Math.abs(s) ** 0.8];
    });
    const deep = front ? 0.036 : 0.05;
    spokes.push(sweep([at(0.04, 0), at(0.08, 0), at(0.128, 0)], (t) => oval(lerp(0.033, 0.026, smoothstep(t, 0, 0.6)) + 0.006 * smoothstep(t, 0.6, 1), lerp(deep, deep * 0.8, t)), { steps: 14, up: V(0, 0, 1) }));
    for (const s of [1, -1]) {
      const path = [at(0.103, s * 0.02), at(0.126, s * 0.05), at(0.156, s * 0.135), at(0.182, s * 0.21), at(0.1965, s * 0.246)];
      spokes.push(sweep(path, (t) => oval(lerp(0.021, 0.0165, smoothstep(t, 0, 0.5)) + 0.014 * smoothstep(t, 0.74, 1) ** 2, lerp(deep * 0.8, deep * 0.56, t) + 0.012 * smoothstep(t, 0.8, 1)), { steps: 24, up: V(0, 0, 1) }));
    }
  }
  const rim = rimGeometry(front);
  const { uv } = rim.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 50, uv.getY(i) * (front ? 14 : 18));
  return { spokes: weave(merge(spokes)), rim, hub: merge([hubGeometry(front), latheZ([[0.03, front ? -0.02 : -0.028], [0.0615, front ? -0.02 : -0.028], [0.0625, -0.012], [0.0625, 0.012], [0.0615, front ? 0.02 : 0.028], [0.03, front ? 0.02 : 0.028]], 48)]) };
}

// ----------------------------------------------------------------- suspension
// Adjusters on top of the fork legs.
export function forkCaps() {
  const [ring, knob] = [[], []];
  const c = forkAt(S_FORK_TOP).add(V(0, 0, FORK_Z)).addScaledVector(SD, -0.002);
  const teeth = [];
  for (let i = 0; i < 24; i++) for (const [r, o] of [[0.0125, 0], [0.0134, 0.3], [0.0134, 0.7]]) teeth.push(pol(r, ((i + o) / 24) * TAU));
  ring.push(stand(lathe([[0.0001, 0], [0.0238, 0], [0.0248, 0.0012], [0.0248, 0.0068], [0.0232, 0.0084], [0.0165, 0.0088], [0.0158, 0.0076], [0.0001, 0.0076]], 40), c, SD));
  knob.push(stand(extrude(shape(teeth), 0.009, 0.0008, 2, 2).rotateX(-Math.PI / 2).translate(0, 0.0118, 0), c, SD));
  knob.push(stand(cyl(0.0052, 0.0058, 0.006, 6).translate(0, 0.0186, 0), c, SD));
  return { ring: merge(ring.flatMap(both)), knob: merge(knob.flatMap(both)) };
}

// Rear shock with a threaded collar, a fat spring and a reservoir across the
// frame, where the stock one lies.
// top and bot: its two eyes; can: the middle of the reservoir lying across the
// bike, with its two ends; more: what else the ZX-6R's reservoir carries
export function rearShock({ top = V(-0.115, 0.6, 0), bot = V(-0.205, 0.37, 0), can = [-0.277, 0.566], ends = [-0.095, 0.08], more = armLines, hose = [V(-0.262, 0.572, 0.1), V(-0.2, 0.6, 0.085), V(-0.135, 0.61, 0.035)] } = {}) {
  const dir = bot.clone().sub(top).normalize();
  const long = bot.distanceTo(top) - 0.247; // longer than the ZX-6R's
  const on = (h) => top.clone().addScaledVector(dir, h);
  const gold = [stand(lathe([[0.0001, -0.014], [0.018, -0.014], [0.025, -0.006], [0.0265, 0.002], [0.0265, 0.028], [0.0235, 0.031], [0.0235, 0.118], [0.021, 0.121], [0.0001, 0.121]], 36), top, dir)];
  const thread = [];
  for (let h = 0.033; h < 0.06; h += 0.0022) thread.push([0.0236, h], [0.0246, h + 0.0011]);
  const black = [stand(lathe([...thread, [0.0236, 0.061]], 36), top, dir)];
  const collar = [stand(lathe([[0.024, 0.052], [0.0365, 0.052], [0.0375, 0.0535], [0.0375, 0.0595], [0.0365, 0.061], [0.024, 0.061]], 40), top, dir), stand(lathe([[0.008, 0.2235], [0.0345, 0.2235], [0.036, 0.226], [0.036, 0.232], [0.012, 0.236]], 40).translate(0, long, 0), top, dir)];
  const rodG = rod(on(0.11), bot, 0.0085, 20);
  const coil = [];
  const turns = 6 + Math.round(long * 26);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  for (let i = 0; i <= turns * 24; i++) {
    const a = (i / 24) * TAU;
    coil.push(V(0.0318 * Math.cos(a), 0.066 + (0.153 + long) * (i / (turns * 24)), 0.0318 * Math.sin(a)).applyQuaternion(q).add(top));
  }
  // reservoir, its end cap with the two clickers, and the hose to the shock
  const [e0, e1] = ends;
  gold.push(face(lathe([[0.0001, e0], [0.0245, e0], [0.0258, e0 + 0.0015], [0.0258, e1 - 0.0015], [0.0245, e1], [0.0001, e1]], 40), ...can, 0));
  black.push(...more(), face(lathe([[0.0001, 0], [0.0262, 0], [0.0268, 0.001], [0.0268, 0.0125], [0.0258, 0.0138], [0.0135, 0.0142], [0.0001, 0.0142]], 40), ...can, e0 + 0.0115, -1));
  collar.push(face(lathe([[0.0001, 0], [0.0085, 0], [0.0092, 0.0008], [0.0092, 0.006], [0.0082, 0.007], [0.0001, 0.007]], 24), ...can, e0 - 0.0022, -1));
  black.push(tube([V(...can, e1), ...hose, V(top.x - 0.003, top.y + 0.004, 0.018)], 0.0055, 40, 10));
  return { gold: merge(gold), black: merge(black), collar: merge(collar), rod: rodG, spring: tube(coil, 0.0056, turns * 24, 10) };
}
