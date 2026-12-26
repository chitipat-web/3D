// How the rider sits: joint positions and bone frames in the bike's own
// coordinates, solved from the contact points (grips, pegs, seat, ground).
import * as THREE from 'three';
import { BIKE, SD, steerAt } from './layout.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep, degToRad: rad } = THREE.MathUtils;

// lengths in metres, a rider of about 1.75 m
export const BODY = { spine: 0.49, shoulder: 0.168, upperArm: 0.285, foreArm: 0.262, hip: 0.092, thigh: 0.425, shin: 0.415 };
export const BONES = ['pelvis', 'spine', 'chest', 'head', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'];
// height of the knee joint with its slider just clear of the road
const KNEE_ROOM = 0.105;
export const BALL = v3(0.122, -0.092, 0); // sole under the ball of the foot, from the ankle

// Contact points measured on the models: middle of the right grip, tops of the
// pegs, height of the seat along the bike, and how much further back than on the
// ZX-6R one sits because of the tank.
export const TOUCH = {
  zx6r: {
    grip: v3(0.3715, 0.8565, 0.257), peg: { 1: v3(-0.308, 0.4085, 0.212), '-1': v3(-0.299, 0.3885, -0.212) }, back: 0,
    seat: [[-0.52, 0.9], [-0.45, 0.87], [-0.4, 0.851], [-0.35, 0.839], [-0.3, 0.829], [-0.25, 0.826]],
  },
  r6: {
    grip: v3(0.3655, 0.8595, 0.257), peg: { 1: v3(-0.322, 0.4165, 0.212), '-1': v3(-0.322, 0.4165, -0.212) }, back: 0.018,
    seat: [[-0.52, 0.879], [-0.45, 0.855], [-0.4, 0.842], [-0.35, 0.834], [-0.3, 0.83], [-0.25, 0.826]],
  },
  cbr600rr: {
    grip: v3(0.3535, 0.867, 0.257), peg: { 1: v3(-0.296, 0.389, 0.212), '-1': v3(-0.296, 0.389, -0.212) }, back: 0.014,
    seat: [[-0.52, 0.872], [-0.45, 0.855], [-0.4, 0.842], [-0.35, 0.833], [-0.3, 0.827], [-0.25, 0.825]],
  },
};
const GRIP_AXIS = v3(-0.305, -0.303, 0.903).normalize();
function seatHeight(SEAT, x) {
  for (let i = 1; i < SEAT.length; i++) if (x <= SEAT[i][0]) {
    const [a, b] = [SEAT[i - 1], SEAT[i]];
    return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1));
  }
  return SEAT[SEAT.length - 1][1];
}

// What a pose is worked out with: new for each, or the same things again and again.
const [vs, ms] = [[], []];
let [lent, usedV, usedM] = [false, 0, 0];
const vec = (x, y, z) => (lent ? (vs[usedV++] ??= v3(0, 0, 0)).set(x, y, z) : v3(x, y, z));
const same = (v) => vec(v.x, v.y, v.z);
const mat = () => (lent ? (ms[usedM++] ??= new THREE.Matrix4()) : new THREE.Matrix4());

// frame with X along dir and Z as close as possible to side
function frame(origin, dir, side) {
  const x = same(dir).normalize();
  const y = vec(0, 0, 0).crossVectors(side, x).normalize();
  const z = vec(0, 0, 0).crossVectors(x, y);
  return mat().makeBasis(x, y, z).setPosition(origin);
}

// middle joint of a two-bone limb, bent towards the pole
function bend(a, b, l1, l2, pole) {
  const d = same(b).sub(a);
  const L = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9985);
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const p = same(pole).addScaledVector(d, -pole.dot(d)).normalize();
  return same(a).addScaledVector(d, x).addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
}

