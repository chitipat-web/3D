// Creased Catmull-Clark subdivision surfaces.
//
// Body parts are sculpted as sparse cages of named 3-D points (metres; the
// points were triangulated from several studio photos of the 2019 bike). The
// surface passes through the cage points, feature lines are kept as creases
// with a chosen softness, and panels get a real thickness with a small
// rounded edge, so they catch light along their borders like moulded parts.
import * as THREE from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const ek = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);

// One Catmull-Clark step. mesh = { p, f, s: Map(edge -> sharpness), c: Set(corner vertices), m: face tags }
function step(M) {
  const { p, f, s, c, m } = M;
  const nv = p.length;
  const edges = new Map(); // key -> { a, b, f: [] }
  const vf = Array.from({ length: nv }, () => []);
  f.forEach((q, i) => {
    for (let k = 0; k < q.length; k++) {
      const a = q[k];
      const b = q[(k + 1) % q.length];
      vf[a].push(i);
      const key = ek(a, b);
      let e = edges.get(key);
      if (!e) edges.set(key, (e = { a, b, f: [] }));
      e.f.push(i);
    }
  });
  const fp = f.map((q) => {
    const o = [0, 0, 0];
    for (const v of q) for (let k = 0; k < 3; k++) o[k] += p[v][k] / q.length;
    return o;
  });
  const np = new Array(nv);
  const fBase = nv;
  const eBase = nv + f.length;
  const ei = new Map();
  let n = eBase;
  const ve = Array.from({ length: nv }, () => []);
  const ePts = [];
  const ns = new Map();
  const nt = new Set();
  for (const [key, e] of edges) {
    const sh = e.f.length < 2 ? Infinity : s.get(key) || 0;
    e.s = sh;
    ve[e.a].push(e);
    ve[e.b].push(e);
    const A = p[e.a];
    const B = p[e.b];
    const mid = [0, 1, 2].map((k) => (A[k] + B[k]) / 2);
    let pt = mid;
    if (sh < 1) {
      const F = fp[e.f[0]];
      const G = fp[e.f[1]];
      const sm = [0, 1, 2].map((k) => (A[k] + B[k] + F[k] + G[k]) / 4);
      pt = sh > 0 ? sm.map((v, k) => v * (1 - sh) + mid[k] * sh) : sm;
    }
    ei.set(key, n);
    ePts.push(pt);
    if (sh > 1) {
      ns.set(ek(e.a, n), sh - 1);
      ns.set(ek(n, e.b), sh - 1);
    }
    if (M.t && M.t.has(key)) nt.add(ek(e.a, n)).add(ek(n, e.b));
    n++;
  }
  for (let v = 0; v < nv; v++) {
    const P = p[v];
    const E = ve[v];
    if (!E.length) {
      np[v] = P.slice();
      continue;
    }
    const sharp = E.filter((e) => e.s > 0);
    if (c.has(v) || sharp.length > 2) {
      np[v] = P.slice();
      continue;
    }
    const nE = E.length;
    const nF = vf[v].length;
    const smooth = () => {
      const o = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        let F = 0;
        for (const i of vf[v]) F += fp[i][k] / nF;
        let R = 0;
        for (const e of E) R += (p[e.a][k] + p[e.b][k]) / 2 / nE;
        o[k] = (F + 2 * R + (nE - 3) * P[k]) / nE;
      }
      return o;
    };
    if (sharp.length === 2) {
      const q = sharp.map((e) => p[e.a === v ? e.b : e.a]);
      const cr = [0, 1, 2].map((k) => (6 * P[k] + q[0][k] + q[1][k]) / 8);
      const w = Math.min(1, (sharp[0].s + sharp[1].s) / 2);
      if (w >= 1) np[v] = cr;
      else {
        const sm = smooth();
        np[v] = sm.map((a, k) => a * (1 - w) + cr[k] * w);
      }
    } else np[v] = smooth();
  }
  for (const q of fp) np.push(q);
  for (const q of ePts) np.push(q);
  const nf = [];
  const nm = [];
  f.forEach((q, i) => {
    const L = q.length;
    for (let k = 0; k < L; k++) {
      nf.push([q[k], ei.get(ek(q[k], q[(k + 1) % L])), fBase + i, ei.get(ek(q[(k + L - 1) % L], q[k]))]);
      nm.push(m[i]);
    }
  });
  return { p: np, f: nf, s: ns, c, m: nm, t: nt };
}

