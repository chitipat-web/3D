// Sparks from metal on the road, smoke from sliding tyres, dust off the grass.
import * as THREE from 'three';

const VERT = `
attribute vec4 look; // size m, alpha, brightness, softness
varying vec4 vLook;
varying vec3 vTint;
attribute vec3 tint;
uniform float scale;
void main() {
  vLook = look;
  vTint = tint;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_PointSize = clamp(look.x * scale / max(0.1, -p.z), 0.0, 420.0);
}`;
const FRAG = `
varying vec4 vLook;
varying vec3 vTint;
void main() {
  if (vLook.y < 0.004) discard;
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = vLook.y * pow(max(0.0, 1.0 - r), vLook.w);
  gl_FragColor = vec4(vTint * vLook.z, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Pool {
  constructor(n, blending) {
    this.n = n;
    this.next = 0;
    this.live = 0;
    this.list = Array.from({ length: n }, () => ({ life: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    const g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['tint', 3], ['look', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { scale: { value: 600 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, blending }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  add(p, v, more) {
    const q = this.list[this.next];
    this.next = (this.next + 1) % this.n;
    q.p.copy(p);
    q.v.copy(v);
    Object.assign(q, { age: 0 }, more);
  }

  // step(q, dt) moves one and gives [size, alpha, brightness, softness]
  update(dt, step) {
    const { position, tint, look } = this.points.geometry.attributes;
    let live = 0;
    this.list.forEach((q, i) => {
      if (q.age >= q.life) return look.setXYZW(i, 0, 0, 0, 1);
      q.age += dt;
      const l = step(q, dt, Math.min(1, q.age / q.life));
      position.setXYZ(i, q.p.x, q.p.y, q.p.z);
      tint.setXYZ(i, ...q.c);
      look.setXYZW(i, ...l);
      live++;
    });
    this.points.visible = live > 0;
    if (live || this.live) for (const a of [position, tint, look]) a.needsUpdate = true;
    this.live = live;
  }
}

const rnd = (a, b) => a + (b - a) * Math.random();
const V = new THREE.Vector3();

export class Effects {
  constructor({ small = false } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'RideEffects';
    this.sparks = new Pool(small ? 160 : 340, THREE.AdditiveBlending);
    this.smoke = new Pool(small ? 160 : 320, THREE.NormalBlending);
    this.group.add(this.smoke.points, this.sparks.points);
    this.small = small;
    this.due = {};
    this.mist = [1, 1.04, 1.1]; // colour of water in the air
    this.road = null; // height of the road at x, z
  }

  // how many to make this frame at `rate` a second
  #count(key, rate, dt) {
    this.due[key] = Math.min(24, (this.due[key] || 0) + rate * dt);
    const n = Math.floor(this.due[key]);
    this.due[key] -= n;
    return n;
  }

  // metal scraping along at velocity vel
  scrape(p, vel, dt) {
    const s = vel.length();
    for (let i = this.#count('scrape', Math.min(420, s * 24), dt); i > 0; i--) {
      V.copy(vel).multiplyScalar(rnd(0.35, 0.95)).add({ x: rnd(-1.3, 1.3), y: rnd(0.3, 2.6), z: rnd(-1.3, 1.3) });
      this.sparks.add({ x: p.x + rnd(-0.14, 0.14), y: p.y + 0.02, z: p.z + rnd(-0.14, 0.14) }, V, { life: rnd(0.15, 0.6), c: [1, rnd(0.55, 0.8), rnd(0.18, 0.4)], size: rnd(0.012, 0.032) });
    }
  }

  // k 0..1: how hard the tyre (or body) rubs; grass throws up dust instead
  // on: what it is on, as in footing (ride-ground.js)
  rub(key, p, vel, k, on, dt) {
    const dust = { grass: [0.36, 0.3, 0.18], gravel: [1.15, 1.06, 0.92] }[on];
    // gravel is ploughed up, and flies along with what ploughed it
    const loose = on === 'gravel';
    for (let i = this.#count(key, (loose ? 90 : 45) * k, dt); i > 0; i--) {
      V.copy(vel).multiplyScalar(loose ? rnd(0.45, 0.92) : rnd(0.08, 0.3)).add({ x: rnd(-0.5, 0.5), y: loose ? rnd(0.4, 1.9) : rnd(0.25, 0.9), z: rnd(-0.5, 0.5) });
      const g = rnd(0.72, 0.86);
      this.smoke.add({ x: p.x + rnd(-0.06, 0.06), y: p.y + 0.05, z: p.z + rnd(-0.06, 0.06) }, V, { life: rnd(0.5, 1.2), c: dust ? dust.map((q) => q * g) : [g, g, g * 1.02], size: loose ? rnd(0.3, 0.7) : rnd(0.16, 0.3), k: (dust ? 0.5 : 0.3) * (0.5 + 0.5 * k), stone: false });
      if (!loose) continue;
      // and a stone or two
      V.copy(vel).multiplyScalar(rnd(0.45, 1)).add({ x: rnd(-1.4, 1.4), y: rnd(1, 4.6), z: rnd(-1.4, 1.4) });
      const h = rnd(0.1, 0.34);
      this.smoke.add({ x: p.x + rnd(-0.1, 0.1), y: p.y + 0.03, z: p.z + rnd(-0.1, 0.1) }, V, { life: rnd(0.4, 0.9), c: [h, h * 0.92, h * 0.78], size: rnd(0.025, 0.06), k: 1, stone: true });
    }
  }

  // Water a tyre throws up behind it on a wet road, more of it the faster it
  // goes. wet: 0..1
  spray(key, p, vel, wet, dt) {
    const v = vel.length();
    const k = Math.min(1, Math.max(0, (v - 6) / 40)) * wet;
    if (!k) return;
    for (let i = this.#count(`wet ${key}`, (this.small ? 130 : 260) * k, dt); i > 0; i--) {
      // most of it is dragged along behind the bike
      V.copy(vel).multiplyScalar(rnd(0.5, 0.97)).add({ x: rnd(-1, 1), y: rnd(0.3, 1.2 + 2.6 * k), z: rnd(-1, 1) });
      this.smoke.add({ x: p.x + rnd(-0.1, 0.1), y: p.y + rnd(0.03, 0.2), z: p.z + rnd(-0.1, 0.1) }, V, { life: rnd(0.25, 0.8), c: this.mist, size: rnd(0.22, 0.6), k: rnd(0.3, 0.62) * (0.35 + 0.65 * k), stone: false });
    }
  }

  clear() {
    for (const pool of [this.sparks, this.smoke]) for (const q of pool.list) q.life = 0;
    this.update(0, 600);
  }

  // scale: pixels that 1 m covers at 1 m away
  update(dt, scale) {
    this.sparks.uniforms.scale.value = this.smoke.uniforms.scale.value = scale;
    this.sparks.update(dt, (q, d, a) => {
      q.v.y -= 9.81 * d;
      q.p.addScaledVector(q.v, d);
      const floor = (this.road ? this.road(q.p.x, q.p.z) : 0) + 0.01;
      if (q.p.y < floor && q.v.y < 0) {
        q.p.y = floor;
        q.v.multiplyScalar(0.6);
        q.v.y *= -0.5;
      }
      return [q.size, 1 - a * a, 5, 1.4];
    });
    this.smoke.update(dt, (q, d, a) => {
      if (q.stone) {
        q.v.y -= 9.81 * d;
        q.p.addScaledVector(q.v, d);
        const floor = (this.road ? this.road(q.p.x, q.p.z) : 0) + 0.01;
        if (q.p.y < floor) q.age = q.life;
        return [q.size, q.k, 1, 0.3];
      }
      q.v.multiplyScalar(Math.exp(-d * 2.2));
      q.p.addScaledVector(q.v, d);
      return [q.size * (1 + 3.2 * a), q.k * Math.min(1, a * 9) * (1 - a) ** 1.4, 1, 1.5];
    });
  }
}