// s: { tuck 0..1, hang -1..1 (+ to the right), brake 0..1, foot 0..1 (left
// foot on the ground), steer, headYaw, headRoll, headPitch }; on: which bike
// brief: the result is for now only, the next one is written over it. For whoever
// asks for one with every picture: a page that leaves nothing behind has no
// pauses to clear up in.
export function solvePose(s, on = BIKE, brief = false) {
  lent = brief;
  usedV = usedM = 0;
  const { tuck = 0.4, hang = 0, brake = 0, foot = 0, steer = 0, headYaw = 0, headRoll = 0, headPitch = 0, breathe = 0, lean = 0 } = s;
  const aside = Math.abs(hang);
  const J = {};
  const F = {};
  const { grip, peg, seat, back: further } = TOUCH[on];

  // --- pelvis and spine
  const px = lerp(-0.35, -0.42, tuck) + 0.02 * brake - 0.015 * aside - further;
  const P = (J.pelvis = vec(px, seatHeight(seat, px) + 0.088 - 0.022 * aside, 0.165 * hang - 0.045 * foot));
  const zp = vec(-0.26 * hang, -0.16 * hang + 0.07 * foot, 1).normalize();
  const zc = vec(-0.12 * hang, -0.2 * hang, 1).normalize();
  const pitch = rad(lerp(41, 18.5, tuck) + 7 * brake * (1 - 0.5 * tuck) - 3 * aside);
  const dir = vec(Math.cos(pitch), Math.sin(pitch), 0.2 * hang + 0.05 * foot).normalize();
  const C = (J.chest = same(P).addScaledVector(dir, BODY.spine));
  C.y += breathe * 0.003;

  // --- hands on the grips, which turn with the bars
  const turn = new THREE.Quaternion().setFromAxisAngle(SD, -steer);
  const head0 = steerAt(0);
  const hands = {};
  for (const side of [1, -1]) {
    const g = vec(grip.x, grip.y, grip.z * side).sub(head0).applyQuaternion(turn).add(head0);
    const ax = vec(GRIP_AXIS.x, GRIP_AXIS.y, GRIP_AXIS.z * side).applyQuaternion(turn); // outwards
    hands[side] = { g, ax };
  }
  const shoulder = (side) => same(C).addScaledVector(zc, side * BODY.shoulder).addScaledVector(dir, -0.012);
  const wrist = (side) => {
    const { g, ax } = hands[side];
    // the palm sits behind and above the bar, turned towards the shoulder
    const back = shoulder(side).sub(g);
    back.y -= 0.12;
    back.addScaledVector(ax, -back.dot(ax)).normalize();
    const flat = vec(-1, 0.05, 0);
    flat.addScaledVector(ax, -flat.dot(ax)).normalize();
    const w = flat.lerp(back, 0.62).normalize();
    hands[side].back = w;
    return same(g).addScaledVector(w, 0.09).addScaledVector(ax, -0.004);
  };
  // bring the shoulders in when an arm would not reach
  for (let i = 0; i < 5; i++) for (const side of [1, -1]) {
    const S = shoulder(side);
    const d = wrist(side).sub(S);
    const over = d.length() - (BODY.upperArm + BODY.foreArm) * 0.975;
    if (over > 0) C.addScaledVector(d.normalize(), over * 0.8);
  }
  // spine keeps its length; the pelvis follows
  const sp = same(C).sub(P);
  P.addScaledVector(same(sp).normalize(), sp.length() - BODY.spine);
  sp.normalize();
  const backUp = vec(0, 0, 0).crossVectors(zc, sp).normalize();
  const M = (J.spine = same(P).lerp(C, 0.45).addScaledVector(backUp, lerp(0.034, 0.045, tuck)));
  F.pelvis = frame(P, same(M).sub(P), zp);
  F.spine = frame(M, same(C).sub(M), same(zp).lerp(zc, 0.6));
  const cd = same(C).sub(M).normalize().addScaledVector(backUp, -0.1).normalize();
  F.chest = frame(C, cd, zc);

  // --- arms
  for (const side of [1, -1]) {
    const n = side > 0 ? 'R' : 'L';
    const S = (J['shoulder' + n] = shoulder(side));
    const W = (J['wrist' + n] = wrist(side));
    const inner = Math.max(0, hang * side);
    const outer = Math.max(0, -hang * side);
    const pole = vec(-0.25 - 0.2 * tuck, -0.62 - 0.35 * inner + 0.6 * outer, side * (0.72 - 0.1 * tuck + 0.25 * inner));
    const E = (J['elbow' + n] = bend(S, W, BODY.upperArm, BODY.foreArm, pole));
    F['arm' + n] = frame(S, same(E).sub(S), vec(0, 0, 0).crossVectors(same(E).sub(S), pole).negate());
    F['fore' + n] = frame(E, same(W).sub(E), vec(0, 0, 0).crossVectors(same(W).sub(E), pole).negate());
    const { g, ax, back } = hands[side];
    // hand frame: X from the wrist to the bar, Z outwards along the bar
    F['hand' + n] = frame(g, same(back).negate(), same(ax).multiplyScalar(side));
  }

  // --- legs
  for (const side of [1, -1]) {
    const n = side > 0 ? 'R' : 'L';
    const H = (J['hip' + n] = same(P).addScaledVector(zp, side * BODY.hip));
    const inner = Math.max(0, hang * side);
    const outer = Math.max(0, -hang * side);
    const down = side < 0 ? foot : 0;
    // foot on the peg, heel up; or on its toes on the ground
    const yaw = -side * rad(9 + 24 * inner - 3 * outer + 6 * down);
    const tip = rad(-17 - 6 * inner - 6 * down);
    const toe = vec(Math.cos(tip) * Math.cos(yaw), Math.sin(tip), -Math.sin(yaw) * Math.cos(tip));
    const fz = vec(Math.sin(yaw), 0, Math.cos(yaw)).addScaledVector(vec(0, 1, 0), -side * 0.16 * inner);
    const k = down * down * (3 - 2 * down);
    const ball = same(peg[side]).lerp(vec(-0.205, 0.012, side * 0.335), k);
    ball.z += side * 0.07 * Math.sin(Math.PI * k);
    ball.y += 0.03 * Math.sin(Math.PI * k);
    const R = frame(ball, toe, fz);
    const A = (J['ankle' + n] = same(BALL).negate().applyMatrix4(R));
    F['foot' + n] = R.setPosition(A);
    const pole = vec(lerp(1, 0.55, inner), lerp(0.42, 0.12, inner) + 0.1 * outer, side * (0.34 + 0.95 * inner - 0.14 * outer + 0.12 * down));
    let K = bend(H, A, BODY.thigh, BODY.shin, pole);
    // leaned over, the inside knee opens only until its slider skims the road
    const room = (k) => k.y * Math.cos(lean) - k.z * Math.sin(lean) - KNEE_ROOM;
    if (inner > 0 && room(K) < 0) {
      const shut = vec(0.75, 0.75, side * 0.1);
      let [a, b] = [0, 1];
      for (let i = 0; i < 14; i++) {
        const m = (a + b) / 2;
        K = bend(H, A, BODY.thigh, BODY.shin, same(pole).lerp(shut, m));
        if (room(K) < 0) a = m;
        else b = m;
      }
      pole.lerp(shut, b);
    }
    J['knee' + n] = K;
    F['thigh' + n] = frame(H, same(K).sub(H), vec(0, 0, 0).crossVectors(same(K).sub(H), pole));
    F['shin' + n] = frame(K, same(A).sub(K), vec(0, 0, 0).crossVectors(same(A).sub(K), pole));
  }

  // --- head: looks where the bike goes, more upright than the bike
  const H = (J.head = same(C).add(vec(lerp(0.105, 0.168, tuck), lerp(0.178, 0.112, tuck) - 0.015 * aside, 0.045 * hang)));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(headRoll, headYaw, headPitch + rad(lerp(-3, 2, tuck)), 'XYZ'));
  F.head = mat().makeRotationFromQuaternion(q).setPosition(H);
  return { J, F };
}