// Thin-plate relaxation of a subdivided mesh between its feature lines (the
// creases and the border, which stay put): takes the ripples of a hand
// measured cage out of the reflections.
// `hold`: how firmly the measured points (the first `own` of the mesh) are kept.
function relax(M, n, tension = 0, hold = 0, own = 0) {
  const { p, f, t, c } = M;
  const nb = p.map(() => new Set());
  const cnt = new Map();
  for (const q of f) q.forEach((a, k) => {
    const b = q[(k + 1) % q.length];
    nb[a].add(b);
    nb[b].add(a);
    cnt.set(ek(a, b), (cnt.get(ek(a, b)) || 0) + 1);
  });
  const fix = new Set(c);
  for (const [k, v] of cnt) if (v === 1 || t.has(k)) {
    const a = Math.floor(k / 1e6);
    fix.add(a).add(k - a * 1e6);
  }
  const N = nb.map((q) => [...q]);
  // neighbours count by nearness, so that uneven cages do not leave dimples
  const W = N.map((q, i) => {
    const w = q.map((j) => 1 / Math.max(1e-4, len(sub(p[i], p[j]))));
    const t = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / t);
  });
  const lap = (X) => X.map((q, i) => {
    const o = [0, 0, 0];
    N[i].forEach((j, h) => {
      for (let k = 0; k < 3; k++) o[k] += X[j][k] * W[i][h];
    });
    return sub(o, q);
  });
  let P = p;
  for (let it = 0; it < n; it++) {
    // no bending is passed on across a feature line, so the faces on both
    // sides of a fold stay calm right up to it
    const L = lap(P);
    for (const i of fix) L[i] = [0, 0, 0];
    const B = lap(L);
    P = P.map((q, i) => (fix.has(i) ? q : q.map((v, k) => v - 0.3 * B[i][k] + tension * L[i][k] + (i < own ? hold * (p[i][k] - v) : 0))));
  }
  return { ...M, p: P };
}

