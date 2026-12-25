// Smaller things along the circuit, for the finer pictures: tyres one by one
// where the camera is close, posts for the marshals, towers for the cameras,
// an ambulance and a truck behind the barrier, loudspeakers, cones.
import * as THREE from 'three';
import { mergeGeometries } from './geom.js';
import { country } from './ride-ground.js';
import { human, tubing } from './ride-crew.js';
import { box, edit, std, tinted } from './ride-mesh.js';
import { rnd, span } from './ride-textures.js';

const { PI, cos, floor, hypot, max, min, round, sin } = Math;
const drum = (r, h, x, y, z, n = 10) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);

// Things with much on them, drawn only within `reach` metres of the camera: one
// mesh that holds those near it. spots as in buildTrackside. Returns a function
// to call with the place of the camera.
export function nearby(world, name, g, m, spots, reach) {
  if (!spots.length) return () => {};
  const o = new THREE.InstancedMesh(g, m, spots.length);
  Object.assign(o, { name, frustumCulled: false, count: 0, visible: false });
  world.add(o);
  const T = new THREE.Matrix4();
  const all = spots.map((s) => new THREE.Matrix4().makeRotationY(s.yaw).multiply(T.makeRotationZ(s.pitch || 0)).setPosition(s.x, s.y, s.z));
  const last = new THREE.Vector3(1e9, 0, 0);
  return (at) => {
    if (hypot(at.x - last.x, at.z - last.z) < 3) return;
    last.copy(at);
    let k = 0;
    spots.forEach((s, i) => { if (hypot(s.x - at.x, s.z - at.z) < reach) o.setMatrixAt(k++, all[i]); });
    o.count = k;
    o.visible = k > 0;
    if (k) o.instanceMatrix.needsUpdate = true;
  };
}

