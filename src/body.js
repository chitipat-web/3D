// Bodywork — traced from the official 2019 ZX-6R (ZX636G) studio photos.
//
// The main shells (nose, side cowls, tank, seats, tail, fender, cockpit) are
// sculpted in cowl.js, rear.js, fender.js and cockpit.js; this file puts them
// together and adds the flat moulded panels around them: side view outlines
// lifted onto a lateral hull. All coordinates are metres: +X forward, +Y up, +Z right.
import { PT } from './points.js';
import * as cockpit from './cockpit.js';
import * as cowl from './cowl.js';
import * as rearBody from './rear.js';
import { buildFender as sculptedFender } from './fender.js';
import * as THREE from 'three';
import { DEG, kf, loft, mirrorRing, mirrorZ, merge, sweep, rrect, rbox, place, lerp, clamp, smooth } from './geom.js';
import { buildPanel } from './panel.js';
import { FA, PF, forkAt } from './layout.js';
import { mesh } from './chassis.js';
import { sideUV } from './livery.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const C = 1; // corner flag for outline points

// ===========================================================================
// Lateral hull of the fairing (half width at side-view point x, y)
// ===========================================================================
const A_MAX = kf([[0.8, 0.232], [0.72, 0.25], [0.62, 0.257], [0.5, 0.255], [0.4, 0.25], [0.3, 0.243], [0.2, 0.233], [0.1, 0.222], [0.0, 0.211], [-0.12, 0.198]]);
const Y_MAX = kf([[0.8, 0.77], [0.62, 0.735], [0.45, 0.68], [0.25, 0.615], [0.0, 0.585], [-0.12, 0.575]]);
export function sideW(x, y) {
  const a = A_MAX(x);
  const ym = Y_MAX(x);
  let b;
  if (y >= ym) {
    const t = clamp((y - ym) / (0.97 - ym), 0, 1.3);
    b = 1 - 0.42 * t * t;
  } else {
    const t = clamp((ym - y) / (ym - 0.15), 0, 1.3);
    b = 1 - 0.42 * Math.pow(t, 1.7);
  }
  return a * b;
}

// line helper: y on the segment A-B at x
const lineY = (A, B) => (x) => A[1] + ((B[1] - A[1]) * (x - A[0])) / (B[0] - A[0]);
// rounded "max(0, t)" so creases read as crisp but smoothly shaded character lines
const soft = (t, k = 0.006) => (t > 8 * k ? t : k * Math.log1p(Math.exp(t / k)));

