// Interactive viewer for the procedural models of three 600s: Kawasaki Ninja
// ZX-6R (2019), Yamaha YZF-R6 (2017) and Honda CBR600RR (2021).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BIKES, BIKE_IDS, bikeOf, isBike } from './bikes.js';
import { PAGES } from './bike-pages.js';
import { CAR_ITEMS, carPiece, kitFor } from './car-kit.js';
import { CAR_WHEELS, CarDriver } from './car-rig.js';
import { buildBike, paintBike, paintFor, paintOf, scrapPaint, scrapShapes } from './models.js';
import { Nooks, showNooks } from './nooks.js';
import { createEnvironment, addStudioLights, createFloor, shadeOf, loadStudioHDR, STUDIO_HDR } from './studio.js';
import { Garage } from './garage.js';
import { Home, Shots } from './home.js';
import { Online } from './online.js';
import { SPEC, FA, RA, PF, forkAt, useLayout } from './layout.js';
import { EngineSound } from './engine-sound.js';
import { LIVERY_FONTS, sideSize } from './livery.js';
import { loadLiveryFonts } from './fonts.js';
import { finish } from './ride-air.js';
import { Ride } from './ride.js';
import { Pace, ladder } from './ride-pace.js';
import { Beat, canvases, canHandOver } from './beat.js';
import { Picture } from './picture.js';
import { settings, set, onSet, detail, shadows, useSmall } from './settings.js';
import { ClipPanel } from './clip-panel.js';
import { Rider } from './rider.js';
import { GROUPS, SETS, ANOD, WHEELS } from './accessories.js';
import { tune, bench, effectText } from './tuning.js';
import { PICTURE, startAgain } from './lost.js';
import { dropDepth } from './scrap.js';
import { bringOut, byShader, drawing, feed, rank } from './ride-lean.js';
import { SettingsPage } from './settings-page.js';
import { openFar } from './far-link.js';
import { RideRecord, lastRide, rideLines } from './ride-record.js';
import { keepTry, lastTry, tryPhone } from './try-phone.js';
import { hasTouch, setUpApp, canFill, fill, filled, stayAwake, phoneApp, keepFile } from './app.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isDark = () => {
  const t = document.documentElement.getAttribute('data-theme');
  if (t === 'dark') return true;
  if (t === 'light') return false;
  return matchMedia('(prefers-color-scheme: dark)').matches;
};
// 'home': the title screen, 'shop': the garage with its tools
const root = document.documentElement;
let page = 'home';
root.dataset.page = page;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = hasTouch || matchMedia('(max-width: 760px)').matches;
useSmall(small);
if (small) sideSize(3072);

// ---------------------------------------------------------------- renderer
const stageEl = $('#stage');
let renderer;
// view: the canvas on the page; paper: the same, or its inside where it was handed over
const quickScreen = phoneApp?.fast > 90; // the app knows its screen
const wantsQuick = () => settings.fps === 120 || (settings.fps === 'auto' && quickScreen);
// The app can show two pictures of one canvas in turn, which costs the least.
// Where that did not work, the canvas is handed over as in Safari, until there is
// another version of the game.
const PAIRS = 'zx6r-pairs';
const FOUND = 69; // what this version has found out about the phone does not count for the next one
let pairs = !!phoneApp?.turns && wantsQuick() && localStorage.getItem(PAIRS) !== `no ${FOUND}`;
// Best of all, the app draws by itself, and calls for each picture (far.js). The
// canvas stays empty then, and what is under the page is seen through it.
const app = phoneApp?.draws ? document.createElement('canvas') : null;
const far = app && openFar(app);
if (far) pairs = false;
const { view, paper } = far ? { view: app, paper: app } : canvases(wantsQuick() && !pairs);
root.classList.toggle('far', !!far);
try {
  // (edges are made smooth in the picture itself, see picture.js, and nothing
  // solid is ever drawn straight onto the canvas)
  renderer = new THREE.WebGLRenderer({ canvas: paper, context: far ?? undefined, antialias: false, depth: false, powerPreference: 'high-performance' });
} catch (e) { // taken away a moment ago and not given back yet, or never there
  startAgain();
  throw e;
}
// checking each shader for mistakes makes the page wait for the graphics card
renderer.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname);
const picture = new Picture(renderer);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stageEl.appendChild(view);
paper.addEventListener('webglcontextlost', startAgain); // also while the model is being made

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
stageEl.appendChild(labelRenderer.domElement);

let ride = null; // ride mode, set up below
let online = null; // races: against computer riders, and with friends where there is a server for it
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
const controls = new OrbitControls(camera, view);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.9;
controls.maxDistance = 10;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 0.55, 0);
controls.autoRotateSpeed = 0.55;

const lights = addStudioLights(scene, { shadowSize: shadows() });
const floor = createFloor('#cccccc');
scene.add(floor);
// where the bike stands: the garage at night, or a plain studio
const garage = new Garage({ small });
const PLACE = 'zx6r-place'; // key of the saved choice for the tools: 'garage' or 'studio'
let place = 'garage';
let hall = reducedMotion ? 1 : 0; // how far the lamps have come on
let hallFrom = 0;

// ---------------------------------------------------------------- model
const BIKE = 'zx6r-bike'; // keys of what is saved: the bike,
const COLOUR = 'zx6r-colour'; // its paint,
const KIT = 'zx6r-kit'; // and what is fitted to it
const recall = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage can be blocked
  }
};
const keep = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
let kind = bikeOf(recall(BIKE)); // which of them stands there
// each has a paint and accessories of its own; the ZX-6R's are where they were before the others came
const its = (key, { id } = kind) => (id === 'zx6r' ? key : `${key}-${id}`);
useLayout(kind.id);
let currentLivery = paintFor(kind.id, recall(its(COLOUR)));
let bike = buildBike(kind.id, currentLivery);
scene.add(bike);
let M = bike.userData.materials;
let rider = null; // built when first needed
let waiting = null; // the bikes' rider, while the car stands there
const seated = { bike: false, car: true }; // is somebody on it in the garage?
const riderOn = () => seated[kind.car ? 'car' : 'bike'];
// the shade between its parts, worked out while the title page shows
const makeNooks = () => {
  const n = new Nooks(renderer, bike, {
    sides: small ? 64 : 80, size: small ? 768 : 1024,
    turning: ['FrontWheel', 'RearWheel', ...CAR_WHEELS].map((k) => bike.getObjectByName(k)).filter(Boolean),
    skip: (o) => !!rider && o === rider.group,
  });
  n.prepare();
  return n;
};
let nooks = makeNooks();

// re-draw the livery once its lettering fonts (bundled copies) have loaded
let lettered = false;
loadLiveryFonts()
  .catch(() => false)
  .then(() => (document.fonts && document.fonts.load ? Promise.all(LIVERY_FONTS.map((f) => document.fonts.load(f).catch(() => null))) : null))
  .then(() => {
    paintBike(bike, currentLivery);
    kit.repaint();
    lettered = true;
    garage.words(kind, true);
    if (garage.group.parent) applyTheme(); // the lamps may be on already
  })
  .catch(() => {});

// headlight beam on the floor + light state
const beam = new THREE.SpotLight(0xf2f6ff, 0, 7, 0.45, 0.7, 1.1);
beam.position.set(0.9, 0.78, 0);
beam.target.position.set(3.4, 0, 0);
scene.add(beam, beam.target);
let lightsOn = true;
function setLights(on) {
  lightsOn = on;
  const night = place === 'garage' && !(ride && (ride.active || ride.loading));
  M.led.emissiveIntensity = on ? (night ? 14 : 7) : 0;
  M.ledRed.emissiveIntensity = on ? 5 : 0.12;
  M.lampFacets.emissiveIntensity = on ? (night ? 0.9 : 0.12) : 0;
  M.lampCut.emissiveIntensity = on ? (night ? 1.3 : 0.3) : 0;
  beam.intensity = on && !kind.car ? 10 : 0;
  $('#toggle-lights').setAttribute('aria-pressed', String(on));
  kit.lights();
}

let nooksFrom = 0; // since when the shade shows
let nooksWait = 0; // leaves a slow phone time for its pictures
function shadeNooks(raw, now) {
  if (nooksFrom) showNooks(Math.min(1, (now - nooksFrom) / 900) * (1 - 0.65 * explodeK));
  if (nooks.ready || explodeK || explodeTarget || hall < 1 || now < nooksWait) return false;
  if (nooks.work(small ? 3 : 5)) nooksFrom ||= now;
  if (raw > 0.034) nooksWait = now + Math.min(3000, 2500 * raw);
  return true;
}

// ---------------------------------------------------------------- post-processing
// quality 2: ambient occlusion + bloom, 1: bloom only, 0: plain render
let quality = small ? 1 : 2;

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false }));
composer.setPixelRatio(1); // sizes are given in pixels, see resize()
composer.renderToScreen = false;
// The scene is drawn into the second of its two pictures, always; the first is
// for what the shade makes of that, and needs no fine edges and no depth.
composer.renderTarget1.samples = 0;
composer.renderTarget1.depthBuffer = false;
const renderPass = new RenderPass(scene, camera);
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 0.55; // the wide shade is there already (src/nooks.js)
gtao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 12, distanceFallOff: 1.0 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
// keep glass out of the AO normal/depth pass, and trees, whose pictures count as whole squares there
// (a background picture would stand there as a plane through the bike)
let behind = null;
gtao.overrideVisibility = function () {
  const cache = this._visibilityCache;
  behind = this.scene.background;
  this.scene.background = null;
  this.scene.traverse((o) => {
    cache.set(o, o.visible);
    if (o.isPoints || o.isLine || (o.material && !Array.isArray(o.material) && (o.material.transparent || (o.material.alphaTest > 0 && (o.isInstancedMesh || o.userData.cards))))) o.visible = false;
  });
  if (rider) rider.skipHidden(true);
};
const { restoreVisibility } = GTAOPass.prototype;
gtao.restoreVisibility = function () {
  restoreVisibility.call(this);
  this.scene.background = behind;
  if (rider) rider.skipHidden(false);
};
// threshold sits above the lit floor/paint (HDR), so only LEDs and hot specular highlights glow
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.3, 4.5);
for (const t of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) t.depthBuffer = false;
composer.addPass(renderPass);
composer.addPass(gtao);
composer.addPass(bloom);
const output = new OutputPass();
finish(output);
// what it makes is laid over the canvas by picture.js
const develop = output.render.bind(output);
output.render = (by, to, from) => develop(by, picture.flat, from);
composer.addPass(output);
function applyQuality() {
  gtao.enabled = quality >= 2;
  bloom.enabled = quality >= 1;
  garage.every = quality ? (small ? 2 : 1) : 3; // how often the floor's mirror is drawn
}
applyQuality();

