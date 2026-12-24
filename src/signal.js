// Front turn signal of the 2019 ZX-6R: a four-cornered clear lens, flush in
// the leading edge of the mid cowl. Behind it sit a smooth round cup with the
// amber bulb, bright facets above it, and a wedge of level flutes in front.
import * as THREE from 'three';
import { loft, merge, rod } from './geom.js';

const V = (a) => new THREE.Vector3(...a);

// corners: front tip, top, rear and bottom corner of the lens
export function signalParts(corners) {
  const C = corners.map(V);
  const mid = C.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(0.25);
  const [T, U, W, B] = C;
  const n = new THREE.Vector3().crossVectors(W.clone().sub(T), U.clone().sub(B)).normalize();
  if (n.z < 0) n.negate();
  // frame in the lens: a runs along the front edge up to the tip, b to the rear
  const a = T.clone().sub(B);
  a.addScaledVector(n, -a.dot(n)).normalize();
  const b = new THREE.Vector3().crossVectors(n, a);
  if (b.y < 0) b.negate();
  const loc = C.map((q) => { const d = q.clone().sub(mid); return [d.dot(a), d.dot(b), d.dot(n)]; });
  // height of the lens over that frame: the corners do not lie in one plane
  const cog = [0, 1].map((k) => loc.reduce((s, q) => s + q[k], 0) / 4);
  const wz = (x, y) => {
    let q = 0;
    let t = 0;
    for (const [e, f, h] of loc) {
      const k = 1 / ((x - e) ** 2 + (y - f) ** 2 + 1e-5);
      q += k * h;
      t += k;
    }
    return q / t;
  };
  const at = (x, y, d) => mid.clone().addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, wz(x, y) + d);
  // outline moved inwards by d metres
  const inset = (d) => {
    const L = loc.map((q, i) => {
      const r = loc[(i + 1) % 4];
      const t = [r[0] - q[0], r[1] - q[1]];
      const l = Math.hypot(...t);
      let m = [-t[1] / l, t[0] / l];
      if ((cog[0] - q[0]) * m[0] + (cog[1] - q[1]) * m[1] < 0) m = [-m[0], -m[1]];
      return { p: [q[0] + m[0] * d, q[1] + m[1] * d], t };
    });
    return L.map((q, i) => {
      const o = L[(i + 3) % 4];
      const x = o.t[0] * q.t[1] - o.t[1] * q.t[0];
      const s = ((q.p[0] - o.p[0]) * q.t[1] - (q.p[1] - o.p[1]) * q.t[0]) / x;
      return [o.p[0] + o.t[0] * s, o.p[1] + o.t[1] * s];
    });
  };

  const pos = [];
  const col = [];
  const tri = (p, q, r, v) => {
    // flutes that run into a corner of the lens end in a point
    if (q.clone().sub(p).cross(r.clone().sub(p)).lengthSq() < 1e-18) return;
    for (const x of [p, q, r]) {
      pos.push(...x.toArray());
      col.push(...v);
    }
  };
  const quad = (p, q, r, s, v) => {
    tri(p, q, r, v);
    tri(p, r, s, v);
  };
  const grey = (v) => [v * 0.98, v * 0.985, v];

  // ---- round cup
  const cup = { x: -0.012, y: 0.0052, r: 0.0172, d: -0.013, deep: 0.014 };
  const SEG = 40;
  const RINGS = 6;
  const cupAt = (k, j) => {
    const e = (k / SEG) * Math.PI * 2;
    const r = 0.004 + (cup.r - 0.004) * (j / RINGS);
    return at(cup.x + r * Math.cos(e), cup.y + r * Math.sin(e), cup.d - cup.deep * (1 - (r / cup.r) ** 2));
  };
  const cupPos = [];
  const cupIdx = [];
  for (let j = 0; j <= RINGS; j++) for (let k = 0; k <= SEG; k++) cupPos.push(...cupAt(k, j).toArray());
  for (let j = 0; j < RINGS; j++) for (let k = 0; k < SEG; k++) {
    const i = j * (SEG + 1) + k;
    cupIdx.push(i, i + 1, i + SEG + 1, i + 1, i + SEG + 2, i + SEG + 1);
  }
  const cupG = new THREE.BufferGeometry();
  cupG.setAttribute('position', new THREE.Float32BufferAttribute(cupPos, 3));
  cupG.setAttribute('color', new THREE.Float32BufferAttribute(cupPos.map((_, i) => [0.86, 0.85, 0.84][i % 3]), 3));
  cupG.setIndex(cupIdx);
  cupG.computeVertexNormals();

  // ---- facets between the cup and the rim, each cut into narrow flutes
  const rim = inset(0.0034);
  const ridge = -0.0128; // the fluted wedge starts below this line
  const cut = [];
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % 4];
    if (p[1] >= ridge) cut.push(p);
    if (p[1] >= ridge !== q[1] >= ridge) {
      const t = (ridge - p[1]) / (q[1] - p[1]);
      cut.push([p[0] + (q[0] - p[0]) * t, ridge]);
    }
  });
  const edgeAt = (e) => {
    const d = [Math.cos(e), Math.sin(e)];
    let best = 1;
    cut.forEach((p, i) => {
      const q = cut[(i + 1) % cut.length];
      const t = [q[0] - p[0], q[1] - p[1]];
      const x = d[0] * t[1] - d[1] * t[0];
      if (Math.abs(x) < 1e-12) return;
      const o = [p[0] - cup.x, p[1] - cup.y];
      const s = (o[0] * t[1] - o[1] * t[0]) / x;
      const u = (o[0] * d[1] - o[1] * d[0]) / x;
      if (s > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, s);
    });
    return [cup.x + d[0] * best, cup.y + d[1] * best];
  };
  const angles = cut.map((p) => Math.atan2(p[1] - cup.y, p[0] - cup.x)).sort((x, y) => x - y);
  const FACETS = [1, 0.7, 0.95, 1, 0.5, 1, 0.85, 1, 0.6, 0.95];
  let fi = 0;
  angles.forEach((e0, i) => {
    const e1 = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    const nf = Math.max(1, Math.round((e1 - e0) / 0.5));
    for (let k = 0; k < nf; k++) {
      const tone = FACETS[fi++ % FACETS.length];
      const f0 = e0 + ((e1 - e0) * k) / nf;
      const f1 = e0 + ((e1 - e0) * (k + 1)) / nf;
      // two steps, the outer one cut finer and set back a little
      for (const [r0, r1, ribs, drop] of [[0, 0.46, 3, 0], [0.46, 1, 7, 0.0016]]) for (let j = 0; j < ribs; j++) {
        const g = [j, j + 0.5, j + 1].map((t) => f0 + ((f1 - f0) * t) / ribs);
        const dip = [0, 0.0009, 0];
        const on = (e, m, t) => {
          const o = edgeAt(e);
          const x = cup.x + cup.r * Math.cos(e);
          const y = cup.y + cup.r * Math.sin(e);
          return at(x + (o[0] - x) * t, y + (o[1] - y) * t, cup.d + (-0.0055 - cup.d) * t - drop * (1 - t) - dip[m]);
        };
        const lo = g.map((e, m) => on(e, m, r0));
        const hi = g.map((e, m) => on(e, m, r1));
        // a hint of the amber bulb in some of the flutes
        const amber = drop ? j === 3 && fi % 4 === 1 : j === 1 && fi % 5 === 2;
        const v = amber ? [0.8, 0.5, 0.28] : grey(Math.min(1, tone * (0.75 + 0.12 * ((j * 5 + fi * 3) % 5))));
        quad(lo[0], hi[0], hi[1], lo[1], v);
        quad(lo[1], hi[1], hi[2], lo[2], v.map((x) => x * 0.6));
      }
    }
  });

  // ---- wedge of level flutes along the front edge
  const low = rim.filter((p) => p[1] < ridge).sort((p, q) => p[0] - q[0]);
  const top = cut.filter((p) => Math.abs(p[1] - ridge) < 1e-9).sort((p, q) => p[0] - q[0]);
  const N = 40;
  const lean = 0.0135; // the flutes run level while the edge climbs
  const on = (e, x) => { const t = Math.min(1, Math.max(0, (x - e[0][0]) / (e[1][0] - e[0][0]))); return [e[0][0] + (e[1][0] - e[0][0]) * t, e[0][1] + (e[1][1] - e[0][1]) * t]; };
  const line = (t) => { const x = low[0][0] + (Math.max(low[1][0], top[1][0]) + lean - low[0][0]) * t; return [on(low, x), on(top, x - lean)]; };
  for (let k = 0; k < N; k++) {
    const rows = [0, 0.28, 0.72, 1].map((m) => line((k + m) / N));
    const h = [0, 0.0016, 0.0016, 0];
    const P = rows.map(([p, q], m) => [at(...p, -0.0045 + h[m]), at(...q, -0.0125 + h[m] * 0.6)]);
    const tone = [1, 0.62, 0.16];
    for (let m = 0; m < 3; m++) quad(P[m][0], P[m + 1][0], P[m + 1][1], P[m][1], k > 14 && k < 23 && m === 1 && k % 3 ? [0.85, 0.52, 0.22] : grey(tone[m] * (0.8 + 0.2 * ((k * 7) % 3))));
  }
  const cutG = new THREE.BufferGeometry();
  cutG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cutG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  cutG.computeVertexNormals();

  // ---- stepped edge of the clear lens: thin bright lines inside the rim
  const steps = [];
  for (const [d, h, r] of [[0.0015, -0.0008, 0.00025], [0.0032, -0.0022, 0.0004]]) {
    const q = inset(d).map(([x, y]) => at(x, y, h));
    // the second line runs along the rear edges only
    q.forEach((p, i) => { if (h > -0.001 || i === 1 || i === 2) steps.push(rod(p, q[(i + 1) % 4], r, 5)); });
  }

  // ---- bulb: a small amber glass in a grey socket
  const o = at(cup.x, cup.y, cup.d - cup.deep);
  const axis = n.clone();
  const p = (d) => o.clone().addScaledVector(axis, d);
  const socket = rod(p(-0.004), p(0.0035), 0.0052, 20, 0.0046);
  const glass = [rod(p(0.003), p(0.011), 0.0044, 20, 0.0044)];
  const cap = new THREE.SphereGeometry(0.0044, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis));
  cap.translate(...p(0.011).toArray());
  glass.push(cap);

  // ---- black housing behind it all
  const wall = (d, h) => inset(d).map(([x, y]) => at(x, y, h).toArray());
  const housing = loft([wall(-0.0012, -0.0008), wall(0.0008, -0.0012), wall(0.006, -0.03), wall(0.024, -0.034)], { closed: true, creaseRows: [1, 2], creaseCols: [0, 1, 2, 3], su: 1, sv: 1 });
  return { cup: cupG, facets: cutG, steps: merge(steps), socket, bulb: merge(glass), housing };
}
