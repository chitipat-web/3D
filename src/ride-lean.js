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

// ---- what is solid in the order of the shaders, not of the materials
export function rank(renderer, meshes) {
  for (const o of meshes) for (const m of [o.material ?? []].flat()) m.rank = renderer.properties.get(m).currentProgram?.id ?? 0;
}
export const byShader = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.material.rank ?? 0) - (b.material.rank ?? 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

// ---- a rider's bones go over once for each picture, not once for every
// shadow and mirror in it as well
export const drawing = { no: 0, live: false };
export function once(skeleton) {
  const { update } = skeleton;
  let done = -1;
  skeleton.update = function () {
    if (drawing.live && done === drawing.no) return;
    done = drawing.no;
    update.call(this);
  };
}

// ---- parts of the bike that cannot be seen from where the camera is: the
// lamps from behind, the wheels from the saddle. Looked at once from all round,
// on the way into the ride.
const TILE = 128; // pixels across one look
const COLS = 10;
const MID = new THREE.Vector3(0, 0.58, 0);
const NEAR = Math.cos(0.58); // looks this close to where the camera is all count
const [v, w, q] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];

// Directions spread evenly over a ball, without those from under the road
const ROUND = Array.from({ length: 84 }, (_, k) => {
  const y = 1 - (2 * k + 1) / 84;
  const r = Math.sqrt(1 - y * y);
  const turn = k * Math.PI * (3 - Math.sqrt(5));
  return new THREE.Vector3(r * Math.cos(turn), y, r * Math.sin(turn));
}).filter((d) => d.y > -0.35);
// [from, to, angle of view]
const SADDLE = [[-0.2, 1.2, 0], [-0.2, 1.36, 0.1], [-0.2, 1.36, -0.1]].flatMap(([x, y, z]) => [-0.8, 0, 0.8].map((yaw) => [new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(yaw), y - 0.4, z + Math.sin(yaw)), 100]));
const LOOKS = [...ROUND.map((d) => [d.clone().multiplyScalar(3.3).add(MID), MID, 42]), ...SADDLE];

export class Unseen {
  constructor() {
    this.hidden = []; // for each of ROUND, and from the saddle: meshes
    this.at = null;
  }

  // meshes: the bike as it is drawn; frame: what they stand in, at rest
  look(renderer, frame, meshes) {
    this.show();
    // What one can see through, or partly, hides nothing and is always drawn.
    const list = meshes.filter((o) => !o.isSkinnedMesh && o.name === 'Light' && !o.material.transparent && !o.material.alphaTest && !o.material.transmission).slice(0, 255);
    const [wide, high] = [COLS * TILE, Math.ceil(LOOKS.length / COLS) * TILE];
    const target = new THREE.WebGLRenderTarget(wide, high, { generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const paint = new THREE.ShaderMaterial({
      uniforms: { no: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform float no; void main(){ gl_FragColor = vec4( no / 255.0, 0.0, 0.0, 1.0 ); }',
      side: THREE.DoubleSide,
    });
    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    frame.updateWorldMatrix(true, true);
    scene.children = list.map((o, k) => {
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
    const camera = new THREE.PerspectiveCamera(42, 1, 0.12, 12);
    LOOKS.forEach(([from, to, fov], k) => {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.copy(from).applyMatrix4(frame.matrixWorld);
      camera.up.setFromMatrixColumn(frame.matrixWorld, Math.abs(from.x) + Math.abs(from.z) < 0.5 ? 0 : 1);
      camera.lookAt(v.copy(to).applyMatrix4(frame.matrixWorld));
      camera.updateMatrixWorld();
      target.viewport.set((k % COLS) * TILE, Math.floor(k / COLS) * TILE, TILE, TILE);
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
    paint.dispose();
    const seen = LOOKS.map((_, k) => {
      const n = new Uint32Array(256);
      const [x0, y0] = [(k % COLS) * TILE, Math.floor(k / COLS) * TILE];
      for (let y = y0; y < y0 + TILE; y++) for (let i = (y * wide + x0) * 4, e = i + TILE * 4; i < e; i += 4) n[px[i]]++;
      return n;
    });
    // nothing at all was drawn: this phone cannot tell
    const blind = seen.some((n) => n[0] === TILE * TILE);
    const none = (looks) => (blind ? [] : list.filter((_, n) => looks.reduce((s, l) => s + l[n + 1], 0) < 2));
    this.hidden = [...ROUND.map((d) => none(seen.filter((_, k) => ROUND[k]?.dot(d) > NEAR))), none(seen.slice(ROUND.length))];
    this.frame = frame;
  }

  // Before a picture from here. steady: the bike is in one piece
  from(camera, steady) {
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
    if (at === this.at) return;
    this.show();
    this.at = at;
    for (const o of this.hidden[at] ?? []) o.layers.disable(0);
  }

  show() {
    for (const o of this.hidden[this.at] ?? []) o.layers.enable(0);
    this.at = null;
  }

  forget() {
    this.show();
    this.hidden = [];
    this.frame = null;
  }
}
