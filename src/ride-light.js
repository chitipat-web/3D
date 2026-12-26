// The bike as it is drawn while riding. The studio model is made to be looked
// at from a hand's width away: close to a million triangles with the rider, in
// some three hundred meshes, and all of it again for the shadow. From a few
// metres behind most of that cannot be seen, so ride mode draws a copy with
// flat and gently curved surfaces in fewer triangles, everything of one
// material that moves together in one mesh, and one plain mesh for the shadow.
// The materials are shared, so liveries and colours show at once.
import * as THREE from 'three';
import { MeshoptSimplifier as Mo } from './vendor/meshopt_simplifier.js';
import { isNookish, nookish, onlyNookish } from './nooks.js';
import { shell } from './ride-lean.js';

const HIDDEN = 30; // layers: the full meshes meanwhile,
const SHADOW = 9; // and the shapes that only cast shadows
const NEAR = 0.85; // metres from the rider's eyes: seen close up from there
const AFAR = 0.0015; // metres that the shape may be off where that is less than a pixel
const EYES = new THREE.Vector3(-0.1, 1.24, 0);
const tmp = new THREE.Vector3();
const nm = new THREE.Matrix3();

// Corners that are the same in every array become one. arrays: [data, size,
// step], values closer than half a step count as equal.
export function weld(count, index, arrays) {
  const size = 1 << Math.ceil(Math.log2(count * 1.5 + 8));
  const table = new Int32Array(size).fill(-1);
  const wide = arrays.reduce((s, [, n]) => s + n, 0);
  const key = new Int32Array(count * wide);
  let w = 0;
  for (const [a, n, step] of arrays) {
    for (let i = 0; i < count; i++) for (let k = 0; k < n; k++) key[i * wide + w + k] = Math.round(a[i * n + k] / step);
    w += n;
  }
  const map = new Int32Array(count).fill(-1);
  const keep = [];
  const out = new Uint32Array(index.length);
  for (let q = 0; q < index.length; q++) {
    const i = index[q];
    if (map[i] < 0) {
      let h = 0;
      for (let k = 0; k < wide; k++) h = Math.imul(h ^ key[i * wide + k], 0x9e3779b1) ^ (h >>> 15);
      h = (h ^ (h >>> 13)) & (size - 1);
      find: for (; ; h = (h + 1) & (size - 1)) {
        const j = table[h];
        if (j < 0) {
          table[h] = i;
          map[i] = keep.length;
          keep.push(i);
          break;
        }
        for (let k = 0; k < wide; k++) if (key[i * wide + k] !== key[j * wide + k]) continue find;
        map[i] = map[j];
        break;
      }
    }
    out[q] = map[i];
  }
  return { index: out, keep };
}
export const pick = (a, n, keep) => {
  const out = new Float32Array(keep.length * n);
  keep.forEach((i, j) => { for (let k = 0; k < n; k++) out[j * n + k] = a[i * n + k]; });
  return out;
};
const plain = (a) => (a.isInterleavedBufferAttribute || a.normalized ? Float32Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize)) : a.array);

