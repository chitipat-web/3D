// Mechanical parts that the Yamaha YZF-R6 and the Honda CBR600RR are put
// together from: wheels, discs, castings from traced outlines, engine covers,
// silencers, footrests. Each bike's own file gives the shapes.
import * as THREE from 'three';
import { latheZ, sweep, rrect, shape, circlePts, extrude, rbox, cyl, rod, tube, place, merge, mirrorZ, loft, lerp } from './geom.js';
import { TYRE, tyreProfile, tyrePicture, rimGeometry, hubGeometry, rearSprocket } from './chassis.js';
import { petalRing, carrierShape, DISC_Z } from './brakes.js';
import { sideCover, coverFace } from './engine.js';
import { RA } from './layout.js';

const TAU = Math.PI * 2;
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
export const V = (x, y, z) => (x && x.isVector3 ? x.clone() : Array.isArray(x) ? new THREE.Vector3(...x) : new THREE.Vector3(x, y, z));
export const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};
export const both = (g) => merge([g, mirrorZ(g)]);
// rounds the corners of an outline; a point [x, y, 1] keeps its corner
export const round = (pts, r = 0.006) => {
  const out = [];
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    if (p[2]) return out.push([p[0], p[1]]);
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ka = Math.min(r, la * 0.45) / la;
    const kb = Math.min(r, lb * 0.45) / lb;
    const A = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka];
    const B = [p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb];
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      out.push([0, 1].map((k) => (1 - t) ** 2 * A[k] + 2 * (1 - t) * t * p[k] + t * t * B[k]));
    }
  });
  return out;
};
// a casting from a side-view outline, its faces at z0 (inside) and z1; lean
// moves it in z with height or length: z += lean(x, y)
export function slab(outline, z0, z1, { holes = [], bevel = 0.003, seg = 3, lean = null, r = 0.006 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape(round(outline, r), holes.map((h) => round(h, r))), { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 10 });
  g.translate(0, 0, z0 + bevel);
  if (lean) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + lean(p.getX(i), p.getY(i)));
    g.computeVertexNormals();
  }
  return g;
}
// socket-head bolt lying on a face at z, looking out along +z
export const bolt = (x, y, z, r = 0.007, h = 0.006) => latheZ([[r * 0.52, h * 0.3], [r * 0.52, h], [r * 0.86, h], [r, h * 0.75], [r, 0], [0.0001, 0]].reverse(), 22).translate(x, y, z);
export const socket = (x, y, z, r = 0.007, h = 0.006) => latheZ([[0.0001, h * 0.32], [r * 0.53, h * 0.32]].reverse(), 6).translate(x, y, z);

