// Frame pivot castings, the sub-frame side castings under the seat and the
// shock's reservoir, outlined on the calibrated side photos.
import * as THREE from 'three';
import { extrude, shape, place, cyl, merge, tube, rod } from './geom.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// smooth closed outline through the traced points; points marked with a
// third value 1 stay sharp corners
export function smoothOutline(pts, step = 0.004) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const seg = Math.max(1, Math.round(L / step));
    const m1 = p1[2] ? [p2[0] - p1[0], p2[1] - p1[1]] : [0, 1].map((k) => (p2[k] - p0[k]) * (L / (L + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]))));
    const m2 = p2[2] ? [p2[0] - p1[0], p2[1] - p1[1]] : [0, 1].map((k) => (p3[k] - p1[k]) * (L / (L + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]))));
    for (let s = 0; s < seg; s++) {
      const t = s / seg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((k) => (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1[k] + (3 * t2 - 2 * t3) * p2[k] + (t3 - t2) * m2[k]));
    }
  }
  return out;
}

// cast slab: smoothed outline with a rounded edge; the outer face is at
// z(x, y) on side s, `t` thick
export function castSlab(outline, s, z, t, r = 0.007, holes = []) {
  const o = smoothOutline(outline);
  // keep the bevel inside the traced outline
  const area = o.reduce((q, p, i) => q + p[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * p[1], 0);
  const inset = (pts, d) => pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length];
    const b = pts[(i + 1) % pts.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
  });
  const g = extrude(shape(inset(o, area > 0 ? r : -r), holes), t - 2 * r, r, 4, 3);
  g.computeBoundingBox();
  const top = g.boundingBox.max.z;
  const p = g.attributes.position;
  const zf = typeof z === 'function' ? z : () => z;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - top + zf(p.getX(i), p.getY(i)));
  if (s < 0) {
    for (let i = 0; i < p.count; i++) p.setZ(i, -p.getZ(i));
    const flat = g.index ? g.toNonIndexed() : g;
    const q = flat.attributes;
    for (const k of Object.keys(q)) {
      const a = q[k];
      const c = a.itemSize;
      for (let i = 0; i < a.count; i += 3) for (let j = 0; j < c; j++) {
        const u = a.array[(i + 1) * c + j];
        a.array[(i + 1) * c + j] = a.array[(i + 2) * c + j];
        a.array[(i + 2) * c + j] = u;
      }
    }
    for (let i = 0; i < q.normal.count; i++) q.normal.setZ(i, -q.normal.getZ(i));
    return flat;
  }
  return g;
}

const ring = (R, r) => new THREE.TorusGeometry(R, r, 10, 40);

// the brake and ABS lines over the swing arm
export const armLines = () => [[-0.075, 0], [0.09, 0.006]].map(([z, d]) => tube([V(-0.18, 0.55, z * 0.9), V(-0.3, 0.592 + d, z), V(-0.37, 0.606 + d, z), V(-0.44, 0.588 + d, z), V(-0.5, 0.548 + d, z * 1.08), V(-0.56, 0.5, z * 1.15)], 0.0042, 50, 8));