// Normals for faces that keep their edges: corners that meet at less than
// `angle` share one.
function crease(pos, index, angle = 0.5) {
  const n = index.length / 3;
  const face = new Float32Array(index.length);
  const at = Array.from({ length: pos.length / 3 }, () => []);
  for (let f = 0; f < n; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => index[f * 3 + k] * 3);
    const [ux, uy, uz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const [vx, vy, vz] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    face[f * 3] = uy * vz - uz * vy;
    face[f * 3 + 1] = uz * vx - ux * vz;
    face[f * 3 + 2] = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) at[index[f * 3 + k]].push(f);
  }
  const len = Float32Array.from({ length: n }, (_, f) => Math.hypot(face[f * 3], face[f * 3 + 1], face[f * 3 + 2]) || 1e-20);
  const least = Math.cos(angle);
  const P = new Float32Array(index.length * 3);
  const N = new Float32Array(index.length * 3);
  for (let q = 0; q < index.length; q++) {
    const f = Math.floor(q / 3);
    const v = index[q];
    let [x, y, z] = [0, 0, 0];
    for (const g of at[v]) {
      const d = (face[f * 3] * face[g * 3] + face[f * 3 + 1] * face[g * 3 + 1] + face[f * 3 + 2] * face[g * 3 + 2]) / (len[f] * len[g]);
      if (d < least && len[f] > 1e-14) continue; // three corners in a line: as the faces around them
      x += face[g * 3];
      y += face[g * 3 + 1];
      z += face[g * 3 + 2];
    }
    const l = Math.hypot(x, y, z) || 1;
    P.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], q * 3);
    N.set([x / l, y / l, z / l], q * 3);
  }
  const w = weld(index.length, Uint32Array.from({ length: index.length }, (_, i) => i), [[P, 3, 1e-5], [N, 3, 0.01]]);
  return { position: pick(P, 3, w.keep), normal: pick(N, 3, w.keep), index: w.index };
}

const SIZES = { position: 3, normal: 3, uv: 2, color: 3, surf: 2, skinIndex: 4, skinWeight: 4, nook: 4 };
const STEPS = { position: 1e-5, normal: 0.004, uv: 2e-5, color: 0.004, skinIndex: 1, skinWeight: 0.004 };

// The triangles of one mesh, or of one of its material groups, within `error`
// metres of the real surface. want: the attributes its material needs.
function thin(geometry, group, want, error) {
  const { position } = geometry.attributes;
  const all = geometry.index ? geometry.index.array : Uint32Array.from({ length: position.count }, (_, i) => i);
  const from = group ? group.start : 0;
  const list = Uint32Array.from(all.subarray(from, group ? Math.min(all.length, from + group.count) : all.length));
  const names = ['position', 'normal', ...want].filter((k) => geometry.attributes[k]);
  const raw = Object.fromEntries(names.map((k) => [k, plain(geometry.attributes[k])]));
  const w = weld(position.count, list, names.map((k) => [raw[k], SIZES[k], STEPS[k]]));
  const got = Object.fromEntries(names.map((k) => [k, pick(raw[k], SIZES[k], w.keep)]));
  got.index = w.index;
  // the shade in the nooks goes with the corners that are kept
  const { nook } = geometry.attributes;
  if (nook) got.nook = pick(nook.array, 4, w.keep);
  if (!Mo.supported || !error || w.index.length < 90) return got;
  const n = w.keep.length;
  // a unit of these counts as a shift of the surface by so many metres
  const extra = [['normal', 0.004], ['uv', 0.4], ['color', 0.02]].filter(([k]) => got[k]);
  const wide = extra.reduce((s, [k]) => s + SIZES[k], 0);
  const attr = new Float32Array(n * wide);
  const weights = [];
  let at = 0;
  for (const [k, by] of extra) {
    for (let i = 0; i < n; i++) for (let q = 0; q < SIZES[k]; q++) attr[i * wide + at + q] = got[k][i * SIZES[k] + q];
    at += SIZES[k];
    for (let q = 0; q < SIZES[k]; q++) weights.push(by);
  }
  const [index] = Mo.simplifyWithAttributes(w.index, got.position, 3, attr, wide, weights, null, 0, error, ['ErrorAbsolute']);
  // castings and drilled discs are all edges, which stay put above: join the
  // corners, simplify the shape alone and work out where its edges are
  if (index.length > w.index.length * 0.4 && names.length === 2) {
    const solid = weld(n, w.index, [[got.position, 3, 2e-5]]);
    const p = pick(got.position, 3, solid.keep);
    const [ix] = Mo.simplify(solid.index, p, 3, 0, error * 0.7, ['ErrorAbsolute']);
    if (ix.length < index.length * 0.8) return lend(crease(p, ix), got);
  }
  const used = weld(n, index, [[Float32Array.from({ length: n }, (_, i) => i), 1, 1]]);
  for (const k of nook ? [...names, 'nook'] : names) got[k] = pick(got[k], SIZES[k], used.keep);
  got.index = used.index;
  return got;
}