// ===========================================================================
// Side panels (right side; mirrored for the left)
// ===========================================================================
// The side lines below were traced from the black 2020 bike and the KRT
// studio photos, each mapped onto the model through its solved camera.
//
// P1: upper side cowl. Its lower edge is the seam over the "Ninja" panel in
// front and the top of the radiator vent behind; the two meet in a pointed
// fin. Behind the fin a narrow chamfer (C1 to U) faces up and runs on back
// over the side cover; in front of it the lip over the seam flares out a
// little up to the character line U, above which the skin turns in.
const FIN = [0.497, 0.729];
const P1_C1 = [[0.12, 0.662], [0.25, 0.69], [0.33, 0.709], [0.42, 0.723], FIN];
const P1_U = [[0.12, 0.692], [0.25, 0.721], [0.33, 0.741], [0.42, 0.747], [0.51, 0.755], [0.584, 0.767], [0.657, 0.775], [0.74, 0.781]];
// P1's lower edge from just behind the fin forward (seam over the Ninja panel)
const P1_SEAM = [[0.4, 0.712], [0.45, 0.722], FIN, [0.513, 0.734], [0.589, 0.746], [0.661, 0.756], [0.733, 0.762]];
const c1Y = kf(P1_C1);
const uY = kf(P1_U);
const seamY = kf(P1_SEAM);
// (weights blend with smoothsteps so the surface stays C1: a clamped spline
// end leaves a kink that shows as a jagged shading line)
const chamferA = (x) => (x < 0.22 ? 0.6 * smooth(0.0, 0.22, x) : x < 0.44 ? 0.6 + 0.05 * smooth(0.22, 0.44, x) : 0.65 * (1 - smooth(0.44, FIN[0] + 0.012, x)));
const flareA = (x) => 0.3 * smooth(0.47, 0.53, x);
const topA = (x) => (x < 0.52 ? 0.16 + 0.29 * smooth(0.38, 0.52, x) : 0.45 - 0.11 * smooth(0.52, 0.74, x));
// shared by the side cover, which carries the chamfer on towards the tank
const chamfer = (x, y) => chamferA(x) * (soft(y - c1Y(x), 0.005) - soft(y - uY(x), 0.005));
// shoulder: above this line P1's upper part turns in steeply, into the broad
// upward-facing shoulder that catches the overhead light in the side and 3/4
// photos (it fades out before the screen base, which sits on P1 further on)
const shoulderY = kf([[0.33, 0.786], [0.45, 0.79], [0.55, 0.797], [0.62, 0.81]]);
const shoulderA = (x) => (x < 0.4 ? 1.2 + 0.5 * smooth(0.34, 0.4, x) : 1.7 * (1 - smooth(0.5, 0.62, x)));
const p1Surface = (x, y) => {
  const u = uY(x);
  const lip = flareA(x) * (soft(u - y, 0.003) - soft(seamY(x) - y, 0.003));
  const top = topA(x) * 0.07 * Math.tanh(soft(y - u, 0.003) / 0.07);
  const sh = 0.07 * Math.tanh((shoulderA(x) * soft(y - shoulderY(x), 0.006)) / 0.07);
  return sideW(x, y) + 0.004 - chamfer(x, y) - lip - top - sh;
};
// P1's upper edge, where it meets the inner deck (same points as its outline)
const p1TopY = kf([[0.338, 0.796], [0.42, 0.815], [0.5, 0.84], [0.56, 0.874], [0.6, 0.922], [0.628, 0.962]]);
// P3: side cover under the tank
// (traced: its lower edge runs from the bolt by the engine up along the
// silver line to the seat nose, leaving the frame spar visible below)
const P3 = {
  outline: [
    [0.336, 0.862, C], [0.25, 0.851], [0.15, 0.839], [0.05, 0.829], [0.0, 0.823], [-0.05, 0.811], [-0.1, 0.794], [-0.135, 0.779], [-0.162, 0.764, C],
    [-0.174, 0.744, C], [-0.12, 0.73], [-0.06, 0.714], [-0.04, 0.708, C], [0.0, 0.67], [0.03, 0.628], [0.048, 0.606, C],
    [0.1, 0.604], [0.16, 0.614], [0.24, 0.64], [0.298, 0.672, C], [0.322, 0.74], [0.336, 0.8],
  ],
  surface: (x, y) => sideW(x, y) - 0.002 - 0.15 * soft(y - 0.79) - chamfer(x, y),
  creases: [P1_C1.filter((p) => p[0] <= 0.34), P1_U.filter((p) => p[0] <= 0.34)],
};
const p3Z = P3.surface;
// P4: lower fairing, crease along its lower third tucks under towards the belly
// (v14, re-traced from both side photos; the left photo reads 2.5 cm forward
// against the wheels, corrected here). Front, seam with P2 and bottom are
// common; behind, the two sides differ: on the right the panel runs back to
// a notch at x -0.07..-0.11 and a tail under the exhaust guard, on the left
// it is cut back to x -0.03 and a slim tail runs on under the side stand.
const P4_CREASE = [[0.4, 0.27], [-0.08, 0.262]];
const p4CreaseY = lineY(...P4_CREASE);
const p4Surface = (x, y) => sideW(x, y) + 0.014 - 0.45 * soft(p4CreaseY(x) - y);
const P4_FRONT = [
  [0.375, 0.358, C], [0.38, 0.33], [0.386, 0.3], [0.39, 0.25], [0.396, 0.2], [0.401, 0.152, C],
  [0.36, 0.157], [0.3, 0.165], [0.24, 0.173], [0.2, 0.181], [0.15, 0.189], [0.1, 0.194],
];
const P4_SEAM = [[0.151, 0.4, C], [0.22, 0.386], [0.29, 0.372], [0.34, 0.362]];
// wedge-shaped slot through the lower fairing (both side photos: near black,
// its upper lip catching the light), with a matte black pocket behind
const SLIT = [[0.118, 0.334, C], [0.165, 0.316], [0.205, 0.283], [0.245, 0.247], [0.27, 0.222], [0.29, 0.197, C], [0.262, 0.214], [0.22, 0.241], [0.18, 0.268], [0.158, 0.282, C], [0.152, 0.302], [0.137, 0.32]];
const SLIT_BACK = [[0.104, 0.346], [0.166, 0.327], [0.212, 0.29], [0.253, 0.253], [0.279, 0.226], [0.305, 0.19], [0.26, 0.203], [0.214, 0.232], [0.174, 0.258], [0.147, 0.273], [0.141, 0.303], [0.124, 0.326]];
const P4R = {
  outline: [
    ...P4_FRONT,
    [0.05, 0.198], [0.0, 0.199], [-0.05, 0.2], [-0.1, 0.197], [-0.17, 0.19], [-0.23, 0.187], [-0.255, 0.188, C],
    [-0.262, 0.205], [-0.262, 0.226, C], [-0.2, 0.233], [-0.15, 0.236], [-0.126, 0.24, C],
    [-0.1, 0.27], [-0.068, 0.306, C], [-0.03, 0.322], [0.03, 0.348], [0.09, 0.374],
    ...P4_SEAM,
  ],
  holes: [SLIT],
  surface: p4Surface,
  creases: [P4_CREASE],
};
const P4L = {
  outline: [
    ...P4_FRONT,
    [0.05, 0.195], [0.0, 0.19], [-0.05, 0.186], [-0.1, 0.184], [-0.18, 0.183], [-0.24, 0.181], [-0.274, 0.18, C],
    [-0.3, 0.206], [-0.322, 0.231, C], [-0.24, 0.226], [-0.17, 0.217], [-0.11, 0.215], [-0.07, 0.216, C],
    [-0.05, 0.248], [-0.04, 0.275], [-0.028, 0.308, C], [0.02, 0.333], [0.08, 0.364], [0.12, 0.385],
    ...P4_SEAM,
  ],
  holes: [SLIT],
  surface: p4Surface,
  creases: [[[0.4, 0.27], [-0.035, 0.2625]]],
};
// lower fairing bottom edge (both sides), followed by the belly pan
const p4BottomY = kf([[0.1, 0.194], [0.15, 0.189], [0.2, 0.181], [0.24, 0.173], [0.3, 0.165], [0.36, 0.157], [0.401, 0.152]]);
// inner deck: from P1's upper edge in towards the steering head the photos
// show a broad sloping surface facing up (from the tank front forward under
// the clip-ons); its inner edge stays at z 0.14, clear of the fork tubes at
// full lock, and in front it stands up as the side of the meter cover
const deckTopY = kf([[0.335, 0.864], [0.42, 0.862], [0.5, 0.866], [0.55, 0.88], [0.59, 0.91]]);
const deckZin = kf([[0.335, 0.14], [0.5, 0.14], [0.6, 0.15]]);
const deckZ = (x, y) => {
  const yb = p1TopY(x) - 0.012;
  const yt = deckTopY(x);
  const zo = p1Surface(x, p1TopY(x)) - 0.008;
  const zi = deckZin(x);
  const t = clamp((y - yb) / Math.max(0.01, yt - yb), 0, 1.25);
  return zo - (zo - zi) * Math.pow(t, 0.85);
};
const DECK = {
  outline: [
    [0.335, 0.784, C], [0.42, 0.803], [0.5, 0.828], [0.56, 0.862], [0.594, 0.903, C],
    [0.55, 0.88], [0.5, 0.866], [0.42, 0.862], [0.335, 0.864, C],
  ],
  surface: deckZ,
};
// inner cover round the steering head (matte black): a wall just inside the
// deck's inner edge, standing up to the top clamp
const innerZ = (x, y) => 0.12 + 0.11 * clamp((x - 0.33) / 0.35, 0, 1) - 0.25 * Math.max(0, y - 0.84);
const INNER = {
  outline: [[0.66, 0.9, C], [0.56, 0.885], [0.46, 0.874], [0.38, 0.87], [0.33, 0.87, C], [0.325, 0.8], [0.33, 0.78, C], [0.45, 0.8], [0.56, 0.83], [0.66, 0.86]],
  surface: (x, y) => {
    const a = innerZ(x, y);
    const b = Math.min(p1Surface(x, y) - 0.01, x < 0.6 ? deckZ(x, y) - 0.006 : 1);
    return b - soft(b - a, 0.004);
  },
};
// under the tank front: a recessed black panel with an oval plug (both side
// photos), cut out of the side cover
const POCKET = [[0.188, 0.842, C], [0.25, 0.849], [0.304, 0.856, C], [0.318, 0.848], [0.29, 0.818], [0.262, 0.801, C], [0.2, 0.795], [0.184, 0.803, C]];

