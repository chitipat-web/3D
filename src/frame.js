// Frame, sub-frame, swing-arm, rear suspension, chain, foot controls.
import * as THREE from 'three';
import { buildCastings } from './castings.js';
import { DEG, kf, sweep, rrect, shape, extrude, rbox, cyl, rod, tube, place, merge, loft, mirrorZ, flipGeometry } from './geom.js';
import { RA, PIVOT, SPROCKET_F, CHAIN_Z, CHAIN_RF, CHAIN_RR, TEETH, steerAt, S_LOWER_CLAMP, S_UPPER_CLAMP } from './layout.js';
import { mesh } from './chassis.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);

function beam(A, B, w, h, r = 0.005) {
  const len = A.distanceTo(B);
  const g = rbox(len, h, w, r);
  const dir = new THREE.Vector3().subVectors(B, A).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir));
  const m = A.clone().add(B).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

// Flat plate from a 2-D outline in the XY plane at depth z.
function plate(pts, z, thick, holes = [], bevel = 0.0015) {
  return extrude(shape(pts, holes), thick, bevel, 1, 6).translate(0, 0, z);
}

// Box-section arm built from constant-x cross-sections: rounded rectangles in
// the z-y plane spanning bot(x)..top(x) and zIn(x)..zOut(x). dent(x, y) pushes
// the outer face in (cast scallops). Right side; mirror for the left.
function sectionArm(xs, { top, bot, zIn, zOut, r = 0.012, dent = null, nFace = 10, bevel = null }) {
  const rings = xs.map((x) => {
    const y0 = bot(x);
    const y1 = top(x);
    const z0 = zIn(x);
    const z1 = zOut(x);
    const rr = Math.min(r, (y1 - y0) * 0.45, (z1 - z0) * 0.45);
    const ring = [];
    const arc = (cz, cy, a0) => {
      for (let k = 1; k < 4; k++) {
        const a = a0 + (k / 4) * (Math.PI / 2);
        ring.push([x, cy + rr * Math.sin(a), cz + rr * Math.cos(a)]);
      }
    };
    // (bevel: the top of the outer face chamfered in, so it catches the
    // light as a bright band along the arm, as in the 3/4 photos)
    const bv = bevel ? THREE.MathUtils.clamp(bevel(x), 0.004, (y1 - y0) * 0.4) : 0;
    const nF = bevel ? nFace - 2 : nFace;
    for (let k = 0; k <= nF; k++) {
      const y = y0 + rr + ((y1 - rr - bv - y0 - rr) * k) / nF;
      ring.push([x, y, z1 - (dent ? dent(x, y) : 0)]);
    }
    if (bevel) ring.push([x, y1 - rr - bv * 0.5, z1 - bv * 0.375], [x, y1 - rr, z1 - bv * 0.75]);
    arc(z1 - rr - bv * 0.75, y1 - rr, 0);
    ring.push([x, y1, z1 - rr - bv * 0.75], [x, y1 + 0.002, (z0 + z1) / 2], [x, y1, z0 + rr]);
    arc(z0 + rr, y1 - rr, Math.PI / 2);
    for (let k = 0; k <= 3; k++) ring.push([x, y1 - rr - ((y1 - y0 - 2 * rr) * k) / 3, z0]);
    arc(z0 + rr, y0 + rr, Math.PI);
    ring.push([x, y0, z0 + rr], [x, y0 - 0.002, (z0 + z1) / 2], [x, y0, z1 - rr]);
    arc(z1 - rr, y0 + rr, (3 * Math.PI) / 2);
    return ring;
  });
  let g = loft(rings, { closed: true, su: 1, sv: 2 });
  // outward-facing skin: the outer-face normal must point to +z
  const mid = Math.floor(rings.length / 2) * 2 * rings[0].length + 5;
  if (g.attributes.normal.getZ(mid) < 0) g = flipGeometry(g);
  const cap = (ring, dir) => {
    const c = ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length, a[2] + p[2] / ring.length], [0, 0, 0]);
    const pos = [...c];
    ring.forEach((p) => pos.push(...p));
    const idx = [];
    for (let k = 0; k < ring.length; k++) idx.push(0, 1 + k, 1 + ((k + 1) % ring.length));
    let cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
    cg.setIndex(idx);
    cg.computeVertexNormals();
    if (cg.attributes.normal.getX(0) * dir < 0) cg = flipGeometry(cg);
    return cg;
  };
  return merge([g, cap(rings[0], 1), cap(rings[rings.length - 1], -1)]);
}

