// What ride mode (src/ride.js) does differently for the racing car: posing it,
// its smoke and sparks, what the driver sees, and how far the cameras stand off.
import * as THREE from 'three';
import { FA, RA, R_FRONT, R_REAR } from './layout.js';
import { CarRig } from './car-rig.js';
import { EYE, TCAM } from './f1-cockpit.js';

const { clamp, lerp } = THREE.MathUtils;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Where the cameras are, for a bike and for the car. chase: metres back, up, the
// height it looks at on a wide and on a tall screen, how far it moves up at
// speed; the others: back, up, height; pair: from in front, at two of them.
export const SHOTS = {
  bike: { chase: [3.15, 1.22, 0.74, 0.36, 0.25], side: [3.7, 0.72, 0.56], front: [3.3, 0.62, 0.6], pair: [3.2, 0.95, 0.62], behind: [-0.6, -2.4], fall: 4.3, room: [2.9, 3.3], mid: 0.55, far: 11.5 },
  car: { chase: [6.1, 1.95, 0.62, 0.2, 0.35], side: [6.5, 1.05, 0.42], front: [6.2, 1.0, 0.42], pair: [6.6, 1.7, 0.4], behind: [-3.4, -5.6], fall: 8.2, room: [3.3, 6.6], mid: 0.45, far: 15 },
};
export const CAR_CAMERAS = ['chase', 'pod', 'rider', 'both', 'side', 'front'];
export const CAR_FALLS = {
  spin: ['รถหมุน', 'ท้ายปัดเกินกว่าจะแก้ทัน เพราะเร่งหรือหักพวงมาลัยแรงเกินไป'],
  wall: ['ชนแบริเออร์', 'หลุดโค้งเพราะเข้าเร็วเกินไป'],
};
const LAMPS = ['ledGreen', 'ledRed', 'ledBlue'];
const LIT = [0.86, 0.915, 0.955]; // share of the highest revs at which each third of the lamps comes on
const TRACK = 0.79; // of the wheels, m from the middle

export class CarRide {
  constructor(ride) {
    this.ride = ride;
    this.rig = new CarRig(ride.bike);
    this.middle = RA.x + ride.kind.cg.b; // it turns about its centre of gravity
    this.turned = { f: 0, r: 0 };
    this.beat = this.dist = 0;
  }

  // for LightBike.show: what moves by itself, and the materials that change
  get frames() {
    return new Map(this.rig.movers.map((o) => [o, o]));
  }
  get changing() {
    const { M } = this.rig;
    return [M.brakeCarbon, M.rainLight, ...LAMPS.map((k) => M[k])];
  }

  rest() {
    const { M } = this.rig;
    this.rig.rest();
    for (const k of LAMPS) M[k].emissiveIntensity = 0;
    M.f1Screen?.set();
  }

  // The body over its wheels. tilt: against the road, rad
  pose(tilt) {
    const { ride, rig, turned } = this;
    const { sim, beat, sprung, reducedMotion: calm } = ride;
    const { limits: L, fall } = sim;
    const [f, r] = [sim.front.x, sim.rear.x];
    const pitch = (r - f) / (FA.x - RA.x);
    sprung.rotation.z = pitch;
    sprung.position.y = -f - pitch * FA.x;
    ride.roll.rotation.x = tilt;
    ride.roll.position.set(0, 0, 0);
    // as fast as looks like turning: at speed the rims would seem to stand still
    const dt = clamp(beat - this.beat, 0, 0.1);
    const way = Math.abs(sim.dist - this.dist) < 12 ? Math.max(0, sim.dist - this.dist) : 0;
    [this.beat, this.dist] = [beat, sim.dist];
    const stuck = fall ? Math.max(0.03, 1 - fall.t * 1.6) : 1;
    turned.f += Math.min(way / R_FRONT, 27 * dt) * stuck * (L.locked ? 0.05 : 1);
    turned.r += Math.min(way / R_REAR, 27 * dt) * stuck;
    // the lamp at the back: in the rain, and while the motor charges the battery
    const charging = !fall && sim.brk > 0.05 && sim.v > 8;
    const lamp = charging || ride.engine.rain ? (calm || Math.sin(beat * 25) > -0.2 ? 6 : 0.3) : 0.35;
    rig.pose({ angle: sim.steerAngle + (calm ? 0 : sim.shake.x), spin: turned, front: f, rear: r, flat: L.flat || 0, tilt, glow: L.glow || 0, lamp });
    this.#wheel();
  }