// matte black back wall of the vent between P1, P2 and the louvres (deeper
// at the rear so it stays behind the louvre plate)
// (v16: with the two openings both side photos show behind the radiator,
// where the bike is open right through; the dark bar between them is a
// bracket on the radiator's end tank)
const LINER = {
  outline: [[0.525, 0.752, C], [0.5, 0.68], [0.42, 0.58], [0.34, 0.5], [0.3, 0.455], [0.215, 0.47, C], [0.205, 0.63, C], [0.3, 0.7], [0.4, 0.74]],
  holes: [[[0.273, 0.574, C], [0.298, 0.576, C], [0.33, 0.6545, C], [0.306, 0.651, C]], [[0.3325, 0.605, C], [0.343, 0.616], [0.3535, 0.636], [0.3555, 0.6555, C], [0.3375, 0.653, C], [0.3415, 0.644]]],
  surface: (x, y) => sideW(x, y) - 0.034 - 0.03 * clamp((0.34 - x) / 0.06, 0, 1),
};

// right and left mouldings traced separately (the left one is built on the
// right side and mirrored)
function sidePanelLR(defR, defL, mat, matL, name, opts = {}) {
  const build = (def) => buildPanel({ outline: def.outline, holes: def.holes || [], surface: def.surface, creases: def.creases || [], uv: sideUV, roll: 0.006, flange: 0.006, spacing: 0.012, ...opts });
  const grp = new THREE.Group();
  grp.name = name;
  grp.add(mesh(build(defR), mat, name + 'Right'), mesh(mirrorZ(build(defL)), matL || mat, name + 'Left'));
  return grp;
}

