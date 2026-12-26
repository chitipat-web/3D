// From afar most of a stand, of a garage full of tools or of the old banking is
// smaller than a pixel, and still each of its triangles costs the graphics card
// about as much as a large one. So what stands still has its shape in several
// grades, each with fewer triangles than the one before, and shows the coarsest
// of which nothing can be seen.
import * as THREE from 'three';
import { MeshoptSimplifier as Mo } from './vendor/meshopt_simplifier.js';
import { shell } from './ride-lean.js';
import { pick, weld } from './ride-light.js';

const OFF = [0.03, 0.09, 0.27]; // metres that a shape may be off, by grade
const SEEN = 0.45; // of a pixel: as much as that nobody sees
const LEAST = 700; // triangles; fewer are not worth it
const WIDE = 500; // metres; what is wider is never far away
const STEPS = { position: 1e-3, normal: 0.01, uv: 1e-3, color: 0.004 };
const WEIGHTS = { normal: (e) => e * 1.2, color: (e) => e * 6, uv: () => 3 }; // so many metres is a difference of 1 as bad as

function grades(g) {
  const names = Object.keys(g.attributes);
  if (names.some((k) => !STEPS[k]) || g.groups.length > 1) return null;
  const { count } = g.attributes.position;
  const plain = (a) => (a.normalized ? Float32Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize)) : a.array);
  const raw = Object.fromEntries(names.map((k) => [k, plain(g.attributes[k])]));
  const wide = Object.fromEntries(names.map((k) => [k, g.attributes[k].itemSize]));
  const w = weld(count, g.index ? g.index.array : Uint32Array.from({ length: count }, (_, i) => i), names.map((k) => [raw[k], wide[k], STEPS[k]]));
  // the same shape with every corner once
  const own = new THREE.BufferGeometry();
  for (const k of names) {
    const a = g.attributes[k];
    const all = new a.array.constructor(w.keep.length * wide[k]);
    w.keep.forEach((i, j) => { for (let q = 0; q < wide[k]; q++) all[j * wide[k] + q] = a.array[i * wide[k] + q]; });
    own.setAttribute(k, new THREE.BufferAttribute(all, wide[k], a.normalized));
  }
  const Index = w.keep.length < 65536 ? Uint16Array : Uint32Array;
  own.setIndex(new THREE.BufferAttribute(Index.from(w.index), 1));
  own.boundingSphere = g.boundingSphere;
  own.boundingBox = g.boundingBox;
  const extra = names.filter((k) => k !== 'position');
  const n = w.keep.length;
  const at = Object.fromEntries(names.map((k) => [k, pick(raw[k], wide[k], w.keep)]));
  const size = extra.reduce((s, k) => s + wide[k], 0);
  const attr = new Float32Array(n * size);
  let from = 0;
  for (const k of extra) {
    for (let i = 0; i < n; i++) for (let q = 0; q < wide[k]; q++) attr[i * size + from + q] = at[k][i * wide[k] + q];
    from += wide[k];
  }
  const all = [own];
  let last = w.index;
  for (const e of OFF) {
    const [ix] = Mo.simplifyWithAttributes(last, at.position, 3, attr, size, extra.flatMap((k) => Array(wide[k]).fill(WEIGHTS[k](e))), null, 0, e, ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (!ix.length || ix.length > last.length * 0.85) { // not worth it
      all.push(all.at(-1));
      continue;
    }
    last = ix;
    const s = shell(own);
    s.setIndex(new THREE.BufferAttribute(Index.from(last), 1));
    all.push(s);
  }
  return all;
}

// Gives a function that picks the grade for everything: at: where the camera is;
// zoom: pixels for a metre that is one metre away from it
export function coarse(world) {
  if (!Mo.supported) return () => {};
  const list = [];
  const all = [];
  world.traverse((o) => o.isMesh && all.push(o));
  for (const o of all) {
    const g = o.geometry;
    const m = o.material;
    if (o.isInstancedMesh || g.isInstancedBufferGeometry || o.userData.cards || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.alphaTest) continue;
    if (Object.hasOwn(o, 'onBeforeRender') || (g.index ?? g.attributes.position).count / 3 < LEAST) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.radius > WIDE) continue;
    const of = grades(g);
    if (!of) continue;
    g.dispose();
    o.geometry = of[0];
    list.push({ o, of, ball: g.boundingSphere.clone().applyMatrix4(o.matrixWorld) });
  }
  return (at, zoom) => {
    for (const { o, of, ball } of list) {
      const off = (SEEN * Math.max(0, at.distanceTo(ball.center) - ball.radius)) / zoom;
      let k = 0;
      while (k < OFF.length && OFF[k] < off) k++;
      o.geometry = of[k];
    }
  };
}