export function buildFrame(M) {
  const grp = new THREE.Group();
  grp.name = 'Frame';
  const parts = [];
  // headstock between the triple clamps
  {
    const a = steerAt(S_LOWER_CLAMP + 0.022);
    const b = steerAt(S_UPPER_CLAMP - 0.012);
    parts.push(rod(a, b, 0.031, 24));
  }
  for (const s of [-1, 1]) {
    // main spar: headstock -> around the cylinder head -> pivot casting
    // (traced from the naked-chassis photo: top edge (0.34, 0.86) to
    // (-0.1, 0.68), lower edge (0.3, 0.725) to (0.0, 0.625))
    const path = [
      v3(0.445, 0.8, s * 0.03),
      v3(0.39, 0.797, s * 0.085),
      v3(0.3, 0.785, s * 0.135),
      v3(0.16, 0.737, s * 0.152),
      v3(0.02, 0.683, s * 0.152),
      v3(-0.085, 0.652, s * 0.13),
      v3(-0.13, 0.635, s * 0.12),
    ];
    parts.push(
      sweep(path, (t) => rrect(THREE.MathUtils.lerp(0.135, 0.09, t), THREE.MathUtils.lerp(0.05, 0.042, t), 0.012, 3), {
        steps: 40,
        up: UP,
      })
    );
    // front engine hanger: cast plate under the spar down to the head mount,
    // just outside the cylinder head (v16: re-traced from the naked-chassis
    // photo; its front edge is the rear edge of the see-through gap behind
    // the radiator)
    parts.push(plate([[0.25, 0.552], [0.258, 0.576], [0.267, 0.6], [0.275, 0.62], [0.284, 0.64], [0.294, 0.662], [0.312, 0.68], [0.345, 0.692], [0.372, 0.718], [0.33, 0.738], [0.27, 0.724], [0.236, 0.672], [0.214, 0.62], [0.196, 0.565], [0.186, 0.528], [0.198, 0.506], [0.226, 0.51], [0.25, 0.53]], s * 0.158, 0.016, [], 0.003));

  }
  // cross member behind the engine (shock top mount)
  parts.push(place(rbox(0.06, 0.07, 0.24, 0.01), { p: [-0.11, 0.625, 0] }));
  parts.push(place(rbox(0.05, 0.05, 0.24, 0.01), { p: [-0.15, 0.355, 0] }));
  parts.push(place(rbox(0.035, 0.035, 0.24, 0.008), { p: [-0.16, 0.272, 0] }));
  grp.add(mesh(merge(parts), M.frame, 'MainFrame'));

  // ---- sub-frame (seat rails) and pillion peg hangers
  const sub = [];
  for (const s of [-1, 1]) {
    // upper rail runs inside the tail cowl
    sub.push(sweep([v3(-0.12, 0.65, s * 0.1), v3(-0.3, 0.728, s * 0.078), v3(-0.45, 0.785, s * 0.074), v3(-0.6, 0.866, s * 0.07), v3(-0.74, 0.93, s * 0.055)], (t) =>
      rrect(0.03, 0.022, 0.006, 2), { steps: 24, up: UP }));
    sub.push(sweep([v3(-0.17, 0.668, s * 0.12), v3(-0.33, 0.68, s * 0.118), v3(-0.45, 0.745, s * 0.1), v3(-0.56, 0.808, s * 0.085)], (t) => rrect(0.026, 0.022, 0.006, 2), {
      steps: 18,
      up: UP,
    }));
  }
  sub.push(place(rbox(0.03, 0.025, 0.15, 0.006), { p: [-0.6, 0.866, 0] }));
  sub.push(place(rbox(0.03, 0.025, 0.12, 0.006), { p: [-0.74, 0.93, 0] }));
  grp.add(mesh(merge(sub), M.frame, 'SubFrame'));

  // pillion peg hangers: two slim tapered cast struts a side that splay out
  // from the sub-frame bolts to the peg casting (triangulated from the 3/4
  // and side photos), and folded ribbed pegs
  const hangers = [];
  const pegs = [];
  const pegBolts = [];
  for (const s of [-1, 1]) {
    const J = v3(-0.546, 0.597, s * 0.196);
    const B1 = v3(-0.334, 0.677, s * 0.13);
    const B2 = v3(-0.413, 0.727, s * 0.131);
    // I-section struts: a web with two proud edges
    const strut = (A, C, bow) => {
      const mid = A.clone().lerp(C, 0.5);
      mid.y += bow;
      const path = [A, mid, C];
      const sec = (t) => {
        const h = THREE.MathUtils.lerp(0.0105, 0.0085, t) + 0.004 * Math.pow(Math.abs(2 * t - 1), 4);
        const w = 0.0062;
        const g = 0.0028;
        return [[-h, -w], [h, -w], [h, -w * 0.55], [h * 0.62, -g], [h * 0.62, g], [h, w * 0.55], [h, w], [-h, w], [-h, w * 0.55], [-h * 0.62, g], [-h * 0.62, -g], [-h, -w * 0.55]].map(([a, b]) => [a, b]);
      };
      return sweep(path, sec, { steps: 20, up: UP });
    };
    hangers.push(strut(B1, J, -0.006), strut(B2, J, -0.004));
    for (const b of [B1, B2]) hangers.push(place(cyl(0.0165, 0.0175, 0.014, 28), { r: [Math.PI / 2, 0, 0], p: [b.x, b.y, b.z - s * 0.002] }));
    // casting at the junction with the peg's fork, and the bungee hook
    hangers.push(place(rbox(0.036, 0.034, 0.024, 0.007), { p: [-0.556, 0.59, s * 0.197], r: [0, 0, 0.55] }));
    hangers.push(place(rbox(0.03, 0.02, 0.022, 0.005), { p: [-0.572, 0.576, s * 0.205], r: [0, 0, 0.75] }));
    hangers.push(tube([v3(-0.56, 0.604, s * 0.19), v3(-0.552, 0.628, s * 0.196), v3(-0.538, 0.63, s * 0.198), v3(-0.528, 0.606, s * 0.19)], 0.0032, 18, 8));
    // peg: a flat tapered bar with ribs across its face, folded up
    const p0 = v3(-0.561, 0.6, s * 0.212);
    const p1 = v3(-0.576, 0.676, s * 0.229);
    pegs.push(sweep([p0, p0.clone().lerp(p1, 0.5), p1], (t) => rrect(0.02 - 0.006 * t, 0.014 - 0.004 * t, 0.0045, 3), { steps: 10, up: v3(1, 0, 0) }));
    const d = p1.clone().sub(p0).normalize();
    for (let i = 0; i < 8; i++) {
      const c = p0.clone().lerp(p1, 0.28 + 0.085 * i);
      pegs.push(beam(c.clone().add(v3(-0.0095 + 0.003 * (i / 8), 0, 0)).addScaledVector(d, -0.0012), c.clone().add(v3(-0.0095 + 0.003 * (i / 8), 0, 0)).addScaledVector(d, 0.0012), 0.012, 0.0035, 0.0008));
    }
    pegBolts.push(place(cyl(0.0052, 0.0052, 0.03, 12), { r: [Math.PI / 2, 0, 0], p: [-0.561, 0.592, s * 0.208] }));
    for (const b of [B1, B2]) {
      pegBolts.push(place(cyl(0.0108, 0.0115, 0.006, 24), { r: [Math.PI / 2, 0, 0], p: [b.x, b.y, b.z + s * 0.0075] }));
    }
    if (s > 0) {
      // silencer bracket: rubber bush and its big hexagon-socket bolt
      hangers.push(place(cyl(0.0195, 0.0205, 0.03, 28), { r: [Math.PI / 2, 0, 0], p: [-0.594, 0.567, 0.187] }));
      hangers.push(sweep([v3(-0.594, 0.567, 0.185), v3(-0.62, 0.55, 0.178), v3(-0.64, 0.532, 0.172)], () => rrect(0.034, 0.012, 0.004, 2), { steps: 8, up: UP }));
      pegBolts.push(place(cyl(0.0125, 0.0135, 0.009, 24), { r: [Math.PI / 2, 0, 0], p: [-0.594, 0.567, 0.206] }));
    }
  }
  const sockets = [];
  for (const s of [-1, 1]) for (const [x, y, z, r] of [[-0.334, 0.677, 0.1411, 0.0058], [-0.413, 0.727, 0.1421, 0.0058], ...(s > 0 ? [[-0.594, 0.567, 0.2106, 0.007]] : [])]) sockets.push(place(cyl(r, r, 0.0012, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, s * z] }));
  grp.add(mesh(merge(hangers), M.frame, 'PillionHangers'));
  grp.add(mesh(merge(pegs), M.rubber, 'PillionPegs'));
  grp.add(mesh(merge(pegBolts), M.bolt, 'PillionPegMounts'));
  grp.add(mesh(merge(sockets), M.engineDark, 'HangerBoltSockets'));

  // rear hugger: ribbed black shell over the front of the rear tyre
  {
    const ringsH = [];
    for (let i = 0; i <= 16; i++) {
      const a = (18 + (80 * i) / 16) * DEG;
      const r = 0.3265 + 0.004 * Math.sin((Math.PI * i) / 16) + (i % 4 === 2 ? 0.003 : 0);
      const w = THREE.MathUtils.lerp(0.092, 0.07, Math.pow(i / 16, 2));
      const half = [[r, 0], [r - 0.004, 0.45 * w], [r - 0.016, 0.8 * w], [r - 0.034, w], [r - 0.07 + 0.045 * (i / 16), w * 1.01]];
      const P = ([q, z]) => [RA.x + q * Math.cos(a), RA.y + q * Math.sin(a), z];
      ringsH.push([...half.slice(1).reverse().map(([q, z]) => P([q, -z])), ...half.map(P)]);
    }
    const g = loft(ringsH, { su: 1, sv: 2 });
    const hug = mesh(g, M.plastic, 'RearHugger');
    grp.add(hug);
  }

  // black inner fender / battery box under the seat, between the sub-frame
  // rails (v16: kept up behind the seat side covers; both side photos show
  // daylight below the sub-frame, above the swing-arm)
  grp.add(
    mesh(
      extrude(shape([[-0.165, 0.775], [-0.38, 0.792], [-0.408, 0.765], [-0.404, 0.722], [-0.33, 0.705], [-0.22, 0.703], [-0.165, 0.708]]), 0.17, 0.01, 2, 4),
      M.plastic,
      'InnerFender'
    )
  );
  // frame bolts seen in the side photos, all bright: the big bolt in the
  // gusset, the lower pivot boss, the sub-frame / hanger bolt, the gusset's
  // front bolt, the front engine mount bolt and (v18) the two on the casting
  // below the pivot; and the polished swing-arm
  // pivot caps (a round cap with a hex socket, 3/4 photo)
  const bolts = [];
  for (const s of [-1, 1]) {
    for (const [x, y, z, r] of [[0.2, 0.522, 0.168, 0.012]]) {
      bolts.push(place(cyl(r, r, 0.008, 18), { r: [Math.PI / 2, 0, 0], p: [x, y, s * z] }));
      bolts.push(place(cyl(r * 0.6, r * 0.6, 0.01, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, s * (z + 0.002)] }));
    }
  }
  grp.add(mesh(merge(bolts), M.bolt, 'EngineMountBolts'));
  buildCastings(M, grp, mesh, PIVOT);
  return grp;
}

