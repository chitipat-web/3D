// The bikes of friends in an online race: solid, in their own colours and with
// their own accessories, and a rider on each. Up to five of them have to be
// drawn on a phone next to the real one, so each is a handful of meshes made
// from the full model once, on the way into the race: all paint, metal and
// lettering in one picture and one material, in three grades of detail.
import * as THREE from 'three';
import { MeshoptSimplifier as Mo } from './vendor/meshopt_simplifier.js';
import { RA, FA, R_FRONT, R_REAR, withLayout } from './layout.js';
import { ROAD_HALF } from './ride-physics.js';
import { placeOn } from './ghost-path.js';
import { falling, seated } from './net-move.js';
import { BONES, bodyPose, newBody, solvePose } from './rider-pose.js';
import { Tumble } from './rider-fall.js';
import { SUN, grounded, outdoors } from './ride-air.js';
import { edit } from './ride-mesh.js';
import { nookish } from './nooks.js';
import { empty, scrap } from './scrap.js';
import { once } from './ride-lean.js';
import { bikeOf } from './bikes.js';
import { CAR_WHEELS } from './car-rig.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CROWN = { f: 0.0664, r: 0.104 }; // radius of each tyre's crown
// beside: metres between two that are level; close: from how far ahead or behind
// on they make room; half: of the picture of its shadow; mid: its middle, and tag:
// where the name is, above the road, m
const SIZES = {
  bike: { beside: 1.35, close: [1.9, 5], half: 1.45, mid: 0.62, tag: 1.62 },
  car: { beside: 2.35, close: [5.2, 10], half: 2.95, mid: 0.42, tag: 1.3 },
};
// how a motorcycle lies on its side, when the real one is a car: see Ride#beds
const BED = [0, 0, 0, 0.006, 0.026, 0.048, 0.07, 0.092, 0.114, 0.136, 0.16, 0.191, 0.231, 0.275];
const FINE = 0.0032; // metres the near one may differ from the real surface
const FAR = [13, 42]; // metres away from which the coarser ones will do
const GLASS = /^(ScreenGlass|TallScreen)$/;
const RED = /TailLightLED/; // seen through a lens that is left out
// flat pictures lying on a panel, and the paint under them
const ON = { TankLogo: 'tank', TailMark: 'decalTail', SeatLogo: 'tank' };
const LEAVE = /Logo|Tape|Label|Lens|Facets|GaugeNeedle|RiderVisorSeal/;
const EDGE = 1024; // width of the picture
// what is painted on the racing car, by its material: how wide each is in there
const ART = { tub: 1000, cover: 1000, endplate: 170, wingFlap: 320, rearFlap: 320, rearMain: 300, rearEndplate: 150, wallFront: 190, wallRear: 190, helmet: 220, suit: 160 };

// ---------------------------------------------------------------- the picture
// All the pictures that are on a bike or its rider, side by side in one. Each
// gets only the part of it that is used, turned round and repeated as before.
class Sheet {
  constructor() {
    this.cells = new Map(); // texture -> { box: what is used of it, width, under }
  }

  use(texture, uv, width, under) {
    let c = this.cells.get(texture);
    if (!c) this.cells.set(texture, (c = { box: [9, 9, -9, -9], width, under }));
    const wrap = texture.wrapS === THREE.RepeatWrapping;
    for (let i = 0; i < uv.length; i += 2) {
      const [u, v] = [wrap ? uv[i] : clamp(uv[i], 0, 1), clamp(uv[i + 1], 0, 1)];
      c.box = [Math.min(c.box[0], u), Math.min(c.box[1], v), Math.max(c.box[2], u), Math.max(c.box[3], v)];
    }
  }

