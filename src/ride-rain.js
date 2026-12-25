// Falling rain round the camera. Each drop is a thin card that hangs in the
// world and falls through it; those that leave the box round the camera come in
// again on its other side. A moving camera sees them come towards it, longer
// the faster it goes.
import * as THREE from 'three';
import { air } from './ride-air.js';

const BOX = [15, 8, 15]; // metres
const FALL = new THREE.Vector3(1.1, -8.4, 0.6); // m/s, with a little wind

export class Rain {
  constructor({ small = false } = {}) {
    const n = small ? 1600 : 3000;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 3 }, () => Math.random()), 3));
    g.instanceCount = n;
    this.uniforms = { airSky: air.airSky, drift: { value: new THREE.Vector3() }, streak: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...BOX) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
        attribute vec3 spot; uniform vec3 drift, streak, box; varying float vA, vX;
        void main() {
          vec3 p = ( fract( spot + drift ) - 0.5 ) * box;
          p.y += 0.8;
          vec3 q = p + streak * position.y;
          vec3 side = normalize( cross( streak, q ) + vec3( 1e-4 ) );
          float far = length( q );
          // never thinner than a good part of a pixel, but fainter instead
          float wide = max( 0.002, far * 0.00075 );
          vX = position.x;
          vA = 0.75 * ( 0.002 / wide ) * smoothstep( 0.35, 1.4, far ) * smoothstep( box.x * 0.5, box.x * 0.3, far ) * ( 0.3 + 0.7 * position.y );
          gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * ( q + side * position.x * wide ), 1.0 );
        }`,
      fragmentShader: `
        uniform vec3 airSky; varying float vA, vX;
        void main() {
          gl_FragColor = vec4( airSky * 1.25, vA * ( 1.0 - vX * vX ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'Rain';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 200;
    this.mesh.visible = false;
    this.was = new THREE.Vector3();
    this.fell = new THREE.Vector3();
    this.v = new THREE.Vector3();
  }

  // eye: the camera's place; dt: seconds since the last picture
  update(eye, dt) {
    const { drift, streak } = this.uniforms;
    this.fell.addScaledVector(FALL, dt);
    drift.value.set(...['x', 'y', 'z'].map((k, i) => ((((this.fell[k] - eye[k]) / BOX[i]) % 1) + 1) % 1));
    // how it moves past the camera; a cut to another place is no movement
    const move = this.v.copy(eye).sub(this.was);
    this.was.copy(eye);
    if (dt > 0) {
      move.divideScalar(dt);
      if (move.length() < 130) (this.go ??= new THREE.Vector3()).lerp(move, 0.3);
      else this.go?.set(0, 0, 0);
    }
    // as long as a camera with a fiftieth of a second would see it
    streak.value.copy(FALL).sub(this.go ?? this.v.set(0, 0, 0)).multiplyScalar(-0.02);
    const l = streak.value.length();
    if (l > 0.75) streak.value.multiplyScalar(0.75 / l);
  }
}
