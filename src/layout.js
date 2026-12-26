// Key dimensions of the bikes, in metres. Origin: ground plane, midway between
// the axles. +X forward, +Y up, +Z right.
//
// The numbers belong to one bike at a time: useLayout(id) sets them. The
// vectors keep their identity and the plain numbers are live bindings, so the
// modules that build or move a bike always see the one in use; what has to
// outlast it (other riders' bikes) copies what it needs.
import * as THREE from 'three';
import { DEG } from './geom.js';

const pitchR = (teeth) => 0.015875 / 2 / Math.sin(Math.PI / teeth); // 525 chain
export const LAYOUTS = {
  // Kawasaki Ninja ZX-6R 2019 (ZX636G)
  zx6r: {
    spec: { length: 2.025, width: 0.71, height: 1.1, wheelbase: 1.4, seatHeight: 0.83, groundClearance: 0.13, rake: 24.5, trail: 0.103 },
    forkZ: 0.103, outer: 0.205, clamps: [0.47, 0.652, 0.67], pivot: [-0.137, 0.43], crank: [0.115, 0.375],
    // (v19: centred in its cover, which puts the chain's upper run where the
    // naked-chassis photo shows it through the swing arm's window)
    sprocket: [-0.06, 0.418], teeth: [15, 43], radii: [0.0382, 0.1087],
  },
  // Yamaha YZF-R6 2017-2020
  r6: {
    spec: { length: 2.04, width: 0.695, height: 1.15, wheelbase: 1.375, seatHeight: 0.85, groundClearance: 0.13, rake: 24, trail: 0.097 },
    forkZ: 0.105, outer: 0.232, clamps: [0.47, 0.65, 0.672], pivot: [-0.1345, 0.4355], crank: [0.115, 0.375],
    sprocket: [-0.07, 0.447], teeth: [16, 45],
  },
  // Honda CBR600RR (PC40) from 2021
  cbr600rr: {
    spec: { length: 2.03, width: 0.685, height: 1.14, wheelbase: 1.37, seatHeight: 0.82, groundClearance: 0.125, rake: 24.1, trail: 0.1 },
    forkZ: 0.105, outer: 0.222, clamps: [0.47, 0.645, 0.668], pivot: [-0.131, 0.417], crank: [0.075, 0.4],
    sprocket: [-0.068, 0.426], teeth: [16, 42],
  },
  // Formula One car of 2026: of all this only its size and wheels mean something
  f1: {
    spec: { length: 5.39, width: 1.9, height: 1.12, wheelbase: 3.4, seatHeight: 0.79, groundClearance: 0.042, rake: 24, trail: 0.1 },
    forkZ: 0.105, outer: 0.222, clamps: [0.47, 0.645, 0.668], pivot: [-1.2, 0.4], crank: [-0.7, 0.3], sprocket: [-1, 0.3], teeth: [16, 42], wheels: [0.3525, 0.355],
  },
};
const v = () => new THREE.Vector3();

export let BIKE = '';
export let SPEC;
export let RAKE;
export let R_FRONT = 0.3; // 120/70 ZR17
export let R_REAR = 0.315; // 180/55 ZR17
export const FA = v(); // front axle
export const RA = v(); // rear axle

// Steering geometry
export const SD = v(); // up the fork
export const PF = v(); // forward, normal to fork
export let OFFSET; // fork offset (~31 mm on the ZX-6R)
export const forkAt = (s) => FA.clone().addScaledVector(SD, s);
export const steerAt = (s) => forkAt(s).addScaledVector(PF, -OFFSET);
export let FORK_Z; // fork tube centre spacing (half)

// Fork stations (distance along the fork axis from the axle)
export let S_LOWER_CLAMP;
export let S_UPPER_CLAMP;
export let S_FORK_TOP;
export let S_OUTER; // lower end of the outer tubes

// Swing-arm pivot, engine reference, chain
export const PIVOT = v();
export const CRANK = v();
export const CYL_DIR = new THREE.Vector3(Math.sin(30 * DEG), Math.cos(30 * DEG), 0); // cylinder axis
export const CYL_FWD = new THREE.Vector3(Math.cos(30 * DEG), -Math.sin(30 * DEG), 0); // normal to bank, forward
export const SPROCKET_F = v(); // countershaft sprocket centre
export const CHAIN_Z = -0.098;
export let TEETH; // front, rear sprocket
export let CHAIN_RF; // pitch radii
export let CHAIN_RR;

export function useLayout(id) {
  const L = LAYOUTS[id] || LAYOUTS.zx6r;
  BIKE = LAYOUTS[id] ? id : 'zx6r';
  SPEC = L.spec;
  RAKE = SPEC.rake * DEG;
  [R_FRONT, R_REAR] = L.wheels || [0.3, 0.315];
  FA.set(SPEC.wheelbase / 2, R_FRONT, 0);
  RA.set(-SPEC.wheelbase / 2, R_REAR, 0);
  SD.set(-Math.sin(RAKE), Math.cos(RAKE), 0);
  PF.set(Math.cos(RAKE), Math.sin(RAKE), 0);
  OFFSET = R_FRONT * Math.sin(RAKE) - SPEC.trail * Math.cos(RAKE);
  FORK_Z = L.forkZ;
  S_OUTER = L.outer;
  [S_LOWER_CLAMP, S_UPPER_CLAMP, S_FORK_TOP] = L.clamps;
  PIVOT.set(...L.pivot, 0);
  CRANK.set(...L.crank, 0);
  SPROCKET_F.set(...L.sprocket, CHAIN_Z);
  TEETH = L.teeth;
  [CHAIN_RF, CHAIN_RR] = L.radii || L.teeth.map(pitchR);
  return BIKE;
}
useLayout('zx6r');

// run fn with other sprockets on the bike in use: so many teeth more or less
export function withTeeth(front, rear, fn) {
  const was = [TEETH, CHAIN_RF, CHAIN_RR];
  TEETH = [TEETH[0] + front, TEETH[1] + rear];
  [CHAIN_RF, CHAIN_RR] = TEETH.map(pitchR);
  try {
    return fn();
  } finally {
    [TEETH, CHAIN_RF, CHAIN_RR] = was;
  }
}

// run fn with another bike's numbers
export function withLayout(id, fn) {
  const was = BIKE;
  if (id === was) return fn();
  useLayout(id);
  try {
    return fn();
  } finally {
    useLayout(was);
  }
}