export function buildSwingarm(M) {
  const grp = new THREE.Group();
  grp.name = 'Swingarm';
  const parts = [];
  // Cast arms, side profile traced from the 2019 studio side photo: tall at
  // the front (about 20 cm), tapering to the axle, the top of the outer face
  // chamfered so it catches the light (3/4 photos). They sit inside the
  // frame at the pivot and step out behind it.
  const XS = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const prof = {
    top: kf([[-0.115, 0.455], [-0.16, 0.465], [-0.23, 0.488], [-0.31, 0.522], [-0.36, 0.542], [-0.395, 0.553], [-0.43, 0.551], [-0.475, 0.529], [-0.52, 0.498], [-0.572, 0.459], [-0.644, 0.406], [-0.7, 0.369], [-0.735, 0.352], [-0.76, 0.34]]),
    bot: kf([[-0.115, 0.394], [-0.16, 0.383], [-0.22, 0.37], [-0.341, 0.343], [-0.394, 0.329], [-0.483, 0.31], [-0.572, 0.292], [-0.626, 0.282], [-0.7, 0.273], [-0.74, 0.277], [-0.76, 0.29]]),
    zIn: kf([[-0.115, 0.07], [-0.2, 0.078], [-0.27, 0.108], [-0.34, 0.112], [-0.755, 0.112]]),
    zOut: kf([[-0.115, 0.104], [-0.2, 0.107], [-0.27, 0.146], [-0.34, 0.151], [-0.6, 0.15], [-0.755, 0.146]]),
    r: 0.014,
    bevel: kf([[-0.115, 0.01], [-0.3, 0.024], [-0.62, 0.02], [-0.755, 0.012]]),
  };
  // right arm: a shallow scoop in its outer face
  parts.push(
    sectionArm(XS(-0.115, -0.76, 40), {
      ...prof,
      dent: (x, y) => {
        const e = ((x + 0.375) / 0.085) ** 2 + ((y - 0.455) / 0.05) ** 2;
        return e < 1 ? 0.011 * Math.pow(1 - e, 0.6) : 0;
      },
    })
  );
  // left arm (v19, naked-chassis photo): the chain window, a rounded slot
  // through the arm at x -0.478..-0.325, y 0.421..0.519, through which the
  // chain's upper run shows; the arm is built round it as four pieces
  {
    const W0 = -0.29;
    const W1 = -0.443;
    const WM = 0.455;
    const WH = 0.048;
    const half = (x) => {
      const d = Math.min(x - W1, W0 - x);
      return d <= 0 ? 0 : d >= WH ? WH : Math.sqrt(WH * WH - (WH - d) ** 2);
    };
    const left = [
      sectionArm(XS(-0.115, W0, 9), prof),
      sectionArm(XS(W0, W1, 24), { ...prof, bot: (x) => WM + half(x) }),
      sectionArm(XS(W0, W1, 24), { ...prof, top: (x) => WM - half(x), bevel: null }),
      sectionArm(XS(W1, -0.76, 20), prof),
    ];
    parts.push(mirrorZ(merge(left)));
  }
  // pivot tube
  parts.push(place(cyl(0.034, 0.034, 0.2, 24), { r: [Math.PI / 2, 0, 0], p: [PIVOT.x, PIVOT.y, 0] }));
  // cross member + linkage boss
  parts.push(place(rbox(0.08, 0.075, 0.25, 0.012), { p: [-0.215, 0.425, 0], r: [0, 0, -0.15] }));
  parts.push(place(rbox(0.06, 0.05, 0.08, 0.01), { p: [-0.23, 0.37, 0] }));
  grp.add(mesh(merge(parts), M.frame, 'SwingarmBody'));

  // chain adjusters + axle nut
  const adj = [];
  for (const s of [-1, 1]) {
    // machined axle block with a round recess, and its adjuster bolt
    adj.push(place(rbox(0.04, 0.044, 0.012, 0.0025), { p: [RA.x - 0.006, RA.y - 0.002, s * 0.156], r: [0, 0, -0.17] }));
    adj.push(place(new THREE.TorusGeometry(0.0148, 0.0014, 8, 32), { p: [RA.x - 0.006, RA.y - 0.002, s * 0.1622] }));
    adj.push(rod(v3(RA.x + 0.01, RA.y + 0.002, s * 0.153), v3(RA.x + 0.036, RA.y + 0.007, s * 0.153), 0.0042, 10));
  }
  adj.push(place(cyl(0.0125, 0.0135, 0.006, 6), { r: [Math.PI / 2, 0, 0], p: [RA.x - 0.006, RA.y - 0.002, 0.164] }));
  adj.push(place(cyl(0.0105, 0.0115, 0.006, 24), { r: [-Math.PI / 2, 0, 0], p: [RA.x - 0.006, RA.y - 0.002, -0.164] }));
  grp.add(mesh(merge(adj), M.alu, 'ChainAdjusters'));

  // chain slider / guard (black plastic) on the left
  const guard = [];
  guard.push(place(rbox(0.3, 0.012, 0.03, 0.004), { p: [-0.28, 0.452, -0.108], r: [0, 0, -0.14] }));
  grp.add(mesh(merge(guard), M.plastic, 'ChainSlider'));
  // (v19: no rear hugger: the 3/4 rear photo shows the top of the tyre bare)
  // chain guard: a blade over the upper run as it reaches the sprocket (left),
  // standing clear above the arm (traced from the side photo)
  {
    const yt = kf([[-0.49, 0.468], [-0.59, 0.455], [-0.697, 0.446], [-0.777, 0.43], [-0.834, 0.417]]);
    const yb = kf([[-0.49, 0.44], [-0.59, 0.4], [-0.69, 0.385], [-0.72, 0.4], [-0.75, 0.414], [-0.834, 0.4155]]);
    const rings = [];
    for (let i = 0; i <= 16; i++) {
      const x = -0.49 - (0.344 * i) / 16;
      const y = yt(x);
      rings.push([[x, y - 0.006, -0.088], [x, y, -0.096], [x, y + 0.002, -0.11], [x, y - 0.0015, -0.12], [x, Math.min(yb(x), y - 0.003), -0.1235]]);
    }
    grp.add(mesh(loft(rings, { su: 2, sv: 2 }), M.plastic, 'ChainGuard'));
  }
  return { grp };
}

