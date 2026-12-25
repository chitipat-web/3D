// More things that riders really bolt on: what goes into the engine and the
// electrics (they show in the exploded view), the gearing, the bars and the rims.
// Places that differ from bike to bike are handed over by accessory-others.js.
import * as THREE from 'three';
import { extrude, shape, merge, cyl, rod, tube, sweep, rbox, rrect, circlePts, place, lerp } from './geom.js';
import { both, stand, lathe, shooter } from './accessory-parts.js';
import { onBar, turned, local } from './controls.js';
import { FORK_Z, PF, SD, forkAt, withTeeth } from './layout.js';
import { chainLinks, frontSprocket } from './frame.js';
import { rearSprocket } from './chassis.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const X = V(1, 0, 0);
// a part modelled flat at the origin, put at p and tipped by a (nose down: a > 0)
const lay = (g, [x, y, z = 0], a = 0) => place(g, { p: [x, y, z], r: [0, 0, -a] });

// ------------------------------------------------------------------ engine
// Panel filter: pleated cotton between two wire nets, in a moulded rim.
export function airFilter(at, tip = 0) {
  const [L, W, H] = [0.196, 0.136, 0.026];
  const rim = extrude(shape(rrect(L, W, 0.022, 6), [rrect(L - 0.022, W - 0.022, 0.014, 6).reverse()]), H, 0.0028, 3, 6).rotateX(-Math.PI / 2);
  const n = 30;
  const [pos, idx] = [[], []];
  for (let i = 0; i < 2 * n; i++) {
    const x = (k) => -(L - 0.02) / 2 + ((L - 0.02) * k) / (2 * n);
    const y = (k) => (k % 2 ? 1 : -1) * 0.0085;
    const k = pos.length / 3;
    for (const [q, z] of [[i, -1], [i, 1], [i + 1, 1], [i + 1, -1]]) pos.push(x(q), y(q), (z * (W - 0.02)) / 2);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const pleats = new THREE.BufferGeometry();
  pleats.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pleats.setIndex(idx);
  pleats.computeVertexNormals();
  const wire = [];
  for (const y of [-0.0096, 0.0096]) {
    for (let i = 1; i < 12; i++) wire.push(rod(V(lerp(-L / 2, L / 2, i / 12), y, -W / 2 + 0.01), V(lerp(-L / 2, L / 2, i / 12), y, W / 2 - 0.01), 0.0005, 5));
    for (let i = 1; i < 9; i++) wire.push(rod(V(-L / 2 + 0.01, y, lerp(-W / 2, W / 2, i / 9)), V(L / 2 - 0.01, y, lerp(-W / 2, W / 2, i / 9)), 0.0005, 5));
  }
  return { rim: lay(rim, at, tip), pleats: lay(pleats, at, tip), wire: lay(merge(wire), at, tip) };
}

// Race engine control unit: a finned casting with two connectors and its loom.
// tight: no room for the loom in front of it
export function racePlug(at, tip = 0, tight = false) {
  const body = [rbox(0.122, 0.02, 0.086, 0.004, 4)];
  for (let i = 0; i < 9; i++) body.push(rbox(0.0032, 0.006, 0.072, 0.0012, 2).translate(-0.05 + i * 0.0085, 0.0115, 0));
  for (const [x, z] of [[-0.066, 0.034], [-0.066, -0.034], [0.066, 0.034], [0.066, -0.034]]) body.push(cyl(0.0075, 0.0075, 0.006, 20).translate(x, -0.006, z), rbox(0.014, 0.006, 0.015, 0.0015).translate(x * 0.93, -0.006, z));
  const plug = [-0.021, 0.021].flatMap((z) => [rbox(0.022, 0.0165, 0.035, 0.0025, 3).translate(0.069, 0.001, z), rbox(0.014, 0.0205, 0.039, 0.003, 3).translate(0.086, 0.001, z)]);
  const loom = (tight ? [] : [-0.021, 0.021]).map((z) => tube([V(0.09, 0.001, z), V(0.102, -0.001, z * 0.9), V(0.109, -0.012, z * 0.7), V(0.108, -0.034, z * 0.45)], 0.0056, 26, 10));
  const steel = [[-0.066, 0.034], [-0.066, -0.034], [0.066, 0.034], [0.066, -0.034]].map(([x, z]) => cyl(0.0042, 0.0046, 0.004, 18).translate(x, -0.0015, z));
  const label = new THREE.PlaneGeometry(0.044, 0.0165).rotateX(-Math.PI / 2).translate(0.041, 0.0103, 0);
  return Object.fromEntries(Object.entries({ body, plug, loom, steel, label: [label] }).filter(([, l]) => l.length).map(([k, l]) => [k, lay(merge(l).scale(0.88, 0.88, 0.88), at, tip)]));
}

// Lithium battery: a third of the stock one's weight, with brass posts.
export function battery(at, tip = 0) {
  const box = [rbox(0.112, 0.074, 0.068, 0.0045, 4), rbox(0.1145, 0.012, 0.0705, 0.003, 3).translate(0, 0.0315, 0)];
  const posts = [];
  const steel = [];
  for (const s of [1, -1]) {
    posts.push(rbox(0.0165, 0.013, 0.0165, 0.0018, 2).translate(s * 0.044, 0.0435, 0.022));
    steel.push(cyl(0.0052, 0.0052, 0.0045, 6).translate(s * 0.044, 0.052, 0.022), cyl(0.0074, 0.0074, 0.0012, 20).translate(s * 0.044, 0.0503, 0.022));
  }
  const label = new THREE.PlaneGeometry(0.094, 0.047).translate(0, -0.006, 0.0342);
  const back = new THREE.PlaneGeometry(0.094, 0.047).rotateY(Math.PI).translate(0, -0.006, -0.0342);
  return Object.fromEntries(Object.entries({ box, posts, steel, label: [label, back] }).map(([k, l]) => [k, lay(merge(l), at, tip)]));
}

// Velocity stacks: four spun aluminium trumpets of two lengths on their plate.
export function stacks(at, tip = 0) {
  const horns = [0.1155, 0.0385, -0.0385, -0.1155].map((z, i) => {
    const h = i % 3 ? 0.052 : 0.066; // the inner two are shorter
    return lathe([[0.0212, 0], [0.0216, h * 0.45], [0.0232, h * 0.72], [0.0268, h - 0.0052], [0.0312, h - 0.005], [0.0326, h - 0.0034], [0.0322, h - 0.0008], [0.0296, h], [0.0252, h * 0.92], [0.0212, h * 0.72], [0.0196, h * 0.45], [0.0192, 0]], 44).translate(0, 0, z * 0.68);
  });
  const plate = extrude(shape(rrect(0.062, 0.222, 0.018, 6), [0.1155, 0.0385, -0.0385, -0.1155].map((z) => circlePts(0, z * 0.68, 0.0196, 30, true))), 0.004, 0.0008, 2, 6).rotateX(-Math.PI / 2);
  const bolts = [[0.024, 0.0525], [-0.024, 0.0525], [0.024, -0.0525], [-0.024, -0.0525], [0.024, 0], [-0.024, 0]].map(([x, z]) => cyl(0.0034, 0.0036, 0.004, 14).translate(x, 0.0036, z));
  return { horns: lay(merge(horns), at, tip), plate: lay(plate, at, tip), bolts: lay(merge(bolts), at, tip) };
}

// Oil filler cap: turned, with finger flutes and holes for the lock wire.
// at: where on the right-hand cover
export function oilCap(cover, [x, y]) {
  const hit = shooter([cover], [[x - 0.05, y - 0.05, 0.05], [x + 0.05, y + 0.05, 0.3]])(V(x, y, 0.4), V(0, 0, -1));
  const R = 0.0172;
  const pts = [];
  for (let i = 0; i < 72; i++) {
    const r = R - 0.0016 * Math.max(0, Math.cos((i / 72) * TAU * 9)) ** 2;
    pts.push([r * Math.cos((i / 72) * TAU), r * Math.sin((i / 72) * TAU)]);
  }
  const on = (g) => stand(g, V(x, y, hit ? hit.p.z : 0.18), V(0, 0, 1));
  const cap = [on(extrude(shape(pts), 0.0105, 0.0016, 3, 2).rotateX(-Math.PI / 2).translate(0, 0.0068, 0)), on(lathe([[0.0001, 0.0135], [0.0098, 0.0135], [0.0108, 0.0125], [0.0112, 0.0105]], 40)), on(rbox(0.021, 0.0062, 0.0058, 0.0018, 3).translate(0, 0.0158, 0))];
  const dark = [on(rod(V(-0.0115, 0.0162, 0), V(0.0115, 0.0162, 0), 0.0013, 10)), on(lathe([[0.0178, 0.0014], [0.0186, 0.0006], [0.0178, -0.0006]], 40))];
  return { cap: merge(cap), dark: merge(dark) };
}

// ------------------------------------------------------------------ gearing
// One tooth less in front, two more behind, on a chain of the right length.
export const GEARING = [-1, 2];
export function gearing() {
  return withTeeth(...GEARING, () => {
    const { plates, rollers } = chainLinks(0, true);
    return { plates, rollers, front: frontSprocket(), rear: rearSprocket() };
  });
}

// Quick-shifter: the pressure sensor in the gear rod, with its lead. p: its
// middle, along: the way the rod runs, lead: where the wire goes
export function shiftSensor({ p, along, lead }) {
  const d = V(...along).normalize();
  const on = (g) => stand(g, V(...p), d);
  const body = [on(lathe([[0.0001, -0.019], [0.0062, -0.019], [0.0088, -0.0165], [0.0092, -0.0145], [0.0092, 0.0145], [0.0088, 0.0165], [0.0062, 0.019], [0.0001, 0.019]], 30))];
  const ends = [on(cyl(0.0062, 0.0062, 0.0085, 6).translate(0, 0.0225, 0)), on(cyl(0.0062, 0.0062, 0.0085, 6).translate(0, -0.0225, 0))];
  const wire = tube([V(...p), ...lead.map((q) => V(...q))], 0.0022, 40, 8);
  return { body: merge(body), ends: merge(ends), wire };
}

// ------------------------------------------------------------------ bars
// Everything on the bars is drawn on the ZX-6R's, see bars() in accessory-others.js.

// Clip-ons: a tall split clamp with a riser each, and black tubes to swap after a fall.
export function clipOns() {
  const c = forkAt(0.624);
  const basis = new THREE.Matrix4().makeBasis(PF, new THREE.Vector3().crossVectors(SD, PF), SD);
  const o = [];
  for (let i = 0; i <= 44; i++) {
    const a = ((-152 + (304 * i) / 44) * Math.PI) / 180;
    o.push([0.0365 * Math.cos(a), 0.0365 * Math.sin(a)]);
  }
  o.push([-0.05, 0.0135], [-0.05, -0.0135]);
  const ring = extrude(shape(o, [circlePts(0, 0, 0.0272, 40, true)]), 0.031, 0.0022, 3, 8).applyMatrix4(basis).translate(c.x, c.y, FORK_Z);
  const foot = V(c.x, c.y, FORK_Z).addScaledVector(PF, 0.012).add(V(0, 0, 0.026));
  const arm = sweep([foot, foot.clone().lerp(onBar(0.03), 0.4).add(V(0.006, 0.006, 0.004)), onBar(0.036), onBar(0.06)], (t) => rrect(lerp(0.031, 0.0285, t), lerp(0.031, 0.0285, t), lerp(0.006, 0.0138, t), 5), { steps: 22, up: SD });
  const lip = turned([[0.0112, 0.0585], [0.0148, 0.0585], [0.0154, 0.0592], [0.0154, 0.0622], [0.0148, 0.063], [0.0112, 0.063]], 36);
  const zb = new THREE.Vector3().crossVectors(SD, PF);
  const bolts = [];
  for (const h of [-0.0085, 0.0085]) {
    const p = V(c.x, c.y, FORK_Z).addScaledVector(PF, -0.0445).addScaledVector(SD, h);
    bolts.push(rod(p.clone().addScaledVector(zb, -0.0165), p.clone().addScaledVector(zb, 0.0165), 0.0044, 18));
  }
  const tubeG = rod(onBar(0.045), onBar(0.245), 0.0111, 24);
  return { clamps: merge([ring, arm, lip].flatMap(both)), bars: merge(both(tubeG)), bolts: merge(bolts.flatMap(both)) };
}

// Race switches: two small pods with coloured buttons, and a slim throttle housing.
export function raceSwitches() {
  const pod = (w) => local(rbox(w, 0.03, 0.0335, 0.0085, 5));
  const strap = turned([[0.0112, 0.0745], [0.0162, 0.0745], [0.0168, 0.0752], [0.0168, 0.0868], [0.0162, 0.0875], [0.0112, 0.0875]], 32);
  const button = (t, u, b, r = 0.0056) => {
    const out = onBar(0, 0.35, 1).sub(onBar(0, 0, 0));
    return stand(lathe([[0.0001, 0.0042], [r * 0.72, 0.0042], [r, 0.0032], [r, 0]], 22), onBar(t, u, b), out);
  };
  const flip = (g) => both(g)[1];
  const left = pod(0.036).translate(...onBar(0.081, 0.002, 0.012).sub(onBar(0, 0, 0)).toArray());
  const right = pod(0.026).translate(...onBar(0.081, 0.002, 0.012).sub(onBar(0, 0, 0)).toArray());
  const L = [[0.071, 0.009], [0.0912, 0.009], [0.071, -0.006], [0.0912, -0.006]].map(([t, u]) => flip(button(t, u, 0.0282)));
  const R = [button(0.081, 0.0095, 0.0282, 0.0062), button(0.081, -0.0062, 0.0282, 0.0062)];
  // throttle housing with two cable nipples
  const drum = turned([[0.0112, 0.0945], [0.0215, 0.0945], [0.0232, 0.096], [0.0232, 0.1115], [0.0215, 0.113], [0.0112, 0.113]], 44);
  const nips = [0.004, -0.008].map((b) => rod(onBar(0.1037, 0.012, b - 0.012), onBar(0.0985, 0.031, b - 0.026), 0.0042, 14));
  return { pods: merge([left, right].map((g, i) => (i ? g : flip(g))).concat(both(strap), [drum], nips)), red: merge([L[0], R[0]]), green: merge([L[1], R[1]]), blue: merge([L[2]]), yellow: merge([L[3]]) };
}

// Heated grips: smooth rubber with a pattern of bars, a control with its light,
// and the leads.
export function heatedGrips() {
  const prof = [[0.0112, 0.117], [0.0226, 0.1175], [0.0231, 0.119], [0.0226, 0.1212], [0.0186, 0.123], [0.0182, 0.13]];
  for (let t = 0.134; t < 0.215; t += 0.0135) prof.push([0.0182, t], [0.0189, t + 0.0012], [0.0189, t + 0.0085], [0.0182, t + 0.0097]);
  prof.push([0.0182, 0.2235], [0.0204, 0.2262], [0.0208, 0.2285], [0.0204, 0.2305], [0.0112, 0.231]);
  const rubber = both(turned(prof, 44));
  const [, unit] = both(local(rbox(0.024, 0.012, 0.018, 0.0035, 4).translate(0.055, 0.0205, 0.004)));
  const [, key] = both(local(rbox(0.0125, 0.0028, 0.0095, 0.0012, 3).translate(0.0535, 0.0272, 0.004)));
  const lamps = [0, 1, 2].map((i) => both(local(rbox(0.0022, 0.0016, 0.0022, 0.0006, 2).translate(0.0633, 0.0269, -0.0015 + i * 0.0045)))[1]);
  const leads = both(tube([onBar(0.119, -0.021, 0.006), onBar(0.108, -0.03, -0.006), onBar(0.075, -0.034, -0.012), onBar(0.035, -0.03, -0.016), V(0.47, 0.86, 0.09)], 0.0026, 44, 8));
  return { rubber: merge(rubber), unit: merge([unit, ...leads]), key, lamps: merge(lamps) };
}

// USB socket on a stay beside the top yoke, its flap open.
export function usbSocket() {
  const c = V(0.4, 0.94, -0.062);
  const n = V(-0.55, 0.835, -0.05).normalize();
  const on = (g) => stand(g, c, n);
  const body = [on(lathe([[0.0001, -0.024], [0.0118, -0.024], [0.0132, -0.022], [0.0132, 0.0005], [0.0158, 0.0016], [0.0162, 0.0032], [0.0162, 0.0062], [0.0152, 0.0074], [0.0134, 0.0074], [0.0128, 0.0052], [0.0001, 0.0052]], 40)), on(rbox(0.0035, 0.004, 0.012, 0.001, 2).translate(-0.0172, 0.0062, 0)), on(lathe([[0.0001, -0.0016], [0.0148, -0.0016], [0.0156, -0.0008], [0.0156, 0.0008], [0.0148, 0.0016], [0.0001, 0.0016]], 36).rotateZ(1.95).translate(-0.0232, 0.0208, 0))];
  const ports = [0.0042, -0.0042].map((x) => on(rbox(0.0042, 0.0016, 0.0125, 0.0008, 2).translate(x, 0.0056, 0)));
  const frame = [0.0042, -0.0042].map((x) => on(rbox(0.0062, 0.0008, 0.0145, 0.0004, 2).translate(x, 0.0055, 0)));
  const stay = [sweep([c.clone().addScaledVector(n, -0.012), V(0.405, 0.918, -0.075), V(0.405, 0.913, -0.088)], () => rrect(0.013, 0.003, 0.001, 2), { steps: 14, up: X }), on(lathe([[0.0133, -0.0195], [0.0168, -0.0195], [0.0168, -0.0135], [0.0133, -0.0135]], 32))];
  const lead = tube([c.clone().addScaledVector(n, -0.022), V(0.425, 0.905, -0.06), V(0.47, 0.88, -0.055), V(0.5, 0.82, -0.05)], 0.0026, 30, 8);
  return { body: merge(body), ports: merge(ports), frame: merge(frame), stay: merge(stay), lead };
}

// Billet reservoir for the brake fluid: turned, with a sight glass. It takes in
// the place of the stock cup and its cap.
export function reservoir(at, n = [0, 1, -0.06], size = 1) {
  const c = V(...at);
  const dir = V(...n).normalize();
  const on = (g) => stand(g.scale(size, size, size), c, dir);
  const R = 0.0302;
  const ribs = [[0.0001, -0.003], [0.0125, -0.003], [0.0195, 0.001], [R - 0.0045, 0.008]];
  for (const h of [0.0095, 0.0165, 0.0235]) ribs.push([R - 0.0012, h], [R, h + 0.0008], [R, h + 0.0046], [R - 0.0012, h + 0.0054]);
  ribs.push([R - 0.0012, 0.031], [R - 0.0012, 0.0355]);
  const body = on(lathe(ribs, 64));
  const lid = [on(lathe([[R - 0.002, 0.0355], [R + 0.0006, 0.0362], [R + 0.0012, 0.0375], [R + 0.0012, 0.0492], [R, 0.0512], [R - 0.006, 0.0545], [0.0001, 0.0555]], 64))];
  for (let i = 0; i < 12; i++) lid.push(on(rbox(0.0026, 0.0115, 0.0046, 0.001, 2).translate(R + 0.0012, 0.0432, 0).rotateY((i / 12) * TAU)));
  // the glass looks at the rider
  const look = V(-1, 0.12, 0).normalize();
  const g = c.clone().addScaledVector(dir, 0.0205 * size).addScaledVector(look, (R - 0.0012) * size);
  const glass = stand(lathe([[0.0001, 0.0022], [0.0072, 0.0022], [0.0078, 0.0016], [0.0078, -0.002]], 30).scale(size, size, size), g.clone(), look);
  const ring = stand(lathe([[0.0076, -0.002], [0.0076, 0.0026], [0.0098, 0.0026], [0.0106, 0.0018], [0.0106, -0.003]], 34).scale(size, size, size), g.clone(), look);
  return { body: merge([body, ring]), lid: merge(lid), glass };
}

// ------------------------------------------------------------------ wheels
// Reflecting tape right round both edges of a rim. z: where the rim's edge is
export function rimTape(front) {
  const z = front ? 0.0507 : 0.0762;
  const n = 120;
  const list = [];
  for (const s of [1, -1]) for (const [r0, r1] of [[0.2217, 0.2282]]) {
    const [pos, nor, uv, idx] = [[], [], [], []];
    for (let i = 0; i <= n; i++) {
      const a = (s * i * TAU) / n;
      for (const r of [r0, r1]) {
        pos.push(r * Math.cos(a), r * Math.sin(a), s * z);
        nor.push(0, 0, s);
        uv.push(i / 4, r === r0 ? 0 : 1);
      }
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    list.push(g);
  }
  return merge(list);
}

// Fork guards: a curved carbon shield in front of each stanchion, on two bands
// round the foot. They go up and down with the wheel.
export function forkGuards() {
  const c = (s) => forkAt(s).add(V(0, 0, FORK_Z));
  const basis = new THREE.Matrix4().makeBasis(PF, new THREE.Vector3().crossVectors(SD, PF), SD);
  const arc = (r, a, s) => V(r * Math.cos(a), r * Math.sin(a), 0).applyMatrix4(basis).add(c(s));
  const [pos, uv, idx] = [[], [], []];
  const [n, m] = [26, 20];
  for (const r of [0.0352, 0.0338]) {
    const k0 = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const u = i / n;
      const wide = lerp(1.25, 0.62, Math.max(0, u - 0.55) / 0.45); // drawn in at the top
      const a = (j / m - 0.5) * 2 * wide;
      const s = lerp(0.075, 0.2, u) - 0.012 * (1 - Math.cos(a)) * (u > 0.5 ? 1 : -1);
      pos.push(...arc(r, a, s).toArray());
      uv.push((a * r) / 0.026, s / 0.026);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = k0 + i * (m + 1) + j;
      const q = [a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1];
      idx.push(...(r > 0.0345 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const bands = [0.086, 0.108].map((s) => {
    const o = [];
    for (let i = 0; i <= 56; i++) o.push([0.0366 * Math.cos((i / 56) * TAU), 0.0366 * Math.sin((i / 56) * TAU)]);
    return extrude(shape(o.slice(0, -1), [circlePts(0, 0, 0.0345, 40, true)]), 0.0065, 0.0006, 1, 4).applyMatrix4(basis).translate(...c(s).toArray());
  });
  return { shell: merge(both(g)), bands: merge(bands.flatMap(both)) };
}
