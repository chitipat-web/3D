// What stands along the circuit: barriers, tyre walls and air fences, catch
// fencing, boards, marshal posts, a footbridge, the pits and the stands.
import * as THREE from 'three';
import { mergeGeometries } from './geom.js';
import { country, hides, pitsOf, shoulder } from './ride-ground.js';
import { box, indoors, mirrored, offset, pillow, ribbon, sparse, std, tinted } from './ride-mesh.js';
import { grained, weathered } from './ride-scans.js';
import { grounded } from './ride-air.js';
import { crowd as seated, people as spectators } from './ride-people.js';
import { human } from './ride-crew.js';
import { dressFront, fitGarages, lounge, pane } from './ride-garage.js';
import { mainStand } from './ride-mainstand.js';
import { buildOval } from './ride-oval.js';
import { layThings, marshalPost, nearby, tyreStacks } from './ride-objects.js';
import { banner, canvas, concrete, crowd, garage, rnd, smooth, span, texture, tyres, wire } from './ride-textures.js';

const { atan, atan2, cos, floor, hypot, max, min, PI, round, sin } = Math;

const GREEN = '#54b31a';
const DARK = '#17191c';
const NAVY = '#16275c';
const plane = (w, h, x, y, z, yaw = 0) => new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z);
const tube = (r, h, x, y, z, n = 8) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);

// someone standing, facing -z
function person(x, y, z, suit, hat, turn = 0) {
  const limb = (r, l, px, py, pz, a = 0) => new THREE.CapsuleGeometry(r, l, 1, 6).rotateZ(a).translate(px, py, pz);
  return [
    ...[-0.1, 0.1].map((d) => tinted(limb(0.085, 0.66, d, 0.44, 0), suit)),
    tinted(limb(0.17, 0.34, 0, 1.14, 0), suit),
    tinted(new THREE.CylinderGeometry(0.182, 0.182, 0.07, 8).translate(0, 1.12, 0), '#dfe3e4'),
    ...[-1, 1].map((s) => tinted(limb(0.06, 0.48, s * 0.25, 1.1, -0.03, s * 0.14), suit)),
    tinted(new THREE.SphereGeometry(0.115, 8, 6).translate(0, 1.6, 0), '#b98a6a'),
    tinted(new THREE.SphereGeometry(0.128, 8, 5, 0, PI * 2, 0, PI * 0.55).translate(0, 1.62, 0), hat),
  ].map((g) => g.rotateY(turn).translate(x, y, z));
}