// ------------------------------------------------------------------ wheels
// W: spokes [[angle at the hub, angle at the rim], ...] and their shape,
// front disc { R, Ri, bobbins, holes, carrier: material name }
export function sportWheel(M, front, W) {
  const grp = new THREE.Group();
  grp.name = front ? 'FrontWheel' : 'RearWheel';
  const T = front ? TYRE.front : TYRE.rear;
  const tyreMat = M.tire.clone();
  const picture = tyrePicture(T);
  if (picture) {
    tyreMat.map = tyreMat.bumpMap = picture;
    tyreMat.bumpScale = 1.6;
    tyreMat.color.set('#3f3b38');
  }
  grp.add(mesh(latheZ(tyreProfile(T), 144), tyreMat, 'Tyre'));
  const parts = [rimGeometry(front), hubGeometry(front)];
  const S = W.spoke;
  // one bar of a spoke between two points [radius, angle], w0 and w1 half wide
  const bar = (p, q, w0, w1, root, foot, valley) => {
    const path = [];
    const A = V(...pol(...p), 0);
    const B = V(...pol(...q), 0);
    for (let i = 0; i <= 30; i++) path.push(A.clone().lerp(B, 0.5 - 0.5 * Math.cos(Math.PI * (i / 30))));
    parts.push(sweep(path, (k) => {
      const u = 0.5 - 0.5 * Math.cos(Math.PI * k);
      const at = A.clone().lerp(B, u);
      const t = THREE.MathUtils.clamp((Math.hypot(at.x, at.y) - 0.046) / 0.1495, 0, 1);
      const r = Math.max(0, 1 - t / 0.2) ** 2;
      const f = Math.max(0, (t - 0.72) / 0.28) ** 2.4;
      const d = lerp(front ? 0.02 : 0.03, front ? 0.013 : 0.02, t) + f * (front ? 0.007 : 0.014);
      const w = lerp(w0, w1, u) + r * root + (W.tree ? Math.max(0, (t - 0.84) / 0.16) ** 2 : f) * foot;
      const e = Math.min(0.0024, w * 0.3);
      // valley down the middle of each face, crisp edges
      const v = valley * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.8;
      const quarter = [[d - v, 0.0004], [d - v * 0.55, w * 0.5], [d, w - e * 1.6], [d - 0.0012, w - e * 0.5], [d - 0.0055, w]];
      return [...quarter, ...quarter.slice().reverse().map(([x, y]) => [-x, y]), ...quarter.map(([x, y]) => [-x, -y]), ...quarter.slice().reverse().map(([x, y]) => [x, -y])];
    }, { spline: false, up: V(0, 0, 1) }));
  };
  if (W.tree) { // spokes that fork like a Y
    const Y = W.tree;
    for (let k = 0; k < Y.n; k++) {
      const a = (front ? Y.front : Y.rear) + (k * TAU) / Y.n;
      bar([0.046, a], [Y.fork, a], Y.stem, Y.stem * 0.8, 0.01, 0, 0.004);
      for (const s of [-1, 1]) bar([Y.fork - 0.007, a + s * 0.022], [0.1965, a + s * Y.spread], Y.arm * 1.25, Y.arm, 0, 0.007, 0.0008);
    }
  } else for (const [a0, a1] of front ? W.front : W.rear) bar([0.046, a0], [0.1955, a1], S.hub, S.rim, S.root, S.foot, S.valley);
  if (W.abs) { // slotted wheel-speed rings, on the right
    const [r0, r1, n, z, mat] = front ? W.abs.front : W.abs.rear;
    const slots = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const h = (0.3 * Math.PI) / n;
      const m = (r1 - r0) * 0.2;
      slots.push([[r0 + m, a - h], [r0 + m, a + h], [r1 - m, a + h], [r1 - m, a - h]].map((q) => pol(...q)));
    }
    grp.add(mesh(extrude(shape(circlePts(0, 0, r1, 90), [circlePts(0, 0, r0 - 0.006, 60, true), ...slots]), 0.0024, 0.0003, 1, 4).translate(0, 0, z), M[mat], front ? 'FrontSpeedRing' : 'RearSpeedRing'));
    if (!front) grp.add(mesh(latheZ([[r0, z - 0.001], [r1, z - 0.001]].reverse(), 60), M.ventDark, 'RearSpeedRingGround'));
  }
  grp.add(mesh(merge(parts), M.wheel, 'Rim'));
  grp.add(mesh(place(cyl(0.0125, 0.0125, front ? 0.244 : 0.31, 20), { r: [Math.PI / 2, 0, 0] }), M.chrome, 'Axle'));
  if (front) {
    const D = W.disc;
    const n = D.bobbins;
    const tw = 0.3;
    const rb = D.Ri - 0.0135;
    const ring = extrude(petalRing({ R: D.R, Ri: D.Ri, lobes: D.lobes, wave: 0, tabs: n, rBob: rb, twist: tw, hr: D.hr || 0.0034, holes: D.holes }), 0.005, 0.0004, 1, 4);
    const carr = D.bars ? barCarrier({ rb, ...D.bars, phase: tw + D.bars.spread }) : extrude(carrierShape({ rHub: 0.034, rRing: 0.057, rOut: rb - 0.007, rBob: rb - 0.001, tabs: n, twist: tw, arm: D.arm || 0.0085 }), 0.006, 0.0008, 1, 4);
    const [discs, carriers, bobs, cores] = [[], [], [], []];
    for (const s of [-1, 1]) {
      const z = s * DISC_Z;
      discs.push(ring.clone().translate(0, 0, z));
      carriers.push(carr.clone().translate(0, 0, z - s * 0.0035), place(cyl(0.056, 0.056, 0.006, 48, true), { r: [Math.PI / 2, 0, 0], p: [0, 0, z + s * 0.001] }));
      for (let k = 0; k < n; k++) {
        const [x, y] = pol(rb, (k / n) * TAU + tw);
        bobs.push(latheZ([[0.0034, 0.0056], [0.0066, 0.0064], [0.0076, 0.0054], [0.0076, -0.0054], [0.0066, -0.0064], [0.0034, -0.0056]].reverse(), 24).translate(x, y, z));
        cores.push(place(cyl(0.0036, 0.0036, 0.0106, 12), { r: [Math.PI / 2, 0, 0], p: [x, y, z] }));
      }
      for (let k = 0; k < 5; k++) {
        const [x, y] = pol(0.0475, (k / 5) * TAU + 0.35);
        bobs.push(place(cyl(0.0064, 0.007, 0.005, 20), { r: [(s * Math.PI) / 2, 0, 0], p: [x, y, z + s * 0.0045] }));
        cores.push(place(cyl(0.0032, 0.0032, 0.001, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, z + s * 0.0072] }));
      }
    }
    grp.add(mesh(merge(discs), M.disc, 'BrakeDiscs'));
    grp.add(mesh(merge(carriers), M[D.carrier], 'DiscCarriers'));
    grp.add(mesh(merge(bobs), M.bolt, 'DiscBobbins'));
    grp.add(mesh(merge(cores), M.engineDark, 'DiscBobbinCores'));
    return grp;
  }
  // rear: plain drilled disc on its own five-bolt carrier, sprocket, cush drive
  const holes = [];
  if (W.rearHoles) for (const [r, o, m, h] of W.rearHoles) for (let k = 0; k < m; k++) holes.push(circlePts(...pol(r, ((k + o) / m) * TAU), h, 14, true));
  else for (let k = 0; k < 24; k++) for (const [r, o] of [[0.103, 0], [0.0935, 0.5], [0.084, 0]]) if (r > 0.09 || k % 2 === 0) holes.push(circlePts(...pol(r, ((k + o) / 24) * TAU), 0.0036, 10, true));
  const inner = [];
  for (let i = 0; i < 120; i++) inner.push(pol(0.074 - (W.rearHoles ? 0 : 0.021) * Math.max(0, Math.cos((i / 120) * TAU * 5)) ** 3, (i / 120) * TAU));
  grp.add(mesh(extrude(shape(circlePts(0, 0, 0.11, 96), [inner.reverse(), ...holes]), 0.005, 0.0004, 1, 4).translate(0, 0, 0.09), M.disc, 'RearDisc'));
  grp.add(mesh(W.rearHub ? latheZ([[0.03, 0.083], [0.076, 0.083], [0.076, 0.0868], [0.074, 0.0882], [0.05, 0.0885], [0.046, 0.094], [0.03, 0.094]], 60) : latheZ([[0.03, 0.083], [0.052, 0.083], [0.052, 0.0875], [0.044, 0.0885], [0.044, 0.094], [0.03, 0.094]], 48), M[W.rearHub] || M.aluDark, 'RearDiscCarrier'));
  const nuts = [];
  for (let k = 0; k < 5; k++) nuts.push(place(cyl(0.0062, 0.0068, 0.005, 18), { r: [Math.PI / 2, 0, 0], p: [...pol(W.rearHub ? 0.066 : 0.0575, (k / 5) * TAU), W.rearHub ? 0.0905 : 0.095] }));
  for (let k = 0; k < 6; k++) nuts.push(place(cyl(0.0068, 0.0072, 0.007, 18), { r: [Math.PI / 2, 0, 0], p: [...pol(0.0505, (k / 6) * TAU), -0.103] }));
  grp.add(mesh(rearSprocket(), M.sprocket, 'RearSprocket'));
  grp.add(mesh(latheZ([[0.03, -0.096], [0.06, -0.096], [0.065, -0.09], [0.065, -0.07], [0.05, -0.065], [0.03, -0.065]], 40), M.aluDark, 'CushDrive'));
  grp.add(mesh(merge(nuts), M.bolt, 'SprocketNuts'));
  return grp;
}