// Corners made anew take the shade of the one that was in the same place and
// faced most like them.
function lend(g, from) {
  if (!from.nook) return g;
  const key = (a, i) => `${Math.round(a[i * 3] * 5e4)} ${Math.round(a[i * 3 + 1] * 5e4)} ${Math.round(a[i * 3 + 2] * 5e4)}`;
  const at = new Map();
  for (let i = 0; i < from.position.length / 3; i++) {
    const k = key(from.position, i);
    if (at.has(k)) at.get(k).push(i);
    else at.set(k, [i]);
  }
  const n = g.position.length / 3;
  g.nook = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let best = -1;
    let most = -2;
    for (const j of at.get(key(g.position, i)) || []) {
      const d = g.normal[i * 3] * from.normal[j * 3] + g.normal[i * 3 + 1] * from.normal[j * 3 + 1] + g.normal[i * 3 + 2] * from.normal[j * 3 + 2];
      if (d > most) [best, most] = [j, d];
    }
    if (best >= 0) for (let k = 0; k < 4; k++) g.nook[i * 4 + k] = from.nook[best * 4 + k];
  }
  return g;
}

// A shape that is already joined up, with flat parts in fewer triangles.
export const ready = async () => {
  try {
    await Mo.ready;
  } catch {
    Mo.supported = false; // no WebAssembly here: joined, but not simplified
  }
};
export function shave(g, error) {
  if (!Mo.supported) return g;
  const n = g.attributes.position.count;
  const [ix] = Mo.simplifyWithAttributes(Uint32Array.from(g.index.array), g.attributes.position.array, 3, g.attributes.normal.array, 3, [0.006, 0.006, 0.006], null, 0, error, ['ErrorAbsolute']);
  const used = weld(n, ix, [[Float32Array.from({ length: n }, (_, i) => i), 1, 1]]);
  for (const [k, a] of Object.entries(g.attributes)) g.setAttribute(k, new THREE.BufferAttribute(k === 'skinIndex' ? Uint16Array.from(pick(a.array, a.itemSize, used.keep)) : pick(a.array, a.itemSize, used.keep), a.itemSize));
  g.setIndex(new THREE.BufferAttribute(used.keep.length < 65536 ? Uint16Array.from(used.index) : used.index, 1));
  return g;
}

// The same corners in fewer triangles, for whoever looks from some metres away.
function sketch(g) {
  const { position, normal, uv, color } = g.attributes;
  if (!Mo.supported || g.index.count < 600) return null;
  const n = position.count;
  const extra = [[normal, 0.009], [uv, 0.4], [color, 0.03]].filter(([a]) => a);
  const wide = extra.reduce((s, [a]) => s + a.itemSize, 0);
  const attr = new Float32Array(n * wide);
  const weights = [];
  for (const [a, by] of extra) {
    const [k, at] = [a.itemSize, weights.length];
    for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) attr[i * wide + at + q] = a.array[i * k + q];
    for (let q = 0; q < k; q++) weights.push(by);
  }
  const [ix] = Mo.simplifyWithAttributes(Uint32Array.from(g.index.array), position.array, 3, attr, wide, weights, null, 0, AFAR, ['ErrorAbsolute']);
  if (ix.length > g.index.count * 0.85) return null;
  const s = shell(g);
  s.setIndex(new THREE.BufferAttribute(g.index.array.constructor.from(ix), 1));
  return s;
}