// External tangent points between two circles (upper/lower runs).
function tangentRuns(c1, r1, c2, r2) {
  const d = c2.clone().sub(c1);
  const L = d.length();
  const base = Math.atan2(d.y, d.x);
  const off = Math.acos((r1 - r2) / L);
  const up = base + off; // normal angle for the upper run
  const dn = base - off;
  const p = (c, r, a) => v3(c.x + r * Math.cos(a), c.y + r * Math.sin(a), 0);
  return { upper: [p(c1, r1, up), p(c2, r2, up)], lower: [p(c1, r1, dn), p(c2, r2, dn)], up, dn };
}


// Links of the chain, moved `shift` links along its path (the upper run goes
// forward). Inner and outer links alternate, so the pattern repeats every two.
// fine: plates with a waist and riveted pins, for the bike standing still.
export function chainLinks(shift = 0, fine = false) {
  const F = v3(SPROCKET_F.x, SPROCKET_F.y, 0);
  const R = v3(RA.x, RA.y, 0);
  const rf = CHAIN_RF;
  const rr = CHAIN_RR;
  const t = tangentRuns(R, rr, F, rf);
  // build a closed polyline: rear sprocket arc (back side) -> run -> front arc -> run
  const pts = [];
  const arc = (c, r, a0, a1, n) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push(v3(c.x + r * Math.cos(a), c.y + r * Math.sin(a), 0));
    }
  };
  // t.up is measured from R towards F; the upper run touches R at angle t.up
  let aRupper = t.up;
  let aRlower = t.dn;
  // rear arc goes from lower tangent around the back to the upper tangent
  let a0 = aRlower;
  let a1 = aRupper;
  while (a1 < a0) a1 += Math.PI * 2;
  // we want the arc around the rear (angles near PI); choose the long way if needed
  const midA = (a0 + a1) / 2;
  if (Math.cos(midA) > 0) a1 -= Math.PI * 2;
  arc(R, rr, a0, a1, 40);
  // upper run to front sprocket
  const fu = t.upper[1];
  const fl = t.lower[1];
  const aFu = Math.atan2(fu.y - F.y, fu.x - F.x);
  let aFl = Math.atan2(fl.y - F.y, fl.x - F.x);
  // front arc from upper tangent forward around to lower tangent (clockwise around the front)
  let b0 = aFu;
  let b1 = aFl;
  while (b1 > b0) b1 -= Math.PI * 2;
  if (Math.cos((b0 + b1) / 2) < 0) b1 += Math.PI * 2;
  arc(F, rf, b0, b1, 16);
  // lower run back to the rear sprocket, sagging with the chain's slack
  // (v19: both side photos show it hanging below the straight line)
  const lr0 = pts[pts.length - 1].clone();
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    pts.push(lr0.clone().lerp(pts[0], t).add(v3(0, -0.015 * 4 * t * (1 - t), 0)));
  }
  pts.push(pts[0].clone());
  // resample by pitch
  const pitch = 0.015875;
  const seg = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i].distanceTo(pts[i + 1]);
    seg.push(l);
    total += l;
  }
  const n = Math.round(total / pitch);
  const step = total / n;
  const at = (dist) => {
    let d = (dist + shift * step) % total;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i]) {
        const p = pts[i].clone().lerp(pts[i + 1], d / seg[i]);
        const dir = pts[i + 1].clone().sub(pts[i]).normalize();
        return { p, dir };
      }
      d -= seg[i];
    }
    return { p: pts[0].clone(), dir: v3(1, 0, 0) };
  };
  const plates = [];
  const rollers = [];
  let kinds = null;
  if (fine) {
    kinds = [0.0061, 0.0056].map((r) => {
      const out = [];
      for (const s of [1, -1]) {
        for (let i = 0; i <= 5; i++) {
          const a = s * (-1.05 + (2.1 * i) / 5);
          out.push([s * (step / 2 + r * Math.cos(a)), s * r * Math.sin(a) * s]);
        }
        out.push([s * step * 0.17, s * r * 0.72], [-s * step * 0.17, s * r * 0.72]);
      }
      return extrude(shape(out), 0.0016, 0.0003, 1, 1);
    });
  }
  for (let i = 0; i < n; i++) {
    const { p, dir } = at(i * step + step / 2);
    const ang = Math.atan2(dir.y, dir.x);
    const outer = i % 2 === 0;
    for (const s of [-1, 1]) {
      if (fine) {
        const z = CHAIN_Z + s * (outer ? 0.0095 : 0.0074);
        plates.push(kinds[outer ? 0 : 1].clone().rotateZ(ang).translate(p.x, p.y, z));
        if (outer) for (const e of [-1, 1]) rollers.push(place(cyl(0.0027, 0.0027, 0.0012, 8), { r: [Math.PI / 2, 0, 0], p: [p.x + (e * dir.x * step) / 2, p.y + (e * dir.y * step) / 2, z + s * 0.0012] }));
        continue;
      }
      const g = new THREE.BoxGeometry(step * 1.22, outer ? 0.0118 : 0.011, 0.0016);
      g.rotateZ(ang);
      g.translate(p.x, p.y, CHAIN_Z + s * (outer ? 0.0095 : 0.0072));
      plates.push(g);
    }
    const r = at(i * step);
    rollers.push(place(cyl(0.0051, 0.0051, 0.016, 6, true), { r: [Math.PI / 2, 0, 0], p: [r.p.x, r.p.y, CHAIN_Z] }));
  }
  return { plates: merge(plates), rollers: merge(rollers), pitch: step };
}