// flat bar with round ends between two points, w0 and w1 wide
export function strut(p, q, w0, w1, z0, z1, bevel = 0.0008) {
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const pts = [];
  for (let i = 0; i <= 8; i++) pts.push([p[0] + (w0 / 2) * Math.cos(a + Math.PI / 2 + (i / 8) * Math.PI), p[1] + (w0 / 2) * Math.sin(a + Math.PI / 2 + (i / 8) * Math.PI)]);
  for (let i = 0; i <= 8; i++) pts.push([q[0] + (w1 / 2) * Math.cos(a - Math.PI / 2 + (i / 8) * Math.PI), q[1] + (w1 / 2) * Math.sin(a - Math.PI / 2 + (i / 8) * Math.PI)]);
  const g = new THREE.ExtrudeGeometry(shape(pts), { depth: z1 - z0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 4 });
  return g.translate(0, 0, z0 + bevel);
}
function armCarrier(rb, n, phase, w) {
  const g = [latheZ([[0.034, -0.003], [0.062, -0.003], [0.0632, -0.0018], [0.0632, 0.0018], [0.062, 0.003], [0.034, 0.003]], 60)];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + phase;
    const b = a + TAU / n;
    // arms broad at the hub, in pairs that lean towards each other
    const lean = (k % 2 ? 1 : -1) * 0.085;
    g.push(strut(pol(0.058, a + lean), pol(rb - 0.002, a), w * 2.3, w * 1.25, -0.0035, 0.0035));
    g.push(place(cyl(0.0098, 0.0098, 0.0062, 26), { r: [Math.PI / 2, 0, 0], p: [...pol(rb, a), 0] }));
    // the rim between two bobbins sags inwards
    const m = [0.32, 0.68].map((t) => pol(rb - 0.0095, a + (b - a) * t));
    g.push(strut(pol(rb - 0.003, a), m[0], w * 0.8, w * 0.62, -0.0028, 0.0028), strut(m[0], m[1], w * 0.62, w * 0.62, -0.0028, 0.0028), strut(m[1], pol(rb - 0.003, b), w * 0.62, w * 0.8, -0.0028, 0.0028));
  }
  return merge(g);
}
// disc carrier of bars: from five hub bolts two arms each to the bobbins,
// and a rim piece joining neighbours
// (single: ten arms straight out from a broad hub, one to each bobbin)
export function barCarrier({ rb, n = 5, phase, spread, w = 0.0095, rim = true, single = false }) {
  if (single) return armCarrier(rb, n, phase, w);
  const g = [latheZ([[0.034, -0.003], [0.057, -0.003], [0.0585, -0.0015], [0.0585, 0.0015], [0.057, 0.003], [0.034, 0.003]], 56)];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + phase;
    const h = pol(0.054, a);
    for (const s of [-1, 1]) g.push(strut(h, pol(rb - 0.002, a + s * spread), w * 1.9, w * 1.25, -0.003, 0.003));
    if (rim) {
      const a1 = a + spread;
      const a2 = a + TAU / n - spread;
      const m = pol(rb - 0.012, (a1 + a2) / 2);
      g.push(strut(pol(rb - 0.004, a1), m, w * 1.1, w * 0.95, -0.003, 0.003), strut(m, pol(rb - 0.004, a2), w * 0.95, w * 1.1, -0.003, 0.003));
      const o = pol(rb - 0.012, a);
      g.push(strut(pol(rb - 0.008, a - spread), o, w * 1.0, w * 0.9, -0.003, 0.003), strut(o, pol(rb - 0.008, a + spread), w * 0.9, w * 1.0, -0.003, 0.003));
    }
    g.push(place(cyl(0.011, 0.011, 0.007, 24), { r: [Math.PI / 2, 0, 0], p: [...h, 0] }));
  }
  return merge(g);
}

