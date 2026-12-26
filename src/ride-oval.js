// The old oval at Monza: a road of concrete, built up on ribs, whose bend leans
// further over the higher one drives, and which crosses the circuit of today on
// a bridge. track.course.oval: { line: [[x, z]...], half: its width / 2, up: how
// steep it gets, from and to where along it, room: under the bridge }.
import * as THREE from 'three';
import { mergeGeometries } from './geom.js';
import { country } from './ride-ground.js';
import { offset, std, tinted } from './ride-mesh.js';
import { banner, concrete, rnd, smooth } from './ride-textures.js';

const { abs, atan2, ceil, cos, hypot, max, min, round, sin } = Math;
const clamp = (v, a, b) => min(b, max(a, v));

// metres above its inner edge, t: 0 at that edge, 1 at the top; steep at the top only
const rise = (t) => 0.62 * t ** 2.4;
const SLAB = 0.34;

// Where it runs: every 3 m a place on it with its heading, how high its inner
// edge is, how much of the full bank it has, and how far it is from the road.
export function ovalLine(track) {
  if (track.oval !== undefined) return track.oval;
  const o = track.course.oval;
  if (!o) return (track.oval = null);
  const curve = new THREE.CatmullRomCurve3(o.line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const length = curve.getLength();
  const n = ceil(length / 3);
  const p = curve.getSpacedPoints(n).map((q) => ({ x: q.x, z: q.z }));
  p.forEach((q, i) => {
    const [a, b] = [p[max(0, i - 1)], p[min(n, i + 1)]];
    q.yaw = atan2(-(b.z - a.z), b.x - a.x);
    q.s = i * (length / n);
    q.d = Infinity;
    for (let k = 0; k < track.n; k += 2) {
      const d = hypot(track.x[k] - q.x, track.z[k] - q.z);
      if (d < q.d) [q.d, q.i] = [d, k];
    }
  });
  // the bridge: where it is nearest to the road after its first metres
  const over = p.reduce((a, q) => (q.s > o.far && q.d < a.d ? q : a), { d: Infinity });
  for (const q of p) {
    const w = smooth(clamp((q.s - o.from[0]) / (o.from[1] - o.from[0]), 0, 1)) * smooth(clamp((o.to[1] - q.s) / (o.to[1] - o.to[0]), 0, 1));
    q.bank = w * o.up;
    const ground = country(track, q.x, q.z).y;
    // it climbs to the bridge, and goes down behind it
    const near = smooth(clamp(1 - (abs(q.s - over.s) - 24) / 190, 0, 1));
    q.y = ground + 0.12 + max(0, near * (track.h[over.i] + o.room - ground));
    q.ground = ground;
  }
  for (let k = 0; k < 6; k++) p.forEach((q, i) => i && i < n && (q.y = (p[i - 1].y + 2 * q.y + p[i + 1].y) / 4));
  return (track.oval = Object.assign(p, { over, half: o.half }));
}

// Builds it. aged: what makes a surface look old; gives the places that trees
// keep out of
export function buildOval(track, add, { aged, small, sign }) {
  const line = ovalLine(track);
  const clear = [];
  if (!line) return clear;
  const { half, over } = line;
  const W = half * 2;
  // metres outwards from its middle line, m up -> a place
  const at = (q, d, y) => [q.x - sin(q.yaw) * d, y, q.z - cos(q.yaw) * d];
  const lift = (q, d) => rise((d + half) / W) * q.bank * W * 0.62;
  const strips = small ? 5 : 9;
  const sheet = (rows, list, tile = 6, turn = false) => {
    const [pos, uv, idx] = [[], [], []];
    const w = rows(list[0]).length;
    list.forEach((q, k) => {
      for (const [d, y, u] of rows(q)) {
        pos.push(...at(q, d, y));
        uv.push(u, q.s / tile);
      }
      if (k) for (let j = 0; j < w - 1; j++) {
        const a = (k - 1) * w + j;
        if (turn) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
        else idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const span = Array.from({ length: strips + 1 }, (_, j) => -half + (W * j) / strips);
  const old = aged(std({ map: concrete(384, 150), side: THREE.DoubleSide, roughness: 0.95 }), [4, 2]);
  const parts = [
    sheet((q) => span.map((d) => [d, q.y + lift(q, d), d / 6]), line),
    sheet((q) => span.map((d) => [d, q.y + lift(q, d) - SLAB, d / 6]), line, 6, true),
    sheet((q) => [[half, q.y + lift(q, half), 0], [half, q.y + lift(q, half) - SLAB - 0.25, 0.1]], line),
    sheet((q) => [[-half, q.y - SLAB - 0.1, 0], [-half, q.y, 0.1]], line),
  ];

  // ribs that carry it, wherever it is off the ground; none over the road
  const ribs = [];
  const foot = (q, d) => country(track, q.x - sin(q.yaw) * d, q.z - cos(q.yaw) * d).y - 0.5;
  const rib = (q, thick) => {
    const top = span.map((d) => at(q, d, q.y + lift(q, d) - SLAB + 0.02));
    const low = [foot(q, -half), foot(q, half)];
    const feet = span.map((d, j) => at(q, d, low[0] + ((low[1] - low[0]) * j) / strips));
    const [ex, ez] = [cos(q.yaw) * thick * 0.5, -sin(q.yaw) * thick * 0.5];
    const [pos, uv, idx] = [[], [], []];
    for (const s of [-1, 1]) {
      const from = pos.length / 3;
      top.forEach((t, j) => {
        pos.push(t[0] + ex * s, t[1], t[2] + ez * s, feet[j][0] + ex * s, feet[j][1], feet[j][2] + ez * s);
        uv.push(span[j] / 5, t[1] / 5, span[j] / 5, feet[j][1] / 5);
        if (j) {
          const a = from + (j - 1) * 2;
          if (s > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      });
    }
    // both ends of it
    for (const j of [0, strips]) {
      const from = pos.length / 3;
      for (const s of [-1, 1]) for (const e of [top[j], feet[j]]) {
        pos.push(e[0] + ex * s, e[1], e[2] + ez * s);
        uv.push(s * thick * 0.1, e[1] / 5);
      }
      idx.push(from, from + 1, from + 2, from + 1, from + 3, from + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    ribs.push(flat);
  };
  // metres to the middle of the road on the bridge: the walls stand clear of the barriers
  const cross = (q) => abs((q.x - track.x[over.i]) * sin(track.yaw[over.i]) + (q.z - track.z[over.i]) * cos(track.yaw[over.i]));
  const bridge = (q) => abs(q.s - over.s) < 40 && cross(q) < 17.2;
  const gap = small ? 3 : 2;
  line.forEach((q, i) => {
    if (bridge(q)) return;
    const edge = [line[i - 1], line[i + 1]].some((o) => o && bridge(o));
    const high = q.y + lift(q, half) - foot(q, half) > 1.6;
    if (edge) rib(q, 1.1);
    else if (high && i % gap === 0) rib(q, 0.42);
  });
  // where it is hardly off the ground it stands on a wall all along
  const kerb = sheet((q) => [[half - 0.3, q.y + lift(q, half) - SLAB, 0], [half - 0.3, min(q.y + lift(q, half) - SLAB, foot(q, half)), (q.y - q.ground) / 6]], line.filter((q) => q.s < over.s - 60 && q.y + lift(q, half) - q.ground < 1.7));
  add(mergeGeometries([...parts, kerb].map((g) => g.toNonIndexed())), old, 'OldOval', { receive: true });
  const dark = aged(std({ map: concrete(384, 128), roughness: 0.95 }), [4, 2]);
  if (ribs.length) add(mergeGeometries(ribs), dark, 'OldOvalRibs', { receive: true });

  // girders under the bridge, its parapets, and the rail along the top
  const steel = [];
  const deck = line.filter((q) => bridge(q) || [line[line.indexOf(q) - 1], line[line.indexOf(q) + 1]].some((o) => o && bridge(o)));
  const beam = (d, y, w, h, list, colour) => {
    for (let k = 1; k < list.length; k++) {
      const [a, b] = [at(list[k - 1], d, y(list[k - 1])), at(list[k], d, y(list[k]))];
      const l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const g = new THREE.BoxGeometry(l + 0.04, h, w).rotateZ(Math.asin((b[1] - a[1]) / l)).rotateY(atan2(-(b[2] - a[2]), b[0] - a[0]));
      steel.push(tinted(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), colour));
    }
  };
  for (const d of [-half + 0.3, -half * 0.35, half * 0.3, half - 0.3]) beam(d, (q) => q.y + lift(q, d) - SLAB - 0.38, 0.36, 0.8, deck, '#8d8a82');
  beam(-half + 0.1, (q) => q.y + 0.4, 0.22, 0.9, deck, '#a9a69c');
  const top = line.filter((q) => q.bank > 0.25);
  for (const y of [0.45, 0.8]) beam(half - 0.12, (q) => q.y + lift(q, half) + y, 0.06, 0.26, top, '#9aa0a3');
  top.forEach((q, i) => i % 2 || steel.push(tinted(new THREE.BoxGeometry(0.1, 1, 0.1).translate(...at(q, half - 0.06, q.y + lift(q, half) + 0.45)), '#7d8286')));
  // weeds in its cracks, dark lines of moss along its joints
  add(mergeGeometries(steel), std({ vertexColors: true, roughness: 0.7, metalness: 0.15 }), 'OldOvalBeams', { receive: true });

  // the name of the place on both faces of the bridge
  if (sign) {
    const i = line.indexOf(over);
    const mid = line[i];
    const faces = [[half + 0.16, 0], [-half - 0.02, Math.PI]].map(([d, turn]) => {
      const y = mid.y + (d > 0 ? lift(mid, half) - 0.75 : -0.05);
      return new THREE.PlaneGeometry(13, 1.15).rotateY(mid.yaw + Math.PI + turn).translate(...at(mid, d, y));
    });
    add(mergeGeometries(faces), offset(std({ map: banner(...sign, 1024, 90), roughness: 0.6 }), -1, -4), 'OldOvalSign');
  }
  line.forEach((q, i) => i % 3 || clear.push([q.x, q.z, 10 + rnd()]));
  return clear;
}
