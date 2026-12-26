// What a wet road mirrors: the bikes, the trees and everything that stands
// beside it, drawn once more from under the road, small, before each picture.
// The road round the bike is taken for a plane; where it rises or falls away
// from that, what stands on it still meets its own picture at the foot, since
// the shader (ride-scans.js) looks it up by the place itself. The sky is left
// out: that comes from the light all round, where nothing else is in the way.
import * as THREE from 'three';
import { air } from './ride-air.js';
import { mixedUp } from './ride-lean.js';

// lies on the ground, is too thin to matter, or (the country) would come up
// before the road where that dips; or is so small that nobody could tell it there
const FLAT = /^(MarshalKit|PitRails|TowerSign|Country|Road|Kerbs|KerbStrips|Rubber|Repairs|SkidMarks|RunOff|RunOffPaint|Gravel|Shoulder|GridBoxes|StartLine|PitLane|PitMarks|PaddockGround|TreeShadows|LongGrass|Verge|Garage(?:Inside|Bikes|Screens|Numbers)|Pit(?:Rooms|Things)|PitGlass|PitNet|Water)$/;
// and what does not show in the lake: the banks do
const DROWNED = /^(Water|KerbStrips|Rubber|Repairs|SkidMarks|RunOffPaint|GridBoxes|StartLine|PitMarks|LongGrass|Verge|Garage(?:Inside|Bikes|Screens|Numbers)|Pit(?:Rooms|Things))$/;
const LOW = -0.02; // the cut goes this far below the plane, so that no gap shows under the tyres

export class Mirror {
  // seen: the uniforms the picture goes to, those of the wet road or a lake's
  constructor(seen) {
    this.to = seen || { mirror: air.airMirror, look: air.airLook, seen: air.airSeen };
    this.not = seen ? DROWNED : FLAT;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.userData.apart = true;
    this.plane = new THREE.Plane();
    this.at = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.from = new THREE.Matrix4(); // from a place to where it is in the picture
    this.look = new THREE.Matrix4(); // the same, from where the camera has it
    this.shot = new THREE.Matrix4(); // the camera it was drawn for
  }

  // which parts of the world are not to be seen in it
  leave(world) {
    this.flat = [];
    world.traverse((o) => o.isMesh && this.not.test(o.name) && this.flat.push(o));
  }

  // The road under the bike: a place on it, and which way is up from there.
  lay(x, y, z, up) {
    this.at.set(x, y, z);
    this.up.copy(up);
  }

  // hide: what else not to show; w, h: pixels of the picture this is for
  // before(eye): when it is known where all of it is seen from
  draw(renderer, scene, camera, hide, [w, h], before) {
    const { up, at, plane, camera: eye } = this;
    camera.updateMatrixWorld();
    const from = V.setFromMatrixPosition(camera.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(up, at);
    const above = plane.distanceToPoint(from);
    this.blind();
    this.kept = false;
    if (above < 0.05) return; // the camera is in the road, or behind a crest
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, resolveDepthBuffer: false });
      this.target.texture.internalFormat = 'RGBA8'; // as the picture itself, see picture.js
      this.target.isXRRenderTarget = true;
    }
    const k = Math.min(0.42, 620 / Math.max(w, h));
    const size = [w, h].map((n) => Math.max(4, Math.round((n * k) / 8) * 8));
    if (this.target.width !== size[0] || this.target.height !== size[1]) this.target.setSize(...size);

    // the camera, seen in the road
    eye.position.copy(from).addScaledVector(up, -2 * above);
    const e = camera.matrixWorld.elements;
    const ahead = A.set(-e[8], -e[9], -e[10]);
    ahead.addScaledVector(up, -2 * ahead.dot(up));
    eye.up.set(e[4], e[5], e[6]);
    eye.up.addScaledVector(up, -2 * eye.up.dot(up));
    eye.lookAt(ahead.add(eye.position));
    eye.near = camera.near;
    eye.far = camera.far;
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    // from the plane to the screen; the ground side of the cut is not drawn
    this.from.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.from.multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    plane.constant -= LOW;
    plane.applyMatrix4(eye.matrixWorldInverse);
    const p = eye.projectionMatrix.elements;
    const cut = C.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    Q.set((Math.sign(cut.x) + p[8]) / p[0], (Math.sign(cut.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cut.multiplyScalar(2 / cut.dot(Q));
    [p[2], p[6], p[10], p[14]] = [cut.x, cut.y, cut.z + 1, cut.w];
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    before?.(eye);
    const { shadowMap } = renderer;
    const was = { shadows: shadowMap.autoUpdate, due: shadowMap.needsUpdate, target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), bg: scene.background };
    const gone = [...this.flat, ...hide].filter((o) => o?.visible);
    for (const o of gone) o.visible = false;
    shadowMap.autoUpdate = shadowMap.needsUpdate = false;
    scene.background = null;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    mixedUp(true);
    renderer.render(scene, eye);
    mixedUp(false);
    renderer.setRenderTarget(was.target);
    renderer.setClearAlpha(was.alpha);
    scene.background = was.bg;
    shadowMap.autoUpdate = was.shadows;
    shadowMap.needsUpdate = was.due;
    for (const o of gone) o.visible = true;
    this.kept = true;
    this.shot.copy(camera.matrixWorld);
    this.again(camera);
  }

  // The last picture once more, for things that stand still: is there one?
  again(camera) {
    if (!this.kept) return false;
    camera.updateMatrixWorld();
    this.look.multiplyMatrices(this.from, camera.matrixWorld);
    // which way is up, as the camera has it
    V.copy(this.up).transformDirection(camera.matrixWorldInverse);
    this.to.mirror.value.set(V.x, V.y, V.z, 1);
    this.to.look.value = this.look;
    this.to.seen.value = this.target.texture;
    return true;
  }

  // The last picture as it lay on the screen, for the short while until there is a
  // new one: what rides along with the camera stays in its place like this. Is there
  // one, and has the camera only ridden on since, not jumped or turned elsewhere?
  stay(camera) {
    if (!this.kept) return false;
    camera.updateMatrixWorld();
    const [a, b] = [camera.matrixWorld.elements, this.shot.elements];
    if (Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) > 1.5 || a[8] * b[8] + a[9] * b[9] + a[10] * b[10] < 0.99) return false;
    V.copy(this.up).transformDirection(camera.matrixWorldInverse);
    this.to.mirror.value.set(V.x, V.y, V.z, 1);
    return true;
  }

  // nothing to be seen in it for now
  blind() {
    this.to.mirror.value.w = 0;
    this.to.seen.value = null;
  }

  rest() {
    this.blind();
    this.kept = false;
    this.target?.dispose();
    this.target = null;
  }
}
const V = new THREE.Vector3();
const A = new THREE.Vector3();
const C = new THREE.Vector4();
const Q = new THREE.Vector4();