// cage({ pts, faces, ... }) -> BufferGeometry (or an array of groups by tag)
//   pts:    { name: [x, y, z] }
//   faces:  [[name, name, name, name?...], ...]; a trailing number is the material index
//   crease: [[sharpness, name, name, ...], ...] polylines of cage edges
//   corner: [names] vertices that stay sharp
//   soft:   [names] corners that end in a small radius
//   levels: subdivision steps; interp: pass through the cage points
//   mirror: 'join' builds both halves as one surface across z = 0
//   thick:  panel thickness (0 = open sheet); round: edge radius
//   thin:   [names] points round which the edge thickness tapers off
//   relax:  thin-plate iterations between the feature lines (0 = none)
//   tension: pulls the relaxed surface taut, so that it does not bulge
//   hold:   0..1, how firmly the relaxed surface is kept on the cage points
//   out:    a point on the outside, or a direction, to orient the faces
export function cage(def) {
  const { pts, faces, crease = [], corner = [], levels = 3, interp = true, mirror = null, thick = 0, round = 0.0012, uv = null, free = [], split = 32, fair = 3, fairLine = 1 } = def;
  const ids = new Map();
  let p = [];
  const id = (n) => {
    if (!ids.has(n)) {
      if (!pts[n]) throw new Error('cage: unknown point ' + n);
      ids.set(n, p.length);
      p.push(pts[n].slice());
    }
    return ids.get(n);
  };
  let f = [];
  let m = [];
  for (const q of faces) {
    const tag = typeof q[q.length - 1] === 'number' ? q[q.length - 1] : 0;
    f.push(q.filter((a) => typeof a !== 'number').map(id));
    m.push(tag);
  }
  const s = new Map();
  for (const [sh, ...line] of crease) for (let i = 0; i < line.length - 1; i++) s.set(ek(id(line[i]), id(line[i + 1])), sh);
  const c = new Set(corner.map(id));
  const fr = new Set(free.map(id));
  const softC = new Set((def.soft || []).map(id));
  softC.forEach((v) => c.add(v));
  if (mirror === 'join') {
    const map = p.map((q, i) => (Math.abs(q[2]) < 1e-5 ? i : -1));
    const n0 = p.length;
    for (let i = 0; i < n0; i++) if (map[i] < 0) {
      map[i] = p.length;
      p.push([p[i][0], p[i][1], -p[i][2]]);
      if (c.has(i)) c.add(map[i]);
      if (fr.has(i)) fr.add(map[i]);
    }
    f = f.concat(f.map((q) => q.map((v) => map[v]).reverse()));
    m = m.concat(m);
    for (const [k, v] of [...s]) {
      const a = Math.floor(k / 1e6);
      s.set(ek(map[a], map[k - a * 1e6]), v);
    }
  }
  // consistent winding, then face the outside
  orient(p, f, def.out);
  const run = (P) => {
    let M = { p: P, f, s, c, m, t: new Set([...s].filter(([, v]) => v >= 1.5).map(([k]) => k)) };
    for (let i = 0; i < levels; i++) {
      M = step(M);
      if (i === 1 && def.relax) M = relax(M, def.relax, def.tension, def.hold, P.length);
      // once more on the finer mesh, for the ripples right beside the folds
      if (i === 2 && def.relax && levels > 3) M = relax(M, def.relax, def.tension, def.hold, P.length);
      // soft corners: straight edges up to them, then a small radius
      if (i === levels - 2 && softC.size) M.c = new Set([...M.c].filter((v) => !softC.has(v)));
    }
    return M;
  };
  // Points inside a smooth face are only guides: they are faired (thin-plate
  // smoothing) instead of being hit exactly, so small errors in the measured
  // points do not show as waves in the reflections.
  {
    const nb = p.map(() => new Set());
    const cnt = new Map();
    for (const q of f) q.forEach((a, k) => {
      const b = q[(k + 1) % q.length];
      nb[a].add(b);
      nb[b].add(a);
      cnt.set(ek(a, b), (cnt.get(ek(a, b)) || 0) + 1);
    });
    const line = p.map(() => []);
    p.forEach((_, a) => nb[a].forEach((b) => {
      if (cnt.get(ek(a, b)) === 1 || (s.get(ek(a, b)) || 0) > 1.5) line[a].push(b);
    }));
    const pin = new Set((def.pin || []).filter((n) => ids.has(n)).map(id));
    const inner = p.map((_, i) => !line[i].length && !c.has(i) && !pin.has(i));
    const avg = (P, i, set) => {
      const o = [0, 0, 0];
      for (const j of set) for (let k = 0; k < 3; k++) o[k] += P[j][k] / set.length;
      return o;
    };
    // (with `hold` the relaxation below does this, bound to the points)
    for (let it = 0; it < (def.hold ? 0 : fair); it++) {
      const L = p.map((q, i) => (nb[i].size ? sub(avg(p, i, [...nb[i]]), q) : [0, 0, 0]));
      const next = p.map((q, i) => {
        if (inner[i]) {
          const B = sub(avg(L, i, [...nb[i]]), L[i]);
          return q.map((v, k) => v + 0.3 * L[i][k] - 0.3 * B[k]);
        }
        return q;
      });
      for (let i = 0; i < p.length; i++) p[i] = next[i];
    }
    // feature lines: take out the jitter along the line, keep its corners
    for (let it = 0; it < fairLine; it++) {
      const next = p.map((q, i) => {
        if (line[i].length !== 2 || c.has(i) || pin.has(i)) return q;
        const [a, b] = line[i].map((j) => p[j]);
        const u = len(sub(a, q));
        const w = len(sub(b, q));
        const m0 = a.map((v, k) => (v * w + b[k] * u) / (u + w));
        return q.map((v, k) => v + 0.12 * (m0[k] - v));
      });
      for (let i = 0; i < p.length; i++) p[i] = next[i];
    }
    if (!def.hold) inner.forEach((v, i) => v && fr.add(i));
  }
  let ctrl = p.map((q) => q.slice());
  if (interp) {
    // move the control points until the surface passes through the cage
    const lv = Math.min(levels, 2);
    for (let it = 0; it < 7; it++) {
      let M = { p: ctrl, f, s, c, m };
      for (let i = 0; i < lv; i++) M = step(M);
      ctrl = ctrl.map((q, i) => (fr.has(i) ? q : q.map((v, k) => v + 0.9 * (p[i][k] - M.p[i][k]))));
    }
  }
  const M = run(ctrl);
  if (def.raw) return M;
  // panels wedge out towards the named `thin` points, where several seams meet
  const near = (def.thin || []).filter((n) => ids.has(n)).map((n) => M.p[id(n)]);
  const wedge = (v) => near.reduce((k, q) => Math.min(k, Math.max(0.1, len(sub(M.p[v], q)) / (def.taper || 0.03))), 1);
  return build(M, { thick, round, uv, split, wedge });
}

