// Building blocks for the circuit: strips that follow the road, and materials.
import * as THREE from 'three';
import { grounded, outdoors } from './ride-air.js';
import { ROAD_TILE, grit } from './ride-textures.js';
import { inParts, shell } from './ride-lean.js';

// Strip along the track. rows: across it, [offset, height above the ground, u,
// colour], or a function of the sample index that gives them. Colour, if any,
// is a grey, [r, g, b] or [r, g, b, alpha]. v runs along the road, one unit per
// `tile` metres. line: offsets count from the racing line. ground(i, off):
// height of what it lies on, the built road and run-off if left out.
export function ribbon(track, rows, { from = 0, to = track.n, tile = ROAD_TILE, every = 1, line = false, ground = (i, d) => track.height(i, d) } = {}) {
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const across = typeof rows === 'function' ? rows : () => rows;
  const w = across(from).length;
  let k = 0;
  // whole number of tiles round the lap
  const per = to - from === track.n ? track.length / Math.round(track.length / tile) : tile;
  for (let i = from; ; i = Math.min(to, i + every)) {
    for (const [off, y, u, c] of across(i)) {
      const d = off + (line ? track.lineOff[track.at(i)] : 0);
      const [x, z] = track.point(i, d);
      pos.push(x, y + ground(i, d), z);
      uv.push(u, (i * track.step) / per);
      if (c !== undefined) col.push(...(Array.isArray(c) ? c : [c, c, c]));
    }
    if (k) for (let j = 0; j < w - 1; j++) {
      const a = (k - 1) * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
    k++;
    if (i === to) break;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, col.length / (k * w)));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// the same rows on the other side of the road, still facing up
export const mirrored = (side, rows) => (side > 0 ? rows : rows.map(([d, ...q]) => [-d, ...q]).reverse());

// Changes to the way a material is drawn, one after the other. Each has a name.
export function edit(m, name, f) {
  const list = (m.edits ??= []);
  if (list.some(([k]) => k === name)) return m;
  list.push([name, f]);
  m.onBeforeCompile = (h) => list.forEach(([, q]) => q(h));
  m.customProgramCacheKey = () => list.map(([k]) => k).join();
  return m;
}
export function std(o) {
  const m = outdoors(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.75, ...o }));
  if (m.roughness > 0.5334 && !m.roughnessMap) m.defines.DULL = ''; // all over: see ROUND in ride-air.js
  return m;
}
// for what lies on the ground: lifted a little towards the eye, so that paint
// does not flicker on the road
export const offset = (m, f, u) => Object.assign(m.isMeshStandardMaterial ? grounded(m) : m, { polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: u });