// ---------------------------------------------------------------- theme + studio
// Reflections come from a photographed studio (HDRI); until it has loaded,
// or if it cannot load, a procedural soft-box studio stands in.
let hdrEnv = null;
let proceduralEnv = null;
// One pixel, drawn: some graphics drivers get a plain clear of the fine-colour
// picture wrong (a quarter of the light, in Android's simulated phones).
const stage = new THREE.DataTexture(new Uint8Array(4), 1, 1);
stage.colorSpace = THREE.SRGBColorSpace;
function applyTheme() {
  const night = place === 'garage';
  const dark = night || isDark();
  const riding = !!ride && (ride.active || ride.loading);
  if (night && !riding) scene.add(garage.group);
  else garage.group.removeFromParent();
  if (!riding) floor.visible = !night;
  Object.assign(bloom, riding ? {} : night ? { strength: 0.42, radius: 0.55, threshold: 1.7 } : { strength: 0.45, radius: 0.3, threshold: 4.5 });
  const bg = new THREE.Color(night ? '#060807' : css('--stage') || (dark ? '#15181c' : '#dcdfe3'));
  const hex = bg.getHex();
  stage.image.data.set([hex >> 16, (hex >> 8) & 255, hex & 255, 255]);
  stage.needsUpdate = true;
  scene.background = stage;
  scene.fog = new THREE.Fog(bg, 7, 16);
  floor.material.color.set(css('--floor') || (dark ? '#1b1f24' : '#cfd3d8'));
  if (night) {
    const on = garage.light(hall);
    scene.fog = null;
    scene.environment = garage.environment(renderer);
    scene.environmentRotation.set(0, 0, 0);
    scene.environmentIntensity = 0.08 + 0.92 * on;
    lights.key.intensity = 1.5 * on;
    lights.fill.intensity = 0.2 * on;
    lights.hemi.intensity = 0.06;
  } else if (hdrEnv) {
    scene.environment = hdrEnv;
    // 135 deg puts the HDRI's soft boxes overhead and behind for the default
    // views, so black panels show soft gradients instead of a white glare
    scene.environmentRotation.set(0, (3 * Math.PI) / 4, 0);
    scene.environmentIntensity = dark ? 0.7 : 0.9;
    lights.key.intensity = dark ? 1.3 : 1.5;
    lights.fill.intensity = 0.25;
    lights.hemi.intensity = 0;
  } else {
    if (proceduralEnv) proceduralEnv.dispose();
    proceduralEnv = createEnvironment(renderer, { dark });
    scene.environment = proceduralEnv;
    scene.environmentIntensity = 1;
    lights.key.intensity = dark ? 2.0 : 2.4;
    lights.fill.intensity = dark ? 0.5 : 0.7;
    lights.hemi.intensity = dark ? 0.2 : 0.35;
  }
  if (ride && (ride.active || ride.loading)) ride.applyLook();
}
// room, shade and light for a bike, or for a car
function makeRoom() {
  const shade = shadeOf(kind.car);
  const old = floor.getObjectByName('ContactShadow');
  if (shade && old !== shade) {
    old?.removeFromParent();
    floor.add(shade);
  }
  garage.size(kind.car ? 1.5 : 1);
  garage.shade(shade);
  controls.maxDistance = kind.car ? 15 : 10;
  const side = kind.car ? 3.1 : 1.8;
  Object.assign(lights.key.shadow.camera, { left: -side, right: side, top: side, bottom: -side });
  lights.key.shadow.camera.updateProjectionMatrix();
}
makeRoom();
garage.notice(bike, lights.key, lights.fill, lights.hemi, beam);
applyTheme();
// only once the studio is wanted: 1.5 MB to fetch, and work for the graphics card
let hdrAsked = false;
async function askForStudio() {
  if (hdrAsked) return;
  hdrAsked = true;
  // the offline single-file build embeds the HDRI as base64; the published
  // page ships it as a base64 text file, since its host does not serve .hdr
  let source = STUDIO_HDR;
  let b64 = window.__ZX6R_HDR;
  if (!b64 && window.__ZX6R_HDR_TXT) {
    b64 = await fetch(window.__ZX6R_HDR_TXT).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  }
  if (b64) {
    const bin = atob(b64);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    source = buf.buffer;
  }
  hdrEnv = await loadStudioHDR(renderer, source);
  if (hdrEnv) applyTheme();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---------------------------------------------------------------- exploded view
// how far each part goes: src/bike-pages.js
const exploders = [];
const tucked = []; // small things that would hang in the air
function layOut() {
  const { explode, further, hidden } = PAGES[kind.id];
  exploders.length = tucked.length = 0;
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  bike.updateMatrixWorld(true);
  bike.traverse((o) => {
    if (hidden.includes(o.name)) tucked.push(o);
    const off = explode[o.name];
    if (!off) return;
    const entry = { obj: o, base: o.position.clone(), off: new THREE.Vector3(off[0], off[1], 0), off3: off[2], kids: [] };
    if (off[2]) {
      for (const k of o.children) {
        box.setFromObject(k);
        if (box.isEmpty()) continue;
        box.getCenter(c);
        const side = Math.abs(c.z) > 0.03 ? Math.sign(c.z) : 0;
        const [, ey, ez] = further.find(([n]) => k.name.startsWith(n)) || [0, 0, 0];
        if (side) entry.kids.push({ obj: k, base: k.position.clone(), dy: ey, dz: side * (off[2] + ez) });
      }
    }
    exploders.push(entry);
  });
  silAssembled = sampleSilhouette();
  applyExplode(1);
  silExploded = sampleSilhouette();
  applyExplode(0);
  bike.updateMatrixWorld(true);
  sil = silAssembled;
}
// Has anything moved that throws a shadow in the garage? One number for where
// all parts of the bike stand to each other. The shake of a running engine, less
// than a millimetre, does not count.
let shape = 0;
function moved() {
  const { position: p, shadow } = lights.key;
  let sum = p.x + p.y * 3 + p.z * 7 + shadow.camera.right * 11 + (floor.visible ? 13 : 0);
  let k = 1;
  const add = (o) => {
    if (o.isMesh && !o.castShadow) return;
    const e = o.matrix.elements;
    k = (k * 1.37) % 97;
    sum += k * (e[0] + e[1] * 1.7 + e[2] * 2.3 + e[4] * 2.9 + e[5] * 3.1 + e[6] * 3.7 + e[8] * 4.1 + e[9] * 4.3 + e[10] * 4.7 + e[12] * 53 + e[13] * 59 + e[14] * 61 + (o.id % 1009) * 0.01);
    for (const c of o.children) if (c.visible) add(c);
  };
  for (const c of bike.children) if (c.visible) add(c);
  if (sum === shape) return false;
  shape = sum;
  return true;
}
let explodeK = 0;
let explodeTarget = 0;
function applyExplode(k) {
  for (const o of tucked) o.visible = !k;
  // stagger: bodywork leaves first, mechanicals follow
  for (const e of exploders) {
    const kk = THREE.MathUtils.smootherstep(k, 0, 1);
    e.obj.position.copy(e.base).addScaledVector(e.off, kk);
    for (const kid of e.kids) kid.obj.position.set(kid.base.x, kid.base.y + kid.dy * kk, kid.base.z + kid.dz * kk);
  }
}
// silhouette samples (world-space vertices) used to frame the bike tightly
let silAssembled = null;
let silExploded = null;
let sil = null;
function sampleSilhouette(max = 2500) {
  bike.updateMatrixWorld(true);
  const pts = [];
  const v = new THREE.Vector3();
  let total = 0;
  bike.traverse((o) => {
    if (o.isMesh && o.visible) total += o.geometry.attributes.position.count;
  });
  const stride = Math.max(1, Math.floor(total / max));
  bike.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += stride) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  return pts;
}
layOut();

// ---------------------------------------------------------------- dimensions overlay
const dims = new THREE.Group();
dims.visible = false;
scene.add(dims);
function dimLine(a, b, text, offset) {
  const mat = new THREE.LineBasicMaterial({ color: 0x4f9e17, depthTest: false, transparent: true });
  const tick = (p, d) => [p.clone().add(d), p.clone().sub(d)];
  const dir = b.clone().sub(a).normalize();
  const n = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(0.025);
  const g = new THREE.BufferGeometry().setFromPoints([a, b, ...tick(a, n), ...tick(b, n)]);
  const line = new THREE.LineSegments(g, mat);
  line.renderOrder = 10;
  dims.add(line);
  const el = document.createElement('div');
  el.className = 'dim';
  el.textContent = text;
  const lab = new CSS2DObject(el);
  lab.position.copy(a.clone().add(b).multiplyScalar(0.5).add(offset || new THREE.Vector3()));
  lab.visible = false;
  dims.add(lab);
}
const fmt = (m) => `${Math.round(m * 1000).toLocaleString('en-US')} mm`;
function measureUp() {
  for (const o of dims.children) o.geometry?.dispose();
  dims.clear();
  const [x0, x1] = PAGES[kind.id].ends;
  const z = SPEC.width / 2 + 0.065;
  dimLine(new THREE.Vector3(RA.x, 0.03, z), new THREE.Vector3(FA.x, 0.03, z), `ฐานล้อ ${fmt(SPEC.wheelbase)}`, new THREE.Vector3(0, 0.05, 0));
  dimLine(new THREE.Vector3(x0, 0, -z), new THREE.Vector3(x1, 0, -z), `ยาว ${fmt(SPEC.length)}`, new THREE.Vector3(0, -0.06, 0));
  const x = x1 + 0.11;
  dimLine(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, SPEC.height, 0), `สูง ${fmt(SPEC.height)}`, new THREE.Vector3(0.05, 0, 0));
  if (kind.car) dimLine(new THREE.Vector3(x1, 0.02, -SPEC.width / 2), new THREE.Vector3(x1, 0.02, SPEC.width / 2), `กว้าง ${fmt(SPEC.width)}`, new THREE.Vector3(0.1, 0, 0));
  else dimLine(new THREE.Vector3(-0.3, 0, 0.3), new THREE.Vector3(-0.3, SPEC.seatHeight, 0.3), `เบาะ ${fmt(SPEC.seatHeight)}`, new THREE.Vector3(0.06, -0.15, 0));
}
measureUp();
function setDims(on) {
  dims.visible = on;
  for (const o of dims.children) if (o.isCSS2DObject) o.visible = on;
  $('#toggle-dims').setAttribute('aria-pressed', String(on));
}

// ---------------------------------------------------------------- hotspots
const hotspotRoot = new THREE.Group();
scene.add(hotspotRoot);
const hotspots = [];
const card = $('#hotspot-card');
let activeHot = -1;
function pinHotspots() {
  hotspots.length = 0;
  hotspotRoot.clear();
  // on parts that are where the measurements of the bike put them
  const fork = forkAt(0.3).addScaledVector(PF, 0.03);
  const places = { fork: [fork.x, fork.y, 0.12], caliper: [FA.x - 0.12, FA.y + 0.05, 0.12], rim: [RA.x - 0.05, RA.y + 0.24, 0.1] };
  PAGES[kind.id].hot.forEach((h, i) => pin({ ...h, p: places[h.p] || h.p }, i));
}
function pin(h, i) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'hot';
  el.textContent = String(i + 1);
  el.setAttribute('aria-label', h.t);
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    openHot(i);
  });
  const obj = new CSS2DObject(el);
  obj.position.set(...h.p);
  obj.visible = false;
  hotspotRoot.add(obj);
  const group = bike.getObjectByName(h.g);
  hotspots.push({ ...h, obj, el, base: new THREE.Vector3(...h.p), n: new THREE.Vector3(...h.n).normalize(), group, groupBase: group ? group.position.clone() : null });
}
pinHotspots();
let hotOn = false;
function setHotspots(on) {
  hotOn = on;
  for (const h of hotspots) h.obj.visible = on;
  if (!on) closeHot();
  $('#toggle-hot').setAttribute('aria-pressed', String(on));
}
function openHot(i) {
  activeHot = i;
  const h = hotspots[i];
  $('#hot-num').textContent = String(i + 1);
  $('#hot-title').textContent = h.t;
  $('#hot-body').textContent = h.d;
  card.hidden = false;
  hotspots.forEach((x, j) => x.el.classList.toggle('on', j === i));
}
function closeHot() {
  activeHot = -1;
  card.hidden = true;
  hotspots.forEach((x) => x.el.classList.remove('on'));
}
$('#hot-close').addEventListener('click', closeHot);
$('#hot-prev').addEventListener('click', () => openHot((activeHot - 1 + hotspots.length) % hotspots.length));
$('#hot-next').addEventListener('click', () => openHot((activeHot + 1) % hotspots.length));
const tmpV = new THREE.Vector3();
function updateHotspots() {
  if (!hotOn) return;
  for (const h of hotspots) {
    h.obj.position.copy(h.base);
    if (h.group) h.obj.position.add(h.group.position).sub(h.groupBase);
    tmpV.copy(camera.position).sub(h.obj.position).normalize();
    const facing = tmpV.dot(h.n);
    h.el.style.opacity = facing > 0.05 ? '1' : facing > -0.25 ? String(0.25 + (facing + 0.25) * 2.5) : '0';
    h.el.style.pointerEvents = facing > -0.1 ? 'auto' : 'none';
  }
}