function orient(p, f, out) {
  const map = new Map();
  f.forEach((q, i) => q.forEach((a, k) => {
    const b = q[(k + 1) % q.length];
    const key = ek(a, b);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push([i, a]);
  }));
  const seen = new Set();
  const fn = (q) => {
    const o = [0, 0, 0];
    for (let k = 1; k < q.length - 1; k++) {
      const n = cross(sub(p[q[k]], p[q[0]]), sub(p[q[k + 1]], p[q[0]]));
      for (let j = 0; j < 3; j++) o[j] += n[j];
    }
    return o;
  };
  for (let r = 0; r < f.length; r++) {
    if (seen.has(r)) continue;
    const comp = [r];
    seen.add(r);
    for (let h = 0; h < comp.length; h++) {
      const q = f[comp[h]];
      for (let k = 0; k < q.length; k++) {
        const a = q[k];
        const b = q[(k + 1) % q.length];
        for (const [i] of map.get(ek(a, b))) {
          if (seen.has(i)) continue;
          const g = f[i];
          // the neighbour must run the shared edge the other way
          const at = g.indexOf(a);
          if (g[(at + 1) % g.length] === b) g.reverse();
          seen.add(i);
          comp.push(i);
        }
      }
    }
    let score = 0;
    for (const i of comp) {
      const n = fn(f[i]);
      const cx = [0, 0, 0];
      for (const v of f[i]) for (let j = 0; j < 3; j++) cx[j] += p[v][j] / f[i].length;
      // out: { from: [x, y, z] } a point inside the shape, or a direction
      const d = out && out.from ? sub(cx, out.from) : out || [0, 0, 1];
      score += dot(n, d);
    }
    if (score < 0) for (const i of comp) f[i].reverse();
  }
}