  // the steering wheel's screen and lamps
  #wheel() {
    const { ride, rig: { M } } = this;
    const { sim, frame, view, kind } = ride;
    const revs = sim.rpm / kind.limit;
    LAMPS.forEach((k, i) => (M[k].emissiveIntensity = revs > LIT[i] ? 3.4 : 0));
    if (!M.f1Screen || frame % (view === 'rider' ? 6 : 30)) return;
    const t = sim.lapOn ? sim.lapTime : 0;
    M.f1Screen.set({ gear: sim.neutral ? 'N' : sim.gear, speed: Math.round(sim.v * 3.6), rpm: sim.rpm, charge: sim.limits.charge ?? 1, lap: `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`, wing: sim.limits.flat > 0.5 });
  }

  // Smoke, dust, water and sparks. at(along, aside): a place on the road by the
  // car; vel: which way it goes. Gives how loud tyres and floor are.
  marks(at, vel, wet, dt) {
    const { effects, sim } = this.ride;
    const { fall, limits: L, v, off, ground } = sim;
    const both = (key, x, k, on) => {
      for (const s of [-1, 1]) effects.rub(`${key}${s}`, at(x, s * TRACK), vel, k, on, dt);
    };
    let squeal = 0;
    let scrape = 0;
    if (fall) {
      if (v > 2) {
        const k = clamp(v / 26, 0.15, 1);
        both('rear', RA.x, k, off ? ground : 'road');
        both('front', FA.x, k * 0.7, off ? ground : 'road');
        squeal = off ? 0 : k;
        if (fall.kind === 'wall' && fall.t < 1.4) {
          effects.scrape(at(FA.x + 0.5, fall.side * 0.8), vel, dt);
          scrape = clamp(v / 18, 0, 1);
        }
      }
      return { squeal, scrape };
    }
    if (off) {
      if (v > 5) for (const [k, x] of [['rear', RA.x], ['front', FA.x]]) both(k, x, clamp(v / 30, 0.15, 0.7), ground);
      return { squeal, scrape };
    }
    if (sim.real && v > 3) {
      const rear = clamp((Math.abs(L.slide) - 0.09) * 5 + (L.use.r - 1.02) * 4, 0, 1);
      const front = clamp(L.locked * 6 + (L.wash - 0.4) * 1.2, 0, 1);
      if (rear > 0.12) both('rear', RA.x, rear, 'road');
      if (front > 0.12) both('front', FA.x, front, 'road');
      squeal = Math.max(rear, front, clamp((Math.max(L.use.f, L.use.r) - 0.93) * 2.5, 0, 0.22));
    }
    // the skid blocks under the floor touch down where the air presses hardest
    const low = Math.max(sim.rear.x - 0.0335, sim.front.x - 0.0255);
    if (low > 0 && v > 50 && !wet) effects.scrape(at(RA.x + 0.9, (Math.random() - 0.5) * 0.2), vel, dt * clamp(low * 420, 0.2, 0.9));
    if (wet) for (const s of [-1, 1]) {
      effects.spray(`rear${s}`, at(RA.x - 0.35, s * TRACK), vel, wet, dt);
      effects.spray(`front${s}`, at(FA.x - 0.2, s * TRACK), vel, wet * 0.4, dt);
    }
    return { squeal, scrape };
  }

  // What the driver sees, or the camera on the roll hoop: place, target, lens.
  eye(view, { orbit, calm, tall }) {
    const { ride } = this;
    const { sim, sprung } = ride;
    const pod = view === 'pod';
    const speed = clamp(sim.v / 92, 0, 1);
    sprung.updateWorldMatrix(true, false);
    const pos = (pod ? v3(TCAM.x + 0.02, TCAM.y + 0.05, 0) : v3(EYE.x - 0.06, EYE.y + 0.012, 0)).applyMatrix4(sprung.matrixWorld);
    // the head turns into the corner a little
    const a = (pod ? 0 : -clamp(sim.kappa * (4 + sim.v * 0.2), -0.24, 0.24)) + orbit.yaw;
    const p = (pod ? -0.115 : -0.062) - orbit.pitch * 0.5;
    const dir = v3(Math.cos(a) * Math.cos(p), Math.sin(p), -Math.sin(a) * Math.cos(p)).transformDirection(sprung.matrixWorld);
    const wide = pod ? [58, 66] : [66, 74];
    return { pos, target: pos.clone().add(dir), fov: lerp(tall ? wide[0] + 18 : wide[0], tall ? wide[1] + 18 : wide[1], calm ? 0 : speed), near: pod ? 0.18 : 0.1, rollBy: calm ? 0.4 : 0.95 };
  }

  // m/s2 the brakes manage between two speeds
  static stop(from, to) {
    return 14.5 + 0.0036 * (from * from + to * to) * 0.5;
  }

  get sideways() {
    return Math.abs(this.ride.sim.limits.side || 0) / 9.81;
  }
}
