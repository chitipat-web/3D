// People who work at the circuit: marshals, mechanics, camera operators.
import * as THREE from 'three';
import { tinted } from './ride-mesh.js';

const { PI, cos, hypot, sin } = Math;

// A tube through places [x, y, z, radius], with n sides and closed ends.
// flat: how deep it is for its width
export function tubing(points, n = 6, flat = 1) {
  const [pos, uv, idx] = [[], [], []];
  points.forEach((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = hypot(...t) || 1;
    t = t.map((v) => v / l);
    // across it: level, or along x where it stands upright
    const e = Math.abs(t[1]) > 0.8 ? [1, 0, 0] : [t[2], 0, -t[0]];
    const d = e[0] * t[0] + e[1] * t[1] + e[2] * t[2];
    const u = e.map((v, k) => v - d * t[k]);
    const m = hypot(...u);
    const x = u.map((v) => v / m);
    const y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]];
    for (let k = 0; k < n; k++) {
      const w = ((k + 0.5) / n) * PI * 2;
      for (let q = 0; q < 3; q++) pos.push(p[q] + (x[q] * cos(w) + y[q] * sin(w) * flat) * p[3]);
      uv.push(0, 0);
      if (i) { const [o, c] = [(i - 1) * n + k, (i - 1) * n + ((k + 1) % n)]; idx.push(o, o + n, c, c, o + n, c + n); }
    }
  });
  const last = (points.length - 1) * n;
  for (let k = 1; k < n - 1; k++) idx.push(0, k, k + 1, last, last + k + 1, last + k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // facing out, whichever way the points run
  g.setIndex(idx);
  g.computeVertexNormals();
  const [nm, c] = [g.attributes.normal, points[1]];
  const k = n; // the second ring
  if ((pos[k * 3] - c[0]) * nm.getX(k) + (pos[k * 3 + 1] - c[1]) * nm.getY(k) + (pos[k * 3 + 2] - c[2]) * nm.getZ(k) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

// elbow and hand of the right arm and of the left one
const ARMS = {
  down: [[0.25, 1.15, 0.03, 0.23, 0.9, -0.06], [0.25, 1.15, 0.03, 0.24, 0.9, -0.05]],
  hips: [[0.36, 1.17, 0.07, 0.18, 1.01, -0.05], [0.36, 1.17, 0.07, 0.18, 1.01, -0.05]],
  crossed: [[0.25, 1.17, -0.05, -0.08, 1.2, -0.19], [0.25, 1.15, -0.05, -0.06, 1.15, -0.2]],
  busy: [[0.25, 1.16, -0.05, 0.13, 1.12, -0.34], [0.25, 1.16, -0.04, 0.17, 1.08, -0.32]],
  flag: [[0.38, 1.3, -0.08, 0.52, 1.18, -0.3], [0.25, 1.15, 0.03, 0.24, 0.9, -0.05]],
  camera: [[0.3, 1.2, -0.12, 0.17, 1.33, -0.4], [0.29, 1.24, -0.12, 0.12, 1.42, -0.38]],
};
const SKIN = ['#b98a6a', '#a87552', '#8d6043'];

// Someone at x, y, z looking towards -z, turned by `turn`: about 300 triangles.
// wear: colour of the top, the trousers, the cap; vest: bands that shine
export function human(x, y, z, { top = '#d9600f', legs = top, cap = '#e9e9e4', turn = 0, arms = 'down', size = 1, skin = 0, headset = false, vest = false } = {}) {
  const face = SKIN[skin % SKIN.length];
  const out = [];
  const put = (g, c) => out.push(tinted(g, c));
  for (const s of [-1, 1]) {
    put(tubing([[s * 0.085, 0.93, 0, 0.098], [s * 0.095, 0.74, -0.005, 0.088], [s * 0.1, 0.5, -0.012, 0.066], [s * 0.105, 0.3, 0.012, 0.06], [s * 0.11, 0.07, 0.02, 0.055]], 6), legs);
    put(tubing([[s * 0.112, 0.045, 0.075, 0.042], [s * 0.118, 0.055, 0, 0.056], [s * 0.128, 0.035, -0.13, 0.046], [s * 0.132, 0.03, -0.17, 0.026]], 5), '#1b1c1e');
    const [ex, ey, ez, hx, hy, hz] = ARMS[arms][s > 0 ? 0 : 1];
    put(tubing([[s * 0.16, 1.44, 0, 0.066], [s * 0.21, 1.38, 0.005, 0.064], [s * ex, ey, ez, 0.05], [s * (hx * 0.86 + ex * 0.14), hy * 0.86 + ey * 0.14, hz * 0.86 + ez * 0.14, 0.038]], 6), top);
    put(tubing([[s * (hx * 0.88 + ex * 0.12), hy * 0.88 + ey * 0.12, hz * 0.88 + ez * 0.12, 0.034], [s * hx, hy, hz, 0.042], [s * hx, hy - 0.05, hz - 0.03, 0.026]], 5), face);
  }
  put(tubing([[0, 0.86, 0, 0.15], [0, 0.98, 0, 0.168], [0, 1.1, 0, 0.158], [0, 1.27, -0.008, 0.185], [0, 1.4, 0, 0.188], [0, 1.475, 0.008, 0.115], [0, 1.5, 0.01, 0.062]], 9, 0.64), top);
  if (vest) for (const [h, r] of [[1.08, 0.168], [1.24, 0.19]]) put(tubing([[0, h - 0.025, -0.004, r], [0, h + 0.025, -0.004, r + 0.002]], 9, 0.66), '#e6ebe9');
  put(tubing([[0, 1.47, 0.008, 0.055], [0, 1.56, 0, 0.052]], 6), face);
  put(new THREE.SphereGeometry(0.104, 9, 7).scale(0.86, 1.18, 1.02).translate(0, 1.645, -0.012), face);
  put(new THREE.SphereGeometry(0.113, 9, 4, 0, PI * 2, 0, PI * 0.5).scale(0.9, 1, 1.06).translate(0, 1.672, -0.008), cap);
  put(new THREE.BoxGeometry(0.13, 0.014, 0.1).rotateX(0.16).translate(0, 1.676, -0.15), cap);
  if (headset) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.044, 0.044, 0.04, 8).rotateZ(PI / 2).translate(s * 0.1, 1.635, 0), '#16181a');
  return out.map((g) => g.scale(size, size, size).rotateY(turn).translate(x, y, z));
}
