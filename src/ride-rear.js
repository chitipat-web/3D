// Draws what is behind the bike, for its mirrors (src/rear-view.js).
import * as THREE from 'three';
import { HIGH, OUT, rear } from './rear-view.js';
import { air } from './ride-air.js';

const WIDE = 640;
const wide = Math.max(...OUT);
const NEAR = 0.6;
const FAR = 9000; // the sky is that far

export class RearView {
  constructor() {
    this.camera = new THREE.PerspectiveCamera();
    this.camera.userData.apart = true;
    this.camera.near = NEAR;
    this.camera.far = FAR;
    // back, and only as high and low as the glasses show
    this.camera.projectionMatrix.makePerspective(-wide * NEAR, wide * NEAR, HIGH[1] * NEAR, HIGH[0] * NEAR, NEAR, FAR);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); // from ahead (-z) to back (-x)
  }

  // bike: what the mirrors move with; hide: what not to show
  draw(renderer, scene, bike, hide) {
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(WIDE, Math.round((WIDE * (HIGH[1] - HIGH[0])) / 2 / wide / 8) * 8, { colorSpace: THREE.SRGBColorSpace, samples: 4, resolveDepthBuffer: false });
      this.target.texture.internalFormat = 'RGBA8'; // as the picture itself, see picture.js
      this.target.isXRRenderTarget = true;
    }
    const { camera, target } = this;
    bike.updateWorldMatrix(true, false);
    camera.quaternion.setFromRotationMatrix(bike.matrixWorld).multiply(this.turn);
    camera.position.set(-0.6, 1.0, 0).applyMatrix4(bike.matrixWorld);
    camera.updateMatrixWorld();
    const { shadowMap } = renderer;
    const was = { shadows: shadowMap.autoUpdate, due: shadowMap.needsUpdate, target: renderer.getRenderTarget() };
    const gone = hide.filter((o) => o?.visible);
    for (const o of gone) o.visible = false;
    shadowMap.autoUpdate = shadowMap.needsUpdate = false;
    air.airMirror.value.w = 0; // the wet road is another one from here
    rear.uRearIs.value = 0;
    rear.uRear.value = null;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(was.target);
    shadowMap.autoUpdate = was.shadows;
    shadowMap.needsUpdate = was.due;
    for (const o of gone) o.visible = true;
    rear.uRear.value = target.texture;
    rear.uRearIs.value = 1;
  }

  rest() {
    rear.uRearIs.value = 0;
    rear.uRear.value = null;
    this.target?.dispose();
    this.target = null;
  }
}
