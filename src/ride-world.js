// The circuit the bike is ridden on: road, kerbs, run-off, country, trees,
// hills and sky. What stands along it is in ride-trackside.js. Everything is
// generated, textures included.
import * as THREE from 'three';
import { ROAD_HALF } from './ride-physics.js';
import { mergeGeometries } from './geom.js';
import { REACH, bedEnd, bedStart, country, noise2, opened, pitsOf, runs, shoreAt, shoulder, toShore } from './ride-ground.js';
import { cut, glowing, layered, matte, mirrored, offset, ribbon, sparse, std, stony, upright } from './ride-mesh.js';
import { asphalt, grass, gravel, kerb, paintedStrip, reseed, rnd, rubber, smooth, span, tuft } from './ride-textures.js';
import { buildTrackside } from './ride-trackside.js';
import { createHills, grounded, standing } from './ride-air.js';
import { covered, grained, meanOf, soaked } from './ride-scans.js';
import { dressed, hasGrass, pick } from './ride-grass.js';
import { plant } from './ride-trees.js';
import { verge } from './ride-verge.js';
import { createWater } from './ride-water.js';
import { coarse } from './ride-coarse.js';

// A crack in the road closed with tar: a thin line that wanders, with several
// points for every step of the track so that it bends and has no corners.
// at(t) gives the place across the road and half the width.
function sealed(track, from, steps, at) {
  const FINE = 5;
  const n = steps * FINE;
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (let k = 0; k <= n; k++) {
    const [c, w] = at(k / n);
    const j = Math.min(from + steps - 1, from + Math.floor(k / FINE));
    const u = from + k / FINE - j;
    for (const [d, e] of [[c - w, 0], [c + w, 1]]) {
      const [a, b] = [track.point(j, d), track.point(j + 1, d)];
      pos.push(a[0] + (b[0] - a[0]) * u, 0.0015 + track.height(j, d) * (1 - u) + track.height(j + 1, d) * u, a[1] + (b[1] - a[1]) * u);
      uv.push(e, k);
      col.push(1, 1, 1, 1);
    }
    if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const CALM = new THREE.Color(0.78, 0.66, 0.74); // long grass as pale as the scan next to it

// small: fewer trees, tufts and corners, for a phone; fine: sharp surfaces all
// the same; round: so far off trees stand in the round, m; real: surfaces from scans (src/ride-scans.js) in place of painted ones
export function createWorld(track, { small = false, fine = !small, real = false, round = 0 } = {}) {
  reseed(20190636);
  const world = new THREE.Group();
  world.name = 'Circuit';
  const add = (g, m, name, { receive = false } = {}) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.receiveShadow = receive;
    world.add(o);
    return o;
  };
  const TS = fine ? 1024 : 512;
  const through = real ? glowing : (m) => m; // light through the blades

  // ---- grass: a shoulder along both sides of the road, as it was built, and
  // the country beyond it on a grid, which dips out of sight under the shoulder
  {
    const mat = matte(through(real ? covered(offset(std({ vertexColors: true, roughness: 1 }), 2, 24), 'grass', { rim: true }) : layered(offset(std({ map: grass(TS), vertexColors: true, roughness: 1 }), 2, 24))));
    const { lake } = track.course;
    const tone = (x, z, mown = 0) => {
      const v = (0.86 + noise2(x * 0.0021 + 11, z * 0.0021 + 4) * 0.28) * (1 + mown);
      // drier on the higher ground, greener where it was mown
      const dry = noise2(x * 0.011 + 3, z * 0.011) * 0.16 * (mown ? 0.5 : 1);
      const c = [v * (0.94 + noise2(x * 0.017, z * 0.017 + 8) * 0.16 + dry), v * (1 + dry * 0.35), v * 0.94];
      // mud where the water comes and goes
      const mud = lake ? 1 - smooth(Math.min(1, Math.max(0, (toShore(lake, x, z) - 1) / 0.09))) : 0;
      return c.map((k, i) => k * (1 + ([0.78, 0.46, 0.5][i] - 1) * mud));
    };
    const sheet = (rows, cols, at, normal) => {
      const pos = [];
      const uv = [];
      const c = [];
      const rim = [];
      const idx = [];
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const [x, y, z, mown, off = 99] = at(r, q);
        rim.push(off);
        pos.push(x, y, z);
        uv.push(x / 4, z / 4);
        c.push(...tone(x, z, mown));
        const k = r * cols + q;
        if (r && q) idx.push(k - cols - 1, k - cols, k, k - cols - 1, k, k - 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (real) g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1));
      else g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: rows * cols }, (_, k) => normal(Math.floor(k / cols), k % cols)).flat(), 3));
      else g.computeVertexNormals();
      return g;
    };
    // columns: beside the road, across the run-off in mown stripes, behind the
    // barrier, and a hem that closes the gap to the country
    const MOWN = 8;
    const out = (w) => [5.6, 6.3, 7.6, ...Array.from({ length: MOWN }, (_, k) => 7.6 + ((w + 0.5 - 7.6) * (k + 1)) / MOWN), w + 2.4, w + 4.4, w + 6.6, w + 9, w + 11.4, w + REACH, w + REACH + 0.5];
    const last = out(14).length - 1;
    const step = small ? 3 : 2;
    for (const side of [-1, 1]) {
      const at = (r, q) => {
        const i = Math.min(track.n, r * step);
        const w = track.wall(i, side);
        const c = side > 0 ? q : last - q;
        // short of the middle of a tight corner, seen from its inside
        const d = side * Math.min(out(w)[c], 0.93 / Math.max(1e-6, track.k[track.at(i)] * side));
        const [x, z] = track.point(i, d);
        return [x, shoulder(track, i, d) - (c < 1 ? 0.04 : c === last ? 0.5 : 0.004), z, c > 1 && c < 3 + MOWN ? (c % 2 ? 0.055 : -0.045) : 0, Math.abs(d)];
      };
      const g = sheet(Math.ceil(track.n / step) + 1, last + 1, at);
      // the hem is lit like the grass next to it
      const nm = g.attributes.normal;
      for (let r = 0; r < nm.count / (last + 1); r++) {
        const [hem, next] = side > 0 ? [last, last - 1] : [0, 1];
        const k = r * (last + 1);
        nm.setXYZ(k + hem, nm.getX(k + next), nm.getY(k + next), nm.getZ(k + next));
      }
      add(g, mat, 'Shoulder', { receive: true }).renderOrder = 61;
    }
    // closer together along the shore of the lake
    const axis = (from, to, mid) => {
      const a = [];
      const most = lake ? Math.max(...lake.size) * 1.3 : 0;
      for (let v = from; v <= to; v += lake && Math.abs(v - mid) < most ? 5 : 10) a.push(v);
      for (let w = 14; a[a.length - 1] < 2600; w *= 1.4) a.push(a[a.length - 1] + w);
      for (let w = 14; a[0] > -2600; w *= 1.4) a.unshift(a[0] - w);
      return a;
    };
    const { land } = track.course;
    const xs = axis(land[0], land[1], lake?.x);
    const zs = axis(land[2], land[3], lake?.z);
    const y = [];
    const dip = [];
    for (const z of zs) for (const x of xs) {
      const c = country(track, x, z);
      y.push(c.y);
      const d = c.d - (c.wall + REACH - 30);
      dip.push(d < 13.5 ? 1.2 : 0.38 * (1 - smooth(Math.min(1, Math.max(0, (d - 20) / 7)))));
    }
    const W = xs.length;
    const h = (r, q) => y[Math.min(zs.length - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, q))];
    const run = (a, i) => a[Math.min(a.length - 1, i + 1)] - a[Math.max(0, i - 1)];
    const n = new THREE.Vector3();
    const g = sheet(zs.length, W, (r, q) => [xs[q], y[r * W + q] - dip[r * W + q] - 0.004, zs[r]], (r, q) => n.set((h(r, q - 1) - h(r, q + 1)) / run(xs, q), 1, (h(r - 1, q) - h(r + 1, q)) / run(zs, r)).normalize().toArray());
    // seen from above
    for (let k = 0, a = g.index.array; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]];
    add(g, mat, 'Country').renderOrder = 62;
  }

  // ---- road: darker on the racing line, and newer in some places
  const braking = (i) => Math.min(1, Math.max(0, (track.lineV[track.at(i)] - track.lineV[track.at(i + 6)]) / 3));
  const driving = (i) => Math.min(1, Math.max(0, (track.lineV[track.at(i + 6)] - track.lineV[track.at(i)]) / 2)) * Math.min(1, Math.abs(track.lineK[track.at(i)]) * 90);
  const load = Float32Array.from({ length: track.n }, (_, i) => 0.2 + 0.8 * Math.min(1, Math.max(braking(i), 0.8 * driving(i), Math.min(1, Math.abs(track.lineK[i]) * 45) * 0.62)));
  const tar = asphalt(1024);
  const mat = real ? grained(grounded(std({ ...tar.road, color: '#dcdcde', roughness: 0.92, vertexColors: true })), 'tar', { lean: 1.7, tone: 1, old: 0.35, road: true }) : stony(grounded(std({ ...tar.road, roughness: 0.78, vertexColors: true })), 1.25);
  add(ribbon(track, (i) => {
    const j = track.at(i);
    const s = j * track.step;
    const patch = track.course.renewed.find(([a, b]) => s >= a && s < b)?.[2] ?? 1;
    const old = 0.96 + noise2(s * 0.013, 4) * 0.12;
    return [-6, -4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8, 6].map((d) => [d, 0, (d + ROAD_HALF) / (2 * ROAD_HALF), patch * old * (1 - 0.3 * load[j] * Math.exp(-(((d - track.lineOff[j]) / 1.9) ** 2)))]);
  }), mat, 'Road', { receive: true }).renderOrder = 60; // the ground comes last: what stands before it need not be drawn twice
  add(ribbon(track, (i) => {
    const a = load[track.at(i)];
    return [[-2, 0], [-1, 0.75], [0, 1], [1, 0.75], [2, 0]].map(([d, q], k) => [d, 0.001, k / 4, [0.05, 0.05, 0.055, q * Math.min(1, 0.25 + a)]]);
  }, { line: true, tile: 23 }), sparse(soaked(offset(std({ map: rubber(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7 }), -2, -6))), 'Rubber', { receive: true }).renderOrder = -2;
  // black marks where bikes brake and drive out
  const skid = [];
  const slow = runs(track, (i) => track.lineV[track.at(i + 6)] < track.lineV[i] - 0.4, 12);
  for (const [a, b] of slow) for (let q = 0; q < 6; q++) {
    const w = span(0.04, 0.1);
    const d = span(-1.3, 1.3);
    const s = Math.round(a + (b - a) * span(0.3, 0.75));
    const e = Math.min(b + 4, s + Math.round(span(8, 40)));
    if (e - s > 4) skid.push(ribbon(track, (i) => { const f = Math.min(1, (i - s) / 3, (e - i) / 6); return [[d - w, 0.002, 0, [1, 1, 1, f]], [d + w, 0.002, 1, [1, 1, 1, f]]]; }, { from: s, to: e, line: true }));
  }
  if (skid.length) add(mergeGeometries(skid), soaked(offset(std({ color: '#0d0d0e', vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }), -2, -8)), 'SkidMarks', { receive: true }).renderOrder = -1;
  // repairs: patches and cracks sealed with tar
  {
    const g = [];
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(rnd() * track.n);
      const d = span(-5.2, 5.2);
      if (k % 4 === 0) {
        const [w, l] = [span(0.7, 1.7), Math.round(span(1, 4))];
        g.push(ribbon(track, [[Math.max(-5.5, d - w), 0.001, 0, [1, 1, 1, 0.5]], [Math.min(5.5, d + w), 0.001, 1, [1, 1, 1, 0.5]]], { from: i, to: i + l }));
      } else {
        const [f, q] = [span(0.05, 0.16), span(0, 9)];
        const n = Math.round(span(5, 26));
        g.push(sealed(track, i, n, (t) => {
          const j = i + t * n;
          const c = d + (noise2(j * f, q) - 0.5) * 2.4 + (noise2(j * 1.3, q + 3) - 0.5) * 0.16 + (noise2(j * 5.1, q + 6) - 0.5) * 0.04;
          const w = (0.011 + 0.014 * noise2(j * 2.3, q + 1)) * smooth(Math.min(1, Math.min(t, 1 - t) * n * 0.7));
          return [Math.max(-5.4, Math.min(5.4, c)), w];
        }));
      }
    }
    add(mergeGeometries(g), soaked(offset(std({ color: '#1b1b1d', vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.92 }), -2, -4)), 'Repairs', { receive: true }).renderOrder = -2.5;
  }

  // ---- kerbs both sides of every corner, with a green strip behind them
  const kerbs = [];
  const strips = [];
  for (const [i0, i1] of track.kerbs) {
    const fade = (i) => smooth(Math.min(1, Math.min(i - i0, i1 - i) / 4));
    for (const s of [-1, 1]) {
      kerbs.push(ribbon(track, (i) => { const f = fade(i); return mirrored(s, [[5.95, 0.004, 0], [6.25, 0.004 + 0.018 * f, 0.26], [6.65, 0.004 + 0.034 * f, 0.6], [7, 0.004 + 0.036 * f, 0.93], [7.1, 0, 1]].map(([d, y, u]) => [5.95 + (d - 5.95) * (0.15 + 0.85 * f), y, u])); }, { from: i0, to: i1, tile: 3 }));
      strips.push(ribbon(track, (i) => { const f = fade(i); return mirrored(s, [[7.08, 0.006, 0], [7.08 + 1.1 * f + 0.02, 0.006, 1]]); }, { from: i0, to: i1, tile: 4 }));
    }
  }
  const [red, green] = [offset(std({ map: kerb(real), roughness: 0.85 }), -1, -4), matte(offset(std({ map: paintedStrip(real ? '#3b6a3a' : undefined), roughness: 0.92 }), -1, -10))];
  add(mergeGeometries(kerbs), real ? grained(red, 'paint', { metres: 1.3, lean: 1.2, tone: 1.6, old: 0.6, worn: [0.3, 0.29, 0.27] }) : red, 'Kerbs', { receive: true });
  add(mergeGeometries(strips), real ? grained(green, 'tar', { lean: 0.8, tone: 0.8, old: 0.7, worn: [0.09, 0.09, 0.088] }) : green, 'KerbStrips', { receive: true });

  // ---- run-off outside the corners: gravel, or tarmac with painted bands
  {
    const beds = [];
    const paved = [];
    const bands = [];
    const letters = [];
    for (const c of track.corners) {
      const [i0, i1] = [c.a - 12, c.b + 6];
      const lay = (from, to, tile, list) => list.push(ribbon(track, (i) => mirrored(c.out, Array.from({ length: 9 }, (_, q) => {
        const [d0, d1] = [from(i), Math.max(from(i) + 0.02, to(i))];
        // the edges are not cut with a ruler
        const rough = c.kind === 'gravel' && list === beds ? (q === 0 ? -1 : q === 8 ? 1 : 0) * noise2(i * 0.31, q + c.a) * 0.4 * opened(c, i) : 0;
        const d = d0 + ((d1 - d0) * q) / 8 + rough;
        return [d, 0.012 * Math.min(1, opened(c, i) * 5 + 0.2), d / tile, list === beds ? 0.94 + noise2(i * 0.12, d * 0.3) * 0.16 : 0.98 + noise2(i * 0.05, d * 0.12 + 7) * 0.16];
      })), { from: i0, to: i1, tile }));
      if (c.kind === 'gravel') lay((i) => bedStart(c, i), (i) => bedEnd(track, c, i), 5, beds);
      else lay((i) => bedStart(c, i), (i) => bedEnd(track, c, i), 12, paved);
      if (c.apron) lay(() => 7.6, (i) => bedStart(c, i), 12, paved);
      if (c.kind === 'paved') {
        // bands that get wider the further out they are
        for (const [d, w, k] of [[9.4, 0.3, 0], [11.4, 0.45, 1], [14, 0.6, 0], [17.2, 0.75, 1], [21, 0.9, 0]]) {
          const col = k ? track.course.paint ?? [0.36, 0.68, 0.14] : [0.86, 0.86, 0.83];
          for (const [a, b] of runs({ n: i1 - i0 }, (i) => bedEnd(track, c, i0 + i) > d + w + 0.6, 6)) bands.push(ribbon(track, mirrored(c.out, [[d - w, 0.016, 0, col], [d + w, 0.016, 1, col]]), { from: i0 + a, to: i0 + b, tile: 3 }));
        }
      }
    }
    add(mergeGeometries(beds), matte(real ? covered(offset(std({ roughness: 1, vertexColors: true }), -1, -8), 'gravel', { patch: 0.9, lean: 1.3, blur: 5 }) : offset(std({ map: gravel(TS), roughness: 1, vertexColors: true }), -1, -8)), 'Gravel', { receive: true });
    const plain = offset(std({ ...tar.plain, color: '#fbfbfb', roughness: 0.84, vertexColors: true }), -1, -6);
    add(mergeGeometries(paved), real ? grained(plain, 'tar', { lean: 1.7, tone: 1, old: 0.5 }) : stony(plain, 1.25), 'RunOff', { receive: true });
    if (bands.length) add(mergeGeometries(bands), offset(std({ vertexColors: true, roughness: 0.75 }), -2, -12), 'RunOffPaint', { receive: true });
  }

  // ---- everything that stands along the road; it says where no trees grow
  const clear = buildTrackside(track, world, { small, slow, tar: tar.plain, real, rich: real && fine });

  // ---- woods and bushes, and where their shadows go
  const trees = plant(track, clear, { small, real, round });
  world.add(trees.mesh, trees.far, ...(trees.near?.meshes ?? []));
  world.userData.trees = trees;

  // ---- longer grass along the barriers, where no mower gets
  {
    const list = [];
    const want = (small ? 3500 : 13000) * track.course.woods.more;
    for (let tries = 0; list.length < want && tries < want * 4; tries++) {
      const i = rnd() * track.n;
      const j = Math.floor(i);
      const side = rnd() < 0.5 ? -1 : 1;
      const w = track.wall(j, side);
      if (side === pitsOf(track).side && w < 13) continue;
      const close = rnd();
      const d = side * (close < 0.5 ? w + span(-0.25, 1.4) : close < 0.93 ? w + 1.4 + rnd() * rnd() * 10 : span(8.4, 9.1));
      if (close >= 0.5 && close < 0.93 && noise2(i * 0.14, d * 0.3) < 0.42) continue;
      if (track.k[j] * d > 0.8) continue;
      const [x, z] = track.point(j, d);
      list.push([x + Math.cos(track.yaw[j]) * (i - j) * track.step, shoulder(track, j, d) + (i - j) * track.step * track.climb[j], z - Math.sin(track.yaw[j]) * (i - j) * track.step, close < 0.93 ? span(0.22, 0.55) : span(0.07, 0.13)]);
    }
    const scanned = real && hasGrass();
    const card = mergeGeometries([0, 1].map((a) => new THREE.PlaneGeometry(scanned ? 2 : 1.5, 1).translate(0, 0.48, 0).rotateY(a * 1.5)));
    // lit from above, whichever way the card faces
    for (let k = 0; k < card.attributes.normal.count; k++) card.attributes.normal.setXYZ(k, 0, 1, 0);
    const blade = sparse(matte(through(upright(grounded(std({ map: scanned ? null : tuft(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 }))), 0.8)));
    if (scanned) dressed(blade);
    // the pictures are all equally light: as light as the lawn, and a little of its green
    const lawn = scanned ? new THREE.Color(...meanOf('grass').toArray()) : null;
    const light = lawn ? lawn.r * 0.3 + lawn.g * 0.6 + lawn.b * 0.1 : 1;
    lawn?.multiplyScalar(1 / light).lerp(new THREE.Color(0.92, 1, 0.94), 0.72).multiplyScalar((light / 0.17) * 0.92);
    const lay = (list, name, tall = 1, tint = [1, 1, 1]) => {
      const im = new THREE.InstancedMesh(scanned ? card.clone() : card, blade, list.length);
      if (scanned) im.geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(Float32Array.from(list, ([, , , h]) => pick(rnd(), { warm: track.course.woods.warm, short: h < 0.15 })), 1));
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const Y = new THREE.Vector3(0, 1, 0);
      const col = new THREE.Color();
      list.forEach(([x, y, z, h], k) => {
        m.compose(new THREE.Vector3(x, y - 0.02, z), q.setFromAxisAngle(Y, rnd() * 3.2), new THREE.Vector3(h * span(0.9, scanned ? 1.35 : 1.7) * tall, h, h * tall));
        im.setMatrixAt(k, m);
        const v = span(0.85, 1.2);
        im.setColorAt(k, col.setRGB(v * span(0.95, 1.2), v, v * 0.95));
        if (scanned) im.setColorAt(k, col.multiply(lawn));
        else if (real) im.setColorAt(k, col.multiply(CALM));
        if (tall !== 1) im.setColorAt(k, col.setRGB(col.r * tint[0], col.g * tint[1], col.b * tint[2]));
      });
      im.name = name;
      im.frustumCulled = false;
      world.add(im);
    };
    lay(list, 'LongGrass');
    // reeds in the shallows, in beds with open water between them
    const { lake } = track.course;
    const reeds = [];
    for (let k = small ? 700 : 260; lake && k < 2400; k++) {
      const a = rnd() * Math.PI * 2;
      const [x, z] = shoreAt(lake, a, span(0.93, 1.035));
      if (noise2(Math.cos(a) * 3.1 + 7, Math.sin(a) * 3.1 + 2) < 0.5) continue;
      reeds.push([x, country(track, x, z).y, z, span(0.6, 1.1)]);
    }
    if (reeds.length) lay(reeds, 'Reeds', 0.62, [0.86, 0.80, 0.62]);
  }

  const blades = real && fine ? verge(track, world, { small }) : null;
  world.add(createHills(track.course));
  const cells = cut(world, {
    cells: track.course.cells,
    area: [Math.min(...track.x), Math.min(...track.z), Math.max(...track.x), Math.max(...track.z)],
    far: { LongGrass: 170, Reeds: 260, AirFence: 520, MarshalPosts: 520, RailPosts: 300, PitThings: 170, PitFront: 260, GarageScreens: 200 },
  });
  if (track.course.lake) world.add((world.userData.water = createWater(track, { real })));
  let far = null;
  world.userData.look = (at, zoom) => {
    cells(at);
    far(at, zoom);
    blades?.(at);
    trees.near?.look(at);
    for (const f of clear.near) f(at);
  };
  world.traverse((o) => {
    if (real && o.isMesh && o.material.isMeshStandardMaterial && !o.material.edits?.some(([k]) => k === 'ground' || k === 'indoors') && !o.userData.cards) standing(o.material);
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    // sharpness of the ground far ahead, one of the dearer things to draw
    if (o.material?.map) o.material.map.anisotropy = Math.min(o.material.map.anisotropy, fine ? 8 : 4);
    // three.js draws a see-through sheet with two sides twice, and works out its
    // program anew each time; here all of them are flat
    if (o.material?.transparent && o.material.side === THREE.DoubleSide) o.material.forceSinglePass = true;
  });
  world.updateMatrixWorld(true);
  far = coarse(world);
  return world;
}
