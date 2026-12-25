// Cockpit seen over and through the screen: instrument cluster, the hood
// between it and the nose cowl, and the mirrors (points triangulated from the
// studio photos).
import * as THREE from 'three';
import { cage } from './cage.js';
import { createGauge, GAUGE_BOX, GAUGE_OUTLINE, GAUGE_LEFT, GAUGE_RIGHT, GAUGE_KNOBS } from './gauge.js';
import { castSlab } from './castings.js';
import { extrude, shape, merge, mirrorZ, place, cyl, sweep, rrect, DEG, lerp } from './geom.js';
import { PT } from './points.js';
import { markGlass } from './rear-view.js';

const V = (a) => new THREE.Vector3(...a);
const add = (a, b) => a.map((v, k) => v + b[k]);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};

const R = 0.0445; // tachometer radius, metres

export function buildInstruments(M) {
  const grp = new THREE.Group();
  grp.name = 'Instruments';
  const k = (pts) => pts.map(([x, y]) => [x * R, y * R]);
  const circle = (r) => Array.from({ length: 48 }, (_, i) => [r * Math.cos((i / 48) * 2 * Math.PI), r * Math.sin((i / 48) * 2 * Math.PI)]);
  // body behind, then the bezel with its three openings, in x-y with +z
  // towards the rider
  const body = extrude(shape(k(GAUGE_OUTLINE)), 0.026, 0.002, 2, 2);
  body.translate(0, 0, -0.03);
  const bezel = extrude(shape(k(GAUGE_OUTLINE), [k(GAUGE_LEFT), k(circle(1.03)), k(GAUGE_RIGHT)]), 0.0062, 0.0014, 2, 2);
  // black ring round the tachometer, standing proud of the wings
  const turned = (prof) => new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r * R, z)), 88).rotateX(Math.PI / 2);
  const ring = turned([[1.03, 0.0004], [1.034, 0.0052], [1.05, 0.0062], [1.095, 0.006], [1.125, 0.0046], [1.13, 0.0004]]);
  // bright frames round both wings, sloping in to the face
  const off = (pts, d) => pts.map((q, i) => {
    const a = pts[(i + pts.length - 1) % pts.length];
    const b = pts[(i + 1) % pts.length];
    const n1 = [q[1] - a[1], a[0] - q[0]];
    const n2 = [b[1] - q[1], q[0] - b[0]];
    const l1 = Math.hypot(...n1) || 1;
    const l2 = Math.hypot(...n2) || 1;
    const m = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2];
    const k = d / Math.max(0.35, 0.5 * (m[0] * m[0] + m[1] * m[1]));
    return [q[0] + m[0] * k, q[1] + m[1] * k];
  });
  const frame = (wing) => {
    const area = wing.reduce((q, v, i) => q + v[0] * wing[(i + 1) % wing.length][1] - wing[(i + 1) % wing.length][0] * v[1], 0);
    const sg = area > 0 ? 1 : -1;
    const at = (d, z) => k(off(wing, d * sg)).map(([x, y]) => [x, y, z]);
    const rows = [at(0.012, -0.0004), at(0.022, 0.0032), at(0.12, 0.0058), at(0.135, 0.0052), at(0.14, 0.003)];
    const pos = [];
    const n = wing.length;
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const q = [rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]];
      const o = sg > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      o.forEach((t) => pos.push(...q[t]));
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    fg.computeVertexNormals();
    return fg;
  };
  const bright = [frame(GAUGE_LEFT), frame(GAUGE_RIGHT), turned([[0.985, 0.0002], [0.992, 0.0036], [1.012, 0.0054], [1.036, 0.0058]])];
  const knobs = GAUGE_KNOBS.map(([x, y]) => merge([
    new THREE.SphereGeometry(0.0053, 28, 14, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.95, 1).rotateX(Math.PI / 2).translate(x * R, y * R, 0.0016),
    cyl(0.0056, 0.0062, 0.0024, 28).rotateX(Math.PI / 2).translate(x * R, y * R, 0.0006),
  ]));
  const g = merge([body, bezel, ring]);
  const gauge = createGauge();
  M.gauge = gauge;
  const w = (GAUGE_BOX.x1 - GAUGE_BOX.x0) * R;
  const h = (GAUGE_BOX.y1 - GAUGE_BOX.y0) * R;
  // printed face: the outline shape itself, textured over the box
  const fg = new THREE.ShapeGeometry(shape(k(GAUGE_OUTLINE).map(([x, y]) => [x * 0.985, y * 0.985])));
  const p = fg.attributes.position;
  const uv = fg.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - GAUGE_BOX.x0 * R) / w, (p.getY(i) - GAUGE_BOX.y0 * R) / h);
  fg.translate(0, 0, -0.0006);
  const face = new THREE.Mesh(
    fg,
    new THREE.MeshPhysicalMaterial({
      map: gauge ? gauge.texture : null,
      emissiveMap: gauge ? gauge.texture : null,
      emissive: '#ffffff',
      emissiveIntensity: gauge ? 0.32 : 0,
      roughness: 0.35,
      clearcoat: 0.6,
      clearcoatRoughness: 0.05,
      color: gauge ? '#ffffff' : '#111111',
    })
  );
  face.name = 'GaugeFace';
  face.material.name = 'gauge';
  const inner = new THREE.Group();
  if (gauge) {
    gauge.needle.scale.setScalar(R);
    gauge.needle.position.z = 0.0007;
    inner.add(gauge.needle);
  }
  inner.add(mesh(g, M.plastic, 'GaugeHousing'), face, mesh(merge(bright), M.gaugeFrame, 'GaugeFrames'), mesh(merge(knobs), M.lampBezel, 'GaugeKnobs'));
  // turn the x-y face to look back at the rider: +z -> -x, +x -> +z
  inner.rotation.y = -Math.PI / 2;
  grp.add(inner);
  // the cluster hangs behind the hood, leaning back with the screen
  grp.position.set(0.612, 0.93, 0.004);
  grp.rotation.z = -32 * DEG;
  return grp;
}