// the front sprocket, on its shaft
export function frontSprocket() {
  const rf = CHAIN_RF;
  const teeth = TEETH[0];
  const sp = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const da = (Math.PI * 2) / teeth;
    sp.push([(rf - 0.006) * Math.cos(a0), (rf - 0.006) * Math.sin(a0)]);
    sp.push([(rf + 0.003) * Math.cos(a0 + da * 0.35), (rf + 0.003) * Math.sin(a0 + da * 0.35)]);
    sp.push([(rf + 0.003) * Math.cos(a0 + da * 0.6), (rf + 0.003) * Math.sin(a0 + da * 0.6)]);
    sp.push([(rf - 0.006) * Math.cos(a0 + da * 0.9), (rf - 0.006) * Math.sin(a0 + da * 0.9)]);
  }
  return extrude(shape(sp), 0.007, 0.0005, 1, 3).translate(SPROCKET_F.x, SPROCKET_F.y, CHAIN_Z);
}

export function buildChain(M) {
  const grp = new THREE.Group();
  grp.name = 'Drive';
  const { plates, rollers } = chainLinks(0, true);
  grp.add(mesh(plates, M.chain, 'ChainPlates'));
  grp.add(mesh(rollers, M.chainPin, 'ChainRollers'));
  grp.add(mesh(frontSprocket(), M.sprocket, 'FrontSprocket'));
  return grp;
}

