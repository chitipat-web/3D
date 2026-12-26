// The ghost: a light, see-through copy of the stock bike and its rider that
// rides a recorded lap (src/ghost-path.js) next to the real one.
import * as THREE from 'three';
import { RA, FA, R_FRONT, R_REAR } from './layout.js';
import { ROAD_HALF } from './ride-physics.js';
import { solvePose, BONES } from './rider-pose.js';
import { shave } from './ride-light.js';
import { once } from './ride-lean.js';
import { bikeOf } from './bikes.js';
import { CAR_WHEELS } from './car-rig.js';

const { clamp, smoothstep } = THREE.MathUtils;
const CROWN = { f: 0.0664, r: 0.104 }; // radius of each tyre's crown
// beside: metres between two bikes that are level; close: metres ahead or behind
// from where on, and up to where, they make room for each other; clear: how
// near to the camera the ghost fades away; wide: of what it must not cover
const ROOM = {
  bike: { beside: 1.35, close: [2.4, 9], clear: [1.1, 3], wide: [0.7, 1.5] },
  car: { beside: 2.4, close: [5.6, 14], clear: [2.4, 5], wide: [1.3, 2.9] },
};

// One light mesh from many: corners closer than `h` become one. Corners that
// face different ways keep their own normal, so thin panels stay two-sided.
// parts: [{ geometry, matrix, bone }], bone: index for a part fixed to a bone.
export function simplify(parts, h, skinned = false) {
  const cells = new Map(); // place -> [sum x, y, z, count]
  const corners = new Map(); // place and side -> index
  const P = [];
  const N = [];
  const at = []; // cell of each corner
  const SI = [];
  const SW = [];
  const index = [];
  const seen = new Set();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const { geometry, matrix, bone = -1 } of parts) {
    const { position, normal, skinIndex, skinWeight } = geometry.attributes;
    nm.getNormalMatrix(matrix);
    const map = new Int32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      const key = (Math.floor(p.x / h) + 512) * 1048576 + (Math.floor(p.y / h) + 512) * 1024 + Math.floor(p.z / h) + 512;
      let c = cells.get(key);
      if (!c) cells.set(key, (c = [0, 0, 0, 0]));
      c[0] += p.x;
      c[1] += p.y;
      c[2] += p.z;
      c[3]++;
      const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const side = ax > ay && ax > az ? (n.x > 0 ? 0 : 1) : ay > az ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
      const k = key * 6 + side;
      let j = corners.get(k);
      if (j === undefined) {
        corners.set(k, (j = at.length));
        at.push(c);
        N.push(0, 0, 0);
        if (skinned) {
          if (bone >= 0) {
            SI.push(bone, 0, 0, 0);
            SW.push(1, 0, 0, 0);
          } else for (let q = 0; q < 4; q++) {
            SI.push(skinIndex.getComponent(i, q));
            SW.push(skinWeight.getComponent(i, q));
          }
        }
      }
      N[j * 3] += n.x;
      N[j * 3 + 1] += n.y;
      N[j * 3 + 2] += n.z;
      map[i] = j;
    }
    const ix = geometry.index ? geometry.index.array : null;
    const count = ix ? ix.length : position.count;
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < count; i += 3) {
      let a = map[ix ? ix[i] : i];
      let b = map[ix ? ix[i + 1] : i + 1];
      let c = map[ix ? ix[i + 2] : i + 2];
      if (at[a] === at[b] || at[b] === at[c] || at[a] === at[c]) continue; // shrunk to nothing
      if (flip) [b, c] = [c, b];
      while (a > b || a > c) [a, b, c] = [b, c, a];
      const k = (a * 200000 + b) * 200000 + c;
      if (seen.has(k)) continue;
      seen.add(k);
      index.push(a, b, c);
    }
  }
  for (const c of at) P.push(c[0] / c[3], c[1] / c[3], c[2] / c[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.normalizeNormals();
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  }
  g.setIndex(index);
  return shave(g, h * 0.16);
}