function sidePanel(def, mat, matL, name, opts = {}) {
  const g = buildPanel({ outline: def.outline, holes: def.holes || [], surface: def.surface, creases: def.creases || [], uv: sideUV, roll: 0.006, flange: 0.006, spacing: 0.012, ...opts });
  const grp = new THREE.Group();
  grp.name = name;
  const r = mesh(g, mat, name + 'Right');
  const l = mesh(mirrorZ(g), matL || mat, name + 'Left');
  grp.add(r, l);
  return grp;
}

function bellyPan(M) {
  // joins the two lower fairings under the radiator and the headers; behind
  // x 0.12 the bottom is open and the exhaust collector shows below the
  // fairing edge (side photos)
  const xs = linspace(0.12, 0.392, 10);
  const rings = xs.map((x) => {
    const y = p4BottomY(x) + 0.004;
    const z = p4Surface(x, y) - 0.004;
    const d = 0.003;
    return mirrorRing([[x, y - d, 0], [x, y - d * 0.97, z * 0.5], [x, y - d * 0.66, z * 0.85], [x, y - d * 0.2, z * 0.98], [x, y + 0.004, z]]);
  });
  return mesh(loft(rings, { su: 3, sv: 2 }), M.plastic, 'BellyPan');
}

// ===========================================================================
// Front fender, mirrors, front signals and reflectors, instruments
// ===========================================================================
function buildFender(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontFender';
  // Traced from the side and close-up studio photos: a short, faceted shell
  // over the tyre (pointed front tip at x 0.855, y 0.585; crest ~0.62 just
  // ahead of the fork) whose sides flare out into broad flanks that run down
  // in front of the fork sliders and carry the reflectors.
  const angs = linspace(61, 112, 22).map((a) => a * DEG);
  const rings = angs.map((a, i) => {
    const t = i / (angs.length - 1); // 0 front tip -> 1 rear
    const k = 0.3 + 0.7 * smooth(0, 0.3, t) - 0.08 * smooth(0.85, 1, t);
    const f = smooth(0.52, 0.78, t); // flare towards the flanks
    const r0 = 0.317 + 0.009 * (1 - smooth(0, 0.2, t)); // front lip kicks up
    const half = [
      [0, r0 + 0.004], [0.028 * k, r0 + 0.002], [0.05 * k, r0 - 0.004], [0.066 * k, r0 - 0.017],
      [0.072 * k + 0.03 * f, r0 - 0.03 - 0.008 * f], [0.074 * k + 0.044 * f, r0 - 0.036 - 0.026 * f],
    ];
    return mirrorRing(half.map(([z, r]) => [FA.x + r * Math.cos(a), FA.y + r * Math.sin(a), z]));
  });
  grp.add(mesh(loft(rings, { su: 3, sv: 2, creaseCols: [3, 7] }), M.primary, 'Fender'));
  // green flanks in front of the fork sliders, from the shell down to just
  // above the axle, each with a round amber reflector
  const fins = [];
  const refl = [];
  const slots = [];
  for (const s of [-1, 1]) {
    const path = [];
    for (let i = 0; i <= 8; i++) {
      const sAx = lerp(0.3, 0.125, i / 8);
      const p = forkAt(sAx).addScaledVector(PF, 0.064 - 0.006 * (i / 8));
      p.z = s * 0.113;
      path.push(p);
    }
    fins.push(sweep(path, (t) => rrect(lerp(0.066, 0.05, t), 0.008, 0.003, 2), { steps: 16, up: PF.clone() }));
    const rp = forkAt(0.18).addScaledVector(PF, 0.068);
    const r = new THREE.CylinderGeometry(0.0125, 0.0125, 0.005, 28);
    r.rotateX(Math.PI / 2);
    r.translate(rp.x, rp.y, s * 0.1185);
    refl.push(r);
    // dark louvre slot in the shell's flank, just ahead of the fork
    const a = 94 * DEG;
    const sl = rbox(0.03, 0.009, 0.004, 0.002);
    sl.rotateZ(a - Math.PI / 2 - 0.25);
    sl.translate(FA.x + 0.3 * Math.cos(a), FA.y + 0.3 * Math.sin(a), s * 0.093);
    slots.push(sl);
  }
  grp.add(mesh(merge(fins), M.primary, 'FenderStays'));
  grp.add(mesh(merge(refl), M.amber, 'ForkReflectors'));
  grp.add(mesh(merge(slots), M.plastic, 'FenderVents'));
  return grp;
}