  // Shelves from the top; the first corner is plain white, for all that has no picture.
  paint() {
    const PAD = 3;
    let [x, y, row] = [12, 0, 12];
    const list = [...this.cells].map(([t, c]) => {
      const { width: w, height: h } = t.image;
      const [u0, v0, u1, v1] = c.box;
      const wide = Math.min(EDGE - 2 * PAD, Math.round(c.width * (u1 - u0)));
      return [t, c, wide, Math.max(4, Math.round((wide * (v1 - v0) * h) / ((u1 - u0) * w)))];
    }).sort((a, b) => b[3] - a[3]);
    for (const q of list) {
      const [, c, wide, high] = q;
      if (x + wide + 2 * PAD > EDGE) [x, y, row] = [0, y + row, 0];
      c.at = [x + PAD, y + PAD, wide, high];
      x += wide + 2 * PAD;
      row = Math.max(row, high + 2 * PAD);
    }
    const canvas = document.createElement('canvas');
    canvas.width = EDGE;
    canvas.height = Math.max(16, Math.ceil((y + row) / 4) * 4);
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, EDGE, canvas.height);
    for (const [t, c] of list) {
      const { width: w, height: h } = t.image;
      const [u0, v0, u1, v1] = c.box;
      const [cx, cy, cw, ch] = c.at;
      g.save();
      g.beginPath();
      g.rect(cx - PAD, cy - PAD, cw + 2 * PAD, ch + 2 * PAD);
      g.clip();
      if (c.under) {
        g.fillStyle = c.under;
        g.fillRect(cx - PAD, cy - PAD, cw + 2 * PAD, ch + 2 * PAD);
      }
      // pictures count from the bottom, canvases from the top
      const top = t.flipY ? 1 - v1 : v0;
      // once a little larger underneath: what lies past the edge is like the edge, not white
      for (const more of c.under ? [0] : [PAD, 0]) {
        const [kx, ky] = [(cw + 2 * more) / (u1 - u0), (ch + 2 * more) / (v1 - v0)];
        for (let k = Math.floor(u0); k < u1; k++) g.drawImage(t.image, 0, 0, w, h, cx - more + (k - u0) * kx, cy - more - top * ky, kx, ky);
      }
      g.restore();
    }
    this.height = canvas.height;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  // where a corner's picture is now, into out[i]
  put(texture, uv, out, at) {
    const c = this.cells.get(texture);
    const wrap = texture.wrapS === THREE.RepeatWrapping;
    const [u0, v0, u1, v1] = c.box;
    const [cx, cy, cw, ch] = c.at;
    for (let i = 0; i < uv.length; i += 2) {
      const u = ((wrap ? uv[i] : clamp(uv[i], 0, 1)) - u0) / (u1 - u0);
      const v = (clamp(uv[i + 1], 0, 1) - v0) / (v1 - v0);
      out[at + i] = (cx + u * cw) / EDGE;
      out[at + i + 1] = 1 - (cy + (texture.flipY ? 1 - v : v) * ch) / this.height;
    }
  }
}

// the colour of a small repeating pattern, seen from afar
const tones = new WeakMap();
function tone(texture) {
  if (!tones.has(texture)) {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    const { width: w, height: h } = texture.image;
    // step by step, or most of a large picture would be left out
    let [from, sw, sh] = [texture.image, w, h];
    while (sw > 32 || sh > 32) {
      const half = document.createElement('canvas');
      half.width = Math.max(8, sw >> 1);
      half.height = Math.max(8, sh >> 1);
      half.getContext('2d').drawImage(from, 0, 0, half.width, half.height);
      if (from !== texture.image) empty(from);
      [from, sw, sh] = [half, half.width, half.height];
    }
    g.drawImage(from, 0, 0, 8, 8);
    if (from !== texture.image) empty(from);
    const d = g.getImageData(0, 0, 8, 8).data;
    empty(c);
    const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 255 / 64;
    tones.set(texture, new THREE.Color().setRGB(...s, THREE.SRGBColorSpace));
  }
  return tones.get(texture);
}

// ---------------------------------------------------------------- the material
// Everything in the corners: colour, and roughness, metalness, lacquer, light.
// Light up to a half shines all the time; above, it is a brake light.
function coat(map, brake) {
  const m = new THREE.MeshPhysicalMaterial({ name: 'rival', map, vertexColors: true, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.07 });
  edit(m, 'rival', (h) => {
    h.uniforms.brake = brake;
    h.vertexShader = `attribute vec4 surf;\nvarying vec4 vSurf;\n${h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;')}`;
    h.fragmentShader = `uniform float brake;\nvarying vec4 vSurf;\n${h.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * ( vSurf.w > 0.51 ? brake : vSurf.w * 14.0 );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vSurf.z;')}`;
  });
  return nookish(grounded(outdoors(m)));
}
const glassy = () => outdoors(new THREE.MeshStandardMaterial({ name: 'rivalGlass', color: '#20262a', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.34, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }));

// ---------------------------------------------------------------- the shapes
const nm = new THREE.Matrix3();
const p3 = v3(0, 0, 0);

// fewer triangles still, within `error` metres
function reduce(g, error) {
  if (!Mo.supported || g.index.length < 60) return g;
  const n = g.position.length / 3;
  // a unit of these counts as a shift of the surface by so many metres
  const extra = [[g.normal, 3, 0.006], [g.uv, 2, 0.3], [g.color, 3, 0.03]].filter(([a]) => a);
  const wide = extra.reduce((s, [, k]) => s + k, 0);
  const attr = new Float32Array(n * wide);
  let at = 0;
  for (const [a, k] of extra) {
    for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) attr[i * wide + at + q] = a[i * k + q];
    at += k;
  }
  const [index] = Mo.simplifyWithAttributes(g.index, g.position, 3, attr, wide, extra.flatMap(([, k, by]) => Array(k).fill(by)), null, 0, error, ['ErrorAbsolute', 'Prune', 'Permissive']);
  return { ...g, index };
}

