// Front brakes and fork bottoms, traced from the studio close-ups: petal discs
// with seven floating bobbins, black carriers, radial Nissin calipers on
// forged brackets.
import * as THREE from 'three';
import { merge, mirrorZ, cyl, rod, tube, place, shape, circlePts, extrude, rbox, sweep, rrect, latheZ } from './geom.js';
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
    hs.push(circlePts(x, y, hr, 10, true));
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
export const forge = (shp, depth, b, seg = 3) => {
  const g = new THREE.ExtrudeGeometry(shp, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 10 });
  return g.translate(0, 0, b);
};

export const DISC_Z = 0.068;

// discs, carriers and bobbins of the front wheel (wheel frame, axle at 0)
export function frontDiscs(M, grp) {
  const tabs = 7;
  const twist = 0.602;
  const disc = extrude(petalRing({ R: 0.156, Ri: 0.113, lobes: 42, wave: 0.0046, tabs, rBob: 0.0995, twist, hr: 0.0036, holes: [[0.1472, 0.08], [0.1352, 0.5], [0.1235, 0.92]] }), 0.0045, 0.0004, 1, 4).translate(0, 0, -0.00225);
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
      bobs.push(new THREE.TorusGeometry(0.0066, 0.0026, 10, 24).translate(x, y, z + s * 0.0035));
      cores.push(place(cyl(0.0046, 0.0046, 0.011, 14), { r: [Math.PI / 2, 0, 0], p: [x, y, z] }));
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
export const px = (u, v) => [FA.x - (u - 243.5) / 571, FA.y - (v - 501) / 571];
// the same outline with its corners rounded off
export const smoothed = (pts) => {
  let p = pts;
  for (let k = 0; k < 2; k++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; });
  return p;
};
export const poly = (pts) => shape(pts.map(([u, v]) => px(u, v)));

// the way of one side's brake hose, from its caliper up to the lower clamp, and
// of the wheel-speed sensor's lead beside it
export function hoseRuns(s) {
  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  const a = at(...px(345, 418), s * 0.106);
  const b = forkAt(0.2).add(at(-0.075, 0.02, s * 0.112));
  const c = forkAt(0.3).add(at(-0.062, 0, s * 0.1));
  const d = forkAt(0.41).add(at(-0.045, 0, s * 0.085));
  const j = at(0.004, 0.002, s * 0.011);
  return {
    line: [at(...px(331, 440), s * 0.1), a, b, c, d, steerAt(S_LOWER_CLAMP - 0.02).add(at(0.02, 0, s * 0.02))],
    lead: [at(FA.x - 0.03, FA.y + 0.02, s * 0.118), at(...px(300, 455), s * 0.124), ...[a, b, c, d].map((q) => q.clone().add(j))],
  };
}

