// Geometry of the accessories that can be fitted to the bike: generic
// aftermarket shapes (no maker's designs or marks), sculpted to bolt onto the
// model's own mounting points. Coordinates are the model's (metres).
import * as THREE from 'three';
import { loft, sweep, merge, mirrorZ, flipGeometry, cyl, tube, rbox, rrect, place, lerp, kf } from './geom.js';
import { cage } from './cage.js';
import { rounded } from './silencer.js';
import { onBar, turned } from './controls.js';
import { rimGeometry, hubGeometry } from './chassis.js';
import { FA, RA, SD, steerAt, S_UPPER_CLAMP } from './layout.js';

const { clamp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const both = (g) => [g, mirrorZ(g)];
const Y = V(0, 1, 0);
// a part modelled round +Y with its foot at p, along n
export const stand = (g, p, n) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, n.clone().normalize())).translate(p.x, p.y, p.z);
// A turned part. Its skin faces out when the outline runs up the outside; one
// that starts at the top and comes down is taken the other way round.
export const lathe = (prof, seg = 40) => {
  const [a, b] = [prof[0], prof[prof.length - 1]];
  const line = a[0] < b[0] && a[1] > b[1] ? [...prof].reverse() : prof;
  return new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg);
};
// face a closed loft away from a point (or towards it)
export function facing(g, from, outward = true) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  let d = 0;
  for (let i = 0; i < p.count; i += 5) d += (p.getX(i) - from.x) * n.getX(i) + (p.getY(i) - from.y) * n.getY(i) + (p.getZ(i) - from.z) * n.getZ(i);
  return d < 0 === outward ? flipGeometry(g) : g;
}