export function buildRearShock(M) {
  const grp = new THREE.Group();
  grp.name = 'RearShock';
  const top = v3(-0.115, 0.6, 0);
  const bot = v3(-0.205, 0.37, 0);
  const dir = bot.clone().sub(top).normalize();
  grp.add(mesh(merge([rod(top, top.clone().addScaledVector(dir, 0.12), 0.023, 20), rod(top.clone().addScaledVector(dir, 0.1), bot, 0.008, 12)]), M.engineDark, 'ShockBody'));
  // spring coil
  const coil = [];
  const turns = 7;
  const L = top.distanceTo(bot) - 0.05;
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir);
  for (let i = 0; i <= turns * 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const h = 0.03 + (L - 0.04) * (i / (turns * 24));
    coil.push(v3(0.031 * Math.cos(a), h, 0.031 * Math.sin(a)).applyQuaternion(q).add(top));
  }
  grp.add(mesh(tube(coil, 0.0048, turns * 24, 8), M.engineDark, 'ShockSpring'));
  // Bottom-link Uni-Trak (v18): a triangular rocker under the swing arm
  // carrying the shock's lower eye, and twin tie-rods forward to the
  // frame's lower mount below the pivot (they fill the dark space under
  // the pivot that both side photos show)
  const link = [];
  const RK = [[-0.205, 0.372], [-0.256, 0.352], [-0.222, 0.31]];
  for (const z of [-0.028, 0.028]) {
    link.push(plate([[-0.2, 0.382], [-0.215, 0.384], [-0.262, 0.362], [-0.266, 0.346], [-0.232, 0.302], [-0.214, 0.302], [-0.198, 0.362]], z, 0.012, [], 0.002));
  }
  for (const z of [-0.046, 0.046]) link.push(beam(v3(RK[2][0], RK[2][1], z), v3(-0.16, 0.274, z), 0.012, 0.022));
  for (const [x, y] of [...RK, [-0.16, 0.274]]) link.push(place(cyl(0.009, 0.009, 0.11, 14), { r: [Math.PI / 2, 0, 0], p: [x, y, 0] }));
  grp.add(mesh(merge(link), M.frame, 'Linkage'));
  return grp;
}