// Black hood from the base of the screen up over the cluster
export function buildHood(M) {
  const base = ['mb', 'sp', 's1', 's2', 's3', 'ct'].map((n, i) => add(PT[n], [-0.006, -0.006, i ? -0.003 : 0]));
  const p = {};
  const top = [[0.668, 0.996, 0], [0.666, 0.993, 0.034], [0.657, 0.986, 0.068], [0.64, 0.98, 0.092], [0.612, 0.972, 0.113], [0.585, 0.965, 0.13]];
  const back = [[0.64, 0.992, 0], [0.64, 0.988, 0.03], [0.632, 0.98, 0.066], [0.618, 0.97, 0.098], [0.597, 0.945, 0.122], [0.572, 0.93, 0.136]];
  const faces = [];
  base.forEach((b, i) => {
    p['b' + i] = b;
    p['t' + i] = top[i];
    p['k' + i] = back[i];
    p['m' + i] = b.map((v, q) => (v + top[i][q]) / 2 + [0.004, 0.006, i ? 0.002 : 0][q]);
    if (i) faces.push(['b' + (i - 1), 'b' + i, 'm' + i, 'm' + (i - 1)], ['m' + (i - 1), 'm' + i, 't' + i, 't' + (i - 1)], ['t' + (i - 1), 't' + i, 'k' + i, 'k' + (i - 1)]);
  });
  const g = cage({
    pts: p, faces, mirror: 'join', levels: 3, thick: 0.002, round: 0.001, out: [0.5, 0.9, 0], fair: 0, pin: Object.keys(p),
    crease: [[2, 't0', 't1', 't2', 't3', 't4', 't5'], [1.4, 'b2', 'm2', 't2'], [1.4, 'b4', 'm4', 't4']],
  });
  // raised brim along the rear edge, with a notch either side of the middle
  const lay = (from, to, a, b, up) => {
    const q = {};
    const f = [];
    for (let i = from; i <= to; i++) {
      const at = (t) => p['m' + i].map((v, k) => v + (p['t' + i][k] - v) * t + [0.0012, 1, 0.1][k] * up);
      q['a' + i] = at(a);
      q['b' + i] = at(b);
      if (i > from) f.push(['a' + (i - 1), 'a' + i, 'b' + i, 'b' + (i - 1)]);
    }
    return cage({ pts: q, faces: f, mirror: from ? null : 'join', levels: 3, thick: 0.004, round: 0.0009, out: [0.5, 0.9, 0], fair: 0, corner: Object.keys(q).filter((n) => from && n.endsWith(String(from))) });
  };
  const outer = [lay(1, 5, 0.72, 1.01, 0.0045), lay(2, 5, 0.5, 0.78, 0.0025)];
  const tab = castSlab([[-0.012, -0.0065], [0.012, -0.0065], [0.009, 0.0075], [-0.009, 0.0075]], 1, 0, 0.004, 0.0012);
  const tn = V(p.t1).sub(V(p.m1)).normalize();
  const tu = V(p.t2).sub(V(p.t1)).normalize();
  const tw = new THREE.Vector3().crossVectors(tu, tn).normalize();
  if (tw.y < 0) tw.negate();
  tab.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(tn, tw), tn, tw).setPosition(V(p.t1).lerp(V(p.m1), 0.22).addScaledVector(tw, 0.004)));
  const parts = [g, ...outer.flatMap((o) => [o, mirrorZ(o)]), tab, mirrorZ(tab)];
  return mesh(merge(parts), M.hood, 'DashHood');
}