// ---- tyres in front of the painted wall, a pile of four for every column of
// the picture; only those within reach of the camera
const TILE = 4.96; // metres of the wall in one picture, see buildTrackside
const PILES = 8; // columns in it
export function tyreStacks(track, walls, { map, front, lie, world }, reach = 46) {
  const list = [];
  for (const { side, a, b, a2, b2 } of walls) {
    // the columns of the picture between the two ends
    const each = TILE / PILES / track.step;
    for (let k = Math.ceil(a / each - 0.5); (k + 0.5) * each < b; k++) {
      const i = (k + 0.5) * each;
      if (i > a2 + 0.3 && i < b2 - 0.3) continue; // behind the air fence
      const j = floor(i);
      const f = i - j;
      const [p, q] = [track.point(j, side * front(j, side)), track.point(j + 1, side * front(j + 1, side))];
      const wide = (hypot(q[0] - p[0], q[1] - p[1]) / track.step) * (TILE / PILES);
      const yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
      list.push([p[0] + (q[0] - p[0]) * f, lie(j, side * front(j, side)) * (1 - f) + lie(j + 1, side * front(j + 1, side)) * f, p[1] + (q[1] - p[1]) * f, yaw + (side > 0 ? PI : 0), wide, ((k % PILES) + PILES) % PILES]);
    }
  }
  if (!list.length) return () => {};
  // Half a pile, round side towards the road (+z), as wide as 1: the picture of
  // the wall is on its front. Four bulges with a groove in each.
  const [H, SIDES] = [1.16, 7];
  const rows = [];
  for (let t = 0; t < 4; t++) for (const [y, r] of [[0.02, 0.36], [0.16, 0.47], [0.5, 0.5], [0.84, 0.47], [0.98, 0.36]]) rows.push([((t + y) / 4) * H, r]);
  const [pos, uv, idx] = [[], [], []];
  for (const [y, r] of rows) for (let k = 0; k <= SIDES; k++) {
    const w = PI * (k / SIDES);
    pos.push(cos(w) * r, y, sin(w) * r * 0.62);
    uv.push((y / H) * 0.62, 0.5 - cos(w) * r * 0.98);
  }
  const n = SIDES + 1;
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < SIDES; k++) idx.push(r * n + k, r * n + n + k, r * n + k + 1, r * n + k + 1, r * n + n + k, r * n + n + k + 1);
  // and its top, a ring
  const base = pos.length / 3;
  for (const [r, y] of [[0.36, H * 0.995], [0.2, H * 0.985], [0.17, H * 0.9]]) for (let k = 0; k <= SIDES; k++) {
    const w = PI * (k / SIDES);
    pos.push(cos(w) * r, y, sin(w) * r * 0.62);
    uv.push(0.81 - sin(w) * r * 0.38, 0.5 - cos(w) * r);
  }
  for (let r = 0; r < 2; r++) for (let k = 0; k < SIDES; k++) idx.push(base + r * n + k, base + (r + 1) * n + k, base + r * n + k + 1, base + r * n + k + 1, base + (r + 1) * n + k, base + (r + 1) * n + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const ROOM = 150;
  const column = new THREE.InstancedBufferAttribute(new Float32Array(ROOM), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('column', column);
  const m = edit(std({ map, roughness: 0.78, side: THREE.DoubleSide }), 'column', (s) => {
    s.vertexShader = `attribute float column;\n${s.vertexShader}`.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.y = ( column + vMapUv.y ) / ${PILES.toFixed(1)};`);
  });
  const o = new THREE.InstancedMesh(g, m, ROOM);
  Object.assign(o, { name: 'TyreStacks', frustumCulled: false, count: 0, visible: false, receiveShadow: true });
  world.add(o);
  const last = new THREE.Vector3(1e9, 0, 0);
  const [M, T, Y] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
  const [P, Z] = [new THREE.Vector3(), new THREE.Vector3()];
  return (at) => {
    if (hypot(at.x - last.x, at.z - last.z) < 1.5) return;
    last.copy(at);
    const found = [];
    for (const q of list) {
      const d = (q[0] - at.x) ** 2 + (q[2] - at.z) ** 2;
      if (d < reach * reach) found.push([d, q]);
    }
    if (found.length > ROOM) found.sort((a, b) => a[0] - b[0]);
    o.count = min(ROOM, found.length);
    const far = found.length > ROOM ? Math.sqrt(found[ROOM][0]) : reach;
    for (let k = 0; k < o.count; k++) {
      const [d, q] = found[k];
      // they come out of the wall as one gets closer
      const out = min(1, max(0.02, (far - Math.sqrt(d)) / 6));
      o.setMatrixAt(k, M.compose(P.set(q[0], q[1], q[2]), T.setFromAxisAngle(Y, q[3]), Z.set(q[4], 1, out)));
      column.array[k] = q[5];
    }
    o.instanceMatrix.needsUpdate = column.needsUpdate = true;
    o.visible = o.count > 0;
  };
}

// ---- a marshal's post, looking towards -z: a shelter of boards and poles, a
// light panel on its mast; and what only shows from close by: flags in their
// rack, extinguishers, two marshals
export function marshalPost() {
  const [orange, white, steel, dark] = ['#d9600f', '#e6e7e2', '#9aa0a4', '#33373b'];
  const shelter = [];
  let parts = shelter;
  const P = (g, c) => parts.push(tinted(g, c));
  P(box(3.4, 1.1, 2.4, 0, -0.2, 0), '#a3a5a1');
  P(box(3.44, 0.05, 2.44, 0, 0.36, 0), '#7f827f');
  for (const x of [-1.6, 1.6]) for (const z of [-0.95, 1.1]) P(drum(0.035, 2.25, x, 1.45, z, 6), steel);
  // boards behind and at the sides, with a gap under them
  for (const y of [0.72, 1.28, 1.84]) {
    P(box(3.16, 0.52, 0.05, 0, y + 0.02, 1.08), orange);
    for (const x of [-1.58, 1.58]) P(box(0.05, 0.52, 1.5, x, y + 0.02, 0.32), orange);
  }
  // the roof slopes to the back
  P(new THREE.BoxGeometry(3.7, 0.07, 2.9).rotateX(0.09).translate(0, 2.62, 0.02), white);
  for (const x of [-1.6, 0, 1.6]) P(new THREE.BoxGeometry(0.06, 0.1, 2.7).rotateX(0.09).translate(x, 2.54, 0.02), steel);
  // the front: boards with a stripe, a rail over them
  P(box(3.2, 0.7, 0.05, 0, 0.72, -0.98), white);
  P(box(3.21, 0.14, 0.055, 0, 0.9, -0.982), orange);
  P(tubing([[-1.6, 1.16, -0.98, 0.024], [0, 1.16, -0.98, 0.024], [1.6, 1.16, -0.98, 0.024]], 5), steel);
  // light panel
  P(drum(0.055, 2.6, 2.35, 1.2, -0.9, 8), dark);
  P(box(0.5, 0.05, 0.5, 2.35, 0.02, -0.9), dark);
  P(box(1.5, 1.06, 0.14, 2.35, 2.9, -0.9), '#0e1012');
  P(box(1.6, 0.04, 0.24, 2.35, 3.45, -0.92), '#0e1012');
  parts = [];
  // flags in their rack, rolled up, and one in the hand
  ['#e2c21c', '#2a9c3c', '#c4232a', '#1f4c94', '#e6e7e2'].forEach((c, k) => {
    P(tubing([[-1.42 + k * 0.14, 0.5, 0.95, 0.012], [-1.46 + k * 0.15, 1.75, 0.98, 0.012]], 4), white);
    P(tubing([[-1.435 + k * 0.143, 1.05, 0.965, 0.02], [-1.45 + k * 0.146, 1.4, 0.975, 0.045], [-1.46 + k * 0.15, 1.72, 0.98, 0.03]], 5), c);
  });
  parts.push(...human(-0.55, 0.38, -0.45, { top: orange, cap: white, arms: 'flag', turn: 0.3, vest: true, skin: 1, headset: true }));
  parts.push(...human(1, 0.38, -0.35, { top: orange, cap: white, arms: 'crossed', turn: -0.4, vest: true, skin: 2 }));
  // the flag he holds hangs down
  const [hx, hz] = [-0.55 + 0.52 * cos(0.3) - 0.3 * sin(0.3), -0.45 - 0.52 * sin(0.3) - 0.3 * cos(0.3)];
  P(tubing([[hx - 0.05, 1.42, hz + 0.1, 0.012], [hx + 0.2, 2.1, hz - 0.34, 0.012]], 4), white);
  const cloth = new THREE.PlaneGeometry(0.62, 0.5, 5, 2);
  const c = cloth.attributes.position;
  for (let k = 0; k < c.count; k++) c.setXYZ(k, c.getX(k) + 0.31, c.getY(k) - 0.25 - (c.getX(k) + 0.31) * 0.55, sin(c.getX(k) * 11) * 0.05);
  cloth.computeVertexNormals();
  P(cloth.rotateY(-0.7).translate(hx + 0.2, 2.1, hz - 0.34), '#e2c21c');
  // extinguishers on the deck, a big one on wheels beside it, sandbags, a broom
  for (const x of [-1.35, -1.1]) {
    P(drum(0.08, 0.46, x, 0.62, -0.75, 8), '#c22a22');
    P(drum(0.03, 0.1, x, 0.9, -0.75, 6), '#16181a');
  }
  P(new THREE.CapsuleGeometry(0.19, 0.6, 3, 10).translate(-2.35, 0.62, -0.3), '#c22a22');
  for (const z of [-0.52, -0.08]) P(drum(0.2, 0.06, 0, 0, 0, 12).rotateX(PI / 2).translate(-2.35, 0.2, z), '#16181a');
  P(tubing([[-2.35, 0.4, -0.05, 0.02], [-2.35, 1.25, 0.12, 0.02]], 5), '#16181a');
  for (let k = 0; k < 5; k++) P(new THREE.BoxGeometry(0.62, 0.18, 0.36, 2, 2, 2).rotateY(span(-0.15, 0.15)).translate(-2.4 + (k % 3) * 0.62 + (k > 2 ? 0.3 : 0), 0.1 + (k > 2 ? 0.18 : 0), -1.35), '#b3a88c');
  P(tubing([[1.5, 0.4, 0.8, 0.014], [1.45, 1.8, 1, 0.014]], 4), '#b98a4a');
  P(box(0.4, 0.1, 0.08, 1.5, 0.42, 0.8), '#c22a22');
  return { shelter, kit: parts };
}

// ---- a tower of poles with a platform, a camera and who works it; looks to -z
function cameraTower() {
  const [steel, deck] = ['#a3a9ad', '#8a6b45'];
  const parts = [];
  const P = (g, c) => parts.push(tinted(g, c));
  const [W, H] = [1, 4.6];
  for (const x of [-W, W]) for (const z of [-W, W]) {
    P(drum(0.035, H + 1.1, x, (H + 1.1) / 2, z, 6), steel);
    P(box(0.3, 0.05, 0.3, x, 0.03, z), '#4b4f52');
  }
  for (let y = 0.4; y < H; y += 2) {
    for (const s of [-W, W]) {
      P(box(2 * W, 0.045, 0.045, 0, y, s), steel);
      P(box(0.045, 0.045, 2 * W, s, y, 0), steel);
      const d = hypot(2 * W, 2);
      if (y + 2 < H + 0.5) {
        P(new THREE.BoxGeometry(d, 0.035, 0.035).rotateZ(Math.atan2(2, 2 * W) * (s > 0 ? 1 : -1)).translate(0, y + 1, s), steel);
        P(new THREE.BoxGeometry(0.035, 0.035, d).rotateX(Math.atan2(2, 2 * W) * (s > 0 ? 1 : -1)).translate(s, y + 1, 0), steel);
      }
    }
  }
  P(box(2.3, 0.07, 2.3, 0, H, 0), deck);
  for (const y of [0.5, 1.02]) for (const s of [-W, W]) {
    P(box(2 * W, 0.04, 0.04, 0, H + y, s), steel);
    P(box(0.04, 0.04, 2 * W, s, H + y, 0), steel);
  }
  P(box(2.04, 0.62, 0.02, 0, H + 0.66, -W - 0.03), '#1b2a4a');
  // steps at the back
  for (const x of [-0.22, 0.22]) P(box(0.04, H + 0.9, 0.05, x, (H + 0.9) / 2, W + 0.14), steel);
  for (let y = 0.3; y < H; y += 0.32) P(box(0.44, 0.03, 0.03, 0, y, W + 0.14), steel);
  // a shade over it
  for (const x of [-0.95, 0.95]) P(drum(0.02, 1.4, x, H + 1.7, 0.9, 5), steel);
  P(new THREE.BoxGeometry(2.3, 0.03, 2.1).rotateX(-0.12).translate(0, H + 2.42, 0.1), '#e6e7e2');
  // the camera on its legs
  for (const a of [0.5, 2.6, 4.7]) P(tubing([[0, H + 1.15, -0.45, 0.02], [cos(a) * 0.38, H + 0.05, -0.45 + sin(a) * 0.38, 0.02]], 4), '#17191b');
  P(box(0.2, 0.26, 0.5, 0, H + 1.38, -0.42), '#17191b');
  P(tubing([[0, H + 1.4, -0.66, 0.075], [0, H + 1.4, -0.95, 0.095], [0, H + 1.4, -1.2, 0.11]], 10), '#1f2124');
  P(box(0.26, 0.2, 0.2, 0, H + 1.62, -0.3), '#24272a');
  parts.push(...human(0, H + 0.03, 0.08, { top: '#24344f', legs: '#23262a', cap: '#17191b', arms: 'camera', headset: true }));
  P(box(0.5, 0.4, 0.4, 0.7, H + 0.24, 0.6), '#2a2d30');
  return mergeGeometries(parts);
}

// ---- cars, from the outline of their side: along x, nose to +x
function car(outline, wide, { colour, wheels, glass, extra = [] }) {
  const parts = [];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: wide - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -(wide - 0.16) / 2);
  body.setIndex(Array.from({ length: body.attributes.position.count }, (_, k) => k));
  body.clearGroups();
  // the roof is narrower than the sills
  const p = body.attributes.position;
  for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * (1 - 0.09 * max(0, p.getY(k) - 1)));
  body.computeVertexNormals();
  parts.push(tinted(body, colour));
  for (const x of wheels) for (const s of [-1, 1]) {
    parts.push(tinted(drum(0.36, 0.24, 0, 0, 0, 16).rotateX(PI / 2).translate(x, 0.36, s * (wide / 2 - 0.07)), '#141517'));
    parts.push(tinted(drum(0.21, 0.25, 0, 0, 0, 10).rotateX(PI / 2).translate(x, 0.36, s * (wide / 2 - 0.07)), '#9da2a5'));
    parts.push(tinted(drum(0.42, 0.02, 0, 0, 0, 16).rotateX(PI / 2).translate(x, 0.4, s * (wide / 2 + 0.003)), '#1a1c1e'));
  }
  // panes: [x, y] of four corners on both sides
  for (const q of glass) for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(([x, y]) => [x, y, s * (wide / 2 + 0.012) * (1 - 0.09 * max(0, y - 1))]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
    g.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    parts.push(tinted(g, '#10161b'));
  }
  return mergeGeometries([...parts, ...extra]);
}
function ambulance() {
  const x = [];
  const P = (g, c) => x.push(tinted(g, c));
  for (const s of [-1, 1]) {
    P(box(4.9, 0.24, 0.02, -0.3, 1.18, s * 1.015), '#c9341c');
    P(box(4.9, 0.07, 0.02, -0.3, 1.38, s * 1.0), '#1f7a3c');
    P(box(0.5, 0.15, 0.02, -1.45, 1.85, s * 0.965), '#1f8a42');
    P(box(0.15, 0.5, 0.02, -1.45, 1.85, s * 0.965), '#1f8a42');
    // doors: where they meet, handles, the rail one of them slides on
    for (const x of [0.22, 1.5, -1.05]) P(box(0.022, 1.5, 0.012, x, 1.24, s * 1.012), '#8d9291');
    P(box(1.5, 0.03, 0.012, -1.8, 1.5, s * 1.0), '#8d9291');
    for (const x of [0.36, 0.08]) P(box(0.16, 0.05, 0.03, x, 1.42, s * 1.01), '#2a2d30');
    P(box(1.9, 0.12, 0.03, 0.02, 0.5, s * 1.01), '#4b4f52');
    P(box(0.06, 0.12, 0.3, 2.76, 0.66, s * 0.6), '#d8a040');
    P(box(0.1, 0.18, 0.4, 2.72, 0.86, s * 0.68), '#eef0ee');
    P(box(0.06, 0.4, 0.16, -2.78, 1.05, s * 0.8), '#a51d16');
    P(box(0.16, 0.24, 0.14, 1.25, 1.55, s * 1.12), '#16181a');
  }
  P(box(0.3, 0.13, 1.3, 0.6, 2.63, 0), '#2660d8');
  P(box(0.34, 0.05, 1.36, 0.6, 2.55, 0), '#d8dcdd');
  P(box(0.03, 0.26, 0.9, 2.74, 0.88, 0), '#33373a');
  for (const s of [-1, 1]) P(new THREE.BoxGeometry(0.03, 0.02, 0.62).rotateY(s * 0.25).translate(2.02, 1.5, s * 0.36), '#101214');
  for (const s of [-1, 1]) P(box(0.02, 0.8, 0.72, -2.79, 1.82, s * 0.42), '#10161b');
  P(box(0.02, 1.9, 0.025, -2.795, 1.4, 0), '#8d9291');
  P(new THREE.BoxGeometry(0.02, 0.72, 1.5).rotateZ(0.72).translate(1.62, 1.75, 0), '#10161b');
  P(box(0.12, 0.3, 1.9, 2.75, 0.5, 0), '#2a2d30');
  return car([[-2.7, 0.42], [-2.7, 2.4], [-2.55, 2.5], [1.05, 2.5], [1.32, 2.36], [1.95, 1.5], [2.62, 1.2], [2.72, 0.95], [2.7, 0.42]], 2.02, { colour: '#eceeec', wheels: [-1.7, 1.75], glass: [[[0.35, 1.5], [1.62, 1.5], [1.2, 2.2], [0.35, 2.2]], [[-0.9, 1.6], [0.1, 1.6], [0.1, 2.2], [-0.9, 2.2]]], extra: x });
}
function truck() {
  const x = [];
  const P = (g, c) => x.push(tinted(g, c));
  // its bed, open, with a ramp, a winch and ropes
  for (const s of [-1, 1]) {
    P(box(2.3, 0.5, 0.06, -1.5, 1.08, s * 0.92), '#d9a51c');
    P(box(0.1, 0.18, 0.36, 2.52, 0.92, s * 0.64), '#eef0ee');
    P(box(0.05, 0.3, 0.14, -2.68, 0.95, s * 0.8), '#a51d16');
    P(box(3.2, 0.1, 0.02, 0.6, 0.98, s * 0.985), '#16181a');
    P(drum(0.03, 1.1, -0.28, 1.85, s * 0.8, 6), '#c9cdcf');
    for (const x of [-0.3, 1.32]) P(box(0.02, 0.78, 0.012, x, 0.86, s * 0.952), '#8a6a12');
    P(box(0.17, 0.05, 0.03, -0.1, 1.12, s * 0.955), '#16181a');
    P(box(0.14, 0.22, 0.16, 1.12, 1.32, s * 1.02), '#16181a');
    P(box(1.9, 0.08, 0.16, 0.4, 0.44, s * 0.96), '#16181a');
    P(box(0.05, 0.1, 0.26, 2.58, 0.7, s * 0.6), '#e8e0c0');
  }
  P(box(2.3, 0.06, 1.8, -1.5, 0.86, 0), '#3a3e42');
  P(box(0.06, 0.55, 1.85, -2.66, 1.1, 0), '#d9a51c');
  P(box(0.06, 0.06, 1.66, -0.28, 2.38, 0), '#c9cdcf');
  P(box(0.3, 0.12, 1.1, 0.35, 1.93, 0), '#e8a018');
  P(box(0.03, 0.2, 0.9, 2.56, 0.88, 0), '#1d2022');
  P(tubing([[2.7, 0.4, -0.7, 0.035], [2.74, 0.78, -0.5, 0.035], [2.74, 0.78, 0.5, 0.035], [2.7, 0.4, 0.7, 0.035]], 6), '#16181a');
  P(new THREE.BoxGeometry(2.1, 0.05, 0.4).rotateZ(-0.12).translate(-1.45, 1.42, 0.5), '#a3a9ad');
  P(new THREE.BoxGeometry(0.02, 0.62, 1.5).rotateZ(0.85).translate(1.32, 1.57, 0), '#10161b');
  P(box(0.12, 0.3, 1.8, 2.56, 0.52, 0), '#2a2d30');
  return car([[-2.62, 0.45], [-2.62, 0.84], [-0.35, 0.84], [-0.35, 1.72], [-0.15, 1.84], [0.95, 1.84], [1.6, 1.26], [2.45, 1.1], [2.54, 0.9], [2.52, 0.45]], 1.88, { colour: '#d9a51c', wheels: [-1.75, 1.65], glass: [[[-0.2, 1.24], [1.38, 1.24], [0.9, 1.72], [-0.12, 1.72]]], extra: x });
}

// ---- a pole with loudspeakers and lamps, looking to -z
function pole() {
  const parts = [];
  const P = (g, c) => parts.push(tinted(g, c));
  P(tubing([[0, 0, 0, 0.09], [0, 3.5, 0, 0.075], [0, 7.4, 0, 0.055]], 7), '#8f969a');
  P(box(0.36, 0.5, 0.26, 0, 0.9, -0.16), '#c9cdcf');
  for (const s of [-1, 1]) {
    P(new THREE.CylinderGeometry(0.07, 0.27, 0.42, 10, 1, true).rotateX(-PI / 2).rotateY(s * 0.7).translate(s * 0.26, 5.6, -0.22), '#dcdfe0');
    P(new THREE.BoxGeometry(0.42, 0.3, 0.12).rotateX(0.5).rotateY(s * 0.5).translate(s * 0.34, 7.35, -0.14), '#d4d7d9');
  }
  P(box(1, 0.06, 0.06, 0, 7.2, 0), '#8f969a');
  return mergeGeometries(parts);
}

// Puts them up. rail(i, side): where the barrier stands; posts: of the marshals
export function layThings({ track, world, near, paint, rail, lie, posts, clear, S, pits, fences, n, step }) {
  const spots = { tower: [], ambulance: [], truck: [], pole: [], cone: [] };
  const closed = (i, s) => s === S && ((i = track.at(round(i))) < pits[1] + 8 || i > n + pits[0] - 8); // the pits
  // beside the road at sample i, d metres behind the barrier; free: nothing else there
  const place = (i, s, d, yaw = 0, free = 4) => {
    i = track.at(round(i));
    if (closed(i, s)) return null;
    const o = s * (rail(i, s) + d);
    if (track.k[i] * o > 0.75) return null;
    const [x, z] = track.point(i, o);
    if (clear.some(([a, b, r]) => hypot(a - x, b - z) < (r > 12 ? r - 6 : free))) return null;
    // clear of the rest of the circuit
    for (let j = 30; j < n - 30; j += 3) { const k = track.at(i + j); if (hypot(track.x[k] - x, track.z[k] - z) < 13) return null; }
    return { x, z, y: country(track, x, z).y, yaw: track.yaw[i] + (s > 0 ? 0 : PI) + yaw };
  };
  // cameras where the fastest corners are reached, and on the outside of others
  track.corners.forEach((c, k) => {
    if (k % 2 && c.fast - c.slow < 15) return;
    for (const [i, d] of [[c.a - 26, 4], [c.a - 34, 5], [c.b + 22, 4]]) {
      const p = place(i, c.out, d, -c.out * 0.5, 6);
      if (!p) continue;
      spots.tower.push(p);
      clear.push([p.x, p.z, 6]);
      return;
    }
  });
  // help stands ready beside every third post
  posts.forEach((p, k) => {
    if (k % 3 > 1) return;
    const [ax, az] = [cos(p.yaw), -sin(p.yaw)];
    const [bx, bz] = [sin(p.yaw), cos(p.yaw)];
    for (const [a, b] of [[-7.5, 1.4], [8.5, 1.4]]) {
      const [x, z] = [p.x + ax * a + bx * b, p.z + az * a + bz * b];
      // level enough, and off the road
      const h = [-2.4, 0, 2.4].map((e) => country(track, x + ax * e, z + az * e).y);
      if (max(...h) - min(...h) > 0.7 || h[1] < p.y - 1.6) continue;
      if (track.x.some((v, j) => hypot(v - x, track.z[j] - z) < 12)) continue;
      if (clear.some(([u, v, r]) => hypot(u - x, v - z) < (r === 9 ? 5 : r - 4))) continue;
      spots[k % 2 ? 'truck' : 'ambulance'].push({ x, z, y: h[1] - 0.03, yaw: p.yaw + span(-0.1, 0.1), pitch: Math.atan2(h[2] - h[0], 4.8) });
      clear.push([x, z, 6]);
      break;
    }
  });
  // loudspeakers all round the circuit
  for (let w = 90; w < track.length - 40; w += 128) {
    const s = floor(w / 128) % 2 ? 1 : -1;
    const p = place(w / step, s, 2.4, 0, 3) || place(w / step + 5, -s, 2.4, 0, 3);
    if (p) spots.pole.push(p);
  }
  // cones where the lane of the pits leaves the road and joins it
  for (const [from, to] of [[pits[0] - 14, pits[0] - 2], [pits[1] + 3, pits[1] + 15]]) for (let i = from; i <= to; i += 3) {
    const [x, z] = track.point(track.at(i), S * 8.2);
    spots.cone.push({ x, z, y: lie(track.at(i), S * 8.2), yaw: rnd() * 6 });
  }
  const cone = mergeGeometries([tinted(box(0.36, 0.03, 0.36, 0, 0.015, 0), '#17191b'), ...[[0, 0.17, 0.13, 0.1, '#e8590c'], [0.17, 0.14, 0.1, 0.075, '#f0f0ec'], [0.31, 0.12, 0.075, 0.052, '#e8590c'], [0.43, 0.1, 0.052, 0.03, '#f0f0ec'], [0.53, 0.1, 0.03, 0.015, '#e8590c']].map(([y, h, a, b, c]) => tinted(new THREE.CylinderGeometry(b, a, h, 10, 1, true).translate(0, 0.03 + y + h / 2, 0), c))]);
  const shiny = std({ vertexColors: true, roughness: 0.32, side: THREE.DoubleSide, envMapIntensity: 1 });
  near.push(
    nearby(world, 'CameraTowers', cameraTower(), paint, spots.tower, 420),
    nearby(world, 'Ambulances', ambulance(), shiny, spots.ambulance, 260),
    nearby(world, 'Trucks', truck(), shiny, spots.truck, 260),
    nearby(world, 'Poles', pole(), paint, spots.pole, 420),
    nearby(world, 'Cones', cone, paint, spots.cone, 140),
  );
}