// ---------------------------------------------------------------- views
// Each preset is a viewing direction; the distance is fitted to the free
// area between the HUD panels so the whole bike is always in frame.
const VIEWS = {
  // (the one of the cockpit is another one in the car: PAGES[...].cockpit)
  front34: { d: [0.72, 0.3, 0.63], t: [0.02, 0.55, 0] },
  side: { d: [0, 0.06, 1], t: [0, 0.55, 0] },
  rear34: { d: [-0.74, 0.34, 0.58], t: [-0.05, 0.55, 0] },
  front: { d: [1, 0.08, 0.0005], t: [0, 0.58, 0] },
  top: { d: [0.0005, 1, 0.004], t: [0, 0.45, 0] },
  get cockpit() {
    return PAGES[kind.id].cockpit || { d: [-0.85, 0.75, 0.0005], t: [0.45, 0.92, 0], fixed: 1.15 };
  },
};
// the part of the screen that the page leaves for the bike
const free = { left: 0, right: 1, top: 0, bottom: 1 };
function measureFree() {
  const [W, H] = [stageEl.clientWidth, stageEl.clientHeight];
  const box = (sel) => $(sel).getBoundingClientRect();
  Object.assign(free, { left: 0, right: W, top: 0, bottom: H });
  if (page === 'online') Object.assign(free, W > H ? { left: W * 0.34, right: W * 1.04, top: H * 0.1, bottom: H * 0.95 } : { top: 0, bottom: H * 0.4 }); // behind the lists
  else if (page === 'home') {
    const main = box('.home-main');
    const side = box('.home-side');
    if (W <= H) Object.assign(free, { top: box('.home-main .logo').bottom + 4, bottom: (side.height ? side : box('#pick-bike')).top - 6 });
    else {
      // beside the cards or above them, whichever leaves more
      const [left, top] = [main.right * 0.9, H * (H > 480 ? 0.08 : 0.04)];
      const beside = [W - (W - side.left) * 0.62, H * 0.9];
      const above = [W - 12, side.top + 4];
      const size = ([right, bottom]) => Math.min((right - left) / 1.5, bottom - top);
      const [right, bottom] = !side.height ? [W - 12, H * 0.9] : size(beside) > size(above) ? beside : above;
      Object.assign(free, { left, right, top, bottom });
    }
  } else {
    const dock = box('.dock');
    const bar = box('#shop-bar');
    const spec = box('.spec');
    if (dock.height > H * 0.5 && dock.width < W * 0.6) Object.assign(free, { left: spec.width ? spec.right * 0.6 : 0, right: dock.left - 4, top: H * 0.12, bottom: H * 0.95 });
    else {
      free.top = W > 760 ? Math.min(bar.bottom, H * 0.16) : bar.bottom + 6;
      free.bottom = Math.max(free.top + H * 0.3, dock.top - 8);
      if (W > 760 && spec.width) free.right = Math.max(W * 0.55, spec.left);
    }
  }
}
// moves the picture over there, at once or within a moment
const off = { x: 0, y: 0 };
function applyViewOffset(dt = Infinity) {
  const W = stageEl.clientWidth;
  const H = stageEl.clientHeight;
  const to = { x: (W - free.left - free.right) / 2, y: (H - free.top - free.bottom) / 2 };
  if (dt < Infinity && Math.abs(to.x - off.x) + Math.abs(to.y - off.y) < 0.1) return;
  const k = dt === Infinity || reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
  off.x += (to.x - off.x) * k;
  off.y += (to.y - off.y) * k;
  camera.setViewOffset(W, H, off.x, off.y, W, H);
  camera.updateProjectionMatrix();
}
function fitDistance(dir, target) {
  const W = stageEl.clientWidth;
  const H = stageEl.clientHeight;
  const fy = Math.max(0.25, (free.bottom - free.top) / H);
  const fx = Math.max(0.25, (free.right - free.left) / W);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const th = tv * (W / H) * fx;
  const tmp = new THREE.PerspectiveCamera();
  tmp.position.copy(target).add(dir);
  tmp.lookAt(target);
  tmp.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(tmp.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(tmp.matrixWorld, 1);
  let D = 0;
  const c = new THREE.Vector3();
  for (const q of riderOn() && !kind.car ? [...sil, ...RIDER_TOP] : sil) {
    c.copy(q).sub(target);
    const r = Math.abs(c.dot(right));
    const u = Math.abs(c.dot(up));
    const d = c.dot(dir);
    D = Math.max(D, d + r / (th * 0.9), d + u / (tv * fy * 0.9));
  }
  return D;
}
// ---------------------------------------------------------------- rider
const RIDER_TOP = [[0.17, 1.5, 0.12], [0.17, 1.5, -0.12], [0.05, 1.35, 0.3], [0.05, 1.35, -0.3], [-0.3, 1.25, 0]].map((p) => new THREE.Vector3(...p));
const RIDER = () => ({ livery: currentLivery, detail: small ? 1.35 : 1 });
function getRider(made = null) {
  if (!rider && kind.car) {
    rider = new CarDriver(bike);
    rider.group.visible = false;
    bike.add(rider.group);
  } else if (!rider) {
    rider = made || new Rider(RIDER());
    rider.setLivery(currentLivery); // it may have changed meanwhile
    rider.group.visible = false;
    bike.add(rider.group);
    garage.notice(rider.group);
  }
  return rider;
}
if (kind.car) getRider().group.visible = riderOn();
// the same without holding up the pictures
let calling = null;
function callRider() {
  if (kind.car) return Promise.resolve(getRider());
  if (rider && !calling) return Promise.resolve(rider);
  return (calling ??= new Rider({ ...RIDER(), later: true }).finish(() => pause(4)).then(async (made) => {
    if (kind.car) { // another one stands there by now
      waiting ??= made;
      calling = null;
      return rider;
    }
    getRider(made);
    const list = [];
    made.group.traverse((o) => o.isMesh && list.push(o));
    await sendAhead(list);
    calling = null;
    return rider;
  }));
}
function setRider(on) {
  if (!on && !rider) return;
  seated[kind.car ? 'car' : 'bike'] = on;
  if (on && explodeTarget && !kind.car) explodeBtn.click();
  getRider().group.visible = on;
  rider.firstPerson(false);
  rider.pose({ tuck: 0.3 });
  $('#toggle-rider').setAttribute('aria-pressed', String(on));
  if (tween || !controls.autoRotate) goTo(currentView);
  else if (page === 'shop') refit();
}
// the camera of the title screen
const cut = document.createElement('div');
cut.id = 'cut';
stageEl.appendChild(cut);
const shots = new Shots({ camera, controls, cover: cut, still: reducedMotion, fit: (dir, at) => fitDistance(dir, at) });
let tween = null;
let currentView = null;
function goTo(name, instant = false) {
  const v = VIEWS[name];
  if (!v) return;
  shots.stop();
  currentView = name;
  const dir = new THREE.Vector3(...v.d);
  if (place === 'garage' && name.endsWith('34')) dir.y *= 0.5; // lower, for the lights on the wall
  dir.normalize();
  const t1 = new THREE.Vector3(...v.t);
  if (riderOn() && !v.fixed && !kind.car) t1.y += 0.13;
  const p1 = t1.clone().addScaledVector(dir, v.fixed || fitDistance(dir, t1));
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
  if (instant || reducedMotion) {
    tween = null;
    camera.position.copy(p1);
    controls.target.copy(t1);
    controls.update();
    return;
  }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, start: performance.now(), dur: 900 };
}

// as far away as it takes from where the camera is, for something taller or smaller
function refit() {
  if (VIEWS[currentView]?.fixed) return;
  const dir = camera.position.clone().sub(controls.target);
  const t1 = new THREE.Vector3(...VIEWS[currentView in VIEWS ? currentView : 'front34'].t);
  if (riderOn() && !kind.car) t1.y += 0.13;
  dir.normalize();
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: t1.clone().addScaledVector(dir, fitDistance(dir, t1)), t1, start: performance.now(), dur: reducedMotion ? 1 : 700 };
}

