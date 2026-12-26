// Ride mode: puts the model on the circuit, poses its moving parts from the
// riding model (src/ride-physics.js), and runs the cameras, controls and HUD.
import * as THREE from 'three';
import { FA, RA, SD, PIVOT, R_FRONT, R_REAR, CHAIN_RR, steerAt, withTeeth } from './layout.js';
import { Track, RideSim, keySteer, stockOf, SLICK } from './ride-physics.js';
import { hums } from './ride-car.js';
import { Surroundings } from './ride-ears.js';
import { tune, setupKey, pilotLap } from './tuning.js';
import { LapPath } from './ghost-path.js';
import { Ghost } from './ghost.js';
import { LightBike, ready } from './ride-light.js';
import { drawMap } from './track-map.js';
import { Effects } from './ride-effects.js';
import { Tumble } from './rider-fall.js';
import { COURSES } from './ride-courses.js';
import { createWorld } from './ride-world.js';
import { LOOKS, SUN, air, cloudAt, createSky, drift, loadSky, lookOf, looksFor, outdoorEnvironment, rush, setLook } from './ride-air.js';
import { Shade } from './ride-shade.js';
import { loadTrees } from './ride-trees.js';
import { loadNear } from './ride-trees3.js';
import { bodyPose, newBody } from './rider-pose.js';
import { chainLinks } from './frame.js';
import { GEARING } from './accessory-extras.js';
import { Film, act, actor, fallCamera, onAir, placeCameras } from './replay.js';
import { ReplayBar } from './replay-bar.js';
import { Hands } from './hands.js';
import { settings, detail } from './settings.js';
import { loadPeople } from './ride-people.js';
import { loadBikes } from './ride-garage.js';
import { loadGrass } from './ride-grass.js';
import { loadScans } from './ride-scans.js';
import { Rain } from './ride-rain.js';
import { Around } from './ride-around.js';
import { Unseen, drawing } from './ride-lean.js';
import { Mirror } from './ride-mirror.js';
import { inView } from './ride-water.js';
import { RearView } from './ride-rear.js';
import { shadeOf } from './studio.js';
import { CAR_CAMERAS, CAR_FALLS, CarRide, SHOTS } from './car-ride.js';

const $ = (sel) => document.querySelector(sel);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

const CAMERAS = ['chase', 'both', 'side', 'front', 'rider'];
const REPLAY_CAMERAS = ['tv', 'heli', 'chase', 'side', 'front', 'rider'];
const HEAT = { bike: { f: 60, r: 62 }, car: { f: 84, r: 86 } }; // of the tyres on the grid, C
const RIDER_LIFT = { chase: 0.5, both: 0.5, side: 0.16, front: 0.16, rider: 0 };
const CAMERA_NAMES = { chase: 'ตามหลัง', both: 'สองคัน', side: 'ด้านข้าง', front: 'หน้ารถ', rider: 'มุมคนขี่', pod: 'กล้องบนรถ', tv: 'ถ่ายทอดสด', heli: 'โดรน' };
const STEERED = ['FrontWheel', 'FrontCalipers', 'FrontFork', 'FrontFender', 'Controls', 'FrontReservoir'];
const SWUNG = ['RearWheel', 'RearCaliper', 'Swingarm', 'Drive'];
const STILL = new Set(['ChainPlates', 'ChainRollers', 'GearedPlates', 'GearedRollers']);
const SLIDING = ['ForkStanchions', 'ForkFeet', 'ForkFootBolts', 'ForkDampers', 'ForkDamperPits', 'FrontAxleEnds', 'FrontAxleBore']; // of the fork
const LAPS = 'zx6r-ride-laps-4'; // best laps, one for each bike, circuit, mode and set of accessories
const MODE = 'zx6r-ride-mode'; // 'real' or 'easy'
const LIGHT = 'zx6r-ride-light'; // one of LOOKS
const COURSE = 'zx6r-ride-course'; // one of COURSES
// Records from before the circuit was rebuilt, from before it had hills, and
// from before the engine and brakes were fitted to road tests: only shown, not
// raced against. Oldest first.
const OLD_LAPS = ['zx6r-ride-laps', 'zx6r-ride-laps-2', 'zx6r-ride-laps-3'];
const OLD_BEST = 'zx6r-ride-best';
const CROWN = { f: 0.0664, r: 0.104 }; // radius of each tyre's crown
// whose lap the ghost rides
const GHOSTS = {
  stock: { name: 'รถเดิม', versus: 'เทียบรถเดิม', win: 'เร็วกว่ารถเดิม', lose: 'ช้ากว่ารถเดิม', tint: '#7cc6ff' },
  mine: { name: 'สถิติคุณ', versus: 'เทียบสถิติ', win: 'เร็วกว่าสถิติ', lose: 'ช้ากว่าสถิติ', tint: '#ffb84d' },
  guest: { name: '', versus: '', win: 'เร็วกว่า', lose: 'ช้ากว่า', tint: '#ff8fc7' }, // somebody from the board: see invite()
};

// what went wrong, and why
const FALLS = {
  front: ['ยางหน้าลื่น', 'เอียงเกินกว่าที่ยางหน้ายึดไหว'],
  brake: ['ยางหน้าลื่น', 'เบรกแรงตอนรถเอียง'],
  rear: ['ท้ายปัดจนล้ม', 'บิดหรือเบรกแรงเกินไปตอนรถเอียง'],
  high: ['รถดีดตัว', 'ยางหลังไถลแล้วกลับมายึดถนนทันที'],
  loop: ['รถหงายหลัง', 'บิดหมดโดยไม่มีระบบกันล้อหมุนฟรีคุมล้อหน้า'],
  over: ['รถคว่ำไปข้างหน้า', 'เบรกหน้าแรงจนล้อหลังลอย'],
  lock: ['ล้อหน้าล็อก', 'เบรกสุดแรงโดยไม่มี ABS'],
  grass: ['ลื่นบนหญ้า', 'หญ้ายึดยางได้ไม่ถึงครึ่งของถนน'],
  gravel: ['ล้มในบ่อกรวด', 'กรวดนิ่ม ล้อจมและยึดได้น้อย'],
  wall: ['ชนแบริเออร์', 'หลุดโค้งเพราะเข้าเร็วเกินไป'],
};

// split a mesh's triangles in two by their centres
function splitGeometry(geometry, test) {
  const p = geometry.attributes.position;
  const ix = geometry.index.array;
  const parts = [[], []];
  const c = v3(0, 0, 0);
  for (let i = 0; i < ix.length; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(tmp.fromBufferAttribute(p, ix[i + k]));
    parts[test(c.divideScalar(3)) ? 0 : 1].push(ix[i], ix[i + 1], ix[i + 2]);
  }
  return parts.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
    g.setIndex(list);
    return g;
  });
}
const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const middle = new THREE.Vector3();
const clock = (t) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––.––');

