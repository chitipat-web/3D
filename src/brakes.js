// Front brakes and fork bottoms, traced from the studio close-ups: petal discs
// with seven floating bobbins, black carriers, radial Nissin calipers on
// forged brackets.
import * as THREE from 'three';
import { merge, mirrorZ, cyl, rod, tube, place, shape, circlePts, extrude, rbox } from './geom.js';
import { FA, forkAt, steerAt, S_LOWER_CLAMP } from './layout.js';

const TAU = Math.PI * 2;
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
export const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};

// Wave disc whose inner edge carries `tabs` lugs round the bobbins.
export function petalRing({ R, Ri, lobes, wave, tabs, rBob, rTab = 0.0098, holes, hr = 0.0032, twist = 0 }) {
  const outer = [];
  const n = lobes * 12;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * lobes;
    const f = t - Math.floor(t);
    // shallow scallops, a little asymmetric like the stamped original
    const w = Math.pow(Math.abs(Math.cos(Math.PI * (f < 0.6 ? (f / 0.6) * 0.5 : 0.5 + ((f - 0.6) / 0.4) * 0.5))), 1.4);
    outer.push(pol(R - wave * w, (i / n) * TAU));
  }
  // inner edge: arcs at Ri, dipping in round each bobbin
  const inner = [];
  const half = Math.PI / tabs;
  for (let k = 0; k < tabs; k++) {
    const a0 = (k / tabs) * TAU + twist;
    const wTab = 0.0135 / Ri;
    const wOut = 0.026 / Ri;
    for (let i = 0; i <= 8; i++) inner.push(pol(Ri, a0 - half + ((half - wOut) * i) / 8));
    inner.push(pol(Ri - 0.004, a0 - wTab * 1.35));
    for (let i = 0; i <= 8; i++) {
      const b = Math.PI / 2 + (Math.PI * i) / 8;
      const [x, y] = [rBob + rTab * Math.cos(b), rTab * Math.sin(b)];
      inner.push([x * Math.cos(a0) + y * Math.sin(a0), x * Math.sin(a0) - y * Math.cos(a0)]);
    }
    inner.push(pol(Ri - 0.004, a0 + wTab * 1.35));
    for (let i = 0; i < 8; i++) inner.push(pol(Ri, a0 + wOut + ((half - wOut) * i) / 8));
  }
  const hs = [inner.reverse()];
  for (let k = 0; k < lobes; k++) for (const [r, o] of holes) {
    const [x, y] = pol(r, ((k + o) / lobes) * TAU);
    hs.push(circlePts(x, y, hr, 8, true));
  }
  return shape(outer, hs);
}

// Slim carrier: hub ring, arms and an outer ring with a lug at each bobbin.
export function carrierShape({ rHub, rRing, rOut, rBob, lug = 0.0095, tabs, arm = 0.0085, twist = 0 }) {
  const outer = [];
  for (let k = 0; k < tabs; k++) {
    const a0 = (k / tabs) * TAU + twist;
    const half = Math.PI / tabs;
    const w = 0.0145 / rOut;
    for (let i = 0; i <= 8; i++) {
      const b = -Math.PI / 2 + (Math.PI * i) / 8;
      const [x, y] = [rBob + lug * Math.cos(b), lug * Math.sin(b)];
      outer.push([x * Math.cos(a0) - y * Math.sin(a0), x * Math.sin(a0) + y * Math.cos(a0)]);
    }
    for (let i = 0; i <= 8; i++) outer.push(pol(rOut, a0 + w + ((2 * half - 2 * w) * i) / 8));
  }
  const hs = [circlePts(0, 0, rHub, 40, true)];
  for (let k = 0; k < tabs; k++) {
    // window between two arms, corners rounded
    const a0 = ((k + 0.5) / tabs) * TAU + twist;
    const h = Math.PI / tabs;
    const r1 = rRing;
    const r2 = rOut - 0.0075;
    const w1 = h - arm / 2 / r1;
    const w2 = h - arm / 2 / r2;
    const c = 0.16;
    const win = [];
    const put = (r, a) => win.push(pol(r, a));
    for (let i = 0; i <= 8; i++) put(r2, a0 - w2 * (1 - c) + (2 * w2 * (1 - c) * i) / 8);
    put(r2 - 0.0035, a0 + w2 * 0.99);
    put(r1 + 0.0035, a0 + w1 * 0.96);
    for (let i = 0; i <= 6; i++) put(r1, a0 + w1 * (1 - 2 * c) - (2 * w1 * (1 - 2 * c) * i) / 6);
    put(r1 + 0.0035, a0 - w1 * 0.96);
    put(r2 - 0.0035, a0 - w2 * 0.99);
    hs.push(win.reverse());
  }
  return shape(outer, hs);
}