// Carbon weave mapped straight onto the faces, whichever way each one looks
// (tile: size in metres of one repeat of the weave).
export function weave(geometry, tile = 0.026) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const [a, b, c] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    const [u, v] = z >= x && z >= y ? ['X', 'Y'] : y >= x ? ['X', 'Z'] : ['Z', 'Y'];
    for (let k = 0; k < 3; k++) uv.set([p['get' + u](i + k) / tile, p['get' + v](i + k) / tile], (i + k) * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// the same round a wheel: along the tread, over the shoulder and down the side
export function weaveRound(geometry, centre, r0, tile = 0.026) {
  const g = geometry.clone();
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - centre.x;
    const y = p.getY(i) - centre.y;
    const z = p.getZ(i);
    const r = Math.hypot(x, y);
    uv.set([(Math.atan2(y, x) * r0) / tile, (z + Math.sign(z) * Math.max(0, r0 - r) * Math.min(1, Math.abs(z) / 0.03)) / tile], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Fast repeated ray shots at the part of some meshes inside a box: the
// triangles are kept as flat arrays with their centres and radii, so that
// most are ruled out for a ray by one distance check.
export function shooter(meshes, [lo, hi]) {
  const T = [];
  const [a, b, c] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  for (const { geometry } of meshes) {
    const p = geometry.attributes.position;
    const ix = geometry.index.array;
    for (let i = 0; i < ix.length; i += 3) {
      const t = [a, b, c].flatMap((q, k) => q.fromBufferAttribute(p, ix[i + k]).toArray());
      const m = [0, 1, 2].map((k) => (t[k] + t[k + 3] + t[k + 6]) / 3);
      if (m.some((q, k) => q < lo[k] || q > hi[k])) continue;
      T.push(...t, ...m, Math.max(...[0, 3, 6].map((k) => (t[k] - m[0]) ** 2 + (t[k + 1] - m[1]) ** 2 + (t[k + 2] - m[2]) ** 2)));
    }
  }
  const F = Float64Array.from(T);
  // neighbours in a mesh lie close together: a sphere round every 32 triangles
  const STEP = 13 * 32;
  const B = [];
  for (let k = 0; k < F.length; k += STEP) {
    const end = Math.min(k + STEP, F.length);
    const m = [0, 1, 2].map((q) => {
      let sum = 0;
      for (let i = k; i < end; i += 13) sum += F[i + 9 + q];
      return (sum * 13) / (end - k);
    });
    let r = 0;
    for (let i = k; i < end; i += 13) r = Math.max(r, Math.hypot(F[i + 9] - m[0], F[i + 10] - m[1], F[i + 11] - m[2]) + Math.sqrt(F[i + 12]));
    B.push([k, end, m[0], m[1], m[2], r * r]);
  }
  const ray = new THREE.Ray();
  const at = V(0, 0, 0);
  return (from, dir) => {
    ray.set(from, dir);
    let best = null;
    for (const [start, end, mx, my, mz, rr] of B) {
      const X = mx - from.x;
      const Y = my - from.y;
      const Z = mz - from.z;
      const S = X * dir.x + Y * dir.y + Z * dir.z;
      if (X * X + Y * Y + Z * Z - S * S > rr) continue;
      for (let k = start; k < end; k += 13) {
        const x = F[k + 9] - from.x;
        const y = F[k + 10] - from.y;
        const z = F[k + 11] - from.z;
        const s = x * dir.x + y * dir.y + z * dir.z;
        if (s < 0 || (best && s > best.s + 0.02) || x * x + y * y + z * z - s * s > F[k + 12]) continue;
        if (!ray.intersectTriangle(a.fromArray(F, k), b.fromArray(F, k + 3), c.fromArray(F, k + 6), false, at)) continue;
        const d = at.distanceTo(from);
        if (!best || d < best.s) best = { s: d, p: at.clone(), n: b.clone().sub(a).cross(c.clone().sub(a)).normalize() };
      }
    }
    if (best && best.n.dot(dir) > 0) best.n.negate();
    return best;
  };
}

// ------------------------------------------------------------------ exhaust
// Slip-on: an eight-sided titanium can on the stock can's line, with a carbon
// end cap and strap, and a heat-coloured link pipe. Where it goes: A its front
// end, d its axis, u and w across it, less: metres shorter than the ZX-6R's,
// flat: its thickness along w, run: the pipe in front of it, hang: from where
// it hangs.
const CAN = {
  A: V(-0.562, 0.406, 0.196), d: V(-0.88, 0.475, 0).normalize(), u: V(0.475, 0.88, 0).normalize(), w: V(0, 0, 1), less: 0, flat: 1,
  run: [V(-0.262, 0.236, 0.095), V(-0.315, 0.276, 0.138), V(-0.375, 0.318, 0.176), V(-0.44, 0.351, 0.193)],
  hang: [V(-0.61, 0.556, 0.176), V(-0.634, 0.532, 0.177)], up: V(1, 0, 0),
};
export const HEAT = [[0, '#66708c'], [0.34, '#5a6d99'], [0.45, '#6f659a'], [0.54, '#93707f'], [0.63, '#b08f66'], [0.74, '#aca08c'], [0.84, '#a49c93'], [0.885, '#a78f62'], [0.915, '#86699a'], [0.95, '#5470a4'], [1, '#6f7a90']];

export function heatTint(g, t) {
  const stops = HEAT.map(([k, c]) => [k, new THREE.Color(c)]);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = clamp(t(i), 0, 1);
    let j = 0;
    while (j < stops.length - 2 && stops[j + 1][0] < k) j++;
    c.lerpColors(stops[j][1], stops[j + 1][1], (k - stops[j][0]) / (stops[j + 1][0] - stops[j][0]));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// The insert that quietens an open can: a plate across the outlet with a narrow
// perforated tube through it, held by one bolt. at: middle of the outlet's rim,
// d: the way out, r: radius of the outlet.
export function insert(at, d, r) {
  const n = r * 0.56;
  const plate = stand(lathe([[r - 0.0006, -0.016], [r - 0.0006, -0.006], [r - 0.0012, -0.004], [r - 0.004, -0.0035], [n + 0.003, 0], [n + 0.0026, 0.004], [n + 0.0012, 0.0062], [n, 0.004], [n - 0.0004, 0]], 44), at, d);
  const side = V(0, 0, 1).addScaledVector(d, -d.z).normalize();
  const bolt = stand(cyl(0.0036, 0.0038, 0.004, 6), at.clone().addScaledVector(d, -0.001).addScaledVector(side, (n + r) / 2), d);
  const bore = flipGeometry(stand(new THREE.CylinderGeometry(n - 0.0006, n - 0.0006, 0.05, 32, 1, true).translate(0, -0.024, 0), at, d));
  // the tube behind the plate, with its rows of holes
  const tube = stand(lathe([[n - 0.0006, -0.052], [n + 0.001, -0.052], [n + 0.001, -0.0005]], 32), at, d);
  const dark = [stand(cyl(n - 0.0008, n - 0.0008, 0.001, 32), at.clone().addScaledVector(d, -0.046), d)];
  const up = d.clone().cross(side);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) {
    const a = ((j + (i % 2) / 2) / 12) * Math.PI * 2;
    const q = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
    dark.push(stand(new THREE.CircleGeometry(0.0017, 8).rotateX(-Math.PI / 2), at.clone().addScaledVector(d, -0.012 - i * 0.008).addScaledVector(q, n + 0.0012), q));
  }
  return { plate: merge([plate, tube]), bolt, bore, dark: merge(dark) };
}
export const canEnd = ({ A, d, u, less } = CAN) => [A.clone().addScaledVector(u, -0.006).addScaledVector(d, 0.374 - less), d, 0.0254];

export function exhaust(shield, where = CAN) {
  const { A, d, u, w, less, flat, up, hang } = where;
  const canAt = (s, a, z) => A.clone().addScaledVector(d, s - less * clamp((s - 0.016) / 0.264, 0, 1)).addScaledVector(u, a).addScaledVector(w, z * flat);
  const oct = rounded([[0.066, 0.015, 0.007], [0.038, 0.049, 0.013], [-0.038, 0.049, 0.013], [-0.066, 0.015, 0.007], [-0.066, -0.015, 0.007], [-0.038, -0.049, 0.013], [0.038, -0.049, 0.013], [0.066, -0.015, 0.007]], 4);
  const slant = (s) => -0.2 * smoothstep(s, 0.27, 0.34); // the end is cut a little obliquely
  // ring at s: from a circle of radius r (mix 0) to the can's section (mix 1)
  const ring = (s, k = 1, mix = 1, r = 0.028) => oct.map(([a, z]) => {
    const l = Math.hypot(a, z);
    const q = [a, z].map((v) => lerp((v / l) * r, v * k, mix));
    return canAt(s + slant(s) * q[0], q[0], q[1]).toArray();
  });
  const mid = canAt(0.15, 0, 0);
  const skin = (rows, outward = true) => facing(loft(rows, { closed: true, su: 1, sv: 1 }), mid, outward);
  const grow = (s) => lerp(0.92, 1.02, s / 0.3);
  const body = [ring(-0.045, 1, 0), ring(-0.03, 1, 0), ring(-0.022, 0.5, 0.12), ring(0.004, 0.83, 0.95), ring(0.012, 0.9), ring(0.016, 0.918)];
  for (let i = 1; i <= 12; i++) body.push(ring(0.016 + (0.276 * i) / 12, grow(0.016 + (0.276 * i) / 12)));
  const band = (s0, s1, k = 1.016) => skin([ring(s0, grow(s0) * 0.995), ring(s0, grow(s0) * k), ring(s1, grow(s1) * k), ring(s1, grow(s1) * 0.995)]);
  // welded seams: the cone's joints, laid down in small overlapping beads
  const weld = (s, k, mix, r) => {
    const pts = ring(s, k, mix, r).map((p) => V(...p));
    const g = tube(pts, 0.0016, 180, 6, true);
    const p = g.attributes.position;
    const c = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    for (let i = 0; i <= 180; i++) {
      const q = c.getPointAt(i / 180 === 1 ? 0 : i / 180);
      for (let j = 0; j <= 6; j++) {
        const n = i * 7 + j;
        const f = 0.75 + 0.45 * (i % 3 === 0);
        p.setXYZ(n, lerp(q.x, p.getX(n), f), lerp(q.y, p.getY(n), f), lerp(q.z, p.getZ(n), f));
      }
    }
    g.computeVertexNormals();
    return g;
  };
  // rivets round both bands
  const rivets = [];
  for (const s of [0.026, 0.283]) for (const [a, z] of [[0.052, 0.034], [0.018, 0.05], [-0.018, 0.05], [-0.052, 0.034], [0.067, 0], [-0.067, 0], [0.052, -0.034], [-0.052, -0.034], [0.018, -0.05], [-0.018, -0.05]]) {
    const k = grow(s) * 1.016;
    const n = u.clone().multiplyScalar(Math.abs(z) > 0.045 ? 0 : a / 0.066).addScaledVector(w, z / 0.05);
    rivets.push(stand(lathe([[0, 0.0015], [0.0018, 0.0012], [0.0028, 0.0002], [0.0029, -0.002]], 12), canAt(s, a * k, z * k), n));
  }
  // carbon end cap, turned in over a thick lip
  const cap = skin([ring(0.292, 1.0), ring(0.292, 1.036), ring(0.3, 1.036), ring(0.33, 1.0), ring(0.354, 0.915), ring(0.366, 0.83), ring(0.37, 0.76), ring(0.368, 0.71)]);
  const inner = skin([ring(0.368, 0.712), ring(0.36, 0.69), ring(0.34, 0.68)], false);
  const floor = loft([ring(0.341, 0.69), ring(0.341, 0.02)], { closed: true, su: 1, sv: 1 });
  // the outlet: a rolled steel pipe with a perforated core
  const tip = (r0, h0, r1, h1) => stand(new THREE.CylinderGeometry(r1, r0, h1 - h0, 40, 1, true).translate(0, (h0 + h1) / 2 - less, 0), canAt(0, -0.006, 0), d);
  const lip = stand(new THREE.TorusGeometry(0.0276, 0.0022, 10, 44).rotateX(Math.PI / 2).translate(0, 0.374 - less, 0), canAt(0, -0.006, 0), d);
  const steel = [tip(0.0276, 0.338, 0.0276, 0.374), lip];
  const bore = flipGeometry(tip(0.0254, 0.3, 0.0254, 0.374));
  const holes = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 16; j++) {
    const a = ((j + (i % 2) / 2) / 16) * Math.PI * 2;
    const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
    holes.push(stand(new THREE.CircleGeometry(0.0021, 8).rotateX(-Math.PI / 2), canAt(0.366 - i * 0.009, -0.006, 0).addScaledVector(n, 0.0252), n.negate()));
  }
  const dark = [facing(floor, canAt(1, 0, 0), false), stand(cyl(0.026, 0.026, 0.001, 32), canAt(0.318, -0.006, 0), d)];

  // hanger: a carbon strap round the can and a plate up to the stock bush
  const strap = band(0.098, 0.122, 1.03);
  const top = canAt(0.11, 0.0665, -0.012);
  const plate = [];
  const bolts = [];
  if (hang) {
    plate.push(facing(sweep([...hang, top.clone().add(V(0.002, 0.012, 0)), top.clone().addScaledVector(u, -0.002)], (t) => rrect(lerp(0.024, 0.02, t), 0.005, 0.002, 2), { steps: 14, up }), hang[1].clone().lerp(top, 0.4)));
    bolts.push(stand(cyl(0.0052, 0.0056, 0.005, 6), top.clone().add(V(0.004, 0.008, 0.004)), V(0.3, 0.2, 1)));
  }

  // link pipe from behind the heat shield, over it and into the can
  const j = canAt(-0.036, 0, 0);
  const run = [...where.run, j.clone().addScaledVector(d, -0.03), j];
  const pipe = tube(run, 0.0262, 90, 28);
  heatTint(pipe, (i) => pipe.attributes.uv.getX(i));
  // rubber seal where it comes out through the heat shield
  const seal = [];
  if (shield) {
    const shoot = shooter([shield], [[-0.45, 0.15, 0.05], [-0.18, 0.4, 0.2]]);
    const p = pipe.attributes.position;
    const [RINGS, SEG] = [90, 28];
    const lines = [];
    for (let j = 0; j < SEG; j++) {
      let last = null;
      for (let i = RINGS; i >= 0; i--) {
        const q = new THREE.Vector3().fromBufferAttribute(p, i * (SEG + 1) + j);
        const h = shoot(q.clone().setZ(0.4), V(0, 0, -1));
        const d = h ? q.z - h.p.z : 1; // above the shield, or clear of it
        if (last && last.d > 0 && last.d < 0.03 && d <= 0) {
          lines.push([j, last.q.lerp(q, last.d / (last.d - d))]);
          break;
        }
        last = { q, d };
      }
    }
    // start after the widest gap, then once round
    const gap = lines.map(([j], k) => (lines[(k + 1) % lines.length][0] - j + SEG) % SEG || SEG);
    const k0 = (gap.indexOf(Math.max(...gap)) + 1) % lines.length;
    const loop = lines.map((_, k) => lines[(k0 + k) % lines.length][1]);
    if (loop.length > 5) seal.push(tube(loop, 0.0024, 80, 8), ...[loop[0], loop[loop.length - 1]].map((q) => new THREE.SphereGeometry(0.0024, 10, 8).translate(...q.toArray())));
  }
  const collar = stand(lathe([[0.0262, -0.004], [0.0292, -0.003], [0.0298, 0.0], [0.0298, 0.018], [0.029, 0.02], [0.0262, 0.0205]], 40), canAt(-0.048, 0, 0), d);
  // two springs hold the can on the pipe
  const springs = [];
  for (const [a, z] of [[0.03, 0.018], [-0.03, 0.02]]) {
    const p0 = canAt(-0.058, a, z * 1.02);
    const p1 = canAt(-0.004, a * 1.55, z * 1.7);
    const ax = p1.clone().sub(p0);
    const l = ax.length();
    ax.normalize();
    const e1 = V(0, 0, 1).cross(ax).normalize();
    const e2 = ax.clone().cross(e1);
    const helix = [p0.clone()];
    for (let i = 0; i <= 96; i++) helix.push(p0.clone().addScaledVector(ax, l * (0.18 + (0.64 * i) / 96)).addScaledVector(e1, 0.0036 * Math.cos((i / 96) * Math.PI * 18)).addScaledVector(e2, 0.0036 * Math.sin((i / 96) * Math.PI * 18)));
    helix.push(p1.clone());
    springs.push(tube(helix, 0.0008, 260, 6), stand(cyl(0.0026, 0.0032, 0.008, 10), p0, canAt(0, a, z).sub(canAt(0, 0, 0))), stand(cyl(0.0026, 0.0032, 0.008, 10), p1, canAt(0, a, z).sub(canAt(0, 0, 0))));
  }
  // etched marking on the outer flat
  const label = new THREE.PlaneGeometry(0.15, 0.0375, 12, 1);
  {
    const p = label.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = 0.205 - p.getX(i);
      const q = canAt(s, p.getY(i) * 0.98, 0.049 * grow(s) + 0.0004);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    label.computeVertexNormals();
  }
  return {
    can: skin(body), bands: merge([band(0.018, 0.034), band(0.274, 0.292)]), cap: weave(merge([cap, strap])), steel: merge([...steel, inner, collar, ...plate]),
    welds: merge([weld(-0.03, 1, 0, 0.0282), weld(0.01, 0.885, 1)]), bolts: merge([...rivets, ...bolts, ...springs]), dark: merge([...dark, ...holes]), bore, pipe, label, seal: seal.length ? merge(seal) : null,
  };
}

// ---------------------------------------------------------------- tail tidy
// One folded aluminium plate under the tail light instead of the stock arm.
export function tailTidy() {
  const sheet = (w, pts) => sweep(pts.map(([x, y]) => V(x, y, 0)), () => rrect(0.0032, w, 0.0012, 2), { spline: false, up: V(0.5, -0.86, 0) });
  const n = V(-0.913, 0.408, 0); // the plate looks back and slightly up
  const down = V(-0.408, -0.913, 0);
  const c = V(-0.8365, 0.813, 0);
  const on = (a, h, z = 0) => c.clone().addScaledVector(down, a).addScaledVector(n, h).setZ(z);
  const black = [sheet(0.088, [[-0.668, 0.8245], [-0.7575, 0.8815], [-0.785, 0.8955], [-0.7965, 0.8945], [-0.8035, 0.886], [-0.8315, 0.8235]])];
  // carrier behind the number plate
  black.push(place(rbox(0.003, 0.105, 0.12, 0.001), { p: on(0, -0.0035).toArray(), r: [0, 0, -0.42] }));
  black.push(place(rbox(0.0035, 0.111, 0.198, 0.0012), { p: c.toArray(), r: [0, 0, -0.42] }));
  // stiffening gussets, lamp over the plate
  for (const s of [1, -1]) black.push(sweep([V(-0.742, 0.8705, s * 0.034), V(-0.792, 0.878, s * 0.034), V(-0.815, 0.852, s * 0.034)], (t) => rrect(0.012 * Math.sin(Math.PI * clamp(t, 0.08, 0.92)) + 0.002, 0.003, 0.0008, 2), { steps: 12 }));
  black.push(place(rbox(0.017, 0.0085, 0.046, 0.0028), { p: on(-0.061, 0.006).toArray(), r: [0, 0, -0.42] }));
  const lamp = [place(rbox(0.012, 0.0012, 0.036, 0.0005), { p: on(-0.0565, 0.0065).toArray(), r: [0, 0, -0.42] })];
  const face = new THREE.PlaneGeometry(0.196, 0.109).rotateY(-Math.PI / 2).rotateZ(-0.42).translate(...on(0, 0.0021).toArray());
  const reflector = [place(rbox(0.004, 0.017, 0.068, 0.0015), { p: on(0.066, 0.0).toArray(), r: [0, 0, -0.42] })];
  black.push(place(rbox(0.004, 0.032, 0.03, 0.0012), { p: on(0.058, -0.0035).toArray(), r: [0, 0, -0.42] }));
  // slim LED indicators: small swept blades with a light strip along the back
  const blade = [];
  const strip = [];
  const foil = [[1, 0.1], [0.55, 0.85], [-0.15, 1], [-0.8, 0.72], [-1, 0.45], [-1, -0.45], [-0.8, -0.72], [-0.15, -1], [0.55, -0.8], [1, -0.15]];
  const row = kf([[0.042, 0], [0.056, 0.02], [0.062, 0.4], [0.07, 1], [0.118, 0.72], [0.126, 0.5], [0.13, 0.14]]);
  const pos = (z) => V(lerp(-0.792, -0.81, (z - 0.042) / 0.09), 0.8735 + 0.05 * (z - 0.042), z);
  blade.push(facing(loft([0.042, 0.056, 0.062, 0.07, 0.085, 0.1, 0.118, 0.126, 0.13].map((z) => {
    const k = z < 0.06 ? 0.42 : row(z);
    return foil.map(([a, b]) => pos(z).add(V(a * 0.0145 * k, b * 0.0068 * Math.max(0.5 * (z < 0.06), k), 0)).toArray());
  }), { closed: true, su: 2, sv: 2 }), pos(0.09)));
  strip.push(sweep([0.071, 0.085, 0.1, 0.117].map((z) => pos(z).add(V(-0.0145 * row(z) - 0.0002, 0, 0))), () => rrect(0.0052, 0.003, 0.0012, 2), { steps: 14 }));
  return { black: merge([...black, ...blade.flatMap(both)]), face, lamp: merge(lamp), reflector: merge(reflector), strips: merge(strip.flatMap(both)), bolts: merge([1, -1].flatMap((s) => [stand(cyl(0.0042, 0.0046, 0.0028, 6), on(-0.0393, 0.003, s * 0.0406), n), stand(cyl(0.004, 0.0044, 0.003, 6), V(-0.70, 0.8425, s * 0.03), V(0.54, -0.84, 0))])) };
}

// ---------------------------------------------------------------- windscreen
// Tall double-bubble screen on the stock screen's base line (its rows of
// points are handed over by the fitted screen itself).
export function screen(PT) {
  const add = (a, b) => a.map((v, k) => v + b[k]);
  const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
  const base = [PT.mb, PT.sp, PT.s1, PT.s2, PT.s3, PT.ct, mix(PT.ct, PT.sc, 0.5), PT.sc].map((p, i) => add(p, i < 6 ? [-0.004, 0.0024, -0.003 * Math.min(1, i)] : [0, 0, 0]));
  const st = [0.541, 1.171, 0];
  const sc = [0.474, 1.062, 0.172];
  const top = [0, 0.16, 0.34, 0.52, 0.69, 0.84, 0.94, 1].map((s) => {
    const z = sc[2] * Math.sin((s * Math.PI) / 2) ** 0.9;
    const t = (z / sc[2]) ** 2.15;
    return [lerp(st[0], sc[0], t), lerp(st[1], sc[1], t), z];
  });
  const rows = [];
  for (let j = 0; j <= 12; j++) {
    const v = j / 12;
    const half = base.map((b, i) => {
      const p = mix(b, top[i], v);
      const k = i / (base.length - 1);
      const side = 1 - k ** 5; // the short side edges stay straight
      const amt = 0.02 * Math.sin(Math.PI * Math.min(1, v * 0.95)) * (1 - 0.7 * k * k) * side;
      // the raised middle: rises from the base, with a shoulder on each side
      const hump = 0.03 * smoothstep(v, 0.04, 0.5) * (1 - 0.42 * smoothstep(v, 0.55, 1)) * (1 - smoothstep(Math.abs(p[2]), 0.02, 0.135));
      const curl = 0.012 * smoothstep(v, 0.8, 1) * side; // turned-up lip
      return [p[0] + amt * 0.55 + hump * 0.6 - curl * 0.2, p[1] + amt * 0.75 + hump * 0.8 + curl * 0.3, p[2] + amt * 0.9 * k];
    });
    half[0][2] = 0;
    rows.push(half.slice(1).reverse().map((p) => [p[0], p[1], -p[2]]).concat(half));
  }
  const glass = loft(rows, { su: 5, sv: 3 });
  // rounded trim up one side, over the top and down the other
  const last = rows[0].length - 1;
  const up = [0.5, 3, 6, 9, 11].map((j) => mix(rows[Math.floor(j)][0], rows[Math.ceil(j)][0], j % 1));
  const down = [11, 9, 6, 3, 0.5].map((j) => mix(rows[Math.floor(j)][last], rows[Math.ceil(j)][last], j % 1));
  const edge = tube([...up, ...rows[12], ...down].map((p) => V(...p)), 0.0015, 130, 6);
  // screws through the lower edge, square to the glass
  const bolts = [];
  const heads = [];
  for (const i of [2, 5, 9, 12]) {
    const p = V(...rows[1][i]).lerp(V(...rows[1][i < 7 ? i + 1 : i - 1]), 0.2);
    const n = V(...rows[1][i + 1]).sub(V(...rows[1][i - 1])).cross(V(...rows[2][i]).sub(V(...rows[0][i]))).normalize();
    if (n.y < 0) n.negate();
    heads.push(stand(lathe([[0, 0.0034], [0.0044, 0.0034], [0.0058, 0.0024], [0.0064, 0.0006], [0.0064, -0.003]], 22), p, n));
    bolts.push(stand(cyl(0.0026, 0.0026, 0.0008, 6), p.clone().addScaledVector(n, 0.0036), n));
  }
  return { glass, edge, heads: merge(heads), sockets: merge(bolts) };
}

// The screen of another bike, drawn up: its glass keeps its foot and its sides
// and grows a dome in the middle. d: up along the glass, n: out of it, rise: how
// much taller, wide: half the width at the top.
export function raised({ glass, edge }, { d, n, rise, dome, wide }) {
  const s = (x, y) => x * d[0] + y * d[1];
  const p = glass.attributes.position;
  // how far up the glass goes, and where it starts, by the distance from the middle
  const N = 24;
  const lo = Array(N + 1).fill(Infinity);
  const hi = Array(N + 1).fill(-Infinity);
  for (let i = 0; i < p.count; i++) {
    const k = Math.min(N, Math.round((Math.abs(p.getZ(i)) / wide) * N));
    lo[k] = Math.min(lo[k], s(p.getX(i), p.getY(i)));
    hi[k] = Math.max(hi[k], s(p.getX(i), p.getY(i)));
  }
  const at = (list, u) => lerp(list[Math.floor(u)], list[Math.min(N, Math.ceil(u))], u % 1);
  const lift = (g) => {
    const out = g.clone();
    const q = out.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)];
      const a = Math.min(1, Math.abs(z) / wide);
      const [l, h] = [at(lo, a * N), at(hi, a * N)];
      const v = clamp((s(x, y) - l) / Math.max(1e-4, h - l), 0, 1);
      const side = 1 - a ** 2.4;
      const up = rise * side * v ** 1.6;
      const out = dome * (1 - smoothstep(a, 0.12, 0.8)) * smoothstep(v, 0.08, 0.6) * (1 - 0.35 * smoothstep(v, 0.7, 1));
      q.setXYZ(i, x + d[0] * up + n[0] * out, y + d[1] * up + n[1] * out, z);
    }
    out.computeVertexNormals();
    return out;
  };
  return { glass: lift(glass), edge: lift(edge) };
}

