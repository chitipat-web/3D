// Rolling chassis: wheels, tyres, brakes, front suspension and controls.
import * as THREE from 'three';
import { DEG, latheZ, sweep, rrect, shape, circlePts, extrude, rbox, cyl, place, merge, mirrorZ } from './geom.js';
import { frontDiscs, buildFrontBrakes as frontBrakes, forkBottom, petalRing, carrierShape } from './brakes.js';
import {
  R_FRONT, R_REAR, FA, RA, SD, PF, OFFSET, forkAt, steerAt, FORK_Z, S_LOWER_CLAMP, S_UPPER_CLAMP, S_FORK_TOP,
} from './layout.js';

const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  if (name) o.name = name;
  return o;
};

// ---------------------------------------------------------------------------
// Tyre tread / sidewall texture (bump map) drawn on a canvas.
// ---------------------------------------------------------------------------
// Tyre texture: tread grooves and sidewall lettering. kind 'bump' gives a
// height map (grey = surface), 'color' a multiply map (white = rubber).
function tyreBump(front, kind = 'bump') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const g = c.getContext('2d');
  const color = kind === 'color';
  g.fillStyle = color ? '#ffffff' : '#808080';
  g.fillRect(0, 0, c.width, c.height);
  // grooves: sweeping S22-style cuts, repeated around the circumference (u) on the tread band (v 0.3..0.7)
  g.strokeStyle = color ? '#3a3a3a' : '#303030';
  g.lineCap = 'round';
  const reps = front ? 18 : 20;
  for (let k = 0; k < reps; k++) {
    const u0 = (k / reps) * c.width;
    for (const side of [-1, 1]) {
      g.lineWidth = 5;
      g.beginPath();
      // from near centre outward with a sweep
      const vC = c.height * 0.5;
      g.moveTo(u0 + 10 * side, vC + side * 10);
      g.bezierCurveTo(u0 + 30, vC + side * 30, u0 + 55, vC + side * 52, u0 + 95, vC + side * 74);
      g.stroke();
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(u0 + 60 + 20 * side, vC + side * 28);
      g.bezierCurveTo(u0 + 80, vC + side * 40, u0 + 100, vC + side * 48, u0 + 120, vC + side * 54);
      g.stroke();
    }
  }
  // sidewall rib lines and moulded lettering (both sidewalls)
  g.fillStyle = color ? '#c4c4c4' : '#9a9a9a';
  for (const v of [0.07, 0.93]) g.fillRect(0, c.height * v - 2, c.width, 4);
  g.fillStyle = color ? '#d8d8d8' : '#a8a8a8';
  g.font = 'italic 900 15px Arial, sans-serif';
  g.textBaseline = 'middle';
  for (const [v, flip] of [[0.035, 1], [0.965, -1]]) {
    for (const [u, word] of [[0.05, 'BRIDGESTONE'], [0.3, 'BATTLAX'], [0.55, 'BRIDGESTONE'], [0.8, 'BATTLAX']]) {
      g.save();
      g.translate(u * c.width, v * c.height);
      g.scale(flip, flip);
      g.fillText(word, 0, 0);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

// The rim's closed section and the hub (also used by the forged wheels in
// src/accessory-parts.js).
export function rimGeometry(front) {
  const rw = front ? 0.0445 : 0.07;
  const bead = 0.2165;
  const fl = rw + 0.0055;
  return latheZ([
    [0.196, -fl + 0.002], [0.197, -fl], [0.226, -fl], [0.2305, -fl + 0.0025], [0.2305, -rw - 0.0005],
    [0.2235, -rw + 0.001], [bead - 0.0005, -rw + 0.003], [bead - 0.0005, -rw * 0.55], [0.205, -rw * 0.3],
    [0.205, rw * 0.3], [bead - 0.0005, rw * 0.55], [bead - 0.0005, rw - 0.003], [0.2235, rw - 0.001],
    [0.2305, rw + 0.0005], [0.2305, fl - 0.0025], [0.226, fl], [0.197, fl], [0.196, fl - 0.002],
    [0.191, rw * 0.6], [0.189, 0], [0.191, -rw * 0.6], [0.196, -fl + 0.002],
  ], 120);
}
export function hubGeometry(front) {
  const hw = front ? 0.072 : 0.082;
  return latheZ([
    [0.012, -hw], [0.03, -hw], [0.034, -hw + 0.006], [0.036, -hw + 0.012], [0.058, -hw + 0.014], [0.06, -hw + 0.03],
    [0.045, -0.02], [0.045, 0.02], [0.06, hw - 0.03], [0.058, hw - 0.014], [0.036, hw - 0.012], [0.034, hw - 0.006],
    [0.03, hw], [0.012, hw],
  ], 48);
}

// ---------------------------------------------------------------------------
// Wheel assembly (tyre, rim, spokes, hub, discs, sprocket). Built at origin,
// axle along Z.
// ---------------------------------------------------------------------------
export function buildWheel(M, front) {
  const grp = new THREE.Group();
  grp.name = front ? 'FrontWheel' : 'RearWheel';
  const R = front ? R_FRONT : R_REAR;
  const tw = front ? 0.06 : 0.09;
  const rw = front ? 0.0445 : 0.07;
  const rho = front ? 0.0664 : 0.104;
  const phi = (front ? 60.8 : 56.8) * DEG;
  const bead = 0.2165;

  // --- tyre
  const sw = front
    ? [[bead, 0.046], [0.222, 0.0525], [0.23, 0.0575], [0.24, 0.0598], [0.25, 0.06], [0.258, 0.0595]]
    : [[bead, 0.0715], [0.222, 0.079], [0.23, 0.085], [0.24, 0.0885], [0.25, 0.09], [0.259, 0.0895]];
  const prof = [];
  sw.forEach(([r, z]) => prof.push([r, -z]));
  const arcN = 22;
  for (let i = 0; i <= arcN; i++) {
    const f = -phi + (2 * phi * i) / arcN;
    prof.push([R - rho * (1 - Math.cos(f)), rho * Math.sin(f)]);
  }
  sw.slice().reverse().forEach(([r, z]) => prof.push([r, z]));
  const tyreG = latheZ(prof, 120);
  const tyreMat = M.tire.clone();
  const bump = tyreBump(front);
  if (bump) {
    tyreMat.bumpMap = bump;
    tyreMat.bumpScale = 1.2;
    bump.repeat.set(1, 1);
    tyreMat.map = tyreBump(front, 'color');
    tyreMat.color.set('#2a2a2b');
  }
  grp.add(mesh(tyreG, tyreMat, 'Tyre'));

  // --- rim and hub
  const fl = rw + 0.0055; // flange outer face
  const parts = [rimGeometry(front)];

  // --- spokes (6, gently tapered)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + (front ? 0.52 : 0.26);
    const path = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const r = 0.05 + t * (0.193 - 0.05);
      const aa = a + 0.05 * Math.sin(Math.PI * t);
      path.push(new THREE.Vector3(r * Math.cos(aa), r * Math.sin(aa), 0));
    }
    const g = sweep(path, (t) => {
      const depth = THREE.MathUtils.lerp(front ? 0.036 : 0.05, front ? 0.024 : 0.032, t);
      const width = THREE.MathUtils.lerp(0.03, 0.017, Math.pow(t, 0.7)) + 0.012 * Math.pow(t, 6);
      return rrect(depth, width, 0.006, 2);
    }, { steps: 16, up: new THREE.Vector3(0, 0, 1) });
    parts.push(g);
  }
  parts.push(hubGeometry(front));
  grp.add(mesh(merge(parts), M.wheel, 'Rim'));

  // --- rim tape in the livery colour: two long arcs on each side that start
  // with slanted dashes behind a small "636"
  const stripeG = [];
  const textG = [];
  const zf = fl + 0.0005;
  for (const s of [-1, 1]) {
    for (const a0 of [0.95, 0.95 + Math.PI]) {
      // both tapes run rearward over the top: text first, then the arc
      const dir = (a) => (s > 0 ? 1.75 - a : a - 0.05);
      const arc = (from, to) => {
        const n = Math.max(2, Math.round((to - from) / 0.03));
        const g = new THREE.BufferGeometry();
        const pos = [];
        const idx = [];
        const lean = 0.035; // slanted ends
        for (let i = 0; i <= n; i++) {
          const a = from + ((to - from) * i) / n;
          for (const [r, o] of [[0.2095, 0], [0.2185, lean]]) pos.push(r * Math.cos(dir(a + o)), r * Math.sin(dir(a + o)), s * zf);
          if (i) {
            const k = 2 * i;
            idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
          }
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? s : 0)), 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
        // the z mirror flips the winding along with the angle, so both face out
        g.setIndex(idx);
        return g;
      };
      stripeG.push(arc(a0, a0 + 0.05), arc(a0 + 0.075, a0 + 0.14), arc(a0 + 0.165, a0 + 1.9));
      const t = new THREE.PlaneGeometry(0.034, 0.0105);
      if (s < 0) t.rotateY(Math.PI);
      const at = dir(a0 - 0.1);
      t.rotateZ(at + (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (s < 0 ? Math.PI : 0));
      t.translate(0.2145 * Math.cos(at), 0.2145 * Math.sin(at), s * zf);
      textG.push(t);
    }
  }
  const tape = mesh(merge(stripeG), M.rimStripe, 'RimStripe');
  grp.add(tape);
  const tex636 = textTexture('636', { w: 256, h: 80, color: '#e4e3e0', font: 'italic 900 88px "Kanit", Arial, sans-serif' });
  if (tex636) grp.add(mesh(merge(textG), new THREE.MeshStandardMaterial({ map: tex636, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }), 'RimTapeText'));

  // --- axle stub
  grp.add(mesh(place(cyl(0.0125, 0.0125, front ? 0.27 : 0.31, 20), { r: [Math.PI / 2, 0, 0] }), M.chrome, 'Axle'));

  // --- brake discs
  if (front) {
    frontDiscs(M, grp);
  } else {
    // petal disc on five bobbins, black carrier, and the ABS tone ring
    const discShape = petalRing({ R: 0.1115, Ri: 0.0745, lobes: 25, wave: 0.0034, tabs: 5, rBob: 0.0655, holes: [[0.1015, 0.2], [0.0925, 0.55], [0.0835, 0.85]], hr: 0.0032 });
    const discG = extrude(discShape, 0.005, 0.0004, 1, 6).translate(0, 0, 0.09);
    const slots = [circlePts(0, 0, 0.0475, 48, true)];
    for (let k = 0; k < 44; k++) {
      const b = (k / 44) * Math.PI * 2;
      slots.push([[0.0502, -0.0011], [0.0502, 0.0011], [0.0566, 0.0011], [0.0566, -0.0011]].map(([r, w]) => [r * Math.cos(b) - w * Math.sin(b), r * Math.sin(b) + w * Math.cos(b)]));
    }
    const tone = extrude(shape(circlePts(0, 0, 0.0585, 64), slots), 0.0016, 0, 1, 4).translate(0, 0, 0.099);
    grp.add(mesh(tone, M.disc, 'RearToneRing'));
    const carrier = extrude(carrierShape({ rHub: 0.03, rRing: 0.044, rOut: 0.066, rBob: 0.0655, tabs: 5 }), 0.007, 0.0008, 1, 6).translate(0, 0, 0.087);
    const bob = [];
    for (let k = 0; k < 5; k++) bob.push(place(cyl(0.0066, 0.0066, 0.0095, 20), { r: [Math.PI / 2, 0, 0], p: [0.0655 * Math.cos((k / 5) * Math.PI * 2), 0.0655 * Math.sin((k / 5) * Math.PI * 2), 0.0925] }));
    grp.add(mesh(merge(bob), M.bolt, 'RearDiscBobbins'));
    grp.add(mesh(discG, M.disc, 'RearDisc'));
    grp.add(mesh(carrier, M.aluDark, 'RearDiscCarrier'));
    // sprocket (43T) on the left (v19, side, naked and 3/4 photos): bright,
    // ten rounded cut-outs between the hub ring and the teeth, the teeth cut
    // round the chain's pitch circle so the rollers sit in their seats
    const teeth = 43;
    const pts = [];
    const rp = 0.1087; // pitch radius, 43T 525
    const rRoot = rp - 0.0053;
    const rTip = rp + 0.0062;
    const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const da = (Math.PI * 2) / teeth;
      pts.push(pol(rRoot + 0.0012, a0 - da * 0.13), pol(rRoot, a0), pol(rRoot + 0.0012, a0 + da * 0.13));
      pts.push(pol(rp + 0.0012, a0 + da * 0.3), pol(rTip, a0 + da * 0.42), pol(rTip, a0 + da * 0.58), pol(rp + 0.0012, a0 + da * 0.7));
    }
    // cut-out: rounded trapezoid between r 0.054 and 0.088 (clockwise, a hole)
    const cutout = (ac) => {
      const r1 = 0.054;
      const r2 = 0.088;
      const ho = 0.2;
      const hi = 0.125;
      const c = [pol(r2, ac + ho), pol(r1, ac + hi), pol(r1, ac - hi), pol(r2, ac - ho)];
      const out = [];
      for (let k = 0; k < 4; k++) {
        const P = c[k];
        const A = c[(k + 3) % 4];
        const B = c[(k + 1) % 4];
        const rc = 0.006;
        const la = Math.hypot(A[0] - P[0], A[1] - P[1]);
        const lb = Math.hypot(B[0] - P[0], B[1] - P[1]);
        const pa = [P[0] + ((A[0] - P[0]) * rc) / la, P[1] + ((A[1] - P[1]) * rc) / la];
        const pb = [P[0] + ((B[0] - P[0]) * rc) / lb, P[1] + ((B[1] - P[1]) * rc) / lb];
        for (let j = 0; j <= 3; j++) {
          const t = j / 3;
          out.push([(1 - t) ** 2 * pa[0] + 2 * (1 - t) * t * P[0] + t * t * pb[0], (1 - t) ** 2 * pa[1] + 2 * (1 - t) * t * P[1] + t * t * pb[1]]);
        }
      }
      return out;
    };
    const sHoles = [circlePts(0, 0, 0.044, 40, true)];
    for (let k = 0; k < 10; k++) sHoles.push(cutout(((k + 0.5) / 10) * Math.PI * 2));
    const spr = extrude(shape(pts, sHoles), 0.006, 0.0005, 1, 4).translate(0, 0, -0.098);
    grp.add(mesh(spr, M.sprocket, 'RearSprocket'));
    // sprocket carrier / cush drive (dark cast hub) with six bright nuts
    const cush = latheZ([[0.03, -0.096], [0.06, -0.096], [0.065, -0.09], [0.065, -0.07], [0.05, -0.065], [0.03, -0.065]], 40);
    grp.add(mesh(cush, M.aluDark, 'CushDrive'));
    const nuts = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      nuts.push(place(cyl(0.0055, 0.0055, 0.006, 6), { r: [Math.PI / 2, 0, 0], p: [0.049 * Math.cos(a), 0.049 * Math.sin(a), -0.103] }));
    }
    grp.add(mesh(merge(nuts), M.bolt, 'SprocketNuts'));
  }
  return grp;
}