// Parts that move together as one mesh. parts: [{ g, matrix, look, bone }]
function weldAll(parts, sheet, skinned) {
  const maps = parts.map(({ g }) => {
    const map = new Int32Array(g.position.length / 3).fill(-1);
    let n = 0;
    for (const i of g.index) if (map[i] < 0) map[i] = n++;
    return [map, n];
  });
  const N = maps.reduce((s, [, n]) => s + n, 0);
  const I = parts.reduce((s, { g }) => s + g.index.length, 0);
  const [pos, nor, uv, col] = [new Float32Array(N * 3), new Int8Array(N * 4), new Float32Array(N * 2), new Uint16Array(N * 4)];
  const [surf, nook] = [new Uint8Array(N * 4), new Int8Array(N * 4)];
  const [si, sw] = skinned ? [new Uint8Array(N * 4), new Float32Array(N * 4)] : [];
  const index = new (N < 65536 ? Uint16Array : Uint32Array)(I);
  let [v, q] = [0, 0];
  parts.forEach(({ g, matrix, look, bone }, at) => {
    const [map, n] = maps[at];
    nm.getNormalMatrix(matrix);
    let place = null;
    if (look.map) sheet.put(look.map, g.uv, (place = new Float32Array(g.uv.length)), 0);
    for (let i = 0; i < map.length; i++) {
      const j = v + map[i];
      if (map[i] < 0) continue;
      p3.fromArray(g.position, i * 3).applyMatrix4(matrix).toArray(pos, j * 3);
      p3.fromArray(g.normal, i * 3).applyMatrix3(nm).normalize().multiplyScalar(127).round().toArray(nor, j * 4);
      if (g.nook) {
        p3.fromArray(g.nook, i * 4).applyMatrix3(nm).round().toArray(nook, j * 4);
        nook[j * 4 + 3] = g.nook[i * 4 + 3];
      }
      if (place) uv.set([place[i * 2], place[i * 2 + 1]], j * 2);
      else uv.set([5 / EDGE, 1 - 5 / sheet.height], j * 2);
      const c = look.color;
      for (const [k, x] of [c.r, c.g, c.b].entries()) col[j * 4 + k] = clamp(x * (g.color ? g.color[i * 3 + k] : 1), 0, 1) * 65535;
      col[j * 4 + 3] = 65535;
      surf.set(look.surf, j * 4);
      if (skinned) {
        if (bone >= 0) {
          si[j * 4] = bone;
          sw[j * 4] = 1;
        } else for (let k = 0; k < 4; k++) [si[j * 4 + k], sw[j * 4 + k]] = [g.skinIndex[i * 4 + k], g.skinWeight[i * 4 + k]];
      }
    }
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < g.index.length; i += 3) {
      index[q++] = v + map[g.index[i]];
      index[q++] = v + map[g.index[i + (flip ? 2 : 1)]];
      index[q++] = v + map[g.index[i + (flip ? 1 : 2)]];
    }
    v += n;
  });
  const out = new THREE.BufferGeometry();
  const set = (name, a, size, unit = false) => out.setAttribute(name, new THREE.BufferAttribute(a, size, unit));
  set('position', pos, 3);
  set('normal', nor, 4, true);
  set('uv', uv, 2);
  set('color', col, 4, true);
  set('surf', surf, 4, true);
  set('nook', nook, 4, true);
  if (skinned) {
    set('skinIndex', si, 4);
    set('skinWeight', sw, 4);
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return grades(out);
}

// The same corners in fewer triangles, for further away.
function grades(g) {
  const all = [g];
  const { array } = g.index;
  if (Mo.supported) {
    const pos = g.attributes.position.array;
    const n = pos.length / 3;
    const { normal, color, uv } = g.attributes;
    const attr = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        attr[i * 8 + k] = normal.array[i * 4 + k] / 127;
        attr[i * 8 + 3 + k] = color.array[i * 4 + k] / 65535;
      }
      attr[i * 8 + 6] = uv.array[i * 2];
      attr[i * 8 + 7] = uv.array[i * 2 + 1];
    }
    const full = Uint32Array.from(array);
    const third = (k) => Math.floor((full.length * k) / 3) * 3;
    // The picture counts as well: the whole of it is about a metre wide, and between
    // two pieces of it there is a jump, across which it would be torn.
    const fewer = (from, share, error, turn, tone) => Mo.simplifyWithAttributes(from, pos, 3, attr, 8, [turn, turn, turn, tone, tone, tone, 0.6, 0.6], null, Math.min(from.length, third(share)), error, ['ErrorAbsolute', 'Prune', 'Permissive'])[0];
    const mid = fewer(full, 0.12, 0.02, 0.004, 0.03);
    const low = fewer(mid, 0.05, 0.09, 0.004, 0.06);
    for (const ix of [mid, low.length ? low : mid]) {
      const q = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a);
      q.setIndex(new THREE.BufferAttribute(array.constructor.from(ix), 1));
      all.push(q);
    }
  } else all.push(g, g);
  return all;
}