// Louvred vents behind the mid panels, where hot air leaves the radiator:
// a black frame with vertical slats angled rearwards (traced from the 3/4
// studio photo: x 0.13-0.255, y 0.545-0.63, just inside the fairing).
function buildRadiatorVents(M) {
  const frame = [];
  const slats = [];
  const x0 = 0.132;
  const x1 = 0.254;
  const yb = (x) => 0.545 + 0.02 * (x - x0) / (x1 - x0);
  const yt = (x) => 0.628 - 0.004 * (x - x0) / (x1 - x0);
  for (const s of [-1, 1]) {
    const z = s * 0.192;
    // dark back plate and a frame round the opening
    frame.push(place(rbox(x1 - x0 + 0.01, 0.092, 0.004, 0.0015), { p: [(x0 + x1) / 2, 0.588, s * 0.18] }));
    frame.push(sweep([v3(x0, yb(x0), z), v3(x1, yb(x1), z), v3(x1, yt(x1), z), v3(x0, yt(x0), z), v3(x0, yb(x0), z)], () => rrect(0.006, 0.014, 0.002, 1), { steps: 4, up: v3(0, 0, 1), spline: false }));
    // vertical slats, each turned 35 deg so they read as louvres
    const n = 9;
    for (let i = 1; i < n; i++) {
      const x = lerp(x0, x1, i / n);
      const h = yt(x) - yb(x) - 0.004;
      slats.push(place(rbox(0.0035, h, 0.013, 0.001), { p: [x, (yt(x) + yb(x)) / 2, z - s * 0.003], r: [0, s * 0.6, 0] }));
    }
  }
  const grp = new THREE.Group();
  grp.name = 'RadiatorVents';
  grp.add(mesh(merge(frame), M.plastic, 'VentFrames'));
  grp.add(mesh(merge(slats), M.plasticGloss, 'VentSlats'));
  return grp;
}

// recessed panel under the tank front with its oval plug (see POCKET)
function buildFairingSlots(M) {
  const g = buildPanel({ outline: SLIT_BACK, surface: (x, y) => p4Surface(x, y) - 0.012, roll: 0, flange: 0, spacing: 0.008, edgeStep: 0.004 });
  const grp = new THREE.Group();
  grp.name = 'FairingSlots';
  grp.add(mesh(g, M.ventDark, 'FairingSlotRight'), mesh(mirrorZ(g), M.ventDark, 'FairingSlotLeft'));
  return grp;
}

