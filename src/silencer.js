// Silencer with its polished end cap, and the moulded guard that wraps the
// front of it, sculpted on points triangulated from the studio photos.
import * as THREE from 'three';
import { cage } from './cage.js';
import { loft, merge, cyl, tube, rod, place, flipGeometry, kf, lerp } from './geom.js';
import { PT } from './points.js';

const V = (a) => new THREE.Vector3(...a);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};

// closed section: corners [a (up), z, radius] rounded with short arcs
export function rounded(corners, seg = 5) {
  const out = [];
  const n = corners.length;
  corners.forEach(([a, z, r], i) => {
    const P = [a, z];
    const A = corners[(i + n - 1) % n];
    const B = corners[(i + 1) % n];
    const u = [A[0] - P[0], A[1] - P[1]];
    const w = [B[0] - P[0], B[1] - P[1]];
    const lu = Math.hypot(...u);
    const lw = Math.hypot(...w);
    const pa = [P[0] + (u[0] / lu) * r, P[1] + (u[1] / lu) * r];
    const pb = [P[0] + (w[0] / lw) * r, P[1] + (w[1] / lw) * r];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      out.push([0, 1].map((j) => (1 - t) ** 2 * pa[j] + 2 * (1 - t) * t * P[j] + t * t * pb[j]));
    }
  });
  return out;
}

// point and normal of a mesh's outer face seen from the right, at side view x, y
export function onFace(geo, x, y, from = 1) {
  const ray = new THREE.Raycaster(V([x, y, from]), V([0, 0, -Math.sign(from)]));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const h = ray.intersectObject(m)[0];
  if (!h) return null;
  const n = h.face.normal.clone();
  if (n.z * from < 0) n.negate();
  return { p: h.point, n };
}
// a turned part (built along +Y) set on that face
export function setOn(geo, x, y, part, lift = 0) {
  const h = onFace(geo, x, y);
  if (!h) return null;
  part.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), h.n));
  const c = h.p.addScaledVector(h.n, lift);
  part.translate(c.x, c.y, c.z);
  return part;
}

