// The moving parts of the racing car, posed from the riding model for the ride,
// and at rest for the garage: wheels that steer, turn and follow the road while
// the body sinks under the air's load, flaps, brakes that glow, steering wheel.
import * as THREE from 'three';
import { steerCockpit } from './f1-cockpit.js';
import { REAR_FLAP, FRONT_FLAP } from './f1-wings.js';

const { clamp, smoothstep } = THREE.MathUtils;
const SIDES = [['R', 1], ['L', -1]];
export const CAR_WHEELS = ['FrontWheelR', 'FrontWheelL', 'RearWheelR', 'RearWheelL'];
const RATIO = 9; // the steering wheel turns that much further than the front wheels
const ACKERMAN = 0.12; // the inner wheel turns further than the outer one

export class CarRig {
  constructor(car) {
    this.car = car;
    this.M = car.userData.materials;
    const find = (n) => car.getObjectByName(n);
    this.corners = SIDES.flatMap(([s, z]) => ['Front', 'Rear'].map((end) => {
      const hub = find(`${end}Hub${s}`);
      const arm = find(`${end}Arm${s}`);
      return { end, side: z, hub, wheel: find(`${end}Wheel${s}`), arm, y: hub.position.y, reach: Math.abs(hub.position.z - arm.position.z) || 0.55 };
    }));
    this.front = find('FrontFlap');
    this.rear = find('RearFlap');
    this.set = { front: this.front.rotation.z, rear: this.rear.rotation.z };
    this.turnSide = 1;
  }

  // everything that moves by itself: its copy for the ride moves with it
  get movers() {
    const { car } = this;
    const more = ['FrontFlap', 'RearFlap', 'SteeringFace', 'ForearmR', 'ForearmL', 'Driver', 'Hands', 'Hans', 'Helmet', 'Neck'].map((n) => car.getObjectByName(n));
    return [...this.corners.flatMap((q) => [q.hub, q.wheel, q.arm]), ...more].filter(Boolean);
  }

  // angle: of the front wheels, + to the right; spin: { f, r }; front, rear:
  // springs pressed in, m; flat: 0..1 flaps lying down; tilt: of the body
  pose({ angle = 0, spin = { f: 0, r: 0 }, front = 0, rear = 0, flat = 0, tilt = 0, glow = 0, lamp = 0 }) {
    for (const { end, side, hub, wheel, arm, y, reach } of this.corners) {
      const f = end === 'Front';
      const up = (f ? front : rear) + side * reach * 1.3 * Math.sin(tilt); // against the body
      hub.position.y = y + up;
      arm.rotation.x = -side * Math.atan(up / reach);
      if (f) hub.rotation.y = -(angle * (1 + ACKERMAN * Math.sign(angle) * side));
      wheel.rotation.z = -(f ? spin.f : spin.r);
    }
    const open = smoothstep(flat, 0, 1);
    this.front.rotation.z = this.set.front + FRONT_FLAP.tilt * open;
    this.rear.rotation.z = this.set.rear + REAR_FLAP.tilt * open;
    steerCockpit(this.car, clamp(angle * RATIO, -2.6, 2.6));
    this.M.brakeCarbon.emissiveIntensity = glow * glow * 5;
    this.M.rainLight.emissiveIntensity = lamp;
  }

  rest() {
    this.pose({ lamp: 0.35 });
  }
}

// The one at the wheel of the car, where the garage and the ride expect a rider
// (src/rider.js). It is part of the car's own model.
export class CarDriver {
  constructor(car) {
    this.car = car;
    this.group = new THREE.Group(); // nothing bends
    this.group.name = 'Rider';
    this.bones = [];
    this.parts = ['Driver', 'Hands'].map((n) => car.getObjectByName(n));
    this.head = ['Helmet', 'Neck', 'Hans'].map((n) => car.getObjectByName(n)).filter(Boolean);
    this.mat = { trim: car.userData.materials.belts };
    const { group } = this;
    this.shown = true;
    // seen or not, as a rider is
    Object.defineProperty(group, 'visible', {
      get: () => this.shown,
      set: (on) => {
        this.shown = on;
        for (const o of this.parts) o.visible = on;
      },
    });
  }

  firstPerson(on) {
    for (const o of this.head) o.visible = !on;
  }

  setLivery() {} // the car's paint dresses the driver too
  pose() {}
  skipHidden() {}
}
