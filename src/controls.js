// Handlebar controls: clip-ons, grips, switch boxes, levers, master cylinder
// with its fluid cup, clutch perch and cables. Bar axis, pivots and levers
// were triangulated from the calibrated studio photos (each side from two).
//
// Everything is modelled on the right side; left-hand parts are mirrored.
import * as THREE from 'three';
import { merge, mirrorZ, cyl, rod, tube, sweep, rrect, rbox, extrude, shape, circlePts, lerp } from './geom.js';
import { castSlab } from './castings.js';
import { SD, PF, FORK_Z, forkAt, steerAt, S_UPPER_CLAMP } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};

// bar axis: P0 beside the fork, D outwards; U up and B back, both across it
const P0 = V(0.435, 0.9226, 0.103);
const D = V(-0.36, -0.376, 0.855).normalize();
const U = V(0, 1, 0).addScaledVector(D, -D.y).normalize();
const B = new THREE.Vector3().crossVectors(D, U);
const BAR = new THREE.Matrix4().makeBasis(D, U, B).setPosition(P0);
export const onBar = (t, u = 0, b = 0) => P0.clone().addScaledVector(D, t).addScaledVector(U, u).addScaledVector(B, b);
export const local = (g) => g.applyMatrix4(BAR);

// revolve [r, t] about the bar axis
export const turned = (prof, seg = 36) => local(new THREE.LatheGeometry(prof.map(([r, t]) => new THREE.Vector2(Math.max(r, 1e-4), t)), seg).rotateZ(-Math.PI / 2));

// a part extruded along the bar: outline in (b, u), from t0 to t1
const along = (pts, t0, t1, bevel = 0.003, holes = []) => {
  const g = extrude(shape(pts, holes), t1 - t0, bevel, 3, 8); // XY = (b, u), Z = t
  g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
  // (that turned +Z to -X; put it back so that the part runs outwards)
  g.translate((t0 + t1) / 2, 0, 0);
  return local(g);
};
const box = (t, u, b, w, h, d, r = 0.003) => local(rbox(w, h, d, r).translate(t, u, b));

// place a part modelled round +Y with its foot at p, along n
const stand = (g, p, n) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n.clone().normalize())).translate(p.x, p.y, p.z);

function label(text) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e8e6';
  g.font = '600 38px "Kanit", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// blade lever with a ball end, through triangulated points
function lever(pts, up) {
  const n = pts.length - 1;
  const blade = sweep(pts, (t) => rrect(lerp(0.0155, 0.0095, Math.min(1, t * 1.6)), lerp(0.0105, 0.0078, Math.min(1, t * 1.4)), 0.0036, 4), { steps: 44, up });
  const ball = new THREE.SphereGeometry(0.0088, 24, 16).translate(...pts[n].toArray());
  return [blade, ball];
}