// Builds it all into `world`. slow: runs of samples where bikes brake.
// rich: with everything that only shows from close by.
// Returns circles [x, z, radius] that trees keep out of, and `near`: what to
// call with the place of the camera.
export function buildTrackside(track, world, { small = false, slow = [], tar = {}, real = false, rich = false } = {}) {
  const aged = (m, ...q) => (real ? weathered(m, ...q) : m);
  const paved = (m) => (real ? grained(grounded(m), 'tar', { lean: 1.5, tone: 1, old: 0.5 }) : m);
  const { n, step } = track;
  const near = [];
  const clear = [];
  const add = (g, m, name, { receive = false, to = world } = {}) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.receiveShadow = receive;
    to.add(o);
    return o;
  };
  const instances = (g, m, spots, name, set) => {
    const o = new THREE.InstancedMesh(g, m, spots.length);
    spots.forEach((s, k) => {
      M.makeRotationY(s.yaw).multiply(T.makeRotationZ(s.pitch || 0)).setPosition(s.x, s.y, s.z);
      o.setMatrixAt(k, M);
      set?.(o, k, s);
    });
    o.name = name;
    o.frustumCulled = false;
    world.add(o);
    return o;
  };
  const M = new THREE.Matrix4();
  const T = new THREE.Matrix4();
  const C = new THREE.Color();
  const paint = std({ vertexColors: true, roughness: 0.62 });
  const lie = (i, d) => shoulder(track, i, d);

  // places every `gap` metres along a line d(i) metres from the centre line
  const along = (d, from, to, gap, first = 0) => {
    const out = [];
    const at = (i) => {
      const j = floor(i);
      const [a, b] = [track.point(j, d(i)), track.point(j + 1, d(i))];
      const t = i - j;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    let p = at(from);
    let left = first;
    for (let i = from + 0.25; i <= to; i += 0.25) {
      const q = at(i);
      const l = hypot(q[0] - p[0], q[1] - p[1]);
      left -= l;
      if (left <= 0) {
        left += gap;
        const j = round(i);
        out.push({ i, x: q[0], z: q[1], y: lie(j, d(i)), yaw: atan2(-(q[1] - p[1]), q[0] - p[0]), pitch: atan(track.climb[track.at(j)] / max(0.4, 1 - track.k[track.at(j)] * d(i))) });
      }
      p = q;
    }
    return out;
  };

  // ---- how far behind the line where bikes are stopped the rail stands: tyres
  // fit in between outside corners, and air fence where they arrive fastest
  const back = { [-1]: new Float32Array(n), 1: new Float32Array(n) };
  const walls = [];
  track.corners.forEach((c, k) => {
    const next = track.corners[k + 1];
    // one wall where the next corner goes the same way
    const on = next?.out === c.out && next.a - c.b < 24;
    const [a, b] = [c.a - 12, on ? next.a : c.b + 4];
    const mid = min(b - 8, round((c.a + c.b) / 2) + 6);
    const [a2, b2] = [c.a - 6, max(c.a + 14, mid)];
    for (let i = a; i <= b; i++) {
      const t = min(1, (i - a) / 6, (b - i) / 6);
      const t2 = max(0, min(1, (i - a2) / 4, (b2 - i) / 4));
      const j = track.at(i);
      back[c.out][j] = max(back[c.out][j], 1.08 * smooth(t) + 0.95 * smooth(t2));
    }
    walls.push({ side: c.out, a: a + 6, b: b - 6, a2: a2 + 3, b2: b2 - 3 });
  });
  const rail = (i, side) => track.wall(i, side) + back[side][track.at(round(i))];
  const PIT = pitsOf(track);
  const S = PIT.side; // where the pits are: +1 on the right
  const { over } = track.course; // the grandstand on top of the garages
  const names = track.course.signs; // what is written there, on a circuit with a name of its own
  const BRAND = names?.colour ?? GREEN;
  const pits = [round(PIT.open / step), round(PIT.close / step)];
  const RUNS = S > 0 ? [[-1, 0, n], [1, pits[1], n + pits[0]]] : [[1, 0, n], [-1, pits[1], n + pits[0]]];
  const every = small ? 3 : 2;

  // ---- steel barrier, two beams high
  {
    const beam = [0.42, 0.78].flatMap((y) => [[0, y - 0.155], [-0.05, y - 0.1], [-0.05, y - 0.055], [0, y], [-0.05, y + 0.055], [-0.05, y + 0.1], [0, y + 0.155]]);
    add(mergeGeometries(RUNS.map(([s, a, b]) => ribbon(track, (i) => beam.map(([d, y], j) => [s * (rail(i, s) + d), y, j / 13]), { from: a, to: b, tile: 4, every, ground: lie }))), std({ color: '#b4babf', roughness: 0.44, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 1 }), 'Rails', { receive: true });
    const posts = RUNS.flatMap(([s, a, b]) => along((i) => s * (rail(i, s) + 0.11), a, b, small ? 6 : 4));
    instances(new THREE.BoxGeometry(0.1, 1.05, 0.14).translate(0, 0.46, 0), std({ color: '#7d8286', roughness: 0.6, metalness: 0.5 }), posts, 'RailPosts');
  }

  // ---- tyre walls, with a cap where they begin and end
  {
    const g = [];
    const H = 1.16;
    for (const { side: s, a, b } of walls) {
      const front = (i) => rail(i, s) - 1.04;
      const flip = (r) => (s > 0 ? r : r.reverse());
      g.push(ribbon(track, (i) => flip([[s * front(i), 0, 0], [s * front(i), H, 0.62]]), { from: a, to: b, tile: 4.96, ground: lie }));
      g.push(ribbon(track, (i) => flip([[s * front(i), H, 0.62], [s * (rail(i, s) - 0.06), H, 1]]), { from: a, to: b, tile: 4.96, ground: lie }));
      for (const i of [a, b]) {
        const c = new THREE.PlaneGeometry(0.98, H).translate(0, H / 2, 0);
        const uv = c.attributes.uv;
        for (let k = 0; k < 4; k++) uv.setXY(k, uv.getY(k) * 0.62, uv.getX(k) * 0.25);
        const [x, z] = track.point(i, s * (rail(i, s) - 0.55));
        g.push(c.rotateY(track.yaw[track.at(i)] + PI / 2).translate(x, lie(i, s * front(i)), z));
      }
    }
    const rubber = std({ map: tyres(), roughness: 0.82, side: THREE.DoubleSide });
    add(mergeGeometries(g), rubber, 'TyreWalls', { receive: true });
    if (rich) near.push(tyreStacks(track, walls, { map: rubber.map, front: (i, s) => rail(i, s) - 1.04, lie, world }));
    const spots = walls.flatMap(({ side: s, a2, b2 }) => along((i) => s * (track.wall(i, s) + 0.44), a2, b2, 3.02));
    instances(pillow(2.98, 1.2, 0.94, 0.2).translate(0, 0.52, 0), std({ roughness: 0.5 }), spots, 'AirFence', (o, k) => o.setColorAt(k, C.set(['#e4e3de', '#e4e3de', BRAND, '#1c1e21'][k % 4]))).receiveShadow = true;
  }

  // ---- catch fencing along the straight, the stands and the fast corners
  const fences = [...(over ? [] : [[-S, -104, 96]]), [S, pits[1] + 2, pits[1] + 40]];
  for (const c of track.corners) if (c.fast > 46) fences.push([c.out, c.a - 16, c.b + 2]);
  {
    const d = (i, s) => s * (rail(i, s) + 1.15);
    const net = fences.map(([s, a, b]) => ribbon(track, (i) => [[d(i, s), 0.02, 0], [d(i, s), 2.95, 1.46], [d(i, s) - s * 0.62, 3.55, 1.88]], { from: a, to: b, tile: 2, every, ground: lie }));
    const m = sparse(std({ map: wire(), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.54, metalness: 0.4 }));
    add(mergeGeometries(net), m, 'CatchFence');
    const post = (s) => mergeGeometries([box(0.09, 3.1, 0.09, 0, 1.45, 0), new THREE.BoxGeometry(0.08, 0.92, 0.08).rotateX(-s * 0.8).translate(0, 3.26, -s * 0.31)]);
    for (const s of [-1, 1]) instances(post(s), std({ color: '#8d9398', roughness: 0.55, metalness: 0.5 }), fences.filter((f) => f[0] === s).flatMap(([, a, b]) => along((i) => d(i, s), a, b, 4)), s < 0 ? 'FencePostsLeft' : 'FencePostsRight');
  }

  // ---- marshal posts: a shelter, a light panel and two marshals
  const posts = [];
  {
    const orange = '#d9600f';
    const post = rich && marshalPost();
    const parts = post ? post.shelter : [
      tinted(box(3.4, 1.1, 2.4, 0, -0.2, 0), '#a9aba7'),
      tinted(box(3.2, 2.1, 0.08, 0, 1.4, 1.05), orange), ...[-1.56, 1.56].map((x) => tinted(box(0.08, 2.1, 1.7, x, 1.4, 0.24), orange)),
      tinted(box(3.6, 0.12, 2.9, 0, 2.5, 0), '#e9e9e4'), tinted(box(3.2, 0.72, 0.07, 0, 0.7, -0.6), '#e9e9e4'), tinted(box(3.22, 0.16, 0.09, 0, 0.86, -0.6), orange),
      tinted(box(0.12, 2.6, 0.12, 2.35, 1.2, -0.9), '#33373b'), tinted(box(1.5, 1.06, 0.16, 2.35, 2.9, -0.9), '#0e1012'),
      tinted(box(0.5, 0.75, 0.5, -2.3, 0.35, -0.2), '#c22a22'),
      ...person(-0.7, 0.35, -0.1, orange, '#e9e9e4', 0.3), ...person(1.05, 0.35, 0.1, orange, '#e9e9e4', -0.4),
    ];
    const spots = [];
    const put = (i, s) => {
      if (s === S && (i < pits[1] + 6 || i > n + pits[0] - 6)) return;
      const d = s * (rail(i, s) + 3);
      if (track.k[track.at(i)] * d > 0.75) return;
      const [x, z] = track.point(i, d);
      const o = s * (rail(i, s) + 1.5);
      spots.push({ x, z, y: max(lie(i, d), lie(i, o)) + 0.1, yaw: track.yaw[track.at(i)] + (s > 0 ? 0 : PI) });
      clear.push([x, z, 9]);
    };
    for (const c of track.corners) {
      put(c.a - 20, c.out);
      put(round((c.a + c.b) / 2), -c.out);
      put(c.b + 12, c.out);
    }
    put(track.at(round(track.course.post / step)), 1);
    instances(mergeGeometries(parts), paint, spots, 'MarshalPosts');
    if (post) near.push(nearby(world, 'MarshalKit', mergeGeometries(post.kit), paint, spots, 190));
    posts.push(...spots);
    const [c, g] = canvas(64, 48);
    g.fillStyle = '#04140a';
    g.fillRect(0, 0, 64, 48);
    g.fillStyle = '#2cf06a';
    for (let y = 2; y < 48; y += 4) for (let x = 2; x < 64; x += 4) g.fillRect(x, y, 2.4, 2.4);
    instances(new THREE.PlaneGeometry(1.36, 0.92).rotateY(PI).translate(2.35, 2.9, -0.985), new THREE.MeshBasicMaterial({ map: texture(c, { repeat: false }), color: new THREE.Color(1.3, 1.3, 1.3) }), spots, 'LightPanels');
  }

  // ---- boards behind the barrier, in rows of the same one
  {
    const kinds = names ? names.boards.map((q) => banner(...q)) : [banner('NINJA ZX-6R', GREEN, '#ffffff'), banner('Kawasaki', '#14161a', '#f2f1ec'), banner('YAMAHA YZF-R6', '#1533ad', '#ffffff'), banner('KRT', '#17191c', '#6fce22'), banner('HONDA CBR600RR', '#f0efea', '#c4141c')];
    const lists = kinds.map(() => []);
    const legs = [];
    const frames = [];
    let k = 0;
    for (const [s, a, b] of RUNS) {
      const spots = along((i) => s * (rail(i, s) + 0.62), a + 6, b - 6, 9.3, 4);
      spots.forEach((q, j) => {
        const row = floor(j / 4);
        const w = q.i * step;
        // gaps between the rows, and none in front of the stands and the bridge
        if ((row * 7 + (s > 0 ? 3 : 0)) % 5 > 2 || j % 4 === 3) return;
        if (!over && s < 0 && (w < 92 || w > track.length - 80)) return;
        if (hides(track, q.x, q.z)) return;
        if (posts.some((p, k) => { // the marshals want to see, and help has to get out
          const [a, b] = [(q.x - p.x) * cos(p.yaw) - (q.z - p.z) * sin(p.yaw), (q.x - p.x) * sin(p.yaw) + (q.z - p.z) * cos(p.yaw)];
          return b > -6 && b < 4 && a < 7.8 && a > (rich && k % 3 < 2 ? -14.8 : -7.8);
        })) return;
        k = (row * 3 + (s > 0 ? 1 : 0)) % kinds.length;
        const board = () => new THREE.PlaneGeometry(9, 1.06);
        const stand = (g) => g.rotateZ(-s * q.pitch).rotateY(q.yaw + (s > 0 ? PI : 0)).translate(q.x, q.y + 1.72, q.z);
        lists[k].push(stand(board()));
        legs.push(stand(board().rotateY(PI))); // bare from behind
        frames.push({ x: q.x, y: q.y + 1.72, z: q.z, yaw: q.yaw + (s > 0 ? PI : 0), pitch: -s * q.pitch });
        for (const e of [-3.6, 3.6]) legs.push(new THREE.BoxGeometry(0.08, 2.3, 0.08).translate(q.x + cos(q.yaw) * e + sin(q.yaw) * s * 0.06, q.y + 1.05 + e * sin(q.pitch), q.z - sin(q.yaw) * e + cos(q.yaw) * s * 0.06));
      });
    }
    lists.forEach((l, j) => l.length && add(mergeGeometries(l), std({ map: kinds[j], roughness: 0.65 }), 'Boards' + j));
    // distance to the corner, where bikes brake hard
    for (const d of [300, 200, 150, 100, 50]) {
      const g = [];
      for (const [k, c] of track.corners.entries()) {
        const i = track.at(c.a - round(d / step));
        const on = slow.find(([a, b]) => a < c.a && b > c.a - 6);
        // only where it brakes hard, and not before the last corner is over
        if (!on || track.lineV[track.at(on[0])] - track.lineV[track.at(on[1])] < 12 || (k && i < track.corners[k - 1].b + 5)) continue;
        if (d > 200 && track.lineV[track.at(on[0])] < 70) continue; // only where bikes come in at 250 km/h
        for (const s of [-1, 1]) {
          const o = s * (rail(i, s) + 0.3);
          const [x, z] = track.point(i, o);
          const y = lie(i, o);
          const sign = (turn) => new THREE.PlaneGeometry(1.2, 0.86).rotateY(track.yaw[i] - PI / 2 + turn).translate(x, y + 2.8, z);
          legs.push(sign(PI));
          g.push(sign(0), new THREE.BoxGeometry(0.07, 3, 0.07).translate(x + cos(track.yaw[i]) * 0.05, y + 1.4, z - sin(track.yaw[i]) * 0.05));
        }
      }
      if (g.length) add(mergeGeometries(g), std({ map: banner(String(d), '#f1f0ea', '#15171a', 256, 192), roughness: 0.7 }), 'Distance' + d);
    }
    const steel = std({ color: '#6d7276', roughness: 0.6, metalness: 0.4 });
    add(mergeGeometries(legs), steel, 'BoardLegs');
    if (rich) near.push(nearby(world, 'BoardFrames', mergeGeometries([[8.8, 0.07, 0, 0.36], [8.8, 0.07, 0, -0.36], [0.07, 1, -1.3, 0], [0.07, 1, 1.3, 0]].map(([w, h, x, y]) => box(w, h, 0.05, x, y, -0.03))), std({ color: '#565b5f', roughness: 0.6, metalness: 0.4 }), frames, 120));
  }

  // ---- footbridge at the top of the hill
  if (track.course.bridge) {
    const i = track.at(round(track.course.bridge / step));
    const [wl, wr] = [-1, 1].map((s) => rail(i, s) + 3);
    const [x, z] = track.point(i, 0);
    const g = new THREE.Group();
    g.position.set(x, track.h[i], z);
    g.rotation.y = track.yaw[i];
    world.add(g);
    const W = wl + wr;
    const mid = (wr - wl) / 2;
    const [lo, hi] = [5.7, 7.9];
    const grey = '#c9cdd0';
    const parts = [tinted(box(3, 0.4, W, 0, lo + 0.2, mid), '#8b9094'), tinted(box(3, 0.14, W, 0, hi + 0.1, mid), grey)];
    for (const e of [-1.46, 1.46]) parts.push(tinted(box(0.08, hi - lo, W, e, (lo + hi) / 2, mid), '#2b2f33'));
    for (const s of [-wl, wr]) {
      parts.push(tinted(box(3.4, 11.4, 2.6, 0, 2.9, s), '#3b4045'), tinted(box(3.5, 0.3, 2.8, 0, 8.7, s), grey), tinted(box(3.44, 0.5, 2.64, 0, 7.6, s), GREEN));
      clear.push([x + sin(track.yaw[i]) * s, z + cos(track.yaw[i]) * s, 9]);
    }
    add(mergeGeometries(parts), paint, 'Bridge', { to: g });
    const len = min(W - 6, 34);
    add(mergeGeometries([-1, 1].map((e) => plane(len, 2.02, e * 1.53, (lo + hi) / 2 + 0.05, mid, (e * PI) / 2))), std({ map: banner('Kawasaki   NINJA ZX-6R', GREEN, '#ffffff', 2048, 120), roughness: 0.6 }), 'BridgeBoards', { to: g });
  }

  // ---- stands of people. Local axes: x along the rows, z away from the road.
  const seats = aged(std({ map: concrete(256, 168) }));
  const people = real ? spectators() : new THREE.MeshStandardMaterial({ map: crowd(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
  const stand = (group, { L, rows, x = 0, z = 0, rise = 0.5, deep = 0.92, foot = 1.3, cellar = 0, colour = '#2f7d1d' }) => {
    const steps = [];
    const sat = [];
    const stairs = [];
    const bays = max(1, round(L / 26));
    for (let r = 0; r < rows; r++) {
      const y = foot + r * rise;
      const d = z + (r + 0.5) * deep;
      steps.push(box(L, y + cellar, deep, x, (y - cellar) / 2, d));
      for (let b = 0; b < bays; b++) {
        const w = L / bays - 1.6;
        if (real) {
          // one seat after the other, one in eight empty
          const [x0, seats] = [x - L / 2 + (b + 0.5) * (L / bays) - w / 2, floor(w / 0.56)];
          for (let k = 0; k < seats; k++) if (rnd() > 0.12) sat.push([x0 + (k + 0.5) * (w / seats) + span(-0.05, 0.05), y, d - 0.08]);
          stairs.push(tinted(box(w, 0.34, 0.05, x0 + w / 2, y + 0.62, d + 0.24), colour), tinted(box(w, 0.05, 0.4, x0 + w / 2, y + 0.42, d + 0.05), colour));
          continue;
        }
        const p = plane(w, 0.98, x - L / 2 + (b + 0.5) * (L / bays), y + 0.47, d + 0.1, PI);
        const uv = p.attributes.uv;
        const u0 = rnd();
        for (let k = 0; k < uv.count; k++) uv.setX(k, u0 + uv.getX(k) * (w / 56));
        sat.push(p);
      }
      for (let b = 0; b <= bays; b++) stairs.push(tinted(box(1.3, 0.24, deep * 0.5, x - L / 2 + min(L - 0.65, max(0.65, b * (L / bays))), y + 0.12, d - deep * 0.25), '#d8d9d6'));
    }
    add(mergeGeometries(steps), seats, 'Stand', { to: group });
    add(real ? seated(sat, rnd) : mergeGeometries(sat), people, 'Crowd', { to: group }).userData.cards = true;
    return stairs;
  };
  const flags = (list, L, y, z, count) => {
    for (let k = 0; k < count; k++) {
      const x = -L / 2 + (L * (k + 0.5)) / count;
      const f = new THREE.PlaneGeometry(1.9, 1.15, 6, 1).translate(0.98, 2.6, 0);
      const p = f.attributes.position;
      for (let q = 0; q < p.count; q++) p.setZ(q, sin(p.getX(q) * 3.4 + k) * 0.13 * p.getX(q));
      const g = f.clone().rotateY(PI);
      g.scale(-1, 1, 1);
      list.push(tinted(tube(0.035, 3.3, x, y + 1.6, z, 6), '#d4d8da'), tinted(f.translate(x, y, z), names ? names.flags[k % names.flags.length] : [GREEN, '#e9e8e2', DARK][k % 3]));
      g.dispose();
    }
  };
  // away: metres from the middle of the road to its first row
  const bleachers = (i, s, L, rows, away = 0) => {
    const d = s * max(rail(i, s) + 5.5, away);
    const [x, z] = track.point(i, d);
    const yaw = track.yaw[track.at(i)] + (s > 0 ? 0 : PI);
    const g = new THREE.Group();
    // as high as the highest ground under it
    let y = -1e9;
    let low = 1e9;
    for (const a of [-L / 2, 0, L / 2]) for (const b of [0, rows * 0.9]) {
      const h = country(track, x + cos(yaw) * a + sin(yaw) * b, z - sin(yaw) * a + cos(yaw) * b).y;
      y = max(y, h);
      low = min(low, h);
    }
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    world.add(g);
    const cellar = y - low + 0.6;
    const parts = stand(g, { L, rows, foot: 1, cellar, colour: names?.seats });
    const top = 1 + rows * 0.5;
    parts.push(tinted(box(L, 1.1, 0.1, 0, 0.75, -0.1), '#e6e7e4'), tinted(box(L, 0.2, 0.12, 0, 1.05, -0.11), BRAND));
    parts.push(tinted(box(L + 0.3, top + cellar + 0.9, 0.16, 0, (top + 0.9 - cellar) / 2, rows * 0.92 + 0.1), '#7c8286'));
    for (const e of [-1, 1]) for (let r = 0; r < rows; r++) parts.push(tinted(box(0.12, 1.5 + r * 0.5 + cellar + 0.6, 0.92, e * (L / 2 + 0.06), (2.1 + r * 0.5 - cellar) / 2, (r + 0.5) * 0.92), '#8c9296'));
    flags(parts, L, top + 0.6, rows * 0.92, 5);
    add(mergeGeometries(parts), std({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 'StandParts', { to: g });
    const c = [x + sin(yaw) * rows * 0.45, z + cos(yaw) * rows * 0.45];
    for (const a of [-L / 3, 0, L / 3]) clear.push([c[0] + cos(yaw) * a, c[1] - sin(yaw) * a, L / 6 + 11]);
  };
  {
    for (const { corner, on = 0, at, side = -1, away, long, rows, desk } of track.course.stands) {
      if (desk && small) continue;
      const c = track.corners[corner];
      if (c) bleachers(round((c.a + c.b) / 2) + round(on / step), c.out, long, rows);
      else bleachers(round(at / step), side, long, rows, away);
    }
  }

  // ---- the old road over the circuit
  clear.push(...buildOval(track, add, { aged, small, sign: names && [names.front, BRAND, '#ffffff'] }));

  // ---- the start: everything here is placed from the line, x forwards, z right
  const start = new THREE.Group();
  {
    const [sx, sz] = track.point(0, 0);
    start.position.set(sx, track.h[0], sz);
    start.rotation.y = track.yaw[0];
    world.add(start);
    for (let x = -100; x <= 120; x += 20) for (const z of over ? [30 * S, 58 * S, 86 * S] : [-32 * S, 28 * S, 52 * S]) clear.push([sx + x, sz + z, 24]);
  }
  const put = (g, m, name) => add(g, m, name, { to: start, receive: true });
  {
    const [c, g] = canvas(256, 32);
    for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) {
      g.fillStyle = (x + y) % 2 ? '#17181a' : '#ecebe6';
      g.fillRect(x * 8, y * 8, 8, 8);
    }
    const flat = (w, h, x, z, y = 0.002) => new THREE.PlaneGeometry(w, h).rotateX(-PI / 2).translate(x, y, z);
    put(new THREE.PlaneGeometry(11.2, 1.4).rotateX(-PI / 2).rotateY(PI / 2).translate(0, 0.002, 0), offset(std({ map: texture(c) }), -2, -10), 'StartLine');
    const grid = [];
    for (let k = 0; k < 15; k++) {
      const x = -6 - k * 4.5;
      const z = [-3.4, 0, 3.4][k % 3];
      for (const [w, h, dx, dz] of [[0.12, 1.5, 0, 0], [1, 0.12, -0.5, -0.75], [1, 0.12, -0.5, 0.75]]) grid.push(flat(w, h, x + dx, z + dz));
    }
    put(mergeGeometries(grid), offset(std({ color: '#e4e3dd' }), -2, -10), 'GridBoxes');

    // gantry: lattice beams over the road, boards, and the start lights
    const parts = [];
    const steel = '#33373c';
    const legs = [-16 * S, 10.75 * S];
    for (const z of legs) for (const [x, d] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) parts.push(tinted(box(0.1, 7, 0.1, x, 3.5, z + d), steel));
    for (const z of legs) for (let y = 0.5; y < 7; y += 0.8) parts.push(tinted(new THREE.BoxGeometry(0.05, 0.05, 0.94).rotateX(y % 1.6 < 0.8 ? 0.75 : -0.75).translate(-0.3, y, z), steel), tinted(box(0.6, 0.05, 0.05, 0, y, z - 0.3), steel));
    for (const y of [5.02, 6.9]) for (const x of [-0.3, 0.3]) parts.push(tinted(box(0.1, 0.1, 27.3, x, y, -2.62 * S), steel));
    parts.push(tinted(box(0.36, 0.86, 3.5, -0.2, 4.46, 0), '#0d0e10'));
    put(mergeGeometries(parts), paint, 'Gantry');
    put(plane(17.4, 1.5, -0.38, 5.96, 0, -PI / 2), std({ map: names ? banner(names.front, BRAND, '#ffffff', 2048, 176) : over ? banner('BURIRAM', NAVY, '#ffffff', 2048, 176) : banner('NINJA  ZX-6R', '#111316', '#6fce22', 2048, 176), roughness: 0.6 }), 'GantryBoardFront');
    put(plane(17.4, 1.5, 0.38, 5.96, 0, PI / 2), std({ map: names ? banner(names.back, BRAND, '#ffffff', 2048, 176) : over ? banner('THAILAND', NAVY, '#ffffff', 2048, 176) : banner('Kawasaki', GREEN, '#ffffff', 2048, 176), roughness: 0.6 }), 'GantryBoardBack');
    const lamps = [];
    for (let k = 0; k < 5; k++) for (const y of [4.26, 4.64]) lamps.push(new THREE.CircleGeometry(0.15, 14).rotateY(-PI / 2).translate(-0.385, y, -1.32 + k * 0.66));
    put(mergeGeometries(lamps), std({ color: '#5a0f0c', roughness: 0.3, emissive: '#3a0402' }), 'StartLights');

  }

  // ---- grandstand opposite the pits
  if (!over) {
    const L = 150;
    const rows = 15;
    const g = new THREE.Group();
    g.position.set(5, 0, -20);
    g.rotation.y = PI;
    start.add(g);
    const parts = stand(g, { L, rows, foot: 1.7, colour: names?.seats });
    const end = rows * 0.92;
    const white = '#dfe2e3';
    parts.push(tinted(box(L, 1.05, 0.14, 0, 2.05, -0.1), white));
    parts.push(tinted(box(L + 0.6, 13.2, 0.35, 0, 6.6, end + 0.2), '#c3c8cb'));
    for (const e of [-1, 1]) for (let r = 0; r < rows; r++) parts.push(tinted(box(0.3, 2.9 + r * 0.5, 0.92, e * (L / 2 + 0.15), 1.45 + r * 0.25, (r + 0.5) * 0.92), '#b4babd'));
    // roof hung from masts behind it
    const roof = new THREE.BoxGeometry(L + 5, 0.32, 17).rotateX(0.055).translate(0, 13, end - 7.2);
    parts.push(tinted(roof, '#eef0f1'), tinted(box(L + 5, 1.1, 0.24, 0, 13.3, end - 15.7), white));
    for (let k = 0; k <= 10; k++) {
      const x = -L / 2 + (k * L) / 10;
      parts.push(tinted(box(0.4, 16.4, 0.5, x, 8.2, end + 0.7), '#8f979c'), tinted(new THREE.BoxGeometry(0.16, 0.16, 15).rotateX(0.23).translate(x, 14.6, end - 6.4), '#8f979c'), tinted(new THREE.BoxGeometry(0.22, 0.5, 15.6).rotateX(0.055).translate(x, 12.6, end - 7.2), '#a7aeb2'));
    }
    flags(parts, L, 16, end + 0.7, small ? 5 : 10);
    add(mergeGeometries(parts), std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 'GrandstandParts', { to: g });
    add(mergeGeometries([plane(70, 0.96, 0, 13.3, end - 15.84, PI)]), std({ map: banner(names?.stand ?? 'KAWASAKI RACING TEAM', BRAND, '#ffffff', 2048, 32 * 2), roughness: 0.6 }), 'StandBoard', { to: g });
    const row = [-60, -30, 0, 30, 60].map((x) => plane(28.6, 0.94, x, 0.85, -0.2, PI));
    add(mergeGeometries(row), std({ map: names ? banner(names.row, DARK, '#ffffff', 2048, 72) : banner('NINJA  636   ·   KRT   ·   ZX-6R', DARK, '#6fce22', 2048, 72), roughness: 0.6 }), 'StandFrontBoards', { to: g });
  }

  // ---- pits: lane, wall with the teams' stands on it, garages
  {
    const FRONT = 23.4;
    const { from, to, open, close } = PIT;
    // away from the road along +z, whichever side it is on: turned round on the left
    const yard0 = new THREE.Group();
    yard0.rotation.y = S > 0 ? 0 : PI;
    start.add(yard0);
    const put = (g, m, name) => add(g, m, name, { to: yard0, receive: true });
    const [P0, P1] = S > 0 ? [from, to] : [-to, -from];
    const lane = (s) => 9.9 + (FRONT + 0.6 - 9.9) * smooth(max(0, min(1, (s - open - 2) / 52, (close - 2 - s) / 56)));
    const [a, b] = [pits[0] - 3, pits[1] + 3];
    add(ribbon(track, (i) => mirrored(S, Array.from({ length: 9 }, (_, k) => { const d = 5.98 + ((lane(i * step) - 5.98) * k) / 8; return [d, 0.012, d / 12, 0.95 + rnd() * 0.06]; })), { from: a, to: b, tile: 12, ground: lie }), paved(offset(std({ ...tar, bumpScale: 1.4, vertexColors: true, roughness: 0.88 }), -1, -6)), 'PitLane', { receive: true });
    const line = (d, w, i0, i1) => ribbon(track, (i) => mirrored(S, [[d(i * step) - w / 2, 0.017, 0], [d(i * step) + w / 2, 0.017, 1]]), { from: i0, to: i1, ground: lie });
    const [e0, e1] = [round((from + 6) / step), round((to - 4) / step)];
    const marks = [line(() => 13.4, 0.14, e0, e1), line(() => 18.4, 0.14, e0, e1), line(() => 5.72, 0.16, a, b)];
    for (let x = from + 12; x < to - 8; x += 7.6) marks.push(new THREE.PlaneGeometry(0.12, 4.6).rotateX(-PI / 2).translate(...((p) => [p[0], track.h[0] + 0.018, p[1]])(track.point(round(x / step), 20.8 * S))));
    marks.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); });
    add(mergeGeometries(marks), offset(std({ color: '#deddd6', roughness: 0.8 }), -2, -12), 'PitMarks', { receive: true });

    // wall, with netting on top
    const W = P1 - P0;
    const cx = (P0 + P1) / 2;
    put(mergeGeometries([box(W, 1.05, 0.34, cx, 0.52, 10.15)]), aged(std({ map: concrete(512, 190) }), [6, 1]), 'PitWall');
    const parts = [tinted(box(W, 0.13, 0.36, cx, 1.1, 10.15), BRAND)];
    for (let x = P0; x <= P1; x += 3) parts.push(tinted(box(0.06, 1.3, 0.06, x, 1.7, 10.2), '#9aa0a4'));
    const net = plane(W, 1.25, cx, 1.72, 10.2);
    const uv = net.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k) * 0.62, (uv.getX(k) * W) / 2);
    put(net, sparse(std({ map: wire(), transparent: true, side: THREE.DoubleSide, depthWrite: false })), 'PitNet');
    put(mergeGeometries(Array.from({ length: floor(W / 18.6) }, (_, k) => plane(9, 0.74, P0 + 12 + k * 18.6, 0.54, 9.965, PI))), std({ map: banner(names?.front ?? 'NINJA ZX-6R', '#eeece6', '#2c2f33', 1024, 84), roughness: 0.6 }), 'PitWallBoards');

    // where the team managers sit
    const desks = [];
    const views = []; // their screens
    const team = [names ? '#1c5f52' : GREEN, '#e4e5e6', '#1f4c94', '#a32020', '#e0a21c', '#2c3035'];
    for (let k = 0; k < floor((W - 22) / 19); k++) {
      const x = P0 + 22 + k * 19;
      const col = team[k % 6];
      parts.push(tinted(box(5, 0.5, 1.5, x, 0.25, 11.2), '#5a5f64'), tinted(box(5.2, 0.12, 2, x, 3.05, 11.1), col), tinted(box(5.2, 0.34, 0.08, x, 2.86, 10.12), col));
      for (const e of [-2.4, 2.4]) parts.push(tinted(box(0.08, 2.6, 0.08, x + e, 1.75, 10.5), '#4a4f54'), tinted(box(0.08, 2.6, 0.08, x + e, 1.75, 11.9), '#4a4f54'));
      parts.push(tinted(box(4.8, 0.08, 0.6, x, 1.45, 10.7), '#d8dadb'));
      for (let q = 0; q < 4; q++) parts.push(tinted(box(0.8, 0.5, 0.05, x - 1.7 + q * 1.13, 1.85, 10.5), '#101418'));
      const desk = rich ? (desks[floor(k / 3)] ||= []) : parts; // what only shows from close by
      const wear = col === '#e4e5e6' ? '#2c3035' : col;
      for (let q = 0; q < 3; q++) if (rnd() < 0.8) desk.push(...(real ? human(x - 1.3 + q * 1.3, 0.5, 11.35, { top: wear, legs: DARK, cap: DARK, arms: ['busy', 'crossed', 'hips'][floor(rnd() * 3)], turn: span(-0.3, 0.3), skin: k + q, headset: true, size: span(0.96, 1.05) }) : person(x - 1.3 + q * 1.3, 0.5, 11.35, wear, DARK, span(-0.3, 0.3))));
      if (rich) {
        for (let q = 0; q < 4; q++) views.push([x - 1.7 + q * 1.13, 1.85, 10.53]);
        // stools, aerials, lockers under the desk, a rail at the back
        for (let q = 0; q < 4; q++) desk.push(tinted(tube(0.17, 0.05, x - 1.8 + q * 1.2, 1.22, 11.72, 10), '#22252a'), tinted(tube(0.025, 0.7, x - 1.8 + q * 1.2, 0.86, 11.72, 6), '#9aa0a4'), tinted(box(0.34, 0.3, 0.04, x - 1.8 + q * 1.2, 1.5, 11.9), '#22252a'));
        for (const e of [-1.9, 0.4, 2]) desk.push(tinted(tube(0.018, 1.7, x + e, 3.9, 11.4, 5), '#d4d8da'));
        desk.push(tinted(box(0.5, 0.34, 0.5, x + 1.2, 3.27, 11.3), '#e4e6e7'), tinted(box(4.8, 0.7, 0.4, x, 0.86, 10.6), '#c9cdcf'), tinted(box(4.8, 0.045, 0.045, x, 1.5, 11.95), '#9aa0a4'));
        for (const e of [-2.44, 2.44]) desk.push(tinted(box(0.03, 1.5, 1.3, x + e, 1.3, 11.2), col));
      }
    }

    // garages: some open, some with the shutter down
    const bays = over || names ? 28 : 24;
    const bw = 7.5;
    const x0 = cx + 2 - (bays * bw) / 2;
    const L = bays * bw;
    const mid = x0 + L / 2;
    const deep = 8;
    const inside = [];
    const shutters = [];
    const lights = [];
    const rooms = []; // where the sun does not reach
    const skin = std({ vertexColors: true, roughness: 0.66, side: THREE.DoubleSide });
    const dim = indoors(std({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    const wall = '#dcdfe0';
    for (let k = 0; k <= bays; k++) parts.push(tinted(box(0.6, 4.4, 0.7, x0 + k * bw, 2.2, FRONT + 0.35), wall));
    for (let k = 0; k <= bays; k++) rooms.push(tinted(box(0.2, 4.4, deep, x0 + k * bw, 2.2, FRONT + deep / 2 + 0.3), '#c7cbcd'));
    rooms.push(tinted(box(L, 0.12, deep, mid, 4.34, FRONT + deep / 2), '#aeb3b6'), tinted(box(L, 0.03, deep, mid, 0.03, FRONT + deep / 2), '#6b7074'));
    const open3 = (k) => (k * 7) % 5 < 3;
    for (const g of desks) put(mergeGeometries(g), skin, 'PitFront');
    if (rich) lights.push(...fitGarages({ to: yard0, put, views, paint: skin, dim, doors: shutters, bays, bw, x0, FRONT, deep, open: open3 }));
    for (let k = 0; k < bays; k++) {
      const x = x0 + (k + 0.5) * bw;
      if (rich) {
        if (open3(k)) for (const z of [2, 5]) lights.push(new THREE.PlaneGeometry(bw - 2.4, 0.2).rotateX(PI / 2).translate(x, 4.26, FRONT + z));
        continue;
      }
      if (open3(k)) {
        const p = plane(bw - 0.2, 4.2, x, 2.1, FRONT + deep - 0.1, PI);
        const u = p.attributes.uv;
        for (let q = 0; q < 4; q++) u.setX(q, (u.getX(q) + (k % 4)) / 4);
        inside.push(p);
        for (const z of [2, 5]) lights.push(new THREE.PlaneGeometry(bw - 2.4, 0.22).rotateX(PI / 2).translate(x, 4.25, FRONT + z));
        if (k % 2) rooms.push(...person(x - 1.6, 0.05, FRONT + 1.2, team[k % 6], DARK, span(-0.8, 0.8)), ...person(x + 1.2, 0.05, FRONT + 2.4, team[k % 6], DARK, span(-2, 2)));
        // tyres and a tool trolley by the door
        for (let q = 0; q < 3; q++) rooms.push(tinted(new THREE.CylinderGeometry(0.31, 0.31, 0.19, 12).translate(x + 2.7, 0.12 + q * 0.2, FRONT + 0.9), '#141517'));
        rooms.push(tinted(box(0.9, 1, 0.5, x - 2.7, 0.52, FRONT + 1.1), k % 3 ? '#a32020' : '#3a3f44'));
      } else shutters.push(plane(bw - 0.6, 4.3, x, 2.15, FRONT + 0.3, PI));
      // the team's name over the door
      parts.push(tinted(box(bw - 0.7, 0.5, 0.08, x, 4.72, FRONT - 0.03), team[(k * 5) % 6]));
    }
    const glass = [];
    if (over) glass.push(...mainStand({ to: yard0, put, stand, parts, L, mid, FRONT, small, navy: NAVY }));
    else {
      // upper floor: glass behind a balcony, under a roof that juts out
      glass.push(plane(L, 3.1, mid, 6.75, FRONT + 1.5, PI));
      parts.push(tinted(box(L + 0.6, 0.75, 1.2, mid, 4.75, FRONT + 0.6), wall), tinted(box(L + 1, 0.22, 13, mid, 5.15, FRONT + 5.2), '#b9bec1'), tinted(box(L, 3.2, 0.3, mid, 6.8, FRONT + 11.6), wall), tinted(box(L + 0.6, 5.2, 0.3, mid, 2.6, FRONT + 11.7), wall));
      parts.push(tinted(box(L + 3, 0.3, 15, mid, 8.5, FRONT + 4.8), '#eceeef'), tinted(box(L + 3, 0.62, 0.2, mid, 8.45, FRONT - 2.7), wall), tinted(box(L + 3, 0.12, 0.22, mid, 8.2, FRONT - 2.72), BRAND));
      for (let k = 0; k <= bays; k += 2) parts.push(tinted(tube(0.13, 3.3, x0 + k * bw, 6.8, FRONT - 1), '#a5abaf'));
      for (let x = x0; x <= x0 + L; x += 2.5) parts.push(tinted(box(0.05, 1.05, 0.05, x, 5.75, FRONT - 1.15), '#8d9397'));
      for (const y of [5.75, 6.25]) parts.push(tinted(box(L, 0.05, 0.05, mid, y, FRONT - 1.15), '#8d9397'));
      for (let x = x0; x <= x0 + L; x += bw / 3) parts.push(tinted(box(0.09, 3.1, 0.1, x, 6.75, FRONT + 1.45), '#33383c'));
      for (let k = 0; k < 9; k++) parts.push(tinted(box(3.2, 1.1, 2.4, x0 + 12 + k * 20, 9.1, FRONT + 6), '#c3c8ca'));
      if (rich) dressFront({ parts, L, mid, x0, FRONT, bw, bays, wall });
    }
    if (real) {
      // a parapet of white panels under the rail
      const edge = FRONT - (over ? 1.66 : 1.16);
      for (let k = 0; k < bays * 3; k++) parts.push(tinted(box(bw / 3 - 0.08, 0.78, 0.03, x0 + (k + 0.5) * (bw / 3), 5.72, edge), k % 9 === 4 ? team[(k / 9 | 0) % 6] : '#dde1e2'));
    }
    // race control at the end of it
    const tx = x0 - 8;
    parts.push(tinted(box(12, 17, 12, tx, 8.5, FRONT + 6.4), '#e3e6e7'), tinted(box(13.4, 0.35, 13.4, tx, 17.1, FRONT + 6.4), '#f0f2f2'), tinted(box(12.1, 0.5, 12.1, tx, 13, FRONT + 6.4), over ? NAVY : BRAND));
    for (const e of [-3, 0, 3]) parts.push(tinted(tube(0.05, 5, tx + e, 19.6, FRONT + 6, 6), '#a5abaf'));
    put(mergeGeometries(parts), skin, 'PitBuilding');
    put(mergeGeometries(rooms), dim, 'PitRooms');
    for (const y of [15, 10.6, 7.6, 4.6]) glass.push(plane(11, y > 14 ? 2.7 : 1.5, tx, y, FRONT + 0.36, PI), plane(11, y > 14 ? 2.7 : 1.5, tx - 6.04, y, FRONT + 6.4, -PI / 2), plane(11, y > 14 ? 2.7 : 1.5, tx + 6.04, y, FRONT + 6.4, PI / 2));
    if (real) {
      const rooms = lounge();
      glass.forEach((g) => pane(g, g.parameters.width));
      put(mergeGeometries(glass), std({ map: rooms, emissive: '#ffffff', emissiveMap: rooms, emissiveIntensity: 0.3, roughness: 0.07, metalness: 0.22, envMapIntensity: 1.6 }), 'PitGlass');
      // guests on the balcony, in groups
      const guests = [];
      for (let x = x0 + 3; x < x0 + L - 3; x += span(0.6, rnd() < 0.3 ? 9 : 1.1)) guests.push([x, 5.62, FRONT + (over ? -1.3 : -0.8) + span(0, 0.3)]);
      add(seated(guests, rnd), people, 'Crowd', { to: yard0 }).userData.cards = true;
    } else put(mergeGeometries(glass), std({ color: '#26333b', roughness: 0.08, metalness: 0.5, envMapIntensity: 1.5 }), 'PitGlass');
    if (inside.length) {
      const map = garage();
      put(mergeGeometries(inside), indoors(std({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.8 })), 'GarageInside');
    }
    put(mergeGeometries(lights), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.25, 2.3) }), 'GarageLights');
    const [sc, sg] = canvas(128, 128);
    for (let y = 0; y < 128; y += 8) {
      const q = sg.createLinearGradient(0, y, 0, y + 8);
      q.addColorStop(0, '#c3c8cb');
      q.addColorStop(0.7, '#a2a8ac');
      q.addColorStop(1, '#666c70');
      sg.fillStyle = q;
      sg.fillRect(0, y, 128, 8);
    }
    put(mergeGeometries(shutters), std({ map: texture(sc), roughness: 0.55, metalness: 0.3 }), 'GarageShutters');
    put(plane(11, 1.3, tx, 12.98 - 0.9, FRONT + 0.34, PI), std({ map: banner('RACE CONTROL', '#e3e6e7', '#1c1f22', 1024, 120), roughness: 0.6 }), 'TowerSign');
    if (!over) put(plane(64, 0.9, mid, 8.46, FRONT - 2.82, PI), std({ map: names ? banner(names.pits, '#dcdfe0', BRAND, 2048, 40) : banner('Kawasaki    NINJA ZX-6R    KAWASAKI RACING TEAM', '#dcdfe0', '#2f8a14', 2048, 40), roughness: 0.6 }), 'PitSign');

    // plastic barriers across both ends of the lane, and the rail outside it
    const front = (i) => max(10.05, track.wall(round(i), S) + 0.27);
    const inner = (i) => S * front(i);
    const spots = [...along(inner, pits[0] + 1, round(from / step), 2.02), ...along(inner, round(to / step) + 1, pits[1] - 1, 2.02)];
    const jersey = new THREE.BoxGeometry(1.96, 0.92, 0.5, 1, 3, 1).translate(0, 0.46, 0);
    const p = jersey.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * [1, 0.92, 0.42, 0.36][round((p.getY(k) / 0.92) * 3)]);
    jersey.computeVertexNormals();
    instances(jersey, std({ roughness: 0.5 }), spots, 'PlasticBarriers', (o, k) => o.setColorAt(k, C.set(k % 2 ? '#e6e5e0' : '#c2281f')));
    const outer = (i) => max(lane(i * step) + 0.45, front(i) + 0.3);
    const ends = [[pits[0], round((from - 12) / step)], [round((to + 12) / step), pits[1]]];
    const beam = [0.42, 0.78].flatMap((y) => [[0, y - 0.155], [-0.05, y - 0.08], [0, y], [-0.05, y + 0.08], [0, y + 0.155]]);
    add(mergeGeometries(ends.map(([i0, i1]) => ribbon(track, (i) => beam.map(([d, y], j) => [S * (outer(i) + d), y, j / 9]), { from: i0, to: i1, tile: 4, ground: lie }))), std({ color: '#b4babf', roughness: 0.44, metalness: 0.75, side: THREE.DoubleSide }), 'PitRails', { receive: true });

    // paddock behind: trucks and tents on tarmac
    const yard = [];
    const lorries = small ? 5 : 9;
    for (let k = 0; k < lorries; k++) {
      const x = -66 + k * (150 / lorries) + span(-1, 1);
      const col = team[(k * 5) % 6];
      const z = over ? 74 : 52;
      yard.push(tinted(box(2.55, 2.9, 13.4, x, 2.5, z), col), tinted(box(2.57, 0.5, 13.42, x, 2.2, z), k % 2 ? '#e9e8e2' : DARK), tinted(box(2.5, 2.7, 2.2, x, 1.75, z - 8.2), k % 2 ? '#e4e5e6' : col), tinted(box(2.3, 0.9, 0.06, x, 2.35, z - 9.32), '#12171b'));
      for (const e of [-1.05, 1.05]) for (const w of [-8.3, -4.6, 3.6, 4.9]) yard.push(tinted(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 12).rotateZ(PI / 2).translate(x + e, 0.5, z + w), '#111214'));
      if (k % 2 === 0) yard.push(tinted(new THREE.ConeGeometry(4.4, 1.7, 4).rotateY(PI / 4).translate(x + 7, 3.7, z - 1), '#eceeee'), ...[[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([e, w]) => tinted(box(0.08, 2.9, 0.08, x + 7 + e, 1.45, z - 1 + w), '#9aa0a4')));
    }
    put(mergeGeometries(yard), std({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), 'Paddock');
    put(new THREE.PlaneGeometry(over ? L + 16 : 196, over ? 44 : 27).rotateX(-PI / 2).translate(over ? mid : 10, 0.05, over ? 65.6 : 49.4), paved(offset(std({ map: tar.map?.clone(), color: '#c9c9c9' }), -1, -6)), 'PaddockGround').material.map?.repeat.set(16, over ? 3.6 : 2.2);
  }
  if (rich) layThings({ track, world, near, paint, rail, lie, posts, clear, S, pits, fences, n, step });
  return Object.assign(clear, { near });
}