// How a rider moves with the bike: down behind the screen on the straights, up
// under braking, off the inside of the seat in corners, and a foot on the
// ground at a standstill. body: what is remembered between frames.
export const newBody = () => ({ tuck: 0, hang: { x: 0, v: 0 }, foot: 1, brake: 0, roll: 0, yaw: 0 });
// t: a clock for breathing and shaking
export function bodyPose(body, { v, thr, brk, lean, bank = 0, kappa, squat = 0, steer = 0 }, dt, calm, t) {
  const ease = (k, to, rate) => (body[k] += (to - body[k]) * (1 - Math.exp(-dt * rate)));
  const straight = 1 - smoothstep(Math.abs(lean), 0.12, 0.5);
  const still = v < 1.4 && thr < 0.05;
  ease('brake', brk * smoothstep(v, 6, 20), 6);
  ease('tuck', v < 5 ? 0 : 0.3 + 0.7 * smoothstep(v, 26, 46) * straight * (brk > 0.05 ? 0 : 1), brk > 0.05 ? 5 : 2.4);
  ease('foot', still ? 1 : 0, still ? 5 : 3.2);
  const want = Math.sign(lean) * smoothstep(Math.abs(lean), 0.14, 0.76);
  body.hang.v += (42 * (want - body.hang.x) - 11.5 * body.hang.v) * dt;
  body.hang.x = clamp(body.hang.x + body.hang.v * dt, -1.05, 1.05);
  ease('roll', -lean * 0.5, 7);
  ease('yaw', -clamp(kappa * (6 + v * 0.55), -0.6, 0.6), 7);
  const shake = calm ? 0 : clamp(v / 70, 0, 1);
  return {
    tuck: body.tuck,
    hang: body.hang.x,
    lean: lean - bank, // against the road, so that a knee clears it
    brake: body.brake,
    foot: body.foot,
    steer,
    headYaw: body.yaw,
    headRoll: body.roll + Math.sin(t * 23) * 0.006 * shake,
    headPitch: Math.sin(t * 29 + 1) * 0.005 * shake - squat * 0.4,
    breathe: Math.sin(t * 2.1) + shake * Math.sin(t * 37) * 0.5,
  };
}