// ---------------------------------------------------------------- mirrors
const MP = {
  T: [0.69, 1.038, 0.366], O: [0.647, 1.02, 0.43], C: [0.72, 0.963, 0.392], D1: [0.635, 0.96, 0.394], D2: [0.657, 0.949, 0.386], G: [0.697, 0.961, 0.343],
  F: [0.738, 0.978, 0.345], B: [0.713, 1.009, 0.286], I1: [0.717, 0.981, 0.243], I2: [0.72, 0.957, 0.256],
  // rim on the glass side
  tr: [0.668, 1.031, 0.36], br: [0.682, 1.003, 0.284], i1: [0.689, 0.978, 0.249], i2: [0.685, 0.957, 0.262], g2: [0.66, 0.95, 0.335],
};
export function buildMirrors(M) {
  const shell = cage({
    pts: MP, levels: 4, out: { from: [0.68, 0.985, 0.335] }, fair: 0, pin: ['T', 'O', 'C', 'D1', 'D2', 'I1', 'I2', 'B', 'F', 'G'],
    faces: [
      ['T', 'O', 'C'], ['O', 'D1', 'D2', 'C'], ['T', 'C', 'F'], ['T', 'F', 'I1', 'B'], ['F', 'I2', 'I1'], ['F', 'C', 'G', 'I2'], ['C', 'D2', 'G'],
      ['O', 'T', 'tr'], ['T', 'B', 'br', 'tr'], ['B', 'I1', 'i1', 'br'], ['I1', 'I2', 'i2', 'i1'], ['I2', 'G', 'g2', 'i2'], ['G', 'D2', 'D1', 'g2'],
      ['O', 'tr', 'br', 'i1', 'i2', 'g2', 'D1'],
    ],
    crease: [[3.2, 'O', 'C'], [3, 'T', 'C'], [2.6, 'O', 'T', 'B', 'I1', 'I2', 'G', 'D2', 'D1', 'O'], [3, 'C', 'D2'], [2.4, 'O', 'tr', 'br', 'i1', 'i2', 'g2', 'D1', 'O'], [1.2, 'C', 'F', 'I2']],
    corner: ['O'],
    soft: ['T', 'C', 'G', 'D1', 'D2', 'I1', 'I2', 'B'],
  });
  // glass, set just inside the rim
  const rim = ['O', 'tr', 'br', 'i1', 'i2', 'g2', 'D1'].map((n) => V(MP[n]));
  const c = rim.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / rim.length);
  const n = new THREE.Vector3();
  rim.forEach((q, i) => n.add(q.clone().sub(c).cross(rim[(i + 1) % rim.length].clone().sub(c))));
  n.normalize();
  if (n.x > 0) n.negate();
  const u = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize();
  const w = new THREE.Vector3().crossVectors(n, u);
  const flat = rim.map((q) => {
    const d = q.clone().sub(c).multiplyScalar(0.86);
    return [d.dot(u), d.dot(w)];
  });
  const glass = extrude(shape(flat), 0.001, 0.0006, 1, 3);
  glass.applyMatrix4(new THREE.Matrix4().makeBasis(u, w, n).setPosition(c.clone().addScaledVector(n, 0.0015)));
  // stalk: a flat arm swelling at its foot, from the ball socket in the
  // housing down to the swivel on the cowl
  const s0 = V([0.722, 0.972, 0.272]);
  const s1 = V([0.721, 0.938, 0.2]);
  const s2 = V([0.722, 0.919, 0.155]);
  const arm = sweep([s0, V([0.725, 0.956, 0.236]), s1, s2], (t) => rrect(lerp(0.016, 0.026, t * t), lerp(0.012, 0.013, t), 0.0045, 3), { steps: 22, up: V([1, 0, 0]) });
  const dir = s1.clone().sub(s0).normalize();
  // collar where the arm enters the housing, with a shut line round it
  const socket = new THREE.LatheGeometry([[0.0001, -0.007], [0.0105, -0.007], [0.0122, -0.0055], [0.0126, -0.002], [0.0114, -0.0014], [0.0114, -0.0002], [0.0122, 0.0004], [0.0114, 0.007], [0.0094, 0.015], [0.0001, 0.016]].map(([r, h]) => new THREE.Vector2(r, h)), 32);
  socket.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), dir)).translate(...s0.toArray());
  const tilt = 0.42; // the cowl's slope under the foot
  const swivel = [
    place(cyl(0.0118, 0.0125, 0.016, 28), { p: [0.722, 0.922, 0.145], r: [0.55, 0, -tilt * 0.6] }),
    place(cyl(0.0135, 0.0145, 0.012, 28), { p: [0.721, 0.9085, 0.1425], r: [0.55, 0, -tilt * 0.6] }),
  ];
  const lozenge = castSlab([[0.031, 0], [0.02, 0.013], [-0.012, 0.0145], [-0.036, 0.008], [-0.044, 0], [-0.036, -0.008], [-0.012, -0.0145], [0.02, -0.013]], 1, 0, 0.009, 0.003);
  lozenge.rotateX(-Math.PI / 2).rotateX(0.62).rotateZ(-tilt).translate(0.716, 0.9065, 0.139);
  const screws = [];
  for (const d of [-0.031, 0.019]) {
    const q = cyl(0.0042, 0.0042, 0.003, 14).translate(d, 0.0008, 0);
    screws.push(q.rotateX(0.62).rotateZ(-tilt).translate(0.716, 0.9065, 0.139));
  }
  const both = (g) => merge([g, mirrorZ(g)]);
  const grp = new THREE.Group();
  grp.name = 'Mirrors';
  grp.add(mesh(both(merge([arm, socket, ...swivel, lozenge])), M.plastic, 'MirrorStalks'));
  grp.add(mesh(both(shell), M.mirrorShell, 'MirrorHousings'));
  grp.add(mesh(markGlass(both(glass)), M.mirrorGlass, 'MirrorGlass'));
  grp.add(mesh(both(merge(screws)), M.engineDark, 'MirrorScrews'));
  return grp;
}