// forged or cast plate: the rounded edge stays inside the outline
const forge = (shp, depth, b, seg = 3) => {
  const g = new THREE.ExtrudeGeometry(shp, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 10 });
  return g.translate(0, 0, b);
};

const DISC_Z = 0.068;

// discs, carriers and bobbins of the front wheel (wheel frame, axle at 0)
export function frontDiscs(M, grp) {
  const tabs = 7;
  const twist = 0.602;
  const disc = extrude(petalRing({ R: 0.1555, Ri: 0.113, lobes: 35, wave: 0.0034, tabs, rBob: 0.0995, twist, holes: [[0.1478, 0.05], [0.1345, 0.55], [0.1215, 0.1]] }), 0.0045, 0.0004, 1, 4).translate(0, 0, -0.00225);
  const carr = extrude(carrierShape({ rHub: 0.034, rRing: 0.06, rOut: 0.0925, rBob: 0.0985, tabs, twist }), 0.006, 0.0008, 1, 4).translate(0, 0, -0.003);
  const [discs, carriers, bobs, cores] = [[], [], [], []];
  for (const s of [-1, 1]) {
    const z = s * DISC_Z;
    discs.push(disc.clone().translate(0, 0, z));
    carriers.push(carr.clone().translate(0, 0, z - s * 0.001));
    // raised hub flange of the carrier
    carriers.push(place(cyl(0.0585, 0.0585, 0.006, 48, true), { r: [Math.PI / 2, 0, 0], p: [0, 0, z + s * 0.002] }));
    for (let k = 0; k < tabs; k++) {
      const [x, y] = pol(0.0988, (k / tabs) * TAU + twist);
      bobs.push(new THREE.TorusGeometry(0.0059, 0.0021, 8, 22).translate(x, y, z + s * 0.0035));
      cores.push(place(cyl(0.0045, 0.0045, 0.011, 14), { r: [Math.PI / 2, 0, 0], p: [x, y, z] }));
    }
    for (let k = 0; k < 5; k++) {
      const [x, y] = pol(0.0495, (k / 5) * TAU + 0.35);
      bobs.push(place(cyl(0.0068, 0.0074, 0.005, 20), { r: [s * Math.PI / 2, 0, 0], p: [x, y, z + s * 0.0055] }));
      cores.push(place(cyl(0.0032, 0.0032, 0.001, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, z + s * 0.0082] }));
    }
  }
  // ABS tone ring inside the left disc
  const slots = [circlePts(0, 0, 0.0615, 48, true)];
  for (let k = 0; k < 44; k++) {
    const [x, y] = pol(0.0665, (k / 44) * TAU);
    slots.push(circlePts(x, y, 0.0021, 6, true));
  }
  carriers.push(extrude(shape(circlePts(0, 0, 0.0715, 64), slots), 0.0016, 0, 1, 4).translate(0, 0, -DISC_Z + 0.007));
  grp.add(mesh(merge(discs), M.disc, 'BrakeDiscs'));
  grp.add(mesh(merge(carriers), M.aluDark, 'DiscCarriers'));
  grp.add(mesh(merge(bobs), M.bolt, 'DiscBobbins'));
  grp.add(mesh(merge(cores), M.engineDark, 'DiscBobbinCores'));
}

// side-view pixels of the calibrated left studio photo -> bike x, y
const px = (u, v) => [FA.x - (u - 243.5) / 571, FA.y - (v - 501) / 571];
const poly = (pts) => shape(pts.map(([u, v]) => px(u, v)));