// What a material looks like once its details are gone.
function lookOf(m, name, M) {
  const coated = m.clearcoat > 0.3 ? 1 : 0;
  let light = 0;
  if (RED.test(name)) light = 1;
  else if (m.emissive?.getHex() && m.emissiveIntensity > 0.5 && !m.map) light = 0.4;
  const color = m.color ? m.color.clone() : new THREE.Color(1, 1, 1);
  if (light) color.copy(m.emissive);
  return { color, map: null, surf: [clamp(m.roughness ?? 0.6, 0.12, 1), m.metalness ?? 0, coated, light].map((x) => Math.round(x * 255)), M };
}

// ---------------------------------------------------------------- one model
// A bike as it stands there now, and its rider: what several friends with the
// same look can share. bike: at rest in the ride rig; light: the LightBike,
// which has thinned most of its parts already.
export function modelOf({ bike, rider, light }) {
  const M = bike.userData.materials;
  const { car } = bikeOf(bike.userData.bike);
  const wheels = (car ? CAR_WHEELS : ['FrontWheel', 'RearWheel']).map((n) => bike.getObjectByName(n));
  bike.updateWorldMatrix(true, true);
  const home = bike.matrixWorld.clone().invert();
  const names = car ? ['Body', ...CAR_WHEELS] : ['Body', 'Front', 'Rear'];
  const inv = [home, ...wheels.map((w) => w.matrixWorld.clone().invert())];
  const sheet = new Sheet();
  const cloth = new Sheet();
  const parts = names.map(() => []);
  const suit = [];
  const glass = [];
  const add = (o, frame, inside) => {
    const { geometry } = o;
    if (!geometry.attributes.position?.count) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (geometry.boundingSphere.radius < 0.007) return;
    const mats = [o.material].flat();
    for (const group of Array.isArray(o.material) ? geometry.groups : [null]) {
      const m = mats[group ? group.materialIndex : 0];
      const under = Object.entries(ON).find(([k]) => o.name.startsWith(k));
      const screen = GLASS.test(o.name);
      if (!m.visible || (LEAVE.test(o.name) && !under && !RED.test(o.name)) || (m.transparent && !under && !screen && !RED.test(o.name)) || m.type === 'MeshBasicMaterial') continue;
      const map = m.map?.image?.width ? m.map : null;
      const { ppm } = map?.userData ?? {}; // artwork drawn to scale
      const own = map && !!(under || inside || ppm || /^decal|^number/.test(m.name) || m === M.decalSide || m === M.decalSideL || m === M.decalLower || m === M.decalLowerL || m === M.plate || o.name.includes('Number') || (car && ART[m.name]));
      const want = [...(own ? ['uv'] : []), ...(m.vertexColors ? ['color'] : []), ...(o.isSkinnedMesh ? ['skinIndex', 'skinWeight'] : [])];
      const got = light.lighter(geometry, group, want);
      if (!got.index.length) continue;
      const matrix = new THREE.Matrix4();
      let bone = -1;
      if (!inside) matrix.multiplyMatrices(inv[frame], o.matrixWorld);
      else if (!o.isSkinnedMesh) {
        o.updateMatrix();
        bone = Math.max(0, rider.bones.indexOf(o.parent));
        matrix.copy(rider.skeleton.boneInverses[bone]).invert().multiply(o.matrix);
      }
      const look = lookOf(m, o.name, M);
      if (own) {
        look.map = map;
        look.color.set(0xffffff);
        const host = under && M[under[1]];
        if (host) look.surf = lookOf(host, '', M).surf;
        (inside ? cloth : sheet).use(map, got.uv, car ? ART[m.name] || 200 : inside ? { 512: 236, 768: 380, 1536: 560 }[map.image.width] || 640 : under ? 420 : ppm ? (map.image.width / ppm) * 520 : map.image.width > 2000 ? 1500 : 200, host ? `#${host.color.getHexString()}` : null);
      } else if (map) look.color.multiply(tone(map));
      if (screen) glass.push({ g: reduce(got, FINE), matrix, look });
      else (inside ? suit : parts[frame]).push({ g: reduce(got, inside ? FINE * 0.8 : FINE), matrix, look, bone });
    }
  };
  const walk = (o, frame, inside) => {
    if (!o.visible && o !== rider.group && !o.userData.off) return;
    if (o.userData.off) return;
    const w = wheels.indexOf(o);
    if (w >= 0) frame = w + 1;
    inside ||= o === rider.group;
    if (o.isMesh && !light.meshes.includes(o)) add(o, frame, inside);
    for (const c of o.children) walk(c, frame, inside);
  };
  walk(bike, 0, false);
  const model = { kind: bike.userData.bike, car: !!car, map: sheet.paint(), cloth: car ? null : cloth.paint(), users: 0 };
  names.forEach((n, i) => (model[n] = weldAll(parts[i], sheet, false)));
  model.wheels = names.slice(1);
  if (car) {
    model.places = wheels.map((w) => new THREE.Vector3().setFromMatrixPosition(w.matrixWorld).applyMatrix4(home));
    model.Glass = glass.length ? weldAll(glass, sheet, false) : null;
    return model;
  }
  model.Rider = weldAll(suit, cloth, true);
  model.Glass = glass.length ? weldAll(glass, sheet, false) : null;
  model.inverses = rider.skeleton.boneInverses.map((m) => m.clone());
  model.rest = BONES.map((n) => rider.rest.F[n].clone());
  return model;
}