function build(M, { thick, round, uv, split, wedge = () => 1 }) {
  const { p, f, m } = M;
  // smooth the normals across every edge flatter than `split` degrees
  const cosA = Math.cos((split * Math.PI) / 180);
  const fn = f.map((q) => {
    const n = cross(sub(p[q[2]], p[q[0]]), sub(p[q[3]], p[q[1]]));
    return n;
  });
  const un = fn.map(unit);
  const vf = Array.from({ length: p.length }, () => []);
  f.forEach((q, i) => q.forEach((v) => vf[v].push(i)));
  const nrm = f.map((q, i) => q.map((v) => {
    const o = [0, 0, 0];
    for (const j of vf[v]) if (dot(un[i], un[j]) > cosA) for (let k = 0; k < 3; k++) o[k] += fn[j][k];
    return unit(o);
  }));
  const vn = p.map((_, v) => {
    const o = [0, 0, 0];
    for (const j of vf[v]) for (let k = 0; k < 3; k++) o[k] += un[j][k];
    return unit(o);
  });
  const pos = [];
  const nor = [];
  const uvs = [];
  const idx = [];
  const emit = (P, N, W = P) => {
    pos.push(P[0], P[1], P[2]);
    nor.push(N[0], N[1], N[2]);
    const t = uv ? uv(W) : [0, 0];
    uvs.push(t[0], t[1]);
    return pos.length / 3 - 1;
  };
  // boundary, pulled in by the edge radius
  const next = new Map();
  if (thick > 0) {
    const cnt = new Map();
    f.forEach((q) => q.forEach((a, k) => {
      const b = q[(k + 1) % 4];
      cnt.set(ek(a, b), (cnt.get(ek(a, b)) || 0) + 1);
    }));
    f.forEach((q, i) => q.forEach((a, k) => {
      const b = q[(k + 1) % 4];
      if (cnt.get(ek(a, b)) === 1) next.set(a, [b, i]);
    }));
  }
  const prev = new Map([...next].map(([a, [b]]) => [b, a]));
  const outw = new Map();
  for (const [a, [b]] of next) {
    const q = prev.get(a);
    const t = unit(sub(p[b], q !== undefined ? p[q] : p[a]));
    outw.set(a, unit(cross(t, vn[a])));
  }
  const P = p.map((q, v) => (outw.has(v) ? q.map((x, k) => x - outw.get(v)[k] * round) : q));
  // vertices shared between faces that agree on the normal
  const tags = [...new Set(m)].sort((a, b) => a - b);
  const groups = [];
  const back = thick > 0;
  for (const tag of tags) {
    const start = idx.length;
    const cache = new Map();
    f.forEach((q, i) => {
      if (m[i] !== tag) return;
      const id = q.map((v, k) => {
        const n = nrm[i][k];
        const key = v + '|' + n.map((x) => Math.round(x * 500)).join();
        if (!cache.has(key)) cache.set(key, emit(P[v], n, p[v]));
        return cache.get(key);
      });
      const d1 = len(sub(p[q[0]], p[q[2]]));
      const d2 = len(sub(p[q[1]], p[q[3]]));
      const tri = d1 <= d2 ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3];
      for (const t of tri) idx.push(id[t]);
    });
    if (back) {
      const ring = new Map();
      const r4 = round * 0.3;
      const rim = (v) => {
        if (ring.has(v)) return ring.get(v);
        const n = vn[v];
        const o = outw.get(v);
        const at = (a, b) => p[v].map((x, k) => x + o[k] * a - n[k] * b);
        const nn = (a, b) => unit([0, 1, 2].map((k) => o[k] * a + n[k] * b));
        const r = [emit(at(-round, 0), nn(0.1, 1), p[v]), emit(at(-r4, r4), nn(1, 1), p[v]), emit(at(0, round), nn(1, 0.05), p[v]), emit(at(0, Math.max(round * 1.05, thick * wedge(v))), nn(1, 0), p[v])];
        ring.set(v, r);
        return r;
      };
      for (const [a, [b, i]] of next) {
        if (m[i] !== tag) continue;
        const A = rim(a);
        const B = rim(b);
        for (let k = 0; k < 3; k++) idx.push(A[k], A[k + 1], B[k], B[k], A[k + 1], B[k + 1]);
      }
    }
    groups.push([start, idx.length - start, tag]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  if (groups.length > 1) for (const [a, n, t] of groups) g.addGroup(a, n, t);
  return g;
}
