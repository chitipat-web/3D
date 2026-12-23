// Ride mode: puts the model on the circuit, poses its moving parts from the
// riding model (src/ride-physics.js), and runs the cameras, controls and HUD.
import * as THREE from 'three';
import { FA, RA, SD, PIVOT, R_FRONT, R_REAR, steerAt } from './layout.js';
import { Track, RideSim, keySteer, WALL, STOCK } from './ride-physics.js';
import { tune, setupKey, pilotLap } from './tuning.js';
import { LapPath } from './ghost-path.js';
import { Ghost } from './ghost.js';
import { createWorld, createSky, outdoorEnvironment, SUN, FOG } from './ride-world.js';
import { chainLinks, CHAIN_RR } from './frame.js';

const $ = (sel) => document.querySelector(sel);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

const CAMERAS = ['chase', 'both', 'side', 'front', 'rider'];
const RIDER_LIFT = { chase: 0.5, both: 0.5, side: 0.16, front: 0.16, rider: 0 };
const CAMERA_NAMES = { chase: 'ตามหลัง', both: 'สองคัน', side: 'ด้านข้าง', front: 'หน้ารถ', rider: 'มุมคนขี่' };
const STEERED = ['FrontWheel', 'FrontCalipers', 'FrontFork', 'FrontFender', 'Controls'];
const SWUNG = ['RearWheel', 'RearCaliper', 'Swingarm', 'Drive'];
const LAPS = 'zx6r-ride-laps'; // key of the best laps, one for each set of accessories
const OLD_BEST = 'zx6r-ride-best'; // one best lap, from before accessories changed the ride
const CROWN = { f: 0.0664, r: 0.104 }; // radius of each tyre's crown
// whose lap the ghost rides
const GHOSTS = {
  stock: { name: 'รถเดิม', versus: 'เทียบรถเดิม', win: 'เร็วกว่ารถเดิม', lose: 'ช้ากว่ารถเดิม', tint: '#7cc6ff' },
  mine: { name: 'สถิติคุณ', versus: 'เทียบสถิติ', win: 'เร็วกว่าสถิติ', lose: 'ช้ากว่าสถิติ', tint: '#ffb84d' },
};

// How a rider moves with the bike: down behind the screen on the straights, up
// under braking, off the inside of the seat in corners, and a foot on the
// ground at a standstill. body: what is remembered between frames.
const newBody = () => ({ tuck: 0, hang: { x: 0, v: 0 }, foot: 1, brake: 0, roll: 0, yaw: 0 });
function bodyPose(body, { v, thr, brk, lean, kappa, squat = 0, steer = 0 }, dt, calm) {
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
  const t = performance.now() * 0.001;
  const shake = calm ? 0 : clamp(v / 70, 0, 1);
  return {
    tuck: body.tuck,
    hang: body.hang.x,
    lean,
    brake: body.brake,
    foot: body.foot,
    steer,
    headYaw: body.yaw,
    headRoll: body.roll + Math.sin(t * 23) * 0.006 * shake,
    headPitch: Math.sin(t * 29 + 1) * 0.005 * shake - squat * 0.4,
    breathe: Math.sin(t * 2.1) + shake * Math.sin(t * 37) * 0.5,
  };
}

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
const tmp = new THREE.Vector3();