export function buildCastings(M, grp, mesh, PIVOT) {
  const cast = [];
  const cover = [];
  const well = [];
  const bolt = [];
  const sock = [];
  for (const s of [1, -1]) {
    // pivot casting: the spar's rear end turning down past the pivot
    cast.push(castSlab([
      [0.03, 0.69, 1], [0.05, 0.63, 1], [-0.004, 0.597], [-0.069, 0.584], [-0.106, 0.562], [-0.124, 0.532], [-0.128, 0.49], [-0.124, 0.462], [-0.113, 0.437], [-0.111, 0.413], [-0.12, 0.382], [-0.128, 0.345], [-0.134, 0.308], [-0.142, 0.285], [-0.158, 0.278], [-0.172, 0.286], [-0.175, 0.31], [-0.176, 0.345], [-0.184, 0.385], [-0.184, 0.43], [-0.192, 0.468], [-0.199, 0.505], [-0.203, 0.56], [-0.202, 0.603, 1], [-0.152, 0.66, 1], [-0.09, 0.71, 1],
    ], s, (x, y) => 0.153 - 0.1 * Math.max(0, x + 0.06) ** 1 * 0.2 - 0.02 * THREE.MathUtils.smoothstep(y, 0.6, 0.7), 0.046, 0.0075));
    // flange with the big gusset bolt, a step lower than the spar
    cast.push(castSlab([[-0.146, 0.668], [-0.166, 0.688], [-0.186, 0.686], [-0.198, 0.67], [-0.204, 0.62], [-0.204, 0.59], [-0.15, 0.62]], s, 0.143, 0.02, 0.004));
    cast.push(castSlab([[-0.196, 0.603], [-0.226, 0.6], [-0.244, 0.586], [-0.244, 0.568], [-0.23, 0.557], [-0.196, 0.556]], s, 0.132, 0.022, 0.004));
    // pivot: raised boss, dark recess, polished cap with a socket
    cast.push(place(ring(0.0265, 0.0042), { p: [PIVOT.x, PIVOT.y, s * 0.1525] }));
    well.push(place(cyl(0.025, 0.025, 0.002, 36), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, s * 0.1535] }));
    bolt.push(place(cyl(s > 0 ? 0.021 : 0.017, s > 0 ? 0.0225 : 0.0185, 0.009, s > 0 ? 36 : 6), { r: [(s * Math.PI) / 2, 0, 0], p: [PIVOT.x, PIVOT.y, s * 0.158] }));
    sock.push(place(cyl(0.0095, 0.0095, 0.0012, s > 0 ? 6 : 24), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, s * 0.1628] }));
    // button-head bolts, each in a dark counterbore
    for (const [x, y, z, r] of [[-0.183, 0.664, 0.1435, 0.0095], [-0.227, 0.577, 0.1325, 0.0095], [-0.157, 0.325, 0.1535, 0.0115], [-0.159, 0.293, 0.1535, 0.0075]]) {
      well.push(place(cyl(r * 1.28, r * 1.28, 0.0012, 28), { r: [Math.PI / 2, 0, 0], p: [x, y, s * z] }));
      bolt.push(place(cyl(r * 0.78, r, 0.006, 24), { r: [(s * Math.PI) / 2, 0, 0], p: [x, y, s * (z + 0.003)] }));
      sock.push(place(cyl(r * 0.45, r * 0.45, 0.0012, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, s * (z + 0.0058)] }));
    }
    // sub-frame side casting under the seat, from the frame back to the
    // pillion hanger bolts and up into the tail
    const zc = (x) => 0.132 - 0.03 * THREE.MathUtils.smoothstep(-x, 0.25, 0.5);
    cover.push(castSlab([[-0.15, 0.665, 1], [-0.196, 0.61, 1], [-0.232, 0.594], [-0.256, 0.606], [-0.29, 0.632], [-0.322, 0.653], [-0.35, 0.664], [-0.385, 0.692], [-0.418, 0.714], [-0.45, 0.735], [-0.5, 0.775, 1], [-0.46, 0.8, 1], [-0.36, 0.75], [-0.3, 0.725], [-0.25, 0.706], [-0.2, 0.69], [-0.15, 0.68, 1]], s, zc, 0.02, 0.005));
    // raised ledge along the lower rail between the two hanger bolts
    cover.push(castSlab([[-0.33, 0.7], [-0.345, 0.69], [-0.395, 0.729], [-0.43, 0.752], [-0.42, 0.765], [-0.38, 0.742]], s, (x) => zc(x) + 0.0045, 0.012, 0.003));
  }
  cast.push(place(cyl(0.03, 0.03, 0.21, 28), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, 0] }));
  grp.add(mesh(merge(cast), M.frame, 'PivotCastings'));
  grp.add(mesh(merge(cover), M.frame, 'SubFrameCastings'));
  grp.add(mesh(merge(well), M.engineBlack, 'BoltRecesses'));
  grp.add(mesh(merge(bolt), M.bolt, 'FrameBolts'));
  grp.add(mesh(merge(sock), M.engineDark, 'FrameBoltSockets'));

  // shock reservoir lying across the frame, its machined cap on the left,
  // the preload adjuster under it and the brake/ABS lines over the arm
  const res = [];
  const cap = [];
  res.push(place(cyl(0.0245, 0.0245, 0.17, 36), { r: [Math.PI / 2, 0, 0], p: [-0.277, 0.566, -0.005] }));
  res.push(place(ring(0.0225, 0.0035), { p: [-0.277, 0.566, -0.09] }), place(ring(0.022, 0.0035), { p: [-0.277, 0.566, 0.08] }));
  cap.push(place(cyl(0.0195, 0.0205, 0.006, 36), { r: [-Math.PI / 2, 0, 0], p: [-0.277, 0.566, -0.0925] }));
  res.push(place(cyl(0.013, 0.013, 0.05, 24), { r: [Math.PI / 2, 0, 0], p: [-0.25, 0.528, -0.07] }));
  cap.push(place(cyl(0.0125, 0.0135, 0.006, 24), { r: [-Math.PI / 2, 0, 0], p: [-0.25, 0.528, -0.098] }));
  res.push(place(cyl(0.0035, 0.0035, 0.001, 12), { r: [Math.PI / 2, 0, 0], p: [-0.277, 0.566, -0.0958] }));
  res.push(...armLines());
  res.push(rod(V(-0.262, 0.545, 0.03), V(-0.23, 0.5, 0.02), 0.009, 12));
  grp.add(mesh(merge(res), M.engineDark, 'ShockReservoir'));
  grp.add(mesh(merge(cap), M.alu, 'ReservoirCap'));
}