// Button-head bolts of the nose cowl
export function buildCowlBolts(M, cowl) {
  const heads = [];
  const sock = [];
  const ray = new THREE.Raycaster();
  const target = new THREE.Mesh(cowl, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  for (const [x, z] of [[0.737, 0.108], [0.661, 0.15]]) {
    ray.set(V([x, 1.2, z]), V([0, -1, 0]));
    const h = ray.intersectObject(target)[0];
    if (!h) continue;
    const n = h.face.normal.clone();
    if (n.y < 0) n.negate();
    const q = new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), n);
    const at = (g, d) => g.applyQuaternion(q).translate(...h.point.clone().addScaledVector(n, d).toArray());
    heads.push(at(cyl(0.0046, 0.0062, 0.0026, 22), 0.0012));
    sock.push(at(cyl(0.0024, 0.0024, 0.0004, 6), 0.0027));
  }
  const s0 = V(PT.sp).lerp(V(PT.s1), 0.22);
  const sn = V([0.86, 0.5, 0.1]).normalize();
  const sq = new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), sn);
  const dark = [
    cyl(0.0052, 0.0062, 0.004, 20).applyQuaternion(sq).translate(...s0.clone().addScaledVector(sn, 0.004).toArray()),
    cyl(0.0085, 0.0085, 0.0012, 22).applyQuaternion(sq).translate(...s0.clone().addScaledVector(sn, 0.0018).toArray()),
  ];
  const both = (g) => merge([g, mirrorZ(g)]);
  const grp = new THREE.Group();
  grp.name = 'CowlBolts';
  grp.add(mesh(both(merge(dark)), M.frame, 'ScreenScrews'));
  grp.add(mesh(both(merge(heads)), M.bolt, 'CowlBoltHeads'), mesh(both(merge(sock)), M.engineDark, 'CowlBoltSockets'));
  return grp;
}