// ----------------------------------------------------------- engine covers
// a round cast cover on the right (s 1) or left (s -1) with `n` bolts, and
// ribs or steps on top; returns its face height for parts that sit on it
export function cover(out, { x, y, z, r, depth, s = 1, n = 8, a0 = 0.2, boss = 0.38 }) {
  out.cover.push(sideCover(x, y, s * z, r, s * depth, s, boss));
  for (let k = 0; k < n; k++) {
    const [bx, by] = pol(r * 1.045, (k / n) * TAU + a0);
    const lug = place(cyl(0.0068, 0.0076, depth * 0.55, 16), { r: [Math.PI / 2, 0, 0], p: [x + bx, y + by, z + depth * 0.27] });
    const head = bolt(x + bx, y + by, z + depth * 0.54, 0.0052, 0.005);
    out.cover.push(s > 0 ? lug : mirrorZ(lug));
    out.bolt.push(s > 0 ? head : mirrorZ(head));
  }
  return (px, py) => s * (z + depth * coverFace(Math.hypot(px - x, py - y) / r, boss));
}

// ---------------------------------------------------------------- silencer
// a body lofted along its axis: rows [centre, half width across, half height,
// corner 0..1], the frame leaning with `across` and `up`
export function canister(rows, { across, up, seg = 40 }) {
  const X = V(across).normalize();
  const Y = V(up).normalize();
  const ring = ([c, w, h, k]) => Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * TAU;
    const p = 2 / lerp(2, 5.5, k); // superellipse
    const u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** p * w;
    const v = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** p * h;
    return V(c).addScaledVector(X, u).addScaledVector(Y, v).toArray();
  });
  const g = loft(rows.map(ring), { closed: true, su: 1, sv: 3 });
  // outwards whatever the frame's handedness
  const q = g.attributes.position;
  const n = g.attributes.normal;
  const c0 = V(rows[0][0]);
  const axis = V(rows[rows.length - 1][0]).sub(c0).normalize();
  let sum = 0;
  for (let i = 0; i < q.count; i += 7) {
    const d = V(q.getX(i), q.getY(i), q.getZ(i)).sub(c0);
    d.addScaledVector(axis, -d.dot(axis));
    sum += d.x * n.getX(i) + d.y * n.getY(i) + d.z * n.getZ(i);
  }
  if (sum < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    g.computeVertexNormals();
  }
  return g;
}