// ----------------------------------------------------------------- seat cowl
// A hump grown out of the pillion pad of another bike: it covers just that.
// up: [x, height] along the seat, wide: half its width; pad: the cushion on its
// front face, between two heights.
export function seatHump(pillion, { up, pad }) {
  const rise = kf(up);
  const shell = pillion.clone();
  const p = shell.attributes.position;
  // half the seat's width, every centimetre
  const w = [];
  for (let i = 0; i < p.count; i++) {
    const k = Math.round(-p.getX(i) * 100);
    w[k] = Math.max(w[k] || 0, Math.abs(p.getZ(i)));
  }
  const wide = (x) => {
    const k = Math.round(-x * 100);
    return Math.max(0.02, ...[-1, 0, 1].map((d) => w[k + d] || 0));
  };
  for (let i = 0; i < p.count; i++) {
    const a = Math.min(1, Math.abs(p.getZ(i)) / wide(p.getX(i)));
    p.setY(i, p.getY(i) + rise(p.getX(i)) * (1 - a ** 2.6) ** 1.1);
  }
  shell.computeVertexNormals();
  const { x, y, half, dir } = pad;
  const cushion = drape([{ geometry: shell }], (u, v) => {
    const h = lerp(y[0], y[1], u);
    const z = (v * 2 - 1) * lerp(half[0], half[1], u) * (1 - 0.18 * (2 * u - 1) ** 6);
    return { from: V(x, h, z), dir: V(...dir).normalize(), uv: [z / 0.05, h / 0.05] };
  }, 20, 24, [[-0.8, 0.85, -0.15], [-0.5, 1.12, 0.15]], 0.009, V(-0.74, 0.97, 0));
  return { shell, pad: cushion };
}