// Panels between the cluster, the side cowls and the headstock: an upright
// wall beside the cluster, a rubber pad with a hexagon pattern under it, and
// the shroud that closes the nose off below (dash close-up and both 3/4
// photos). They also hide the backs of the headlights from the rider.
export function buildDash(M) {
  const grp = new THREE.Group();
  grp.name = 'DashPanels';
  const p = {
    g0: [0.604, 0.886, 0], f1: [0.6, 0.88, 0.05], f: [0.606, 0.892, 0.1], a: [0.632, 0.94, 0.112], b: [0.6, 0.958, 0.15], c: [0.652, 0.892, 0.183],
    m0: [0.582, 0.862, 0], m1: [0.58, 0.86, 0.05], e: [0.556, 0.866, 0.1], d: [0.556, 0.865, 0.17],
    h0: [0.562, 0.79, 0], h1: [0.562, 0.79, 0.05], h2: [0.55, 0.79, 0.105], h3: [0.553, 0.8, 0.178], h4: [0.65, 0.83, 0.205],
  };
  const make = (faces, crease, mirror, corner = ['h4', 'c', 'f', 'a', 'b']) => cage({ pts: p, faces, crease, corner, mirror, levels: 3, thick: 0.0025, round: 0.001, out: [-0.6, 0.8, 0], fair: 0, pin: Object.keys(p) });
  const low = make([['g0', 'f1', 'm1', 'm0'], ['f1', 'f', 'e', 'm1'], ['m0', 'm1', 'h1', 'h0'], ['m1', 'e', 'h2', 'h1'], ['e', 'd', 'h3', 'h2'], ['d', 'c', 'h4', 'h3']],
    [[2, 'm0', 'm1', 'e', 'd', 'c'], [2, 'e', 'h2'], [2, 'd', 'h3'], [2, 'f1', 'm1']], 'join');
  const wall = make([['f', 'a', 'b', 'c']], [], null);
  const sheet = cage({ pts: p, faces: [['f', 'c', 'd', 'e']], corner: ['f', 'c', 'd', 'e'], levels: 3, thick: 0.004, round: 0.0012, out: [0, 1, 0], fair: 0, pin: Object.keys(p), uv: (q) => [q[2] / 0.052, q[0] / 0.052] });
  const bolt = cyl(0.0048, 0.0052, 0.004, 20);
  bolt.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), V([-0.75, 0.42, -0.5]).normalize())).translate(0.624, 0.925, 0.15);
  grp.add(mesh(merge([low, wall, mirrorZ(wall)]), M.dashPanel, 'DashPanel'));
  grp.add(mesh(merge([sheet, mirrorZ(sheet)]), M.hexPad, 'DashPads'));
  grp.add(mesh(merge([bolt, mirrorZ(bolt)]), M.engineDark, 'DashBolts'));
  return grp;
}
