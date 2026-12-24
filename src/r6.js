// Yamaha YZF-R6 (2017-2020) - procedural three.js model.
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { FA, RA, withLayout } from './layout.js';
import { buildRearBrake } from './chassis.js';
import { buildChain } from './frame.js';
import { buildControls } from './controls.js';
import { sportWheel } from './sport-parts.js';
import { buildR6Body } from './r6-body.js';
import { buildR6Seat, buildR6Tail, buildR6Subframe, buildR6PlateHolder } from './r6-rear.js';
import { buildR6Screen, buildR6Face, buildR6Mirrors } from './r6-nose.js';
import { R6_WHEEL, buildR6Frame, buildR6Swingarm, buildR6Shock, buildR6Engine, buildR6Exhaust, buildR6FootControls, buildR6Fork, buildR6FrontBrakes } from './r6-mech.js';
import { buildR6TankDetails, buildR6Bolts } from './r6-details.js';
import { buildR6Instruments } from './r6-cockpit.js';
import { r6Materials, applyR6Livery } from './r6-paint.js';

export function buildR6({ livery = 'r6blue' } = {}) {
  return withLayout('r6', () => {
    const M = r6Materials(createMaterials());
    const root = new THREE.Group();
    root.name = 'Yamaha_YZF-R6_2017';
    const front = sportWheel(M, true, R6_WHEEL);
    front.position.copy(FA);
    const rear = sportWheel(M, false, R6_WHEEL);
    rear.position.copy(RA);
    root.add(front, rear, buildR6FrontBrakes(M), buildRearBrake(M), buildR6Fork(M));
    // the bars sit where the ZX-6R's do, 6 mm further back
    const bars = withLayout('zx6r', () => buildControls(M, { lobes: 14, lock: [0.032, -0.036] }));
    bars.position.set(-0.006, 0.003, 0);
    root.add(bars);
    for (const f of [buildR6Frame, (m) => buildR6Swingarm(m).grp, buildChain, buildR6Shock, buildR6FootControls, buildR6Engine, buildR6Exhaust]) root.add(f(M));
    for (const f of [buildR6Body, buildR6Seat, buildR6Tail, buildR6Subframe, buildR6PlateHolder, buildR6Screen, buildR6Face, buildR6Mirrors, buildR6Instruments, buildR6TankDetails, buildR6Bolts]) root.add(f(M));
    root.userData.materials = M;
    root.userData.bike = 'r6';
    root.userData.livery = applyR6Livery(M, livery);
    return root;
  });
}