export function seatCowl(PT) {
  const p = {
    f0: PT.p_0, f1: [-0.5411, 0.8926, 0.082], a0: [-0.556, 0.945, 0], a1: [-0.5615, 0.936, 0.089],
    c2: [-0.574, 1.0, 0], a2: [-0.586, 0.984, 0.067], c3: [-0.63, 1.046, 0], m3: [-0.638, 1.022, 0.06], c4: [-0.715, 1.066, 0], m4: [-0.72, 1.041, 0.05], c5: [-0.795, 1.0595, 0], m5: [-0.796, 1.0395, 0.037], c6: [-0.852, 1.0405, 0], m6: [-0.848, 1.0315, 0.027],
    s2: [-0.5936, 0.9543, 0.098], s3: [-0.6406, 0.9771, 0.0965], s4: [-0.7556, 1.0031, 0.0765], s5: [-0.8, 1.0085, 0.06], s6: [-0.8362, 1.0162, 0.046],
  };
  const under = ['f1', 'a1', 's2', 's3', 's4', 's5', 's6'];
  for (const n of under) p[n + 'u'] = [p[n][0], p[n][1] - 0.016, p[n][2] - 0.018];
  const faces = [
    ['f0', 'a0', 'a1', 'f1'], ['a0', 'c2', 'a2', 'a1'], ['a1', 'a2', 's2'], ['c2', 'c3', 'm3', 'a2'], ['a2', 'm3', 's3', 's2'], ['c3', 'c4', 'm4', 'm3'], ['m3', 'm4', 's4', 's3'],
    ['c4', 'c5', 'm5', 'm4'], ['m4', 'm5', 's5', 's4'], ['c5', 'c6', 'm6', 'm5'], ['m5', 'm6', 's6', 's5'],
  ];
  for (let i = 0; i < under.length - 1; i++) faces.push([under[i], under[i + 1], under[i + 1] + 'u', under[i] + 'u']);
  const shell = cage({ pts: p, faces, mirror: 'join', levels: 4, out: { from: [-0.7, 0.98, 0] }, fair: 0, pin: Object.keys(p), crease: [[1.5, 'a2', 'm3', 'm4', 'm5', 'm6'], [1.6, 'c2', 'a2', 'a1'], [2, 'f1', 'a1', 's2', 's3', 's4', 's5', 's6']], corner: ['f1', 's6'] });
  // foam pad on the front face, for the rider to brace against
  const q = {
    b0: [-0.545, 0.9, 0], b1: [-0.5445, 0.903, 0.066], h0: [-0.545, 0.95, 0], h1: [-0.549, 0.942, 0.073], t0: [-0.568, 0.99, 0], t1: [-0.577, 0.979, 0.05],
    i0: [-0.556, 0.898, 0], i1: [-0.554, 0.9, 0.0715], i2: [-0.5665, 0.941, 0.08], i3: [-0.587, 0.9845, 0.0565], i4: [-0.58, 0.9955, 0],
  };
  const pad = cage({ pts: q, mirror: 'join', levels: 3, fair: 0, out: { from: [-0.7, 0.93, 0] }, pin: Object.keys(q), faces: [['b0', 'h0', 'h1', 'b1'], ['h0', 't0', 't1', 'h1'], ['b0', 'b1', 'i1', 'i0'], ['b1', 'h1', 'i2', 'i1'], ['h1', 't1', 'i3', 'i2'], ['t1', 't0', 'i4', 'i3']], crease: [[1.2, 'b0', 'b1', 'h1', 't1', 't0']] });
  return { shell, pad };
}