export function buildSilencer(M, grp) {
  // canister axis and frame (a up across the axis, z towards the right)
  const A = V([-0.562, 0.406, 0]);
  const dir = V([-0.88, 0.475, 0]).normalize();
  const up = V([0.475, 0.88, 0]).normalize();
  const at = (s, a, z) => A.clone().addScaledVector(dir, s).addScaledVector(up, a).setZ(z).toArray();
  const sec = (k, dz = 0) => rounded([
    [-0.076 * k, 0.205 + dz, 0.03], [0.07 * k, 0.262 + dz, 0.02], [0.097 * k, 0.222 + dz, 0.022], [0.092 * k, 0.142, 0.02], [-0.045 * k, 0.118, 0.028], [-0.084 * k, 0.15, 0.025],
  ]);
  // the end is cut obliquely: shortest at the top edge
  const sEnd = kf([[-0.1, 0.318], [-0.076, 0.334], [-0.03, 0.367], [0.03, 0.374], [0.075, 0.362], [0.105, 0.35]]);
  const grow = (s) => 1 + 0.05 * (s / 0.33);
  const cap = 0.036; // depth of the polished cap
  const ring = (f, k = 1, dz = 0) => sec(1, dz).map(([a, z]) => {
    const s = f(a);
    const g = grow(s) * k;
    const zc = 0.186;
    return at(s, a * g, zc + (z - zc) * g);
  });
  // under the guard the canister is drawn in a little; the guard's rear edge
  // runs obliquely across it
  const edge = kf([[-0.08, -0.05], [-0.038, -0.031], [0, -0.012], [0.054, 0.034], [0.07, 0.085], [0.089, 0.165], [0.1, 0.2]]);
  // its rows of corners follow that edge, so that the step there is clean
  const wide = (pts) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.011));
    return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]);
  });
  const outline = wide(sec(1));
  const body = [];
  for (const [part, n] of [[0, 7], [1, 6], [2, 26]]) {
    for (let i = part ? 1 : 0; i <= n; i++) {
      body.push(outline.map(([a, z]) => {
        const E = edge(a);
        const s = [() => lerp(-0.075, E - 0.012, i / n), () => lerp(E - 0.012, E + 0.003, i / n), () => lerp(E + 0.003, sEnd(a) - cap, i / n)][part]();
        const k = grow(s) * (1 - 0.085 * (1 - THREE.MathUtils.smoothstep(s, E - 0.012, E + 0.003)) - 0.3 * THREE.MathUtils.smoothstep(-s, -0.06, 0.075));
        return at(s, a * k, 0.186 + (z - 0.186) * k);
      }));
    }
  }
  const orient = (g, outward = true) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    let d = 0;
    for (let i = 0; i < p.count; i += 7) {
      const q = new THREE.Vector3().fromBufferAttribute(p, i).sub(A);
      const c = A.clone().addScaledVector(dir, q.dot(dir)).setZ(0.186);
      d += new THREE.Vector3().fromBufferAttribute(n, i).dot(new THREE.Vector3().fromBufferAttribute(p, i).sub(c));
    }
    return d < 0 === outward ? flipGeometry(g) : g;
  };
  grp.add(mesh(orient(loft(body, { closed: true, su: 1, sv: 1 })), M.brushed, 'Silencer'));
  // end cap: a small step, a polished band turning in over a thick rim, then
  // a deep recess narrowing to the outlet
  const e = (d, k) => ring((a) => sEnd(a) - d, k);
  const capG = loft([e(cap, 1), e(cap, 1.006), e(cap - 0.002, 1.008), e(0.012, 1.0), e(0.004, 0.985), e(0, 0.955), e(0.0005, 0.9), e(0.004, 0.875)], { closed: true, su: 1, sv: 1 });
  grp.add(mesh(orient(capG), M.exhaustTip, 'SilencerEndCap'));
  const recess = loft([e(0.004, 0.876), e(0.014, 0.83), e(0.05, 0.7)], { closed: true, su: 1, sv: 1 });
  grp.add(mesh(orient(recess, false), M.exhaustTip, 'SilencerRecess'));
  // dark floor and the outlet: a rounded triangle standing on its point
  const floorPts = e(0.049, 0.72).map(V);
  const c = floorPts.reduce((s, p) => s.add(p), V([0, 0, 0])).multiplyScalar(1 / floorPts.length);
  const fan = (pts, mid) => {
    const pos = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      pos.push(...mid.toArray(), ...p.toArray(), ...q.toArray());
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0).dot(dir) < 0) return flipGeometry(g);
    return g;
  };
  grp.add(mesh(fan(floorPts, c), M.engineBlack, 'SilencerFace'));
  const tri = (k, d) => rounded([[0.05 * k, 0.186 + 0.033 * k, 0.017 * k], [0.05 * k, 0.186 - 0.03 * k, 0.017 * k], [-0.058 * k, 0.186 - 0.004 * k, 0.017 * k]], 6).map(([a, z]) => V(at(sEnd(a) - d, a + 0.006, z)));
  const loop = (pts) => [...pts, pts[0].clone()];
  grp.add(mesh(merge([tube(loop(tri(1, 0.016)), 0.0028, 70, 8), tube(loop(tri(0.72, 0.022)), 0.0022, 70, 8)]), M.exhaustTip, 'SilencerOutlet'));
  const funnel = loft([tri(1, 0.016).map((p) => p.toArray()), tri(0.98, 0.046).map((p) => p.toArray())], { closed: true, su: 1, sv: 1 });
  const funnel2 = loft([tri(0.72, 0.022).map((p) => p.toArray()), tri(0.7, 0.046).map((p) => p.toArray())], { closed: true, su: 1, sv: 1 });
  grp.add(mesh(merge([funnel, funnel2]), M.exhaustHot2, 'SilencerPipe'));

  // ---- moulded guard
  const p = { ...PT };
  const add = (a, b) => a.map((v, k) => v + b[k]);
  Object.assign(p, {
    ga: [-0.709, 0.588, 0.232], gb: [-0.684, 0.606, 0.203], gb2: [-0.68, 0.604, 0.17], ga2: [-0.712, 0.594, 0.205],
    gd: [-0.598, 0.525, 0.257], gd1: [-0.654, 0.557, 0.248], ge: [-0.551, 0.462, 0.268], gm: [-0.553, 0.4, 0.252], gf: [-0.553, 0.358, 0.226], gq: [-0.54, 0.335, 0.185], gq2: [-0.52, 0.327, 0.14],
    gt1: [-0.624, 0.567, 0.219], gt: [-0.566, 0.529, 0.226], gh: [-0.489, 0.482, 0.224],
    gu1: [-0.62, 0.566, 0.17], gu: [-0.56, 0.532, 0.17], gh2: [-0.49, 0.49, 0.17],
    gc1: [-0.518, 0.412, 0.2475], gcm: [-0.42, 0.37, 0.214], gc2: [-0.328, 0.33, 0.174], gx: [-0.42, 0.342, 0.202],
    gr1: [-0.478, 0.442, 0.225], grm: [-0.4, 0.391, 0.204], gr2: [-0.329, 0.341, 0.174], gn: [-0.45, 0.45, 0.186], gtm: [-0.385, 0.398, 0.168], gj: [-0.319, 0.333, 0.16],
    gk: [-0.47, 0.324, 0.198], gl: [-0.385, 0.308, 0.178], gk2: [-0.46, 0.312, 0.15], gl2: [-0.38, 0.3, 0.135], gj2: [-0.322, 0.318, 0.135], gn2: [-0.452, 0.456, 0.145], gtn: [-0.385, 0.402, 0.13],
  });
  p.gbolt = [-0.496, 0.379, 0.2405];
  const guard = cage({
    pts: p, levels: 4, thick: 0.0035, round: 0.0015, out: { from: [-0.5, 0.4, 0.05] }, fair: 0, pin: Object.keys(p),
    faces: [
      ['ga', 'gb', 'ga2'], ['ga2', 'gb', 'gb2'], ['ga', 'gd1', 'gt1', 'gb'], ['gd1', 'gd', 'gt', 'gt1'], ['gd', 'ge', 'gh', 'gt'], ['gb', 'gt1', 'gu1', 'gb2'], ['gt1', 'gt', 'gu', 'gu1'], ['gt', 'gh', 'gh2', 'gu'],
      ['ge', 'gm', 'gbolt', 'gc1'], ['gm', 'gf', 'gk', 'gbolt'], ['gbolt', 'gk', 'gl', 'gx'], ['gc1', 'gbolt', 'gx', 'gcm'], ['gx', 'gl', 'gj', 'gc2'], ['gcm', 'gx', 'gc2'],
      ['ge', 'gc1', 'gr1', 'gh'], ['gc1', 'gcm', 'grm', 'gr1'], ['gcm', 'gc2', 'gr2', 'grm'], ['gc2', 'gj', 'gr2'],
      ['gh', 'gr1', 'gn'], ['gr1', 'grm', 'gtm', 'gn'], ['grm', 'gr2', 'gj', 'gtm'], ['gh', 'gn', 'gn2', 'gh2'], ['gn', 'gtm', 'gtn', 'gn2'],
      ['gf', 'gq', 'gk'], ['gq', 'gq2', 'gk2', 'gk'], ['gk', 'gk2', 'gl2', 'gl'], ['gl', 'gl2', 'gj2', 'gj'],
    ],
    crease: [[2, 'gb', 'gt1', 'gt', 'gh'], [2.2, 'gc1', 'gcm', 'gc2'], [1.6, 'gr1', 'grm', 'gr2'], [1.4, 'gh', 'gr1'], [1.2, 'gf', 'gk', 'gl', 'gj'], [1.4, 'gh', 'gn', 'gtm', 'gj'], [2, 'ga', 'gb', 'gb2']],
    corner: ['ga', 'gb'],
  });
  grp.add(mesh(guard, M.heatGuard, 'SilencerCover'));
  // recessed bolt, small rear bolt, three moulded slots
  const cups = [];
  const heads = [];
  for (const [x, y, r] of [[-0.496, 0.379, 0.0125], [-0.452, 0.44, 0.0085]]) {
    const cup = new THREE.TorusGeometry(r, 0.0018, 8, 32).rotateX(Math.PI / 2);
    const c1 = setOn(guard, x, y, cup, 0.0002);
    if (c1) cups.push(c1);
    const c2 = setOn(guard, x, y, cyl(r * 0.98, r * 0.98, 0.0012, 28), 0.0004);
    if (c2) heads.push(c2);
    const c3 = setOn(guard, x, y, cyl(r * 0.52, r * 0.58, 0.005, 20), 0.002);
    if (c3) cups.push(c3);
  }
  grp.add(mesh(merge(cups), M.frame, 'GuardBolts'));
  grp.add(mesh(merge(heads), M.ventDark, 'GuardBoltWells'));
  const slots = [];
  for (const [a, b] of [['sl1', 'sl2'], ['sl3', 'sl4'], ['sl5', 'sl6']]) {
    const f0 = onFace(guard, PT[a][0], PT[a][1]);
    const f1 = onFace(guard, PT[b][0], PT[b][1]);
    if (f0 && f1) slots.push(rod(f0.p.addScaledVector(f0.n, 0.0002), f1.p.addScaledVector(f1.n, 0.0002), 0.0015, 6));
  }
  if (slots.length) grp.add(mesh(merge(slots), M.ventDark, 'GuardSlots'));
  // clamp and weld-coloured pipe end below the canister
  grp.add(mesh(place(cyl(0.031, 0.031, 0.016, 32), { p: [-0.5, 0.352, 0.165], r: [0, 0, 1.05] }), M.steel, 'SilencerClamp'));
}
