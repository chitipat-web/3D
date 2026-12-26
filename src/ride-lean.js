// Fewer commands for the same picture. On an iPhone every call to the graphics
// card goes through another process, one by one: what counts there is their
// number, however few pixels they fill.
import * as THREE from 'three';

// ---- instanced things that share a shape: each needs a shell of its own round
// the same numbers, or three.js sets the whole shape up again for every one
export function shell(g) {
  const s = new THREE.BufferGeometry();
  Object.assign(s.attributes, g.attributes);
  s.setIndex(g.index);
  for (const { start, count, materialIndex } of g.groups) s.addGroup(start, count, materialIndex);
  s.drawRange = { ...g.drawRange };
  s.boundingSphere = g.boundingSphere;
  s.boundingBox = g.boundingBox;
  return s;
}

// ---- what runs right round the circuit stays one thing with one list of corners,
// sorted by where they are: only the stretches that the camera sees are drawn,
// all of them with one command. parts: { ball, start, count }, one after the other
const sight = new THREE.Frustum();
const seen = new THREE.Matrix4();
let due = null; // stretches for the next draw

// ---- On the way into the ride everything is drawn once, also what does not show yet:
// a brake disc at speed, a pile of tyres further on, dust. With whatever a phone has
// never drawn before it has to get ready first, and the picture waits for it.
let whole = false; // no stretch is left out
export function bringOut(list, top) {
  const back = [];
  const put = (o, k, v) => {
    const was = o[k];
    if (was === v) return;
    back.push(() => (o[k] = was));
    o[k] = v;
  };
  for (const o of list) {
    for (let p = o; p && p !== top; p = p.parent) put(p, 'visible', true);
    if (o.isInstancedMesh && !o.count) put(o, 'count', Math.min(1, o.instanceMatrix.count));
    if (o.userData.count === 0) put(o.userData, 'count', 1);
    if (o.geometry.instanceCount === 0) put(o.geometry, 'instanceCount', 1);
    if (!o.geometry.drawRange.count) put(o.geometry.drawRange, 'count', 3);
  }
  whole = true;
  return () => {
    whole = false;
    for (const f of back.reverse()) f();
  };
}
export function inParts(o, parts) {
  const size = o.geometry.index.array.BYTES_PER_ELEMENT;
  const starts = new Int32Array(parts.length);
  const counts = new Int32Array(parts.length);
  o.onBeforeRender = (renderer, scene, camera, g) => {
    due = null;
    if (whole) return g.setDrawRange(0, Infinity);
    sight.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), renderer.coordinateSystem);
    let n = 0;
    let end = -1;
    for (const { ball, start, count } of parts) {
      if (!sight.intersectsSphere(ball)) continue;
      if (start === end) counts[n - 1] += count;
      else {
        starts[n] = start * size;
        counts[n++] = count;
      }
      end = start + count;
    }
    const gl = renderer.getContext();
    g.setDrawRange(starts[0] / size, n && counts[0]);
    if (n < 2) return;
    if (!gl.inParts) {
      const { drawElements } = gl;
      gl.inParts = true;
      gl.drawElements = (mode, count, type, at) => {
        if (!due) drawElements.call(gl, mode, count, type, at);
        else if (due.many) due.many.multiDrawElementsWEBGL(mode, due.counts, 0, type, due.starts, 0, due.n);
        else for (let i = 0; i < due.n; i++) drawElements.call(gl, mode, due.counts[i], type, due.starts[i]);
      };
    }
    due = { many: renderer.extensions.get('WEBGL_multi_draw'), starts, counts, n };
  };
  o.onAfterRender = () => { due = null; };
}