// lobes: a lobed cap on the fluid cup; cup false: the bike brings its own
export function buildControls(M, { lobes = 0, lock = [0.05, 0], cup: ownCup = true } = {}) {
  const grp = new THREE.Group();
  grp.name = 'Controls';
  const both = (g) => [g, mirrorZ(g)];
  const black = []; // satin black plastic
  const cast = []; // black painted castings
  const rubber = [];
  const bright = [];
  const dark = [];

  // --- clip-ons: a split clamp round the fork tube, a boss, and the bar
  const bars = [];
  {
    const c = forkAt(0.624);
    // ring with ears for the pinch bolt at the back
    const o = [];
    for (let i = 0; i <= 40; i++) {
      const a = ((-150 + (300 * i) / 40) * Math.PI) / 180;
      o.push([0.0335 * Math.cos(a), 0.0335 * Math.sin(a)]);
    }
    o.push([-0.047, 0.012], [-0.047, -0.012]);
    const basis = new THREE.Matrix4().makeBasis(PF, new THREE.Vector3().crossVectors(SD, PF), SD);
    const ring = extrude(shape(o, [circlePts(0, 0, 0.0272, 36, true)]), 0.026, 0.0014, 2, 8).applyMatrix4(basis).translate(c.x, c.y, FORK_Z);
    bars.push(...both(ring));
    const foot = V(c.x, c.y, FORK_Z).addScaledVector(PF, 0.012).add(V(0, 0, 0.026));
    bars.push(...both(sweep([foot, foot.clone().lerp(onBar(0.03), 0.4).add(V(0.006, 0.006, 0.004)), onBar(0.036), onBar(0.06)], (t) => rrect(lerp(0.028, 0.024, t), lerp(0.03, 0.024, t), 0.009, 4), { steps: 22, up: SD })));
    bars.push(...both(rod(onBar(0.03), onBar(0.245), 0.011, 20)));
    const pin = V(c.x, c.y, FORK_Z).addScaledVector(PF, -0.0415);
    const zb = new THREE.Vector3().crossVectors(SD, PF);
    bright.push(...both(rod(pin.clone().addScaledVector(zb, -0.015), pin.clone().addScaledVector(zb, 0.015), 0.0052, 18)));
  }

  // --- grips: moulded rubber with flanges and fine rings; bar-end weights
  {
    const p = [[0.0112, 0.117], [0.0228, 0.1175], [0.0232, 0.119], [0.0228, 0.1212], [0.0186, 0.1228], [0.0184, 0.127]];
    // shallow rings over the inner third, then a plain barrel
    for (let i = 0; i < 9; i++) {
      const t = 0.13 + i * 0.0036;
      p.push([0.0182, t], [0.0174, t + 0.0005], [0.0174, t + 0.0013], [0.0182, t + 0.0018]);
    }
    p.push([0.0181, 0.166], [0.0172, 0.1668], [0.0172, 0.1682], [0.0179, 0.169], [0.0175, 0.2], [0.0177, 0.2235], [0.0168, 0.2243], [0.0168, 0.2255], [0.0205, 0.2268], [0.0209, 0.2285], [0.0205, 0.2305], [0.0112, 0.231]);
    rubber.push(...both(turned(p, 44)));
    const w = [[0.0105, 0.2305], [0.0128, 0.2308], [0.0128, 0.2335], [0.0166, 0.2342], [0.0172, 0.2358], [0.0172, 0.27], [0.0163, 0.2722], [0.0142, 0.2728], [0.0112, 0.2722], [0.0104, 0.268], [0, 0.268]];
    dark.push(...both(turned(w, 40)));
  }

  // --- left switch box (dipper and PASS on the front, indicators behind)
  const face = [[-0.0205, 0.028], [-0.008, 0.0385], [0.0125, 0.0385], [0.0225, 0.027], [0.0225, -0.019], [0.012, -0.0305], [-0.0115, -0.0305], [-0.0205, -0.02]];
  const left = [];
  left.push(along(face, 0.0645, 0.1135, 0.0032));
  left.push(along([[-0.0165, 0.033], [-0.006, 0.0435], [0.0105, 0.0435], [0.0185, 0.034]], 0.071, 0.103, 0.0022)); // cap over the cable guide
  left.push(along([[-0.0238, 0.014], [-0.0205, 0.0195], [-0.0205, -0.0165], [-0.0238, -0.0125]], 0.108, 0.1165, 0.0014)); // rib beside the grip
  left.push(box(0.0925, 0.0015, -0.0222, 0.0225, 0.0125, 0.006, 0.0022)); // PASS trigger
  left.push(box(0.09, 0.0195, 0.0235, 0.022, 0.011, 0.007, 0.002), box(0.09, -0.004, 0.0245, 0.0145, 0.0125, 0.008, 0.003), box(0.09, -0.0205, 0.0215, 0.0155, 0.0095, 0.006, 0.002));
  const joint = [along(face.map(([b, u]) => [b * 1.012, u * 1.012]), 0.0885, 0.0892, 0)]; // moulding line
  const tex = label('PASS');
  if (tex) {
    const g = new THREE.PlaneGeometry(0.0145, 0.0054).translate(0.0925, 0.0135, -0.0242);
    // (mirroring flips the text, so it starts out reversed)
    const o = mesh(mirrorZ(local(g)), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }), 'SwitchLabel');
    o.castShadow = false;
    grp.add(o);
  }
  black.push(...left.map((g) => mirrorZ(g)));
  dark.push(...joint.map((g) => mirrorZ(g)));

  // --- right switch box: throttle housing with the cable elbows, kill switch
  const rf = [[-0.0215, 0.016], [-0.0145, 0.0275], [0.003, 0.032], [0.0185, 0.025], [0.0235, 0.008], [0.0235, -0.014], [0.0135, -0.0275], [-0.008, -0.0295], [-0.0215, -0.017]];
  black.push(along(rf, 0.0605, 0.1125, 0.0035));
  black.push(local(cyl(0.0215, 0.0235, 0.007, 36).rotateZ(-Math.PI / 2).translate(0.1135, 0, 0)));
  black.push(box(0.081, 0.0255, 0.0155, 0.029, 0.011, 0.016, 0.003), box(0.078, -0.003, 0.0245, 0.02, 0.011, 0.007, 0.0025), box(0.082, -0.019, 0.022, 0.016, 0.0095, 0.007, 0.0025));
  const red = [box(0.082, 0.0325, 0.0135, 0.0215, 0.0065, 0.0095, 0.002)];
  dark.push(along(rf.map(([b, u]) => [b * 1.012, u * 1.012]), 0.0875, 0.0882, 0));

  // --- throttle cables: two sheathed runs up and forward, then down behind
  // the instruments to the headstock
  const hoses = [];
  for (const k of [0, 1]) {
    const a = onBar(0.066 - 0.004 * k, 0.027 - 0.013 * k, -0.013 - 0.007 * k);
    const b = a.clone().add(V(0.04, 0.026 - 0.005 * k, -0.018));
    cast.push(rod(a, a.clone().lerp(b, 0.55), 0.0048, 14));
    hoses.push(tube([a, b, V(0.53 + 0.012 * k, 0.945 - 0.016 * k, 0.131 - 0.004 * k), V(0.544 + 0.004 * k, 0.9, 0.124 - 0.011 * k), V(0.53, 0.84, 0.108 - 0.012 * k), V(0.515, 0.74, 0.085)], 0.0034, 60, 10));
  }

  // --- brake lever, radial-look master cylinder and fluid cup (right)
  const pr = V(0.513, 0.878, 0.217);
  const lr = [V(0.516, 0.881, 0.2), V(0.506, 0.876, 0.221), V(0.485, 0.866, 0.236), V(0.456, 0.846, 0.268), V(0.443, 0.821, 0.309), V(0.44, 0.799, 0.34)];
  const upR = V(-0.05, 0.92, 0.36).normalize();
  const arms = [...lever(lr, upR)];
  const seat = (p, n, r, h) => stand(cyl(r * 0.96, r, h, 32).translate(0, h / 2, 0), p, n);
  // body: from the lever pivot in towards the fork, clamped to the bar
  const mc0 = V(0.51, 0.888, 0.206);
  const mc1 = V(0.494, 0.916, 0.128);
  cast.push(rod(mc0, mc1, 0.0135, 26), rod(mc1, mc1.clone().lerp(mc0, -0.1), 0.0105, 22));
  cast.push(sweep([mc0.clone().add(V(0.004, 0.002, 0.012)), mc0.clone().lerp(mc1, 0.5).add(V(-0.004, 0.012, 0)), mc1.clone().add(V(-0.002, 0.01, 0.004))], (t) => rrect(0.017, lerp(0.034, 0.022, t), 0.005, 4), { steps: 18, up: V(0, 1, 0) }));
  cast.push(sweep([mc0.clone().lerp(mc1, 0.42), onBar(0.047, 0.006, -0.012)], () => rrect(0.026, 0.02, 0.006, 4), { steps: 2, up: V(0, 1, 0), spline: false }));
  cast.push(along([...Array(28)].map((_, i) => [0.0185 * Math.cos((i / 28) * 2 * Math.PI), 0.0185 * Math.sin((i / 28) * 2 * Math.PI)]), 0.036, 0.057, 0.0015));
  bright.push(seat(pr.clone().addScaledVector(upR, 0.0085), upR, 0.0108, 0.0042));
  cast.push(seat(pr.clone().addScaledVector(upR, -0.013), upR, 0.0088, 0.021));
  // banjo and brake hose
  const bj = mc1.clone().lerp(mc0, -0.12);
  bright.push(rod(bj, bj.clone().lerp(mc0, -0.09), 0.0068, 6));
  hoses.push(tube([bj, bj.clone().add(V(0.028, 0.002, -0.012)), V(0.56, 0.875, 0.09), V(0.575, 0.8, 0.078), V(0.585, 0.71, 0.07)], 0.0046, 44, 10));
  let cup = null;
  let fluid = null;
  if (ownCup) {
    // fluid cup on its stay, tipped a little towards the rider
    const cb = V(0.5005, 0.9545, 0.1135);
    const cn = V(0, 1, -0.06).normalize();
    // translucent cup, the brake fluid showing amber through its lower half
    const cupPart = (prof) => stand(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 40), cb, cn);
    cup = [cupPart([[0.0197, 0.0162], [0.0232, 0.034], [0.0234, 0.0365], [0.0001, 0.0365]])];
    fluid = [cupPart([[0.0001, 0], [0.0095, 0], [0.0148, 0.002], [0.0178, 0.0065], [0.0197, 0.0162]])];
    const knurl = [];
    if (lobes) for (let i = 0; i < 168; i++) knurl.push([0, Math.PI / 2].map((q) => (0.0292 + 0.0011 * Math.min(0.4, Math.cos((i / 168) * 2 * Math.PI * lobes))) * Math.cos((i / 168) * 2 * Math.PI - q)));
    else for (let i = 0; i < 96; i++) knurl.push([(i % 2 ? 0.0277 : 0.0283) * Math.cos((i / 96) * 2 * Math.PI), (i % 2 ? 0.0277 : 0.0283) * Math.sin((i / 96) * 2 * Math.PI)]);
    black.push(stand(extrude(shape(knurl), 0.0165, 0.0014, 3, 2).rotateX(-Math.PI / 2).translate(0, 0.0435, 0), cb, cn));
    black.push(stand(cyl(0.0195, 0.0205, 0.0022, 40).translate(0, 0.0525, 0), cb, cn));
    // keeper over the cap's edge, with its little screw
    const stay = (w) => rrect(w, 0.0024, 0.0008, 2);
    cast.push(sweep([V(0.507, 1.0125, 0.0865), V(0.5075, 1.0085, 0.0815), V(0.507, 0.985, 0.0835), V(0.504, 0.955, 0.0905), V(0.498, 0.925, 0.104)], () => stay(0.0125), { steps: 30, up: V(1, 0, 0) }));
    bright.push(rod(V(0.507, 0.984, 0.083), V(0.507, 0.984, 0.0798), 0.0036, 14));
    hoses.push(tube([cb.clone().add(V(0.002, 0.003, 0)), cb.clone().add(V(0.004, -0.012, 0.004)), V(0.503, 0.933, 0.142), V(0.503, 0.913, 0.152)], 0.0056, 20, 12));
  }

  // --- clutch lever, perch and cable (left; modelled on the right)
  const pl = V(0.491, 0.898, 0.211);
  const ll = [V(0.501, 0.904, 0.19), V(0.5, 0.892, 0.216), V(0.499, 0.87, 0.245), V(0.481, 0.852, 0.272), V(0.4745, 0.83, 0.304), V(0.477, 0.808, 0.334), V(0.482, 0.798, 0.352)];
  const upL = V(-0.12, 0.93, 0.33).normalize();
  const L = [...lever(ll, upL)];
  const Lc = [];
  // perch: a flat forging from the pivot in to the cable adjuster
  const e1 = V(0.0195, 0.0275, -0.0615).normalize(); // inwards
  const e3 = upL.clone().addScaledVector(e1, -upL.dot(e1)).normalize();
  const e2 = new THREE.Vector3().crossVectors(e3, e1);
  const slab = castSlab([[-0.014, 0.004], [-0.008, 0.0145], [0.012, 0.017], [0.036, 0.0125], [0.062, 0.0085], [0.066, 0], [0.062, -0.0085], [0.03, -0.0125], [0.006, -0.0135], [-0.011, -0.0085]], 1, 0, 0.0225, 0.003);
  const under = castSlab([[-0.012, 0.002], [-0.006, 0.0125], [0.012, 0.015], [0.03, 0.011], [0.05, 0.0085], [0.052, -0.006], [0.03, -0.0115], [0.006, -0.0125], [-0.009, -0.0075]], 1, 0, 0.017, 0.003);
  under.applyMatrix4(new THREE.Matrix4().makeBasis(e1, e2, e3).setPosition(pl.clone().addScaledVector(e3, -0.0125).addScaledVector(e1, 0.004)));
  Lc.push(under);
  slab.applyMatrix4(new THREE.Matrix4().makeBasis(e1, e2, e3).setPosition(pl.clone().addScaledVector(e3, 0.0105)));
  Lc.push(slab);
  const lid = castSlab([[0.004, 0.0105], [0.03, 0.0095], [0.052, 0.0055], [0.052, -0.0055], [0.03, -0.0085], [0.012, -0.0095], [0.003, -0.002]], 1, 0, 0.004, 0.0014);
  lid.applyMatrix4(new THREE.Matrix4().makeBasis(e1, e2, e3).setPosition(pl.clone().addScaledVector(e3, 0.0128)));
  Lc.push(lid);
  const Lb = [seat(pl.clone().addScaledVector(upL, 0.0112), upL, 0.0108, 0.0046)];
  // clamp to the bar, two bolts
  Lc.push(along([...Array(28)].map((_, i) => [0.0185 * Math.cos((i / 28) * 2 * Math.PI), 0.0185 * Math.sin((i / 28) * 2 * Math.PI)]), 0.036, 0.0565, 0.0015));
  Lc.push(sweep([pl.clone().addScaledVector(e1, 0.03), onBar(0.046, 0.004, -0.012)], () => rrect(0.02, 0.024, 0.005, 4), { steps: 2, up: e3, spline: false }));
  // adjuster wheel, rubber boot and cable
  const a0 = pl.clone().addScaledVector(e1, 0.064);
  const a1 = pl.clone().addScaledVector(e1, 0.078);
  const kn = [];
  for (let i = 0; i < 40; i++) kn.push([(i % 2 ? 0.0092 : 0.0101) * Math.cos((i / 40) * 2 * Math.PI), (i % 2 ? 0.0092 : 0.0101) * Math.sin((i / 40) * 2 * Math.PI)]);
  const wheel = extrude(shape(kn), 0.0085, 0.0008, 2, 2).applyMatrix4(new THREE.Matrix4().makeBasis(e2, e3, e1).setPosition(a0.clone().lerp(a1, 0.35)));
  Lc.push(wheel, rod(a0, a1, 0.0062, 18), rod(a1, a1.clone().addScaledVector(e1, 0.022), 0.0074, 18, 0.005));
  const h0 = a1.clone().addScaledVector(e1, 0.02);
  const cable = tube([h0, h0.clone().addScaledVector(e1, 0.028).add(V(0.004, -0.006, 0)), V(0.536, 0.912, 0.066), V(0.541, 0.893, 0.02), V(0.538, 0.865, -0.03), V(0.522, 0.8, -0.055), V(0.5, 0.7, -0.05)], 0.0042, 64, 12);
  arms.push(...L.map((g) => mirrorZ(g)));
  cast.push(...Lc.map((g) => mirrorZ(g)));
  bright.push(...Lb.map((g) => mirrorZ(g)));
  hoses.push(mirrorZ(cable));

  // --- wiring from both boxes, bundled down the headstock
  hoses.push(...both(tube([onBar(0.07, -0.025, -0.004), onBar(0.055, -0.045, -0.02), V(0.47, 0.86, 0.125), V(0.505, 0.8, 0.062), V(0.51, 0.72, 0.05)], 0.0044, 40, 10)));

  // --- ignition lock ahead of the steering stem, in its shroud
  {
    const c = steerAt(S_UPPER_CLAMP - 0.02).addScaledVector(PF, lock[0]).setZ(lock[1]);
    const barrel = new THREE.LatheGeometry([[0.0001, 0], [0.031, 0], [0.029, 0.03], [0.0262, 0.046], [0.0238, 0.0482], [0.0205, 0.0482], [0.0195, 0.0455], [0.0001, 0.0455]].map(([r, h]) => new THREE.Vector2(r, h)), 40);
    black.push(stand(barrel, c, SD));
    dark.push(stand(rbox(0.009, 0.016, 0.026, 0.003).translate(0, 0.053, 0), c, SD));
    bright.push(stand(new THREE.TorusGeometry(0.0198, 0.0011, 8, 36).rotateX(Math.PI / 2).translate(0, 0.0474, 0), c, SD));
  }

  grp.add(mesh(merge(bars), M.controlBlack, 'ClipOns'));
  grp.add(mesh(merge(rubber), M.rubber, 'Grips'));
  grp.add(mesh(merge(black), M.controlBlack, 'Switchgear'));
  grp.add(mesh(merge(red), M.killSwitch, 'KillSwitch'));
  grp.add(mesh(merge(cast), M.controlBlack, 'LeverPerches'));
  grp.add(mesh(merge(arms), M.leverBlack, 'Levers'));
  grp.add(mesh(merge(dark), M.engineBlack, 'BarEnds'));
  grp.add(mesh(merge(bright), M.bolt, 'ControlBolts'));
  grp.add(mesh(merge(hoses), M.rubber, 'ControlCables'));
  if (cup) grp.add(mesh(merge(cup), M.fluidCup, 'ReservoirCup'), mesh(merge(fluid), M.brakeFluid, 'BrakeFluid'));
  return grp;
}
