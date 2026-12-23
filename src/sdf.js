// Organic shapes from distance fields: smooth unions of tapered elliptic
// capsules, turned into triangles with surface nets.
import * as THREE from 'three';

// Tapered capsule with an elliptic section. a, b: ends; r0, r1: [side, depth]
// radii at each end; side: direction of the first radius; cap: radius along
// the axis at the ends. a = b gives an ellipsoid (pass `axis`).
export function limb(a, b, r0, r1, side, { cap = 0, axis = null, k = 0.03, bone = 0, solid = true, group = 0 } = {}) {
  const e = b.clone().sub(a);
  const L = e.length();
  if (L > 1e-6) e.divideScalar(L);
  else e.copy(axis);
  const s = side.clone().addScaledVector(e, -side.dot(e)).normalize();
  const t = new THREE.Vector3().crossVectors(e, s);
  // sphere round the whole part, to skip it where it cannot matter
  const mid = a.clone().lerp(b, 0.5).toArray();
  const reach = L / 2 + Math.max(...r0, ...r1, cap || 0);
  return { mid, reach, a: a.toArray(), e: e.toArray(), s: s.toArray(), t: t.toArray(), L, r0, r1, cap: cap || Math.min(r0[0], r0[1], r1[0], r1[1]), k, bone, solid, group };
}

export function limbDistance(q, x, y, z) {
  const wx = x - q.a[0];
  const wy = y - q.a[1];
  const wz = z - q.a[2];
  const along = wx * q.e[0] + wy * q.e[1] + wz * q.e[2];
  const h = q.L > 1e-6 ? Math.min(1, Math.max(0, along / q.L)) : 0;
  const ax = along - h * q.L;
  const ps = wx * q.s[0] + wy * q.s[1] + wz * q.s[2];
  const pt = wx * q.t[0] + wy * q.t[1] + wz * q.t[2];
  const rs = q.r0[0] + (q.r1[0] - q.r0[0]) * h;
  const rt = q.r0[1] + (q.r1[1] - q.r0[1]) * h;
  const A = ax / q.cap;
  const S = ps / rs;
  const T = pt / rt;
  const k0 = Math.sqrt(A * A + S * S + T * T);
  if (k0 < 1e-5) return -Math.min(rs, rt, q.cap);
  const k1 = Math.sqrt((A / q.cap) ** 2 + (S / rs) ** 2 + (T / rt) ** 2);
  return (k0 * (k0 - 1)) / k1;
}

export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export const union = (parts) => {
  const list = parts.filter((p) => p.solid);
  return (x, y, z) => {
    let d = limbDistance(list[0], x, y, z);
    for (let i = 1; i < list.length; i++) {
      const q = list[i];
      const far = d + q.k + q.reach;
      if (far <= 0 || (x - q.mid[0]) ** 2 + (y - q.mid[1]) ** 2 + (z - q.mid[2]) ** 2 > far * far * 1.1) continue;
      d = smin(d, limbDistance(q, x, y, z), q.k);
    }
    return d;
  };
};

// Surface of f = 0 inside the box, cell size h. Returns an indexed geometry
// with normals taken from the field itself.
export function surface(f, min, max, h, { project = 2, eps = 0.0015 } = {}) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 1);
  const [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz);
  const seen = new Uint8Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const B = 6;
  const reach = B * h * 0.8661 * 1.35 + h;
  const live = [];
  for (let k0 = 0; k0 < nz - 1; k0 += B) for (let j0 = 0; j0 < ny - 1; j0 += B) for (let i0 = 0; i0 < nx - 1; i0 += B) {
    const i1 = Math.min(nx - 1, i0 + B);
    const j1 = Math.min(ny - 1, j0 + B);
    const k1 = Math.min(nz - 1, k0 + B);
    const c = f(min[0] + ((i0 + i1) / 2) * h, min[1] + ((j0 + j1) / 2) * h, min[2] + ((k0 + k1) / 2) * h);
    const near = Math.abs(c) < reach;
    if (near) live.push([i0, j0, k0, i1, j1, k1]);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = at(i, j, k);
      if (seen[q]) continue;
      if (near) {
        val[q] = f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
        seen[q] = 1;
      } else val[q] = c;
    }
  }
  const pos = [];
  const cell = new Map();
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (const [i0, j0, k0, i1, j1, k1] of live) for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = val[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])];
      if (v[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let x = 0;
    let y = 0;
    let z = 0;
    let m = 0;
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      x += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      y += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      z += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      m++;
    }
    cell.set(at(i, j, k), pos.length / 3);
    pos.push(min[0] + (i + x / m) * h, min[1] + (j + y / m) * h, min[2] + (k + z / m) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (const [i0, j0, k0, i1, j1, k1] of live) for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (j && k && val[at(i + 1, j, k)] < 0 !== s) quad(cell.get(at(i, j - 1, k - 1)), cell.get(at(i, j, k - 1)), cell.get(at(i, j, k)), cell.get(at(i, j - 1, k)), !s);
    if (i && k && val[at(i, j + 1, k)] < 0 !== s) quad(cell.get(at(i - 1, j, k - 1)), cell.get(at(i - 1, j, k)), cell.get(at(i, j, k)), cell.get(at(i, j, k - 1)), !s);
    if (i && j && val[at(i, j, k + 1)] < 0 !== s) quad(cell.get(at(i - 1, j - 1, k)), cell.get(at(i, j - 1, k)), cell.get(at(i, j, k)), cell.get(at(i - 1, j, k)), !s);
  }
  // settle the points on the surface and take its slope as their normals
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let r = 0; r <= project; r++) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      gx = f(x + eps, y, z) - f(x - eps, y, z);
      gy = f(x, y + eps, z) - f(x, y - eps, z);
      gz = f(x, y, z + eps) - f(x, y, z - eps);
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      if (r === project) break;
      const d = Math.max(-h * 0.4, Math.min(h * 0.4, f(x, y, z)));
      pos[i] -= gx * d;
      pos[i + 1] -= gy * d;
      pos[i + 2] -= gz * d;
    }
    nor[i] = gx;
    nor[i + 1] = gy;
    nor[i + 2] = gz;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
