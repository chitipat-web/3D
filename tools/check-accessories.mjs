// Checks the accessories of each bike: clean geometry, the stock bike comes
// back exactly when they are taken off, they touch the bike, and nothing
// scrapes the road in a corner.  node tools/check-accessories.mjs [bike]
import * as THREE from 'three';
import { buildBike, paintFor } from '../src/models.js';
import { useLayout } from '../src/layout.js';
import { TWO_WHEELS, isBike } from '../src/bikes.js';
import { Kit, SETS, itemsFor } from '../src/accessories.js';

let bad = 0;
const fail = (m) => {
  bad++;
  console.log('FAIL', m);
};
const state = (bike) => {
  const out = [];
  bike.traverse((o) => {
    if (o.isMesh && !o.userData.kit) out.push([o.name, o.visible, o.material.color?.getHexString(), o.material.metalness, o.material.roughness].join());
  });
  return out.join('\n');
};

const [a, b, c, n, q] = Array.from({ length: 5 }, () => new THREE.Vector3());
let triangles = 0;
// Pieces of a mesh that show their back: bolts and caps turned inside out look
// hollow. An open sheet is judged from its own middle.
function insideOut(g, p, ix) {
  const at = new Map();
  const id = Int32Array.from({ length: p.count }, (_, i) => {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e5)).join();
    if (!at.has(k)) at.set(k, at.size);
    return at.get(k);
  });
  const up = Int32Array.from({ length: at.size }, (_, i) => i);
  const root = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < ix.length; i += 3) for (const k of [1, 2]) up[root(id[ix[i + k]])] = root(id[ix[i]]);
  const pieces = new Map();
  for (let i = 0; i < ix.length; i += 3) {
    const [u, v, w] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, ix[i + k]));
    const face = v.clone().sub(u).cross(w.clone().sub(u));
    const mid = u.add(v).add(w).divideScalar(3);
    const key = root(id[ix[i]]);
    if (!pieces.has(key)) pieces.set(key, { sum: new THREE.Vector3(), area: 0, faces: [] });
    const q = pieces.get(key);
    q.sum.addScaledVector(mid, face.length());
    q.area += face.length();
    q.faces.push([mid, face]);
  }
  let n = 0;
  for (const { sum, area, faces } of pieces.values()) {
    const c = sum.divideScalar(area);
    if (faces.reduce((s, [mid, face]) => s + mid.sub(c).dot(face), 0) < -2e-10) n++;
  }
  return n;
}
// parts that ride mode or the page adds: they need a wheel cut in two, or a canvas
const PAGE_ONLY = new Set(['SwitchLabel', 'Spokes', 'RimTapeText', 'NissinLogo']);
// what only puts on other colours
const COLOURED = new Set(['chain']);
const points = (m) => {
  const p = m.geometry.attributes.position;
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
};
for (const kind of TWO_WHEELS.filter((id) => !isBike(process.argv[2]) || id === process.argv[2])) {
  useLayout(kind);
  const ITEMS = itemsFor(kind);
  console.log(`--- ${kind}`);
  triangles = 0;
  const bike = buildBike(kind, paintFor(kind));
  bike.updateMatrixWorld(true);
  const stock = state(bike);
  const added = [];
  const kit = new Kit(bike, { onAdd: (m) => { m.userData.kit = true; added.push(m); } });
  for (const item of ITEMS) {
    added.length = 0;
    const t0 = performance.now();
    const under = item.needs ? ['exhaust'] : []; // what it goes on
    kit.make(under[0]);
    added.length = 0;
    kit.set([...under, item.id]);
    const ms = performance.now() - t0;
    bike.updateMatrixWorld(true);
    if (ms > 700) fail(`${item.id}: takes ${ms.toFixed(0)} ms to build`);
    for (const h of item.hide) {
      const m = bike.getObjectByName(h);
      if (!m && !PAGE_ONLY.has(h) && !h.startsWith('Carbon')) fail(`${item.id}: no stock part ${h}`);
      if (m && m.visible && h !== 'Rim') fail(`${item.id}: stock part ${h} still shows`);
    }
    // all that is made has to find its place on the bike
    const made = item.make(bike.userData.materials, kit.A, (name) => bike.getObjectByName(name));
    if (made.some(([, , g]) => !g) || made.length !== added.length) fail(`${item.id}: a piece is missing`);
    if (!made.length && !item.hide.length && !item.wear && !COLOURED.has(item.id)) fail(`${item.id}: nothing changes`);
    let low = 90;
    for (const m of added) {
      const g = m.geometry;
      const p = g.attributes.position;
      const ix = g.index?.array || Uint32Array.from({ length: p.count }, (_, i) => i);
      triangles += ix.length / 3;
      if (!ix.length) fail(`${m.name}: empty`);
      for (const [k, at] of Object.entries(g.attributes)) if (!at.array.every(Number.isFinite)) fail(`${m.name}: bad number in ${k}`);
      let wrong = 0;
      for (let i = 0; i < ix.length; i += 3) {
        a.fromBufferAttribute(p, ix[i]);
        b.fromBufferAttribute(p, ix[i + 1]).sub(a);
        c.fromBufferAttribute(p, ix[i + 2]).sub(a);
        b.cross(c);
        if (b.lengthSq() < 1e-18) continue;
        n.set(0, 0, 0);
        for (let k = 0; k < 3; k++) n.add(q.fromBufferAttribute(g.attributes.normal, ix[i + k]));
        if (b.normalize().dot(n.normalize()) < -0.3) wrong++;
      }
      if (wrong > (ix.length / 3) * 0.03) fail(`${m.name}: ${wrong} of ${ix.length / 3} triangles face inwards`);
      // (the lining of an exhaust's end does face inwards)
      const inside = m.material.side === THREE.DoubleSide ? 0 : insideOut(g, p, ix) - /^(SlipOn|Race)Steel$/.test(m.name);
      if (inside > 0) fail(`${m.name}: ${inside} pieces are inside out`);
      // the lean at which a point would touch the road, turning about the edge of the tyres
      for (const v of points(m)) {
        if (v.y < -0.001) fail(`${m.name}: below the road`);
        const z = Math.abs(v.z) - 0.03;
        if (z > 0 && !m.userData.park) low = Math.min(low, THREE.MathUtils.radToDeg(Math.atan2(v.y, z)));
      }
    }
    // what stays in the garage comes off for a ride, and goes back on
    const parked = added.filter((m) => m.userData.park);
    kit.park(false);
    if (parked.some((m) => m.visible)) fail(`${item.id}: still there in ride mode`);
    kit.park(true);
    if (parked.some((m) => !m.visible) || (item.park && !parked.length)) fail(`${item.id}: not there in the garage`);
    if (low < 52) fail(`${item.id}: touches the road at ${low.toFixed(1)} degrees of lean`);
    console.log(`${item.id.padEnd(9)} ${String(added.length).padStart(2)} meshes  ${ms.toFixed(0).padStart(4)} ms  clears a lean of ${low.toFixed(0)}`);
    kit.set([]);
    if (state(bike) !== stock) fail(`${item.id}: the stock bike is not the same afterwards`);
  }
  for (const [id, s] of Object.entries(SETS)) {
    kit.set(s.on, { color: s.color, wheel: s.wheel });
    const has = s.on.filter((q) => ITEMS.some((o) => o.id === q)).length;
    if (kit.on.size !== has || (kind === 'zx6r' && has < s.on.length)) fail(`set ${id}: ${kit.on.size} parts of ${s.on.length}`);
    kit.steer(0.4);
    kit.steer(0);
  }
  kit.set([], { wheel: 'stock' });
  if (state(bike) !== stock) fail('the stock bike is not the same after the sets');
  kit.set(['no-such-part', 'tail'], { color: 'no-such-colour' });
  if (kit.on.has('no-such-part')) fail('an unknown part is accepted');
  console.log(`${ITEMS.length} accessories, ${triangles.toFixed(0)} triangles`);
}
console.log(bad ? `${bad} problems` : 'accessories OK');
process.exit(bad ? 1 : 0);