// Several of those in one geometry, each placed by its own matrix.
function join(parts, names) {
  const verts = parts.reduce((s, { g }) => s + g.position.length / 3, 0);
  const index = new (verts < 65536 ? Uint16Array : Uint32Array)(parts.reduce((s, { g }) => s + g.index.length, 0));
  const data = Object.fromEntries(names.map((k) => [k, k === 'skinIndex' ? new Uint16Array(verts * 4) : k === 'nook' ? new Int8Array(verts * 4) : new Float32Array(verts * SIZES[k])]));
  let v = 0;
  let q = 0;
  for (const { g, matrix, bone } of parts) {
    const n = g.position.length / 3;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < n; i++) {
      tmp.fromArray(g.position, i * 3).applyMatrix4(matrix).toArray(data.position, (v + i) * 3);
      if (data.normal) tmp.fromArray(g.normal, i * 3).applyMatrix3(nm).normalize().toArray(data.normal, (v + i) * 3);
      if (data.nook && g.nook) {
        tmp.fromArray(g.nook, i * 4).applyMatrix3(nm).round().toArray(data.nook, (v + i) * 4);
        data.nook[(v + i) * 4 + 3] = g.nook[i * 4 + 3];
      }
    }
    for (const k of names) {
      if (k === 'position' || k === 'normal' || k === 'nook') continue;
      if (g[k]) data[k].set(g[k], v * SIZES[k]);
      else if (k === 'color') data[k].fill(1, v * 3, (v + n) * 3);
      else if (k === 'skinIndex') for (let i = 0; i < n; i++) data[k][(v + i) * 4] = bone;
      else if (k === 'skinWeight') for (let i = 0; i < n; i++) data[k][(v + i) * 4] = 1;
    }
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < g.index.length; i += 3) {
      index[q++] = v + g.index[i];
      index[q++] = v + g.index[i + (flip ? 2 : 1)];
      index[q++] = v + g.index[i + (flip ? 1 : 2)];
    }
    v += n;
  }
  const out = new THREE.BufferGeometry();
  for (const k of names) out.setAttribute(k, new THREE.BufferAttribute(data[k], SIZES[k], k === 'nook'));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

const MAPS = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'clearcoatNormalMap'];
export const wants = (m) => [...(MAPS.some((k) => m[k]) || m.userData.uv ? ['uv'] : []), ...(m.vertexColors ? ['color'] : [])];
const plainProgram = (m) => !Object.hasOwn(m, 'onBeforeCompile') || onlyNookish(m) || m.userData.plain;

// Plain metal, plastic and rubber differ only in colour, roughness and
// metalness: with those written into the corners they can all be one mesh.
const isPlain = (m) => m.type === 'MeshStandardMaterial' && !m.transparent && !m.polygonOffset && !m.flatShading && !m.alphaTest && m.visible && !MAPS.some((k) => m[k]) && !(m.emissive.getHex() && m.emissiveIntensity) && plainProgram(m);
function palette(side, envMapIntensity, nooks) {
  const m = new THREE.MeshStandardMaterial({ name: 'palette', vertexColors: true, side, envMapIntensity });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute vec2 surf;\nvarying vec2 vSurf;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;')}`;
    sh.fragmentShader = `varying vec2 vSurf;\n${sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')}`;
  };
  m.customProgramCacheKey = () => 'palette';
  return nooks ? nookish(m) : m;
}
function dye(g, { color, roughness, metalness }) {
  const n = g.position.length / 3;
  const c = new Float32Array(n * 3);
  const surf = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    c[i * 3] = color.r * (g.color ? g.color[i * 3] : 1);
    c[i * 3 + 1] = color.g * (g.color ? g.color[i * 3 + 1] : 1);
    c[i * 3 + 2] = color.b * (g.color ? g.color[i * 3 + 2] : 1);
    surf[i * 2] = roughness;
    surf[i * 2 + 1] = metalness;
  }
  return { ...g, color: c, surf };
}

