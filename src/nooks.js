// Less light gets into the nooks of a motorcycle: behind the fairing, between
// the castings of the engine, inside the rims. For every corner of the model
// this works out from which directions the rest of the bike stands in the way,
// and its materials then take that much off the light and the reflections they
// get from all round.
//
// The graphics card does the counting. The bike is drawn from many sides, for
// the depth alone; for each side every corner, drawn as one dot of a small
// picture, looks up whether it can be seen from there. What is kept for a
// corner is a plane fitted through those answers, hidden(d) = a + g . d for a
// direction d: enough to tell what a reflection to the left loses from one to
// the right. Four bytes a corner, so that riding costs nothing extra.
import * as THREE from 'three';
import { withAround } from './around.js';

const amount = { value: 0 }; // 1: all of it shows, 0: none
const MOST = 100; // the brightest a glint may be: brighter ones flood the picture with their glow
const most = { value: MOST };
const known = new WeakMap(); // materials that show it -> do they have nothing else of their own?
const WIDE = 1024; // corners in one row of the picture

// Lets a material show the shade.
export function nookish(m) {
  if (known.has(m) || !m.isMeshStandardMaterial || m.transparent) return m;
  const own = Object.hasOwn(m, 'onBeforeCompile');
  const before = m.onBeforeCompile;
  const key = own || Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
  known.set(m, !own);
  m.onBeforeCompile = function (sh, renderer) {
    before.call(this, sh, renderer);
    withAround(sh);
    sh.uniforms.uNook = amount;
    sh.uniforms.uMost = most;
    sh.vertexShader = `attribute vec4 nook;\nvarying vec4 vNook;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNook = vec4( normalMatrix * nook.xyz, nook.w ) * 2.0;')}`;
    sh.fragmentShader = `uniform float uNook, uMost;\nvarying vec4 vNook;\nvec3 nookBounce( float open, vec3 c ) { return max( vec3( open ), ( ( open * ( 2.0404 * c - 0.3324 ) + ( 0.6417 - 4.7951 * c ) ) * open + ( 2.7552 * c + 0.6903 ) ) * open ); }\n${sh.fragmentShader.replace('#include <aomap_fragment>', `
      {
        vec3 away = reflect( - normalize( vViewPosition ), normal );
        float dim = 0.86 * uNook * clamp( vNook.w + 0.667 * dot( vNook.xyz, normal ), 0.0, 1.0 );
        float lost = 0.86 * uNook * smoothstep( 0.12, 0.9, vNook.w + dot( vNook.xyz, away ) );
        // light that has been round the corner once has the colour of the part
        vec3 open = nookBounce( 1.0 - dim, diffuseColor.rgb );
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.directDiffuse *= mix( vec3( 1.0 ), open, 0.35 );
        reflectedLight.indirectSpecular *= nookBounce( 1.0 - mix( lost, dim, material.roughness * material.roughness ), material.specularColor );
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= 1.0 - lost;
        #endif
      }
      #include <aomap_fragment>`).replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, vec3( uMost ) );\n#include <opaque_fragment>')}`;
  };
  m.customProgramCacheKey = () => `nook ${key}`;
  return m;
}
export const isNookish = (m) => known.has(m);
// has a material no program of its own besides the shade?
export const onlyNookish = (m) => known.get(m) === true;
export const showNooks = (v) => { amount.value = v; };
export const limitGlints = (v = MOST) => { most.value = v; };

const seen = (o, root) => {
  for (let q = o; q; q = q.parent) {
    if (!q.visible) return false;
    if (q === root) break;
  }
  return true;
};
const solid = (m) => m && !m.transparent && m.depthWrite && m.visible;

export class Nooks {
  // sides: how many directions to look from; size: width of the depth pictures;
  // turning: the parts that spin, which only their own shapes shade; skip: is a
  // part not of the bike (its rider)?
  constructor(renderer, root, { sides = 64, size = 768, turning = [], skip = () => false } = {}) {
    Object.assign(this, { renderer, root, sides, size, turning, skip });
  }

