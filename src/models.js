// The bikes and the car as models: what builds each of them, and what paints it.
import * as THREE from 'three';
import { buildZX6R, LIVERIES, setLivery } from './zx6r.js';
import { buildR6 } from './r6.js';
import { R6_LIVERIES, applyR6Livery } from './r6-paint.js';
import { buildCBR600RR } from './cbr.js';
import { CBR_LIVERIES, applyCBRLivery } from './cbr-paint.js';
import { buildF1, paintF1 } from './f1.js';
import { F1_LIVERIES } from './f1-paint.js';
import { bikeOf } from './bikes.js';
import { scrap } from './scrap.js';

const MODELS = {
  zx6r: { build: buildZX6R, paints: LIVERIES, paint: setLivery },
  r6: { build: buildR6, paints: R6_LIVERIES, paint: (root, id) => (root.userData.livery = applyR6Livery(root.userData.materials, id)) },
  cbr600rr: { build: buildCBR600RR, paints: CBR_LIVERIES, paint: (root, id) => (root.userData.livery = applyCBRLivery(root.userData.materials, id)) },
  f1: { build: buildF1, paints: F1_LIVERIES, paint: paintF1 },
};

// that paint if the bike comes in it, or its first one
export const paintFor = (id, paint) => (bikeOf(id).liveries.includes(paint) ? paint : bikeOf(id).liveries[0]);
export const paintOf = (id, paint) => MODELS[bikeOf(id).id].paints[paintFor(id, paint)];

export function buildBike(id, paint) {
  const { id: kind } = bikeOf(id);
  const root = MODELS[kind].build({ livery: paintFor(kind, paint) });
  root.userData.bike = kind;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !o.material.transparent && o.name !== 'GaugeNeedle';
    o.receiveShadow = true;
  });
  return root;
}

// -> what the paint is called, and its colours
export function paintBike(root, paint) {
  const kind = root.userData.bike;
  return MODELS[kind].paint(root, paintFor(kind, paint));
}

// The shapes of a bike that is not needed any more, off the graphics card. Its
// materials keep the programs that the next one may use, so those come later.
export function scrapShapes(root) {
  root.traverse((o) => o.geometry?.dispose());
}
// kit: the accessories that were made for it. An iPhone gives a page only so
// much room for canvases, and takes its time to clear away the old ones.
export function scrapPaint(root, kit) {
  const had = new Set();
  const drop = (m) => {
    if (!m?.isMaterial || had.has(m)) return;
    had.add(m);
    for (const t of Object.values(m)) if (t instanceof THREE.Texture) {
      scrap(t);
    }
    m.dispose();
  };
  root.traverse((o) => [o.material ?? [], o.userData.own ?? []].flat().forEach(drop));
  for (const m of [root.userData.materials, kit?.A ?? {}].flatMap((q) => Object.values(q))) drop(m);
}
