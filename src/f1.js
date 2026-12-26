// A Formula One car to the rules of 2026, made here from nothing but numbers.
import * as THREE from 'three';
import { bodySkins, buildBody } from './f1-body.js';
import { buildFloor } from './f1-floor.js';
import { buildFrontWing, buildRearWing, buildTail } from './f1-wings.js';
import { buildCockpit, buildSteeringWheel, buildDriver, buildHands, steerCockpit } from './f1-cockpit.js';
import { buildCorners } from './f1-wheels.js';
import { NUMBER, f1Materials, applyF1Livery, paintTyres } from './f1-paint.js';
import { weave } from './accessory-parts.js';

export function buildF1({ livery = 'naga' } = {}) {
  const M = f1Materials();
  const root = new THREE.Group();
  root.name = 'Formula_One_2026';
  const { group, tub, cover } = buildBody(M);
  const wheel = buildSteeringWheel(M);
  wheel.getObjectByName('SteeringFace').add(buildHands(M));
  root.add(group, buildFloor(M), buildFrontWing(M), buildRearWing(M), buildTail(M), buildCorners(M), buildCockpit(M), buildDriver(M), wheel);
  const woven = new Set([M.carbon, M.carbonGloss, M.legs]);
  root.traverse((o) => {
    if (o.isMesh && woven.has(o.material)) o.geometry = weave(o.geometry, o.material === M.carbon ? 0.05 : 0.036);
  });
  steerCockpit(root, 0);
  root.userData.materials = M;
  root.userData.bike = 'f1';
  root.userData.skins = { tub, cover };
  root.userData.compound = 'medium';
  root.userData.livery = applyF1Livery(M, livery, root.userData.skins, 'medium');
  // other tyres: only their walls are painted anew
  root.userData.tyres = (compound) => {
    if (compound === root.userData.compound) return;
    root.userData.compound = compound;
    paintTyres(M, compound);
  };
  // the race number: on the nose, the sides and the engine cover
  root.userData.number = NUMBER;
  return root;
}
export const paintF1 = (root, id) => (root.userData.livery = applyF1Livery(root.userData.materials, id, root.userData.skins, root.userData.compound, root.userData.number));
