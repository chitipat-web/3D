// Honda CBR600RR (2021 on) - procedural three.js model.
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { FA, RA, withLayout } from './layout.js';
import { buildChain } from './frame.js';
import { buildControls } from './controls.js';
import { sportWheel } from './sport-parts.js';
import { buildCBRBody } from './cbr-body.js';
import { CBR_WHEEL, buildCBRFrame, buildCBRSwingarm, buildCBRRearBrake, buildCBRShock, buildCBREngine, buildCBRExhaust, buildCBRFootControls, buildCBRFork, buildCBRFrontBrakes } from './cbr-mech.js';
import { buildCBRInstruments, buildCBRReservoir } from './cbr-cockpit.js';
import { buildCBRScreen, buildCBRFace, buildCBRSignals, buildCBRMirrors } from './cbr-nose.js';
import { buildCBRSeat, buildCBRTail, buildCBRSubframe, buildCBRPlateHolder } from './cbr-rear.js';
import { buildCBRDetails, buildCBRBolts } from './cbr-details.js';
import { cbrMaterials, applyCBRLivery } from './cbr-paint.js';

export function buildCBR600RR({ livery = 'cbrred' } = {}) {
  return withLayout('cbr600rr', () => {
    const M = cbrMaterials(createMaterials());
    const root = new THREE.Group();
    root.name = 'Honda_CBR600RR_2021';
    const front = sportWheel(M, true, CBR_WHEEL);
    front.position.copy(FA);
    const rear = sportWheel(M, false, CBR_WHEEL);
    rear.position.copy(RA);
    root.add(front, rear, buildCBRFrontBrakes(M), buildCBRRearBrake(M), buildCBRFork(M));
    // bars: the ZX-6R's, a little further back and higher
    const bars = withLayout('zx6r', () => buildControls(M, { lock: [0.046, 0], cup: false }));
    bars.position.set(-0.018, 0.0105, 0);
    root.add(bars, buildCBRReservoir(M));
    for (const f of [buildCBRFrame, (m) => buildCBRSwingarm(m).grp, buildChain, buildCBRShock, buildCBRFootControls, buildCBREngine, buildCBRExhaust]) root.add(f(M));
    for (const f of [buildCBRBody, buildCBRScreen, buildCBRFace, buildCBRSignals, buildCBRMirrors, buildCBRInstruments, buildCBRSeat, buildCBRTail, buildCBRSubframe, buildCBRPlateHolder, buildCBRDetails, buildCBRBolts]) root.add(f(M));
    root.userData.materials = M;
    root.userData.bike = 'cbr600rr';
    root.userData.livery = applyCBRLivery(M, livery);
    return root;
  });
}