// ---------------------------------------------------------------- engine
const engine = new EngineSound();
let ignition = false;
const rpmEl = $('#rpm');
const startBtn = $('#engine-start');
const revBtn = $('#engine-rev');
async function toggleEngine() {
  if (!ignition) {
    ignition = true;
    startBtn.setAttribute('aria-pressed', 'true');
    startBtn.querySelector('span').textContent = 'ดับเครื่อง';
    revBtn.disabled = false;
    if (!lightsOn) setLights(true);
    try {
      await engine.start();
    } catch {
      say('เบราว์เซอร์นี้เล่นเสียงไม่ได้ แต่ยังดูเข็มวัดรอบได้');
    }
  } else {
    ignition = false;
    engine.stop();
    startBtn.setAttribute('aria-pressed', 'false');
    startBtn.querySelector('span').textContent = 'สตาร์ทเครื่อง';
    revBtn.disabled = true;
  }
}
startBtn.addEventListener('click', toggleEngine);
const throttleOn = (e) => {
  if (!ignition) return;
  e.preventDefault();
  engine.throttle = 1;
  revBtn.classList.add('held');
};
const throttleOff = () => {
  engine.throttle = 0;
  revBtn.classList.remove('held');
};
revBtn.addEventListener('pointerdown', throttleOn);
['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => revBtn.addEventListener(ev, throttleOff));
revBtn.addEventListener('contextmenu', (e) => e.preventDefault());
// held, not tapped: no glass for picking text on an iPhone (see src/ride.js)
revBtn.addEventListener('touchstart', (e) => e.cancelable && ignition && e.preventDefault(), { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && ignition && !(ride && ride.active) && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    engine.throttle = 1;
    revBtn.classList.add('held');
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') throttleOff();
});
window.addEventListener('blur', throttleOff); // the key comes up elsewhere
// What is heard depends on where the camera is: the exhaust from behind, the
// intake from the front, the machine close up. Points are on the bike.
const hears = (pipe = null) => PAGES[kind.id].hear.map((p, i) => new THREE.Vector3(...((!i && pipe) || p)));
let HEAR = hears();
engine.setBike(kind);
const earAt = new THREE.Vector3();
const earRight = new THREE.Vector3();
const earFwd = new THREE.Vector3();
function placeEars(rider, by = engine) {
  bike.updateWorldMatrix(true, false);
  earRight.setFromMatrixColumn(camera.matrixWorld, 0);
  earFwd.setFromMatrixColumn(bike.matrixWorld, 0).normalize();
  const s = HEAR.map((p) => {
    earAt.copy(p).applyMatrix4(bike.matrixWorld).sub(camera.position);
    let d = Math.max(0.3, earAt.length());
    if (ride?.apart && d > 7) d = 7 * (d / 7) ** 0.5; // microphones all along the road
    return { d, pan: earAt.dot(earRight) / d, ahead: -earAt.dot(earFwd) / d };
  });
  // high notes leave the silencer backwards, and the intake forwards
  s[0].tone = rider ? 2600 : 5200 + 12000 * Math.min(1, Math.max(0, 0.75 - s[0].ahead) / 1.2);
  s[1].tone = rider ? 5000 : 4000 + 7000 * Math.max(0, s[1].ahead);
  s[2].tone = rider ? 4200 : 16000;
  by.spot = ride?.active ? ride.hears(camera.position, earRight, s[0].d) : null;
  by.place(...s, { outdoor: !!(ride && ride.active), helmet: rider });
}

// ---------------------------------------------------------------- UI wiring
function setPressed(sel, el) {
  $$(sel).forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
}
// the paints this bike comes in
function showPaints() {
  $$('[data-livery]').forEach((b) => b.remove());
  for (const id of kind.liveries) {
    const { name, year } = paintOf(kind.id, id);
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'liv-' + id;
    b.dataset.livery = id;
    const dot = document.createElement('i');
    dot.className = 'sw ' + id;
    b.append(dot, year ? `${name} ’${year % 100}` : name);
    b.addEventListener('click', () => {
      currentLivery = id;
      const L = paintBike(bike, id);
      kit.repaint();
      if (rider) rider.setLivery(id);
      showLivery(L);
      keep(its(COLOUR), id);
    });
    $('#livery-name').before(b);
  }
  showLivery(paintOf(kind.id, currentLivery));
}
function showLivery(L) {
  setPressed('[data-livery]', $(`[data-livery="${L.id}"]`));
  $('#livery-name').textContent = L.colors;
  online?.dressed();
}
showPaints();
$$('[data-view]').forEach((b) => b.addEventListener('click', () => goTo(b.dataset.view)));

// ---------------------------------------------------------------- accessories
const openKit = () => kitFor(bike, {
  // a new part travels with its group in the exploded view
  onAdd(m, parent) {
    const e = exploders.find((q) => q.obj === parent);
    if (!e || !e.off3) return;
    m.geometry.computeBoundingBox();
    const z = m.geometry.boundingBox.getCenter(new THREE.Vector3()).z;
    if (Math.abs(z) > 0.03) e.kids.push({ obj: m, base: m.position.clone(), dy: 0, dz: Math.sign(z) * e.off3 });
  },
});
let kit = openKit();
// what the fitted parts do to the ride, next to the stock bike's figures
const FIGURES = [
  ['kg', 'น้ำหนัก', 'กก.', 1, -1],
  ['ps', 'กำลัง', 'แรงม้า', 0, 1],
  ['t200', '0–200', 'วิ', 2, -1],
  ['top', 'สูงสุด', 'km/h', 0, 1],
  ['lap', 'รอบสนาม', '', 2, -1],
];
let stockFigures = null;
let home = null; // the title screen, set up with ride mode
let start = null; // into a ride, set up with it
function showFigures() {
  if (!ride) return; // the track is not laid out yet
  stockFigures ??= bench(tune([], kind.id), ride.track);
  const now = kit.on.size ? bench(tune(kit.on, kind.id), ride.track) : stockFigures;
  const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  home.figures(now, stockFigures);
  $('#kit-fig').innerHTML = FIGURES.map(([key, name, unit, digits, better]) => {
    const d = +(now[key] - stockFigures[key]).toFixed(key === 'ps' ? 1 : digits);
    const text = d ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(key === 'ps' ? 1 : digits)}` : '–';
    return `<div><dt>${name}</dt><dd>${key === 'lap' ? clock(now[key]) : now[key].toFixed(digits)}${unit ? `<small>${unit}</small>` : ''}</dd><dd class="d${d ? (d * better > 0 ? ' good' : ' bad') : ''}">${text}</dd></div>`;
  }).join('');
}
function showKit() {
  $$('[data-kit]').forEach((b) => b.setAttribute('aria-pressed', String(kit.on.has(b.dataset.kit))));
  $$('[data-anod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.anod === kit.color)));
  $$('[data-wheel]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wheel === kit.wheel)));
  const pipe = kit.items.find((q) => q.pipe && kit.on.has(q.id));
  engine.open = pipe?.pipe || 0;
  HEAR = hears(pipe?.hear);
  engine.quiet = kit.on.has('insert');
  for (const b of $$('[data-group]')) {
    const n = kit.items.filter((q) => q.group === b.dataset.group && kit.on.has(q.id)).length;
    b.querySelector('small').textContent = n || '';
  }
  showGroup();
  kit.lights();
  garage.notice(bike); // new parts, too
  nooks.again();
  showFigures();
  home?.show();
  if (explodeK) applyExplode(explodeK);
}
// one kind of accessory at a time
let kitGroup = 'exhaust';
function showGroup(group = kitGroup) {
  kitGroup = group;
  $$('[data-group]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === group)));
  for (const b of $$('#kit-items [data-in]')) {
    b.hidden = b.dataset.in !== group;
    const img = b.querySelector('img');
    if (!b.hidden && pictures && !img.src && pictures[img.alt]) img.src = (pictures[img.alt].startsWith('data:') ? '' : 'data:image/webp;base64,') + pictures[img.alt];
  }
  $('#kit-number').hidden = group !== 'body' || !(kind.car || kit.on.has('numbers'));
}
function fitKit(ids, colors, save = true) {
  kit.set(ids, colors);
  showKit();
  if (!save) return;
  online?.dressed();
  keep(its(KIT), JSON.stringify({ on: [...kit.on], color: kit.color, wheel: kit.wheel, number: kit.number }));
}
// glide to a close view of a part
function lookAt([d, t, dist]) {
  if (explodeTarget || (ride && ride.active)) return;
  setRotate(false);
  currentView = null;
  const dir = new THREE.Vector3(...d).normalize();
  const t1 = new THREE.Vector3(...t);
  const p1 = t1.clone().addScaledVector(dir, dist * (camera.aspect < 0.8 ? 1.15 : camera.aspect < 1.2 ? 1.05 : 1));
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, start: performance.now(), dur: reducedMotion ? 1 : 900 };
}
const KITNOTE = $('#kit-note').textContent;
// a picture of each piece by itself, made by tools/bake/kit.mjs
const PIECES = {
  zx6r: () => import('./baked/kit-zx6r.js'),
  r6: () => import('./baked/kit-r6.js'),
  cbr600rr: () => import('./baked/kit-cbr600rr.js'),
  f1: async () => ({ default: Object.fromEntries(CAR_ITEMS.map(({ id }) => [id, carPiece(id)]).concat([['set-none', carPiece('')]])) }),
};
let pictures = null;
function pieceCard(id, shown, group, name, words) {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'kit-' + id;
  b.className = 'piece';
  b.dataset.in = group;
  const [img, n, s] = ['img', 'b', 'small'].map((t) => document.createElement(t));
  Object.assign(img, { alt: shown, width: 360, height: 224, decoding: 'async', draggable: false });
  img.setAttribute('aria-hidden', 'true');
  n.textContent = name;
  s.textContent = words;
  b.append(img, n, s);
  return b;
}
// Parts that were never on the bike are made and sent to the graphics card one
// after the other, with pictures in between; then all go on at once.
let dressing = 0;
async function dress(button, ids, colors) {
  const turn = ++dressing;
  const mine = kit;
  const current = () => turn === dressing && kit === mine;
  for (const b of $$('.piece.busy')) b.classList.toggle('busy', false);
  const wait = ids.filter((id) => !mine.parts.has(id));
  if (wait.length) button.classList.add('busy');
  for (const id of wait) {
    await pause(12);
    if (!current()) return false;
    const made = mine.make(id);
    if (made.length) await sendAhead(made);
    if (!current()) return false;
  }
  button.classList.toggle('busy', false);
  fitKit(ids, colors);
  return true;
}
// the buttons for what fits this bike, with what was fitted to it last time
function showItems() {
  const note = $('#kit-note');
  const number = $('#kit-number');
  note.textContent = KITNOTE;
  dressing++;
  $('#kit-groups').replaceChildren();
  $('#kit-items').replaceChildren(number);
  if (!kit.items.some((q) => q.group === kitGroup) && kitGroup !== 'sets') kitGroup = kit.items[0].group;
  for (const [id, name] of [['sets', 'ชุดพร้อม'], ...Object.entries(GROUPS)]) {
    if (id !== 'sets' && !kit.items.some((q) => q.group === id)) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.group = id;
    b.append(name, document.createElement('small'));
    b.addEventListener('click', () => {
      showGroup(id);
      $('#kit-items').scrollLeft = 0;
      $('.kit-side').scrollTop = 0;
      b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    });
    $('#kit-groups').append(b);
  }
  for (const [id, s] of [...(kind.car ? [] : Object.entries(SETS)), ['none', null]]) {
    const ids = s ? s.on.filter((q) => kit.items.some((o) => o.id === q)) : [];
    const b = pieceCard(id, 'set-' + id, 'sets', s ? s.name : 'รถเดิม', s ? `${ids.length} ชิ้น` : 'ถอดของแต่งทั้งหมด');
    b.dataset.set = id;
    b.addEventListener('click', async () => {
      if (!(await dress(b, ids, s ? { color: s.color, wheel: s.wheel } : { wheel: 'stock' }))) return;
      note.textContent = s ? `ใส่${s.name}แล้ว ${kit.on.size} ชิ้น` : 'กลับเป็นรถเดิมจากโรงงาน';
      if (!currentView) goTo('front34');
    });
    number.before(b);
  }
  for (const item of kit.items) {
    const b = pieceCard(item.id, item.id, item.group, item.name, effectText(item.id, kind.id));
    b.dataset.kit = item.id;
    b.title = item.note;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', async () => {
      const on = !kit.on.has(item.id);
      if (on) lookAt(item.see);
      if (!(await dress(b, on ? [...kit.on, ...(kit.ready(item) ? [] : ['exhaust']), item.id] : [...kit.on].filter((q) => q !== item.id)))) return;
      note.textContent = on ? `${item.name}: ${item.note} · ${effectText(item.id, kind.id)}` : `ถอด${item.name}แล้ว`;
    });
    number.before(b);
  }
  try {
    const s = JSON.parse(recall(its(KIT)));
    if (s && Array.isArray(s.on)) fitKit(s.on, { color: s.color, wheel: s.wheel, number: s.number }, false);
  } catch {}
  number.querySelector('input').value = kit.number;
  showKit();
  pictures = null;
  PIECES[kind.id]().then(({ default: q }) => {
    pictures = q;
    showGroup();
  }, () => {}); // the names do without
}
{
  const note = $('#kit-note');
  const no = $('#kit-number input');
  no.addEventListener('input', () => {
    no.value = no.value.replace(/[^0-9]/g, '').slice(0, kind.car ? 2 : 3);
    if (no.value) fitKit([...kit.on], { number: no.value });
  });
  no.addEventListener('blur', () => (no.value = kit.number));
  for (const [sel, list, key, field] of [['#kit-anod', ANOD, 'anod', 'color'], ['#kit-wheel', WHEELS, 'wheel', 'wheel']]) for (const [id, c] of Object.entries(list)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset[key] = id;
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    const dot = document.createElement('i');
    if (c.color) dot.style.background = c.color;
    else dot.className = 'none';
    b.append(dot);
    b.addEventListener('click', () => {
      fitKit([...kit.on], { [field]: id });
      if (key === 'anod' && !kit.coloured()) note.textContent = 'สีนี้ใช้กับชิ้นอะโนไดซ์ เช่น ก้านเบรก แผงคอ กันล้ม ลองใส่ชิ้นเหล่านั้นดู';
    });
    $(sel).append(b);
  }
  showItems();
}
// dock tabs
const tabs = [...$$('[role="tab"][aria-controls^="panel-"]')];
function selectTab(tab) {
  root.dataset.tab = tab.id.slice(4);
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $('#' + t.getAttribute('aria-controls')).hidden = !on;
  });
  requestAnimationFrame(() => {
    // a taller or shorter dock: step back or closer to keep the bike clear of it
    const dir = camera.position.clone().sub(controls.target);
    const dist = dir.length();
    dir.normalize();
    const before = fitDistance(dir, controls.target);
    measureFree();
    const k = fitDistance(dir, controls.target) / before;
    if (tween || !currentView || VIEWS[currentView].fixed || explodeTarget || (ride && ride.active) || Math.abs(k - 1) < 0.01) return;
    tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: controls.target.clone().addScaledVector(dir, dist * k), t1: controls.target.clone(), start: performance.now(), dur: reducedMotion ? 1 : 350 };
  });
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => (page === 'shop' ? selectTab(t) : openPage('shop', t)));
  t.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus();
      selectTab(n);
    }
  });
});

// ---------------------------------------------------------------- the two pages
let shopPlace = 'garage';
try {
  if (localStorage.getItem(PLACE) === 'studio') shopPlace = 'studio';
} catch {}
function setPlace(name) {
  place = name;
  if (name === 'studio') askForStudio();
  root.classList.toggle('studio', place === 'studio');
  $('#toggle-place').setAttribute('aria-pressed', String(place === 'studio'));
  applyTheme();
  setLights(lightsOn);
}
function openPage(name, tab = null) {
  page = root.dataset.page = name;
  tween = null;
  if (name === 'home' || name === 'online') {
    setHotspots(false);
    setDims(false);
    putTogether();
    setRotate(false);
    openSpec(false);
    setPlace('garage');
    currentView = null;
    if (name === 'home') home.show();
    else online.show();
    measureFree();
    shots.start();
    return;
  }
  setPlace(shopPlace);
  if (tab) selectTab(tab);
  measureFree();
  goTo('front34');
  setRotate(!reducedMotion);
}
$$('[data-shop]').forEach((b) => b.addEventListener('click', () => {
  const tab = $('#tab-' + b.dataset.shop);
  openPage('shop', tab);
  tab.focus({ preventScroll: true });
}));
$('#go-home').addEventListener('click', () => {
  openPage('home');
  $('#menu-kit').focus({ preventScroll: true });
});
$('#shop-ride').addEventListener('click', () => $('#ride-start').click());
$('#toggle-place').addEventListener('click', () => {
  shopPlace = shopPlace === 'studio' ? 'garage' : 'studio';
  try {
    localStorage.setItem(PLACE, shopPlace);
  } catch {}
  setPlace(shopPlace);
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && page === 'home' && !e.repeat && document.activeElement === document.body && !ride.active && !ride.loading) $('#ride-start').click();
});

const rotateBtn = $('#toggle-rotate');
function setRotate(on) {
  controls.autoRotate = on;
  rotateBtn.setAttribute('aria-pressed', String(on));
}
rotateBtn.addEventListener('click', () => setRotate(!controls.autoRotate));
$('#toggle-lights').addEventListener('click', () => setLights(!lightsOn));
$('#toggle-dims').addEventListener('click', () => setDims(!dims.visible));
$('#toggle-hot').addEventListener('click', () => setHotspots(!hotOn));
const explodeBtn = $('#toggle-explode');
$('#toggle-rider').addEventListener('click', () => {
  if (rider) return setRider(!riderOn());
  say('กำลังให้คนขี่ขึ้นรถ…');
  callRider().then(() => ride.active || ride.loading || setRider(true));
});
function putTogether() {
  explodeK = explodeTarget = 0;
  applyExplode(0);
  explodeBtn.setAttribute('aria-pressed', 'false');
  sil = silAssembled;
}
explodeBtn.addEventListener('click', () => {
  explodeTarget = explodeTarget ? 0 : 1;
  explodeBtn.setAttribute('aria-pressed', String(!!explodeTarget));
  if (explodeTarget && dims.visible) setDims(false);
  if (explodeTarget) setRider(false);
  sil = explodeTarget ? silExploded : silAssembled;
  if (currentView && !VIEWS[currentView].fixed) goTo(currentView);
});
view.addEventListener('pointerdown', () => {
  tween = null;
  if (page === 'home') shots.hold(1e9); // until it is let go
  if (controls.autoRotate) setRotate(false);
});
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => shots.wait > 0 && shots.hold());
view.addEventListener('wheel', () => page === 'home' && shots.hold(), { passive: true });
const specBtn = $('#spec-toggle');
function openSpec(open) {
  specBtn.setAttribute('aria-expanded', String(open));
  specBtn.setAttribute('aria-pressed', String(open));
  $('#spec').classList.toggle('open', open);
}
specBtn.addEventListener('click', () => {
  openSpec(specBtn.getAttribute('aria-expanded') !== 'true');
  measureFree();
  if (currentView) goTo(currentView);
});

// ---------------------------------------------------------------- which bike
// Its names and figures on the page: at once, before the bike itself is there.
function showNames(of = kind) {
  root.classList.toggle('car', !!of.car); // some words and buttons are others
  $('#toggle-rider').textContent = $('#ride-rider').textContent = of.car ? 'คนขับ' : 'คนขี่';
  $('#toggle-rider').setAttribute('aria-pressed', String(riderOn()));
  const { maker, spec } = PAGES[of.id];
  for (const l of $$('.logo')) {
    l.dataset.bike = of.id;
    l.querySelector('.over').textContent = of.over;
    l.querySelector('.name').firstChild.data = of.name;
  }
  $('.home-main .logo sup').textContent = of.year;
  $$('[data-bike]').forEach((b) => b.type === 'button' && b.setAttribute('aria-pressed', String(b.dataset.bike === of.id)));
  const say = (tag, words) => Object.assign(document.createElement(tag), { textContent: words });
  $('#spec-rows').replaceChildren(...spec.flatMap(([section, rows]) => {
    const dl = document.createElement('dl');
    dl.append(...rows.flatMap(([what, much]) => [say('dt', what), say('dd', much)]));
    return [say('h3', section), dl];
  }));
  $('#ride-aids').textContent = `${of.aid}/ABS`;
  $('#ride-tc').textContent = of.aid;
  $('#spec .note').textContent = `โมเดลแฟนเมด สร้างด้วยโค้ดทั้งหมด ไม่ได้เกี่ยวข้องกับ ${maker}`;
  stageEl.setAttribute('aria-label', `โมเดล 3 มิติ ${of.full} ${of.year} หมุนและซูมได้`);
  showAR();
}
const AR = { ready: false }; // there are files for the ZX-6R only
function showAR() {
  $('#ar-link').hidden = !AR.ready || kind.id !== 'zx6r';
}
const dark = document.createElement('div'); // over the bike while another takes its place
dark.id = 'swap';
dark.innerHTML = '<p>กำลังเปลี่ยนรถ…</p>';
stageEl.appendChild(dark);
let wanted = kind.id; // the last one asked for
let swap = null; // a promise while it is on its way
let building = false; // nothing to draw meanwhile
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Until the graphics card is through with what it was given, a few seconds at
// most. A page that piles up work for it gets cut off by a phone, and stutters
// at the first pictures.
async function caughtUp() {
  const gl = renderer.getContext();
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!mark) return; // the card is gone
  gl.flush();
  const until = performance.now() + 5000;
  do await pause(4);
  while (performance.now() < until && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED);
  gl.deleteSync(mark);
}
// Programs and pictures of new parts, ready before the parts are shown.
async function sendAhead(list) {
  const back = renderer.getRenderTarget();
  renderer.setRenderTarget(quality > 0 ? composer.renderTarget1 : picture.target);
  const made = renderer.compileAsync({ traverse: (f) => list.forEach(f), traverseVisible() {} }, camera, scene).catch(() => {});
  renderer.setRenderTarget(back);
  await Promise.race([made, pause(1500)]);
  const seen = new Set(list.flatMap((o) => o.material).flatMap((m) => [m.map, m.bumpMap, m.normalMap, m.emissiveMap, m.roughnessMap]));
  for (const t of seen) if (t?.image) renderer.initTexture(t);
}
function chooseBike(id) {
  if (!isBike(id) || !ride || ride.active || ride.loading || clip?.filming) return Promise.resolve();
  wanted = id;
  showNames(bikeOf(id));
  if (!swap && id !== kind.id) swap = bringIn().finally(() => (swap = null));
  return swap || Promise.resolve();
}
async function bringIn() {
  dark.style.left = `${(free.left + free.right) / 2}px`;
  dark.style.top = `${(free.top + free.bottom) / 2}px`;
  root.classList.add('swapping');
  await pause(reducedMotion ? 30 : 260); // for the fade, and for a finger that goes on to the next one
  try {
    while (wanted !== kind.id) {
      building = true;
      const rest = mount(wanted);
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(quality > 0 ? composer.renderTarget1 : picture.target);
      const list = []; // not a circuit that is left over from the last ride
      for (const o of scene.children) if (o.visible) o.traverse((c) => list.push(c));
      const made = renderer.compileAsync({ traverse: (f) => list.forEach(f), traverseVisible() {} }, camera, scene).catch(() => {});
      renderer.setRenderTarget(target);
      await Promise.race([made, pause(5000)]);
      rest(); // not before the new one has the programs it shares with the old one
      building = false;
      await pause(60); // the first picture: all its shapes and paint go to the graphics card
    }
  } finally {
    building = false;
    root.classList.remove('swapping');
  }
}
// The other bike in place of the one that stands there. Gives what is left to
// be thrown away of that.
function mount(id) {
  const [old, had] = [bike, kit];
  putTogether();
  closeHot();
  nooks.stop();
  rider?.group.removeFromParent();
  old.removeFromParent();
  scrapShapes(old);
  // the rider waits for the next bike; the car has a driver of its own
  if (rider && !kind.car) waiting = rider;
  rider = null;
  useLayout(id);
  kind = bikeOf(id);
  if (!kind.car && waiting) rider = waiting;
  currentLivery = paintFor(id, recall(its(COLOUR)));
  bike = buildBike(id, currentLivery);
  M = bike.userData.materials;
  scene.add(bike);
  layOut();
  measureUp();
  setDims(dims.visible);
  pinHotspots();
  setHotspots(hotOn);
  if (kind.car) getRider().group.visible = riderOn();
  else if (rider) {
    bike.add(rider.group);
    rider.setLivery(currentLivery);
    rider.group.visible = riderOn();
    rider.pose({ tuck: 0.3 });
  } else if (riderOn()) callRider().then(() => ride.active || ride.loading || setRider(true));
  makeRoom();
  nooks = makeNooks();
  nooksFrom = 0;
  showNooks(0);
  kit = openKit();
  stockFigures = null;
  ride.setBike(bike, kind);
  HEAR = hears();
  engine.setBike(kind);
  showPaints();
  showItems();
  showNames();
  garage.words(kind, lettered);
  applyTheme();
  setLights(lightsOn);
  if (page === 'shop') goTo('front34', true);
  else {
    measureFree();
    shots.start();
  }
  keep(BIKE, id);
  return () => scrapPaint(old, had);
}
$$('#pick-bike button').forEach((b) => b.addEventListener('click', () => chooseBike(b.dataset.bike)));

// ---------------------------------------------------------------- downloads
const status = $('#status');
function say(msg, over = false) { // over: also while riding
  status.textContent = msg;
  status.classList.toggle('over', over);
  status.hidden = false;
  clearTimeout(say.t);
  say.t = setTimeout(() => (status.hidden = true), 3200);
}

// Minimal ZIP writer (stored, no compression) so the .glb can travel as .zip.
function crc32(buf) {
  let c;
  const table = crc32.t || (crc32.t = Array.from({ length: 256 }, (_, n) => {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameB = enc.encode(name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameB.length, true);
    chunks.push(new Uint8Array(lh.buffer), nameB, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameB.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameB);
    offset += 30 + nameB.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

let downloads = null;
let canSave = true;
(async () => {
  if (window.claude && typeof window.claude.use === 'function') {
    try {
      downloads = await window.claude.use('downloads');
    } catch {
      downloads = null;
    }
    if (!downloads) {
      canSave = false;
      $$('[data-save]').forEach((b) => (b.hidden = true));
      $('#files-hint').hidden = true;
      $('#files-note').hidden = false;
    }
  }
})();

// Gives the file to whoever is looking; true once it is theirs.
async function offer(filename, blob, tell = say) {
  if (phoneApp) {
    const where = await keepFile(filename, blob);
    tell(where === 'share' ? '' : where ? `บันทึกแล้วที่ ${where}/${filename}` : 'บันทึกไฟล์ไม่ได้ พื้นที่ในเครื่องอาจเต็ม');
    return !!where;
  }
  if (downloads) {
    try {
      await downloads.save({ filename, data: blob });
      tell('บันทึกไฟล์แล้ว');
      return true;
    } catch (e) {
      if (e && e.code === 'declined') tell('ยกเลิกการบันทึก');
      else if (e && e.code === 'rate_limited') tell('มีหน้าต่างบันทึกเปิดอยู่ ลองอีกครั้งภายหลัง');
      else tell('บันทึกไฟล์ไม่ได้ในหน้านี้');
    }
    return false;
  }
  if (!canSave) return false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 60000); // a phone may ask first
  tell('เริ่มดาวน์โหลดแล้ว');
  return true;
}

function renderFrame() {
  if (garage.group.parent) garage.reflect(renderer, scene, camera, { size: quality > 0 ? [picture.flat.width, picture.flat.height] : picture.pixels, bike, key: lights.key, fill: lights.fill });
  // as long as nothing moves but the camera, the shadows can stay as they are
  const { shadowMap } = renderer;
  shadowMap.autoUpdate = ride.active || ride.loading;
  if (shadowMap.autoUpdate) shape = NaN;
  else shadowMap.needsUpdate = moved();
  if (quality > 0 && !ride.active && !ride.loading) {
    composer.readBuffer = composer.renderTarget2;
    composer.writeBuffer = composer.renderTarget1;
    composer.render();
    picture.show(picture.flat.texture, picture.flat.width, picture.flat.height);
  } else {
    scene.matrixWorldAutoUpdate = !feed(renderer, scene);
    picture.draw(scene, camera);
    scene.matrixWorldAutoUpdate = true;
  }
  far?.show();
  drawing.no++;
}
$('#save-png').addEventListener('click', () => {
  if (far) far.keep = true;
  renderFrame();
  if (far) far.keep = false;
  const give = (blob) => blob && offer(`${kind.file}.png`, blob);
  if (paper === view) (far?.sheet ?? view).toBlob(give, 'image/png');
  else paper.convertToBlob({ type: 'image/png' }).then(give);
});
// AR: iPhone/iPad (AR Quick Look, USDZ) and Android (Scene Viewer, GLB).
// Shown only where the model files are served next to the page.
(async () => {
  const link = $('#ar-link');
  if (!link || location.protocol === 'file:') return;
  const show = () => {
    AR.ready = true;
    showAR();
  };
  if (phoneApp?.ar) { // the iOS app has its own way
    link.removeAttribute('rel');
    show();
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      say('กำลังโหลดโมเดล AR (45 MB)…');
      if (!(await phoneApp.ar())) say('โหลดโมเดล AR ไม่ได้ ต้องต่อเน็ตก่อน');
    });
    return;
  }
  const a = document.createElement('a');
  const quickLook = !!(a.relList && a.relList.supports && a.relList.supports('ar'));
  const android = /Android/i.test(navigator.userAgent);
  if (!quickLook && !android) return;
  const file = quickLook ? 'models/kawasaki-zx6r-2019.usdz' : 'models/kawasaki-zx6r-2019.glb';
  const site = phoneApp ? 'https://chitipat-web.github.io/3D/' : location.href; // the AR viewer fetches the model itself
  if (!phoneApp) {
    try {
      const res = await fetch(file, { method: 'HEAD' });
      if (!res.ok) return;
    } catch {
      return;
    }
  }
  if (android) {
    const abs = new URL(file, site).href;
    const fallback = encodeURIComponent(site);
    link.removeAttribute('rel');
    link.href =
      'intent://arvr.google.com/scene-viewer/1.0?file=' + encodeURIComponent(abs) + '&mode=ar_preferred&title=' +
      encodeURIComponent('Kawasaki Ninja ZX-6R 2019') +
      '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
      fallback + ';end;';
  }
  show();
})();

// self-contained copy of this page (three.js inlined) to open from disk
const offlineBtn = $('#save-offline');
if (location.protocol === 'file:' || phoneApp) {
  offlineBtn.hidden = true;
  $('#hint-offline').hidden = true;
}
offlineBtn.addEventListener('click', async () => {
  say('กำลังเตรียมไฟล์ HTML…');
  try {
    const res = await fetch(offlineBtn.dataset.src);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    offer('kawasaki-zx6r-2019.html', new Blob([blob], { type: 'text/html' }));
  } catch {
    say('ดาวน์โหลดไฟล์ HTML ไม่ได้ ลองดาวน์โหลดจาก GitHub แทน');
  }
});
$('#save-glb').addEventListener('click', () => {
  say('กำลังเตรียมไฟล์ GLB…');
  const k = explodeK;
  applyExplode(0);
  bike.position.set(0, 0, 0);
  if (rider) bike.remove(rider.group); // the file holds the bike alone
  const shades = new Map(); // its shade is of no use to other programs
  bike.traverse(({ geometry: g }) => g?.attributes.nook && shades.set(g, g.attributes.nook));
  for (const g of shades.keys()) g.deleteAttribute('nook');
  const done = () => {
    for (const [g, a] of shades) g.setAttribute('nook', a);
    applyExplode(k);
    if (rider) bike.add(rider.group);
  };
  new GLTFExporter().parse(
    bike,
    (glb) => {
      done();
      offer(`${kind.file}-glb.zip`, zipStore([{ name: `${kind.file}.glb`, data: new Uint8Array(glb) }]));
    },
    () => {
      done();
      say('ส่งออก GLB ไม่สำเร็จ');
    },
    { binary: true, onlyVisible: true }
  );
});

// ---------------------------------------------------------------- ride mode
const WARM = 29; // a layer for what is being made ready
{
  let before = null; // what to put back after the ride
  let idling = false; // engine already running when the ride began
  let wasFilled = false; // full screen before it, too
  ride = new Ride({
    scene, camera, canvas: view, renderer, bike, kind, lights, floor, engine, small, reducedMotion,
    hooks: {
      getRider,
      callRider,
      // somebody for the seat of a motorcycle, while a car stands there
      async biker() {
        return kind.car ? (waiting ??= await new Rider({ ...RIDER(), later: true }).finish(() => pause(4))) : getRider();
      },
      // what the bike wears, and something else for a moment (src/race.js)
      look: () => ({ bike: kind.id, paint: currentLivery, kit: [...kit.on], color: kit.color, wheel: kit.wheel, number: kit.number }),
      dress({ paint, kit: on, color, wheel, number }) {
        const id = paintFor(kind.id, paint);
        paintBike(bike, id);
        kit.set(on, { color, wheel, number });
        kit.repaint();
        rider.setLivery(id);
      },
      get kit() {
        return kit;
      },
      onCourse() {
        stockFigures = null; // its lap was round the other circuit
        showFigures();
      },
      onEnter() {
        before = { share: picture.share, lights: lightsOn };
        garage.group.removeFromParent();
        garage.rest();
        giveBack(); // first: a race needs a lot of room while it is made ready
        renderer.shadowMap.autoUpdate = true;
        beam.visible = false; // too faint to matter in daylight
        setHotspots(false);
        setDims(false);
        putTogether();
        shots.stop();
        lampsOn(Infinity);
        tween = null;
        setRotate(false);
        controls.enabled = false;
        setLights(true);
      },
      // the rest of it, unless the phone is too slow for that
      async shade() {
        if (await nooks.finish(1500)) nooksFrom ||= 1;
        else nooks.stop(); // from the start again another time: it holds a lot of memory
        showNooks(nooksFrom ? 1 : 0);
      },
      // Everything the ride can show goes to the graphics card now: compiled,
      // uploaded and drawn once, in or out of view.
      async warm(tell) {
        const how = { share: savedPicture(), rate: rate(), lean: false };
        record.start([ride.track?.course?.name, bikeOf(kind.id).name, ride.race ? 'แข่ง' : ''].filter(Boolean).join(' · '));
        if (pace) pace.load(steps(), how);
        else pace = new Pace(steps(), { ...how, apply: usePicture, settled: tooSlow });
        resize();
        // only what the ride draws, not the full bike it stands in for
        const list = [];
        const seen = (o) => {
          if (o === floor) return;
          if (o.layers.test(camera.layers)) list.push(o);
          o.children.forEach(seen);
        };
        seen(scene);
        // A few at a time where the page has to wait for each one: a phone cuts
        // off a page that keeps the graphics card busy for too long at a stretch.
        const gl = renderer.getContext();
        const alone = renderer.extensions.has('KHR_parallel_shader_compile');
        const compile = async (target, until, told = () => {}) => {
          const some = alone ? 60 : 8;
          let known = renderer.info.programs.length;
          for (let i = 0; i < list.length && performance.now() < until; i += some) {
            const part = list.slice(i, i + some);
            const back = renderer.getRenderTarget();
            renderer.setRenderTarget(target);
            const done = renderer.compileAsync({ traverse: (f) => part.forEach(f), traverseVisible() {} }, camera, scene).catch(() => {});
            renderer.setRenderTarget(back);
            await Promise.race([done, new Promise((r) => setTimeout(r, Math.max(0, until - performance.now())))]);
            if (!alone && renderer.info.programs.length > known) {
              known = renderer.info.programs.length;
              gl.getProgramParameter(renderer.info.programs[known - 1].program, gl.LINK_STATUS); // waits for them
              await new Promise((r) => setTimeout(r));
            }
            told(Math.min(1, (i + some) / list.length));
          }
        };
        const to = picture.target;
        await compile(to, performance.now() + 15000, (k) => tell(0.6 * k));
        tell(0.6);
        await new Promise((r) => setTimeout(r));
        // then sent over and drawn, some at a time as well, on a layer of their own
        const { mask } = camera.layers;
        const lamps = [];
        scene.traverse((o) => o.isLight && lamps.push(o));
        for (const o of lamps) o.layers.enable(WARM);
        const drawable = list.filter((o) => o.geometry?.attributes.position);
        const small = ride.mirrored(); // which of them the mirrors show: those have a kind of picture of their own
        to.viewport.set(0, 0, 64, 64); // the shapes count here, not the pixels
        const putBack = bringOut(drawable, scene);
        const once = (target, part, shades = false) => {
          const were = part.map((o) => o.frustumCulled);
          for (const o of part) {
            o.frustumCulled = false;
            o.layers.enable(WARM);
          }
          camera.layers.set(WARM);
          renderer.shadowMap.autoUpdate = shades;
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
          renderer.setRenderTarget(null);
          camera.layers.mask = mask;
          part.forEach((o, i) => {
            o.frustumCulled = were[i];
            o.layers.disable(WARM);
          });
        };
        const some = Math.max(8, Math.ceil(drawable.length / 12));
        try {
          for (let i = 0; i < drawable.length; i += some) {
            const part = drawable.slice(i, i + some);
            once(to, part);
            if (small) once(small.target, part.filter(small.shows));
            // the coarser shapes for further away
            for (const k of [0, 1, 2]) {
              const far = part.filter((o) => o.userData.grades && o.geometry !== o.userData.grades[k]);
              const were = far.map((o) => o.geometry);
              for (const o of far) o.geometry = o.userData.grades[k];
              if (far.length) once(to, far);
              far.forEach((o, n) => (o.geometry = were[n]));
            }
            tell(0.6 + 0.3 * Math.min(1, (i + some) / drawable.length));
            await caughtUp();
          }
          once(to, drawable, true); // and all of their shadows
          await caughtUp();
        } finally {
          putBack();
          small?.target.dispose();
          renderer.shadowMap.autoUpdate = true;
        }
        for (const o of lamps) o.layers.disable(WARM);
        rank(renderer, drawable);
        renderer.setOpaqueSort(byShader);
        renderFrame();
        tell(0.92);
        await caughtUp();
      },
      // The first pictures, with all their mirrors, while nobody sees them yet.
      async settle(tell) {
        for (let k = 1; k <= 4; k++) {
          renderFrame();
          await caughtUp();
          tell(0.92 + 0.02 * k);
        }
        clock.getDelta();
        setTimeout(askSaver, 1500);
      },
      onExit() {
        renderer.setOpaqueSort(null);
        controls.enabled = true;
        beam.visible = true;
        savePicture();
        record.end(picture.own);
        picture.slim = false;
        picture.share = before.share;
        setLights(before.lights);
        if (ignition && !idling) toggleEngine();
        if (M.gauge) M.gauge.set({ speed: 0, gear: 'N' });
        rider.group.visible = riderOn();
        rider.firstPerson(false);
        rider.pose({ tuck: 0.3 });
        const next = online?.left();
        openPage(next || 'home');
        resize();
        stayAwake(false);
        askScreen(false);
        if (filled() && !wasFilled) fill(false);
        $(next ? '#net-home' : '#ride-start').focus({ preventScroll: true });
      },
      onBest: (at) => online?.best(at).catch(() => {}),
      tall: () => picture.pixels[1], // of what is being drawn
    },
  });
  home = new Home({ ride, kit: () => kit });
  showNames();
  showFigures();
  home.show();
  let starting = false;
  // race: against friends, or null
  start = (race = null) => {
    if (ride.active || ride.loading || starting) return null;
    starting = true;
    // the engine first: browsers allow sound only straight from the click
    idling = ignition;
    if (!ignition) toggleEngine();
    // a phone gives the whole screen to the ride
    wasFilled = filled();
    if (small && canFill() && !wasFilled) fill(true);
    stayAwake(true);
    return Promise.resolve(swap).then(() => {
      starting = false;
      home.leave(race);
      return ride.enter(race);
    }).catch((e) => {
      console.error(e);
      engine.ctx?.suspend();
      startAgain();
    });
  };
  $('#ride-start').addEventListener('click', () => start());
  online = new Online({ ride, start, open: openPage, look: () => ride.hooks.look(), sound: () => engine.unlock(), busy: () => starting });
  if (Online.on) root.dataset.net = 'on';
  if (online.invited) openPage('online');
  const button = $('#ride-full');
  button.hidden = !canFill();
  button.addEventListener('click', () => {
    fill();
    button.blur();
  });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => button.setAttribute('aria-pressed', String(filled())));
}
// ---- sharpness while riding: by itself, or as chosen
let pace = null;
let clip = null; // makes videos of the replay
// 120 pictures a second: as chosen, or where the browser does so by itself
const beat = new Beat({
  draw: frame,
  pace: () => (clip.filming ? 'free' : settings.fps === 30 ? 'slow' : ride.active && pace.fast ? 'quick' : 'steady'),
  twice: paper !== view,
  pair: pairs,
  stuck: startAgain,
});
let tired = false; // 120 was too much; asked for, it is tried again with every ride, else when the game is opened again
const rate = () => (settings.fps !== 'auto' ? settings.fps : !tired && (beat.native || ((beat.twice || far) && quickScreen)) ? 'auto' : 60);
// The settings say so, and the line with the frame rate: nothing in the way of the road.
function tooSlow(slow) {
  if (slow && !tired) why ||= work * 2 > 13 ? 'หน้าเกมช้า' : !pace.idle ? 'การ์ดจอไม่ทัน' : glass?.hot > 1 ? 'เครื่องร้อน' : 'ภาพมาไม่ตรงจังหวะ';
  tired = slow;
  if (!slow) why = '';
}
// What really gets to the screen: the iPhone app counts its beats, and which of
// our pictures were seen. { rate, seen } a second, or nothing where it cannot say.
let glass = null;
let odd = 0; // seconds that something was not as it should be
let why = ''; // 120 was given up
async function lookAtGlass() {
  const [s, beats, upper, lower, late, card, own, uneven, known, , under, hot, waited] = (await phoneApp?.shown?.().catch(() => null)) ?? [];
  if (!(s > 0.5 && s < 3) || !ride.active || !(pace.fast || far)) return;
  glass = { rate: Math.round(beats / s), seen: Math.round((upper + lower) / s), card, even: known > 5 ? Math.max(0, Math.round(100 * (1 - (uneven + late) / beats))) : null }; // even: came when it should
  if (far && upper + lower > 5) {
    pace.card = card;
    // the share of the time that the card was at work, where the app counts it without what overlaps
    if (under !== undefined) pace.busy = Math.min(1, (card * (upper + lower)) / (s * 1000));
  }
  Object.assign(glass, { busy: far ? pace.busy : null, own: far ? own : undefined, waited: far ? waited : undefined, late: known > 5 ? late / s : undefined, uneven: known > 5 ? uneven / s : undefined, hot });
  if (far) phoneApp.passes?.().then((l) => record.clock(l, pace, drawnInto), () => {});
  if (!(picture.pair || (far && pace.fast)) || document.hidden) return;
  const held = glass.rate < 100; // a power saver, heat, or as set for the whole phone
  odd = held || (picture.pair && !lower) ? odd + 1 : 0;
  if (odd < 4) return;
  odd = 0;
  if (!held) keep(PAIRS, `no ${FOUND}`); // the app does not find the canvas: the other way from the next start on
  why = held ? `จอให้แค่ ${glass.rate} Hz` : 'แอปสลับภาพไม่ได้';
  pace.steady();
}
// the first shader that the app has nothing for, by the name three.js gives it
const lacking = () => {
  const text = far.lack.values().next().value?.join('\n') ?? '';
  return (/#define SHADER_NAME (\S+)/.exec(text) ?? /#define SHADER_TYPE (\S+)/.exec(text))?.[1] ?? '?';
};
const record = new RideRecord(FOUND);
// what is drawn into the target of this number (far.js), for the record
const drawnInto = (id) => {
  if (!id) return 'ขึ้นจอ';
  for (const { id: own, w, h, samples } of far.targets.values()) {
    if (own !== id) continue;
    if (w === h) return w >= 1000 ? 'เงา' : 'รอบรถ';
    return samples || w * h > 3e5 ? 'ภาพ' : 'แสงฟุ้ง';
  }
  return 'อื่น';
};
// a second of the ride, for the line in the settings
function noteSecond() {
  if (!ride.active || document.hidden || setPage.on) return;
  const { fast, share, fps } = pace;
  const { busy, own, waited, late, uneven, hot } = (far && glass) || {};
  if (fps) record.add({ fps: (far && glass?.seen) || fps, fast, share, work, own, waited, busy, late, uneven, heat: hot, why });
}
function figuresLine() {
  const fps = Math.round(((picture.pair || far) && glass?.seen) || pace.fps);
  if (!fps) return '';
  const screen = glass && pace.fast ? ` · จอ ${glass.rate} Hz` : '';
  const even = far && glass?.even != null ? ` · นิ่ง ${glass.even}%` : '';
  return `v${FOUND} · ${fps} fps${screen}${even} · ${Math.round(pace.share * 100)}% · ${work.toFixed(1)} ms${far ? ` · ${phoneApp.by ?? 'Metal'}${glass?.busy != null ? ` ${Math.round(glass.busy * 100)}%` : glass?.card ? ` ${glass.card.toFixed(1)} ms` : ''}${glass?.hot > 1 ? ' · เครื่องร้อน' : ''}${far.lack.size ? ` · ขาด ${far.lack.size}: ${lacking()}` : ''}` : ''}${tired ? ` · 120 ไม่ไหว: ${why}` : ''}`;
}
// a power saver holds the screen of an iPhone at 60, whatever is drawn
async function askSaver() {
  const { low } = (wantsQuick() && (await phoneApp?.state?.().catch(() => null))) || {};
  if (low && ride.active) say('โหมดประหยัดพลังงานเปิดอยู่ iPhone จึงแสดงได้แค่ 60 เฟรม', true);
}
const steps = () => ladder({ width: stageEl.clientWidth, height: stageEl.clientHeight, dpr: devicePixelRatio || 1, small, sharp: settings.sharp, hold: settings.hold });
// how sharp the last ride could be: the next one begins there. Not what an older
// version of the game found out, which had more to draw.
function savedPicture() {
  try {
    const s = JSON.parse(localStorage.getItem(PICTURE));
    if (s?.by === FOUND && s.share > 0) return Math.min(1, s.share);
  } catch {}
  return 1;
}
function savePicture() {
  try {
    localStorage.setItem(PICTURE, JSON.stringify({ share: +pace.share.toFixed(3), by: FOUND }));
  } catch {}
}
// What this very phone can do, measured on the circuit (try-phone.js). The ride
// does not go on meanwhile.
let trying = false;
const kindOf = ({ name }) => (/^(Road|Hills|Country|Shoulder|RunOff|Kerbs|Gravel|Rubber|Water|Puddles)/.test(name) ? 'ground' : /Tree|Grass|Bush/.test(name) ? 'green' : 'things');
async function measure(tell) {
  if (!ride.active) {
    setPage.close();
    await start();
    if (!ride.active) return;
    setPage.open('picture');
  }
  const without = new Set();
  const line = ride.race?.line;
  line?.hold?.(true); // a race against computer riders waits as well
  trying = true;
  pairUp(false);
  if (far) far.keep = true; // as many as it can, not as many as the screen shows
  try {
    const found = await tryPhone({
      gl: renderer.getContext(),
      over: () => !ride.active || !setPage.on || document.hidden || renderer.getContext().isContextLost(),
      draw() {
        ride.update(0);
        const gone = [...without].flatMap((what) => (what === 'mine' ? [ride.rig] : what === 'world' ? [ride.world] : what === 'others' ? ride.race?.rivals.map((r) => r.bike.group) ?? [] : ride.world.children.filter((o) => kindOf(o) === what))).filter((o) => o.visible);
        for (const o of gone) o.visible = false;
        renderFrame();
        for (const o of gone) o.visible = true;
      },
      alone: paper !== view,
      share(k) { // the canvas stays as it is
        picture.share = 1;
        picture.k = k;
      },
      edges: (n = settings.edges) => { picture.edges = n; },
      shadows: (on) => { ride.casting = on; },
      shiny: (on) => { ride.shiny = on; },
      show: (what, on) => (on ? without.delete(what) : without.add(what)),
      size: () => picture.own,
    }, tell);
    if (found) keepTry(found, FOUND);
  } finally {
    trying = false;
    if (far) far.keep = false;
    ride.casting = true;
    picture.edges = settings.edges;
    if (ride.active) usePicture({ share: pace.share, lean: pace.lean, fast: pace.fast });
    else picture.share = studioShare();
    line?.hold?.(document.hidden);
    clock.getDelta();
  }
}
function chooseFor(fps, share) {
  const top = steps()[0];
  set({ fps, hold: true, ...(share > top + 0.01 ? { sharp: 'auto' } : {}) });
  try {
    localStorage.setItem(PICTURE, JSON.stringify({ share: +share.toFixed(3), by: FOUND }));
  } catch {}
  if (ride.active) pace.load(steps(), { share, rate: rate() });
}
function usePicture({ share, lean, fast }) {
  picture.slim = paper !== view;
  picture.share = share;
  if (far) askScreen(fast);
  ride.shiny = !lean; // what is mirrored goes before the picture gets soft
  ride.quick = fast;
}
// the garage has a glow, a shade and a mirror on top: not quite as many pixels
const studioShare = () => ladder({ width: stageEl.clientWidth, height: stageEl.clientHeight, dpr: devicePixelRatio || 1, small, sharp: settings.sharp })[0] * (small && settings.sharp === 'auto' ? 0.84 : 1);
function applySettings(names) {
  const has = (...list) => list.some((k) => names.has(k));
  if (has('edges')) {
    picture.edges = settings.edges;
    composer.renderTarget2.samples = settings.edges;
    composer.renderTarget2.dispose();
  }
  picture.crisp = settings.crisp;
  picture.glow = settings.glow ? 0.45 : 0;
  if (has('shadow')) {
    const { shadow } = lights.key;
    shadow.mapSize.setScalar(shadows());
    shadow.map?.dispose();
    shadow.map = null;
    shape = NaN;
  }
  if (has('volume', 'engine', 'wind', 'others')) engine.level({ volume: settings.volume, engine: settings.engine, wind: settings.wind, others: settings.others });
  const panel = $('#ride');
  panel.style.setProperty('--hand', settings.size);
  panel.style.setProperty('--clear', settings.clear);
  panel.dataset.steer = settings.steer;
  panel.dataset.gas = settings.gas;
  panel.toggleAttribute('data-swap', settings.swap);
  panel.toggleAttribute('data-no-map', !settings.map);
  if (!settings.count) $('#ride-fps').textContent = '';
  if (has('fps', 'sharp', 'hold')) {
    if (has('fps')) tired = false; // 120 may be tried again
    if (ride.active) pace.load(steps(), { share: has('sharp') ? 1 : pace.share, rate: rate() });
    else if (!ride.loading) {
      picture.share = studioShare();
      sizeStudio();
    }
    // the canvas can be handed over only before the first picture
    if (has('fps') && wantsQuick() && !far && !beat.native && !beat.twice && canHandOver()) {
      if (ride.active) say('จะวาด 120 เฟรมเมื่อเปิดเกมครั้งหน้า');
      else {
        say('กำลังเปิดใหม่ให้วาดได้ 120 เฟรม', true);
        setTimeout(() => location.reload(), 1200);
      }
    }
  }
}
onSet(applySettings);
let screenQuick = false;
function askScreen(on) { // the iPhone app keeps the screen itself at 120
  if (on !== screenQuick) phoneApp?.quick?.((screenQuick = on));
}

paper.addEventListener('webglcontextlost', () => engine.ctx?.suspend());

// ---- a video of the replay: the picture gets the size of the video meanwhile
// and every pixel of it, whatever the ride can afford
function sizeTo(w, h) {
  if (far) {
    far.keep = true;
    stageEl.append(far.sheet);
  }
  picture.pair = picture.slim = false;
  picture.share = 1;
  picture.size(w, h, 1);
  camera.aspect = w / h;
}
clip = new ClipPanel({
  ride, engine, canvas: far?.sheet ?? paper, app: phoneApp, picky: !!window.claude,
  save: (file, tell) => offer(file.name, file, tell),
  stage: {
    draw: renderFrame,
    ears: (take) => placeEars(ride.view === 'rider', take),
    size(w, h) {
      if (w) sizeTo(w, h);
      else {
        if (far) {
          far.keep = false;
          far.sheet.remove();
        }
        picture.slim = paper !== view && ride.active;
        picture.share = pace.share;
        resize();
      }
    },
    // having trouble to keep up as it is
    light: () => pace.share < 0.36,
  },
});
ride.bar.clip = clip;
picture.before = (_, eye, size) => ride.reflect(eye, size);

// ---------------------------------------------------------------- loop
// Some phones now and then hand over a canvas that stays empty whatever is drawn
// on it, and report no error (one start in three on a simulated Android 14). The
// background fills every pixel, so an empty one tells; a canvas of another size
// puts it right.
let sinceResize = 0; // frames
let emptied = 0;
const pixel = new Uint8Array(4);
function lookForEmpty() { // straight after drawing
  if (far) return;
  sinceResize++;
  if (sinceResize !== 1 && (ride.active || (sinceResize !== 10 && sinceResize !== 50))) return;
  const gl = renderer.getContext();
  if (emptied > 4 || gl.isContextLost()) return;
  renderer.setRenderTarget(null);
  gl.readPixels(0, picture.pair && !picture.low ? picture.own[1] : 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  if (pixel[0] || pixel[1] || pixel[2] || pixel[3]) return;
  emptied++;
  console.warn('the canvas stayed empty: asking for another');
  paper.width++;
  renderer.state.reset();
  picture.sized = false;
  resize();
}
// the garage has its glow, its shade and its mirror on top: fewer pixels do there
function sizeStudio() {
  const [w, h] = picture.pixels;
  composer.setSize(w, h);
  dropDepth(renderer, composer.renderTarget2);
  picture.flat.setSize(w, h);
  if (quality > 1) gtao.setSize(Math.round(w * 0.75), Math.round(h * 0.75));
  else for (const t of [composer.renderTarget1, gtao]) t.setSize(4, 4); // not used
}
// the ride needs none of these, and a phone has better use for the memory
function giveBack() {
  for (const t of [composer, picture.flat, gtao]) t.setSize(4, 4);
}
function resize() {
  const w = stageEl.clientWidth;
  const h = stageEl.clientHeight;
  picture.size(w, h, devicePixelRatio || 1);
  if (!ride || !(ride.active || ride.loading)) sizeStudio();
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  sinceResize = 0;
  if (ride && (ride.active || ride.loading)) return;
  camera.fov = w / h < 0.8 ? 40 : w / h < 1.2 ? 34 : 30;
  measureFree();
  applyViewOffset();
  if (currentView) goTo(currentView, true);
  else if (shots.on) shots.measure();
}
applySettings(new Set(['edges', 'volume', 'engine', 'wind', 'others']));
picture.share = studioShare();
new ResizeObserver(() => {
  if (clip?.filming) return; // put right afterwards
  if (ride && ride.active) pace.load(steps()); // turned on its side: other steps
  resize();
}).observe(stageEl);
// the figures end above the dock, however tall its page is
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--dock', `${e.target.offsetHeight}px`)).observe($('.dock'));
resize();
controls.addEventListener('start', () => (currentView = null));

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clock = new THREE.Clock();
let frames = 0;
let slowFrames = 0;
let checked = 0;
let lastQualityCheck = 0;
let shown = 0; // when the frame rate was last written out
let work = 0; // ms the page itself is busy with a picture
if (far) far.beats((t) => beat.call(t));
else renderer.setAnimationLoop((t) => beat.call(t));
// The canvas has room for two pictures only as long as both are drawn. Changed
// before drawing: what it held is gone then.
function pairUp(on) {
  if (picture.pair === on) return;
  picture.pair = on;
  picture.size(...picture.box);
  sinceResize = 0;
}
function frame(t, low) {
  pairUp(low !== undefined && ride.active && !clip.filming);
  picture.low = low ?? null;
  const raw = clock.getDelta();
  const even = beat.even(t); // steadier than when each one happened to be drawn
  const dt = Math.min(0.05, raw);
  const now = performance.now();
  if (ride.loading || building) {
    engine.update(dt);
    return;
  }
  if (trying) return;
  if (clip.filming) {
    clip.maker.step();
    clip.tell();
    engine.update(dt);
    return;
  }
  if (ride.active) {
    clip.tell();
    if (clip.maker.state === 'getting ready') return; // all it has for trying what works here
    ride.update(even > 0 && even < 0.1 ? even : raw);
    engine.update(dt);
    if (engine.master) placeEars(ride.view === 'rider');
    renderFrame();
    lookForEmpty();
    work += (performance.now() - now - work) * 0.05;
    pace.best = beat.best;
    pace.frame(raw);
    if (now - shown > 1000) {
      shown = now;
      if (rate() !== pace.rate) pace.load(steps(), { rate: rate() }); // the screen turned out to be quicker
      askScreen(pace.fast || picture.pair);
      if (picture.pair || far) lookAtGlass().then(noteSecond);
      else noteSecond();
      if (settings.count) $('#ride-fps').textContent = figuresLine();
    }
    return;
  }
  if (tween) {
    const t = Math.min(1, (now - tween.start) / tween.dur);
    const k = ease(t);
    controls.target.lerpVectors(tween.t0, tween.t1, k);
    // round the bike, not through it
    const [a, b] = [[tween.p0, tween.t0], [tween.p1, tween.t1]].map(([p, q]) => new THREE.Spherical().setFromVector3(p.clone().sub(q)));
    if (Math.abs(b.theta - a.theta) > Math.PI) b.theta += b.theta < a.theta ? 2 * Math.PI : -2 * Math.PI;
    const mix = (key) => a[key] + (b[key] - a[key]) * k;
    camera.position.setFromSphericalCoords(mix('radius'), mix('phi'), mix('theta')).add(controls.target);
    if (t >= 1) tween = null;
  }
  if (hall < 1) lampsOn((now - hallFrom) / 1900);
  if (page === 'home') {
    shots.update(raw < 1 ? raw : 0);
    home.update(dt);
  }
  applyViewOffset(dt);
  // exploded view animation
  if (explodeK !== explodeTarget) {
    const step = dt / (reducedMotion ? 0.01 : 1.1);
    explodeK = explodeTarget > explodeK ? Math.min(explodeTarget, explodeK + step) : Math.max(explodeTarget, explodeK - step);
    applyExplode(explodeK);
  }
  // engine: rpm, gauge, idle shake
  const rpm = engine.update(dt);
  if (engine.master && rpm > 0) placeEars(false);
  if (M.gauge) M.gauge.set({ rpm, on: ignition || rpm > 200 });
  if (rpmEl) rpmEl.textContent = ignition || rpm > 200 ? `${Math.round(rpm / 10) * 10} rpm` : 'ดับเครื่อง';
  if (rpm > 200 && !reducedMotion) {
    const a = 0.00045 + rpm * 0.00000004;
    bike.position.y = Math.sin(now * 0.12) * a;
    bike.position.z = Math.sin(now * 0.091) * a * 0.6;
  } else bike.position.set(0, 0, 0);

  controls.update();
  updateHotspots();
  renderFrame();
  lookForEmpty();
  labelRenderer.render(scene, camera);

  if (!shadeNooks(raw, now)) lighter(dt, now);
}
// the lamps come on when the page opens, the bike's own the last
function lampsOn(k) {
  hall = Math.min(1, k);
  if (hall > 0.8 && !lightsOn) setLights(true);
  if (garage.group.parent) applyTheme();
}
function shareStudio(share) {
  picture.share = share;
  sizeStudio();
}
// adaptive quality in the studio: step down when frames are consistently slow
function lighter(dt, now) {
  frames++;
  if (frames <= 40) return;
  checked++;
  if (dt > 0.034) slowFrames++;
  if (now - lastQualityCheck > 2000) {
    if (slowFrames > 30 && picture.share > 0.5) shareStudio(picture.share * 0.85);
    else if (slowFrames > 30 && quality > 0) {
      quality--;
      applyQuality();
    } else if (slowFrames > 30 && picture.share > 0.26) shareStudio(picture.share * 0.85);
    slowFrames = checked = 0;
    lastQualityCheck = now;
  }
}
setLights(reducedMotion);
if (reducedMotion) setLights(true);
hallFrom = performance.now();
shots.start();
root.classList.add('ready');
setUpApp({ say, busy: () => ride.active || ride.loading });

// ---------------------------------------------------------------- settings
const setPage = new SettingsPage({
  touch: hasTouch,
  riding: () => ride.active,
  quickScreen,
  tired: () => tired && why,
  trial: {
    by: FOUND,
    can: () => !ride.race?.friends && !ride.show && !ride.loading,
    last: () => lastTry(FOUND),
    rates: () => (quickScreen || beat.native ? [120, 60] : [60]),
    run: measure,
    choose: chooseFor,
  },
  lastRide() {
    const r = (ride.active && record.sum(picture.own)) || lastRide(FOUND);
    return r && rideLines(r, far ? `การ์ดจอ (${phoneApp.by ?? 'Metal'})` : undefined);
  },
  app: phoneApp?.drawBy && { own: !!far, by: phoneApp.by ?? 'Metal', why: phoneApp.why, change: () => phoneApp.drawBy(far ? 'web' : 'app') },
  game: ride.options(),
  opened(on) {
    root.classList.toggle('settings-open', on);
    ride.rest(on);
  },
  now() {
    const [w, h] = picture.pixels;
    const n = (x) => x.toLocaleString('en-US');
    return `ตอนนี้วาด ${n(w)} × ${n(h)} จุด (${Math.round(picture.share * 100)}% ของจอ)${ride.active && pace.fps ? ` · ${Math.round(pace.fps)} เฟรม/วินาที` : ''}`;
  },
});
$('#open-settings').addEventListener('click', () => setPage.open());
$('#ride-settings').addEventListener('click', () => setPage.open());
// the phone's back button: true when there was something here to close
if (phoneApp) {
  window.zx6rBack = () => {
    if (setPage.close() || ride.loading || clip.back()) return true;
    if (ride.show) {
      ride.unwatch();
      return true;
    }
    if (ride.active) {
      ride.leave();
      return true;
    }
    const card = $('#hot-close');
    if (card?.offsetParent) {
      card.click();
      return true;
    }
    if (page !== 'home') {
      openPage('home');
      return true;
    }
    return false;
  };
}
Object.defineProperty(window, '__bike', { get: () => bike, configurable: true });
window.__viewer = { renderFrame, settingsPage: setPage, composer, gtao, bloom, renderer, picture, settings, set, setQuality: (q) => ((quality = q), applyQuality(), sizeStudio()), goTo, setHotspots, openHot, explode: (k) => ((explodeTarget = k), (explodeK = k), applyExplode(k)), engine, ride, clip, setRider, get kit() { return kit; }, fitKit, get kind() { return kind.id; }, choose: (id) => chooseBike(id), get online() { return online; }, get pace() { return pace; }, beat, paper, far, garage, home, shots, get nooks() { return nooks; }, showNooks, openPage, scene, camera, controls, floor, lampsOn,
  free: () => [free.left, free.top, free.right, free.bottom],
  // where the bike is on the screen
  fitted() {
    if (tween) {
      camera.position.copy(tween.p1);
      controls.target.copy(tween.t1);
      tween = null;
    }
    if (shots.on) shots.place();
    controls.update();
    applyViewOffset();
    camera.updateMatrixWorld();
    const [W, H] = [stageEl.clientWidth, stageEl.clientHeight];
    const p = sil.map((q) => q.clone().project(camera)).map((q) => [(q.x + 1) * W / 2, (1 - q.y) * H / 2]);
    return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
  },
};