export function buildFrontBrakes(M, textTexture) {
  const grp = new THREE.Group();
  grp.name = 'FrontCalipers';
  const body = [];
  const pads = [];
  const bolts = [];
  const dark = [];
  // monobloc body, each half in three layers: the flange with the mounting
  // lugs, the waisted housing of the two pistons, and a raised pad for the name
  const flange = [[306, 467], [313, 461], [330, 460], [336, 455], [343, 457], [346, 466], [342, 477], [343, 489], [346, 497], [345, 509], [346, 519], [339, 525], [330, 521], [322, 514], [312, 511], [308, 499], [309, 486]];
  const housing = [[305.5, 468], [309.5, 463.6], [321, 463.2], [329, 464.5], [332, 471], [330.6, 479], [329, 486], [331, 493], [332.5, 501], [331, 511], [325, 513.4], [314, 512.6], [309.8, 505], [311.8, 497.5], [309.6, 489], [308, 481], [309, 475]];
  const name = [[311.5, 469], [321, 467.6], [327, 469.5], [326.4, 480], [325, 487], [327, 496], [327, 506], [317, 508.6], [313.6, 503], [315, 495], [313, 486], [312.2, 477]];
  const bulk = [forge(poly(smoothed(flange)), 0.022, 0.004).translate(0, 0, 0.0755), forge(poly(smoothed(housing)), 0.026, 0.0085, 5).translate(0, 0, 0.0835), forge(poly(smoothed(name)), 0.006, 0.0018).translate(0, 0, 0.1068)];
  const axis = 0.068; // the disc's middle
  for (const g of bulk) {
    body.push(g);
    if (g !== bulk[2]) body.push(mirrorZ(g).translate(0, 0, 2 * axis));
  }
  const bridge = [[331, 462], [343, 460], [345, 472], [342, 490], [344, 518], [336, 521], [329, 508], [330, 480]];
  body.push(extrude(poly(bridge), 0.05, 0.002, 1, 6).translate(0, 0, 0.044));
  // sintered pads and their backing plates either side of the disc
  for (const z of [0.0745, 0.0605]) pads.push(extrude(poly([[299, 470], [311, 466], [314, 480], [315, 498], [311, 508], [300, 503], [302, 486]]), 0.005, 0.0005, 1, 4).translate(0, 0, z));
  for (const [u, v, r, z] of [[336.5, 467, 0.0052, 0.1], [339, 499, 0.0052, 0.1], [339, 516, 0.006, 0.1], [334, 455, 0.005, 0.1085], [300, 507, 0.0075, 0.1185]]) {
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
    const [x, y] = px(320.3, 487.5);
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.0146), mat);
      d.name = 'NissinLogo';
      d.position.set(x, y, s * 0.1131);
      if (s > 0) d.rotation.set(0, 0, 1.45);
      else d.rotation.set(0, Math.PI, -1.7);
      grp.add(d);
    }
  }
  // hoses: braided-look black lines from the banjo bolts up behind the fork
  const hoses = [];
  const clips = [];
  for (const s of [-1, 1]) {
    const { line, lead } = hoseRuns(s);
    hoses.push(tube(line, 0.0046, 48, 8), tube(lead, 0.0026, 40, 6));
    for (const q of [line[2], line[3]]) clips.push(place(rbox(0.012, 0.007, 0.02, 0.002), { p: [q.x, q.y, q.z + s * 0.004], r: [0, 0, -0.4] }));
  }
  grp.add(mesh(merge(hoses), M.rubber, 'BrakeHoses'));
  grp.add(mesh(merge(clips), M.plastic, 'HoseClips'));
  return grp;
}

// Forged fork bottom of one side (z > 0): the axle clamp, a web, and the two
// round arms that carry the caliper.
export function forkBottom() {
  const at = (u, v, z) => new THREE.Vector3(...px(u, v), z);
  const Z = new THREE.Vector3(0, 0, 1);
  const g = [
    // web between the leg and the lower arm
    forge(poly(smoothed([[236, 470], [252, 462], [268, 466], [280, 482], [291, 500], [303, 511], [300, 524], [280, 526], [262, 521], [246, 520], [233, 513], [228, 500], [229, 484]])), 0.03, 0.0095, 4).translate(0, 0, 0.0885),
    sweep([at(256, 462, 0.103), at(272, 456.5, 0.103), at(294, 453, 0.101), at(316, 450.5, 0.099), at(337, 450, 0.097)], (t) => rrect(0.027 - 0.005 * t, 0.017 - 0.002 * t, 0.0075, 4), { steps: 24, up: Z }),
    sweep([at(256, 512, 0.104), at(276, 519, 0.104), at(298, 522.5, 0.102), at(320, 521.5, 0.099), at(341, 520, 0.097)], (t) => rrect(0.029 - 0.006 * t, 0.021 - 0.004 * t, 0.0085, 4), { steps: 24, up: Z }),
  ];
  // lugs that take the caliper's bolts
  for (const [u, v] of [[336, 453.5], [340, 517.5]]) g.push(place(cyl(0.0088, 0.0092, 0.024, 24), { r: [Math.PI / 2, 0, 0], p: [...px(u, v), 0.0965] }));
  // clamp round the axle: a barrel with a step and a rounded face
  g.push(latheZ([[0.0001, 0.082], [0.0285, 0.082], [0.0285, 0.124], [0.0272, 0.127], [0.0245, 0.128], [0.0232, 0.129], [0.0232, 0.1315], [0.0222, 0.1328], [0.0001, 0.1328]], 40).translate(FA.x, FA.y, 0));
  // pinch bolts below the axle
  const bolts = [];
  for (const [u, v] of [[262, 520], [270, 522]]) {
    const [x, y] = px(u, v);
    bolts.push(place(cyl(0.0042, 0.0042, 0.0325, 14), { r: [Math.PI / 2, 0, 0], p: [x, y, 0.1045] }));
  }
  return { body: merge(g), bolts: merge(bolts) };
}
