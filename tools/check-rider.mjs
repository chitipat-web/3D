// Checks the rider: clean geometry, limbs that keep their length, hands on
// the bars, feet on the pegs, and nothing through the road in a corner.
import * as THREE from 'three';
import { Rider } from '../src/rider.js';
import { solvePose, BODY, BALL, BONES, TOUCH } from '../src/rider-pose.js';
import { useLayout } from '../src/layout.js';
import { isBike } from '../src/bikes.js';
//   node tools/check-rider.mjs [bike]
const ON = process.argv.find(isBike) || 'zx6r';

let bad = 0;
const fail = (m) => {
  bad++;
  console.log('FAIL', m);
};
const near = (a, b, tol, m) => Math.abs(a - b) <= tol || fail(`${m}: ${a.toFixed(4)}, should be ${b.toFixed(4)}`);
const { smoothstep } = THREE.MathUtils;

const rider = new Rider({ detail: 1.35 });
let triangles = 0;
const meshes = [];
rider.group.traverse((o) => {
  if (!o.isMesh) return;
  meshes.push(o);
  const g = o.geometry;
  const n = g.attributes.position.count;
  triangles += g.index.count / 3;
  if (!g.index.count) fail(`${o.name}: empty`);
  for (const [k, a] of Object.entries(g.attributes)) if (!a.array.every(Number.isFinite)) fail(`${o.name}: bad number in ${k}`);
  for (const i of g.index.array) if (i >= n) { fail(`${o.name}: index out of range`); break; }
  // triangles face the way their normals point (a few at sharp rims do not)
  const [p, q, r, u, v, w] = Array.from({ length: 6 }, () => new THREE.Vector3());
  let wrong = 0;
  for (let t = 0; t < g.index.count; t += 3) {
    const ids = [0, 1, 2].map((c) => g.index.getX(t + c));
    p.fromBufferAttribute(g.attributes.position, ids[0]);
    q.fromBufferAttribute(g.attributes.position, ids[1]).sub(p);
    r.fromBufferAttribute(g.attributes.position, ids[2]).sub(p);
    u.crossVectors(q, r);
    v.set(0, 0, 0);
    for (const i of ids) v.add(w.fromBufferAttribute(g.attributes.normal, i));
    if (u.lengthSq() > 1e-16 && u.normalize().dot(v.normalize()) < -0.3) wrong++;
  }
  if (wrong > (g.index.count / 3) * 0.03) fail(`${o.name}: ${wrong} triangles face inwards`);
  const s = g.attributes.skinWeight;
  if (s) for (let i = 0; i < s.count; i++) if (Math.abs(s.getX(i) + s.getY(i) + s.getZ(i) + s.getW(i) - 1) > 1e-4) { fail(`${o.name}: weights do not add up`); break; }
});

useLayout(ON);
const { grip, peg } = TOUCH[ON];

// lowest point of the rider above the road with the bike leaned over
const lowest = (lean) => {
  const roll = new THREE.Matrix4().makeRotationX(lean);
  const p = new THREE.Vector3();
  let min = [9, ''];
  rider.group.updateMatrixWorld(true);
  rider.skeleton.update();
  for (const m of meshes) {
    for (let i = 0; i < m.geometry.attributes.position.count; i += 3) {
      m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).applyMatrix4(roll);
      if (p.y < min[0]) min = [p.y, m.name];
    }
  }
  return min;
};

const poses = {
  rest: {}, foot: { tuck: 0, foot: 1 }, tuck: { tuck: 1 }, brake: { tuck: 0.3, brake: 1 }, steer: { steer: 0.3 },
};
for (const deg of [-52, -40, -20, 20, 40, 52]) {
  const lean = (deg * Math.PI) / 180;
  poses[`lean ${deg}`] = { tuck: 0.3, hang: Math.sign(lean) * smoothstep(Math.abs(lean), 0.14, 0.76), headRoll: -lean * 0.5, headYaw: -lean * 0.6, lean };
}
const rows = [];
for (const [name, s] of Object.entries(poses)) {
  const { J, F } = solvePose(s);
  for (const b of BONES) if (!F[b].elements.every(Number.isFinite)) fail(`${name}: ${b} is not a number`);
  for (const n of ['R', 'L']) {
    near(J['shoulder' + n].distanceTo(J['elbow' + n]), BODY.upperArm, 1e-3, `${name}: upper arm ${n}`);
    near(J['elbow' + n].distanceTo(J['wrist' + n]), BODY.foreArm, 1e-3, `${name}: forearm ${n}`);
    near(J['hip' + n].distanceTo(J['knee' + n]), BODY.thigh, 1e-3, `${name}: thigh ${n}`);
    near(J['knee' + n].distanceTo(J['ankle' + n]), BODY.shin, 1e-3, `${name}: shin ${n}`);
  }
  // measured on the bike: grip centres, and the tops of the footpegs
  if (!s.steer) for (const z of [1, -1]) {
    const hand = new THREE.Vector3().setFromMatrixPosition(F[z > 0 ? 'handR' : 'handL']);
    near(hand.distanceTo(new THREE.Vector3(grip.x, grip.y, z * grip.z)), 0, 0.02, `${name}: hand ${z > 0 ? 'R' : 'L'} off the grip`);
  }
  for (const [n, y] of [['R', peg[1].y - 0.0085], ['L', peg[-1].y - 0.0085]]) {
    if (n === 'L' && s.foot) continue;
    const ball = BALL.clone().applyMatrix4(F['foot' + n]);
    if (Math.abs(ball.x - peg[1].x) > 0.042 || ball.y - y < -0.012 || ball.y - y > 0.03) fail(`${name}: foot ${n} off the peg (${ball.toArray().map((v) => v.toFixed(3))})`);
  }
  rider.pose(s);
  const [y, part] = lowest(s.lean || 0);
  rows.push(`${name} ${(y * 100).toFixed(1)} cm (${part})`);
  if (y < -0.012) fail(`${name}: ${part} is ${(-y * 100).toFixed(1)} cm under the road`);
}
console.log('lowest point:', rows.join(', '));
console.log(`${meshes.length} meshes, ${triangles} triangles`);
console.log(bad ? `${bad} problem(s)` : 'rider OK');
process.exit(bad ? 1 : 0);