export function buildFootControls(M) {
  const grp = new THREE.Group();
  grp.name = 'FootControls';
  const alu = [];
  const black = [];
  const rub = [];
  const hang = [];
  // (v14, re-traced from both side photos and checked through the 3/4
  // photos: the slanted heel plate sits higher and further back than
  // before, and the peg pivots 4.5 cm further back under its lower tip)
  for (const s of [-1, 1]) {
    const z = s * 0.158;
    // machined heel plate
    const outline = [[-0.384, 0.541], [-0.376, 0.55], [-0.36, 0.549], [-0.3, 0.519], [-0.262, 0.493], [-0.232, 0.468], [-0.223, 0.458], [-0.232, 0.45], [-0.247, 0.448], [-0.253, 0.436], [-0.259, 0.418], [-0.27, 0.409], [-0.282, 0.413], [-0.296, 0.429], [-0.34, 0.45], [-0.35, 0.462], [-0.37, 0.498], [-0.386, 0.526]];
    // two long tapered windows and two short ones, all pointing to the tip
    const holes = [
      [[-0.3577, 0.5254], [-0.3547, 0.5254], [-0.3333, 0.5129], [-0.3310, 0.5078], [-0.3325, 0.5055], [-0.3350, 0.5058], [-0.3477, 0.5134]],
      [[-0.3662, 0.5152], [-0.3632, 0.5149], [-0.3468, 0.5014], [-0.3428, 0.4943], [-0.3444, 0.4918], [-0.3471, 0.4924], [-0.3543, 0.4990]],
      [[-0.3206, 0.5049], [-0.3176, 0.5055], [-0.3101, 0.5002], [-0.3061, 0.4926], [-0.3082, 0.4901], [-0.3111, 0.4910], [-0.3179, 0.4963]],
      [[-0.3400, 0.4819], [-0.3367, 0.4830], [-0.3289, 0.4804], [-0.3234, 0.4743], [-0.3242, 0.4710], [-0.3272, 0.4714], [-0.3352, 0.4752]],
    ];
    alu.push(plate(outline, z, 0.01, holes, 0.0015));
    // its two bolts into the hanger
    for (const [x, y] of [[-0.234, 0.4585], [-0.27, 0.42]]) alu.push(place(cyl(0.006, 0.006, 0.005, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, z + s * 0.007] }));
    // cast hanger (v18, traced through the 3/4 photo): two arms from
    // the peg pivot forward to bolts on the frame's pivot section at
    // (-0.197, 0.452) and (-0.185, 0.37), the heel plate on its upper arm
    const hz = z - s * 0.004;
    hang.push(plate([[-0.176, 0.466], [-0.205, 0.472], [-0.25, 0.452], [-0.283, 0.418], [-0.304, 0.398], [-0.304, 0.377], [-0.284, 0.37], [-0.2, 0.353], [-0.174, 0.36], [-0.17, 0.412]], hz, 0.012, [[[-0.202, 0.44], [-0.262, 0.408], [-0.205, 0.381]]], 0.002));
    for (const [x, y] of [[-0.197, 0.452], [-0.185, 0.37]]) alu.push(place(cyl(0.0068, 0.0068, 0.006, 6), { r: [Math.PI / 2, 0, 0], p: [x, y, hz + s * 0.008] }));
    // footpeg: swept back and up a little (3/4 photo), ribbed rubber, a
    // bright pivot pin
    const low = s < 0 ? 0.02 : 0;
    const pegA = v3(-0.29 + low * 0.5, 0.39 - low, z + s * 0.005);
    const pegB = v3(-0.322 + low * 0.5, 0.4 - low, z + s * 0.082);
    const pegDir = pegB.clone().sub(pegA).normalize();
    alu.push(rod(pegA, pegA.clone().lerp(pegB, 0.6), 0.0105, 14));
    rub.push(rod(pegA.clone().lerp(pegB, 0.35), pegB, 0.0122, 14));
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.TorusGeometry(0.0122, 0.0016, 6, 16);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), pegDir));
      const c = pegA.clone().lerp(pegB, 0.42 + 0.13 * i);
      ring.translate(c.x, c.y, c.z);
      rub.push(ring);
    }
    alu.push(place(cyl(0.0055, 0.0055, 0.034, 10), { p: [pegA.x, pegA.y, pegA.z + s * 0.008] }));
    if (s > 0) {
      // brake pedal: a straight flat polished bar down and forward to a
      // serrated toe pad (3/4 photo)
      const p0 = v3(-0.29, 0.39, z + s * 0.017);
      const p1 = v3(-0.2, 0.319, z + s * 0.024);
      alu.push(sweep([p0, p1], () => rrect(0.006, 0.016, 0.002, 2), { steps: 2, up: v3(0, 0, 1), spline: false }));
      alu.push(place(rbox(0.032, 0.012, 0.042, 0.003), { p: [-0.197, 0.317, z + s * 0.042], r: [0, 0, -0.12] }));
      for (let k = 0; k < 5; k++) rub.push(place(rbox(0.0024, 0.002, 0.036, 0.0008), { p: [-0.209 + 0.006 * k, 0.3245 - 0.0007 * k, z + s * 0.042], r: [0, 0, -0.12] }));
    } else {
      // gear lever: a flat polished bar forward to the rubber toe peg, and
      // its short arm up to the bolt on the hanger
      const piv = v3(-0.2694, 0.3399, -0.1764);
      const front = v3(-0.172, 0.3222, -0.181);
      const bar = () => rrect(0.006, 0.0125, 0.0022, 2);
      alu.push(sweep([piv, front], bar, { steps: 2, up: v3(0, 0, 1), spline: false }));
      alu.push(sweep([piv.clone().add(v3(-0.001, -0.004, 0)), v3(-0.2659, 0.3661, -0.1705)], () => rrect(0.007, 0.016, 0.003, 2), { steps: 2, up: v3(0, 0, 1), spline: false }));
      for (const [x, y, z, r] of [[-0.2694, 0.3399, -0.179, 0.009], [-0.2659, 0.3661, -0.173, 0.0095], [-0.172, 0.3222, -0.181, 0.0085]]) alu.push(place(cyl(r, r, 0.011, 24), { r: [Math.PI / 2, 0, 0], p: [x, y, z] }));
      alu.push(place(cyl(0.0055, 0.0055, 0.004, 6), { r: [Math.PI / 2, 0, 0], p: [-0.2659, 0.3661, -0.1805] }));
      rub.push(rod(v3(-0.1715, 0.3218, -0.186), v3(-0.1695, 0.319, -0.219), 0.0088, 18));
      alu.push(rod(v3(-0.1695, 0.319, -0.219), v3(-0.1687, 0.3188, -0.2225), 0.0062, 18));
      // stay behind the lever
      alu.push(place(cyl(0.0115, 0.0115, 0.008, 28), { r: [Math.PI / 2, 0, 0], p: [-0.2905, 0.34, -0.166] }));
    }
  }
  // rear brake fluid reservoir on the right (v17: right-side and 3/4
  // photos): a pale translucent cup in front of the frame's pivot section,
  // above the crankcase, on a black bracket, with a black cap; its hose runs
  // down and back to the master cylinder behind the brake pedal
  const cup = [];
  cup.push(place(rbox(0.044, 0.03, 0.024, 0.006), { p: [-0.082, 0.527, 0.15] }));
  black.push(place(rbox(0.03, 0.007, 0.02, 0.003), { p: [-0.086, 0.545, 0.15] }));
  black.push(place(rbox(0.012, 0.036, 0.006, 0.002), { p: [-0.108, 0.53, 0.137] }));
  // (the hose drops inside the frame's pivot section, out of sight)
  black.push(tube([v3(-0.072, 0.512, 0.145), v3(-0.1, 0.475, 0.1), v3(-0.2, 0.405, 0.098), v3(-0.245, 0.375, 0.13), v3(-0.255, 0.367, 0.148)], 0.0042, 24, 8));
  black.push(place(cyl(0.011, 0.011, 0.05, 12), { r: [0, 0, 1.1], p: [-0.262, 0.362, 0.152] }));
  // gear-change linkage (v18, left and naked-chassis photos): a short rod
  // from the lever's front end, nearly level, forward to the shift arm on
  // the gearbox shaft just under the sprocket cover, with bright rod ends
  const g0 = v3(-0.186, 0.318, -0.168);
  const g1 = v3(-0.078, 0.321, -0.152);
  alu.push(rod(g0, g1, 0.0045, 8));
  for (const p of [g0, g1]) alu.push(place(new THREE.SphereGeometry(0.0075, 10, 8), { p: [p.x, p.y, p.z] }));
  alu.push(rod(g1, v3(-0.058, 0.327, -0.15), 0.0055, 8));
  // side stand (left, folded): pivot bolt under the engine at x -0.14, the
  // leg tucked up level with the chain's lower run (left photo)
  black.push(sweep([v3(-0.143, 0.266, -0.15), v3(-0.27, 0.274, -0.165), v3(-0.385, 0.281, -0.17)], (t) => rrect(0.02, 0.016, 0.005, 2), { steps: 10, up: UP }));
  black.push(place(rbox(0.05, 0.012, 0.035, 0.004), { p: [-0.395, 0.279, -0.17] }));
  black.push(place(cyl(0.017, 0.017, 0.03, 16), { r: [Math.PI / 2, 0, 0], p: [-0.143, 0.268, -0.145] }));
  alu.push(place(cyl(0.0095, 0.0095, 0.007, 6), { r: [Math.PI / 2, 0, 0], p: [-0.143, 0.268, -0.163] }));
  grp.add(mesh(merge(alu), M.alu, 'Rearsets'));
  grp.add(mesh(merge(rub), M.rubber, 'PegRubbers'));
  grp.add(mesh(merge(cup), M.fluidCup, 'RearReservoir'));
  // (cast, painted like the frame: in the side photos the hangers blend
  // into the frame behind them)
  grp.add(mesh(merge(hang), M.frame, 'RearsetHangers'));
  grp.add(mesh(merge(black), M.frame, 'SideStand'));
  return grp;
}

export { beam, plate, sectionArm };