// One user less; without any it is thrown away.
export function drop(model) {
  if (--model.users > 0) return;
  for (const n of ['Body', ...model.wheels, 'Rider', 'Glass']) model[n]?.forEach((g) => g.dispose());
  scrap(model.map);
  if (model.cloth) scrap(model.cloth);
}

// ---------------------------------------------------------------- a name
function label(name, color) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = 'italic 700 40px Kanit, "IBM Plex Sans Thai", sans-serif';
  g.font = font;
  const w = Math.min(420, Math.ceil(g.measureText(name).width));
  c.width = w + 56;
  c.height = 64;
  g.font = font;
  g.fillStyle = 'rgba(8, 11, 9, 0.72)';
  g.beginPath();
  g.moveTo(16, 4);
  g.lineTo(c.width - 2, 4);
  g.lineTo(c.width - 16, 60);
  g.lineTo(2, 60);
  g.fill();
  g.fillStyle = color;
  g.fillRect(10, 54, c.width - 26, 6);
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.fillText(name, 26, 31, w);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  s.renderOrder = 20;
  s.center.set(0.5, 0);
  s.userData.wide = c.width / c.height;
  return s;
}

// ---------------------------------------------------------------- one friend
export class Rival {
  constructor(track, model, { id, name, color }) {
    Object.assign(this, { track, model, id, name, color, car: model.car, size: SIZES[model.car ? 'car' : 'bike'] });
    model.users++;
    this.brake = { value: 3 };
    this.mats = [coat(model.map, this.brake), model.cloth && coat(model.cloth, this.brake), glassy()];
    this.group = new THREE.Group();
    this.group.name = 'Rival';
    this.group.visible = false;
    this.tip = new THREE.Group();
    this.roll = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.tip);
    this.tip.add(this.roll);
    this.roll.add(this.body);
    this.meshes = [];
    const put = (grade, mat, make = (g, m) => new THREE.Mesh(g, m)) => {
      const m = make(grade[0], mat);
      m.name = 'RivalPart';
      m.userData.grades = grade;
      this.meshes.push(m);
      this.body.add(m);
      return m;
    };
    put(model.Body, this.mats[0]);
    this.turn = model.wheels.map((n) => put(model[n], this.mats[0]));
    if (model.car) this.turn.forEach((w, i) => {
      w.position.copy(model.places[i]);
      w.rotation.order = 'YXZ'; // it rolls, and what rolls is steered
    });
    else withLayout(model.kind, () => {
      this.turn[0].position.copy(FA);
      this.turn[1].position.copy(RA);
    });
    if (model.Glass) put(model.Glass, this.mats[2]).renderOrder = 4;
    this.riderGroup = new THREE.Group();
    this.tag = label(name, color);
    this.group.add(this.tag);
    this.spin = 0;
    if (!model.car) this.#rider(put);
    this.restart();
  }

  // bones of its own; they and the skin move as one (see Tumble)
  #rider(put) {
    const { model } = this;
    this.bones = BONES.map((n, i) => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrix.copy(model.rest[i]);
      return b;
    });
    this.byName = Object.fromEntries(BONES.map((n, i) => [n, this.bones[i]]));
    this.riderGroup.add(...this.bones);
    this.skeleton = new THREE.Skeleton(this.bones, model.inverses);
    once(this.skeleton);
    const skin = put(model.Rider, this.mats[1], (g, m) => {
      const o = new THREE.SkinnedMesh(g, m);
      o.bind(this.skeleton, new THREE.Matrix4());
      o.frustumCulled = false;
      return o;
    });
    this.riderGroup.add(skin);
    this.body.add(this.riderGroup);
  }

  // somewhere else at once: nothing carries on from before
  restart() {
    this.sat = newBody();
    this.sat.foot = 0;
    this.beside = 0;
    this.near = false;
    this.side = 1;
    this.fresh = true;
    this.down = 0;
    this.up();
  }

  // back in the seat
  up() {
    if (!this.tumble) return;
    this.tumble = null;
    this.body.add(this.riderGroup);
    this.riderGroup.position.set(0, 0, 0);
  }

  // q: from Follow, or null while there is nothing to show; sim: the real
  // bike; world: { ground(x, z), fence(p, d), beds, scene, clock, calm }
  update(...all) {
    withLayout(this.model.kind, () => this.#update(...all)); // it may be another kind of bike than the real one
  }
  #update(q, sim, camera, dt, world) {
    this.group.visible = !!q;
    this.seen = !!q;
    if (!q) {
      if (!this.fresh) this.restart();
      this.riderGroup.visible = false;
      return;
    }
    const { track, group } = this;
    const p = placeOn(track, q.s, q.off);
    // two bikes in one place: this one is drawn a little to the side
    const len = track.length;
    const ds = q.s - sim.pos.s - Math.round((q.s - sim.pos.s) / len) * len;
    this.ds = ds;
    const { beside, close: [level, past] } = this.size;
    const close = sim.fall || falling(q) ? 0 : 1 - smoothstep(Math.abs(ds), level, past);
    const gap = q.off - sim.pos.off;
    if (close > 0 && !this.near) {
      this.side = Math.abs(gap) > 0.15 ? Math.sign(gap) : sim.pos.off > 0 ? -1 : 1;
      if (Math.abs(sim.pos.off + this.side * beside) > ROAD_HALF + 1) this.side *= -1;
    }
    this.near = close > 0;
    const push = close * Math.max(0, beside - this.side * gap) * this.side;
    this.beside += (push - this.beside) * (this.fresh ? 1 : 1 - Math.exp(-dt * 5));
    const off = q.off + this.beside;

    // what follows is how ride.js poses the real one
    const down = falling(q);
    if (down) this.down += dt;
    else this.down = 0;
    const [climb, cross] = [p.road.climb, p.road.bank];
    const heading = (yaw) => {
      const e = yaw - p.mid;
      return [Math.atan(climb * Math.cos(e) + cross * Math.sin(e)), Math.atan(cross * Math.cos(e) - climb * Math.sin(e))];
    };
    const yaw0 = p.mid + q.e;
    const yaw = yaw0 + q.turn;
    const about = this.car ? -0.15 : FA.x * (down ? Math.exp(-3 * this.down) : 1);
    const dx = about * (Math.cos(yaw0) - Math.cos(yaw));
    const dz = -about * (Math.sin(yaw0) - Math.sin(yaw));
    const along = dx * Math.cos(p.mid) - dz * Math.sin(p.mid);
    const aside = dx * Math.sin(p.mid) + dz * Math.cos(p.mid);
    const x = p.x + Math.sin(p.mid) * off;
    const z = p.z + Math.cos(p.mid) * off;
    group.position.set(x + dx, p.road.y + climb * along - cross * (aside + this.beside), z + dz);
    const [slope, bank] = heading(yaw);
    group.rotation.set(bank, yaw, slope, 'YZX');
    const tilt = q.lean - heading(yaw0)[1];
    const axle = q.tip > 0 ? RA : FA;
    this.tip.rotation.z = q.tip;
    this.tip.position.copy(axle).sub(p3.copy(axle).applyAxisAngle(v3(0, 0, 1), q.tip));
    const { roll, body } = this;
    roll.rotation.x = tilt;
    roll.position.z = this.car ? 0 : -0.085 * Math.sin(tilt);
    const bed = world.beds?.[tilt < 0 ? -1 : 1] ?? BED;
    const k = clamp((Math.abs(tilt) / Math.PI - 0.25) * 60, 0, 12.99);
    roll.position.y = down && !this.car ? Math.min(1, this.down * 4) * lerp(bed[Math.floor(k)], bed[Math.floor(k) + 1], k % 1) : 0;
    const up = this.car ? 0 : 1 / Math.max(0.62, Math.cos(tilt)) - 1;
    const yf = R_FRONT + CROWN.f * up - FA.y;
    const yr = R_REAR + CROWN.r * up - RA.y;
    const dive = this.car ? clamp(-q.a * 0.00016, -0.004, 0.006) : clamp(-q.a * 0.0022, -0.008, 0.02);
    body.rotation.z = (yf - yr) / (FA.x - RA.x) - dive;
    body.position.y = yr - RA.x * body.rotation.z - (this.car ? q.squat * 0.8 : 0);
    // as fast as looks like turning: at speed the spokes would seem to stand still
    const turning = Math.min(q.v / R_REAR, 27) * (down ? Math.max(0, 1 - this.down * 0.5) : 1);
    this.spin = (this.spin + turning * dt) % (Math.PI * 2);
    for (const w of this.turn) w.rotation.z = -this.spin;
    if (this.car) {
      const angle = clamp(Math.atan((FA.x - RA.x) * q.k) - q.turn, -0.36, 0.36);
      this.turn.forEach((w, i) => {
        if (i < 2) w.rotation.y = down ? 0 : -angle;
        w.position.y = this.model.places[i].y - body.position.y; // on the road, while the body sinks
      });
    }
    this.brake.value = q.brk > 0.05 ? 9 : 3; // as on the real one
    this.speed = q.v;

    const far = camera.position.distanceTo(group.position) * Math.tan((camera.fov * Math.PI) / 360) * 2.2; // as large as with the usual lens
    this.far = far;
    this.grade = this.fine !== false && far < FAR[0] * (this.grade === 0 ? 1.1 : 1) ? 0 : far < FAR[1] * (this.grade === 1 ? 1.1 : 1) ? 1 : 2;
    for (const m of this.meshes) m.geometry = m.userData.grades[this.grade];

    // the rider
    const on = seated(q) && !this.car;
    this.riderGroup.visible = on;
    if (on && down) {
      if (!this.tumble) {
        this.riderGroup.updateWorldMatrix(true, false);
        this.tumble = new Tumble({ group: this.riderGroup, byName: this.byName }, this.riderGroup.matrixWorld, { kind: 'front', side: q.side || 1 }, yaw0, q.v);
        world.scene.add(this.riderGroup);
      }
      if (dt > 0) this.tumble.update(Math.min(dt, 0.1), false, (at) => world.fence(at, 1.15), world.ground);
    } else {
      this.up();
      // far away it is enough now and then
      this.turnFor = ((this.turnFor || 0) + 1) % (this.grade === 2 ? 4 : 1);
      this.late = (this.late || 0) + dt;
      if (on && (!this.turnFor || this.fresh)) {
        if (this.fresh) for (let i = 0; i < 40; i++) this.#sit(q, bank, 1 / 25, world);
        this.#sit(q, bank, Math.min(this.late, 0.2), world);
        this.late = 0;
      }
    }
    this.fresh = false;

    // the name, never smaller than can be read, and gone from close by
    const { tag } = this;
    const high = clamp(far * 0.034, 0.16, 7);
    tag.scale.set(high * tag.userData.wide, high, 1);
    tag.position.y = down && !this.car ? 1 : this.size.tag + far * 0.012;
    tag.material.opacity = (0.35 + 0.65 * smoothstep(far, 3, 8)) * (1 - smoothstep(far, 330, 420));
    tag.visible = tag.material.opacity > 0.02 && !world.plain;
  }

  #sit(q, bank, dt, { calm, clock }) {
    const s = bodyPose(this.sat, { v: q.v, thr: q.thr, brk: q.brk, lean: q.lean, bank, kappa: q.k, squat: q.squat, steer: 0 }, dt, calm, clock + this.id);
    const { F } = solvePose(s, undefined, true);
    BONES.forEach((n, i) => this.bones[i].matrix.copy(F[n]));
  }

  dispose() {
    this.group.removeFromParent();
    this.riderGroup.removeFromParent();
    this.skeleton?.dispose();
    scrap(this.tag.material.map);
    this.tag.material.dispose();
    for (const m of this.mats) m?.dispose();
    drop(this.model);
  }
}