export function buildFrontBrakes(M, textTexture) {
  const grp = new THREE.Group();
  grp.name = 'FrontCalipers';
  const body = [];
  const pads = [];
  const bolts = [];
  const dark = [];
  // monobloc body: outer half, bridge and inner half round the disc
  const outline = [[305, 467], [311, 461], [331, 460], [336, 453], [344, 456], [347, 466], [343, 476], [345, 490], [344, 507], [345, 519], [338, 524], [330, 520], [325, 511], [313, 507], [309, 492], [306, 478]];
  const half = forge(poly(outline), 0.033, 0.006);
  body.push(half.clone().translate(0, 0, 0.0765));
  body.push(half.clone().translate(0, 0, 0.0265));
  const bridge = [[331, 462], [343, 460], [345, 472], [342, 490], [344, 518], [336, 521], [329, 508], [330, 480]];
  body.push(extrude(poly(bridge), 0.05, 0.002, 1, 6).translate(0, 0, 0.044));
  // piston housings on the outer face, window ribs
  for (const [u, v] of [[320, 474], [324, 497]]) {
    const [x, y] = px(u, v);
    body.push(place(cyl(0.0155, 0.018, 0.007, 28), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.1095] }));
  }
  // sintered pads and their backing plates either side of the disc
  for (const z of [0.0745, 0.0605]) pads.push(extrude(poly([[299, 470], [311, 466], [314, 480], [315, 498], [311, 508], [300, 503], [302, 486]]), 0.005, 0.0005, 1, 4).translate(0, 0, z));
  for (const [u, v, r, z] of [[333, 467, 0.0055, 0.1085], [339, 499, 0.0055, 0.1085], [337.5, 515, 0.0065, 0.1085], [334, 455, 0.005, 0.1085], [300, 507, 0.0075, 0.1205]]) {
    const [x, y] = px(u, v);
    bolts.push(place(cyl(r * 0.92, r, 0.006, 20), { r: [Math.PI / 2, 0, 0], p: [x, y, z] }));
    dark.push(place(cyl(r * 0.45, r * 0.45, 0.001, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, z + 0.0032] }));
  }
  // banjo bolt and bleeder at the top
  {
    const [x, y] = px(326, 443);
    body.push(rod(new THREE.Vector3(...px(327, 457), 0.095), new THREE.Vector3(x, y, 0.098), 0.0055, 12));
    dark.push(rod(new THREE.Vector3(...px(322, 443), 0.1), new THREE.Vector3(...px(331, 440), 0.1), 0.0052, 12));
  }
  const both = (l) => merge([...l, ...l.map((g) => mirrorZ(g))]);
  grp.add(mesh(both(body), M.caliper, 'Caliper'));
  grp.add(mesh(both(pads), M.brakePad, 'BrakePads'));
  grp.add(mesh(both(bolts), M.bolt, 'CaliperBolts'));
  grp.add(mesh(both(dark), M.engineDark, 'CaliperBoltSockets'));
  const tex = textTexture('NISSIN', { color: '#e6e4e1', h: 150, font: 'italic 900 128px "Kanit", Arial, sans-serif' });
  if (tex) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const [x, y] = px(321.5, 486);
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.0152), mat);
      d.name = 'NissinLogo';
      d.position.set(x, y, s * 0.1125);
      if (s > 0) d.rotation.set(0, 0, 1.45);
      else d.rotation.set(0, Math.PI, -1.7);
      grp.add(d);
    }
  }
  // hoses: braided-look black lines from the banjo bolts up behind the fork
  const hoses = [];
  const clips = [];
  for (const s of [-1, 1]) {
    const start = new THREE.Vector3(...px(331, 440), s * 0.1);
    const a = new THREE.Vector3(...px(345, 418), s * 0.106);
    const b = forkAt(0.2).add(new THREE.Vector3(-0.075, 0.02, s * 0.112));
    const c = forkAt(0.3).add(new THREE.Vector3(-0.062, 0, s * 0.1));
    const d = forkAt(0.41).add(new THREE.Vector3(-0.045, 0, s * 0.085));
    const end = steerAt(S_LOWER_CLAMP - 0.02).add(new THREE.Vector3(0.02, 0, s * 0.02));
    hoses.push(tube([start, a, b, c, d, end], 0.0046, 48, 8));
    // speed-sensor lead beside it
    const j = new THREE.Vector3(0.004, 0.002, s * 0.011);
    hoses.push(tube([new THREE.Vector3(FA.x - 0.03, FA.y + 0.02, s * 0.118), new THREE.Vector3(...px(300, 455), s * 0.124), a.clone().add(j), b.clone().add(j), c.clone().add(j), d.clone().add(j)], 0.0026, 40, 6));
    for (const q of [b, c]) clips.push(place(rbox(0.012, 0.007, 0.02, 0.002), { p: [q.x, q.y, q.z + s * 0.004], r: [0, 0, -0.4] }));
  }
  grp.add(mesh(merge(hoses), M.rubber, 'BrakeHoses'));
  grp.add(mesh(merge(clips), M.plastic, 'HoseClips'));
  return grp;
}

// Forged fork bottom of one side (z > 0): axle clamp and caliper bracket arms.
export function forkBottom() {
  const pts = [
    [249, 446], [263, 449], [277, 453], [300, 452], [330, 445], [336, 449], [335, 456], [318, 459], [303, 463], [293, 471], [287, 482], [286, 494],
    [290, 505], [300, 512], [325, 512], [341, 510], [346, 515], [344, 523], [336, 528], [312, 529], [290, 526], [272, 519], [258, 517], [246, 520], [234, 516], [227, 506], [226, 494], [232, 484], [240, 468],
  ];
  const g = [forge(poly(pts), 0.036, 0.008).translate(0, 0, 0.0865)];
  g.push(place(cyl(0.027, 0.0285, 0.046, 32), { r: [Math.PI / 2, 0, 0], p: [FA.x, FA.y, 0.108] }));
  // pinch bolts below the axle
  const bolts = [];
  for (const [u, v] of [[262, 520], [270, 522]]) {
    const [x, y] = px(u, v);
    bolts.push(place(cyl(0.0042, 0.0042, 0.034, 12), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.1085] }));
  }
  return { body: merge(g), bolts: merge(bolts) };
}
