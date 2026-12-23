// The rider coming off: from the riding pose into a slide along the road.
// Works on the same bones as rider-pose.js, by turning each one and keeping
// the lengths between them.
import * as THREE from 'three';
import { BONES } from './rider-pose.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const tmp = v3(0, 0, 0);
const { clamp, smoothstep } = THREE.MathUtils;
const PARENT = { spine: 'pelvis', chest: 'spine', head: 'chest' };
for (const n of ['R', 'L']) Object.assign(PARENT, { ['arm' + n]: 'chest', ['fore' + n]: 'arm' + n, ['hand' + n]: 'fore' + n, ['thigh' + n]: 'pelvis', ['shin' + n]: 'thigh' + n, ['foot' + n]: 'shin' + n });
// half the thickness of the body around each joint, m
const THICK = { pelvis: 0.1, spine: 0.08, chest: 0.08, head: 0.12, armR: 0.06, armL: 0.06, foreR: 0.05, foreL: 0.05, handR: 0.05, handL: 0.05, thighR: 0.1, thighL: 0.1, shinR: 0.068, shinL: 0.068, footR: 0.05, footL: 0.05 };
const TOE = v3(0.16, -0.075, 0); // of the boot, from the ankle
const TRUNK = ['pelvis', 'spine', 'chest', 'head', 'armR', 'armL', 'thighR', 'thighL'];

// a turn with X along dir and Z close to side
const turn = (dir, side) => {
  const x = dir.clone().normalize();
  const y = v3(0, 0, 0).crossVectors(side, x).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, v3(0, 0, 0).crossVectors(x, y)));
};
// a limb: its bend points towards the pole
const limb = (dir, pole, flip = 1) => turn(dir, v3(0, 0, 0).crossVectors(dir, pole).multiplyScalar(flip));

// On the back, feet towards +X, face up, right hand towards +Z. k: loose arms
// and legs moving a little as the road goes by, -1..1.
function lying(k) {
  const Q = {
    pelvis: turn(v3(-1, 0.02, 0), v3(0, 0, 1)),
    spine: turn(v3(-1, 0.04, 0), v3(0, 0, 1)),
    chest: turn(v3(-1, 0.1, 0), v3(0, 0, 1)),
    head: turn(v3(0.42, 0.9, 0.16 * k), v3(0, 0, 1)),
  };
  for (const s of [1, -1]) {
    const n = s > 0 ? 'R' : 'L';
    const m = s * k;
    const arm = v3(s > 0 ? 0.35 : -0.15, 0.03, s * 0.9);
    const fore = v3(0.75 + 0.1 * m, 0.16 + 0.1 * m, s * (s > 0 ? 0.5 : 0.75));
    Q['arm' + n] = limb(arm, v3(0, -1, 0), -1);
    Q['fore' + n] = limb(fore, v3(0, -1, 0), -1);
    Q['hand' + n] = turn(fore.clone().add(v3(0.1, -0.1, 0)), v3(-1, 0, 0.6 * s));
    const up = s > 0 ? 0.5 + 0.12 * k : 0.16 - 0.08 * k; // one knee up
    Q['thigh' + n] = limb(v3(0.95, up, s * 0.24), v3(0, 1, 0));
    Q['shin' + n] = limb(v3(0.95, -up * 1.02, s * 0.1), v3(0, 1, 0));
    Q['foot' + n] = turn(v3(0.55, 0.8, s * 0.4), v3(-0.2, 0, 1));
  }
  return Q;
}