// -------------------------------------------------------- levers and bar ends
export function levers() {
  const up = { r: V(-0.05, 0.92, 0.36).normalize(), l: V(-0.12, 0.93, 0.33).normalize() };
  const make = (pts, u) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const cut = (a, b, n = 8) => [...Array(n + 1)].map((_, i) => curve.getPointAt(lerp(a, b, i / n)));
    const side = (t) => curve.getTangentAt(t).cross(u).normalize(); // forwards of the blade
    // machined root with the pivot, then the folding blade with finger scallops
    const root = sweep(cut(0, 0.34), (t) => rrect(lerp(0.017, 0.0135, t), lerp(0.0125, 0.0105, t), 0.0022, 2), { steps: 20, up: u });
    const blade = sweep(cut(0.3, 0.86, 16), (t) => {
      const w = lerp(0.0135, 0.0105, t) + 0.0011 * Math.cos(t * Math.PI * 6) * (t > 0.12) + 0.0035 * smoothstep(t, 0.86, 1);
      return rrect(lerp(0.0085, 0.0075, t), w, 0.0024, 3);
    }, { steps: 54, up: u });
    const knob = [];
    const steel = [];
    const at = curve.getPointAt(0.32);
    steel.push(stand(cyl(0.0042, 0.0042, 0.0172, 16).translate(0, 0, 0), at, u), stand(cyl(0.0058, 0.0062, 0.0036, 6).translate(0, 0.0086, 0), at, u));
    // span adjuster: a knurled wheel ahead of the root
    const c = curve.getPointAt(0.13).addScaledVector(side(0.13), 0.0125);
    const teeth = [];
    for (let i = 0; i <= 48; i++) teeth.push((i % 2 ? 0.0074 : 0.0082));
    const wheel = cyl(0.008, 0.008, 0.0105, 48);
    {
      const p = wheel.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const r = Math.hypot(p.getX(i), p.getZ(i));
        if (r > 0.001) {
          const k = teeth[Math.round(((a + Math.PI) / (2 * Math.PI)) * 48) % 48] / r;
          p.setX(i, p.getX(i) * k);
          p.setZ(i, p.getZ(i) * k);
        }
      }
      wheel.computeVertexNormals();
    }
    knob.push(stand(wheel, c, u));
    steel.push(stand(cyl(0.0035, 0.0038, 0.0125, 14), c, u));
    // milled slots along the blade
    const slots = [];
    for (const [a, b] of [[0.42, 0.5], [0.54, 0.62], [0.66, 0.74]]) for (const s of [1, -1]) {
      const q = cut(a, b, 3).map((v) => v.addScaledVector(u, s * 0.0041));
      slots.push(sweep(q, () => rrect(0.0008, 0.0036, 0.0003, 1), { steps: 6, up: u }));
    }
    return { root, blade, knob, steel, slots };
  };
  const R = make([V(0.516, 0.881, 0.2), V(0.506, 0.876, 0.221), V(0.485, 0.866, 0.236), V(0.456, 0.846, 0.268), V(0.443, 0.821, 0.309), V(0.44, 0.799, 0.34)], up.r);
  const L = make([V(0.501, 0.904, 0.19), V(0.5, 0.892, 0.216), V(0.499, 0.87, 0.245), V(0.481, 0.852, 0.272), V(0.4745, 0.83, 0.304), V(0.477, 0.808, 0.334)], up.l);
  const pick = (k) => [R[k]].flat().concat([L[k]].flat().map((g) => mirrorZ(g)));
  // machined bar-end weights over the stock ones
  const w = [[0.0168, 0.2308], [0.0196, 0.2312], [0.0204, 0.2324]];
  for (let i = 0; i < 4; i++) w.push([0.0204, 0.238 + i * 0.0072], [0.0186, 0.2392 + i * 0.0072], [0.0186, 0.2416 + i * 0.0072], [0.0204, 0.2428 + i * 0.0072]);
  w.push([0.0204, 0.272], [0.0192, 0.279], [0.0168, 0.2822], [0.0102, 0.283], [0.0098, 0.2818], [0.0096, 0.2775], [0.0001, 0.2775]);
  const cap = turned([[0.0064, 0.277], [0.0062, 0.2796], [0.0044, 0.2805], [0.0001, 0.2805]], 24);
  return { root: merge(pick('root')), blade: merge(pick('blade')), knob: merge([...pick('knob'), ...both(turned(w, 48))]), steel: merge([...pick('steel'), ...both(cap)]), slots: merge(pick('slots')) };
}