export class Ride {
  // hooks: { onEnter, onExit, getRider, kit, warm }
  // kind: which bike it is, see src/bikes.js
  constructor({ scene, camera, canvas, renderer, bike, kind, lights, floor, engine, small, reducedMotion, hooks }) {
    Object.assign(this, { scene, camera, canvas, renderer, bike, kind, M: bike.userData.materials, lights, floor, engine, small, reducedMotion, hooks });
    this.active = false;
    this.loading = false; // getting ready, behind the cover
    this.light = new LightBike();
    this.unseen = new Unseen(); // from the chosen camera
    this.tracks = {}; // course -> its Track, laid out when first asked for
    let course = null;
    try {
      course = localStorage.getItem(COURSE);
    } catch {}
    this.track = this.#lay(COURSES[course] ? course : 'hills');
    this.sim = new RideSim(this.track);
    this.view = 'chase';
    this.withRider = true;
    this.body = newBody();
    this.race = null; // while friends are riding too
    this.pick = null; // the ghost chosen: 'stock', 'mine', 'off', or null for no choice yet
    this.paths = new WeakMap(); // lap -> its LapPath
    this.film = new Film();
    this.show = null; // while a replay is on: see watch()
    this.beat = 0; // clock for everything that trembles, s
    this.setup = ''; // accessories fitted, '' = stock
    this.laps = {}; // see #key -> { t: seconds, s: times along the lap, o: line, lead }
    this.old = {}; // 'mode|set-up' or set-up -> seconds, on the bike and track of before
    this.sim.real = true;
    this.look = 'evening';
    try {
      const look = localStorage.getItem(LIGHT);
      if (LOOKS[look]) this.look = look;
      const saved = JSON.parse(localStorage.getItem(LAPS));
      if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved)) if (v && v.t > 0) this.laps[k] = { t: +v.t, s: Array.isArray(v.s) ? v.s : null, o: Array.isArray(v.o) ? v.o : null, lead: +v.lead || 0 };
      this.sim.real = localStorage.getItem(MODE) !== 'easy';
      for (const name of OLD_LAPS) {
        const old = JSON.parse(localStorage.getItem(name));
        if (old && typeof old === 'object') for (const [k, v] of Object.entries(old)) if (v && v.t > 0) this.old[k] = +v.t;
      }
      this.old[''] ||= +localStorage.getItem(OLD_BEST) || 0;
    } catch {} // storage can be blocked
    this.keys = new Set();
    this.hand = { throttle: 0, brake: 0 }; // how far the keys have squeezed
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.#wire();
  }

  // ---------------------------------------------------------------- set-up
  #lay(course) {
    return (this.tracks[course] ??= new Track(COURSES[course]));
  }

  // The circuit itself, in place of another one there may be. Gives what is
  // left of that one, to be thrown away once the new one has been drawn: its
  // materials keep the programs that both of them use.
  #circuit() {
    const old = this.world;
    const fine = detail(); // see settings.js
    const { real } = this;
    if (old?.userData.track === this.track && old.userData.fine === fine && old.userData.real === real) return null;
    if (old) {
      old.removeFromParent();
      this.casts.dispose();
      old.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
        for (const m of [o.material ?? []].flat()) for (const t of Object.values(m)) if (t?.isTexture && !t.userData.kept) t.dispose();
      });
    }
    this.world = createWorld(this.track, { small: fine < 2, fine: fine > 0, real, round: real ? [0, 55, 80][fine] : 0 });
    Object.assign(this.world.userData, { track: this.track, fine, real });
    this.casts = new Shade(this.renderer, this.track, this.world, { fine, real });
    this.drawnLook = null;
    this.crew = null;
    this.pilots = {};
    this.scene.add(this.world);
    this.#map();
    return old;
  }

  #build() {
    const old = this.#circuit();
    if (!this.rig) this.#stage();
    if (this.parts) return old;
    this.#fit();
    return old;
  }

  // what the ride needs whichever bike it is
  #stage() {
    const { scene } = this;
    this.skies = {};
    this.sky = new THREE.Group();
    this.sky.scale.setScalar(3400);
    this.envs = {};
    this.rig = new THREE.Group();
    this.rig.name = 'RideRig';
    this.tip = new THREE.Group(); // over one wheel
    this.roll = new THREE.Group();
    this.sprung = new THREE.Group();
    this.rig.add(this.tip);
    this.tip.add(this.roll);
    this.roll.add(this.sprung);
    this.effects = new Effects({ small: this.small });
    this.rain = new Rain({ small: this.small });
    this.mirror = new Mirror();
    this.around = new Around();
    this.behind = new RearView();
    this.shiny = true; // no trouble to keep up
    this.quick = false; // 120 pictures a second
    this.casting = true; // the bike throws a shadow; only not while the phone is measured
    this.wet = false; // water mirrors something: that is drawn before every other picture
    this.shaded = false; // and did so in the last picture
    this.turn = 0;
    // steering head: turns about the fork's axis
    this.steerHead = new THREE.Group();
    this.steerIn = new THREE.Group();
    this.steerHead.add(this.steerIn);
    this.slideIn = new THREE.Group(); // what slides along the fork
    this.steerIn.add(this.slideIn);
    this.swing = new THREE.Group();
    this.swingIn = new THREE.Group();
    this.swing.add(this.swingIn);
    // shade right under the bike
    const cs = this.floor.getObjectByName('ContactShadow');
    if (cs) {
      const m = cs.material.clone();
      Object.assign(m, { opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
      this.shade = new THREE.Mesh(cs.geometry, m);
      this.shade.rotation.x = -Math.PI / 2;
      this.shade.position.y = 0.004;
      this.rig.add(this.shade);
    }
    this.sunTarget = this.lights.key.target;
    scene.add(this.sky, this.rig, this.effects.group, this.rain.mesh);
  }

  // the parts of this bike that move, and what stands in for them at speed
  #fit() {
    const { bike } = this;
    if (this.shade) {
      const cs = shadeOf(!!this.kind.car);
      this.shade.geometry = cs.geometry;
      this.shade.material.map = cs.material.map;
    }
    this.ghost = new Ghost(bike, this.hooks.kit, { small: this.small });
    this.scene.add(this.ghost.group);
    if (this.kind.car) {
      this.car = new CarRide(this);
      Object.assign(this, { beds: null, parts: {}, sliding: [], blur: [], chain: [] });
      this.#small();
      return;
    }
    this.beds = this.#beds();
    this.steerHead.position.copy(steerAt(0));
    this.steerIn.position.copy(steerAt(0)).negate();
    this.swing.position.copy(PIVOT);
    this.swingIn.position.copy(PIVOT).negate();
    this.parts = {};
    for (const n of [...STEERED, ...SWUNG]) {
      const o = bike.getObjectByName(n);
      if (o) this.parts[n] = o;
    }
    const fork = this.parts.FrontFork;
    // the caps mesh holds pieces of both the fixed and the sliding tubes
    const caps = fork.getObjectByName('ForkCaps');
    const low = new THREE.Mesh();
    if (caps && !fork.getObjectByName('ForkFootBolts')) {
      const [a, b] = splitGeometry(caps.geometry, (c) => c.y < 0.6);
      caps.geometry = b;
      low.geometry = a;
      low.material = caps.material;
      low.castShadow = true;
      low.name = 'ForkCapsLower';
      fork.add(low);
    }
    this.sliding = [...SLIDING.map((n) => fork.getObjectByName(n)), low.name && low, this.parts.FrontWheel, this.parts.FrontCalipers, this.parts.FrontFender].filter(Boolean);

    // spokes and drilled discs turn into a smooth blur as the wheels speed up
    this.blur = [];
    for (const n of ['FrontWheel', 'RearWheel']) {
      const w = this.parts[n];
      const rim = w.getObjectByName('Rim');
      const [spokes, rest] = splitGeometry(rim.geometry, (c) => { const r = Math.hypot(c.x, c.y); return r > 0.0605 && r < 0.1875 && Math.abs(c.z) < 0.034; });
      rim.geometry = rest;
      const sp = new THREE.Mesh(spokes, rim.material);
      sp.name = 'Spokes';
      sp.castShadow = sp.receiveShadow = true;
      sp.visible = rim.visible; // off while forged wheels are fitted
      sp.userData.off = rim.userData.off;
      w.add(sp);
      const ring = (r0, r1, zs, mat, alpha) => {
        const m = mat.clone();
        Object.assign(m, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
        const g = new THREE.Group();
        for (const z of zs) {
          const q = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72, 1), m);
          q.position.z = z;
          g.add(q);
        }
        g.visible = false;
        w.add(g);
        return { g, m, alpha, from: mat };
      };
      this.blur.push({ sharp: [sp], ring: ring(0.058, 0.192, [-0.011, 0.011], rim.material, 0.42) });
      for (const d of ['BrakeDiscs', 'RearDisc']) {
        const o = w.getObjectByName(d);
        if (!o) continue;
        const p = o.geometry.attributes.position;
        let [r0, r1] = [9, 0];
        const zs = [];
        for (let i = 0; i < p.count; i++) {
          const r = Math.hypot(p.getX(i), p.getY(i));
          r0 = Math.min(r0, r);
          r1 = Math.max(r1, r);
          const z = p.getZ(i);
          if (!zs.some((q) => Math.abs(q - z) < 0.02)) zs.push(z);
        }
        this.blur.push({ sharp: [o], ring: ring(r0 + 0.004, r1 - 0.002, zs, o.material, 0.9) });
      }
    }

    this.chain = [];
    this.#links();
    this.#small();
  }

  // bolts and clips are too small for their shadows to show at speed
  #small() {
    const { bike } = this;
    this.tiny = new Set();
    bike.updateWorldMatrix(true, true);
    bike.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius < 0.035) this.tiny.add(o);
    });
  }

  // The chain in six positions over its two-link pattern, on the sprockets
  // that are fitted.
  #links() {
    if (this.car) return;
    const teeth = this.hooks.kit.on.has('gearing') ? GEARING : [0, 0];
    if (this.chain.length && this.teeth === teeth[0]) return;
    this.teeth = teeth[0];
    for (const g of this.chain) {
      g.removeFromParent();
      for (const o of g.children) o.geometry.dispose();
    }
    withTeeth(...teeth, () => {
      this.chainR = CHAIN_RR;
      this.chain = Array.from({ length: 6 }, (_, i) => {
        const l = chainLinks(i / 3);
        const g = new THREE.Group();
        g.add(new THREE.Mesh(l.plates, this.M.chain), new THREE.Mesh(l.rollers, this.M.chainPin));
        g.visible = false;
        this.parts.Drive.add(g);
        this.pitch = l.pitch;
        return g;
      });
    });
  }

  // The chain of the bike standing still, shown or put away.
  stillChain(on) {
    if (!this.car) for (const o of this.parts.Drive.children) if (STILL.has(o.name)) o.visible = on && !o.userData.off && o.userData.fit !== false;
  }

  // Another bike in place of the one before, whose shapes and paint are thrown
  // away by whoever had it built (src/viewer.js).
  setBike(bike, kind) {
    if (this.active || this.loading) return;
    Object.assign(this, { bike, kind, M: bike.userData.materials, setup: '', guest: null, parts: null, car: null });
    if (this.pick === 'guest') this.pick = null;
    if (!this.ghost) return; // not ridden yet
    for (const { ring } of this.blur) ring.m.dispose();
    this.ghost.dispose();
    this.ghost = null;
  }

  // How far the bike has to come up to lie on its side instead of in the road:
  // for each side, at every 3 degrees of lean from 45 to 84.
  #beds() {
    const { bike } = this;
    bike.updateWorldMatrix(true, true);
    const back = bike.matrixWorld.clone().invert();
    const out = { 1: new Float32Array(14), '-1': new Float32Array(14) };
    const turns = [...out[1]].map((_, i) => [Math.cos((0.25 + i / 60) * Math.PI), Math.sin((0.25 + i / 60) * Math.PI)]);
    const m = new THREE.Matrix4();
    bike.traverse((o) => {
      // mirrors fold away
      if (!o.isMesh || !o.geometry.attributes.position || /mirror/i.test(o.name + o.parent.name)) return;
      const p = o.geometry.attributes.position;
      m.multiplyMatrices(back, o.matrixWorld);
      for (let i = 0; i < p.count; i += 5) {
        tmp.fromBufferAttribute(p, i).applyMatrix4(m);
        const bed = out[tmp.z > 0 ? 1 : -1];
        const z = Math.abs(tmp.z);
        if (z > 0.12) turns.forEach(([c, s], q) => (bed[q] = Math.max(bed[q], z * s - tmp.y * c)));
      }
    });
    return out;
  }

  // the stock bike on autopilot, to compare with: from the grid, and flying
  get pilot() {
    const { real } = this.sim;
    const { id } = this.kind;
    return (this.pilots[`${id} ${real} ${this.slick}`] ??= [true, false].map((standing) => pilotLap(this.#spec(stockOf(id)), this.track, standing, real)));
  }

  // where the record of a set-up is kept: [bike:][circuit/]mode[~wet]|set-up
  #key(setup = this.setup) {
    return this.#place(this.track.course.id, this.sim.real) + setup;
  }
  #place(course, real, slick = this.slick) {
    const { id } = this.kind;
    return `${id === 'zx6r' ? '' : `${id}:`}${course === 'hills' ? '' : `${course}/`}${real ? 'real' : 'easy'}${slick ? '~wet' : ''}|`; // the first bike and circuit had no names yet
  }

  // On the middle grid box, with what is fitted and the mode chosen.
  #grid() {
    const { sim, hooks: { kit } } = this;
    this.#upright();
    this.film.jump();
    const key = setupKey(kit.on);
    if (key !== this.setup || this.raced !== this.#key(key)) sim.last = null;
    this.setup = key;
    this.raced = this.#key();
    sim.setSpec(this.#spec(tune(kit.on, this.kind.id)));
    sim.best = this.laps[this.#key()]?.t || null;
    this.rival = null;
    this.held = 0;
    this.#put('#ride-result', '');
    this.#put('#ride-bike', key ? `${kit.on.size} ชิ้น` : 'ไม่มี');
    this.#put('#ride-mode-name', sim.real ? `สมจริง${this.slick ? ' (ถนนลื่น)' : ''}` : 'ขี่ง่าย');
    const old = this.kind.id === 'zx6r' && this.track.course.id === 'hills' && (this.old[this.#key()] || this.old[key]);
    for (const el of document.querySelectorAll('.ride-old')) el.hidden = !old;
    if (old) this.#put('#ride-old', clock(old));
    $('#ride').dataset.mode = sim.real ? 'real' : 'easy';
    sim.reset(this.track.n - 7, 0);
    sim.lapOn = false;
    const { f, r } = HEAT[this.kind.car ? 'car' : 'bike'];
    sim.limits.heat = { f: f + sim.spec.warm, r: r + sim.spec.warm }; // after a gentle lap out, or straight off the tyre warmers
    if (this.kind.car) sim.limits.charge = 1;
    this.camYaw = sim.yaw;
    this.camLean = 0;
    this.crashes = 0;
  }

  // Realistic or easy: a different bike to ride, so it starts on the grid again.
  setMode(real) {
    this.sim.real = real;
    try {
      localStorage.setItem(MODE, real ? 'real' : 'easy');
    } catch {}
    if (!this.active) return; // chosen on the title screen
    this.#grid();
    $('#ride-hint').classList.remove('gone');
    this.moved = false;
  }

  // Another circuit, chosen on the title screen; it is built on the way in.
  // keep: also the next time the page is opened
  setCourse(id, keep = true) {
    if (!COURSES[id] || id === this.track.course.id || this.active || this.loading) return;
    this.track = this.#lay(id);
    this.sim.setTrack(this.track);
    if (keep) try {
      localStorage.setItem(COURSE, id);
    } catch {}
    this.hooks.onCourse?.();
  }

  nextCourse() {
    const all = Object.keys(COURSES);
    this.setCourse(all[(all.indexOf(this.track.course.id) + 1) % all.length]);
  }

  // traction control and ABS, in realistic mode
  setAids(on) {
    this.sim.aids = on;
    $('#ride-aids').setAttribute('aria-pressed', String(on));
    $('#ride').dataset.aids = on ? 'on' : 'off';
  }

  // A bar fills up while the circuit and the bike are made ready, so that
  // nothing is left to load once the bike moves.
  // race: against friends (src/race.js), or null
  async enter(race = null) {
    if (this.active || this.loading) return;
    this.loading = true;
    this.race = race;
    const cover = $('#ride-load');
    const tell = (k) => cover.style.setProperty('--done', k.toFixed(3));
    const paint = () => new Promise((r) => {
      requestAnimationFrame(() => setTimeout(r));
      setTimeout(r, 120); // no frames come while the page is out of sight
    });
    tell(0.04);
    cover.hidden = false;
    document.documentElement.classList.add('loading-ride');
    this.real = settings.scene === 'real';
    await Promise.all([paint(), ready(), this.#loadSky(), loadTrees(), this.real && detail() > 0 && loadNear(), this.real && loadGrass(), this.real && detail() > 0 && loadBikes(), this.real && loadScans(detail() > 0), this.real && loadPeople()]);
    this.hooks.onEnter();
    this.engine.crowdAhead?.();
    await this.hooks.shade();
    const old = this.#build();
    tell(0.4);
    await paint();
    await this.hooks.callRider();
    tell(0.45);
    await paint();
    this.#mount();
    if (race) await race.build(this, paint);
    else this.pilot; // rides its laps once
    tell(0.55);
    await paint();
    const { bike, light, parts, chain, blur, car, hooks: { kit } } = this;
    race?.start();
    const { gauge } = this.M;
    const frames = car ? car.frames : new Map([this.steerIn, this.swingIn, parts.FrontWheel, parts.RearWheel, kit.damperBody, kit.damperRod, gauge?.needle].filter(Boolean).map((o) => [o, o]));
    for (const o of this.sliding) if (!frames.has(o)) frames.set(o, this.slideIn);
    LightBike.hook(this.renderer);
    await light.show({
      bike, frames, rider: this.rider, tiny: this.tiny,
      alone: new Set([...blur.flatMap((q) => q.sharp), ...kit.spokes()]),
      skip: new Set([...chain, ...blur.map((q) => q.ring.g), gauge?.bends && gauge.needle]),
      keep: new Set([this.M.ledRed, this.rider.mat.trim, ...(car?.changing ?? [])]),
      tell: (k) => tell(0.55 + 0.25 * k),
    });
    this.update(0);
    await paint();
    await this.hooks.warm((k) => tell(0.8 + 0.2 * k));
    old?.traverse((o) => [o.material ?? []].flat().forEach((m) => m.dispose()));
    this.unseen.look(this.renderer, bike, light.meshes);
    drawing.live = this.settling = true;
    try {
      await this.hooks.settle((k) => tell(0.8 + 0.2 * k));
    } finally {
      this.settling = false;
    }
    this.active = true;
    this.loading = false;
    cover.hidden = true;
    document.documentElement.classList.remove('loading-ride');
    document.documentElement.classList.add('riding');
    $('#ride').hidden = false;
  }

  #mount() {
    const { scene, camera, bike } = this;
    this.hooks.kit.park(false); // the stands stay in the garage
    this.saved = { pick: this.pick, bikeParent: bike.parent, parents: new Map(), near: camera.near, far: camera.far, shadow: this.lights.key.position.clone() };
    this.world.visible = this.sky.visible = this.rig.visible = this.effects.group.visible = true;
    this.floor.visible = false;
    bike.position.set(0, 0, 0);
    this.sprung.add(bike);
    if (!this.car) bike.add(this.steerHead, this.swing);
    for (const [names, to] of [[STEERED, this.steerIn], [SWUNG, this.swingIn]]) for (const n of names) {
      const o = this.parts[n];
      if (!o) continue;
      this.saved.parents.set(o, [o.parent, o.position.clone(), o.rotation.clone()]);
      to.add(o);
    }
    for (const o of this.sliding) if (!this.saved.parents.has(o)) this.saved.parents.set(o, [o.parent, o.position.clone(), o.rotation.clone()]);
    this.#links();
    this.stillChain(false);
    this.steerHead.quaternion.identity();
    this.swing.rotation.z = 0;
    this.slideIn.position.set(0, 0, 0);
    for (const { ring } of this.blur) ring.m.color.copy(ring.from.color); // the livery may have changed
    camera.near = 0.08;
    camera.far = 4200;
    camera.clearViewOffset();
    scene.add(this.sunTarget);
    if (this.drawnLook !== this.look) this.#light();
    this.#weather();
    this.applyLook();
    this.rider = this.hooks.getRider();
    this.ghost.addRider(this.rider);
    this.body = newBody();
    this.#setRider(this.withRider);
    this.film.clear();
    this.hold = 0;
    this.sim.auto = false;
    if (this.race) this.pick = 'off';
    this.#grid();
    this.setAids(this.sim.aids);
    this.car?.pose(0);
    this.#put('#ride-light-name', this.day.name);
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.keys.clear();
    this.keyTurn = 0;
    this.hand = { throttle: 0, brake: 0 };
    this.hands.drop();
    this.setView('chase');
    this.#setAuto(false);
    $('#ride-hint').classList.remove('gone');
    this.moved = false;
    this.frame = 0;
    // a smaller dial, quick to redraw
    this.M.gauge?.size(this.small ? 512 : 1024);
  }

  // out of a race only when pressed twice
  leave() {
    const { race } = this;
    const b = $('#ride-exit');
    if (race && !race.over && !this.sure) {
      this.sure = setTimeout(() => {
        this.sure = null;
        b.textContent = 'ออก';
      }, 3000);
      b.textContent = 'ออกจากการแข่ง?';
      return;
    }
    clearTimeout(this.sure);
    this.sure = null;
    b.textContent = 'ออก';
    this.exit();
  }

  exit() {
    if (!this.active) return;
    this.unwatch();
    this.active = false;
    const { camera, bike } = this;
    this.race?.stop();
    this.race = null;
    this.pick = this.saved.pick;
    this.#upright();
    this.unseen.forget();
    drawing.live = false;
    this.light.hide();
    this.M.gauge?.size();
    this.effects.clear();
    this.engine.drive = null;
    for (const [o, [parent, pos, rot]] of this.saved.parents) {
      parent.add(o);
      o.position.copy(pos);
      o.rotation.copy(rot);
    }
    bike.remove(this.steerHead, this.swing);
    this.saved.bikeParent.add(bike);
    bike.position.set(0, 0, 0);
    this.stillChain(true);
    this.car?.rest();
    for (const g of this.chain) g.visible = false;
    this.#setBlur(0);
    this.hooks.kit.steer(0);
    this.hooks.kit.park(true);
    this.world.visible = this.sky.visible = this.rig.visible = this.ghost.group.visible = this.effects.group.visible = this.rain.mesh.visible = false;
    this.engine.rain = 0;
    this.mirror.rest();
    this.still?.rest();
    this.around.rest();
    this.behind.rest();
    this.shiny = true;
    this.floor.visible = true;
    this.sunTarget.position.set(0, 0, 0);
    this.sunTarget.removeFromParent();
    this.sunTarget.updateMatrixWorld();
    this.lights.key.position.copy(this.saved.shadow);
    this.lights.key.shadow.autoUpdate = true;
    this.lights.key.color.set(0xffffff);
    this.lights.hemi.color.set(0xffffff);
    this.lights.hemi.groundColor.set(0x404040);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.lights.fill.visible = true;
    camera.near = this.saved.near;
    camera.far = this.saved.far;
    camera.up.set(0, 1, 0);
    document.documentElement.classList.remove('riding');
    this.#menu(false);
    $('#ride').hidden = true;
    this.hooks.onExit();
  }

  // how far the cameras stand off
  get shots() {
    return this.car ? SHOTS.car : SHOTS.bike;
  }

  // how the light is, see ride-air.js
  get day() {
    return lookOf(this.look, this.real);
  }

  // which of the looks there are to choose from, and the one of them in use
  get looks() {
    const all = looksFor(settings.scene === 'real');
    return { all, at: Math.max(all.indexOf(this.look), LOOKS[this.look].only ? all.indexOf('day') : 0) };
  }

  // Rain on the road takes grip away, but only in realistic mode, and not in a
  // race: there everybody has the same road, whatever weather each one sees.
  get slick() {
    const real = this.active || this.loading ? this.real : settings.scene === 'real';
    const look = this.active ? this.drawnLook : this.look; // the next sky may still be on its way
    return !!(LOOKS[look].wet && real && this.sim.real && !this.race);
  }

  // the bike as it is fitted, on the road as it is
  #spec(spec) {
    return this.slick ? { ...spec, grip: spec.grip * SLICK } : spec;
  }

  #loadSky() {
    return loadSky(this.day, detail() > 0 && this.renderer.capabilities.maxTextureSize >= 4096);
  }

  // Evening or midday: sky, reflections, and the shade of everything.
  #light() {
    const { real, day } = this;
    this.drawnLook = this.look;
    this.around.kept = 0;
    setLook(day);
    air.airLie.value.y = Math.min(...this.track.h);
    const kind = real ? 'real' : 'drawn';
    this.sky.clear();
    this.sky.add(this.skies[kind] ??= createSky(real));
    this.envs[kind + this.look] ??= outdoorEnvironment(this.renderer, day);
    const { trees } = this.world.userData;
    const casts = trees.cast(this.casts);
    this.casts.draw(casts, trees.leaves);
    casts.dispose();
  }

  #weather() {
    this.engine.rain = air.airWet.value;
    this.rain.mesh.visible = this.engine.rain > 0;
    this.around.leave(this.world);
    const { water } = this.world.userData;
    if (water && this.lake !== water) {
      this.still?.rest();
      this.still = new Mirror(water.userData.seen);
      this.still.leave(this.world);
      this.lake = water;
    }
    if (this.rain.mesh.visible) this.mirror.leave(this.world);
    else this.mirror.rest();
  }

  // A picture like those of the mirrors, and which things show in one of them; null
  // where there are none.
  mirrored() {
    if (!detail()) return null;
    const target = new THREE.WebGLRenderTarget(64, 64, { colorSpace: THREE.SRGBColorSpace, resolveDepthBuffer: false });
    target.texture.internalFormat = 'RGBA8'; // as the picture itself, see picture.js
    target.isXRRenderTarget = true;
    const never = new Set();
    for (const top of [this.sky, this.effects.group, this.rain.mesh, this.ghost.group]) top.traverse((o) => never.add(o));
    const some = [];
    if (this.real) {
      const own = new Set();
      this.rig.traverse((o) => own.add(o));
      const small = new Set(this.around.small);
      some.push((o) => !own.has(o) && !small.has(o));
    }
    for (const mirror of [this.rain.mesh.visible ? this.mirror : this.real && this.world.userData.water ? this.still : null]) if (mirror) {
      const flat = new Set(mirror.flat);
      some.push((o) => !flat.has(o));
    }
    return some.length ? { target, shows: (o) => !never.has(o) && some.some((f) => f(o)) } : null;
  }

  // Before each picture of the ride: what is round the bike, for its paint, and
  // what a wet road mirrors.
  reflect(camera, size) {
    if (!this.active && !this.settling) return; // the studio draws with this as well
    const steady = !this.tumble && !this.sim.fall;
    this.light.from(null);
    this.#mirrored(camera, size, (eye) => this.unseen.from(eye, steady, true));
    this.unseen.from(camera, steady);
    this.light.from(camera, size[1], middle.setFromMatrixPosition(this.rig.matrixWorld).addScaledVector(UP, 0.6));
    this.#shade(steady);
  }

  // At 120 a second the bike's own shadow is drawn anew for every other picture. In
  // between it moves along: nothing else throws one there, and the light goes with the bike.
  #shade(steady) {
    const { key } = this.lights;
    // not before the picture that has the paint's surroundings to draw as well, unless water is drawn before the others
    const keep = this.quick && steady && this.shaded && this.turn % 2 === (this.wet ? 1 : 0) && !!key.shadow.map;
    key.shadow.autoUpdate = this.casting && !keep;
    this.shaded = this.quick && steady && this.casting;
    if (keep) key.shadow.updateMatrices(key);
  }

  #mirrored(camera, size, before) {
    const fine = detail() && this.shiny;
    // Never all of it before one picture. The rider looks into the mirrors: what is
    // behind takes turns with the paint. At 120 a second only every other picture
    // has one of those two, and the lake or the wet road is drawn before the ones between.
    const behind = fine && this.view === 'rider' && !this.show && !this.tumble;
    const { quick } = this;
    this.turn = (this.turn + 1) % 4;
    const off = quick && this.turn % 2 === 1;
    const back = behind && (quick ? this.turn === 2 : this.turn % 2 === 1);
    this.still?.blind(); // from elsewhere the lake shows something else
    if (off || !quick) this.wet = false; // is water drawn in between
    if (!fine || !this.real) this.around.rest();
    else if (!off && !back) {
      tmp.copy(this.rig.position);
      tmp.y += 0.9;
      const far = this.race?.rivals.filter((r) => r.bike.far > 14).map((r) => r.bike.group) ?? [];
      this.around.draw(this.renderer, this.scene, tmp, [this.sky, this.rig, this.effects.group, this.rain.mesh, this.ghost.group, ...far], this.day.exposure);
    }
    if (!behind) this.behind.rest();
    else if (back || !this.behind.target) this.behind.draw(this.renderer, this.scene, this.sprung, [this.rig, this.effects.group, this.rain.mesh, this.ghost.group]);
    // what stands round the lake, while it is in the picture
    const { water } = this.world.userData;
    if (!fine || !this.real || !water || this.rain.mesh.visible) this.still?.rest();
    else if (!inView(water, camera)) this.still.kept = false;
    else if (off || !quick || !this.still.again(camera)) {
      this.still.lay(water.geometry.boundingSphere.center.x, water.geometry.boundingSphere.center.y, water.geometry.boundingSphere.center.z, UP);
      this.still.draw(this.renderer, this.scene, camera, [this.sky, this.effects.group, this.rain.mesh, this.ghost.group], size);
      this.wet = true;
    }
    if (!this.rain.mesh.visible) return;
    if (!fine) return this.mirror.rest();
    const { sim, mirror, rig } = this;
    this.wet = true;
    if (quick && !off && mirror.stay(camera)) return;
    const { x, y, z } = rig.position;
    tmp.set((sim.rise(-1, 0) - sim.rise(1, 0)) / 2, 1, (sim.rise(0, -1) - sim.rise(0, 1)) / 2).normalize();
    mirror.lay(x, y, z, tmp);
    mirror.draw(this.renderer, this.scene, camera, [this.sky, this.effects.group, this.rain.mesh, this.ghost.group], size, before);
  }

  async setLight(look) {
    if (!LOOKS[look] || look === this.look) return;
    this.look = look;
    try {
      localStorage.setItem(LIGHT, look);
    } catch {}
    if (!this.active) return; // see #mount
    await this.#loadSky();
    if (!this.active || this.look !== look) return; // changed again meanwhile
    this.#light();
    this.#weather();
    this.applyLook();
    this.#put('#ride-light-name', this.day.name);
    if (this.raced !== this.#key()) this.#grid(); // another road to ride on
  }

  nextLight() {
    const { all, at } = this.looks;
    return this.setLight(all[(at + 1) % all.length]);
  }

  // What the next ride will be like, for the title screen: each choice with its
  // place among the others.
  choices() {
    const { real } = this.sim;
    const { all: looks, at: lightAt } = this.looks;
    const own = this.laps[this.#key(setupKey(this.hooks.kit.on))];
    const { who, list } = this.#rivals();
    const { course } = this.track;
    const courses = Object.keys(COURSES);
    return {
      real,
      target: course.target[this.kind.id][this.slick ? 'wet' : real ? 'real' : 'easy'],
      course: { name: course.name, about: course.about, at: courses.indexOf(course.id), of: courses.length },
      best: own?.t || 0,
      mode: { name: real ? 'สมจริง' : 'ขี่ง่าย', at: real ? 0 : 1, of: 2 },
      light: { name: LOOKS[looks[lightAt]].name, at: lightAt, of: looks.length },
      ghost: { name: who === 'off' ? 'ไม่มี' : GHOSTS[who].name, at: list.indexOf(who), of: list.length },
    };
  }

  // daylight instead of the studio (also after a theme change)
  applyLook() {
    if (!this.envs) return; // still being built
    const { scene, lights } = this;
    scene.background = null;
    const look = this.day;
    scene.fog = new THREE.FogExp2(look.haze, look.thin * 0.7); // for the few things without the sun in their haze
    scene.environment = this.envs[(this.real ? 'real' : 'drawn') + this.look];
    air.airRound.value = scene.environment.userData.round;
    scene.environmentRotation.set(0, 0, 0);
    scene.environmentIntensity = look.env;
    lights.key.intensity = look.power;
    lights.key.color.copy(look.key);
    lights.fill.visible = false; // every lamp costs time in every pixel, also when dark
    lights.hemi.intensity = look.hemi;
    lights.hemi.color.set(look.above);
    lights.hemi.groundColor.set(look.below);
    this.renderer.toneMapping = THREE.CustomToneMapping; // see ride-air.js
    this.renderer.toneMappingExposure = look.exposure;
  }

  // ---------------------------------------------------------------- controls
  #wire() {
    const KEY = { ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'half', ShiftRight: 'half' };
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.show) {
        if (this.bar.key(e)) e.preventDefault();
        return;
      }
      const k = KEY[e.code];
      if (k) {
        e.preventDefault();
        this.keys.add(k);
        if (this.sim.auto && k !== 'half') this.#setAuto(false);
      } else if (!e.repeat && e.code === 'KeyC') this.nextView();
      else if (!e.repeat && e.code === 'KeyR') this.back();
      else if (!e.repeat && e.code === 'KeyG') !this.race && this.nextGhost();
      else if (!e.repeat && e.code === 'KeyM') !this.race && this.setMode(!this.sim.real);
      else if (!e.repeat && e.code === 'KeyT' && this.sim.real) this.setAids(!this.sim.aids);
      else if (!e.repeat && e.code === 'KeyV') this.watch();
      else if (!e.repeat && e.code === 'Escape') this.leave();
    });
    window.addEventListener('keyup', (e) => {
      if (KEY[e.code]) this.keys.delete(KEY[e.code]);
    });
    const pad = $('#ride-steer');
    this.hands = new Hands({
      pad, knob: $('#ride-knob'), pedals: $('.ride-pedals'), gas: $('#ride-gas'), brake: $('#ride-brake'),
      real: () => this.sim.real,
      used: () => this.sim.auto && this.active && this.#setAuto(false),
    });
    const drop = () => {
      this.keys.clear();
      this.hands.drop();
    };
    this.letGo = drop;
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', () => document.hidden && drop());

    // two quick taps and a hold: an iPhone brings up its glass for picking text,
    // even where none can be picked, unless the page keeps the touch for itself
    // (src/hands.js does so for the buttons)
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.cancelable && this.active) e.preventDefault();
    }, { passive: false });

    // drag the picture to look round the bike, wheel to move closer
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.active) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.active || !drag || e.pointerId !== drag.id) return;
      this.orbit.yaw = wrap(this.orbit.yaw - (e.clientX - drag.x) * 0.006);
      this.orbit.pitch = clamp(this.orbit.pitch + (e.clientY - drag.y) * 0.004, -0.25, 1.1);
      this.orbit.idle = 0;
      Object.assign(drag, { x: e.clientX, y: e.clientY });
    });
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.orbit.zoom = clamp(this.orbit.zoom * Math.exp(e.deltaY * 0.001), 0.6, 2.4);
    }, { passive: false });

    const button = (sel, f) => $(sel).addEventListener('click', (e) => {
      f();
      e.currentTarget.blur(); // so that Space goes to the throttle
    });
    button('#ride-exit', () => this.leave());
    button('#ride-more', () => this.#menu($('#ride-more').getAttribute('aria-expanded') !== 'true'));
    for (const el of [this.canvas, pad, $('.ride-pedals')]) el.addEventListener('pointerdown', () => this.#menu(false));
    button('#ride-cam', () => this.nextView());
    button('#ride-auto', () => {
      const on = !this.sim.auto;
      this.#setAuto(on);
      // sitting back to watch: show the race, until you ride again
      if (on && this.view === 'chase' && this.pick !== 'off') {
        this.setView('both');
        this.watching = true;
      }
    });
    button('#ride-replay', () => this.watch());
    button('#ride-watch', () => this.watch(this.offer.from));
    button('#ride-rider', () => this.#setRider(!this.withRider));
    button('#ride-back', () => this.back());
    button('#ride-mode', () => this.setMode(!this.sim.real));
    button('#ride-aids', () => this.setAids(!this.sim.aids));
    button('#ride-light', () => this.nextLight());
    button('#ride-ghost', () => this.nextGhost());
    button('#ride-mute', () => {
      this.engine.muted = !this.engine.muted;
      $('#ride-mute').setAttribute('aria-pressed', String(!this.engine.muted));
    });
    this.bar = new ReplayBar(this, this.canvas);
  }

  #setAuto(on) {
    this.sim.auto = on;
    if (!on && this.watching) this.setView('chase');
    $('#ride-auto').setAttribute('aria-pressed', String(on));
    $('#ride').dataset.auto = on ? 'on' : 'off';
  }

  // the settings that fold away on a phone
  #menu(open) {
    $('#ride-more').setAttribute('aria-expanded', String(open));
    $('#ride').dataset.menu = open ? 'on' : 'off'; // and with them the times a phone has no room for
  }

  #setRider(on) {
    this.withRider = on;
    this.rider.group.visible = on;
    if (this.ghost.rider) this.ghost.rider.visible = on;
    $('#ride-rider').setAttribute('aria-pressed', String(on));
  }

  // what the settings page can change: each with its value, set, and a list
  options() {
    return {
      mode: { value: () => (this.sim.real ? 'real' : 'easy'), set: (v) => !this.race && this.setMode(v === 'real') },
      aids: { value: () => this.sim.aids, set: (v) => this.setAids(v) },
      light: { value: () => this.looks.all[this.looks.at], set: (v) => this.setLight(v), list: () => this.looks.all.map((id) => [id, LOOKS[id].name]) },
      rider: { value: () => this.withRider, set: (v) => (this.active ? this.#setRider(v) : (this.withRider = v)) },
    };
  }

  // Stands still while the settings are open; not in a race, which goes on.
  rest(on) {
    this.#menu(false);
    this.letGo();
    this.resting = on && this.active && !this.race && !this.show;
    // the bike moves out from behind the settings
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    const box = on && this.active && document.querySelector('.set-box')?.getBoundingClientRect();
    if (box && w > h && box.left > w * 0.25) this.camera.setViewOffset(w, h, (w - box.left) / 2, 0, w, h);
    else this.camera.clearViewOffset();
    if (this.active) this.engine.muted = this.resting ? true : this.quiet ?? false;
  }

  // after the finish: it rides on by itself
  coast() {
    this.#setAuto(true);
  }

  // a word in the middle of the picture for s seconds; sign: ahead, behind, none
  tell(what, sign, s) {
    this.#put('#ride-result', what);
    $('#ride-result').dataset.sign = sign;
    this.held = s;
  }

  setView(v) {
    this.view = v;
    this.watching = false;
    this.orbit.yaw = this.orbit.pitch = 0;
    const name = v === 'rider' && this.kind.car ? 'มุมคนขับ' : CAMERA_NAMES[v];
    for (const el of document.querySelectorAll('.cam-name')) el.textContent = name;
  }

  nextView() {
    const list = this.show ? (this.kind.car ? [...REPLAY_CAMERAS, 'pod'] : REPLAY_CAMERAS) : (this.kind.car ? CAR_CAMERAS : CAMERAS).filter((v) => v !== 'both' || this.pick !== 'off');
    this.setView(list[(list.indexOf(this.view) + 1) % list.length]);
  }

  // back to the middle of the road, pointing the right way
  back() {
    const { sim } = this;
    sim.recover();
    this.#upright();
    this.camYaw = sim.yaw;
  }

  // Off the bike: the rider slides on alone.
  #thrown() {
    const { sim } = this;
    const f = (this.fallen = sim.fall);
    this.fallView = { cut: this.view === 'rider' || this.view === 'pod', from: this.camera.position.clone().sub(this.rig.position), side: f.side };
    if (!this.car) {
      this.rider.group.updateWorldMatrix(true, false);
      this.tumble = new Tumble(this.rider, this.rider.group.matrixWorld, f, sim.yaw, sim.v);
      this.scene.add(this.rider.group);
      this.#lit(4.5);
    }
    if (this.show) return;
    this.crashes++;
    const [what, why] = (this.car ? CAR_FALLS : FALLS)[f.kind];
    this.#put('#ride-fall-what', what);
    this.#put('#ride-fall-why', why);
    this.#put('#ride-fall-tip', this.crashes % 4 === 3 ? 'ถ้ายากไป กดปุ่มโหมดเพื่อเปลี่ยนเป็น “ขี่ง่าย”' : '');
    $('#ride-fall').hidden = false;
    this.#suggest(this.film.t - 6);
  }

  // how far round the bike the lamp's shadow reaches, m
  #lit(side) {
    const { camera } = this.lights.key.shadow;
    Object.assign(camera, { left: -side, right: side, top: side, bottom: -side });
    camera.updateProjectionMatrix();
  }

  // back on it
  #upright(cut = false) {
    if (!this.fallen) return;
    this.fallen = null;
    if (this.tumble) {
      this.tumble.home.add(this.rider.group);
      this.rider.group.position.set(0, 0, 0);
      this.#lit(1.8);
    }
    this.tumble = null;
    this.body = newBody();
    this.camYaw = this.sim.yaw;
    this.camLean = 0;
    $('#ride-fall').hidden = true;
    if (cut) return;
    // the picture dips to black over the jump
    const fade = $('#ride-fade');
    fade.classList.remove('dip');
    void fade.offsetWidth;
    fade.classList.add('dip');
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    if (this.show) {
      this.#replay(dt);
      return;
    }
    const { sim } = this;
    if (this.resting) dt = 0;
    else this.beat = performance.now() * 0.001;
    if (this.hold) dt = this.#ready(dt);
    const { hands } = this;
    hands.update(Math.min(dt || 1 / 60, 0.1));
    const has = (k) => (this.keys.has(k) ? 1 : 0);
    // Keys are all or nothing: in realistic mode the hand takes a moment to
    // squeeze, and Shift holds it half way.
    for (const [k, key] of [['throttle', 'up'], ['brake', 'down']]) {
      const to = has(key) * (sim.real && has('half') ? 0.5 : 1);
      const now = this.hand[k];
      this.hand[k] = sim.real ? (to > now ? Math.min(to, now + 2.6 * dt) : Math.max(to, now - 7 * dt)) : to;
      sim.input[k] = Math.max(this.hand[k], hands[k]);
    }
    this.keyTurn = keySteer(this.keyTurn, clamp(has('right') - has('left') + hands.dir, -1, 1), Math.min(dt, 0.25), settings.turn);
    sim.input.steer = clamp(this.keyTurn + hands.steer, -1, 1);
    const { best, lap } = sim;
    this.race?.before();
    if (dt > 0) sim.step(Math.min(dt, 0.25));
    if (!sim.fall && this.fallen) this.film.jump();
    this.#falls();
    if (sim.lap !== lap && this.rival) {
      // the result of the lap stays up for a moment
      const g = sim.last - this.rival.lap.s[this.rival.lap.s.length - 1];
      const { win, lose } = GHOSTS[this.rival.who];
      this.#showGap(g);
      const alone = this.pick === 'off';
      this.#put('#ride-result', clock(sim.last) + (alone ? '' : ' · ' + (Math.abs(g) < 0.015 ? 'เวลาเท่ากัน' : `${g < 0 ? win : lose} ${Math.abs(g).toFixed(2)} วิ`)));
      $('#ride-result').dataset.sign = alone ? 'none' : g < 0 ? 'ahead' : 'behind';
      this.held = 5;
    }
    if (sim.lap !== lap && !this.race) this.#suggest(this.film.t - sim.last);
    if (this.held && !(this.held = Math.max(0, this.held - dt))) this.#put('#ride-result', '');
    if (sim.best !== best) {
      const key = this.#key();
      delete this.laps[key]; // newest last
      const list = (a, d) => a.map((q) => +q.toFixed(d));
      this.laps[key] = { t: +sim.best.toFixed(3), s: list(sim.bestSplit, 3), o: list(sim.bestLine, 2), lead: +sim.bestLead.toFixed(3) };
      const others = Object.keys(this.laps).filter((k) => !k.endsWith('|')); // those of tuned bikes
      if (others.length > 16) delete this.laps[others[0]];
      try {
        localStorage.setItem(LAPS, JSON.stringify(this.laps));
      } catch {}
      this.hooks.onBest?.({ course: this.track.course.id, real: sim.real });
    }
    this.#pose();
    this.#marks(Math.min(dt, 0.1));
    if (this.tumble) this.#slide(Math.min(dt, 0.1));
    else if (this.withRider) this.#sit(Math.min(dt, 0.1));
    this.#haunt(Math.min(dt, 0.25));
    if (dt > 0) this.film.add(sim, Math.min(dt, 0.25), this.ghostTime === null || this.pick === 'off' ? null : { lap: this.ghostLap, tail: this.tail, who: this.tinted, t: this.ghostTime });
    this.#look(Math.min(dt, 0.1));
    this.race?.after(Math.min(dt, 0.25));
    this.#hud();
    this.frame++;
    if (this.offer && this.film.t > this.offer.until) this.#suggest(null);
  }

  #falls() {
    const { sim } = this;
    if (sim.fall && sim.fall !== this.fallen) this.#thrown();
    else if (!sim.fall && this.fallen) this.#upright();
  }

  // the rider in the seat
  #sit(dt) {
    if (this.car) return;
    const { sim } = this;
    this.rider.pose(bodyPose(this.body, { v: sim.v, thr: sim.thr, brk: sim.brk, lean: sim.lean, bank: sim.road.bank, kappa: sim.kappa, squat: sim.rear.x, steer: this.bars }, dt, this.reducedMotion, this.beat));
  }

  // ---------------------------------------------------------------- replay
  // For a while after a fall or a lap: a button to see it again, from there.
  #suggest(from) {
    if (this.race && !this.race.over) from = null;
    this.offer = from === null ? null : { from, until: this.film.t + 9 };
    $('#ride-watch').hidden = !this.offer;
  }

  // See the last minutes again, starting at `from` in the film's time; if that
  // is left out, from the start of this lap, or of the one before.
  watch(from = null) {
    const { film, sim } = this;
    if (!this.active || this.show || film.end - film.start < 1.5 || (this.race && !this.race.over)) return;
    if (from === null) from = [...film.laps].reverse().map((q) => q.t).find((t) => t < film.end - 6) ?? film.start;
    this.#suggest(null);
    this.#menu(false);
    this.letGo();
    this.crew ??= placeCameras(this.track);
    this.actor = actor(sim);
    from = clamp(from, film.start, film.end);
    this.show = { t: from, from, playing: true, rate: 1, seek: true, view: this.view };
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.setView(this.filmView || 'tv');
    this.bar.open();
  }

  // back to riding, just where it was left
  unwatch() {
    if (!this.show) return;
    this.bar.clip?.close();
    const { sim, show } = this;
    this.filmView = this.view;
    this.#upright(true);
    this.show = null;
    this.bar.close();
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.setView(show.view === 'both' && this.pick === 'off' ? 'chase' : show.view);
    if (sim.fall) sim.recover();
    this.film.jump();
    this.effects.clear();
    this.body = newBody();
    this.#settle(sim);
    this.camYaw = sim.yaw;
    this.camLean = sim.lean;
    this.ghostTime = null;
    this.tail = null;
    // at speed there is a moment to get hold of the bars again
    this.hold = sim.auto || sim.v < 3 ? 0 : 3;
  }

  // counting down before the bike moves on
  #ready(dt) {
    const { hands, keys } = this;
    this.hold = hands.any || keys.size ? 0 : Math.max(0, this.hold - dt);
    const n = Math.ceil(this.hold);
    if (n !== this.told) $('#ride-count').textContent = (this.told = n) || '';
    return this.hold ? 0 : dt;
  }

  // the rider as after sitting like this for a while
  #settle(sim, body = this.body) {
    const s = { v: sim.v, thr: sim.thr, brk: sim.brk, lean: sim.lean, bank: sim.road?.bank ?? sim.bank, kappa: sim.kappa };
    for (let i = 0; i < 50; i++) bodyPose(body, s, 1 / 25, true, 0);
  }

  // Which part of the film is on: a fall is slowed down at full speed.
  #tempo() {
    const { show, film } = this;
    if (show.rate !== 1) return show.rate;
    const f = film.falls.find((q) => show.t > q.t - 1 && show.t < q.t + 2.4);
    if (!f) return 1;
    const d = show.t - f.t;
    return 1 - 0.68 * smoothstep(d, -1, -0.4) * (1 - smoothstep(d, 1.5, 2.4));
  }

  #replay(dt) {
    const { show, film } = this;
    show.pace = show.playing ? this.#tempo() : 0;
    const from = show.t;
    if (!show.seek) show.t = Math.min(film.end, show.t + Math.min(dt, 0.1) * show.pace);
    const step = show.t - from;
    if (show.playing && show.t >= film.end) show.playing = false;
    this.beat = show.t;
    const live = this.sim;
    this.sim = this.actor;
    try {
      const s = act(this.sim, film, show.t, step);
      if (show.seek) this.#cue();
      this.#falls();
      this.#pose();
      this.#marks(step);
      if (this.tumble) this.#slide(step);
      else if (this.withRider) this.#sit(step);
      const g = film.ghosts[s.ghost];
      this.#spectre(g ? { ...g, t: s.ghostT } : null, step, show.seek);
      this.#look(step, show.seek);
      this.race?.replay(show.t, step);
      this.#hud(show.seek);
      this.#mic();
    } finally {
      this.sim = live;
    }
    show.seek = false;
    this.frame++;
    this.bar.tell(show, film, dt);
  }

  // Somewhere else in the film at once: everything that moves on from one
  // picture to the next starts afresh.
  #cue() {
    const { show, film, sim } = this;
    this.#upright(true);
    this.effects.clear();
    this.body = newBody();
    this.ghost.restart();
    const { fall } = sim;
    if (fall) {
      // from where it went wrong up to here
      const to = show.t;
      const t0 = film.falls.find((q) => q.fall === fall).t;
      act(sim, film, t0 - 0.02);
      this.#settle(sim);
      this.#pose();
      if (this.withRider) this.#sit(0);
      act(sim, film, t0 + 0.034);
      this.#falls();
      for (let t = t0; t < to - 1e-6; t += 1 / 40) {
        act(sim, film, Math.min(to, t + 1 / 40));
        this.#pose();
        this.#slide(Math.min(1 / 40, to - t));
      }
      act(sim, film, to);
    } else this.#settle(sim);
    this.camYaw = sim.yaw;
    this.camLean = fall ? 0 : sim.lean;
  }

  // the rider on the ground, apart from the bike
  #slide(dt) {
    this.tumble?.update(dt, this.sim.off, (p) => this.#fence(p, 1.15), (x, z) => this.#ground(x, z));
  }

  // What a microphone by the road hears: the pitch falls as the bike goes past,
  // and drops along with a slowed-down picture.
  #mic() {
    const { show, sim, camera, engine } = this;
    const d = engine.drive;
    if (!show.pace) {
      engine.drive = { rpm: 0, load: 0, speed: 0, cut: true, off: true };
      return;
    }
    let shift = show.pace;
    if (this.apart) {
      const to = tmp.set(camera.position.x - sim.x, camera.position.y - sim.road.y, camera.position.z - sim.z).normalize();
      shift *= 343 / (343 - sim.v * (Math.cos(sim.yaw) * to.x - Math.sin(sim.yaw) * to.z));
      d.speed *= 0.3; // no wind in the ears
    }
    d.rpm *= shift;
    d.squeal *= show.pace;
  }

  // walls, bridges and people near an ear there, with the direction to its
  // right; near: metres from it to the engine
  hears(ear, right, near) {
    const { track } = this;
    if (this.place?.track !== track) this.place = new Surroundings(track);
    return this.place.hear(this.sim.pos, ear, right, near, this.apart);
  }

  // the picture is taken from beside the road, not from the bike
  get apart() {
    return !!this.show && (this.view === 'tv' || this.view === 'heli');
  }

  #pose() {
    const { sim, car } = this;
    const { fall, limits } = sim;
    // the tail steps out about the front wheel
    const step = fall ? fall.turn : car || sim.real ? -limits.slide : 0;
    const about = car ? car.middle : FA.x * (fall ? Math.exp(-3 * fall.t) : 1);
    const yaw = sim.yaw + step;
    const dx0 = about * (Math.cos(sim.yaw) - Math.cos(yaw));
    const dz0 = -about * (Math.sin(sim.yaw) - Math.sin(yaw));
    this.rig.position.set(sim.x + dx0, sim.road.y + sim.rise(dx0, dz0), sim.z + dz0);
    // flat on the road, uphill or banked
    const { slope, bank } = sim.heading(yaw);
    this.rig.rotation.set(bank, yaw, slope, 'YZX');
    const tilt = sim.lean - sim.road.bank; // lean against the road
    if (car) car.pose(tilt);
    else this.#ridden(tilt);
    // sun and its shadow follow the bike
    this.sunTarget.position.set(sim.x, sim.road.y + 0.5, sim.z);
    if (this.tumble) this.sunTarget.position.lerp(tmp.copy(this.tumble.pos).setY(this.#ground(this.tumble.pos.x, this.tumble.pos.z) + 0.5), 0.5);
    this.lights.key.position.copy(this.sunTarget.position).addScaledVector(SUN, 7.5);
    // into the shade of a tree and out again
    const { x, z } = this.sunTarget.position;
    const [ax, az] = [Math.cos(sim.yaw) * 0.6, -Math.sin(sim.yaw) * 0.6];
    const lit = ((this.casts.at(x - ax, z - az) + this.casts.at(x, z) + this.casts.at(x + ax, z + az)) / 3) * cloudAt(x, z);
    this.lit = 0.13 + 0.87 * lit;
    this.lights.key.intensity = this.day.power * this.lit;
    air.airFix.value = 1 / this.lit;
    if (car) return;
    // tail light brightens under braking
    this.M.ledRed.emissiveIntensity = sim.brk > 0.05 ? 9 : 3;
    // instruments: the figures often enough to read, without repainting every frame
    if (this.M.gauge) {
      if (this.frame % (this.view === 'rider' ? 6 : 24) === 0) this.M.gauge.set({ rpm: sim.rpm, on: true, speed: Math.round(sim.v * 3.6), gear: sim.neutral ? 'N' : sim.gear });
      else this.M.gauge.turn(sim.rpm);
    }
  }

  // the parts of a motorcycle, leaning so far against the road
  #ridden(tilt) {
    const { sim } = this;
    const { fall, limits } = sim;
    // over the wheel that is still on the road
    const tip = sim.real ? limits.pitch : 0;
    const axle = tip > 0 ? RA : FA;
    this.tip.rotation.z = tip;
    this.tip.position.copy(axle).sub(tmp.copy(axle).applyAxisAngle(v3(0, 0, 1), tip));
    const c = Math.max(0.62, Math.cos(tilt));
    this.roll.rotation.x = tilt;
    this.roll.position.z = -0.085 * Math.sin(tilt);
    // lying on its side, on whatever sticks out
    const q = clamp((Math.abs(tilt) / Math.PI - 0.25) * 60, 0, 12.99);
    const bed = this.beds[tilt < 0 ? -1 : 1];
    this.roll.position.y = fall ? Math.min(1, fall.t * 4) * lerp(bed[Math.floor(q)], bed[Math.floor(q) + 1], q % 1) : 0;
    // front wheel slides along the fork, rear wheel swings about its pivot
    const cf = sim.front.x;
    for (const o of this.sliding) o.position.copy(this.saved.parents.get(o)[1]).addScaledVector(SD, cf);
    this.slideIn.position.copy(SD).multiplyScalar(cf);
    const dx = RA.x - PIVOT.x;
    const dy = RA.y - PIVOT.y;
    const l = Math.hypot(dx, dy);
    const swing = -(Math.asin((dy + sim.rear.x) / l) - Math.asin(dy / l));
    this.swing.rotation.z = swing;
    const rx = PIVOT.x + dx * Math.cos(swing) - dy * Math.sin(swing);
    const ry = PIVOT.y + dx * Math.sin(swing) + dy * Math.cos(swing);
    const fx = FA.x + SD.x * cf;
    const fy = FA.y + SD.y * cf;
    // height and pitch that keep both tyres on the road; a leaning tyre rests
    // on the side of its crown, so its axle stands a little higher
    const up = 1 / c - 1;
    const Yf = R_FRONT + CROWN.f * up;
    const Yr = R_REAR + CROWN.r * up;
    const pitch = (Yf - fy - (Yr - ry)) / (fx - rx);
    this.sprung.rotation.z = pitch;
    this.sprung.position.y = Yr - ry * Math.cos(pitch) - rx * Math.sin(pitch);
    if (sim.rpm > 200 && !this.reducedMotion) this.sprung.position.y += Math.sin(this.beat * 120) * 0.0004;
    this.bars = sim.steerAngle + (this.reducedMotion ? 0 : sim.shake.x);
    this.steerHead.quaternion.setFromAxisAngle(SD, -this.bars);
    this.hooks.kit.steer(-this.bars); // a steering damper follows
    this.parts.FrontWheel.rotation.z = -sim.spin.f;
    this.parts.RearWheel.rotation.z = -sim.spin.r;
    this.#setBlur(smoothstep(sim.v, 7, 14));
    const links = (sim.dist * (this.chainR / R_REAR)) / this.pitch;
    const k = Math.floor((((links % 2) + 2) % 2) * 3) % 6;
    this.chain.forEach((g, i) => (g.visible = i === k));
  }

  // height of the road, or of the grass beside it, not far from the bike
  #ground(x, z) {
    const { track, sim } = this;
    return track.surface(track.locate(x, z, sim.pos.i), (this.under ??= {})).y;
  }

  // keeps a place d metres inside the barrier; true if it had to
  #fence(p, d) {
    const spot = this.track.locate(p.x, p.z, this.sim.pos.i);
    const over = Math.abs(spot.off) - (this.track.wall(spot.i, spot.off) - d);
    if (over <= 0) return false;
    p.x -= Math.sin(spot.yaw) * Math.sign(spot.off) * over;
    p.z -= Math.cos(spot.yaw) * Math.sign(spot.off) * over;
    return true;
  }

  // sparks, smoke and dust, and what the tyres and metal sound like
  #marks(dt) {
    const { sim, effects } = this;
    const { fall, limits: L } = sim;
    const { v } = sim;
    const { x, y, z } = this.rig.position;
    const yaw = this.rig.rotation.y;
    const at = (along, aside) => {
      const [dx, dz] = [Math.cos(yaw) * along + Math.sin(yaw) * aside, Math.cos(yaw) * aside - Math.sin(yaw) * along];
      return tmp.set(x + dx, y + sim.rise(dx, dz), z + dz);
    };
    effects.road = (px, pz) => y + sim.rise(px - x, pz - z);
    const vel = v3(Math.cos(sim.yaw) * v, Math.tan(sim.road.slope) * v, -Math.sin(sim.yaw) * v);
    let squeal = 0;
    let scrape = 0;
    const wet = air.airWet.value;
    if (this.car) ({ squeal, scrape } = this.car.marks(at, vel, wet, dt));
    else if (fall) {
      if (fall.t > fall.air && v > 1) {
        const p = at(Math.random() - 0.5, fall.side * 0.36);
        if (sim.off) effects.rub('bike', p, vel, 1, sim.ground, dt);
        else effects.scrape(p, vel, dt);
        scrape = clamp(v / 18, 0, 1) * (sim.off ? 0.35 : 1);
      }
      if (this.tumble?.sliding && this.withRider) effects.rub('body', tmp.copy(this.tumble.pos).setY(this.#ground(this.tumble.pos.x, this.tumble.pos.z)), tmp2.copy(this.tumble.v), 0.35, sim.ground, dt);
    } else if (sim.off && v > 5) effects.rub('dust', at(RA.x, 0), vel, clamp(v / 25, 0.2, 0.8), sim.ground, dt);
    else if (sim.real && v > 3) {
      const rear = clamp(Math.abs(L.slide) * 4 + (L.use.r - 1) * 3, 0, 1);
      const front = clamp(L.locked * 6 + (L.wash - 0.3) * 1.2, 0, 1);
      if (rear > 0.12) effects.rub('rear', at(RA.x, 0), vel, rear, 'road', dt);
      if (front > 0.12) effects.rub('front', at(FA.x, 0), vel, front, 'road', dt);
      squeal = Math.max(rear, front, clamp((Math.max(L.use.f, L.use.r) - 0.9) * 2.5, 0, 0.3));
    }
    if (wet && !fall && !sim.off && !this.car) {
      effects.spray('rear', at(RA.x - 0.2, 0), vel, wet, dt);
      effects.spray('front', at(FA.x - 0.1, 0), vel, wet * 0.4, dt);
    }
    if (wet) this.race?.wake((key, p, v) => effects.spray(key, p, v, wet, dt), this.camera.position);
    effects.update(dt, this.hooks.tall() / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    // Down a gear the throttle blips to bring the revs up; up a gear the spark
    // is cut for a moment (the car's gearbox needs only 30 ms).
    if (sim.gear !== this.geared) {
      this.blip = sim.gear < this.geared && v > 4 && !sim.neutral ? 0.12 : 0;
      this.geared = sim.gear;
    }
    this.blip = Math.max(0, this.blip - dt);
    const blip = this.blip > 0 && !fall;
    this.engine.drive = {
      rpm: sim.rpm, load: blip ? Math.max(sim.thr, 0.55) : sim.thr, speed: v, cut: sim.shiftT > (this.car ? 0.025 : 0) && !blip, off: !!fall, squeal, scrape,
      on: fall ? '' : sim.ground, motor: hums(sim),
    };
  }

  #setBlur(b) {
    for (const { sharp, ring } of this.blur) {
      for (const o of sharp) o.visible = b < 0.6 && !o.userData.off;
      ring.g.visible = b > 0;
      ring.m.opacity = ring.alpha * (b < 0.6 ? b : 1);
    }
    for (const o of this.hooks.kit.spokes()) o.visible = b < 0.6;
  }

  // From beside the road, or the air above it: [position, target, fov, near].
  #broadcast(dt, jump) {
    const { sim, view, orbit, beat: t } = this;
    const { fall } = sim;
    const calm = this.reducedMotion;
    const aspect = this.camera.aspect;
    const { room: [high, long], mid: middling, far: away } = this.shots;
    const mid = v3(sim.x, sim.road.y + middling + (this.withRider && !this.car ? 0.17 : 0), sim.z);
    let room = Math.max(high, long / aspect); // metres of the scene from top to bottom
    let apart = 0; // rider and bike
    if (fall && this.withRider && this.tumble) {
      const p = this.tumble.pos;
      apart = Math.hypot(p.x - sim.x, p.z - sim.z);
      mid.lerp(tmp.set(p.x, this.#ground(p.x, p.z) + 0.3, p.z), 0.5);
      room = Math.max(room, 2.6 + apart * 0.75, (2.6 + apart) / aspect);
    } else if (this.ghost.group.visible) {
      // the other bike too, as long as they are close
      const g = this.ghost.group.position;
      const d = Math.hypot(g.x - sim.x, g.z - sim.z);
      const pair = 1 - smoothstep(d, 5, 12);
      mid.lerp(tmp.set(g.x, mid.y, g.z), 0.4 * pair);
      room += (Math.min(d, 12) * 0.45 * pair) / Math.min(1, aspect);
    }
    room *= orbit.zoom;
    if (view === 'heli') {
      // round it in wide arcs, a little behind most of the time
      let a = this.camYaw + 0.95 * Math.sin(t * 0.21 + 0.6);
      if (fall) {
        // over to the side of the road, away from the barrier
        const { yaw, off } = sim.pos;
        const s = Math.sign(off);
        a += wrap(Math.atan2(-Math.cos(yaw) * s, Math.sin(yaw) * s) + 0.5 - a) * smoothstep(fall.t, 0, 1.6);
      }
      a += orbit.yaw;
      const p = clamp(0.5 + 0.13 * Math.sin(t * 0.13) + orbit.pitch, 0.12, 1.4);
      const d = away * Math.max(1, 0.75 / aspect) * orbit.zoom + (fall ? (apart * 0.9) / Math.min(1, aspect) : sim.v * 0.05);
      const pos = mid.clone().add(v3(-Math.cos(a) * Math.cos(p) * d, Math.sin(p) * d, Math.sin(a) * Math.cos(p) * d));
      this.#fence(pos, 1.2); // nothing stands on this side of the barriers
      pos.y = Math.max(pos.y, this.#ground(pos.x, pos.z) + 1);
      return [pos, mid.addScaledVector(v3(Math.cos(sim.yaw), 0, -Math.sin(sim.yaw)), fall ? 0 : 1.2), aspect < 0.8 ? 56 : 42, 0.5];
    }
    const cam = this.#fallCam() ?? onAir(this.crew, this.track, sim.pos.i);
    const pos = v3(cam.x, cam.y, cam.z);
    const cut = jump || cam !== this.onAir;
    this.onAir = cam;
    const to = mid.sub(pos);
    const d = Math.max(1.5, to.length());
    let yaw = Math.atan2(-to.z, to.x);
    let pitch = Math.asin(clamp(to.y / d, -1, 1));
    // wide when far off, so that the place is seen, and never closer than the lens can
    const fov = clamp((2 * Math.atan((room + d * 0.028) / 2 / d) * 180) / Math.PI, 4, 68);
    const tv = (this.tv ??= {});
    if (cut) Object.assign(tv, { yaw, pitch, fov, lag: 0, drop: 0 });
    tv.fov += (fov - tv.fov) * (1 - Math.exp(-dt * 6));
    tv.fov = clamp(tv.fov, fov * 0.8, fov * 1.25);
    const rad = (tv.fov * Math.PI) / 180;
    if (dt > 0) {
      // whoever holds it is always a little late
      const k = 1 - Math.exp(-dt * 5);
      tv.lag += (clamp(wrap(yaw - tv.yaw) / dt * -0.05, -0.09 * rad, 0.09 * rad) - tv.lag) * k;
      tv.drop += (clamp((pitch - tv.pitch) / dt * -0.05, -0.05 * rad, 0.05 * rad) - tv.drop) * k;
    }
    Object.assign(tv, { yaw, pitch });
    const hand = calm ? 0 : 0.011 * rad;
    yaw += (calm ? 0 : tv.lag) + hand * (Math.sin(t * 1.3) + 0.6 * Math.sin(t * 2.9 + 1));
    pitch += (calm ? 0 : tv.drop) + hand * (Math.sin(t * 1.7 + 2) + 0.5 * Math.sin(t * 3.7));
    return [pos, pos.clone().add(v3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw))), tv.fov, 0.4];
  }

  // Around a fall one camera follows all of it; null at other times.
  #fallCam() {
    const { film, show, track } = this;
    const q = film.falls.find((f) => show.t > f.t - 1.3 && show.t < (f.up ?? Infinity));
    if (!q) return null;
    if (show.fell !== q) {
      const path = [];
      const p = {};
      for (let t = Math.max(film.start, q.t - 1.3); t <= Math.min(film.end, q.t + 5); t += 0.35) {
        film.at(t, p);
        if (t > q.t + 0.1 && p.fall < 0) break; // up again
        path.push({ x: p.x, z: p.z, i: p.i });
      }
      show.fell = q;
      show.fallCam = path.length ? fallCamera(track, path) : null;
    }
    return show.fallCam;
  }

  #look(dt, jump = false) {
    const { sim, camera, orbit } = this;
    const calm = this.reducedMotion;
    const { shots } = this;
    const speed = clamp(sim.v / (this.car ? 92 : 72), 0, 1);
    const tall = camera.aspect < 0.8;
    const lift = this.withRider && !this.car ? RIDER_LIFT[this.view] : 0; // room for the rider
    const { fall } = sim;
    this.rider.firstPerson(this.view === 'rider' && !fall);
    orbit.idle += dt;
    if (orbit.idle > 2.5 && sim.v > 3) {
      const k = 1 - Math.exp(-dt * 1.8);
      orbit.yaw -= orbit.yaw * k;
      orbit.pitch -= orbit.pitch * k;
    }
    this.camYaw = wrap(this.camYaw + wrap(sim.yaw - this.camYaw) * (1 - Math.exp(-dt * 5.5)));
    this.camLean += ((fall ? 0 : sim.lean) - this.camLean) * (1 - Math.exp(-dt * 6));
    const at = v3(sim.x, sim.road.y, sim.z);
    // things a few metres away stand on the same hill
    const onRoad = (p) => p.add(v3(0, sim.rise(p.x - sim.x, p.z - sim.z), 0));
    const fwd = (a) => v3(Math.cos(a), 0, -Math.sin(a));
    const right = (a) => v3(Math.sin(a), 0, Math.cos(a));
    let pos;
    let target;
    let fov = 50;
    let rollBy = calm ? 0 : 0.2;
    let near = 0.08;
    // the ghost close behind: look back at both when watching, else drop back
    // far enough to see it
    const ds = this.view === 'both' && this.ghost.group.visible && Math.abs(this.ghost.ds) < 45 ? this.ghost.ds : 0;
    this.facing = sim.auto && ds < shots.behind[this.facing ? 0 : 1];
    this.dropped = lerp(this.dropped || 0, clamp(-ds, 0, 15), 1 - Math.exp(-dt * 2.5));
    if (this.apart) {
      [pos, target, fov, near] = this.#broadcast(dt, jump);
      rollBy = 0;
    } else if (fall) {
      // both of them in the picture, as they slide apart
      const { cut, from, side } = this.fallView;
      const mid = at.clone();
      if (this.withRider && this.tumble) mid.lerp(tmp.copy(this.tumble.pos).setY(this.#ground(this.tumble.pos.x, this.tumble.pos.z)), 0.5);
      const apart = this.withRider ? at.distanceTo(mid) * 2 : 0;
      const d = (shots.fall + 0.95 * apart) * (tall ? 1.35 : 1) * orbit.zoom;
      const a = this.camYaw + side * 0.45 + orbit.yaw;
      const p = clamp(0.3 + orbit.pitch, 0.03, 1.3);
      const to = mid.clone().addScaledVector(fwd(a), -d * Math.cos(p)).add(v3(0, d * Math.sin(p), 0));
      this.#fence(to, 0.75);
      to.y = Math.max(to.y, this.#ground(to.x, to.z) + 0.3);
      pos = to.lerp(tmp.copy(at).add(from), cut ? 0 : 1 - smoothstep(fall.t, 0, 0.9));
      target = mid.add(v3(0, 0.4, 0));
      fov = tall ? 62 : 48;
    } else if (this.car && (this.view === 'rider' || this.view === 'pod')) {
      ({ pos, target, fov, near, rollBy } = this.car.eye(this.view, { orbit, calm, tall }));
    } else if (this.view === 'rider') {
      // eyes of a rider tucked over the tank; the head stays more upright
      const lean = sim.lean;
      const eye = v3(-0.16, 1.24 - 0.07 * speed, 0);
      if (this.withRider) {
        // from inside the helmet, a little high so that the clocks and hands are in view
        eye.copy(this.rider.eyes).add(v3(-0.27, 0.06, 0));
        eye.y = Math.max(eye.y, 1.26);
        eye.z *= 0.45; // keeps the bike in the picture when hanging off
      }
      const { slope, bank } = sim.road;
      eye.applyAxisAngle(v3(1, 0, 0), lean * 0.92 - bank);
      const tip = sim.real ? sim.limits.pitch : 0;
      eye.sub(tip > 0 ? RA : FA).applyAxisAngle(v3(0, 0, 1), tip).add(tip > 0 ? RA : FA);
      eye.applyAxisAngle(v3(1, 0, 0), bank).applyAxisAngle(v3(0, 0, 1), slope);
      pos = at.clone().addScaledVector(fwd(sim.yaw), eye.x).addScaledVector(right(sim.yaw), eye.z).add(v3(0, eye.y, 0));
      const look = sim.yaw - clamp(sim.kappa * (6 + sim.v * 0.35), -0.35, 0.35) + orbit.yaw;
      target = pos.clone().add(fwd(look)).add(v3(0, (this.withRider ? -0.25 : -0.17) - orbit.pitch * 0.5 + tip * 0.8 + Math.tan(slope) * Math.cos(orbit.yaw), 0));
      fov = lerp(tall ? 84 : this.withRider ? 74 : 66, tall ? 92 : 80, calm ? 0 : speed);
      rollBy = calm ? 0.25 : 0.62;
      if (this.withRider) near = 0.3; // starts in front of the rider's own shoulders
    } else {
      const far = (tall ? 1.42 : 1) * orbit.zoom;
      let a;
      let h;
      let d;
      if (this.view === 'side') {
        a = this.camYaw - Math.PI / 2 + 0.34;
        [d, h] = [(shots.side[0] + 2.4 * lift) * far, shots.side[1] + lift];
        target = at.clone().addScaledVector(fwd(sim.yaw), 0.05).add(v3(0, shots.side[2] + lift, 0));
        fov = 40;
      } else if (this.view === 'front') {
        a = this.camYaw + Math.PI - 0.42;
        [d, h] = [(shots.front[0] + 2.4 * lift) * far, shots.front[1] + lift];
        target = at.clone().add(v3(0, shots.front[2] + lift, 0));
        fov = 44;
      } else if (this.facing) {
        // from in front, over the bike's shoulder at the one behind
        const g = this.ghost.group.position;
        const l = Math.max(1, Math.hypot(sim.x - g.x, sim.z - g.z));
        const to = Math.atan2(-(sim.z - g.z), sim.x - g.x);
        this.pairYaw = this.wasFacing ? wrap(this.pairYaw + wrap(to - this.pairYaw) * (1 - Math.exp(-dt * 5))) : to;
        a = this.pairYaw + Math.PI - (tall ? 0.33 : 0.42);
        [d, h] = [(shots.pair[0] + 1.6 * lift) * far, shots.pair[1] + lift];
        target = at.clone().lerp(v3(g.x, at.y, g.z), Math.min(0.5, 1.6 / l)).add(v3(0, shots.pair[2] + lift * 0.5, 0));
        fov = 46;
      } else {
        const back = this.view === 'both' ? this.dropped : 0;
        a = this.camYaw;
        const [off, up, high, low, closer] = shots.chase;
        [d, h] = [(off + 0.9 * lift - closer * speed) * far + back, up + lift + back * 0.13];
        target = at.clone().addScaledVector(fwd(sim.yaw), 1.3 + 2.2 * speed).add(v3(0, tall ? low : high, 0));
        fov = lerp(50, calm ? 50 : 68, speed);
        // on a tall screen, room for the ghost next to you at the start
        if (tall && this.ghost.group.visible) {
          const meet = (1 - smoothstep(sim.v, 2, 14)) * (1 - smoothstep(Math.abs(this.ghost.ds), 3, 8));
          d *= 1 + 0.12 * meet;
          at.addScaledVector(right(sim.yaw), this.ghost.beside * 0.45 * meet);
          target.addScaledVector(right(sim.yaw), this.ghost.beside * 0.45 * meet);
        }
      }
      this.wasFacing = this.facing;
      a += orbit.yaw;
      const p = Math.max(-0.12, Math.atan2(h - 0.55, d) + orbit.pitch);
      const free = clamp(Math.abs(orbit.yaw) + Math.abs(orbit.pitch), 0, 1);
      onRoad(target);
      target.lerp(at.clone().add(v3(0, 0.58, 0)), free);
      const c = at.clone().add(v3(0, 0.55, 0));
      pos = c.addScaledVector(fwd(a), -d * Math.cos(p)).add(v3(0, d * Math.sin(p), 0));
      onRoad(pos);
      // stay on this side of the barrier
      const spot = this.track.locate(pos.x, pos.z, sim.pos.i);
      const over = Math.abs(spot.off) - (this.track.wall(spot.i, spot.off) - 0.75);
      if (over > 0) pos.addScaledVector(right(spot.yaw), -Math.sign(spot.off) * over);
      pos.y = Math.max(this.#ground(pos.x, pos.z) + 0.16, pos.y);
      if (!calm && (this.view === 'chase' || (this.view === 'both' && !this.facing))) {
        const t = this.beat;
        const s = speed * speed * 0.003 + (sim.off && sim.v > 4 ? 0.02 : 0) + sim.hit * 0.08;
        pos.add(v3(Math.sin(t * 31) * s, Math.sin(t * 43 + 1) * s, Math.sin(t * 37 + 2) * s));
      }
      if (tall) fov += 8;
    }
    camera.position.copy(pos);
    const dir = target.sub(pos).normalize();
    // tilt the horizon into the corner
    camera.up.set(0, 1, 0).applyAxisAngle(dir, this.view === 'front' || this.facing ? 0 : this.camLean * rollBy);
    camera.near = near;
    camera.lookAt(pos.clone().add(dir));
    if (Math.abs(camera.fov - fov) > 0.02) camera.fov = fov;
    camera.updateProjectionMatrix();
    this.sky.position.copy(pos);
    drift(dt);
    rush(pos, dt, settings.rush ? 1 : 0);
    if (this.rain.mesh.visible) {
      this.rain.mesh.position.copy(pos);
      this.rain.update(pos, dt);
    }
    this.world.userData.look?.(pos, (camera.projectionMatrix.elements[5] * this.renderer.domElement.height) / 2);
  }

  // ---------------------------------------------------------------- HUD
  #map() {
    const svg = $('#ride-map');
    drawMap(svg, this.track, (k) => `<circle r="${(17 * k).toFixed(0)}" class="them"/><circle r="${(21 * k).toFixed(0)}" class="me"/>`);
    this.dot = svg.querySelector('.me');
    this.them = svg.querySelector('.them');
    this.text = new Map();
  }

  #put(sel, value) {
    if (this.text.get(sel) === value) return;
    this.text.set(sel, value);
    $(sel).textContent = value;
  }

  // is the corner ahead coming up faster than the brakes can manage?
  #tooFast() {
    const { sim, track } = this;
    if (sim.auto || sim.fall || sim.v < 14) return false;
    for (let d = 10; d < (this.car ? 240 : 190); d += 8) {
      const v = sim.lineV[track.at(Math.round((sim.pos.s + d) / track.step))] * (this.car ? 1.1 : 1.14);
      const climb = track.height(track.at(Math.round((sim.pos.s + d) / track.step))) - track.height(sim.pos.i);
      if (sim.v * sim.v > v * v + 2 * (this.car ? CarRide.stop(sim.v, v) : 7.6) * Math.max(0, d - sim.v * 0.35) + 19.6 * climb) return true;
    }
    return false;
  }

  // until something is picked: the stock bike, or on it your own record
  #against(own, setup) {
    if (this.pick === 'guest') return this.#visitor() ? 'guest' : 'stock';
    return (GHOSTS[this.pick] ? this.pick : setup ? 'stock' : 'mine') === 'mine' && own?.s ? 'mine' : 'stock';
  }

  // the lap of somebody from the board, on the circuit and in the mode it was ridden
  #visitor() {
    return this.guest?.on === this.#key('') ? this.guest.lap : null;
  }

  // the choices: the stock bike, your own record once there is one, nobody
  #rivals() {
    const setup = setupKey(this.hooks.kit.on);
    const own = this.laps[this.#key(setup)];
    const guest = this.#visitor() ? ['guest'] : [];
    return { who: this.pick === 'off' ? 'off' : this.#against(own, setup), list: [...guest, 'stock', ...(own?.s ? ['mine'] : []), 'off'] };
  }

  // The lap to measure this one against, which is also the one the ghost rides.
  #opponent() {
    const { sim, laps, setup } = this;
    const own = laps[this.#key()];
    const who = this.#against(own, setup);
    if (who === 'mine') return { who, lap: own };
    if (who === 'guest') return { who, lap: this.#visitor() };
    // the stock bike as you rode it yourself, else as the autopilot does;
    // a lap from the grid is up against another one from the grid
    const grid = !sim.lapOn || sim.lapFrom < 20;
    const stock = laps[this.#key('')];
    const hand = !sim.auto && !sim.helped && setup && stock?.s && (!grid || stock.lead) ? stock : null;
    return { who: 'stock', lap: hand || this.pilot[grid ? 0 : 1] };
  }

  // The fastest lap of all set-ups on a circuit, for the board, with every
  // moment of it known; and how long that circuit is.
  fastest(course, real) {
    const at = this.#place(course, real, false);
    const all = Object.entries(this.laps).filter(([k, v]) => k.startsWith(at) && v.s && v.o).map(([, v]) => v);
    if (!all.length) return null;
    const lap = all.reduce((a, b) => (b.t < a.t ? b : a));
    const s = [...lap.s];
    // where a place was not passed on the road, it is made up from both sides
    for (let i = 1; i < s.length; i++) {
      if (s[i] >= 0) continue;
      let j = i;
      while (!(s[j] >= 0)) j++;
      for (let k = i; k < j; k++) s[k] = +(s[i - 1] + ((s[j] - s[i - 1]) * (k - i + 1)) / (j - i + 1)).toFixed(3);
    }
    return { ...lap, s };
  }
  lengthOf(course) {
    return this.#lay(course).length;
  }

  // somebody's lap from the board to ride against
  invite({ name, lap }) {
    // laps on the board were ridden on a dry road
    if (this.slick) this.setLight('cloudy');
    this.guest = { lap, on: this.#place(this.track.course.id, this.sim.real, false) };
    Object.assign(GHOSTS.guest, { name, versus: `เทียบ${name}` });
    this.pick = 'guest';
  }

  nextGhost() {
    const { who, list } = this.#rivals();
    this.pick = list[(list.indexOf(who) + 1) % list.length];
    if (!this.active) return;
    if (this.pick === 'off' && this.view === 'both') this.setView('chase');
    this.held = 0;
    this.#put('#ride-result', '');
    this.rival = this.#opponent();
  }

  // The ghost, at the moment of its lap that this lap has reached.
  #haunt(dt = 0) {
    if (this.race) {
      this.ghostTime = null;
      this.#spectre(null, dt);
      return;
    }
    const { sim, ghost } = this;
    const { who, lap } = this.#opponent();
    const on = this.pick !== 'off';
    this.#put('#ride-ghost-name', on ? GHOSTS[who].name : 'ปิด');
    if (this.haunting !== on) $('#ride-ghost').setAttribute('aria-pressed', String((this.haunting = on)));
    let path = this.paths.get(lap);
    if (!path) this.paths.set(lap, (path = new LapPath(this.track, lap)));
    // before the line it waits on the grid and moves off with you
    const now = sim.lapOn ? sim.lapTime : lap.lead && sim.dist < 20 ? sim.run - lap.lead : null;
    const line = sim.lapOn && (!this.wasOn || sim.lap !== this.wasLap);
    if (now === null) this.ghostTime = null;
    else if (line && this.ghostTime !== null) {
      // every lap starts level: a small difference is made up on the way, a
      // large one at once
      const over = this.ghostTime + dt - now - (this.wasOn ? this.ghostLap.t : 0);
      this.slip = Math.abs(over) < 0.8 ? over : 0;
      // still to come to the line itself, it is at the end of its last lap
      this.tail = this.slip < 0 && this.wasOn ? this.ghostLap : null;
      if (!this.slip) ghost.restart();
    } else if (lap !== this.ghostLap || this.ghostTime === null || !dt) {
      this.slip = 0;
      this.tail = null;
      ghost.restart();
    }
    if (now !== null) {
      this.slip *= Math.exp(-dt * 0.4);
      this.ghostTime = now + this.slip;
    }
    Object.assign(this, { ghostLap: lap, wasOn: sim.lapOn, wasLap: sim.lap });
    this.#spectre(on && this.ghostTime !== null ? { lap, tail: this.tail, who, t: this.ghostTime } : null, dt);
  }

  // Puts the ghost where it is t seconds into its lap; g: null for no ghost.
  #spectre(g, dt, jump = false) {
    const { sim, ghost } = this;
    if (g && this.tinted !== g.who) {
      this.tinted = g.who;
      ghost.uniforms.tint.value.set(GHOSTS[g.who].tint);
      this.them.style.fill = $('#ride-near').style.color = GHOSTS[g.who].tint;
    }
    const t = g ? g.t : null;
    const path = g && this.paths.get(g.lap);
    const p = t === null ? null : t < 0 && g.tail ? this.paths.get(g.tail).at(g.tail.t + t) : path.at(t);
    // past its own finish it fades away
    const want = !p ? 0 : 1 - smoothstep(t, g.lap.t + 0.7, g.lap.t + 1.7);
    if (jump && p) {
      ghost.shown = want;
      this.#settle({ v: p.v, thr: 1, brk: 0, lean: p.lean, bank: p.bank, kappa: p.k }, (ghost.pace = newBody()));
    }
    ghost.update(p, sim, this.camera, want, dt);
    const seen = ghost.group.visible;
    if (seen && this.withRider) ghost.pose(bodyPose(ghost.pace ??= newBody(), { v: p.v, thr: ghost.a > -0.5 && p.v > 0 ? 1 : 0, brk: clamp(-(ghost.a + 1.5) / 6, 0, 1), lean: p.lean, bank: p.bank, kappa: p.k }, dt, this.reducedMotion, this.beat));
    if (seen !== this.seen) this.them.style.display = (this.seen = seen) ? '' : 'none';
    if (seen && this.frame % (this.quick ? 6 : 3) === 0) {
      this.them.setAttribute('cx', p.x.toFixed(0));
      this.them.setAttribute('cy', p.z.toFixed(0));
    }
  }

  #showGap(g) {
    this.#put('#ride-gap', g === null ? '–' : `${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(2)}`);
    const sign = g === null || Math.abs(g) < 0.005 ? '' : g > 0 ? 'behind' : 'ahead';
    if (sign !== this.sign) $('#ride-gap').dataset.sign = this.sign = sign;
  }

  // Whatever changes on the page the phone has to paint anew, on top of the picture. So
  // the bar moves 60 times a second, and all that is to be read changes 20 times, together.
  #hud(now = false) {
    const { sim } = this;
    const each = this.quick ? 2 : 1;
    if (!now && this.frame % each) return;
    const bar = $('#ride-rpm');
    const revs = sim.rpm / this.kind.limit;
    bar.style.transform = `scaleX(${clamp(revs, 0, 1).toFixed(3)})`;
    const zone = revs > 0.925 ? 'red' : revs > 0.781 ? 'amber' : '';
    if (zone !== this.zone) bar.dataset.zone = this.zone = zone;
    this.#put('#ride-gear', sim.neutral ? 'N' : String(sim.gear));
    const warn = this.#tooFast();
    if (warn !== this.warn) $('#ride-warn').hidden = !(this.warn = warn);
    if (!now && this.frame % (3 * each)) return;
    this.#put('#ride-speed', String(Math.round(sim.v * 3.6)));
    if (this.car) {
      const { charge = 1, flat = 0 } = sim.limits;
      this.#put('#ride-lean', this.car.sideways.toFixed(1));
      const left = charge.toFixed(2);
      if (left !== this.left) $('#ride-charge').style.transform = `scaleX(${(this.left = left)})`;
      if (flat > 0.5 !== this.lying) $('#ride-ers').classList.toggle('flat', (this.lying = flat > 0.5));
      this.#put('#ride-charge-is', `${Math.round(charge * 20) * 5}%`);
    } else this.#put('#ride-lean', `${Math.round(Math.abs(sim.lean) * 57.3)}°`);
    this.#put('#ride-lap', sim.lapOn ? clock(Math.max(0, sim.lapTime)) : clock(0));
    if (this.frame % 6 === 0 && !this.held && !this.race) {
      this.rival = this.#opponent();
      this.#put('#ride-gap-name', GHOSTS[this.rival.who].versus);
      this.#showGap(sim.gap(this.rival.lap.s));
    }
    if (this.frame % 6 === 0 && !this.race) {
      const m = Math.round(Math.abs(this.ghost.ds));
      this.#put('#ride-near', !this.seen ? (this.haunting && !sim.lapOn && sim.dist < 20 ? 'เงาจะมาที่เส้นสตาร์ท' : '') : m < 2 ? 'เงาอยู่ข้างกัน' : `${this.ghost.ds > 0 ? 'เงานำหน้า' : 'เงาตามหลัง'} ${m} ม.`);
    }
    this.#put('#ride-last', clock(sim.last));
    this.#put('#ride-best', clock(sim.best));
    if (sim.real) {
      const { use, heat, tc, abs } = sim.limits;
      for (const k of ['f', 'r']) {
        const u = sim.fall ? 0 : use[k];
        const el = (this.grips ??= { f: $('#ride-use-f'), r: $('#ride-use-r') })[k];
        el.style.transform = `scaleX(${clamp(u, 0, 1).toFixed(2)})`;
        const zone = u > 1.01 ? 'red' : u > 0.85 ? 'amber' : '';
        if (el.dataset.zone !== zone) el.dataset.zone = zone;
        this.#put(`#ride-heat-${k}`, `${Math.round(heat[k])}°`);
      }
      for (const [id, x] of [['#ride-tc', tc], ['#ride-abs', abs]]) {
        const lit = x > 0.3 && !sim.fall;
        if (this[id] !== lit) $(id).classList.toggle('lit', (this[id] = lit));
      }
    }
    this.dot.setAttribute('cx', sim.x.toFixed(0));
    this.dot.setAttribute('cy', sim.z.toFixed(0));
    if (!this.moved && sim.v > 9) {
      this.moved = true;
      $('#ride-hint').classList.add('gone');
    }
  }
}