// ---------------------------------------------------------------------------
// Caliper: arc-shaped monobloc body straddling the disc.
// ---------------------------------------------------------------------------
function caliperBody(rMid, angle, span, zc, axial, radial, round = 0.008) {
  const path = [];
  for (let i = 0; i <= 12; i++) {
    const a = angle - span / 2 + (span * i) / 12;
    path.push(new THREE.Vector3(rMid * Math.cos(a), rMid * Math.sin(a), zc));
  }
  return sweep(path, (t) => {
    const taper = 1 - 0.18 * Math.pow(Math.abs(t - 0.5) * 2, 2);
    return rrect(axial, radial * taper, round, 3);
  }, { steps: 18, up: new THREE.Vector3(0, 0, 1) });
}

function textTexture(text, { w = 512, h = 128, color = '#d8dadd', font = 'italic 800 84px Arial, sans-serif', bg = null } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const buildFrontBrakes = (M) => frontBrakes(M, textTexture);

export function buildRearBrake(M) {
  const grp = new THREE.Group();
  grp.name = 'RearCaliper';
  const ang = 52 * DEG;
  const body = caliperBody(0.094, ang, 0.7, 0.093, 0.05, 0.045, 0.008);
  const bracket = place(rbox(0.13, 0.03, 0.008, 0.004), { p: [0.06, 0.035, 0.122], r: [0, 0, 0.5] });
  const g = mesh(merge([body, bracket]), M.caliper, 'RearCaliper');
  g.position.copy(RA);
  grp.add(g);
  return grp;
}

// ---------------------------------------------------------------------------
// Front suspension: inverted Showa SFF-BP fork, triple clamps, front axle.
// ---------------------------------------------------------------------------
// end of the front axle: a bright ring round a deep hexagon socket
function axleHead(z) {
  const outer = circlePts(0, 0, 0.0185, 40);
  const g = extrude(shape(outer, [circlePts(0, 0, 0.0105, 6, true)]), 0.008, 0.0012, 2, 8);
  return g.translate(FA.x, FA.y, z - 0.002);
}

export function buildFrontEnd(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontFork';
  const outer = [];
  const inner = [];
  const feet = [];
  const caps = [];
  const dark = [];
  const align = (g, s0, s1, z) => {
    // geometry built along +Y from 0..(s1-s0); orient along SD and move
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), SD);
    g.applyQuaternion(q);
    const p = forkAt(s0);
    g.translate(p.x, p.y, z);
    return g;
  };
  for (const s of [-1, 1]) {
    const z = s * FORK_Z;
    // outer tube with seal holder ring at its base
    const prof = [
      [0.0001, 0], [0.0275, 0], [0.0292, 0.003], [0.0292, 0.021], [0.0282, 0.022], [0.0282, 0.0235], [0.0292, 0.0245], [0.0292, 0.044], [0.0284, 0.045], [0.0284, 0.0465], [0.0288, 0.0475],
      [0.0282, 0.06], [0.0278, S_FORK_TOP - 0.205], [0.0255, S_FORK_TOP - 0.198], [0.0001, S_FORK_TOP - 0.198],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    outer.push(align(new THREE.LatheGeometry(prof, 32), 0.205, 0, z));
    inner.push(align(cyl(0.0205, 0.0205, 0.2, 28).translate(0, 0.1, 0), 0.08, 0, z));
    // axle bracket (fork foot)
    const footProf = [
      [0.0001, 0], [0.024, 0], [0.0265, 0.01], [0.0265, 0.12], [0.0235, 0.135], [0.0001, 0.135],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    feet.push(align(new THREE.LatheGeometry(footProf, 28), -0.02, 0, z));
    // forged axle clamp and caliper bracket
    const fb = forkBottom();
    feet.push(s > 0 ? fb.body : mirrorZ(fb.body));
    caps.push(s > 0 ? fb.bolts : mirrorZ(fb.bolts));
    // fork cap: black, with a hex and the preload and damping adjusters
    dark.push(align(new THREE.LatheGeometry([[0.0001, 0], [0.0252, 0], [0.0252, 0.0045], [0.0238, 0.006], [0.0001, 0.006]].map(([r, h]) => new THREE.Vector2(r, h)), 36), S_FORK_TOP, 0, z));
    dark.push(align(cyl(0.0148, 0.0152, 0.007, 6).translate(0, 0.0095, 0), S_FORK_TOP, 0, z));
    caps.push(align(cyl(0.0062, 0.0066, 0.005, 20).translate(0, 0.0152, 0), S_FORK_TOP, 0, z));
  }
  grp.add(mesh(merge(outer), M.forkOuter, 'ForkOuterTubes'));
  grp.add(mesh(merge(inner), M.forkInner, 'ForkStanchions'));
  grp.add(mesh(merge(feet), M.forkOuter, 'ForkFeet'));
  grp.add(mesh(merge(caps), M.alu, 'ForkCaps'));
  grp.add(mesh(merge(dark), M.engineDark, 'ForkCapNuts'));

  // axle nut / head
  grp.add(mesh(merge([
    place(cyl(0.0115, 0.012, 0.012, 28), { r: [Math.PI / 2, 0, 0], p: [FA.x, FA.y, -0.133] }),
    axleHead(0.133),
  ]), M.alu, 'FrontAxleEnds'));

  // triple clamps: plates normal to the steering axis
  const clamp = (sAx, thick, mat, name) => {
    const c = steerAt(sAx);
    const R = 0.036;
    const right = [];
    for (let i = 0; i <= 18; i++) {
      const a = -60 * DEG + (260 * DEG * i) / 18;
      right.push([OFFSET + R * Math.cos(a), FORK_Z + R * Math.sin(a)]);
    }
    right.push([-0.012, 0.062], [-0.032, 0.034]);
    const outline = [...right, [-0.04, 0], ...right.slice().reverse().map(([u, v]) => [u, -v])];
    const g = extrude(shape(outline), thick, 0.003, 2, 8);
    // local x -> PF (forward), y -> -Z, z -> SD (right-handed basis)
    g.applyMatrix4(new THREE.Matrix4().makeBasis(PF, new THREE.Vector3(0, 0, -1), SD));
    g.translate(c.x, c.y, 0);
    return mesh(g, mat, name);
  };
  grp.add(clamp(S_LOWER_CLAMP, 0.032, M.aluDark, 'LowerTripleClamp'));
  grp.add(clamp(S_UPPER_CLAMP, 0.018, M.yoke, 'UpperTripleClamp'));
  // steering stem nut
  const stem = steerAt(S_UPPER_CLAMP + 0.012);
  const stemG = cyl(0.017, 0.017, 0.014, 24);
  stemG.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), SD));
  stemG.translate(stem.x, stem.y, 0);
  grp.add(mesh(stemG, M.alu, 'StemNut'));
  return grp;
}

export { mesh, textTexture };
