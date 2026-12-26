// Tools for the Formula One car. Its shape is given in the rule book's own
// coordinates, millimetres: X rearwards from the front axle, Y to the driver's
// right, Z up from the reference plane. FIA 2026 technical regulations, section C,
// appendix C2 bounds every panel in them.
import * as THREE from 'three';
import { kf, merge } from './geom.js';

export const RIDE = 0.042; // reference plane above the road, m
export const WB = 3400;
export const XC = 1930; // back of the cockpit, behind the front axle
// into the model's axes: metres, +X forward from midway between the axles
export const P = (x, y, z) => new THREE.Vector3((WB / 2 - x) / 1000, z / 1000 + RIDE, y / 1000);
export const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  return o;
};

// Points through which a section passes, as smooth functions of X:
// table: [[X, [y, z], [y, z], ...], ...] -> x => [[y, z], ...]
export function sections(table) {
  const n = table[0].length - 1;
  const f = Array.from({ length: n }, (_, k) => [0, 1].map((q) => kf(table.map((row) => [row[0], row[k + 1][q]]))));
  return (x) => f.map(([y, z]) => [y(x), z(x)]);
}

// a smooth line through a section's points, `res` steps from each to the next
function trace(pts, res) {
  const out = [];
  const d = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i < pts.length - 1; i++) {
    const [b, c] = [pts[i], pts[i + 1]];
    const a = pts[i - 1] || [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const e = pts[i + 2] || [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const [t0, t1, t2] = [d(a, b), d(b, c), d(c, e)]; // centripetal: no loops where points are close
    for (let s = 0; s < res; s++) {
      const u = s / res;
      out.push([0, 1].map((k) => {
        const m1 = ((b[k] - a[k]) / t0 - (c[k] - a[k]) / (t0 + t1) + (c[k] - b[k]) / t1) * t1;
        const m2 = ((c[k] - b[k]) / t1 - (e[k] - b[k]) / (t1 + t2) + (e[k] - c[k]) / t2) * t1;
        const [u2, u3] = [u * u, u * u * u];
        return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m2;
      }));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// The car's right side as a sheet through its sections, and the left one
// mirrored. xs: where the rows are; at: see sections(); skip(x, k): true where
// the sheet is left open, k counts the section's points.
// The picture on it: across along the car, up along the section, the right side
// in the lower half and the left side in the upper.
export class Skin {
  constructor(xs, at, { res = 5, skip = null, shift = null } = {}) {
    Object.assign(this, { xs, res, rows: xs.map((x) => trace(at(x), res)), skip, shift });
    this.m = this.rows[0].length;
    this.x0 = Math.min(...xs);
    this.x1 = Math.max(...xs);
    // how far along the section each column is, the same for every row
    const mean = new Float64Array(this.m);
    for (const row of this.rows) {
      let s = 0;
      const l = [0];
      for (let j = 1; j < this.m; j++) l.push((s += Math.hypot(row[j][0] - row[j - 1][0], row[j][1] - row[j - 1][1])));
      l.forEach((q, j) => (mean[j] += q / s / this.rows.length));
    }
    this.v = mean;
  }

  place(i, j) {
    const [y, z] = this.rows[i][j];
    return P(this.xs[i] + (this.shift ? this.shift(this.xs[i], j / this.res, y, z) : 0), y, z);
  }

  // the point of the section numbered k, at every row that `on` lets through
  along(k, on = () => true) {
    return this.xs.flatMap((x, i) => (on(x) ? [this.place(i, k * this.res)] : []));
  }

  // both: false for the right side alone
  geometry({ both = true } = {}) {
    const [n, m] = [this.xs.length, this.m];
    const pos = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) pos.push(this.place(i, j));
    const at = (i, j) => pos[Math.min(n - 1, Math.max(0, i)) * m + Math.min(m - 1, Math.max(0, j))];
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const side of both ? [1, -1] : [1]) {
      const base = position.length / 3;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const p = at(i, j);
        a.subVectors(at(i + 1, j), at(i - 1, j));
        b.subVectors(at(i, j + 1), at(i, j - 1));
        if (b.lengthSq() < 1e-12) b.subVectors(at(i, j + 2), at(i, j - 2));
        c.crossVectors(a, b).normalize();
        if (Math.abs(p.z) < 1e-6) c.setZ(0).normalize(); // even across the middle
        position.push(p.x, p.y, p.z * side);
        normal.push(c.x, c.y, c.z * side);
        const v = this.v[j] / 2;
        uv.push((this.xs[i] - this.x0) / (this.x1 - this.x0), side > 0 ? v : 1 - v);
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
        if (this.skip?.((this.xs[i] + this.xs[i + 1]) / 2, (j + 0.5) / this.res)) continue;
        const [p, q, r, s] = [base + i * m + j, base + i * m + j + 1, base + (i + 1) * m + j, base + (i + 1) * m + j + 1];
        if (side > 0) index.push(p, r, q, q, r, s);
        else index.push(p, q, r, q, s, r);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }
}

// rows closer together where the shape changes fast: X from and to, how many
export const span = (...parts) => {
  const out = [];
  for (const [a, b, n] of parts) for (let i = out.length ? 1 : 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  return out;
};

// A sheet through rows of points (Vector3), all rows equally long.
export function sheet(rows, { flip = false, uv = null } = {}) {
  const [n, m] = [rows.length, rows[0].length];
  const at = (i, j) => rows[Math.min(n - 1, Math.max(0, i))][Math.min(m - 1, Math.max(0, j))];
  const position = [];
  const normal = [];
  const uvs = [];
  const index = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const p = at(i, j);
    a.subVectors(at(i + 1, j), at(i - 1, j));
    b.subVectors(at(i, j + 1), at(i, j - 1));
    c.crossVectors(b, a).normalize();
    if (flip) c.negate();
    position.push(p.x, p.y, p.z);
    normal.push(c.x, c.y, c.z);
    uvs.push(...(uv ? uv(p, i / (n - 1), j / (m - 1)) : [i / (n - 1), j / (m - 1)]));
    if (i < n - 1 && j < m - 1) {
      const [q, r, s, t] = [i * m + j, i * m + j + 1, (i + 1) * m + j, (i + 1) * m + j + 1];
      if (flip) index.push(q, s, r, r, s, t);
      else index.push(q, r, s, r, t, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

// A wing's section: from the trailing edge along the top to the nose and back
// underneath. Lengths as shares of the chord; hollow: how far the middle hangs
// down (wings of a car are upside down), thick: at its thickest.
const COS = Array.from({ length: 13 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / 12));
export function profile(hollow, thick) {
  const half = (t) => 5 * thick * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.0986 * t ** 4) + 0.0016 * t;
  const line = (t) => -4 * hollow * t * (1 - t) * (0.62 + 0.76 * t); // deepest behind the middle
  return [...COS.slice().reverse().map((t) => [t, line(t) + half(t)]), ...COS.slice(1).map((t) => [t, line(t) - half(t)])];
}
// One element of a wing across the car. at(y) -> { x0, z0, x1, z1, hollow, thick }:
// its leading and trailing edge there, rule-book millimetres; ys: where.
export function wing(ys, at, uv = null) {
  const rows = ys.map((y) => {
    const { x0, z0, x1, z1, hollow = 0.08, thick = 0.1, y: aside = y } = at(y);
    const [dx, dz] = [x1 - x0, z1 - z0];
    return profile(hollow, thick).map(([t, h]) => P(x0 + dx * t - dz * h, aside, z0 + dz * t + dx * h));
  });
  const g = [sheet(rows, { flip: true, uv })];
  for (const [i, flip] of [[0, false], [rows.length - 1, true]]) g.push(cap(rows[i], flip, uv));
  return merge(g);
}

// a flat face over a ring of points
export function cap(ring, flip, uv = null) {
  const mid = ring.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(ring.length);
  const all = [mid, ...ring];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(all.flatMap((p) => (uv ? uv(p, 0, 0) : [0, 0])), 2));
  const index = [];
  for (let k = 0; k < ring.length; k++) {
    const [a, b] = [1 + k, 1 + ((k + 1) % ring.length)];
    index.push(0, ...(flip ? [b, a] : [a, b]));
  }
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A bar with a wing's section between two points (suspension legs): wide along
// the car, thick across; metres.
export function blade(a, b, wide, thick, { turn = 0, end = 1 } = {}) {
  const d = new THREE.Vector3().subVectors(b, a).normalize();
  const f = new THREE.Vector3(Math.cos(turn), Math.sin(turn), 0);
  f.addScaledVector(d, -f.dot(d)).normalize(); // into the wind
  const u = new THREE.Vector3().crossVectors(d, f);
  const ring = [];
  for (let k = 0; k < 18; k++) {
    const q = (k / 18) * Math.PI * 2;
    const c = Math.cos(q);
    ring.push([(c * wide) / 2, (Math.sin(q) * thick * (c > 0 ? 1 : 1 + 0.35 * c)) / 2]);
  }
  const rows = [0, 0.5, 1].map((t) => {
    const p = a.clone().lerp(b, t);
    const s = 1 + (end - 1) * t;
    return [...ring, ring[0]].map(([x, y]) => p.clone().addScaledVector(f, x * s).addScaledVector(u, y * s));
  });
  return merge([sheet(rows, { flip: false }), cap(rows[0].slice(0, -1), true), cap(rows[2].slice(0, -1), false)]);
}

// a plate of even thickness from an outline in the side view, [X, Z] in
// millimetres, bent over in Y by lie(x, z). uv gets 1 for the face to the right,
// -1 for the one to the left and 0 for the edge between them.
export function plate(outline, lie, thick = 5, { step = 34, uv = null } = {}) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  // cut into small pieces, so that it can bend
  const [x0, x1] = [Math.min(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[0]))];
  const [z0, z1] = [Math.min(...outline.map((p) => p[1])), Math.max(...outline.map((p) => p[1]))];
  const edge = s.getPoints(1).slice();
  const nx = Math.max(2, Math.round((x1 - x0) / step));
  const nz = Math.max(2, Math.round((z1 - z0) / step));
  // rows of the outline from below to above at each X
  const cut = (x) => {
    const hits = [];
    for (let i = 0; i < edge.length; i++) {
      const [p, q] = [edge[i], edge[(i + 1) % edge.length]];
      if ((p.x <= x && q.x > x) || (q.x <= x && p.x > x)) hits.push(p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x));
    }
    hits.sort((a, b) => a - b);
    return hits.length > 1 ? [hits[0], hits[hits.length - 1]] : null;
  };
  const xs = [...new Set([...Array.from({ length: nx + 1 }, (_, i) => x0 + ((x1 - x0) * i) / nx), ...edge.map((p) => p.x)])].sort((a, b) => a - b).map((x) => Math.min(x1 - 0.01, Math.max(x0 + 0.01, x)));
  const cols = xs.map((x) => [x, cut(x)]).filter(([, c]) => c);
  const face = (d) => cols.map(([x, [a, b]]) => Array.from({ length: nz + 1 }, (_, j) => {
    const z = a + ((b - a) * j) / nz;
    return P(x, lie(x, z) + d, z);
  }));
  const [out, inn] = [face(thick / 2), face(-thick / 2)];
  const ring = (f) => [...f.map((r) => r[0]), ...f[f.length - 1].slice(1), ...f.slice(0, -1).reverse().map((r) => r[nz]), ...f[0].slice(0, -1).reverse()];
  const on = (side) => uv && ((p) => uv(p, side));
  const rim = sheet([ring(out), ring(inn)], { uv: on(0) });
  rim.computeVertexNormals();
  return merge([sheet(out, { uv: on(1) }), sheet(inn, { flip: true, uv: on(-1) }), rim]);
}