// ---------------------------------------------------------------- shadows
// The lamp's own shadow map is only as wide as the real bike. Each friend's
// outline is drawn small from where the sun is, and laid on the road.
const SIZE = 192;
export class Shadows {
  constructor(renderer, count) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    this.black = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, fog: false, toneMapped: false });
    this.group = new THREE.Group();
    this.sun = new THREE.Vector3();
    this.list = Array.from({ length: count }, () => {
      const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { map: { value: target.texture }, dark: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -14,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // soft, and softer towards the edges of the picture
        fragmentShader: `uniform sampler2D map; uniform float dark; varying vec2 vUv;
          void main(){
            float a = 0.0;
            for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) a += texture2D(map, vUv + vec2(float(x), float(y)) * 0.006, 0.6).a;
            vec2 e = smoothstep(vec2(0.0), vec2(0.06), vUv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - vUv);
            gl_FragColor = vec4(vec3(0.0), a / 9.0 * dark * e.x * e.y);
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      m.visible = false;
      this.group.add(m);
      return { target, mesh: m, of: null, wait: 0, new: true };
    });
  }

  // lit(x, z): how much sun gets there; ground(x, z): height of the road
  update(rivals, lit, ground) {
    const { renderer, scene, camera, black } = this;
    const near = rivals.filter((r) => r.seen && r.far < 60);
    const turned = this.sun.distanceToSquared(SUN) > 1e-6; // another light
    this.sun.copy(SUN);
    this.list.forEach((q, i) => {
      q.mesh.visible = i < near.length;
      if (turned || q.of !== near[i]) q.wait = 0;
      if (q.of !== near[i]) q.new = true;
      q.of = near[i];
    });
    if (!near.length) return;
    const before = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), auto: renderer.autoClear, shadows: renderer.shadowMap.autoUpdate };
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    near.forEach((r, i) => {
      const spot = this.list[i];
      const { target, mesh } = spot;
      const { position: o } = r.group;
      const { half } = r.size; // metres from the middle of that picture to its edge
      const mid = p3.copy(o).setY(o.y + r.size.mid);
      if (r.tumble) mid.lerp(r.tumble.pos, 0.3);
      const c = mid.clone();
      camera.position.copy(c).addScaledVector(SUN, 8);
      camera.up.set(0, 1, 0);
      camera.lookAt(c);
      camera.updateMatrixWorld();
      if (camera.right !== half) {
        Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
        camera.updateProjectionMatrix();
      }
      // where the edges of that picture meet the road
      const [R, U] = [0, 1].map((k) => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, k));
      const gx = (ground(o.x + 1, o.z) - ground(o.x - 1, o.z)) / 2;
      const gz = (ground(o.x, o.z + 1) - ground(o.x, o.z - 1)) / 2;
      const y = ground(o.x, o.z);
      const pos = mesh.geometry.attributes.position;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], n) => {
        const q = c.clone().addScaledVector(R, a * half).addScaledVector(U, b * half);
        // along the light down to the plane of the road
        const over = q.y - (y + gx * (q.x - o.x) + gz * (q.z - o.z));
        const t = over / (SUN.y - gx * SUN.x - gz * SUN.z);
        q.addScaledVector(SUN, -t);
        pos.setXYZ(n, q.x, q.y + 0.004, q.z);
      });
      pos.needsUpdate = true;
      mesh.material.uniforms.dark.value = 0.72 * lit(o.x, o.z) * (1 - smoothstep(r.far, 45, 60));
      // The outline goes with the bike, and is drawn anew now and then: never two
      // pictures running, not every time further off, and not while it stands.
      if (r.tumble) spot.wait = 0;
      if (spot.wait > 0) {
        if (r.speed > 0.3 || spot.wait > 1) spot.wait--;
        return;
      }
      spot.wait = (r.far < 25 ? 1 : 3) + (spot.new ? i % 2 : 0); // taking turns
      spot.new = false;
      // the coarse shapes will do
      const was = r.meshes.map((m) => [m.material, m.geometry]);
      r.group.updateWorldMatrix(false, true);
      if (r.tumble) r.riderGroup.updateWorldMatrix(false, true);
      const parts = r.meshes.filter((m) => m.material !== r.mats[2] && m.visible && (m.parent !== r.riderGroup || r.riderGroup.visible));
      for (const m of r.meshes) {
        m.material = black;
        m.geometry = m.userData.grades[Math.max(1, r.grade)];
      }
      scene.children = parts;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      scene.children = [];
      r.meshes.forEach((m, k) => ([m.material, m.geometry] = was[k]));
    });
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color, before.alpha);
    renderer.autoClear = before.auto;
    renderer.shadowMap.autoUpdate = before.shadows;
  }

  dispose() {
    this.group.removeFromParent();
    for (const { target, mesh } of this.list) {
      target.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.black.dispose();
  }
}

// Names that would lie on top of each other: the farther one goes above the nearer one.
const eye = new THREE.Vector3();
export function apart(bikes, camera, dt) {
  const kept = [];
  const seen = bikes.filter((b) => b.seen && b.tag.visible).sort((a, b) => a.far - b.far);
  for (const b of seen) {
    const { tag } = b;
    eye.copy(b.group.position);
    eye.y += tag.position.y;
    eye.applyMatrix4(camera.matrixWorldInverse);
    const deep = -eye.z;
    if (deep < 1) continue;
    const x = eye.x / deep;
    const w = tag.scale.x / 2 / deep;
    const h = tag.scale.y / 2 / deep;
    const low = eye.y / deep;
    let y = low;
    let over = 0;
    for (const k of kept) if (Math.abs(x - k.x) < w + k.w && Math.abs(y - k.y) < h + k.h) (y = k.y + k.h + h * 1.12), over++;
    if (over > 2) { // three names in a pile are enough
      tag.visible = false;
      continue;
    }
    kept.push({ x, y, w, h });
    kept.sort((a, c) => a.y - c.y);
    b.lift = (b.lift || 0) + ((y - low) * deep - (b.lift || 0)) * (1 - Math.exp(-dt * 6));
    tag.position.y += b.lift;
  }
}