// ---- what is solid in the order of the shaders, not of the materials, and what is
// cut out (leaves, grass, people) after all the rest: a phone's graphics card finds
// out first what hides what and works on nothing else, but only as long as every
// triangle covers all that it says. The picture is the same in any order; only what
// water mirrors is not, since leaves leave alone how much sky there is: the old one there.
export function rank(renderer, meshes) {
  for (const o of meshes) for (const m of [o.material ?? []].flat()) m.rank = renderer.properties.get(m).currentProgram?.id ?? 0;
}
let mixed = false;
export const mixedUp = (on) => { mixed = on; };
const cut = ({ material: m }) => (!mixed && (m.alphaToCoverage || m.alphaTest > 0) ? 1 : 0);
export const byShader = (a, b) => a.groupOrder - b.groupOrder || cut(a) - cut(b) || a.renderOrder - b.renderOrder || (a.material.rank ?? 0) - (b.material.rank ?? 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

// ---- three.js says again for every material what nearly all of them share: where
// the sun's shadow is, and which pictures the sky and the air are. Those get
// places of their own, and what has not changed since is not said again.
const PLACES = { envMap: 15, directionalShadowMap: 14, airMap: 13, airLow: 12, airSeen: 11, airRound: 10 };
const PICTURES = new Set([0x8b5e, 0x8b60, 0x8b5f, 0x8b62, 0x8dc1, 0x8dc4, 0x8dca, 0x8dd2, 0x8dcf]); // kinds of samplers
const EMPTY = new THREE.Texture();
function sparing({ seq }) {
  const places = seq.reduce((n, u) => n + (u.seq ? u.seq.length : PICTURES.has(u.type) ? u.size ?? 1 : 0), 0);
  for (const u of seq) {
    const { setValue } = u;
    const place = PLACES[u.id];
    if (u.id === 'directionalShadowMatrix' && u.size === 1) {
      const last = new Float32Array(16).fill(NaN);
      u.setValue = (gl, v, textures) => {
        const { elements } = v[0];
        let same = true;
        for (let i = 0; i < 16 && same; i++) same = last[i] === Math.fround(elements[i]);
        if (same) return;
        last.set(elements);
        setValue.call(u, gl, v, textures);
      };
    } else if (place && u.type === 0x8b5e && (u.size ?? 1) === 1 && places <= 10) {
      let at = -1;
      u.setValue = (gl, v, textures) => {
        if (at !== place) gl.uniform1i(u.addr, (at = place));
        textures.setTexture2D((Array.isArray(v) ? v[0] : v) || EMPTY, place);
      };
    }
  }
}
let known = null; // the newest shader that has been seen to
function spare({ info: { programs } }) {
  if (programs.at(-1) === known) return;
  known = programs.at(-1);
  for (const p of programs) {
    if (p.spared) continue;
    p.spared = true;
    const { getUniforms } = p;
    let done = false;
    p.getUniforms = () => {
      const u = getUniforms.call(p);
      if (!done) sparing(u);
      done = true;
      return u;
    };
  }
}

// ---- a rider's bones go over once for each picture, not once for every
// shadow and mirror in it as well, and before any of it is drawn. In the middle
// they are dear: a phone draws a picture in small tiles, and for a new texture it
// has to write all of them out and read them in again.
export const drawing = { no: 0, live: false };
const drawn = new Map(); // skeletons of the last picture -> bring up to date
export function once(skeleton) {
  const { update } = skeleton;
  let done = -1;
  const fresh = () => {
    if (drawing.live && done === drawing.no) return;
    done = drawing.no;
    update.call(skeleton);
  };
  skeleton.update = () => {
    drawn.set(skeleton, fresh);
    fresh();
  };
}
// Before a picture of the ride: true if the places of all things are known now.
export function feed(renderer, scene) {
  if (!drawing.live) return false;
  due = null; // of a picture that failed
  spare(renderer);
  scene.updateMatrixWorld();
  const { properties, state } = renderer;
  const gl = renderer.getContext();
  let ready = false;
  for (const [skeleton, fresh] of drawn) {
    const t = skeleton.boneTexture;
    if (!t) continue;
    fresh();
    const [mine, source] = [properties.get(t), properties.get(t.source)];
    if (!mine.__webglTexture || source.__version === undefined) renderer.initTexture(t);
    else if (mine.__version !== t.version) {
      // only the numbers: three.js would say all over again what kind of picture it is
      if (!ready) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        ready = true;
      }
      state.bindTexture(gl.TEXTURE_2D, mine.__webglTexture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.image.width, t.image.height, gl.RGBA, gl.FLOAT, t.image.data);
      mine.__version = t.version;
      source.__version = t.source.version;
    }
  }
  drawn.clear();
  return true;
}

// ---- parts of the bike that cannot be seen from where the camera is: the
// lamps from behind, the wheels from the saddle. Looked at once from all round,
// on the way into the ride.
const TILE = 128; // pixels across one look
const COLS = 10;
const MID = new THREE.Vector3(0, 0.58, 0);
const NEAR = Math.cos(0.58); // looks this close to where the camera is all count
const TINY = 10; // pixels of a look, about four in the picture of a wet road
const [v, w, q] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];

// Directions spread evenly over a ball, without those from under the road
const ROUND = Array.from({ length: 84 }, (_, k) => {
  const y = 1 - (2 * k + 1) / 84;
  const r = Math.sqrt(1 - y * y);
  const turn = k * Math.PI * (3 - Math.sqrt(5));
  return new THREE.Vector3(r * Math.cos(turn), y, r * Math.sin(turn));
}).filter((d) => d.y > -0.8); // from below as well: a wet road shows it like that
// [from, to, angle of view]
const SADDLE = [[-0.11, 1.33, 0], [-0.17, 1.45, 0], [-0.12, 1.39, 0.11], [-0.09, 1.4, -0.11]].flatMap(([x, y, z]) => [[-0.7, 0.5], [0, 0.35], [0, 1.1], [0.7, 0.5]].map(([yaw, down]) => [new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(yaw), y - down, z + Math.sin(yaw)), 62]));
const LOOKS = [...ROUND.map((d) => [d.clone().multiplyScalar(3.3).add(MID), MID, 42]), ...SADDLE];
// Where each stands in the one big picture. From the saddle the gaps are narrow: twice as fine.
const ROWS = Math.ceil(ROUND.length / COLS);
const tile = (k) => {
  const n = k - ROUND.length;
  return n < 0 ? [(k % COLS) * TILE, Math.floor(k / COLS) * TILE, TILE] : [(n % (COLS / 2)) * 2 * TILE, (ROWS + Math.floor(n / (COLS / 2)) * 2) * TILE, 2 * TILE];
};
const HIGH = tile(LOOKS.length - 1)[1] + 2 * TILE;