// --------------------------------------------------------- crash protection
export function sliders() {
  const nylon = [];
  const alu = [];
  const steel = [];
  const dark = [];
  // a puck on an axis along z: profile [r, distance from z0]
  const puck = (x, y, z0, prof) => lathe(prof, 36).rotateX(Math.PI / 2).translate(x, y, z0);
  const add = (list, g) => list.push(...both(g));
  {
    // frame sliders on the engine mounting bolts, out past the fairing
    const [x, y] = [0.2, 0.522];
    add(alu, puck(x, y, 0.17, [[0.0001, 0], [0.0165, 0], [0.0165, 0.004], [0.0135, 0.007], [0.0135, 0.054], [0.0175, 0.057], [0.0245, 0.0585], [0.0252, 0.06], [0.0252, 0.0655], [0.024, 0.067], [0.0001, 0.067]]));
    add(nylon, puck(x, y, 0.237, [[0.0232, 0], [0.0238, 0.002], [0.0222, 0.014], [0.0215, 0.03], [0.0232, 0.052], [0.0236, 0.062], [0.0222, 0.0685], [0.0185, 0.0725], [0.0108, 0.074], [0.0102, 0.073], [0.0102, 0.058], [0.0001, 0.058]]));
    add(steel, puck(x, y, 0.295, [[0.0078, 0], [0.0078, 0.0062], [0.007, 0.007], [0.0046, 0.007]]));
    add(dark, puck(x, y, 0.295, [[0.0046, 0.007], [0.0046, 0.003], [0.0001, 0.003]]));
  }
  // smaller pucks on the axle ends
  const axle = (p, z0) => {
    const g = { alu: [], nylon: [], steel: [] };
    add(g.alu, puck(p.x, p.y, z0, [[0.0001, 0], [0.0195, 0], [0.0205, 0.001], [0.0205, 0.0052], [0.0195, 0.006], [0.0001, 0.006]]));
    add(g.nylon, puck(p.x, p.y, z0 + 0.006, [[0.0188, 0], [0.019, 0.002], [0.0178, 0.013], [0.0184, 0.024], [0.0172, 0.0295], [0.0138, 0.032], [0.008, 0.0326], [0.0076, 0.032], [0.0076, 0.024], [0.0001, 0.024]]));
    add(g.steel, puck(p.x, p.y, z0 + 0.03, [[0.006, 0], [0.006, 0.005], [0.0052, 0.0056], [0.0001, 0.0056]]));
    return g;
  };
  const front = axle(FA, 0.1375);
  const rear = axle(RA, 0.1655);
  // paddock-stand spools under the swing arm
  const spools = [];
  const spoolBolts = [];
  {
    const [x, y] = [-0.612, 0.322];
    add(spools, puck(x, y, 0.1465, [[0.0001, 0], [0.0125, 0], [0.013, 0.003], [0.0095, 0.007], [0.0084, 0.013], [0.0095, 0.019], [0.0158, 0.0235], [0.0164, 0.0245], [0.0164, 0.0285], [0.0155, 0.0295], [0.007, 0.0295], [0.0066, 0.026], [0.0001, 0.026]]));
    add(spoolBolts, puck(x, y, 0.1725, [[0.0055, 0], [0.0055, 0.003], [0.003, 0.0032], [0.003, 0.001], [0.0001, 0.001]]));
  }
  const m = (l) => merge(l);
  return {
    frame: { alu: m(alu), nylon: m(nylon), steel: m(steel), dark: m(dark) },
    front: { alu: m(front.alu), nylon: m(front.nylon), steel: m(front.steel) },
    rear: { alu: m([...rear.alu, ...spools]), nylon: m(rear.nylon), steel: m([...rear.steel, ...spoolBolts]) },
  };
}