export const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// one colour all over, for parts merged into one mesh with vertexColors
export function tinted(g, col) {
  const c = new THREE.Color(col);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
// Box with rounded edges, like something inflated. Its bottom is left out.
export function pillow(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.attributes.position;
  const nm = g.attributes.normal;
  const v = new THREE.Vector3();
  const flat = (a, s) => (Math.abs(a) > s * 0.4 ? Math.sign(a) : 0); // on that face
  for (let i = 0; i < p.count; i++) {
    const at = [[p.getX(i), w], [p.getY(i), h], [p.getZ(i), d]];
    // the outer rows sit on the corner of the rounding, the inner ones where it starts
    v.set(...at.map(([a, s]) => flat(a, s)));
    nm.setXYZ(i, ...v.clone().normalize().toArray());
    const k = v.length() > 0 ? r / v.length() : 0;
    p.setXYZ(i, ...at.map(([a, s], q) => { const e = v.getComponent(q); return e ? e * (s / 2 - r + k) : Math.sign(a) * (s / 2 - r); }));
  }
  g.setIndex(Array.from(g.index.array).slice(0, 162).concat(Array.from(g.index.array).slice(216)));
  return g;
}

// Under a roof: no sun, and the lamps on the ceiling in place of most of the sky.
export const indoors = (m) => edit(m, 'indoors', (h) => {
  h.fragmentShader = h.fragmentShader
    .replace('#include <map_fragment>', 'airLit = 0.0;\n#include <map_fragment>')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 0.3 + diffuseColor.rgb * vec3( 0.115, 0.12, 0.125 );\nreflectedLight.indirectSpecular *= 0.25;');
});
// Cards of leaves and grass are lit as the ground under them is, from whichever
// side they are seen.
export const upright = (m) => edit(m, 'upright', (h) => {
  h.fragmentShader = h.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
});
// Grass, gravel and the like do not mirror the sky: leaves that sum out, which
// is a good part of the work for half the picture.
export const matte = (m) => edit(m, 'matte', (h) => {
  h.fragmentShader = h.fragmentShader.replace('#include <lights_fragment_maps>', `
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
      iblIrradiance += getIBLIrradiance( geometryNormal );
    #endif`);
});
// Sheets that are mostly empty (between people, blades of grass, the wires of a
// net, beside the rubber on the road): where there is nothing, nothing more is
// worked out. What comes after that must not ask how much anything differs from
// one pixel to the next, since the next may have stopped. In the app's own shaders
// 'discard' alone goes on to the end: tools/metal-shaders.mjs looks for SPARSE.
export const sparse = (m) => {
  m.defines.SPARSE = '';
  return edit(m, 'sparse', (h) => {
    if (m.transparent) h.fragmentShader = h.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif ( diffuseColor.a < 0.004 ) { gl_FragColor = vec4( 0.0 ); return; }');
    h.fragmentShader = h.fragmentShader.replace('#include <lights_physical_fragment>', () => {
      const text = THREE.ShaderChunk.lights_physical_fragment;
      const flat = text.replace(/vec3 dxy = [^;]*;/, 'vec3 dxy = vec3( 0.0 );'); // each lies flat
      if (flat === text) throw new Error('three.js has changed: dxy');
      return flat;
    });
  });
};
// the colour of a picture as a whole, as the shader sees it
function average(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data;
  const sum = new THREE.Color(0, 0, 0);
  const one = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) sum.add(one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
  return sum.multiplyScalar(4 / d.length);
}
// The texture at two more sizes on top of itself, so that it neither repeats in
// the distance nor goes flat under the wheels.
export const layered = (m, near = 3.7, far = 0.083) => edit(m, 'layered' + near + far, (h) => {
  h.uniforms.mean = { value: (m.userData.mean ??= average(m.map.image)) };
  h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 mean;').replace('#include <map_fragment>', `
    vec4 c0 = texture2D( map, vMapUv );
    vec3 c1 = texture2D( map, vMapUv.yx * ${near.toFixed(3)} + 0.37 ).rgb;
    vec3 c2 = texture2D( map, mat2( 0.83, 0.56, -0.56, 0.83 ) * vMapUv * ${far.toFixed(3)} + 0.11 ).rgb;
    float away = length( vViewPosition );
    float close = exp( - away * 0.06 );
    diffuseColor.rgb *= mix( mean, c0.rgb, exp( - away * 0.007 ) ) * mix( vec3( 1.0 ), c1 / mean, 0.25 + 0.6 * close ) * mix( vec3( 1.0 ), c2 / mean, 0.75 );`);
});
// Grass lets light through: seen against the sun it glows.
export const glowing = (m, k = 0.2) => edit(m, 'glowing' + k, (h) => {
  h.fragmentShader = h.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    {
      vec3 ray = normalize( ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz );
      float against = max( dot( ray, airSun ), 0.0 );
      reflectedLight.directDiffuse += diffuseColor.rgb * airKey * vec3( 1.0, 0.92, 0.55 ) * airLit * against * against * ${k.toFixed(2)};
    }`).replace('uniform float airFix;', 'uniform float airFix;\nuniform vec3 airKey;');
});
// not equally rough everywhere
export const uneven = (m) => { delete m.defines.DULL; return m; };
// Stones in the tarmac, close up: they catch the light one by one.
export const stony = (m, tile, k = 0.55) => edit(uneven(m), 'stony' + tile + k, (h) => {
  h.uniforms.grit = { value: (stones ??= grit()) };
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D grit;\nvec4 stone;')
    .replace('#include <map_fragment>', `#include <map_fragment>
      stone = texture2D( grit, vAirAt * ${(1 / tile).toFixed(4)} );
      diffuseColor.rgb *= 0.42 + 1.16 * stone.b;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize( normal + ( viewMatrix * vec4( stone.r - 0.5, 0.0, stone.g - 0.5, 0.0 ) ).xyz * ${(2 * k).toFixed(2)} );`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.8 + 0.4 * stone.a;');
});
let stones = null;

// Cuts what runs right round the circuit into squares, so that what is behind
// the camera need not be drawn: small ones where that takes no more commands.
// The small things named in `far` also go out of sight beyond that many metres. area: x and z of two corners of the
// circuit. Returns a function to call with the place of the camera.
export function cut(world, { area: [x0, z0, x1, z1], cells: [nx, nz] = [3, 3], far = {}, least = 5000 }) {
  const cells = [];
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const part = (k, n) => Math.min(n - 1, Math.max(0, Math.floor(k * n)));
  const cell = (x, z, k = 1) => part((x - x0) / (x1 - x0), nx * k) * nz * k + part((z - z0) / (z1 - z0), nz * k);
  const sort = (n, where) => {
    const map = new Map();
    for (let i = 0; i < n; i++) {
      const k = where(i);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
    return [...map].sort(([a], [b]) => a - b).map(([, list]) => list);
  };
  const swap = (o, list) => {
    for (const q of list) {
      Object.assign(q, { name: o.name, receiveShadow: o.receiveShadow, castShadow: o.castShadow, renderOrder: o.renderOrder, frustumCulled: true });
      Object.assign(q.userData, o.userData);
      o.parent.add(q);
    }
    o.removeFromParent();
  };
  const all = [];
  world.traverse((o) => o.isMesh && all.push(o));
  for (const o of all) {
    const g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const limit = far[o.name];
    if (limit && !o.isInstancedMesh) {
      o.updateWorldMatrix(true, false);
      cells.push([o, g.boundingSphere.clone().applyMatrix4(o.matrixWorld), limit]);
    } else if (o.isInstancedMesh) {
      if (!limit) continue;
      const parts = sort(o.count, (i) => (o.getMatrixAt(i, m), cell(m.elements[12], m.elements[14])));
      swap(o, parts.map((ids) => {
        const q = new THREE.InstancedMesh(shell(g), o.material, ids.length);
        ids.forEach((i, j) => {
          o.getMatrixAt(i, m);
          q.setMatrixAt(j, m);
          if (o.instanceColor) q.setColorAt(j, col.fromArray(o.instanceColor.array, i * 3));
        });
        q.computeBoundingSphere();
        cells.push([q, q.boundingSphere, limit]);
        return q;
      }));
      o.dispose();
    } else if (g.index && g.index.count / 3 >= least && g.boundingSphere.radius > 250 && g.groups.length < 2) {
      const { array } = g.index;
      const p = g.attributes.position;
      const parts = sort(array.length / 3, (i) => {
        c.set(0, 0, 0);
        for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, array[i * 3 + k]));
        return cell(c.x / 3, c.z / 3, 3);
      });
      const index = new array.constructor(array.length);
      let at = 0;
      inParts(o, parts.map((ids) => {
        const start = at;
        const box = new THREE.Box3();
        for (const i of ids) for (let k = 0; k < 3; k++) {
          index[at++] = array[i * 3 + k];
          box.expandByPoint(v.fromBufferAttribute(p, array[i * 3 + k]));
        }
        return { ball: box.getBoundingSphere(new THREE.Sphere()), start, count: at - start };
      }));
      g.setIndex(new THREE.BufferAttribute(index, 1));
    }
  }
  return (at) => {
    for (const [o, ball, limit] of cells) o.visible = at.distanceTo(ball.center) - ball.radius < limit;
  };
}
const col = new THREE.Color();
