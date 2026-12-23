// Fewer triangles for the exported files: collapses edges of the sculpted
// surfaces where that moves the surface and its normals by next to nothing.
// The web viewer keeps the full meshes.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from '../node_modules/meshoptimizer/meshopt_simplifier.js';

const LIFT = 0.0005;

export async function slimDown(root, { error = 0.0001, normalWeight = 0.2, uvWeight = 1 } = {}) {
  await MeshoptSimplifier.ready;
  let before = 0;
  let after = 0;
  const done = new Set();
  root.traverse((o) => {
    if (!o.isMesh || done.has(o.geometry)) return;
    let g = o.geometry;
    before += (g.index ? g.index.count : g.attributes.position.count) / 3;
    // share the vertices of neighbouring triangles
    if (g.groups.length < 2) o.geometry = g = mergeVertices(new THREE.BufferGeometry().copy(g), 1e-6);
    done.add(g);
    const p = g.attributes.position;
    // stickers lie on their panel with a polygon offset, which the file formats
    // do not have: lift them half a millimetre instead and leave them whole
    const sticker = !Array.isArray(o.material) && o.material.polygonOffset;
    if (sticker) for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + g.attributes.normal.getX(i) * LIFT, p.getY(i) + g.attributes.normal.getY(i) * LIFT, p.getZ(i) + g.attributes.normal.getZ(i) * LIFT);
    if (sticker || g.groups.length > 1 || g.index.count < 300) {
      after += (g.index ? g.index.count : p.count) / 3;
      return;
    }
    const idx = new Uint32Array(g.index.array);
    const attr = new Float32Array(p.count * 5);
    for (let i = 0; i < p.count; i++) {
      attr.set([g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)], i * 5);
      if (g.attributes.uv) attr.set([g.attributes.uv.getX(i), g.attributes.uv.getY(i)], i * 5 + 3);
    }
    // the weights are lengths in metres: how far a unit change of the
    // attribute counts as a shift of the surface
    const pos = new Float32Array(p.array);
    const [res] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [normalWeight, normalWeight, normalWeight, uvWeight, uvWeight], null, 0, error, ['ErrorAbsolute']);
    after += res.length / 3;
    // drop the unused vertices
    const map = new Map();
    const order = [];
    const out = Uint32Array.from(res, (v) => {
      if (!map.has(v)) {
        map.set(v, order.length);
        order.push(v);
      }
      return map.get(v);
    });
    for (const [k, a] of Object.entries(g.attributes)) {
      const n = a.itemSize;
      const v = new Float32Array(order.length * n);
      order.forEach((i, j) => { for (let d = 0; d < n; d++) v[j * n + d] = a.array[i * n + d]; });
      g.setAttribute(k, new THREE.BufferAttribute(v, n));
    }
    g.setIndex(new THREE.BufferAttribute(order.length < 65536 ? new Uint16Array(out) : out, 1));
  });
  return { before: Math.round(before), after: Math.round(after) };
}
