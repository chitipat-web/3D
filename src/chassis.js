// Rolling chassis: wheels, tyres, brakes, front suspension and controls.
import * as THREE from 'three';
import { DEG, latheZ, sweep, rrect, shape, circlePts, extrude, rbox, cyl, place, merge, mirrorZ } from './geom.js';
import { frontDiscs, buildFrontBrakes as frontBrakes, forkBottom, petalRing, carrierShape } from './brakes.js';
import {
  R_FRONT, R_REAR, FA, RA, SD, PF, OFFSET, forkAt, steerAt, FORK_Z, S_LOWER_CLAMP, S_UPPER_CLAMP, S_FORK_TOP, S_OUTER, CHAIN_RR, TEETH,
} from './layout.js';

const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  if (name) o.name = name;
  return o;
};

// ---------------------------------------------------------------------------
// Tyre: a profile, and one grey picture of its surface that serves for both
// colour and height: grooves dark, moulded lettering a little brighter.
// ---------------------------------------------------------------------------
export const TYRE = {
  front: { R: R_FRONT, rho: 0.0664, phi: 60.8 * DEG, pitches: 12, sw: [[0.2165, 0.0415], [0.227, 0.0435], [0.2306, 0.0472], [0.2318, 0.0522], [0.2345, 0.0562], [0.2395, 0.0592], [0.249, 0.06], [0.258, 0.0595]] },
  rear: { R: R_REAR, rho: 0.104, phi: 56.8 * DEG, pitches: 13, sw: [[0.2165, 0.067], [0.227, 0.069], [0.2306, 0.0728], [0.2318, 0.0785], [0.2345, 0.084], [0.2405, 0.0878], [0.25, 0.09], [0.259, 0.0895]] },
};
const ARC = 26; // steps across the tread
export function tyreProfile({ R, rho, phi, sw }) {
  const prof = sw.map(([r, z]) => [r, -z]);
  for (let i = 0; i <= ARC; i++) {
    const f = -phi + (2 * phi * i) / ARC;
    prof.push([R - rho * (1 - Math.cos(f)), rho * Math.sin(f)]);
  }
  sw.slice().reverse().forEach(([r, z]) => prof.push([r, z]));
  return prof;
}
// slick: no grooves, only the dots that show the wear; ink: the colour of the
// lettering (the colours are then in the picture, not in the material)
export function tyrePicture(T, { slick = false, ink = null, heights = !ink } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 2048; // half way round the tyre: it shows twice
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = heights ? '#dcdcdc' : '#36322f';
  g.fillRect(0, 0, c.width, c.height);
  const last = T.sw.length * 2 + ARC;
  const row = (i) => (i / last) * c.height;
  const half = T.rho * T.phi; // metres from the middle of the tread to its edge
  const across = (w) => row(T.sw.length + (ARC / 2) * (1 + w / half)); // w: metres from the middle
  const along = c.width / (Math.PI * T.R); // pixels in a metre
  // a groove with pointed ends through three points [along, across], in metres
  const cut = (x0, side, pts, wide) => {
    const [a, b, d] = pts.map(([x, w]) => [x0 + x * along, across(side * w)]);
    const n = 14;
    const [L, R] = [[], []];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const q = (k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * d[k];
      const e = (k) => 2 * (1 - t) * (b[k] - a[k]) + 2 * t * (d[k] - b[k]);
      const l = Math.hypot(e(0), e(1)) || 1;
      const h = (wide / 2) * along * Math.min(1, 3.2 * t, 5 * (1 - t));
      L.push([q(0) - (e(1) / l) * h, q(1) + (e(0) / l) * h]);
      R.push([q(0) + (e(1) / l) * h, q(1) - (e(0) / l) * h]);
    }
    for (const dx of [-c.width, 0, c.width]) {
      g.beginPath();
      [...L, ...R.reverse()].forEach(([x, y]) => g.lineTo(x + dx, y));
      g.fill();
    }
  };
  const p = Math.PI * T.R / T.pitches; // metres to the next set of grooves
  for (let k = 0; k < T.pitches; k++) {
    for (const side of [-1, 1]) {
      const x0 = (k + (side < 0 ? 0.5 : 0)) * p * along;
      const at = (l) => l.map(([x, w]) => [x * p, w * half]);
      g.fillStyle = heights ? '#1d1d1d' : '#080707';
      if (slick) {
        for (const w of [0.16, 0.55, 0.84]) {
          g.beginPath();
          g.ellipse(x0 + w * p * along, across(side * w * half), 5, 3.4, 0, 0, 7);
          g.fill();
        }
        continue;
      }
      cut(x0, side, at([[0, 0.05], [0.2, 0.3], [0.78, 0.48]]), 0.0042); // long, out of the middle
      cut(x0, side, at([[0.5, 0.5], [0.84, 0.66], [1, 0.92]]), 0.0036); // on to the shoulder
      cut(x0, side, at([[0.08, 0.58], [0.3, 0.7], [0.42, 0.88]]), 0.003); // short, between those
    }
  }
  // scuffed-in shoulders, fine ribs by the rim, moulded lettering
  const line = (i, h, tone) => {
    g.fillStyle = tone;
    for (const y of [row(i), c.height - row(i)]) g.fillRect(0, y - h / 2, c.width, h);
  };
  line(T.sw.length - 0.2, 2.5, heights ? '#a8a8a8' : '#2b2826');
  for (const i of [3.7, 4.4]) line(i, 2, heights ? '#f6f6f6' : '#403b38');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = slick ? [[0.13, 'SLICK', 34, 1.15], [0.3, T === TYRE.front ? '120/70R17 SOFT' : '200/60R17 SOFT', 15, 0.95], [0.46, 'RACING', 24, 1.1], [0.63, 'SLICK', 34, 1.15], [0.8, 'NOT FOR HIGHWAY USE', 13, 0.9], [0.96, 'RACING', 24, 1.1]] : [[0.17, 'BRIDGESTONE', 30, 1], [0.43, 'BATTLAX', 30, 1], [0.63, T === TYRE.front ? '120/70ZR17 M/C (58W)' : '180/55ZR17 M/C (73W)', 13, 0.9], [0.83, 'HYPERSPORT', 19, 1]];
  for (const flip of [1, -1]) {
    for (const [u, word, high, k] of words) {
      g.save();
      g.translate(u * c.width, flip > 0 ? row(5.85) : c.height - row(5.85));
      g.scale(flip * 1.25 * k, flip);
      g.font = `italic 900 ${high}px Arial, sans-serif`;
      const lit = high > 18; // the small print stays black
      g.fillStyle = heights ? '#8d8d8d' : '#1c1a18'; // the letters stand in their own small shade
      g.fillText(word, 1.6, 1.6);
      g.fillStyle = heights ? '#ffffff' : lit ? ink : '#4a4541';
      g.fillText(word, 0, 0);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The rim's closed section and the hub (also used by the forged wheels in
// src/accessory-parts.js).
export function rimGeometry(front) {
  const rw = front ? 0.0445 : 0.07;
  const bead = 0.2165;
  const fl = rw + 0.0055;
  // one side, from the seat of the tyre over the lip and into the wheel: a flat
  // land for the tape, a step, the wide face, and the ledges of the drop centre
  const side = [
    [bead - 0.0005, rw * 0.55], [bead - 0.0005, rw - 0.003], [0.2235, rw - 0.001], [0.2305, rw + 0.0005], [0.2305, fl - 0.0022], [0.2298, fl - 0.0006], [0.2286, fl],
    [0.2212, fl], [0.2202, fl - 0.0005], [0.2193, fl - 0.0032], [0.2182, fl - 0.0042], [0.2075, fl - 0.0052], [0.2035, fl - 0.0062], [0.2012, fl - 0.0082], [0.2, fl - 0.0115],
    [0.1992, fl - 0.0165], [0.1984, fl - 0.0176], [0.1962, fl - 0.0184], [0.195, fl - 0.0196], [0.1943, fl - 0.0225], [0.1938, rw * 0.36], [0.193, rw * 0.36 - 0.0014], [0.1912, rw * 0.36 - 0.003], [0.1905, rw * 0.36 - 0.006], [0.1898, 0.001],
  ];
  const back = side.map(([r, z]) => [r, -z]).reverse();
  return latheZ([...side, ...back, [0.205, -rw * 0.3], [0.205, rw * 0.3], side[0]], 128);
}
export function hubGeometry(front) {
  const hw = front ? 0.072 : 0.082;
  return latheZ([
    [0.012, -hw], [0.03, -hw], [0.034, -hw + 0.006], [0.036, -hw + 0.012], [0.058, -hw + 0.014], [0.06, -hw + 0.03],
    [0.045, -0.02], [0.045, 0.02], [0.06, hw - 0.03], [0.058, hw - 0.014], [0.036, hw - 0.012], [0.034, hw - 0.006],
    [0.03, hw], [0.012, hw],
  ], 48);
}

// the rear sprocket (wheel frame, axle at 0)
export function rearSprocket() {
  // sprocket on the left (v19, side, naked and 3/4 photos): bright,
  // ten rounded cut-outs between the hub ring and the teeth, the teeth cut
  // round the chain's pitch circle so the rollers sit in their seats
  const teeth = TEETH[1];
  const pts = [];
  const rp = CHAIN_RR; // pitch radius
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
  return extrude(shape(pts, sHoles), 0.006, 0.0005, 1, 4).translate(0, 0, -0.098);
}

// ---------------------------------------------------------------------------
// Wheel assembly (tyre, rim, spokes, hub, discs, sprocket). Built at origin,
// axle along Z.
// ---------------------------------------------------------------------------
export function buildWheel(M, front) {
  const grp = new THREE.Group();
  grp.name = front ? 'FrontWheel' : 'RearWheel';
  const rw = front ? 0.0445 : 0.07;

  // --- tyre
  const T = front ? TYRE.front : TYRE.rear;
  const tyreMat = M.tire.clone();
  const picture = tyrePicture(T);
  if (picture) {
    tyreMat.map = tyreMat.bumpMap = picture;
    tyreMat.bumpScale = 1.6;
    tyreMat.color.set('#3f3b38');
  }
  grp.add(mesh(latheZ(tyreProfile(T), 144), tyreMat, 'Tyre'));

  // --- rim and hub
  const fl = rw + 0.0055; // flange outer face
  const parts = [rimGeometry(front)];

  // --- six straight, slim spokes: deep, with a ridge along both faces, and
  // spreading where they run into the hub and the rim
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + (front ? 0.52 : 0.26);
    const path = [];
    for (let i = 0; i <= 34; i++) {
      // short steps at both ends, where it widens
      const t = 0.5 - 0.5 * Math.cos(Math.PI * (i / 34));
      const r = 0.05 + t * (0.1955 - 0.05);
      path.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0));
    }
    parts.push(sweep(path, (q) => {
      const t = 0.5 - 0.5 * Math.cos(Math.PI * q);
      const root = Math.max(0, 1 - t / 0.16) ** 2;
      const foot = Math.max(0, (t - 0.86) / 0.14) ** 2.2;
      const d = THREE.MathUtils.lerp(front ? 0.019 : 0.027, front ? 0.0125 : 0.018, t) + foot * (front ? 0.008 : 0.016);
      const w = THREE.MathUtils.lerp(0.0105, 0.0072, t) + root * 0.009 + foot * 0.013;
      const e = 0.0024;
      // ridge, shoulders and flanks, each edge doubled so that it stays crisp
      const quarter = [[d, 0.0006], [d - 0.0008, 0.0016], [d - 0.0045, w - e], [d - 0.006, w - e * 0.35], [d - 0.0085, w]];
      return [...quarter, ...quarter.slice().reverse().map(([x, y]) => [-x, y]), ...quarter.map(([x, y]) => [-x, -y]), ...quarter.slice().reverse().map(([x, y]) => [x, -y])];
    }, { spline: false, up: new THREE.Vector3(0, 0, 1) }));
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
        const lean = 0.026; // slanted ends
        for (let i = 0; i <= n; i++) {
          const a = from + ((to - from) * i) / n;
          for (const [r, o] of [[0.2217, 0], [0.2282, lean]]) pos.push(r * Math.cos(dir(a + o)), r * Math.sin(dir(a + o)), s * zf);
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
      const t = new THREE.PlaneGeometry(0.0255, 0.0078);
      if (s < 0) t.rotateY(Math.PI);
      const at = dir(a0 - 0.085);
      t.rotateZ(at + (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (s < 0 ? Math.PI : 0));
      t.translate(0.2249 * Math.cos(at), 0.2249 * Math.sin(at), s * zf);
      textG.push(t);
    }
  }
  const tape = mesh(merge(stripeG), M.rimStripe, 'RimStripe');
  grp.add(tape);
  const tex636 = textTexture('636', { w: 256, h: 80, color: '#e4e3e0', font: 'italic 900 88px "Kanit", Arial, sans-serif' });
  if (tex636) grp.add(mesh(merge(textG), (M.rimText ??= new THREE.MeshStandardMaterial({ map: tex636, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, name: 'rimText' })), 'RimTapeText'));

  // --- axle stub
  grp.add(mesh(place(cyl(0.0125, 0.0125, front ? 0.244 : 0.31, 20), { r: [Math.PI / 2, 0, 0] }), M.chrome, 'Axle'));

  // --- brake discs
  if (front) {
    frontDiscs(M, grp);
  } else {
    // petal disc on five bobbins, black carrier, and the ABS tone ring
    const discShape = petalRing({ R: 0.112, Ri: 0.0745, lobes: 30, wave: 0.0042, tabs: 5, rBob: 0.0655, holes: [[0.1035, 0.12], [0.0935, 0.5], [0.0835, 0.88]], hr: 0.0036 });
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
    grp.add(mesh(rearSprocket(), M.sprocket, 'RearSprocket'));
    // sprocket carrier / cush drive (dark cast hub) with six bright nuts
    const cush = latheZ([[0.03, -0.096], [0.06, -0.096], [0.065, -0.09], [0.065, -0.07], [0.05, -0.065], [0.03, -0.065]], 40);
    grp.add(mesh(cush, M.aluDark, 'CushDrive'));
    const nuts = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      nuts.push(place(cyl(0.0068, 0.0072, 0.007, 18), { r: [Math.PI / 2, 0, 0], p: [0.049 * Math.cos(a), 0.049 * Math.sin(a), -0.103] }));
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
function axleHead(z, r = 0.0185, hole = 0) {
  const g = extrude(shape(circlePts(0, 0, r, 40), [circlePts(0, 0, hole || 0.0105, hole ? 28 : 6, true)]), 0.008, 0.0012, 2, 8);
  return g.translate(FA.x, FA.y, z - 0.002 * Math.sign(z));
}

// bottom: the axle clamp and calliper bracket of another bike's fork
// (yoke: a bike's own upper yoke and fork caps)
// axle: its ends, when they are neither of the two kinds here
export function buildFrontEnd(M, { bottom = forkBottom, sunk = false, yoke = null, axle = null } = {}) {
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
      [0.0282, 0.06], [0.0278, S_FORK_TOP - S_OUTER], [0.0255, S_FORK_TOP - S_OUTER + 0.007], [0.0001, S_FORK_TOP - S_OUTER + 0.007],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    outer.push(align(new THREE.LatheGeometry(prof, 32), S_OUTER, 0, z));
    inner.push(align(cyl(0.0205, 0.0205, 0.2, 28).translate(0, 0.1, 0), 0.08, 0, z));
    // axle bracket (fork foot)
    const footProf = [
      [0.0001, 0], [0.025, 0], [0.028, 0.01], [0.0282, 0.119], [0.0275, 0.1215], [0.0262, 0.123], [0.0262, 0.129], [0.0245, 0.1325], [0.022, 0.1335], [0.0208, 0.1335], [0.0001, 0.1335],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    feet.push(align(new THREE.LatheGeometry(footProf, 40), -0.02, 0, z));
    // forged axle clamp and caliper bracket
    const fb = bottom();
    feet.push(s > 0 ? fb.body : mirrorZ(fb.body));
    caps.push(s > 0 ? fb.bolts : mirrorZ(fb.bolts));
    // fork cap: black, with a hex and the preload and damping adjusters
    if (yoke) continue;
    dark.push(align(new THREE.LatheGeometry([[0.0001, 0], [0.0252, 0], [0.0252, 0.0045], [0.0238, 0.006], [0.0001, 0.006]].map(([r, h]) => new THREE.Vector2(r, h)), 36), S_FORK_TOP, 0, z));
    dark.push(align(cyl(0.0148, 0.0152, 0.007, 6).translate(0, 0.0095, 0), S_FORK_TOP, 0, z));
    caps.push(align(cyl(0.0062, 0.0066, 0.005, 20).translate(0, 0.0152, 0), S_FORK_TOP, 0, z));
  }
  grp.add(mesh(merge(outer), M.forkOuter, 'ForkOuterTubes'));
  grp.add(mesh(merge(inner), M.forkInner, 'ForkStanchions'));
  grp.add(mesh(merge(feet), M.forkFeet || M.forkOuter, 'ForkFeet'));
  grp.add(mesh(merge(caps), M.alu, yoke ? 'ForkFootBolts' : 'ForkCaps'));
  if (!yoke) grp.add(mesh(merge(dark), M.engineDark, 'ForkCapNuts'));

  // axle nut / head
  // (sunk: an axle that ends inside its clamp, only a thin ring to see)
  grp.add(mesh(merge(axle ? axle() : sunk ? [axleHead(-0.127, 0.0145, 0.0112), axleHead(0.127, 0.0145, 0.0112)] : [
    axleHead(-0.1335, 0.0165, 0.0095),
    axleHead(0.1335),
  ]), M.alu, 'FrontAxleEnds'));
  if (sunk) grp.add(mesh(merge([-1, 1].map((s) => cyl(0.0113, 0.0113, 0.002, 6).rotateX(Math.PI / 2).translate(FA.x, FA.y, s * 0.1235))), M.ventDark, 'FrontAxleBore'));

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
  if (yoke) {
    yoke(M, grp);
    return grp;
  }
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