export class Tumble {
  // rider: see rider.js; from: where the bike was, as a matrix; fall: from
  // ride-real.js; yaw: way it was going; v: m/s
  constructor(rider, from, fall, yaw, v) {
    this.rider = rider;
    const { kind, side } = fall;
    this.start = {};
    this.offset = {};
    const at = new THREE.Matrix4();
    for (const n of BONES) {
      at.multiplyMatrices(from, rider.byName[n].matrix);
      this.start[n] = { p: v3(0, 0, 0).setFromMatrixPosition(at), q: new THREE.Quaternion().setFromRotationMatrix(at) };
    }
    for (const [n, up] of Object.entries(PARENT)) this.offset[n] = this.start[n].p.clone().sub(this.start[up].p).applyQuaternion(this.start[up].q.clone().invert());
    this.pos = this.start.pelvis.p.clone();
    const fwd = v3(Math.cos(yaw), 0, -Math.sin(yaw));
    const right = v3(Math.sin(yaw), 0, Math.cos(yaw));
    const thrown = kind === 'high' || kind === 'over';
    // off to the inside in a slide, over the top when thrown, off the back in a wheelie
    const [along, aside, up] = thrown ? [v + 0.8, side * 1.7, 2.6] : kind === 'loop' ? [Math.max(1, v - 2.2), side * 0.9, 0.8] : [Math.max(1, v - 1.2), side * 2.3, 0.2];
    this.v = fwd.multiplyScalar(along).addScaledVector(right, aside);
    this.up = up;
    this.yaw = yaw - side * 0.25; // feet first
    this.spin = side * (thrown ? 2.2 : -0.9);
    this.roll = 0;
    this.rolls = thrown ? side * 2 * Math.PI : side * 0.5; // rolls over once when thrown
    this.speed = along;
    this.time = 0;
    this.down = false;
    this.group = rider.group;
    this.home = this.group.parent;
  }

  // off-road: slows down sooner; keep(pos) holds it this side of the barrier;
  // ground(x, z): height of the road there
  update(dt, grass, keep, ground) {
    this.time += dt;
    const t = this.time;
    const { pos, v } = this;
    // through the air, then along the road
    this.up -= 9.81 * dt;
    pos.y += this.up * dt;
    const s = v.length();
    if (this.down) v.multiplyScalar(Math.max(0, s - (grass ? 6.5 : 5.3) * dt) / Math.max(s, 1e-6));
    pos.addScaledVector(v, dt);
    if (keep(pos)) v.multiplyScalar(0.4);
    const going = clamp(s / Math.max(this.speed, 4), 0, 1);
    this.yaw += this.spin * going * dt;
    this.roll += (this.rolls - this.roll) * (1 - Math.exp(-dt * 1.6));
    const w = smoothstep(t, 0, 0.6);
    const calm = clamp(s / 6, 0, 1);
    const Q = lying(Math.sin(t * 7) * calm * 0.8);
    const base = new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), this.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), this.roll));
    const q = {};
    const p = { pelvis: v3(0, 0, 0) };
    const reach = (n) => this.offset[n].clone().applyQuaternion(q[PARENT[n]]);
    for (const n of BONES) q[n] = this.start[n].q.clone().slerp(base.clone().multiply(Q[n]), w);
    // the trunk lands on the ground
    const floor = ground(pos.x, pos.z);
    const gx = ground(pos.x + 0.5, pos.z) - floor;
    const gz = ground(pos.x, pos.z + 0.5) - floor;
    const under = (q) => floor + 2 * (gx * q.x + gz * q.z); // the road below a joint
    let low = Infinity;
    for (const n of TRUNK) {
      if (PARENT[n]) p[n] = reach(n).add(p[PARENT[n]]);
      low = Math.min(low, p[n].y - THICK[n] - under(p[n]));
    }
    if (pos.y + low < 0) {
      pos.y = -low;
      this.up = Math.max(0, this.up);
      if (t > 0.1) this.down = true;
    }
    // arms and legs give way where they meet it
    const above = (bone, d, from, room) => {
      const l = d.length();
      const y = clamp(room + under(tmp.copy(from).add(d)) - pos.y - from.y, -l, l);
      if (d.y >= y) return d;
      const flat = Math.hypot(d.x, d.z) || 1e-6;
      const k = Math.sqrt(l * l - y * y) / flat;
      const to = v3(d.x * k, y, d.z * k);
      q[bone].premultiply(new THREE.Quaternion().setFromUnitVectors(d.normalize(), to.clone().normalize()));
      return to;
    };
    for (const n of BONES) if (!p[n]) p[n] = above(PARENT[n], reach(n), p[PARENT[n]], THICK[n]).add(p[PARENT[n]]);
    for (const n of ['footR', 'footL']) above(n, TOE.clone().applyQuaternion(q[n]), p[n], 0.03);
    this.group.position.copy(pos);
    const one = v3(1, 1, 1);
    for (const n of BONES) this.rider.byName[n].matrix.compose(p[n], q[n], one);
    this.sliding = this.down && s > 0.3;
  }
}