// bright at the edges, thin in the middle, a little light from above
const glass = (uniforms) => new THREE.ShaderMaterial({
  uniforms,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    #include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN;
    varying vec3 vV;
    varying float vUp;
    void main() {
      #include <skinbase_vertex>
      #include <beginnormal_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      vN = normalMatrix * objectNormal;
      vUp = (modelMatrix * vec4(objectNormal, 0.0)).y;
      vV = -mvPosition.xyz;
    }`,
  fragmentShader: `
    uniform vec3 tint;
    uniform float strength;
    varying vec3 vN;
    varying vec3 vV;
    varying float vUp;
    void main() {
      float edge = pow(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.8);
      float light = 0.5 + 0.5 * clamp(vUp, -1.0, 1.0);
      vec3 c = mix(tint * (0.22 + 0.7 * light), mix(tint, vec3(1.0), 0.45) * 1.15, edge);
      gl_FragColor = vec4(c, clamp((0.42 + 0.16 * light + 0.45 * edge) * strength, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export class Ghost {
  constructor(bike, kit, { small = false } = {}) {
    this.car = !!bikeOf(bike.userData.bike).car;
    this.room = ROOM[this.car ? 'car' : 'bike'];
    this.h = (small ? 0.021 : 0.016) * (this.car ? 1.7 : 1);
    this.uniforms = { tint: { value: new THREE.Color() }, strength: { value: 0 } };
    this.mat = glass(this.uniforms);
    // drawn first, so that only the nearest surface shows
    this.solid = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    this.group = new THREE.Group();
    this.group.name = 'Ghost';
    this.group.visible = false;
    this.roll = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.roll);
    this.roll.add(this.body);

    // the stock bike, whatever is fitted to the real one
    const fitted = new Set([...kit.parts.values()].flat());
    bike.updateWorldMatrix(true, true);
    const home = bike.matrixWorld.clone().invert();
    const collect = (o, list, inv) => {
      if (o.name === 'Rider' || fitted.has(o)) return list;
      if (o.isMesh && (o.visible || o.userData.off)) list.push({ geometry: o.geometry, matrix: inv.clone().multiply(o.matrixWorld) });
      if (o.isMesh || o.visible) for (const c of o.children) if (!this.wheels?.includes(c)) collect(c, list, inv);
      return list;
    };
    const wheels = (this.car ? CAR_WHEELS : ['FrontWheel', 'RearWheel']).map((n) => bike.getObjectByName(n));
    this.turn = wheels.map((w) => {
      const m = this.#mesh(simplify(collect(w, [], w.matrixWorld.clone().invert()), this.h));
      m.position.copy(new THREE.Vector3().setFromMatrixPosition(home.clone().multiply(w.matrixWorld)));
      return m;
    });
    if (this.car) for (const m of this.turn) m.rotation.order = 'YXZ'; // it rolls, and what rolls is steered
    this.wheels = wheels;
    this.#mesh(simplify(collect(bike, [], home), this.h));

    this.beside = 0; // pushed aside to leave room for the real bike, m
    this.side = 1;
    this.shown = 0; // fades in and out
    this.v = 0;
    this.a = 0;
    this.spin = 0;
    this.ds = 0;
  }

  #mesh(geometry, make = (m) => new THREE.Mesh(geometry, m), looks = [this.solid, this.mat]) {
    const g = new THREE.Group();
    looks.forEach((m, i) => {
      const o = make(m);
      o.renderOrder = 5 + i;
      o.frustumCulled = !o.isSkinnedMesh;
      g.add(o);
    });
    this.body.add(g);
    return g;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
      o.skeleton?.dispose();
    });
  }

  // the same rider on the same seat, with bones of its own
  addRider(rider) {
    if (this.rider || this.car) return; // the driver is part of the car
    const parts = [];
    rider.group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isSkinnedMesh) parts.push({ geometry: o.geometry, matrix: new THREE.Matrix4() });
      else {
        o.updateMatrix();
        const bone = rider.bones.indexOf(o.parent);
        parts.push({ geometry: o.geometry, bone: Math.max(0, bone), matrix: bone < 0 ? o.matrix.clone() : rider.rest.F[BONES[bone]].clone().multiply(o.matrix) });
      }
    });
    const geometry = simplify(parts, this.h * 1.1, true);
    this.bones = BONES.map((n) => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrix.copy(rider.rest.F[n]);
      return b;
    });
    const skeleton = new THREE.Skeleton(this.bones, rider.skeleton.boneInverses.map((m) => m.clone()));
    once(skeleton);
    this.rider = this.#mesh(geometry, (m) => {
      const o = new THREE.SkinnedMesh(geometry, m);
      o.bind(skeleton, new THREE.Matrix4());
      return o;
    }, [this.solid.clone(), glass(this.uniforms)]); // see LightBike: a material for one kind of mesh
    this.rider.add(...this.bones);
  }

  pose(s) {
    if (!this.rider) return;
    const { F } = solvePose(s, undefined, true);
    BONES.forEach((n, i) => this.bones[i].matrix.copy(F[n]));
  }

  // level with the real bike again, or gone
  restart() {
    this.shown = 0;
    this.v = NaN;
    this.near = false;
  }

  // p: from LapPath.at, or null for nothing to show; sim: the real bike.
  // want: 0..1, how clearly to show it.
  update(p, sim, camera, want, dt) {
    if (!p) want = 0;
    this.shown += clamp(want - this.shown, -dt * 2.5, dt * 2.5);
    this.group.visible = this.shown > 0.01 && !!p;
    if (!this.group.visible) {
      this.v = NaN;
      return;
    }
    // how hard it speeds up or brakes, for the rider
    const jump = !(this.v >= 0);
    const a = jump || !dt ? 0 : clamp((p.v - this.v) / dt, -11, 9);
    this.a += (a - this.a) * (jump ? 1 : 1 - Math.exp(-dt * 7));
    this.v = p.v;

    // two bikes in one place: the ghost moves over to where there is room
    const len = sim.track.length;
    const ds = p.s - sim.pos.s - Math.round((p.s - sim.pos.s) / len) * len;
    const { beside, close: [level, past], clear: [gone, whole], wide: [slim, long] } = this.room;
    const close = 1 - smoothstep(Math.abs(ds), level, past);
    const gap = p.off - sim.pos.off;
    if (close > 0 && !this.near) {
      this.side = Math.abs(gap) > 0.25 ? Math.sign(gap) : sim.pos.off > 0 ? -1 : 1;
      if (Math.abs(sim.pos.off + this.side * beside) > ROAD_HALF) this.side *= -1;
    }
    this.near = close > 0;
    this.ds = ds; // metres ahead of the real bike
    const push = close * Math.max(0, beside - this.side * gap) * this.side;
    this.beside += (push - this.beside) * (jump ? 1 : 1 - Math.exp(-dt * 4));

    const { group, roll, body } = this;
    const tilt = this.car ? 0 : p.lean - p.bank; // against the road
    group.position.set(p.x + Math.sin(p.mid) * this.beside, p.y - Math.tan(p.bank) * this.beside, p.z + Math.cos(p.mid) * this.beside);
    group.rotation.set(p.bank, p.yaw, p.slope, 'YZX');
    roll.rotation.x = tilt;
    roll.position.z = -0.085 * Math.sin(tilt);
    // a leaning tyre rests on the side of its crown
    const up = 1 / Math.cos(tilt) - 1;
    const yf = R_FRONT + CROWN.f * up - FA.y;
    const yr = R_REAR + CROWN.r * up - RA.y;
    const dive = clamp(-this.a * 0.0022, -0.008, 0.02);
    body.rotation.z = (yf - yr) / (FA.x - RA.x) - dive;
    body.position.y = yr - RA.x * body.rotation.z;
    this.spin = (this.spin + p.v * dt) % 1000;
    this.turn.forEach((w, i) => {
      const front = this.car ? i < 2 : i === 0;
      w.rotation.z = -this.spin / (front ? R_FRONT : R_REAR);
      if (this.car && front) w.rotation.y = -Math.atan((FA.x - RA.x) * p.k);
    });
    // never a wall in front of the camera, also not of one with a long lens
    const { x, z } = camera.position;
    const [gx, gz, bx, bz] = [group.position.x - x, group.position.z - z, sim.x - x, sim.z - z];
    const d = Math.hypot(gx, gz);
    const frame = 2 * d * Math.tan((camera.fov * Math.PI) / 360); // metres from top to bottom, there
    let clear = smoothstep(d, gone, whole) * smoothstep(frame, 1.2, 2.6);
    // nor over the bike itself, when it is between that and the camera
    const far = Math.hypot(bx, bz) || 1;
    const along = (gx * bx + gz * bz) / far;
    const wide = slim + (long * Math.abs(bx * Math.sin(sim.yaw) + bz * Math.cos(sim.yaw))) / far; // seen from the side
    const across = Math.abs(gx * bz - gz * bx) / far;
    clear *= 1 - 0.8 * smoothstep(far - along, 0.4, 1.1) * smoothstep(along, 0, 1) * (1 - smoothstep(across, wide * 0.55, wide));
    this.uniforms.strength.value = this.shown * (0.12 + 0.88 * clear);
  }
}