// ---------------------------------------------------------- steering damper
// Across the bike in front of the tank: its body swivels on a bracket on the
// frame, its rod is pinned to an arm on the top clamp, so it follows the bars.
// The figures are the ZX-6R's; by: how far from there it sits on another bike,
// foot: where its bracket is bolted to that one's frame.
export const damperAt = (by = [0, 0]) => ({ hold: V(0.3455 + by[0], 0.913 + by[1], 0.062), pin: V(0.3465 + by[0], 0.9135 + by[1], -0.062), axis: SD.clone(), stem: steerAt(0) });
export function damper(at, foot = [0.345, 0.862, 0.12]) {
  const along = (g) => g.rotateX(-Math.PI / 2); // +Y turned to -Z: from the hold towards the pin
  // body and rod in frames at the hold and at the pin, both looking from hold to pin
  const body = along(lathe([[0.0001, -0.034], [0.0092, -0.034], [0.0108, -0.0322], [0.0108, 0.0565], [0.0098, 0.058], [0.0052, 0.0585], [0.0046, 0.058]], 36));
  const caps = [along(lathe([[0.0062, -0.0405], [0.0088, -0.0395], [0.0094, -0.034], [0.0001, -0.034]], 28)), along(lathe([[0.0046, 0.0552], [0.0112, 0.0552], [0.0116, 0.0562], [0.0116, 0.0612], [0.0106, 0.0622], [0.0044, 0.0624]], 36))];
  const knob = [];
  for (let i = 0; i < 2; i++) knob.push(along(lathe([[0.0001, -0.0482 + i * 0.0001], [0.0066, -0.0482], [0.0074, -0.0474], [0.0074, -0.0415], [0.0066, -0.0405]], 18)));
  const rodG = along(cyl(0.0043, 0.0043, 0.1, 20).translate(0, -0.05, 0));
  const eye = [new THREE.SphereGeometry(0.0078, 20, 14), stand(cyl(0.0036, 0.0036, 0.022, 14), V(0, 0, 0), SD), stand(cyl(0.0056, 0.0062, 0.0035, 6), V(0, 0, 0).addScaledVector(SD, 0.0098), SD)];
  const clampG = [along(lathe([[0.0108, -0.0075], [0.0142, -0.0075], [0.0148, -0.0066], [0.0148, 0.0066], [0.0142, 0.0075], [0.0108, 0.0075]], 32)), place(rbox(0.012, 0.012, 0.0135, 0.002), { p: [0.002, -0.0155, 0] })];
  // bracket down to the frame spar
  const h = at.hold;
  const bracket = [sweep([V(h.x + 0.002, h.y - 0.0205, h.z), V(h.x + 0.002, h.y - 0.034, h.z + 0.008), V(foot[0] + 0.0005, foot[1] + 0.004, foot[2] - 0.02), V(foot[0] - 0.0005, foot[1] - 0.004, foot[2] + 0.002)], (t) => rrect(lerp(0.016, 0.024, t), 0.0056, 0.0016, 2), { steps: 20, up: V(1, 0, 0) })];
  const nuts = [stand(cyl(0.0042, 0.0046, 0.012, 12), V(h.x + 0.002, h.y - 0.0215, h.z), Y), stand(cyl(0.0058, 0.0062, 0.0042, 6), V(foot[0] - 0.0005, foot[1] + 0.002, foot[2] - 0.0015), Y)];
  // arm from the top clamp's stem nut out to the pin
  const q = at.pin;
  const nut = steerAt(S_UPPER_CLAMP + 0.0245);
  const arm = [stand(lathe([[0.0122, 0], [0.021, 0], [0.0218, 0.0008], [0.0218, 0.0055], [0.021, 0.0063], [0.0122, 0.0063]], 36), nut.clone().addScaledVector(SD, -0.0015), SD), sweep([nut.clone().addScaledVector(SD, 0.0015).add(V(-0.012, -0.004, -0.013)), nut.clone().addScaledVector(SD, 0.001).add(V(-0.03, -0.012, -0.036)), q.clone().addScaledVector(SD, -0.0125)], (t) => rrect(0.0052, lerp(0.02, 0.0135, t), 0.0015, 2), { steps: 16, up: SD })];
  return { body, caps: merge([...caps, ...clampG]), knob: merge(knob), rod: rodG, eye: merge(eye), bracket: merge(bracket), nuts: merge(nuts), arm: merge(arm) };
}