export class LightBike {
  constructor() {
    this.cache = new WeakMap(); // geometry -> its lighter versions
    this.meshes = []; // in place while riding
    this.far = new Map(); // those of them that have fewer triangles from afar -> [near, far]
    this.afar = false;
    this.full = [];
    this.sheets = [];
    this.palettes = new Map();
    this.caster = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); // the rider's own: it bends
  }

  #thin(geometry, group, want, error) {
    let kinds = this.cache.get(geometry);
    if (!kinds) this.cache.set(geometry, (kinds = new Map()));
    const key = [group ? group.start : '', want, error].join();
    if (geometry.attributes.nook && kinds.nook !== geometry.attributes.nook.version) {
      kinds.clear(); // the shade is another one now
      kinds.nook = geometry.attributes.nook.version;
    }
    if (!kinds.has(key)) kinds.set(key, thin(geometry, group, want, error));
    return kinds.get(key);
  }

  // The same for others who draw parts of the bike (src/rival.js).
  lighter(geometry, group, want) {
    return this.#thin(geometry, group, want, 0.0006);
  }

  // Puts the lighter copy in place of what shows now. The bike must be in the
  // ride rig with everything at rest.
  // frames: part -> what its copy moves with; anything else moves with `bike`.
  // alone: parts that are switched on and off by themselves; skip: left as is;
  // keep: materials that change during the ride.
  async show({ bike, rider, frames, alone, skip, keep, tiny, tell = () => {} }) {
    await ready();
    this.hide();
    bike.updateWorldMatrix(true, true);
    const eyes = EYES.clone().applyMatrix4(bike.matrixWorld);
    const list = [];
    const walk = (o, frame, inside) => {
      if (skip.has(o) || (!o.visible && !alone.has(o))) return;
      frame = frames.get(o) || frame;
      inside ||= o === rider.group;
      if (o.isMesh) list.push([o, frame, inside]);
      for (const c of o.children) walk(c, frame, inside);
    };
    const shown = rider.group.visible;
    rider.group.visible = true; // can be switched on during the ride
    walk(bike, bike, false);
    rider.group.visible = shown;

    const sets = new Map(); // what ends up in one mesh
    const shades = new Map(); // frame -> what casts its shadow
    let pause = performance.now();
    for (let i = 0; i < list.length; i++) {
      const [o, frame, inside] = list[i];
      if (performance.now() - pause > 40) {
        tell(i / list.length);
        await new Promise((r) => setTimeout(r));
        pause = performance.now();
      }
      const { geometry } = o;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const d = tmp.copy(geometry.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(eyes) - geometry.boundingSphere.radius;
      const error = d < NEAR - 0.5 ? 0.0003 : 0.0006;
      const at = inside ? rider.bones.indexOf(o.parent) : -1;
      const bone = Math.max(0, at);
      const matrix = new THREE.Matrix4();
      if (!inside) matrix.copy(frame.matrixWorld).invert().multiply(o.matrixWorld);
      else if (!o.isSkinnedMesh) {
        o.updateMatrix();
        if (at >= 0) matrix.copy(rider.skeleton.boneInverses[at]).invert();
        matrix.multiply(o.matrix);
      }
      const mats = [o.material].flat();
      const groups = Array.isArray(o.material) ? geometry.groups : [null];
      for (const group of groups) {
        const m = mats[group ? group.materialIndex : 0];
        const want = [...wants(m), ...(o.isSkinnedMesh ? ['skinIndex', 'skinWeight'] : [])];
        const g = this.#thin(geometry, group, want, error);
        if (!g.index.length) continue;
        // a see-through sheet with two sides would be drawn twice over
        if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) {
          m.forceSinglePass = true;
          this.sheets.push(m);
        }
        const own = alone.has(o);
        const to = own ? o : frame;
        let look = m;
        if (!own && !keep.has(m) && isPlain(m)) {
          const nooks = isNookish(m);
          const kind = `${m.side} ${m.envMapIntensity} ${inside} ${nooks}`; // each material for one kind of mesh, or three.js looks up its program again for every one
          if (!this.palettes.has(kind)) this.palettes.set(kind, palette(m.side, m.envMapIntensity, nooks));
          look = this.palettes.get(kind);
        }
        const key = [inside ? 'rider' : to.uuid, look.uuid, o.renderOrder, o.receiveShadow].join();
        if (!sets.has(key)) sets.set(key, { frame: to, inside, material: look, order: o.renderOrder, receive: o.receiveShadow, parts: [] });
        sets.get(key).parts.push({ g: look === m ? g : dye(g, m), matrix: own ? new THREE.Matrix4() : matrix, bone });
      }
      if (o.castShadow && !tiny.has(o)) {
        const g = this.#thin(geometry, null, o.isSkinnedMesh ? ['skinIndex', 'skinWeight'] : [], 0.0035);
        const f = inside ? rider.group : frame;
        if (!shades.has(f)) shades.set(f, { inside, parts: [] });
        shades.get(f).parts.push({ g, matrix, bone });
      }
      this.full.push([o, o.layers.mask]);
    }

    const put = (geometry, material, frame, inside) => {
      let m;
      if (inside) {
        m = new THREE.SkinnedMesh(geometry, material);
        m.bind(rider.skeleton, new THREE.Matrix4());
        m.frustumCulled = false;
        rider.group.add(m);
      } else frame.add((m = new THREE.Mesh(geometry, material)));
      this.meshes.push(m);
      return m;
    };
    for (const { frame, inside, material, order, receive, parts } of sets.values()) {
      const names = ['position', 'normal', ...wants(material), ...(material.name === 'palette' ? ['surf'] : []), ...(isNookish(material) ? ['nook'] : []), ...(inside ? ['skinIndex', 'skinWeight'] : [])];
      const m = put(join(parts, names), material, frame, inside);
      m.name = 'Light';
      m.renderOrder = order;
      m.receiveShadow = receive;
      const far = m.material.clearcoat > 0.5 ? null : sketch(m.geometry); // what shines shows the sky's shape too
      if (far) this.far.set(m, [m.geometry, far]);
      if (performance.now() - pause > 40) {
        tell(1);
        await new Promise((r) => setTimeout(r));
        pause = performance.now();
      }
    }
    for (const [frame, { inside, parts }] of shades) {
      const m = put(join(parts, ['position', ...(inside ? ['skinIndex', 'skinWeight'] : [])]), this.caster, frame, inside);
      m.name = 'LightShadow';
      m.castShadow = true;
      if (inside) m.customDepthMaterial = this.deep;
      m.layers.set(SHADOW);
    }
    // the full ones, off the graphics card until they are drawn again
    for (const [o] of this.full) {
      o.layers.set(HIDDEN);
      o.geometry.dispose();
    }
    tell(1);
  }

  // Before a picture of so many pixels in height from here: is it far enough away
  // for the fewer triangles? No camera: yes, whatever this picture is, it is small.
  from(camera, pixels, middle) {
    let afar = true;
    if (camera) {
      const d = Math.max(0.1, tmp.setFromMatrixPosition(camera.matrixWorld).distanceTo(middle) - 1.1);
      afar = ((pixels * camera.projectionMatrix.elements[5]) / 2 / d) * AFAR < 0.85;
    }
    if (afar === this.afar) return;
    this.afar = afar;
    for (const [m, two] of this.far) m.geometry = two[+afar];
  }

  // back to the full bike
  hide() {
    for (const [, two] of this.far) for (const g of two) g.dispose();
    this.far.clear();
    this.afar = false;
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    for (const [o, mask] of this.full) o.layers.mask = mask;
    for (const m of this.sheets) m.forceSinglePass = false;
    this.meshes = [];
    this.full = [];
    this.sheets = [];
  }

  // The camera sees the shapes that cast shadows only while the shadow is drawn.
  static hook(renderer) {
    const { shadowMap } = renderer;
    if (shadowMap.light) return;
    shadowMap.light = true;
    const { render } = shadowMap;
    shadowMap.render = (lights, scene, camera) => {
      const { mask } = camera.layers;
      camera.layers.enable(SHADOW);
      render.call(shadowMap, lights, scene, camera);
      camera.layers.mask = mask;
    };
  }
}