export class Unseen {
  constructor() {
    this.hidden = []; // for each of ROUND, and from the saddle: meshes
    this.tiny = []; // and those of which so little shows that a wet road loses it
    this.gone = null; // which are not drawn at present
  }

  // meshes: the bike as it is drawn; frame: what they stand in, at rest
  look(renderer, frame, meshes) {
    this.show();
    // What one can see through, or partly, hides nothing and is always drawn.
    const list = meshes.filter((o) => !o.isSkinnedMesh && o.name === 'Light' && !o.material.transparent && !o.material.alphaTest && !o.material.transmission).slice(0, 255);
    const [wide, high] = [COLS * TILE, HIGH];
    const target = new THREE.WebGLRenderTarget(wide, high, { generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    // a thin panel seen from its back hides as little here as in the ride
    const paints = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((side) => new THREE.ShaderMaterial({
      uniforms: { no: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform float no; void main(){ gl_FragColor = vec4( no / 255.0, 0.0, 0.0, 1.0 ); }',
      side,
    }));
    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    frame.updateWorldMatrix(true, true);
    scene.children = list.map((o, k) => {
      const paint = paints[o.material.side];
      const p = new THREE.Mesh(o.geometry, paint);
      p.matrixWorld.copy(o.matrixWorld);
      p.frustumCulled = false;
      p.onBeforeRender = () => {
        paint.uniforms.no.value = k + 1;
        paint.uniformsNeedUpdate = true;
      };
      return p;
    });
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), shadows: renderer.shadowMap.autoUpdate, due: renderer.shadowMap.needsUpdate };
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.autoClear = false;
    // 0.3: from the saddle the ride leaves out what is nearer, and that hides nothing
    const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 12);
    LOOKS.forEach(([from, to, fov], k) => {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.copy(from).applyMatrix4(frame.matrixWorld);
      camera.up.setFromMatrixColumn(frame.matrixWorld, Math.abs(from.x) + Math.abs(from.z) < 0.5 ? 0 : 1);
      camera.lookAt(v.copy(to).applyMatrix4(frame.matrixWorld));
      camera.updateMatrixWorld();
      const [x, y, size] = tile(k);
      target.viewport.set(x, y, size, size);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    });
    const px = new Uint8Array(wide * high * 4);
    renderer.readRenderTargetPixels(target, 0, 0, wide, high, px);
    renderer.setRenderTarget(was.target);
    renderer.autoClear = was.auto;
    renderer.setClearColor(was.color, was.alpha);
    renderer.shadowMap.autoUpdate = was.shadows;
    renderer.shadowMap.needsUpdate = was.due;
    scene.children = [];
    target.dispose();
    for (const p of paints) p.dispose();
    const seen = LOOKS.map((_, k) => {
      const n = new Uint32Array(256);
      const [x0, y0, size] = tile(k);
      for (let y = y0; y < y0 + size; y++) for (let i = (y * wide + x0) * 4, e = i + size * 4; i < e; i += 4) n[px[i]]++;
      return n;
    });
    // nothing at all was drawn: this phone cannot tell
    const blind = seen.some((n, k) => n[0] === tile(k)[2] ** 2);
    const none = (looks, most = 0) => (blind ? [] : list.filter((_, n) => looks.every((l) => l[n + 1] <= most)));
    const near = ROUND.map((d) => seen.filter((_, k) => ROUND[k]?.dot(d) > NEAR));
    this.hidden = [...near.map((l) => none(l)), none(seen.slice(ROUND.length))];
    this.tiny = near.map((l) => none(l, TINY));
    this.frame = frame;
  }

  // Before a picture from here. steady: the bike is in one piece; small: that of a wet road
  from(camera, steady, small = false) {
    if (!this.frame) return;
    let at = null;
    if (steady) {
      camera.updateMatrixWorld(); // it may have jumped
      this.frame.updateWorldMatrix(true, false);
      v.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(q.copy(this.frame.matrixWorld).invert());
      if (Math.abs(v.x + 0.2) < 0.3 && v.y > 1.1 && v.y < 1.5 && Math.abs(v.z) < 0.25) {
        w.setFromMatrixColumn(camera.matrixWorld, 2).negate().transformDirection(q);
        if (w.x > 0.55) at = ROUND.length;
      } else if (v.sub(MID).length() > 2.2) {
        v.normalize();
        let best = 0.9;
        ROUND.forEach((d, k) => {
          const c = d.dot(v);
          if (c > best) [best, at] = [c, k];
        });
      }
    }
    const gone = (small ? this.tiny : this.hidden)[at] ?? null;
    if (gone === this.gone) return;
    this.show();
    this.gone = gone;
    for (const o of gone ?? []) o.layers.disable(0);
  }

  show() {
    for (const o of this.gone ?? []) o.layers.enable(0);
    this.gone = null;
  }

  forget() {
    this.show();
    this.hidden = [];
    this.tiny = [];
    this.frame = null;
    drawn.clear();
  }
}