// dark tray under the tank's lower edge, so that no light shows between the
// tank, the covers and the seat
function buildTankUnder(M) {
  const row = [[0.33, 0.862, 0.075], ...['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'].map((k) => PT[k]), [-0.21, 0.748, 0.085]];
  const pos = [];
  const idx = [];
  row.forEach(([x, y, z], i) => {
    const d = i < 3 ? 0.03 : 0.018;
    pos.push(x - (i < 2 ? 0.02 : 0), y + 0.004, z - d, x - (i < 2 ? 0.02 : 0), y - 0.03, z - 0.012, x + 0.004, y - 0.085, z - 0.022);
    if (i) for (const k of [0, 1]) {
      const a = 3 * i + k;
      idx.push(a - 3, a, a - 2, a, a + 1, a - 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const grp = new THREE.Group();
  grp.name = 'TankTray';
  grp.add(mesh(g, M.ventDark, 'TankTrayRight'), mesh(mirrorZ(g), M.ventDark, 'TankTrayLeft'));
  return grp;
}

function buildTankPocket(M) {
  const grp = new THREE.Group();
  grp.name = 'TankPocket';
  const grow = (pts, k) => {
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    return pts.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, p[2] || 0]);
  };
  const floor = buildPanel({ outline: grow(POCKET, 1.06), surface: (x, y) => p3Z(x, y) - 0.008, roll: 0, flange: 0, spacing: 0.006, edgeStep: 0.003 });
  // plug hole: a six-sided rim; open on the right, filled on the left
  const RIM = [[0.205, 0.815, C], [0.2285, 0.8085, C], [0.257, 0.8155, C], [0.2665, 0.8275, C], [0.252, 0.8385, C], [0.2275, 0.8365, C]];
  const ring = buildPanel({ outline: RIM, holes: [grow(RIM, 0.74)], surface: (x, y) => p3Z(x, y) - 0.004, roll: 0.0012, flange: 0.004, spacing: 0.004, edgeStep: 0.002 });
  const disc = buildPanel({ outline: grow(RIM, 0.88), surface: (x, y) => p3Z(x, y) - 0.0045, roll: 0, flange: 0, spacing: 0.004, edgeStep: 0.002 });
  // one child per side so the exploded view can part them like the covers
  for (const [side, f] of [['Right', (g) => g], ['Left', mirrorZ]]) {
    const sg = new THREE.Group();
    sg.name = 'TankPocket' + side;
    sg.add(mesh(f(floor), M.ventDark, 'TankPocketFloor' + side));
    sg.add(mesh(f(ring), side === 'Left' ? M.plugDark : M.plugRim, 'TankPocketPlug' + side));
    sg.add(mesh(f(disc), side === 'Left' ? M.plugDark : M.ventDark, 'TankPocketPlugFace' + side));
    grp.add(sg);
  }
  return grp;
}

// ===========================================================================
export function buildBodywork(M) {
  const grp = new THREE.Group();
  grp.name = 'Bodywork';
  const R = M.decalSide;
  const Lm = M.decalSideL;
  const nose = cowl.buildNose(M);
  grp.add(nose);
  grp.add(cockpit.buildCowlBolts(M, nose.getObjectByName('UpperCowl').geometry));
  grp.add(cowl.buildWindscreen(M));
  grp.add(cockpit.buildInstruments(M));
  grp.add(cockpit.buildHood(M));
  grp.add(cockpit.buildDash(M));
  grp.add(cowl.buildSideCowls(M, R, Lm));
  grp.add(buildTankPocket(M));
  grp.add(buildTankUnder(M));
  grp.add(sidePanelLR(P4R, P4L, M.decalLower, M.decalLowerL, 'LowerFairing', { flange: 0.012 }));
  grp.add(buildFairingSlots(M));
  grp.add(sidePanel(DECK, M.dashPanel, M.dashPanel, 'InnerDeck', { roll: 0.004, flange: 0.008, spacing: 0.008 }));
  grp.add(sidePanel(INNER, M.plastic, M.plastic, 'InnerCover', { roll: 0.004, flange: 0.01 }));
  grp.add(sidePanel(LINER, M.ventDark, M.ventDark, 'FairingLiner', { roll: 0, flange: 0, spacing: 0.02 }));
  grp.add(bellyPan(M));
  // the tank is plain primary paint down to its lower edge (the wordmark is
  // a decal); it no longer samples the side artwork, which left a black band
  grp.add(rearBody.buildTank(M));
  grp.add(rearBody.buildSeats(M));
  grp.add(rearBody.buildTail(M, R, Lm));
  grp.add(rearBody.buildTailEnd(M));
  grp.add(sculptedFender(M));
  grp.add(cockpit.buildMirrors(M));
  grp.add(buildRadiatorVents(M));
  return grp;
}