  #each(tell) {
    const walk = (o) => {
      if (this.skip(o)) return;
      if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) tell(o);
      o.children.forEach(walk);
    };
    walk(this.root);
  }

  // Gives every mesh its bytes, all open, and its materials the shade.
  prepare() {
    this.#each((o) => {
      let any = false;
      for (const m of [o.material].flat()) {
        nookish(m);
        any ||= known.has(m);
      }
      if (any && !o.geometry.attributes.nook) o.geometry.setAttribute('nook', new THREE.BufferAttribute(new Int8Array(o.geometry.attributes.position.count * 4), 4, true));
    });
  }

  // one mesh after the other
  *#gather() {
    const { root } = this;
    root.updateWorldMatrix(true, true);
    const home = root.matrixWorld.clone().invert();
    const lists = [[], []]; // what stands still, what spins
    const had = new Set();
    this.#each((o) => {
      if (had.has(o.geometry) || !seen(o, root)) return;
      const mats = [o.material].flat();
      if (!mats.some((m) => solid(m) || known.has(m))) return;
      had.add(o.geometry);
      let spins = 0;
      for (let q = o; q && q !== root; q = q.parent) if (this.turning.includes(q)) spins = 1;
      lists[spins].push({ o, blocks: mats.some(solid) });
    });
    const all = lists.flat();
    const corners = all.reduce((s, { o }) => s + o.geometry.attributes.position.count, 0);
    const faces = all.reduce((s, { o, blocks }) => s + (blocks ? (o.geometry.index || o.geometry.attributes.position).count : 0), 0);
    const pos = new Float32Array(corners * 3);
    const nor = new Float32Array(corners * 3);
    const index = new Uint32Array(faces);
    const p = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const n3 = new THREE.Matrix3();
    let v = 0;
    let q = 0;
    this.parts = [];
    this.ranges = [];
    for (const list of lists) {
      const [v0, q0] = [v, q];
      for (const { o, blocks } of list) {
        const { position, normal } = o.geometry.attributes;
        m.multiplyMatrices(home, o.matrixWorld);
        n3.getNormalMatrix(m);
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position, i).applyMatrix4(m).toArray(pos, (v + i) * 3);
          p.fromBufferAttribute(normal, i).applyMatrix3(n3).normalize().toArray(nor, (v + i) * 3);
        }
        if (blocks) {
          const ix = o.geometry.index;
          for (let i = 0; i < (ix || position).count; i++) index[q++] = v + (ix ? ix.array[i] : i);
        }
        if (o.geometry.attributes.nook) this.parts.push({ g: o.geometry, at: v, turn: new THREE.Matrix3().setFromMatrix4(m).transpose() });
        v += position.count;
        yield;
      }
      this.ranges.push({ v0, v: v - v0, q0, q: q - q0 });
    }
    this.corners = corners;
    const g = (this.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.dots = new THREE.BufferGeometry();
    this.dots.attributes = g.attributes; // the same buffers, one dot a corner
    g.computeBoundingSphere();
  }

  #begin() {
    const { size, corners } = this;
    const { center, radius } = this.geometry.boundingSphere;
    this.radius = radius * 1.01;
    this.tall = Math.ceil(corners / WIDE);
    this.depth = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.sum = new THREE.WebGLRenderTarget(WIDE, this.tall, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.done = new THREE.WebGLRenderTarget(WIDE, this.tall, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    // evenly spread directions, in an order that covers all sides early
    const golden = Math.PI * (3 - Math.sqrt(5));
    this.dirs = Array.from({ length: this.sides }, (_, i) => {
      const y = 1 - (2 * i + 1) / this.sides;
      const r = Math.sqrt(1 - y * y);
      return new THREE.Vector3(r * Math.cos(golden * i), y, r * Math.sin(golden * i));
    });
    this.camera = new THREE.OrthographicCamera(-this.radius, this.radius, this.radius, -this.radius, 0, 2 * this.radius);
    this.center = center.clone();
    const tall = { value: this.tall }; // as a value, not in the text: the iPhone app has its shaders ready made
    const spot = `
      ivec2 at = ivec2( gl_VertexID % ${WIDE}, gl_VertexID / ${WIDE} );
      gl_Position = vec4( ( vec2( at ) + 0.5 ) / vec2( ${WIDE}.0, tall ) * 2.0 - 1.0, 0.0, 1.0 );
      gl_PointSize = 1.0;`;
    this.flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.look = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.depth.depthTexture }, see: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, px: { value: 1 / size }, tall, slack: { value: 0.0016 / (2 * this.radius) } },
      vertexShader: `uniform sampler2D map; uniform mat4 see; uniform vec3 dir; uniform float px, tall, slack; varying vec4 vHid;
        void main() {
          float up = dot( normal, dir );
          vHid = vec4( 0.0 );
          if ( up > 0.0 ) {
            vec3 p = ( see * vec4( position + normal * 0.0035 + dir * 0.001, 1.0 ) ).xyz * 0.5 + 0.5;
            float hid = 0.0;
            for ( int k = 0; k < 4; k ++ ) hid += texture2D( map, p.xy + px * ( vec2( float( k & 1 ), float( k >> 1 ) ) - 0.5 ) ).r < p.z - slack ? 0.25 : 0.0;
            vHid = hid * vec4( dir, 1.0 );
          }
          ${spot}
        }`,
      fragmentShader: 'varying vec4 vHid; void main() { gl_FragColor = vHid; }',
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    });
    this.fit = new THREE.ShaderMaterial({
      uniforms: { sum: { value: this.sum.texture }, tall, dirs: { value: this.dirs } },
      vertexShader: `uniform sampler2D sum; uniform float tall; uniform vec3 dirs[ ${this.sides} ]; varying vec4 vFit;
        void main() {
          vec4 h = texelFetch( sum, ivec2( gl_VertexID % ${WIDE}, gl_VertexID / ${WIDE} ), 0 );
          vec3 s = vec3( 1e-4 );
          for ( int k = 0; k < ${this.sides}; k ++ ) { float z = dot( dirs[ k ], normal ); if ( z > 0.0 ) s += vec3( 1.0, z, z * z ); }
          float hz = dot( h.xyz, normal );
          float det = s.x * s.z - s.y * s.y;
          float a = ( h.w * s.z - hz * s.y ) / det;
          float b = ( hz * s.x - h.w * s.y ) / det;
          vec3 g = normal * b + ( h.xyz - normal * hz ) * 2.0 / ( s.x - s.z );
          float l = length( g );
          vFit = vec4( g * min( 1.0, 1.9 / max( l, 1e-4 ) ), a ) * 0.25 + 0.5;
          ${spot}
        }`,
      fragmentShader: 'varying vec4 vFit; void main() { gl_FragColor = vFit; }',
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    const own = (o) => { o.frustumCulled = false; o.matrixAutoUpdate = false; return o; };
    this.bodies = [new THREE.Scene(), new THREE.Scene()];
    this.bodies[0].add((this.body = own(new THREE.Mesh(this.geometry, this.flat))));
    this.bodies[1].add((this.points = own(new THREE.Points(this.dots, this.look))));
    this.next = 0;
  }

  // Looks from one more side.
  #look() {
    const { renderer, camera, bodies, ranges, radius, center } = this;
    const kept = [renderer.getRenderTarget(), renderer.autoClear, renderer.shadowMap.autoUpdate, renderer.shadowMap.needsUpdate, renderer.toneMapping];
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0, 0);
    if (!this.next) {
      renderer.setRenderTarget(this.sum);
      renderer.clear(true, false, false);
    }
    const order = (i) => (i * 27) % this.sides; // 27: no common factor with 64 or 80
    {
      const d = this.dirs[order(this.next++)];
      camera.position.copy(center).addScaledVector(d, radius);
      camera.up.set(0, Math.abs(d.y) > 0.9 ? 0 : 1, Math.abs(d.y) > 0.9 ? 1 : 0);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      this.look.uniforms.see.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.look.uniforms.dir.value.copy(d);
      for (const { v0, v, q0, q } of ranges) {
        if (!v || !q) continue;
        this.geometry.setDrawRange(q0, q);
        renderer.setRenderTarget(this.depth);
        renderer.clear(true, true, false);
        renderer.render(bodies[0], camera);
        this.dots.setDrawRange(v0, v);
        renderer.setRenderTarget(this.sum);
        renderer.render(bodies[1], camera);
      }
    }
    if (this.next >= this.sides) {
      this.points.material = this.fit;
      this.dots.setDrawRange(0, this.corners);
      renderer.setRenderTarget(this.done);
      renderer.clear(true, false, false);
      renderer.render(bodies[1], camera);
    }
    renderer.setRenderTarget(kept[0]);
    [, renderer.autoClear, renderer.shadowMap.autoUpdate, renderer.shadowMap.needsUpdate, renderer.toneMapping] = kept;
    renderer.setClearColor(color, alpha);
  }

  // All there is to do. Yields true where the graphics card has been given work.
  *#all() {
    yield* this.#gather();
    this.#begin();
    while (this.next < this.sides) {
      this.#look();
      yield true;
    }
    const got = new Uint8Array(WIDE * this.tall * 4);
    let there = !this.renderer.readRenderTargetPixelsAsync;
    if (there) this.renderer.readRenderTargetPixels(this.done, 0, 0, WIDE, this.tall, got);
    else this.renderer.readRenderTargetPixelsAsync(this.done, 0, 0, WIDE, this.tall, got).catch(() => {}).then(() => { there = true; });
    while (!there) yield true;
    // nothing at all: a card that cannot do this leaves the bike as it was
    if (got.some((v) => v)) {
      for (const part of this.parts) {
        this.#give(part, got);
        yield;
      }
    }
  }

  // Some of it, for in between two pictures: one side to look from, or `ms` of
  // the rest. True when there is nothing left to do.
  work(ms = 4) {
    if (this.ready) return true;
    this.run ??= this.#all();
    const till = performance.now() + ms;
    do {
      const { done, value } = this.run.next();
      if (done) {
        this.stop();
        return (this.ready = true);
      }
      if (value) break;
    } while (performance.now() < till);
    return false;
  }

  // The rest in one go, unless it takes longer than about `most` ms; true if
  // it is done.
  async finish(most = Infinity) {
    const one = new Uint16Array(4);
    let pause = performance.now();
    let from = 0;
    let at = 0;
    while (!this.work(30)) {
      const looking = this.next > 0 && this.next < this.sides;
      // wait for the card now and then, to know how long it takes
      if (looking && this.next % 4 === 0 && most < Infinity) {
        this.renderer.readRenderTargetPixels(this.sum, 0, 0, 1, 1, one);
        const now = performance.now();
        if (from && ((now - from) / (this.next - at)) * (this.sides - this.next) > most) return false;
        if (!from) [from, at] = [now, this.next];
      }
      if (performance.now() - pause > 40 || this.next >= this.sides) {
        await new Promise((r) => setTimeout(r));
        pause = performance.now();
      }
    }
    return true;
  }

  // The bike has other parts now: once more from the start. Until that is
  // done, each part keeps what it has.
  again() {
    this.prepare();
    this.stop();
    this.ready = false;
  }

  #give({ g, at, turn }, got) {
    const a = g.attributes.nook;
    const n = a.count;
    const out = a.array;
    const v = new THREE.Vector3();
    const shut = []; // corners inside another part, which nobody sees
    for (let i = 0; i < n; i++) {
      const q = (at + i) * 4;
      v.set(got[q] - 127.5, got[q + 1] - 127.5, got[q + 2] - 127.5).applyMatrix3(turn);
      const w = got[q + 3] - 127.5;
      out[i * 4] = Math.round(v.x);
      out[i * 4 + 1] = Math.round(v.y);
      out[i * 4 + 2] = Math.round(v.z);
      out[i * 4 + 3] = Math.round(w);
      if (w > 57 && v.length() < 14) shut.push(i); // hidden from (nearly) everywhere
    }
    // these would throw their darkness over the faces they belong to: they take
    // over what their neighbours have
    if (shut.length && g.index) {
      const ix = g.index.array;
      const dark = new Uint8Array(n);
      for (const i of shut) dark[i] = 1;
      for (let round = 0; round < 3; round++) {
        const sum = new Map();
        for (let f = 0; f < ix.length; f += 3) {
          const t = [ix[f], ix[f + 1], ix[f + 2]];
          const lit = t.filter((i) => !dark[i]);
          if (!lit.length || lit.length === 3) continue;
          for (const i of t) {
            if (!dark[i]) continue;
            const s = sum.get(i) || sum.set(i, [0, 0, 0, 0, 0]).get(i);
            for (const j of lit) {
              for (let k = 0; k < 4; k++) s[k] += out[j * 4 + k];
              s[4]++;
            }
          }
        }
        if (!sum.size) break;
        for (const [i, s] of sum) {
          for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(s[k] / s[4]);
          dark[i] = 0;
        }
      }
    }
    a.needsUpdate = true;
  }

  stop() {
    this.run = null;
    this.next = 0;
    for (const o of [this.geometry, this.dots, this.depth?.depthTexture, this.depth, this.sum, this.done, this.flat, this.look, this.fit]) o?.dispose();
    this.geometry = null;
  }
}