// ------------------------------------------------------------- small parts
// a bead of weld: a row of flattened drops along the points
export function weld(pts, r = 0.004) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p)));
  const n = Math.round(c.getLength() / (r * 0.9));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(new THREE.SphereGeometry(r, 7, 5).scale(1, 1, 0.55).translate(...c.getPointAt(i / n).toArray()));
  return merge(out);
}

// folding footrest with knurled aluminium peg and its feeler
export function footpeg(alu, dark, a, b, s) {
  const A = V(a[0], a[1], s * a[2]);
  const B = V(b[0], b[1], s * b[2]);
  const d = B.clone().sub(A);
  const l = d.length();
  d.normalize();
  const at = (t) => A.clone().addScaledVector(d, t * l);
  alu.push(rod(at(-0.08), at(0.2), 0.0115, 16), rod(at(0.16), at(1), 0.0088, 14));
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d);
  for (let i = 0; i < 13; i++) alu.push(new THREE.TorusGeometry(0.0084, 0.0021, 5, 14).applyQuaternion(q).translate(...at(0.24 + i * 0.058).toArray()));
  // feeler: a slim peg hanging from the tip
  alu.push(rod(at(0.96), at(0.96).add(V(-0.012, -0.036, s * 0.003)), 0.0036, 10), new THREE.SphereGeometry(0.0052, 12, 8).translate(...at(0.96).add(V(-0.012, -0.038, s * 0.003)).toArray()));
  dark.push(place(cyl(0.0048, 0.0048, 0.034, 10), { p: at(0).toArray() }));
}

// slotted heel guard
export function heelGuard(outline, z0, z1, slots, lean) {
  return slab(outline, z0, z1, { holes: slots.map(([x, y, l, a, w = 0.0032]) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push(P(l / 2 + w * Math.cos(-Math.PI / 2 + (i / 6) * Math.PI), w * Math.sin(-Math.PI / 2 + (i / 6) * Math.PI)));
    for (let i = 0; i <= 6; i++) pts.push(P(-l / 2 + w * Math.cos(Math.PI / 2 + (i / 6) * Math.PI), w * Math.sin(Math.PI / 2 + (i / 6) * Math.PI)));
    return pts.reverse();
  }), bevel: 0.0008, seg: 1, r: 0.0001, lean });
}

// axle blocks, adjusters and nuts at the ends of the swing arm
export function axleBlocks(M, grp, z, size = [0.05, 0.036], bore = false) {
  const alu = [];
  const steel = [];
  for (const s of [1, -1]) {
    alu.push(place(rbox(size[0], size[1], 0.014, 0.0025), { p: [RA.x, RA.y - 0.001, s * (z - 0.004)], r: [0, 0, 0.03] }));
    steel.push(place(new THREE.TorusGeometry(0.0118, 0.0044, 10, 6), { p: [RA.x, RA.y - 0.001, s * (z + 0.007)] }), place(latheZ([[0.0085, 0], [0.0085, 0.011], [0.0106, 0.011], [0.0106, 0]], 24), { p: [RA.x, RA.y - 0.001, s > 0 ? z + 0.001 : -z - 0.012] }));
    steel.push(rod(V(RA.x + size[0] / 2, RA.y + 0.001, s * (z - 0.004)), V(RA.x + size[0] / 2 + 0.024, RA.y + 0.002, s * (z - 0.004)), 0.0042, 12), place(cyl(0.0072, 0.0072, 0.007, 6), { r: [0, 0, Math.PI / 2], p: [RA.x + size[0] / 2 + 0.012, RA.y + 0.0015, s * (z - 0.004)] }));
  }
  // (bore: a hollow axle, dark inside)
  if (bore) grp.add(mesh(both(latheZ([[0.0085, 0], [0.0001, 0]].reverse(), 24).translate(RA.x, RA.y - 0.001, 0.1556)), M.ventDark, 'RearAxleBore'));
  grp.add(mesh(merge(alu), M.alu, 'ChainAdjusters'));
  grp.add(mesh(merge(steel), M.bolt, 'RearAxleNuts'));
}

export { rod, tube, rbox, cyl, place, merge, mirrorZ, sweep, rrect, latheZ, loft, extrude, shape, circlePts, lerp };