export class Ride {
  // hooks: { onEnter, onExit, getRider, kit }
  constructor({ scene, camera, canvas, renderer, bike, materials, lights, floor, engine, small, reducedMotion, hooks }) {
    Object.assign(this, { scene, camera, canvas, renderer, bike, M: materials, lights, floor, engine, small, reducedMotion, hooks });
    this.active = false;
    this.track = new Track();
    this.sim = new RideSim(this.track);
    this.view = 'chase';
    this.withRider = true;
    this.body = newBody();
    this.pick = null; // the ghost chosen: 'stock', 'mine', 'off', or null for no choice yet
    this.paths = new WeakMap(); // lap -> its LapPath
    this.setup = ''; // accessories fitted, '' = stock
    this.laps = {}; // set-up -> { t: seconds, s: times along the lap, o: line, lead }
    try {
      const saved = JSON.parse(localStorage.getItem(LAPS));
      if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved)) if (v && v.t > 0) this.laps[k] = { t: +v.t, s: Array.isArray(v.s) ? v.s : null, o: Array.isArray(v.o) ? v.o : null, lead: +v.lead || 0 };
      const old = +localStorage.getItem(OLD_BEST);
      if (old > 0 && !this.laps['']) this.laps[''] = { t: old, s: null };
    } catch {} // storage can be blocked
    this.keys = new Set();
    this.touch = { throttle: 0, brake: 0, steer: 0 };
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.#wire();
  }

  // ---------------------------------------------------------------- set-up
  #build() {
    if (this.world) return;
    const { scene, bike } = this;
    this.ghost = new Ghost(bike, this.hooks.kit, { small: this.small });
    this.world = createWorld(this.track, { small: this.small });
    this.sky = createSky();
    this.sky.scale.setScalar(3400);
    this.env = outdoorEnvironment(this.renderer);
    this.rig = new THREE.Group();
    this.rig.name = 'RideRig';
    this.roll = new THREE.Group();
    this.sprung = new THREE.Group();
    this.rig.add(this.roll);
    this.roll.add(this.sprung);
    // steering head: turns about the fork's axis
    this.steerHead = new THREE.Group();
    this.steerHead.position.copy(steerAt(0));
    this.steerIn = new THREE.Group();
    this.steerIn.position.copy(steerAt(0)).negate();
    this.steerHead.add(this.steerIn);
    this.swing = new THREE.Group();
    this.swing.position.copy(PIVOT);
    this.swingIn = new THREE.Group();
    this.swingIn.position.copy(PIVOT).negate();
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

    this.parts = {};
    for (const n of [...STEERED, ...SWUNG]) this.parts[n] = bike.getObjectByName(n);
    const fork = this.parts.FrontFork;
    // the caps mesh holds pieces of both the fixed and the sliding tubes
    const caps = fork.getObjectByName('ForkCaps');
    const low = new THREE.Mesh();
    if (caps) {
      const [a, b] = splitGeometry(caps.geometry, (c) => c.y < 0.6);
      caps.geometry = b;
      low.geometry = a;
      low.material = caps.material;
      low.castShadow = true;
      low.name = 'ForkCapsLower';
      fork.add(low);
    }
    this.sliding = [...['ForkStanchions', 'ForkFeet', 'FrontAxleEnds'].map((n) => fork.getObjectByName(n)), low, this.parts.FrontWheel, this.parts.FrontCalipers, this.parts.FrontFender].filter(Boolean);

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
        Object.assign(m, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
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

    // the chain in six positions over its two-link pattern
    const drive = this.parts.Drive;
    this.chain = [];
    for (let i = 0; i < 6; i++) {
      const l = chainLinks(i / 3);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(l.plates, this.M.chain), new THREE.Mesh(l.rollers, this.M.chainPin));
      g.visible = false;
      drive.add(g);
      this.chain.push(g);
      this.pitch = l.pitch;
    }
    // bolts and clips are too small for their shadows to show at speed
    this.tiny = [];
    bike.updateWorldMatrix(true, true);
    bike.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius < 0.035) this.tiny.push(o);
    });
    this.stillChain = ['ChainPlates', 'ChainRollers'].map((n) => drive.getObjectByName(n));
    this.#map();
    // the stock bike on autopilot, to compare with: from the grid, and flying
    this.pilot = [true, false].map((standing) => pilotLap(STOCK, this.track, standing));
    scene.add(this.world, this.sky, this.rig, this.ghost.group);
  }

  enter() {
    if (this.active) return;
    this.hooks.onEnter();
    this.#build();
    this.active = true;
    const { scene, camera, bike } = this;
    this.saved = { bikeParent: bike.parent, parents: new Map(), near: camera.near, far: camera.far, shadow: this.lights.key.position.clone() };
    this.world.visible = this.sky.visible = this.rig.visible = true;
    this.floor.visible = false;
    bike.position.set(0, 0, 0);
    this.sprung.add(bike);
    bike.add(this.steerHead, this.swing);
    for (const [names, to] of [[STEERED, this.steerIn], [SWUNG, this.swingIn]]) for (const n of names) {
      const o = this.parts[n];
      this.saved.parents.set(o, [o.parent, o.position.clone(), o.rotation.clone()]);
      to.add(o);
    }
    for (const o of this.sliding) if (!this.saved.parents.has(o)) this.saved.parents.set(o, [o.parent, o.position.clone(), o.rotation.clone()]);
    for (const o of this.stillChain) o.visible = false;
    for (const o of this.tiny) o.castShadow = false;
    for (const { ring } of this.blur) ring.m.color.copy(ring.from.color); // the livery may have changed
    camera.near = 0.08;
    camera.far = 4200;
    camera.clearViewOffset();
    scene.add(this.sunTarget);
    this.applyLook();
    this.rider = this.hooks.getRider();
    this.ghost.addRider(this.rider);
    this.body = newBody();
    this.#setRider(this.withRider);
    const key = setupKey(this.hooks.kit.on);
    if (key !== this.setup) this.sim.last = null;
    this.setup = key;
    this.sim.setSpec(tune(this.hooks.kit.on));
    this.sim.best = this.laps[key]?.t || null;
    this.rival = null;
    this.held = 0;
    this.#put('#ride-result', '');
    this.#put('#ride-bike', key ? `${this.hooks.kit.on.size} ชิ้น` : 'ไม่มี');
    this.sim.auto = false;
    this.sim.reset(this.track.n - 7, 0); // the middle grid box
    this.sim.lapOn = false;
    this.camYaw = this.sim.yaw;
    this.camLean = 0;
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
    this.keys.clear();
    this.keyTurn = 0;
    this.touch = { throttle: 0, brake: 0, steer: 0 };
    this.setView('chase');
    this.#setAuto(false);
    document.documentElement.classList.add('riding');
    $('#ride').hidden = false;
    $('#ride-hint').classList.remove('gone');
    this.moved = false;
    this.frame = 0;
    this.update(0);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    const { camera, bike } = this;
    this.engine.drive = null;
    for (const [o, [parent, pos, rot]] of this.saved.parents) {
      parent.add(o);
      o.position.copy(pos);
      o.rotation.copy(rot);
    }
    bike.remove(this.steerHead, this.swing);
    this.saved.bikeParent.add(bike);
    bike.position.set(0, 0, 0);
    for (const o of this.stillChain) o.visible = true;
    for (const o of this.tiny) o.castShadow = true;
    for (const g of this.chain) g.visible = false;
    this.#setBlur(0);
    this.hooks.kit.steer(0);
    this.world.visible = this.sky.visible = this.rig.visible = this.ghost.group.visible = false;
    this.floor.visible = true;
    this.sunTarget.position.set(0, 0, 0);
    this.sunTarget.removeFromParent();
    this.sunTarget.updateMatrixWorld();
    this.lights.key.position.copy(this.saved.shadow);
    this.lights.key.color.set(0xffffff);
    camera.near = this.saved.near;
    camera.far = this.saved.far;
    camera.up.set(0, 1, 0);
    document.documentElement.classList.remove('riding');
    $('#ride').hidden = true;
    this.hooks.onExit();
  }

  // daylight instead of the studio (also after a theme change)
  applyLook() {
    const { scene, lights } = this;
    scene.background = null;
    scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far);
    scene.environment = this.env;
    scene.environmentRotation.set(0, 0, 0);
    scene.environmentIntensity = 1.05;
    lights.key.intensity = 5.6;
    lights.key.color.set('#fff1dc');
    lights.fill.intensity = 0;
    lights.hemi.intensity = 0.55;
  }

  // ---------------------------------------------------------------- controls
  #wire() {
    const KEY = { ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEY[e.code];
      if (k) {
        e.preventDefault();
        this.keys.add(k);
        if (this.sim.auto) this.#setAuto(false);
      } else if (!e.repeat && e.code === 'KeyC') this.nextView();
      else if (!e.repeat && e.code === 'KeyR') this.back();
      else if (!e.repeat && e.code === 'KeyG') this.nextGhost();
      else if (!e.repeat && e.code === 'Escape') this.exit();
    });
    window.addEventListener('keyup', (e) => {
      if (KEY[e.code]) this.keys.delete(KEY[e.code]);
    });
    const drop = () => {
      this.keys.clear();
      this.touch = { throttle: 0, brake: 0, steer: 0 };
      for (const el of document.querySelectorAll('.pedal')) el.classList.remove('held');
      this.#knob(0);
    };
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', () => document.hidden && drop());

    // pedals and steering pad, each following its own finger
    for (const [sel, name] of [['#ride-gas', 'throttle'], ['#ride-brake', 'brake']]) {
      const el = $(sel);
      const set = (v) => {
        this.touch[name] = v;
        el.classList.toggle('held', !!v);
        if (v && this.sim.auto) this.#setAuto(false);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        set(1);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => set(0));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    const pad = $('#ride-steer');
    const steer = (e) => {
      const r = pad.getBoundingClientRect();
      const s = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.4), -1, 1);
      this.touch.steer = Math.sign(s) * Math.abs(s) ** 1.35;
      this.#knob(s);
      if (this.sim.auto) this.#setAuto(false);
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      steer(e);
    });
    pad.addEventListener('pointermove', (e) => pad.hasPointerCapture(e.pointerId) && steer(e));
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, () => {
      this.touch.steer = 0;
      this.#knob(0);
    });
    pad.addEventListener('contextmenu', (e) => e.preventDefault());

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
    button('#ride-exit', () => this.exit());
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
    button('#ride-rider', () => this.#setRider(!this.withRider));
    button('#ride-back', () => this.back());
    button('#ride-ghost', () => this.nextGhost());
    button('#ride-mute', () => {
      this.engine.muted = !this.engine.muted;
      $('#ride-mute').setAttribute('aria-pressed', String(!this.engine.muted));
    });
  }

  #knob(s) {
    $('#ride-knob').style.transform = `translate(calc(-50% + ${(s * 52).toFixed(1)}px), -50%)`;
  }

  #setAuto(on) {
    this.sim.auto = on;
    if (!on && this.watching) this.setView('chase');
    $('#ride-auto').setAttribute('aria-pressed', String(on));
  }

  #setRider(on) {
    this.withRider = on;
    this.rider.group.visible = on;
    this.ghost.rider.visible = on;
    $('#ride-rider').setAttribute('aria-pressed', String(on));
  }

  setView(v) {
    this.view = v;
    this.watching = false;
    this.orbit.yaw = this.orbit.pitch = 0;
    $('#ride-cam-name').textContent = CAMERA_NAMES[v];
  }

  nextView() {
    const list = CAMERAS.filter((v) => v !== 'both' || this.pick !== 'off');
    this.setView(list[(list.indexOf(this.view) + 1) % list.length]);
  }

  // back to the middle of the road, pointing the right way
  back() {
    const { sim } = this;
    const keep = ['lapTime', 'lapOn', 'half', 'helped', 'split', 'line', 'lead', 'run', 'dist'].map((k) => [k, sim[k]]);
    sim.reset(sim.pos.i);
    Object.assign(sim, Object.fromEntries(keep));
    this.camYaw = sim.yaw;
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const { sim } = this;
    const has = (k) => (this.keys.has(k) ? 1 : 0);
    sim.input.throttle = Math.max(has('up'), this.touch.throttle);
    sim.input.brake = Math.max(has('down'), this.touch.brake);
    this.keyTurn = keySteer(this.keyTurn, has('right') - has('left'), Math.min(dt, 0.25));
    sim.input.steer = clamp(this.keyTurn + this.touch.steer, -1, 1);
    const { best, lap } = sim;
    if (dt > 0) sim.step(Math.min(dt, 0.25));
    if (sim.lap !== lap && this.rival) {
      // the result of the lap stays up for a moment
      const g = sim.last - this.rival.lap.s[this.rival.lap.s.length - 1];
      const { win, lose } = GHOSTS[this.rival.who];
      this.#showGap(g);
      if (this.pick !== 'off') this.#put('#ride-result', Math.abs(g) < 0.015 ? 'เวลาเท่ากัน' : `${g < 0 ? win : lose} ${Math.abs(g).toFixed(2)} วิ`);
      $('#ride-result').dataset.sign = g < 0 ? 'ahead' : 'behind';
      this.held = 5;
    }
    if (this.held && !(this.held = Math.max(0, this.held - dt))) this.#put('#ride-result', '');
    if (sim.best !== best) {
      delete this.laps[this.setup]; // newest last
      const list = (a, d) => a.map((q) => +q.toFixed(d));
      this.laps[this.setup] = { t: +sim.best.toFixed(3), s: list(sim.bestSplit, 3), o: list(sim.bestLine, 2), lead: +sim.bestLead.toFixed(3) };
      const others = Object.keys(this.laps).filter((k) => k);
      if (others.length > 12) delete this.laps[others[0]];
      try {
        localStorage.setItem(LAPS, JSON.stringify(this.laps));
      } catch {}
    }
    this.engine.drive = { rpm: sim.rpm, load: sim.thr, speed: sim.v, cut: sim.shiftT > 0 };
    this.#pose();
    if (this.withRider) this.rider.pose(bodyPose(this.body, { v: sim.v, thr: sim.thr, brk: sim.brk, lean: sim.lean, kappa: sim.kappa, squat: sim.rear.x, steer: this.bars }, Math.min(dt, 0.1), this.reducedMotion));
    this.#haunt(Math.min(dt, 0.25));
    this.#look(Math.min(dt, 0.1));
    this.#hud();
    this.frame++;
  }

  #pose() {
    const { sim } = this;
    this.rig.position.set(sim.x, 0, sim.z);
    this.rig.rotation.y = sim.yaw;
    const c = Math.cos(sim.lean);
    this.roll.rotation.x = sim.lean;
    this.roll.position.z = -0.085 * Math.sin(sim.lean);
    // front wheel slides along the fork, rear wheel swings about its pivot
    const cf = sim.front.x;
    for (const o of this.sliding) o.position.copy(this.saved.parents.get(o)[1]).addScaledVector(SD, cf);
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
    if (sim.rpm > 200 && !this.reducedMotion) this.sprung.position.y += Math.sin(performance.now() * 0.12) * 0.0004;
    this.bars = sim.steerAngle + (this.reducedMotion ? 0 : sim.shake.x);
    this.steerHead.quaternion.setFromAxisAngle(SD, -this.bars);
    this.hooks.kit.steer(-this.bars); // a steering damper follows
    this.parts.FrontWheel.rotation.z = -sim.spin.f;
    this.parts.RearWheel.rotation.z = -sim.spin.r;
    this.#setBlur(smoothstep(sim.v, 7, 14));
    const links = (sim.dist * (CHAIN_RR / R_REAR)) / this.pitch;
    const k = Math.floor((((links % 2) + 2) % 2) * 3) % 6;
    this.chain.forEach((g, i) => (g.visible = i === k));
    // sun and its shadow follow the bike
    this.sunTarget.position.set(sim.x, 0.5, sim.z);
    this.lights.key.position.copy(this.sunTarget.position).addScaledVector(SUN, 7.5);
    // tail light brightens under braking
    this.M.ledRed.emissiveIntensity = sim.brk > 0.05 ? 9 : 3;
    // instruments: often enough to read, without repainting every frame
    if (this.M.gauge && this.frame % (this.view === 'rider' ? 3 : 12) === 0) this.M.gauge.set({ rpm: sim.rpm, on: true, speed: Math.round(sim.v * 3.6), gear: sim.neutral ? 'N' : sim.gear });
  }

  #setBlur(b) {
    for (const { sharp, ring } of this.blur) {
      for (const o of sharp) o.visible = b < 0.6 && !o.userData.off;
      ring.g.visible = b > 0;
      ring.m.opacity = ring.alpha * (b < 0.6 ? b : 1);
    }
    for (const o of this.hooks.kit.spokes()) o.visible = b < 0.6;
  }

  #look(dt) {
    const { sim, camera, orbit } = this;
    const calm = this.reducedMotion;
    const speed = clamp(sim.v / 72, 0, 1);
    const tall = camera.aspect < 0.8;
    const lift = this.withRider ? RIDER_LIFT[this.view] : 0; // room for the rider
    this.rider.firstPerson(this.view === 'rider');
    orbit.idle += dt;
    if (orbit.idle > 2.5 && sim.v > 3) {
      const k = 1 - Math.exp(-dt * 1.8);
      orbit.yaw -= orbit.yaw * k;
      orbit.pitch -= orbit.pitch * k;
    }
    this.camYaw = wrap(this.camYaw + wrap(sim.yaw - this.camYaw) * (1 - Math.exp(-dt * 5.5)));
    this.camLean += (sim.lean - this.camLean) * (1 - Math.exp(-dt * 6));
    const at = v3(sim.x, 0, sim.z);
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
    this.facing = sim.auto && ds < (this.facing ? -0.6 : -2.4);
    this.dropped = lerp(this.dropped || 0, clamp(-ds, 0, 15), 1 - Math.exp(-dt * 2.5));
    if (this.view === 'rider') {
      // eyes of a rider tucked over the tank; the head stays more upright
      const lean = sim.lean;
      const eye = v3(-0.16, 1.24 - 0.07 * speed, 0);
      if (this.withRider) {
        // from inside the helmet, a little high so that the clocks and hands are in view
        eye.copy(this.rider.joints.head).add(v3(-0.27, 0.06, 0));
        eye.y = Math.max(eye.y, 1.26);
        eye.z *= 0.45; // keeps the bike in the picture when hanging off
      }
      eye.applyAxisAngle(v3(1, 0, 0), lean * 0.92);
      pos = at.clone().addScaledVector(fwd(sim.yaw), eye.x).addScaledVector(right(sim.yaw), eye.z).add(v3(0, eye.y, 0));
      const look = sim.yaw - clamp(sim.kappa * (6 + sim.v * 0.35), -0.35, 0.35) + orbit.yaw;
      target = pos.clone().add(fwd(look)).add(v3(0, (this.withRider ? -0.25 : -0.17) - orbit.pitch * 0.5, 0));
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
        [d, h] = [(3.7 + 2.4 * lift) * far, 0.72 + lift];
        target = at.clone().addScaledVector(fwd(sim.yaw), 0.05).add(v3(0, 0.56 + lift, 0));
        fov = 40;
      } else if (this.view === 'front') {
        a = this.camYaw + Math.PI - 0.42;
        [d, h] = [(3.3 + 2.4 * lift) * far, 0.62 + lift];
        target = at.clone().add(v3(0, 0.6 + lift, 0));
        fov = 44;
      } else if (this.facing) {
        // from in front, over the bike's shoulder at the one behind
        const g = this.ghost.group.position;
        const l = Math.max(1, Math.hypot(sim.x - g.x, sim.z - g.z));
        const to = Math.atan2(-(sim.z - g.z), sim.x - g.x);
        this.pairYaw = this.wasFacing ? wrap(this.pairYaw + wrap(to - this.pairYaw) * (1 - Math.exp(-dt * 5))) : to;
        a = this.pairYaw + Math.PI - (tall ? 0.33 : 0.42);
        [d, h] = [(3.2 + 1.6 * lift) * far, 0.95 + lift];
        target = at.clone().lerp(v3(g.x, 0, g.z), Math.min(0.5, 1.6 / l)).add(v3(0, 0.62 + lift * 0.5, 0));
        fov = 46;
      } else {
        const back = this.view === 'both' ? this.dropped : 0;
        a = this.camYaw;
        [d, h] = [(3.15 + 0.9 * lift - 0.25 * speed) * far + back, 1.22 + lift + back * 0.13];
        target = at.clone().addScaledVector(fwd(sim.yaw), 1.3 + 2.2 * speed).add(v3(0, tall ? 0.36 : 0.74, 0));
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
      target.lerp(at.clone().add(v3(0, 0.58, 0)), free);
      const c = at.clone().add(v3(0, 0.55, 0));
      pos = c.addScaledVector(fwd(a), -d * Math.cos(p)).add(v3(0, d * Math.sin(p), 0));
      pos.y = Math.max(0.16, pos.y);
      // stay on this side of the barrier
      const spot = this.track.locate(pos.x, pos.z, sim.pos.i);
      const over = Math.abs(spot.off) - (WALL - 0.75);
      if (over > 0) pos.addScaledVector(right(spot.yaw), -Math.sign(spot.off) * over);
      if (!calm && (this.view === 'chase' || (this.view === 'both' && !this.facing))) {
        const t = performance.now() * 0.001;
        const s = speed * speed * 0.007 + (sim.off && sim.v > 4 ? 0.02 : 0) + sim.hit * 0.08;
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
  }

  // ---------------------------------------------------------------- HUD
  #map() {
    const { track } = this;
    const xs = [...track.x];
    const zs = [...track.z];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const pad = 32;
    let d = '';
    for (let i = 0; i < track.n; i += 6) d += `${d ? 'L' : 'M'}${xs[i].toFixed(0)} ${zs[i].toFixed(0)}`;
    const svg = $('#ride-map');
    svg.setAttribute('viewBox', `${(x0 - pad).toFixed(0)} ${(z0 - pad).toFixed(0)} ${(x1 - x0 + 2 * pad).toFixed(0)} ${(z1 - z0 + 2 * pad).toFixed(0)}`);
    svg.innerHTML = `<path d="${d}Z" class="road"/><path d="M${track.point(0, -26).map(Math.round).join(' ')}L${track.point(0, 26).map(Math.round).join(' ')}" class="start"/><circle r="17" class="them"/><circle r="21" class="me"/>`;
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
    if (sim.auto || sim.v < 14) return false;
    for (let d = 10; d < 190; d += 8) {
      const v = sim.lineV[track.at(Math.round((sim.pos.s + d) / track.step))] * 1.14;
      if (sim.v * sim.v > v * v + 2 * 7.6 * Math.max(0, d - sim.v * 0.35)) return true;
    }
    return false;
  }

  // The lap to measure this one against, which is also the one the ghost rides.
  #opponent() {
    const { sim, laps, setup } = this;
    const own = laps[setup];
    // until something is picked: the stock bike, or on it your own record
    const pick = GHOSTS[this.pick] ? this.pick : setup ? 'stock' : 'mine';
    if (pick === 'mine' && own?.s) return { who: 'mine', lap: own };
    // the stock bike as you rode it yourself, else as the autopilot does;
    // a lap from the grid is up against another one from the grid
    const grid = !sim.lapOn || sim.lapFrom < 20;
    const hand = !sim.auto && !sim.helped && setup && laps['']?.s && (!grid || laps[''].lead) ? laps[''] : null;
    return { who: 'stock', lap: hand || this.pilot[grid ? 0 : 1] };
  }

  // the choices: the stock bike, your own record once there is one, nobody
  nextGhost() {
    const now = this.pick === 'off' ? 'off' : this.#opponent().who;
    const list = ['stock', ...(this.laps[this.setup]?.s ? ['mine'] : []), 'off'];
    this.pick = list[(list.indexOf(now) + 1) % list.length];
    if (this.pick === 'off' && this.view === 'both') this.setView('chase');
    this.held = 0;
    this.#put('#ride-result', '');
    this.rival = this.#opponent();
  }

  // The ghost, at the moment of its lap that this lap has reached.
  #haunt(dt = 0) {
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
      if (!this.slip) ghost.restart();
    } else if (lap !== this.ghostLap || this.ghostTime === null || !dt) {
      this.slip = 0;
      ghost.restart();
    }
    if (now !== null) {
      this.slip *= Math.exp(-dt * 0.4);
      this.ghostTime = now + this.slip;
    }
    Object.assign(this, { ghostLap: lap, wasOn: sim.lapOn, wasLap: sim.lap });
    if (this.tinted !== who) {
      this.tinted = who;
      ghost.uniforms.tint.value.set(GHOSTS[who].tint);
      this.them.style.fill = $('#ride-near').style.color = GHOSTS[who].tint;
    }
    const t = this.ghostTime;
    const p = t === null ? null : path.at(t);
    // past its own finish it fades away
    const want = !on || !p ? 0 : 1 - smoothstep(t, lap.t + 0.7, lap.t + 1.7);
    ghost.update(p, sim, this.camera, want, dt);
    const seen = ghost.group.visible;
    if (seen && this.withRider) ghost.pose(bodyPose(ghost.pace ??= newBody(), { v: p.v, thr: ghost.a > -0.5 && p.v > 0 ? 1 : 0, brk: clamp(-(ghost.a + 1.5) / 6, 0, 1), lean: p.lean, kappa: p.k }, dt, this.reducedMotion));
    if (seen !== this.seen) this.them.style.display = (this.seen = seen) ? '' : 'none';
    if (seen) {
      this.them.setAttribute('cx', p.x.toFixed(0));
      this.them.setAttribute('cy', p.z.toFixed(0));
    }
  }

  #showGap(g) {
    this.#put('#ride-gap', g === null ? '–' : `${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(2)}`);
    const sign = g === null || Math.abs(g) < 0.005 ? '' : g > 0 ? 'behind' : 'ahead';
    if (sign !== this.sign) $('#ride-gap').dataset.sign = this.sign = sign;
  }

  #hud() {
    const { sim } = this;
    const clock = (t) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––.––');
    this.#put('#ride-speed', String(Math.round(sim.v * 3.6)));
    this.#put('#ride-gear', sim.neutral ? 'N' : String(sim.gear));
    this.#put('#ride-lean', `${Math.round(Math.abs(sim.lean) * 57.3)}°`);
    if (this.frame % 4 === 0) this.#put('#ride-lap', sim.lapOn ? clock(Math.max(0, sim.lapTime)) : clock(0));
    if (this.frame % 6 === 0 && !this.held) {
      this.rival = this.#opponent();
      this.#put('#ride-gap-name', GHOSTS[this.rival.who].versus);
      this.#showGap(sim.gap(this.rival.lap.s));
    }
    if (this.frame % 6 === 0) {
      const m = Math.round(Math.abs(this.ghost.ds));
      this.#put('#ride-near', !this.seen ? (this.haunting && !sim.lapOn && sim.dist < 20 ? 'เงาจะมาที่เส้นสตาร์ท' : '') : m < 2 ? 'เงาอยู่ข้างกัน' : `${this.ghost.ds > 0 ? 'เงานำหน้า' : 'เงาตามหลัง'} ${m} ม.`);
    }
    this.#put('#ride-last', clock(sim.last));
    this.#put('#ride-best', clock(sim.best));
    const bar = $('#ride-rpm');
    bar.style.transform = `scaleX(${clamp(sim.rpm / 16000, 0, 1).toFixed(3)})`;
    const zone = sim.rpm > 14800 ? 'red' : sim.rpm > 12500 ? 'amber' : '';
    if (zone !== this.zone) bar.dataset.zone = this.zone = zone;
    this.dot.setAttribute('cx', sim.x.toFixed(0));
    this.dot.setAttribute('cy', sim.z.toFixed(0));
    const warn = this.#tooFast();
    if (warn !== this.warn) $('#ride-warn').hidden = !(this.warn = warn);
    if (!this.moved && sim.v > 9) {
      this.moved = true;
      $('#ride-hint').classList.add('gone');
    }
  }
}