// ------------------------------------------------------------------ winglets
// A closed loop on each side: two small wings joined by a curved end plate.
export function winglet(by = [0, 0, 0]) {
  const path = [V(0.664, 0.8185, 0.194), V(0.655, 0.8165, 0.25), V(0.64, 0.8135, 0.302), V(0.632, 0.807, 0.3245), V(0.627, 0.7845, 0.331), V(0.629, 0.763, 0.3225), V(0.636, 0.7565, 0.3), V(0.651, 0.7535, 0.246), V(0.66, 0.7505, 0.187)].map((p) => p.add(V(...by)));
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
  const n = 46;
  // section along x (nose forward), thickness across the path
  const foil = [[1, 0], [0.93, 0.42], [0.74, 0.8], [0.4, 1], [-0.1, 0.86], [-0.6, 0.48], [-1, 0.09], [-1, -0.09], [-0.6, -0.4], [-0.1, -0.62], [0.4, -0.68], [0.74, -0.55], [0.93, -0.3]];
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    const nn = V(0, d.z, -d.y).normalize().multiplyScalar(1); // across the path: up over the top wing
    if (i === 0 && nn.y < 0) nn.negate();
    const tip = Math.sin(Math.PI * t);
    const chord = lerp(0.064, 0.041, smoothstep(tip, 0.2, 0.95));
    const th = lerp(0.0046, 0.0028, smoothstep(tip, 0.3, 0.95));
    rings.push(foil.map(([a, b]) => [p.x + a * chord, p.y + nn.y * b * th - a * 0.0035 * Math.cos(Math.PI * t), p.z + nn.z * b * th]));
  }
  const g = loft(rings, { closed: true, su: 2, sv: 1, creaseRows: [] });
  // it curls round on itself, so face it away from its own centre line
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const M = foil.length * 2;
  let s = 0;
  for (let i = 0; i <= n; i += 5) {
    const c = curve.getPointAt(i / n);
    const k = i * M + 6;
    s += (pos.getY(k) - c.y) * nor.getY(k) + (pos.getZ(k) - c.z) * nor.getZ(k);
  }
  return weave(s < 0 ? flipGeometry(g) : g);
}

// -------------------------------------------------------- wheels, forged look
// Five pairs of slim spokes on the stock rim section, hub and discs.
export function forgedWheel(front) {
  const spokes = [];
  const start = front ? 0.31 : 0.1;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + start;
    const at = (r, b, z = 0) => V(r * Math.cos(a + b), r * Math.sin(a + b), z);
    for (const s of [1, -1]) {
      const path = [at(0.042, s * 0.13), at(0.07, s * 0.115), at(0.11, s * 0.14), at(0.15, s * 0.185), at(0.194, s * 0.238)];
      spokes.push(sweep(path, (t) => {
        const depth = lerp(front ? 0.034 : 0.046, front ? 0.02 : 0.028, t) + 0.01 * smoothstep(t, 0.88, 1);
        const width = lerp(0.0135, 0.0092, smoothstep(t, 0, 0.6)) + 0.008 * smoothstep(t, 0.8, 1) ** 2;
        const k = lerp(0.55, 1, smoothstep(t, 0.76, 0.9));
        // a waisted section, milled hollow along both flanks
        const [d, w] = [depth / 2, width / 2];
        return [[d, w * 0.72], [d * 0.9, w], [d * 0.62, w], [d * 0.45, w * k], [-d * 0.45, w * k], [-d * 0.62, w], [-d * 0.9, w], [-d, w * 0.72], [-d, -w * 0.72], [-d * 0.9, -w], [-d * 0.62, -w], [-d * 0.45, -w * k], [d * 0.45, -w * k], [d * 0.62, -w], [d * 0.9, -w], [d, -w * 0.72]];
      }, { steps: 22, up: V(0, 0, 1) }));
    }
    // web tying each pair together at the hub
    spokes.push(sweep([at(0.05, 0), at(0.092, 0)], (t) => rrect(lerp(front ? 0.024 : 0.034, front ? 0.012 : 0.018, t), lerp(0.016, 0.02, t), 0.003, 2), { steps: 4, up: V(0, 0, 1) }));
  }
  return { spokes: merge(spokes), rim: merge([rimGeometry(front), hubGeometry(front)]) };
}

// ------------------------------------------------------------------ tank pads
// Pads laid on the tank: a grid shot onto the paint, lifted by the pad's
// thickness and rounded down to it along the edges.
export function drape(meshes, grid, rows, cols, reach, lift = 0.0021, from = V(0, 0.84, 0)) {
  const pos = [];
  const shoot = shooter(meshes, reach);
  const hit = (i, j) => {
    const { from, dir } = grid(i / rows, j / cols);
    return shoot(from, dir);
  };
  const H = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) H.push(hit(i, j));
  // smooth the lifting direction over the neighbours (panel creases)
  const at = (i, j) => H[clamp(i, 0, rows) * (cols + 1) + clamp(j, 0, cols)];
  const uv = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const h = at(i, j);
    if (!h) return null;
    const n = V(0, 0, 0);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (at(i + a, j + b)) n.add(at(i + a, j + b).n);
    n.normalize();
    const e = Math.min(i, rows - i, j, cols - j);
    const p = h.p.clone().addScaledVector(n, e === 0 ? -0.0006 : e === 1 ? lift * 0.72 : lift);
    pos.push(p.x, p.y, p.z);
    uv.push(...grid(i / rows, j / cols).uv);
  }
  const idx = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j;
    idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return facing(g, from);
}
// centre pad: along the spine of the tank's rear, narrow at the top
export function tankPad(meshes) {
  const spine = new THREE.CatmullRomCurve3([V(-0.034, 0.986, 0), V(-0.0889, 0.9472, 0), V(-0.1418, 0.8994, 0), V(-0.176, 0.848, 0)]);
  const half = kf([[0, 0.02], [0.1, 0.034], [0.3, 0.043], [0.42, 0.036], [0.55, 0.045], [0.78, 0.05], [0.9, 0.04], [1, 0.02]]);
  return drape(meshes, (u, v) => {
    const p = spine.getPointAt(u);
    const t = spine.getTangentAt(u);
    const n = V(-t.y, t.x, 0);
    if (n.y < 0) n.negate();
    const z = (v * 2 - 1) * half(u);
    return { from: p.clone().addScaledVector(n, 0.08).setZ(z), dir: n.clone().negate(), uv: [z / 0.026, (u * 0.2) / 0.026] };
  }, 54, 28, [[-0.24, 0.8, -0.075], [0.02, 1.02, 0.075]]);
}
// knee grips on both flanks
export function kneePads(meshes) {
  const lo = kf([[0, 0.858], [0.3, 0.838], [1, 0.842]]);
  const hi = kf([[0, 0.888], [0.35, 0.915], [1, 0.925]]);
  const round = (u) => {
    const [d, r] = [Math.min(u, 1 - u) * 0.157, 0.012];
    return d >= r ? 0 : r - Math.sqrt(r * r - (r - d) ** 2);
  };
  const one = (s) => drape(meshes, (u, v) => {
    const x = lerp(-0.112, 0.045, u);
    const y = lerp(lo(u) + round(u), hi(u) - round(u), v);
    return { from: V(x, y, s * 0.4), dir: V(0, 0, -s), uv: [x / 0.07, y / 0.0607] };
  }, 56, 22, s > 0 ? [[-0.14, 0.8, 0], [0.08, 0.96, 0.3]] : [[-0.14, 0.8, -0.3], [0.08, 0.96, 0]]);
  return [one(1), one(-1)];
}
