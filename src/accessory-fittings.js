// More accessories: exhausts, controls, guards, lights and the things that are
// strapped, clamped or rolled up to the bike. Generic shapes without any
// maker's design or marks, on the model's own mounts (metres).
import * as THREE from 'three';
import { loft, sweep, merge, mergeGeometries, mirrorZ, flipGeometry, cyl, rod, tube, extrude, shape, circlePts, place, rbox, rrect, lerp, smooth, kf } from './geom.js';
import { both, stand, lathe, weave, weaveRound, facing, shooter, heatTint, drape } from './accessory-parts.js';
import { onBar, turned } from './controls.js';
import { FA, RA, SD, PF, OFFSET, FORK_Z, S_UPPER_CLAMP, steerAt } from './layout.js';

const { clamp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const flat = (outline, z, t, holes = [], bevel = 0.0012) => extrude(shape(outline, holes), t, bevel, 2, 8).translate(0, 0, z); // a plate standing along the bike
const pin = (x, y, z, s, prof, seg = 28) => lathe(prof, seg).rotateX((s * Math.PI) / 2).translate(x, y, z); // turned part along z, outwards on side s
const round = (pts, r, seg = 5) => { // polygon with rounded corners
  const out = [];
  pts.forEach(([x, y], i) => {
    const [px, py] = pts[(i + pts.length - 1) % pts.length];
    const [qx, qy] = pts[(i + 1) % pts.length];
    const a = [px - x, py - y];
    const b = [qx - x, qy - y];
    const [la, lb] = [Math.hypot(...a), Math.hypot(...b)];
    const d = Math.min(r, la * 0.45, lb * 0.45);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      const [u, v] = [(1 - t) ** 2, t ** 2];
      out.push([x + (a[0] / la) * d * u + (b[0] / lb) * d * v, y + (a[1] / la) * d * u + (b[1] / lb) * d * v]);
    }
  });
  return out;
};

// ------------------------------------------------------------- exhausts
// Short megaphone for the track: it ends beside the footpeg. a: its front end,
// d: its axis, run: the pipe in front of it, hang: the arm it hangs from.
const SHORT = {
  a: V(-0.372, 0.327, 0.172), d: V(-0.86, 0.47, 0.13).normalize(),
  run: [V(-0.262, 0.236, 0.095), V(-0.298, 0.262, 0.126), V(-0.334, 0.296, 0.154)], hang: [V(-0.352, 0.525, 0.166), V(-0.4, 0.5, 0.176)], up: V(1, 0, 0),
};
export const shortEnd = ({ a, d } = SHORT) => [a.clone().addScaledVector(d, 0.262), d, 0.0396];
export function shortCan({ a, d, run, hang, up } = SHORT) {
  const at = (s) => a.clone().addScaledVector(d, s);
  const turn = (prof, seg = 56) => stand(lathe(prof, seg), a, d);
  const body = turn([[0.0275, -0.012], [0.03, 0], [0.034, 0.02], [0.0445, 0.075], [0.0485, 0.105], [0.0495, 0.13], [0.0495, 0.232]]);
  const cone = turn([[0.0495, 0.232], [0.0515, 0.2325], [0.0515, 0.246], [0.049, 0.262], [0.0445, 0.274], [0.0425, 0.2755], [0.0405, 0.273], [0.0395, 0.262], [0.0385, 0.236]]);
  const bands = merge([turn([[0.0495, 0.108], [0.0512, 0.1085], [0.0512, 0.1195], [0.0495, 0.12]]), turn([[0.0495, 0.222], [0.0512, 0.2225], [0.0512, 0.2315], [0.0495, 0.232]])]);
  const mesh = turn([[0.0385, 0.236], [0.03, 0.232], [0.0001, 0.231]]); // the net across the end
  const pts = [...run, at(-0.02), at(0.0)];
  const pipe = tube(pts, 0.0258, 64, 28);
  heatTint(pipe, (i) => 0.45 + 0.5 * pipe.attributes.uv.getX(i));
  const p = body.attributes.position;
  heatTint(body, (i) => clamp(0.98 - 0.36 * smoothstep(V(p.getX(i), p.getY(i), p.getZ(i)).sub(a).dot(d), -0.01, 0.11), 0, 1));
  const steel = [turn([[0.0262, -0.03], [0.0295, -0.029], [0.0298, -0.012], [0.029, -0.01], [0.0262, -0.0095]], 40)];
  // springs across the joint, and the strap up to the footpeg hanger
  for (const q of [0.6, 2.7]) {
    const n = V(0, 0, 1).applyAxisAngle(d, q);
    const helix = [];
    for (let i = 0; i <= 80; i++) helix.push(at(lerp(-0.034, 0.012, i / 80)).addScaledVector(n, 0.036 + 0.0032 * Math.cos((i / 80) * TAU * 8)).addScaledVector(d.clone().cross(n), 0.0032 * Math.sin((i / 80) * TAU * 8)));
    steel.push(tube(helix, 0.0008, 200, 6), ...[-0.037, 0.014].map((s) => stand(cyl(0.0024, 0.003, 0.014, 10), at(s).addScaledVector(n, 0.031), n)));
  }
  const strap = turn([[0.0497, 0.15], [0.0515, 0.1505], [0.0515, 0.1735], [0.0497, 0.174]]);
  const top = at(0.162).addScaledVector(V(0.45, 0.89, -0.1).normalize(), 0.052);
  const arm = sweep([...hang, top], (t) => rrect(lerp(0.022, 0.018, t), 0.005, 0.002, 2), { steps: 12, up });
  const bolts = [stand(cyl(0.0052, 0.0056, 0.006, 6), hang[0].clone().add(V(-0.003, -0.001, 0.006)), V(0, 0, 1)), stand(cyl(0.0048, 0.0052, 0.005, 6), top.clone().add(V(0, 0, 0.004)), V(0, 0.2, 1))];
  return { body, cone: weave(cone), bands, mesh, pipe, steel: merge(steel), strap: merge([strap, arm]), bolts: merge(bolts) };
}

// Four titanium headers into two into one, in place of the stock ones and the
// box under the engine. To go on another bike: back: how much further back its
// engine sits, lift: how much higher its belly pan, tuck: how much closer the
// outlet runs to the middle.
export function headers({ back = 0, lift = 0, tuck = 0 } = {}) {
  const pipes = [];
  const rings = [];
  const flanges = [];
  const bolts = [];
  const join = [0.075, 0.1775];
  [-0.105, -0.035, 0.035, 0.105].forEach((z, k) => {
    const fan = [0.022, 0.008, -0.008, -0.022][k];
    const to = z < 0 ? -0.024 : 0.024;
    const p0 = V(0.2325, 0.539, z);
    const pts = [p0, V(0.266, 0.523, z), V(0.279, 0.46, z), V(0.282, 0.4, z * 0.97), V(0.298 + 0.6 * fan, 0.34, z * 0.93), V(0.31 + fan, 0.29, z * 0.88), V(0.296 + fan, 0.247, z * 0.8), V(0.262 + 0.5 * fan, 0.213, z * 0.68), V(0.2, 0.188, lerp(z * 0.5, to, 0.4)), V(0.13, 0.179, lerp(z * 0.35, to, 0.75)), V(...join, to)];
    const g = tube(pts, 0.0192, 96, 22);
    heatTint(g, (i) => 0.08 + 0.72 * g.attributes.uv.getX(i));
    pipes.push(g);
    // beads where the bends are welded together
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    for (const t of [0.16, 0.34, 0.5, 0.64, 0.8]) rings.push(new THREE.TorusGeometry(0.0193, 0.0011, 6, 40).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), c.getTangentAt(t))).translate(...c.getPointAt(t).toArray()));
    const n = c.getTangentAt(0.02);
    flanges.push(stand(cyl(0.0265, 0.0265, 0.006, 32), c.getPointAt(0.03), n));
    for (const s of [1, -1]) bolts.push(stand(cyl(0.0046, 0.005, 0.009, 6), c.getPointAt(0.035).add(V(0.0, 0.0, s * 0.0285)), n), stand(cyl(0.0095, 0.0095, 0.0055, 20), c.getPointAt(0.03).add(V(0, 0, s * 0.027)), n));
  });
  for (const s of [1, -1]) {
    const g = tube([V(0.09, 0.1778, s * 0.024), V(0.04, 0.177, s * 0.021), V(-0.02, 0.178, s * 0.013), V(-0.07, 0.18, s * 0.006 + 0.004)], 0.0238, 40, 26);
    heatTint(g, (i) => 0.74 + 0.1 * g.attributes.uv.getX(i));
    pipes.push(g);
  }
  const one = tube([V(-0.05, 0.179, 0.004), V(-0.11, 0.183, 0.016), V(-0.17, 0.194, 0.044), V(-0.222, 0.213, 0.073), V(-0.262, 0.236, 0.095), V(-0.275, 0.246, 0.106)], 0.0275, 60, 30);
  heatTint(one, (i) => 0.84 + 0.14 * one.attributes.uv.getX(i));
  pipes.push(one);
  rings.push(new THREE.TorusGeometry(0.0277, 0.0013, 6, 44).rotateY(Math.PI / 2 - 0.15).translate(-0.056, 0.179, 0.005));
  const all = { pipes: mergeGeometries(pipes), welds: merge(rings), steel: merge(flanges), bolts: merge(bolts) };
  for (const g of Object.values(all)) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - back, p.getY(i) + lift * (1 - smooth(0.22, 0.42, p.getY(i))), p.getZ(i) - tuck * smooth(-0.06, -0.24, p.getX(i)));
  }
  return all;
}

// ------------------------------------------------------------- bodywork
// Catch pan for the race track: closes the bottom between the lower panels.
// low: its underside, wide: half its width, high: its upper edge, all along the bike
const PAN = {
  low: [[-0.34, 0.196], [-0.322, 0.158], [-0.28, 0.134], [-0.1, 0.13], [0.2, 0.129], [0.34, 0.133], [0.388, 0.147], [0.404, 0.172]],
  wide: [[-0.34, 0.066], [-0.28, 0.092], [-0.1, 0.108], [0.1, 0.118], [0.3, 0.12], [0.404, 0.112]],
  high: [[-0.34, 0.214], [-0.28, 0.206], [-0.12, 0.204], [0, 0.199], [0.2, 0.184], [0.32, 0.17], [0.404, 0.176]],
};
export function bellyPan({ low, wide, high } = PAN) {
  const [lo, w, hi] = [low, wide, high].map(kf);
  const xs = [0.404, 0.398, 0.388, 0.365, 0.33, 0.27, 0.2, 0.12, 0.04, -0.04, -0.12, -0.2, -0.26, -0.295, -0.318, -0.332, -0.34];
  const rows = xs.map((x) => {
    const [y0, y1, z1] = [lo(x), hi(x), w(x)];
    const half = [[0, 0], [0.35, 0], [0.66, 0.02], [0.84, 0.14], [0.95, 0.42], [1, 1]].map(([a, b]) => [x, lerp(y0, y1, b), z1 * a]);
    return half.slice(1).reverse().map(([a, b, c]) => [a, b, -c]).concat(half);
  });
  const g = facing(loft(rows, { su: 3, sv: 4 }), V(0.05, 0.24, 0));
  // rolled lip all round the top edge, two drain plugs underneath
  const last = rows[0].length - 1;
  const lip = tube([...rows.map((r) => r[0]), ...rows.slice().reverse().map((r) => r[last])].map((p) => V(...p)), 0.0028, 200, 8, true);
  const plugs = [-0.16, 0.24].map((x) => stand(lathe([[0.0001, 0.004], [0.007, 0.004], [0.0085, 0.0028], [0.0085, -0.001]], 20), V(x, lo(x) + 0.001, 0), V(0, -1, 0)));
  return { shell: weave(g, 0.03), lip, plugs: merge(plugs) };
}

// Carbon guards moulded over the flanks of the swing arm: the arm is felt from
// the side for its outline, and the skin laid on it.
// between: how far along the arm the plates go
export function armGuards(arm, between = [-0.66, -0.3]) {
  const one = (s) => {
    const to = Math.max(-0.22, between[1] + 0.05);
    const box = s > 0 ? [[-0.7, 0.24, 0.02], [to, 0.6, 0.2]] : [[-0.7, 0.24, -0.2], [to, 0.6, -0.02]];
    const shoot = shooter([arm], box);
    const hit = (x, y) => {
      const h = shoot(V(x, y, s * 0.4), V(0, 0, -s));
      return h && Math.abs(h.p.z) > 0.095;
    };
    const xs = [...Array(19)].map((_, i) => lerp(...between, i / 18));
    const edge = xs.map((x) => {
      let best = null;
      let from = null;
      for (let y = 0.27; y < 0.56; y += 0.003) {
        if (hit(x, y)) from ??= y;
        else if (from !== null) {
          if (!best || y - from > best[1] - best[0]) best = [from, y - 0.003];
          from = null;
        }
      }
      return best;
    });
    const ok = xs.map((x, i) => [x, edge[i]]).filter(([, e]) => e && e[1] - e[0] > 0.03);
    if (ok.length < 6) return null;
    const lo = kf(ok.map(([x, e]) => [x, e[0] + 0.009]));
    const hi = kf(ok.map(([x, e]) => [x, e[1] - 0.009]));
    const [x0, x1] = [ok[0][0] + 0.012, ok[ok.length - 1][0] - 0.012];
    return drape([arm], (u, v) => {
      const x = lerp(x0, x1, u);
      const y = lerp(lo(x), hi(x), v);
      return { from: V(x, y, s * 0.4), dir: V(0, 0, -s), uv: [x / 0.026, y / 0.026] };
    }, 48, 16, box, 0.0024);
  };
  return [one(1), one(-1)].filter(Boolean);
}

// Race numbers: a plate laid on each side panel. cowls: [right, left]
// at: the middle of the plate on the panel, its size, and how much it climbs
export function numberPlates(cowls, { x = 0.355, y = 0.497, w = 0.15, h = 0.12, climb = -0.1 } = {}) {
  return [1, -1].map((s, k) => drape([cowls[k]], (u, v) => {
    const [a, b] = [(u - 0.5) * w, (v - 0.5) * h];
    const r = 0.018; // rounded corners
    const e = Math.max(0, Math.abs(a) - w / 2 + r);
    const cut = e > 0 ? r - Math.sqrt(Math.max(0, r * r - e * e)) : 0;
    const bb = b * (1 - cut / (h / 2));
    return { from: V(x + a + 0.24 * bb, y + bb + climb * a, s * 0.5), dir: V(0, 0, -s), uv: [s > 0 ? u : 1 - u, bb / h + 0.5] };
  }, 30, 24, s > 0 ? [[0.1, 0.3, 0.05], [0.6, 0.7, 0.3]] : [[0.1, 0.3, -0.3], [0.6, 0.7, -0.05]], 0.0012));
}

// ------------------------------------------------------------- hand controls
// a frame on the top yoke: u forward, z right, h up the steering axis
const yoke = (h, u, z) => steerAt(S_UPPER_CLAMP + h).addScaledVector(PF, u).setZ(z);
const onYoke = (g) => g.applyMatrix4(new THREE.Matrix4().makeBasis(PF, V(0, 0, -1), SD)).translate(...steerAt(S_UPPER_CLAMP).toArray());

export function topYoke() {
  const R = 0.0362;
  const right = [];
  for (let i = 0; i <= 22; i++) {
    const a = (-64 + (262 * i) / 22) * (Math.PI / 180);
    right.push([OFFSET + R * Math.cos(a), FORK_Z + R * Math.sin(a)]);
  }
  right.push([-0.004, 0.06], [-0.026, 0.04], [-0.043, 0.024]);
  const outline = [...right, [-0.046, 0], ...right.slice().reverse().map(([u, v]) => [u, -v])];
  const holes = [];
  for (const s of [1, -1]) {
    holes.push(circlePts(OFFSET, s * FORK_Z, 0.0268, 40, true));
    const slot = round([[0.001, 0.032], [0.026, 0.034], [0.031, 0.06], [0.012, 0.062]].map(([u, v]) => [u, s * v]), 0.006);
    holes.push(slot);
  }
  const plate = onYoke(extrude(shape(outline, holes), 0.0135, 0.0016, 2, 8));
  const boss = [1, -1].map((s) => onYoke(lathe([[0.0268, -0.0115], [0.0355, -0.0115], [0.0362, -0.0105], [0.0362, 0.0085], [0.0352, 0.0098], [0.0268, 0.0098], [0.0268, -0.0115]], 56).rotateX(Math.PI / 2).translate(OFFSET, s * FORK_Z, 0)));
  // pinch bolts across the rear of each boss
  const bolts = [];
  for (const s of [1, -1]) {
    const c = yoke(0, OFFSET - 0.0372, s * (FORK_Z - 0.004));
    bolts.push(...[-0.0062, 0.0062].map((h) => stand(cyl(0.0044, 0.0044, 0.022, 16), c.clone().addScaledVector(SD, h).add(V(0, 0, s * 0.008)), V(0, 0, 1))));
  }
  // the stem nut: castellated, with a bore through it
  const nut = [stand(lathe([[0.0072, 0.006], [0.0178, 0.006], [0.0188, 0.0072], [0.0188, 0.0165], [0.0176, 0.018], [0.0112, 0.0184], [0.0104, 0.0176], [0.0104, 0.008], [0.0072, 0.0075]], 48), steerAt(S_UPPER_CLAMP), SD)];
  for (let k = 0; k < 6; k++) nut.push(stand(rbox(0.0062, 0.0075, 0.0056, 0.0012).translate(0.0155, 0.0195, 0).rotateY((k / 6) * TAU), steerAt(S_UPPER_CLAMP), SD));
  return { plate: merge([plate, ...boss]), nut: merge(nut), bolts: merge(bolts) };
}

// lock-on grips: ribbed rubber between two anodised collars
export function grips() {
  const prof = [[0.0152, 0.128]];
  for (let t = 0.129; t < 0.2235; t += 0.0063) prof.push([0.0171, t], [0.0171, t + 0.0036], [0.0157, t + 0.0044], [0.0157, t + 0.0055]);
  prof.push([0.0171, 0.2245], [0.0152, 0.2255]);
  const ring = (t) => turned([[0.0125, t], [0.0181, t], [0.0186, t + 0.0008], [0.0186, t + 0.0092], [0.0181, t + 0.01], [0.0125, t + 0.01]], 40);
  const screw = (t) => stand(cyl(0.0026, 0.0026, 0.0016, 6), onBar(t + 0.005, 0.0186, 0), onBar(t, 1, 0).sub(onBar(t, 0, 0)));
  return { rubber: merge(both(turned(prof, 40))), rings: merge([...both(ring(0.1175)), ...both(ring(0.226))]), screws: merge([...both(screw(0.1175)), ...both(screw(0.226))]) };
}

// guards that keep another bike's bar off the levers
export function leverGuards() {
  const clampRing = turned([[0.0168, 0.262], [0.0232, 0.262], [0.0238, 0.263], [0.0238, 0.281], [0.0232, 0.282], [0.0168, 0.282]], 44);
  const path = [onBar(0.272, 0, -0.02), onBar(0.2775, -0.002, -0.045), onBar(0.2765, -0.008, -0.085), onBar(0.264, -0.014, -0.117), onBar(0.236, -0.018, -0.1345), onBar(0.196, -0.019, -0.1395)];
  const up = onBar(0, 1, 0).sub(onBar(0, 0, 0));
  const arm = sweep(path, (t) => rrect(lerp(0.0076, 0.0058, t), lerp(0.0155, 0.0115, smoothstep(t, 0.1, 1)) * (t > 0.97 ? 0.8 : 1), 0.0022, 3), { steps: 48, up });
  const tip = new THREE.SphereGeometry(0.0062, 18, 12).scale(1, 1, 1).translate(...path[5].toArray());
  const bolt = stand(cyl(0.0036, 0.0036, 0.003, 16), onBar(0.272, 0.0245, -0.004), up);
  return { arm: merge([...both(arm), ...both(tip)]), clamp: merge(both(clampRing)), bolts: merge(both(bolt)) };
}

// Round mirrors on the bar ends. They look back at the rider's eyes.
export function barMirrors() {
  const eye = V(-0.12, 1.22, 0);
  const c = onBar(0.33, 0.052, -0.012);
  const back = V(-1, 0, 0.0).lerp(eye.clone().sub(c).normalize(), 0.5).normalize();
  const clampRing = turned([[0.0168, 0.262], [0.0212, 0.262], [0.0218, 0.263], [0.0218, 0.279], [0.0212, 0.28], [0.0168, 0.28]], 44);
  const cup = stand(lathe([[0.0001, -0.016], [0.018, -0.0155], [0.036, -0.0132], [0.0445, -0.0095], [0.0462, -0.006], [0.0462, -0.0012], [0.0452, 0.0002], [0.0425, 0.0005]], 56), c, back);
  const glass = stand(lathe([[0.0425, 0.0005], [0.0424, -0.0004], [0.0001, 0.0006]], 48), c, back);
  const arm = sweep([onBar(0.271, 0.016, 0), onBar(0.276, 0.03, -0.004), onBar(0.296, 0.042, -0.013), c.clone().addScaledVector(back, -0.012)], (t) => rrect(lerp(0.012, 0.009, t), lerp(0.012, 0.008, t), 0.003, 3), { steps: 24, up: V(1, 0, 0) });
  const joint = new THREE.SphereGeometry(0.0085, 20, 14).translate(...c.clone().addScaledVector(back, -0.018).toArray());
  return { shell: merge([...both(cup), ...both(arm), ...both(joint)]), ring: merge(both(clampRing)), glass: merge(both(glass)) };
}

// Plates over the holes the stock mirrors leave in the nose.
// at: the middle of the mirror's foot, the way out of the cowl there and the
// way along it, on the right-hand side; wide: times the usual width
export function blockOffs(nose, { at = [0.709, 0.915, 0.139], out = [0.35, 0.72, 0.6], along = [-0.86, 0.5, 0], wide = 1 } = {}) {
  const one = (s) => {
    const side = ([x, y, z]) => V(x, y, s * z);
    const n = side(out).normalize();
    const e1 = side(along).cross(n).cross(n).normalize(); // along the cowl
    const e2 = n.clone().cross(e1);
    const c = side(at);
    const half = kf([[0, 0.0085], [0.12, 0.0135], [0.5, 0.0165], [0.88, 0.0135], [1, 0.0085]]);
    const plate = drape([nose], (u, v) => {
      const a = (u - 0.5) * 0.084;
      const b = (v * 2 - 1) * half(u) * wide;
      return { from: c.clone().addScaledVector(e1, a).addScaledVector(e2, b).addScaledVector(n, 0.05), dir: n.clone().negate(), uv: [a / 0.026, b / 0.026] };
    }, 26, 14, s > 0 ? [[0.55, 0.8, 0], [0.85, 1.02, 0.25]] : [[0.55, 0.8, -0.25], [0.85, 1.02, 0]], 0.0028);
    const bolts = [];
    const shoot = shooter([nose], [[0.55, 0.8, -0.25], [0.85, 1.02, 0.25]]);
    for (const a of [-0.026, 0.026]) {
      const h = shoot(c.clone().addScaledVector(e1, a).addScaledVector(n, 0.05), n.clone().negate());
      if (h) bolts.push(stand(lathe([[0.0001, 0.0036], [0.0036, 0.0036], [0.0052, 0.0026], [0.0056, 0.0006], [0.0056, -0.002]], 20), h.p.addScaledVector(h.n, 0.0024), h.n));
    }
    return { plate, bolts };
  };
  const r = [one(1), one(-1)];
  return { plates: r.map((q) => q.plate).filter(Boolean), bolts: r.flatMap((q) => q.bolts) };
}

// quarter-turn filler cap, in the cap's own frame (y out of the tank)
export function fuelCap() {
  const ring = [lathe([[0.0398, 0.0002], [0.0402, 0.0052], [0.0414, 0.0062], [0.0585, 0.0056], [0.0602, 0.0044], [0.0606, 0.002], [0.0606, -0.003]], 84)];
  const screws = [];
  const dark = [];
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * TAU;
    const [x, z] = [0.0505 * Math.cos(a), 0.0505 * Math.sin(a)];
    screws.push(place(lathe([[0.0001, 0.0024], [0.0036, 0.0024], [0.0044, 0.0016], [0.0046, 0]], 20), { p: [x, 0.006, z] }));
    dark.push(place(cyl(0.0021, 0.0021, 0.0006, 6), { p: [x, 0.0083, z] }));
    const b = (i / 7) * TAU; // shallow pockets between the screws
    dark.push(place(cyl(0.0052, 0.0052, 0.0005, 24), { p: [0.0502 * Math.cos(b), 0.0062, 0.0502 * Math.sin(b)] }));
  }
  const prof = [[0.0001, 0.0105], [0.0265, 0.0105], [0.0285, 0.01], [0.0372, 0.0062], [0.0386, 0.004], [0.0386, 0]];
  const grip = shape(round([[-0.036, -0.0052], [-0.012, -0.0092], [0.012, -0.0092], [0.036, -0.0052], [0.036, 0.0052], [0.012, 0.0092], [-0.012, 0.0092], [-0.036, 0.0052]], 0.0035));
  const bar = extrude(grip, 0.0135, 0.0018, 3, 8).rotateX(-Math.PI / 2).rotateY(0.6).translate(0, 0.0155, 0);
  return { ring: merge(ring), knob: merge([lathe(prof, 72), bar]), screws: merge(screws), dark: merge(dark) };
}

// ------------------------------------------------------------- foot controls
// Machined plates with a grid of mounting holes; the pegs stay where the
// rider's feet are.
// The figures are the ZX-6R's. For another bike, base and peg: how far its frame
// bolts and its footpegs are from there; low: how much lower the left one is;
// brake, shift: where the toes are; push: the rear brake's master cylinder.
const SETS = {
  base: [0, 0], peg: [0, 0], low: 0.02, bolts: [[-0.197, 0.452], [-0.185, 0.37]], brake: [-0.2, 0.3185], shift: [-0.172, 0.3222],
  pivot: [-0.2694, 0.3399], link: [[-0.186, 0.318, -0.168], [-0.078, 0.321, -0.152], [-0.058, 0.327, -0.15]], push: [-0.262, 0.362],
};
export function rearsets(bike = SETS) {
  const [alu, black, carbon, steel, rods] = [[], [], [], [], []];
  // from the frame's end to the peg's
  const at = ([x, y]) => {
    const t = clamp((-0.2 - x) / 0.085, 0, 1);
    return [x + lerp(bike.base[0], bike.peg[0], t), y + lerp(bike.base[1], bike.peg[1], t)];
  };
  for (const s of [1, -1]) {
    const z = s * 0.158;
    const low = s < 0 ? bike.low : 0;
    // base on the two frame bolts, then the adjustable peg plate on it
    const base = round([[-0.172, 0.468], [-0.21, 0.474], [-0.262, 0.452], [-0.3, 0.424], [-0.312, 0.39], [-0.296, 0.362], [-0.262, 0.352], [-0.2, 0.348], [-0.17, 0.362], [-0.176, 0.41]].map(at), 0.012);
    const window1 = round([[-0.196, 0.432], [-0.232, 0.434], [-0.252, 0.412], [-0.206, 0.39]].map(at).reverse(), 0.007);
    const grid = [];
    for (const [x, y] of [[-0.24, 0.372], [-0.256, 0.384], [-0.272, 0.372], [-0.272, 0.436], [-0.288, 0.422]]) grid.push(circlePts(...at([x, y]), 0.0042, 18, true));
    alu.push(flat(base, z - s * 0.004, 0.009, [window1, ...grid], 0.0014));
    const px = -0.29 + low * 0.5 + bike.peg[0];
    const py = 0.39 - low + bike.peg[1];
    black.push(flat(round([[px + 0.03, py + 0.022], [px - 0.004, py + 0.026], [px - 0.022, py + 0.004], [px - 0.012, py - 0.022], [px + 0.016, py - 0.022], [px + 0.036, py - 0.002]], 0.009), z + s * 0.0045, 0.008, [], 0.0014));
    for (const [x, y] of bike.bolts) steel.push(pin(x, y, z + s * 0.0005, s, [[0.0001, 0.0062], [0.003, 0.0062], [0.0068, 0.0058], [0.0074, 0.0045], [0.0074, 0]]));
    for (const [x, y] of [[px + 0.022, py + 0.012], [px + 0.02, py - 0.012]]) steel.push(pin(x, y, z + s * 0.0085, s, [[0.0001, 0.004], [0.0046, 0.004], [0.0052, 0.003], [0.0052, 0]]));
    // knurled peg
    const a = V(px, py, z + s * 0.008);
    const b = V(px - 0.032, py + 0.01, z + s * 0.082);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const prof = [[0.0001, 0], [0.0135, 0], [0.0135, 0.006], [0.0102, 0.0075], [0.0102, 0.012]];
    for (let q = 0.0135; q < len - 0.008; q += 0.0034) prof.push([0.0118, q], [0.0118, q + 0.0016], [0.0104, q + 0.0024]);
    prof.push([0.0118, len - 0.0055], [0.0118, len - 0.0015], [0.0104, len], [0.0001, len]);
    alu.push(stand(lathe(prof, 30), a, dir));
    steel.push(stand(cyl(0.0052, 0.0052, 0.0012, 6), b, dir));
    // carbon heel guard
    const heel = round([[-0.262, 0.462], [-0.3, 0.474], [-0.352, 0.516], [-0.378, 0.54], [-0.388, 0.528], [-0.37, 0.482], [-0.336, 0.434], [-0.306, 0.41], [-0.29, 0.424]].map(at), 0.011);
    carbon.push(flat(heel, z + s * 0.004, 0.0028, [], 0.0008));
    for (const [x, y] of [[-0.29, 0.45], [-0.306, 0.432]].map(at)) steel.push(pin(x, y, z + s * 0.005, s, [[0.0001, 0.0034], [0.004, 0.0034], [0.0048, 0.0024], [0.0048, 0]]));
    // pedal: milled arm with holes and a small turned toe piece
    const pivot = s > 0 || !bike.pivot ? [px, py] : bike.pivot;
    const toe = s > 0 ? bike.brake : bike.shift;
    const ang = Math.atan2(toe[1] - pivot[1], toe[0] - pivot[0]);
    const L = Math.hypot(toe[0] - pivot[0], toe[1] - pivot[1]);
    const on = (u, v) => [pivot[0] + u * Math.cos(ang) - v * Math.sin(ang), pivot[1] + u * Math.sin(ang) + v * Math.cos(ang)];
    const armZ = s > 0 ? z + 0.021 : -0.1765;
    const arm = round([on(-0.012, 0.009), on(0.012, 0.0115), on(L - 0.012, 0.0058), on(L + 0.007, 0.0062), on(L + 0.007, -0.0062), on(L - 0.012, -0.0058), on(0.012, -0.0115), on(-0.012, -0.009)], 0.006);
    const holes = [0.3, 0.5, 0.7].map((k) => circlePts(...on(L * k, 0), lerp(0.0062, 0.0032, k), 18, true));
    black.push(flat(arm, armZ, 0.0085, holes, 0.0014));
    steel.push(pin(...pivot, armZ + s * 0.004, s, [[0.0001, 0.0045], [0.0062, 0.0045], [0.0078, 0.003], [0.0078, 0]]));
    const tp = [[0.0001, 0], [0.0078, 0], [0.0078, 0.003]];
    for (let q = 0.0045; q < 0.034; q += 0.0034) tp.push([0.0078, q], [0.0078, q + 0.0016], [0.0066, q + 0.0024]);
    tp.push([0.0078, 0.0365], [0.007, 0.038], [0.0001, 0.038]);
    alu.push(pin(...toe, armZ + s * 0.004, s, tp, 26));
    if (s < 0) {
      // gear rod with ball joints, forward to the gearbox shaft
      const [g0, g1, g2] = bike.link.map((q) => V(...q));
      rods.push(rod(g0, g1, 0.0052, 6));
      for (const [p, q] of [[g0, g1], [g1, g0]]) steel.push(new THREE.SphereGeometry(0.0072, 14, 10).translate(...p.toArray()), rod(p, p.clone().lerp(q, 0.17), 0.0042, 14));
      steel.push(rod(g1, g2, 0.0055, 10), rod(V(g0.x, g0.y, -0.176), g0, 0.0036, 12));
      if (bike.pivot) black.push(flat(round([[-0.2614, 0.3706], [-0.27, 0.3668], [-0.2762, 0.337], [-0.264, 0.334]], 0.004), -0.171, 0.007, [], 0.001));
      if (bike.pivot) steel.push(pin(-0.143, 0.268, -0.161, -1, [[0.0001, 0.005], [0.0085, 0.005], [0.0095, 0.004], [0.0095, 0]], 6));
    } else {
      steel.push(pin(...bike.push, 0.17, 1, [[0.0001, 0.004], [0.005, 0.004], [0.0056, 0.003], [0.0056, 0]]), rod(V(...on(0.02, 0), armZ - 0.004), V(...bike.push, 0.165), 0.0036, 12));
      // its master cylinder, where the bike's own goes with the hangers
      if (bike.master) {
        const [m0, m1] = bike.master.map((q) => V(...q, 0.168));
        black.push(rod(m0, m1, 0.0105, 24), rod(m0.clone().lerp(m1, 0.12), m0.clone().lerp(m1, 0.5), 0.0132, 24));
        steel.push(rod(V(...bike.push, 0.166), m0, 0.0042, 12));
        if (bike.hose) black.push(tube(bike.hose.map((q) => V(...q)), 0.0078, 48, 12));
      }
    }
  }
  return { alu: merge(alu), black: merge(black), carbon: weave(merge(carbon)), steel: merge(steel), rods: merge(rods) };
}

// ------------------------------------------------------------- guards
// thick covers over the engine cases, with a machined plate let into each
// covers: [middle x, y, side, radius by angle, foot, top, share of the plate, screws]
export const bite = (a, a0, w, d) => 1 - d * (1 - smoothstep(Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))), w * 0.6, w));
const CASES = [
  // clutch side: the oil filler at the top keeps its bite out of the rim
  [-0.025, 0.378, 1, (a) => 0.0885 * bite(a, 1.32, 0.42, 0.3) * bite(a, 0.72, 0.5, 0.18), 0.166, 0.2125, 0.46, [0.05, 2.3, 3.5, 4.7, 5.6]],
  [0.092, 0.492, 1, () => 0.0475, 0.166, 0.2055, 0.56, [0.5, 2.6, 4.4]],
  [0.1075, 0.4185, -1, (a) => 0.0725 * bite(a, 2.9, 0.4, 0.1), 0.158, 0.2215, 0.5, [0.35, 1.75, 3.5, 4.9]],
];
export function caseGuards(covers = CASES) {
  const [shell, plate, bolts] = [[], [], []];
  const N = 72;
  const dome = (cx, cy, s, R, prof) => facing(loft(prof.map(([k, z]) => [...Array(N)].map((_, i) => {
    const a = (i / N) * TAU;
    const r = lerp(R(3.6), R(a), smoothstep(k, 0.55, 0.88)); // round in the middle
    return [cx + r * k * Math.cos(a), cy + r * k * Math.sin(a), s * z];
  })), { closed: true, su: 1, sv: 2 }), V(cx, cy, s * 0.12));
  const add = (cx, cy, s, R, z0, z1, r1, at) => {
    shell.push(dome(cx, cy, s, R, [[1, z0], [1.02, z0 + 0.002], [1.02, z0 + (z1 - z0) * 0.55], [0.985, z1 - 0.007], [0.93, z1 - 0.002], [0.88, z1], [r1 + 0.05, z1 + 0.0004], [r1 + 0.02, z1 - 0.0016], [0.01, z1 - 0.0016]]));
    const rings = [[r1, z1 - 0.002], [r1, z1 + 0.0006], [r1 - 0.025, z1 + 0.0014]];
    for (const k of [0.8, 0.62, 0.44]) rings.push([r1 * k + 0.022, z1 + 0.0014], [r1 * k + 0.014, z1 + 0.0002], [r1 * k - 0.014, z1 + 0.0002], [r1 * k - 0.022, z1 + 0.0014]);
    plate.push(dome(cx, cy, s, R, [...rings, [0.01, z1 + 0.0014]]));
    for (const a of at) {
      const r = R(a) * 0.945;
      bolts.push(pin(cx + r * Math.cos(a), cy + r * Math.sin(a), s * (z1 - 0.0025), s, [[0.0001, 0.0042], [0.0024, 0.0042], [0.0046, 0.004], [0.0058, 0.0028], [0.006, 0]], 22));
    }
  };
  for (const c of covers) add(...c);
  return { shell: merge(shell), plate: merge(plate), bolts: merge(bolts) };
}

// a mesh in a frame before the radiator; the net itself is a picture
export function radiatorGuard(core) {
  const shoot = shooter([core], [[0.2, 0.3, -0.2], [0.6, 0.8, 0.2]]);
  const [a, b] = [0.44, 0.63].map((y) => shoot(V(1, y, 0.02), V(-1, 0, 0))?.p || V(0.3 + (y - 0.4) * 0.45, y, 0));
  const up = b.clone().sub(a).setZ(0).normalize();
  const out = V(up.y, -up.x, 0);
  const at = (h, z, d = 0.0085) => a.clone().setZ(0).addScaledVector(up, h).addScaledVector(out, d).setZ(z);
  const [h0, h1, w] = [-0.026, 0.212, 0.158];
  const net = new THREE.BufferGeometry();
  const P = [at(h0, -w), at(h0, w), at(h1, w), at(h1, -w)];
  net.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => p.toArray()), 3));
  net.setAttribute('uv', new THREE.Float32BufferAttribute([[0, 0], [2 * w, 0], [2 * w, h1 - h0], [0, h1 - h0]].flatMap(([u, v]) => [u / 0.048, v / 0.0416]), 2));
  net.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => out.toArray()), 3));
  net.setIndex([0, 2, 1, 0, 3, 2]);
  const { x: nx } = V(0, 0, 0).copy(P[2]).sub(P[0]).cross(P[1].clone().sub(P[0]));
  if (nx < 0) net.setIndex([0, 1, 2, 0, 2, 3]);
  const frame = [];
  const bar = (p, q) => frame.push(sweep([p, q], () => rrect(0.004, 0.011, 0.0012, 2), { steps: 2, spline: false, up: out }));
  bar(at(h0, -w - 0.004), at(h0, w + 0.004));
  bar(at(h1, -w - 0.004), at(h1, w + 0.004));
  bar(at(h0, -w), at(h1, -w));
  bar(at(h0, w), at(h1, w));
  const bolts = [[h0 + 0.02, 1], [h1 - 0.02, 1], [h0 + 0.02, -1], [h1 - 0.02, -1]].map(([h, s]) => stand(cyl(0.0045, 0.005, 0.0042, 18), at(h, s * w, 0.0115), out));
  return { net, frame: merge(frame), bolts: merge(bolts) };
}

// ------------------------------------------------------------- equipment
// a flat box facing n, its long side along the bars, `up` its upper edge
function facingBox(c, n, w, h, d, r) {
  const z = n.clone().normalize();
  const x = V(0, 0, 1).cross(V(0, 1, 0)).lengthSq() ? V(0, 0, 1) : V(1, 0, 0);
  const right = x.clone().addScaledVector(z, -x.dot(z)).normalize(); // to the rider's right
  const up = z.clone().cross(right).normalize();
  const m = new THREE.Matrix4().makeBasis(right, up, z).setPosition(c);
  if (up.y < 0) m.makeBasis(right.negate(), up.negate(), z).setPosition(c);
  return { m, box: rbox(w, h, d, r, 4).applyMatrix4(m), at: (a, b, q) => V(a, b, q).applyMatrix4(m) };
}
const screenPlane = (f, w, h, lift) => new THREE.PlaneGeometry(w, h).translate(0, 0, lift).applyMatrix4(f.m);

export function phone() {
  const n = V(-0.6, 0.8, 0);
  const f = facingBox(V(0.398, 0.987, 0), n, 0.148, 0.072, 0.0086, 0.004);
  const rim = facingBox(V(0.398, 0.987, 0).addScaledVector(n, -0.0035), n, 0.1545, 0.0785, 0.0082, 0.0038);
  const glass = screenPlane(f, 0.1405, 0.0655, 0.0045);
  const holder = [rim.box];
  // four claws and the stalk down to the stem
  for (const s of [1, -1]) for (const v of [1, -1]) holder.push(sweep([f.at(s * 0.03, v * 0.018, -0.008), f.at(s * 0.056, v * 0.0395, -0.007), f.at(s * 0.058, v * 0.0412, 0.005)], () => rrect(0.0075, 0.0045, 0.0015, 2), { steps: 12, up: n }));
  holder.push(stand(lathe([[0.0001, 0.012], [0.0165, 0.012], [0.018, 0.0105], [0.018, 0], [0.011, -0.003]], 36), f.at(0, 0, -0.0165), n));
  const foot = yoke(0.016, 0, 0);
  const ball = f.at(0, 0, -0.026);
  const arm = [rod(foot, foot.clone().addScaledVector(SD, 0.016), 0.0085, 24), sweep([foot.clone().addScaledVector(SD, 0.012), ball], () => rrect(0.016, 0.011, 0.004, 3), { steps: 2, spline: false, up: V(0, 0, 1) }), new THREE.SphereGeometry(0.0098, 22, 16).translate(...ball.toArray())];
  return { body: f.box, glass, holder: merge(holder), arm: merge(arm) };
}

export function lapTimer() {
  const n = V(-0.6, 0.8, 0);
  const c = V(0.404, 0.971, 0);
  const f = facingBox(c, n, 0.108, 0.062, 0.021, 0.0055);
  const glass = screenPlane(f, 0.09, 0.042, 0.01065);
  const keys = [-0.03, 0, 0.03].map((a) => place(rbox(0.014, 0.005, 0.004, 0.0018), {}).translate(a, -0.0262, 0.0108).applyMatrix4(f.m));
  const foot = yoke(0.014, 0, 0);
  const arm = [sweep([foot, c.clone().addScaledVector(n, -0.01)], () => rrect(0.034, 0.008, 0.003, 3), { steps: 2, spline: false, up: V(1, 0, 0) })];
  // satellite puck with its lead, on the dash hood's rear edge
  const lead = tube([f.at(-0.054, 0, 0), f.at(-0.07, 0.006, 0.0), V(0.47, 0.955, 0.085), V(0.53, 0.94, 0.12)], 0.0016, 40, 8);
  return { body: f.box, glass, keys: merge(keys), arm: merge(arm), lead };
}

// a small camera on a sticky mount beside the screen, looking ahead
export function actionCamera(nose, [x, z] = [0.676, -0.1475]) {
  const shoot = shooter([nose], [[0.55, 0.8, -0.25], [0.85, 1.02, 0]]);
  const h = shoot(V(x, 1.1, z), V(0, -1, 0)) || { p: V(x, 0.93, z), n: V(0.3, 0.75, -0.58) };
  const n = h.n.clone().normalize();
  if (n.y < 0) n.negate();
  const base = stand(lathe([[0.0001, 0.006], [0.015, 0.006], [0.0185, 0.003], [0.019, -0.002]], 32), h.p, n);
  const top = h.p.clone().add(V(-0.004, 0.034, -0.012));
  const c = top.clone().add(V(0.002, 0.0265, 0));
  const arm = [sweep([h.p.clone().addScaledVector(n, 0.003), h.p.clone().addScaledVector(n, 0.016), top], () => rrect(0.012, 0.009, 0.003, 3), { steps: 14, up: V(1, 0, 0) })];
  const knob = stand(cyl(0.0062, 0.0062, 0.021, 18), top, V(0, 0, 1));
  const box = (w, hh, d, r, x = 0, y = 0, z = 0) => rbox(w, hh, d, r, 4).translate(c.x + x, c.y + y, c.z + z);
  const body = [box(0.03, 0.048, 0.068, 0.005), box(0.006, 0.0255, 0.0255, 0.0028, 0.0165, 0.008, -0.0175)];
  const lens = stand(lathe([[0.0001, 0.0005], [0.0085, 0.0002], [0.0096, -0.0006], [0.0096, -0.003]], 30), c.clone().add(V(0.0198, 0.008, -0.0175)), V(1, 0, 0));
  const lcd = new THREE.PlaneGeometry(0.02, 0.014).rotateY(Math.PI / 2).translate(c.x + 0.0153, c.y + 0.006, c.z + 0.014);
  const light = new THREE.SphereGeometry(0.0016, 10, 8).translate(c.x + 0.0152, c.y + 0.0185, c.z + 0.028);
  return { body: merge(body), mount: merge([base, ...arm, knob]), lens, lcd, light };
}

// soft bag strapped onto the pillion seat
// climb: the seat rises towards the back; at: the middle of the pad
export function tailBag({ climb = -0.31, at = [-0.702, 0.996] } = {}) {
  const m = new THREE.Matrix4().makeRotationZ(climb).setPosition(...at, 0);
  const put = (g) => g.applyMatrix4(m);
  const N = 40;
  const ring = (y, l, w, r, dx = 0) => {
    const q = rrect(l, w, r, 9);
    return q.map(([x, z]) => [x + dx, y, z]);
  };
  const rows = [[0, 0.236, 0.158, 0.03, 0], [0.006, 0.252, 0.176, 0.036, 0], [0.03, 0.262, 0.192, 0.042, 0], [0.07, 0.262, 0.194, 0.044, 0.0], [0.1, 0.254, 0.186, 0.044, 0.002], [0.122, 0.234, 0.166, 0.042, 0.005], [0.133, 0.2, 0.134, 0.036, 0.007], [0.1375, 0.12, 0.07, 0.03, 0.008], [0.1385, 0.01, 0.006, 0.002, 0.008]].map((r) => ring(...r));
  const body = put(facing(loft(rows, { closed: true, su: 1, sv: 5 }), V(0, 0.06, 0)));
  const loop = (y, grow = 1) => {
    const k = clamp(rows.findIndex((r) => r[0][1] >= y), 1, rows.length - 1);
    const t = (y - rows[k - 1][0][1]) / (rows[k][0][1] - rows[k - 1][0][1]);
    return rows[k].map((p, i) => put(new THREE.BufferGeometry().setFromPoints([V(...rows[k - 1][i]).lerp(V(...p), t).multiply(V(grow, 1, grow))])).attributes.position).map((a) => V(a.getX(0), a.getY(0), a.getZ(0)));
  };
  const piping = [tube(loop(0.112), 0.0026, 160, 8, true), tube(loop(0.012), 0.0026, 160, 8, true)];
  const zip = tube(loop(0.092, 1.003), 0.0022, 160, 6, true);
  // straps over the top and down round the tail
  const straps = [];
  const buckles = [];
  for (const x of [0.07, -0.06]) {
    const over = [[-0.02, 0.112], [0.02, 0.112], [0.07, 0.101], [0.108, 0.088], [0.1325, 0.05], [0.139, 0.02], [0.1395, -0.012]].map(([y, z]) => V(x, y, z));
    const path = [...over, ...over.slice().reverse().map((p) => V(p.x, p.y, -p.z))];
    straps.push(put(sweep(path, () => rrect(0.0225, 0.0024, 0.0008, 2), { steps: 90, up: V(1, 0, 0) })));
    for (const s of [1, -1]) buckles.push(put(rbox(0.03, 0.026, 0.0062, 0.0024).translate(x, 0.058, s * 0.1045)));
  }
  const handle = put(sweep([V(0.04, 0.137, 0), V(0.026, 0.152, 0), V(-0.018, 0.152, 0), V(-0.032, 0.137, 0)], () => rrect(0.0205, 0.0042, 0.0018, 3), { steps: 30, up: V(0, 0, 1) }));
  const tabs = [put(rbox(0.02, 0.004, 0.01, 0.0015).translate(0.131, 0.092, 0.012))];
  return { body, piping: merge([...piping, handle]), zip, straps: merge(straps), buckles: merge([...buckles, ...tabs]) };
}

// ------------------------------------------------------------- in the garage
// tube frames on wheels that hold the bike upright
export function paddockStands() {
  const [frame, wheels, rubber, steel] = [[], [], [], []];
  const wheel = (x, z) => {
    const s = Math.sign(z);
    wheels.push(pin(x, 0.043, z - s * 0.013, s, [[0.0001, 0], [0.028, 0], [0.036, 0.0015], [0.0425, 0.005], [0.0425, 0.021], [0.036, 0.0245], [0.028, 0.026], [0.0001, 0.026]], 36));
    steel.push(pin(x, 0.043, z + s * 0.013, s, [[0.0001, 0.006], [0.0075, 0.006], [0.0085, 0.005], [0.0085, 0]], 6));
  };
  // rear: from the hooks at the swing arm round behind the tyre
  const R = 0.0135;
  for (const s of [1, -1]) {
    frame.push(tube([V(-0.63, 0.29, s * 0.186), V(-0.652, 0.2, s * 0.197), V(-0.69, 0.075, s * 0.2)], R, 30, 16));
    steel.push(rod(V(-0.69, 0.043, s * 0.19), V(-0.69, 0.043, s * 0.245), 0.008, 14));
    frame.push(sweep([V(-0.69, 0.1, s * 0.205), V(-0.69, 0.034, s * 0.205)], () => rrect(0.05, 0.006, 0.002, 2), { steps: 2, spline: false, up: V(0, 0, 1) }));
    wheel(-0.69, s * 0.232);
    // hook: a U under the stand pin
    steel.push(sweep([V(-0.588, 0.336, s * 0.177), V(-0.592, 0.308, s * 0.177), V(-0.612, 0.298, s * 0.177), V(-0.632, 0.308, s * 0.177), V(-0.636, 0.33, s * 0.177)], () => rrect(0.006, 0.018, 0.0018, 2), { steps: 26, up: V(0, 0, 1) }));
    rubber.push(sweep([V(-0.594, 0.33, s * 0.177), V(-0.598, 0.312, s * 0.177), V(-0.612, 0.306, s * 0.177), V(-0.626, 0.312, s * 0.177), V(-0.63, 0.326, s * 0.177)], () => rrect(0.004, 0.0165, 0.001, 2), { steps: 24, up: V(0, 0, 1) }));
  }
  frame.push(tube([V(-0.652, 0.2, 0.197), V(-0.72, 0.09, 0.2), V(-0.9, 0.075, 0.2), V(-1.04, 0.07, 0.18), V(-1.085, 0.068, 0.12), V(-1.088, 0.068, 0), V(-1.085, 0.068, -0.12), V(-1.04, 0.07, -0.18), V(-0.9, 0.075, -0.2), V(-0.72, 0.09, -0.2), V(-0.652, 0.2, -0.197)], R, 150, 16));
  frame.push(tube([V(-1.086, 0.068, 0), V(-1.13, 0.09, 0), V(-1.2, 0.2, 0), V(-1.235, 0.3, 0)], R, 40, 16), tube([V(-1.235, 0.3, -0.11), V(-1.235, 0.3, 0.11)], R, 8, 16));
  for (const s of [1, -1]) rubber.push(stand(lathe([[0.0001, 0], [0.0165, 0], [0.0175, 0.002], [0.0175, 0.062], [0.0165, 0.064], [0.0001, 0.064]], 24), V(-1.235, 0.3, s * 0.05), V(0, 0, s)));
  // front: two pads under the fork feet
  for (const s of [1, -1]) {
    frame.push(tube([V(0.665, 0.236, s * 0.112), V(0.66, 0.205, s * 0.135), V(0.668, 0.12, s * 0.175), V(0.69, 0.07, s * 0.19)], R, 36, 16));
    steel.push(rod(V(0.69, 0.043, s * 0.17), V(0.69, 0.043, s * 0.232), 0.008, 14));
    frame.push(sweep([V(0.69, 0.1, s * 0.19), V(0.69, 0.034, s * 0.19)], () => rrect(0.05, 0.006, 0.002, 2), { steps: 2, spline: false, up: V(0, 0, 1) }));
    wheel(0.69, s * 0.218);
    rubber.push(place(rbox(0.05, 0.014, 0.034, 0.005), { p: [0.668, 0.247, s * 0.112], r: [0, 0, -0.42] }));
  }
  frame.push(tube([V(0.69, 0.07, 0.19), V(0.78, 0.066, 0.188), V(0.95, 0.066, 0.17), V(1.045, 0.066, 0.12), V(1.068, 0.066, 0), V(1.045, 0.066, -0.12), V(0.95, 0.066, -0.17), V(0.78, 0.066, -0.188), V(0.69, 0.07, -0.19)], R, 130, 16));
  frame.push(tube([V(1.066, 0.066, 0), V(1.11, 0.09, 0), V(1.17, 0.2, 0), V(1.2, 0.3, 0)], R, 40, 16), tube([V(1.2, 0.3, -0.1), V(1.2, 0.3, 0.1)], R, 8, 16));
  for (const s of [1, -1]) rubber.push(stand(lathe([[0.0001, 0], [0.0165, 0], [0.0175, 0.002], [0.0175, 0.056], [0.0165, 0.058], [0.0001, 0.058]], 24), V(1.2, 0.3, s * 0.046), V(0, 0, s)));
  return { frame: merge(frame), wheels: merge(wheels), rubber: merge(rubber), steel: merge(steel) };
}

// electric blankets round both tyres
export function tyreWarmers() {
  const [cloth, trim, lead] = [[], [], []];
  const wrap = (c, r, w) => {
    const prof = [[0.79, 0.74], [0.8, 0.92], [0.84, 1.05], [0.9, 1.1], [0.965, 0.98], [1.012, 0.62], [1.028, 0.24], [1.03, 0]];
    const half = prof.map(([k, z]) => [r * k, w * z]);
    const sec = [...half, ...half.slice(0, -1).reverse().map(([k, z]) => [k, -z])];
    const N = 96;
    const rows = [...Array(N + 1)].map((_, i) => {
      const a = (i / N) * TAU;
      const quilt = 1 + 0.004 * Math.abs(Math.sin(a * 12)); // the stitched heating mats
      return sec.map(([k, z], j) => {
        const b = j > 1 && j < sec.length - 2 ? quilt : 1;
        return [c.x + k * b * Math.cos(a), Math.max(0.0006, c.y + k * b * Math.sin(a)), z * b];
      });
    });
    const g = loft(rows, { su: 2, sv: 1 });
    // outside: away from the ring in the middle of the tyre
    const p = g.attributes.position;
    const n = g.attributes.normal;
    let d = 0;
    for (let i = 0; i < p.count; i += 7) {
      const [x, y] = [p.getX(i) - c.x, p.getY(i) - c.y];
      const l = Math.hypot(x, y) || 1;
      d += (x - (x / l) * r * 0.9) * n.getX(i) + (y - (y / l) * r * 0.9) * n.getY(i) + p.getZ(i) * n.getZ(i);
    }
    // 38 quilted squares round the tyre, also where the angle starts again
    const soup = weaveRound((d < 0 ? flipGeometry(g) : g).toNonIndexed(), c, r, (TAU * r) / 38);
    const uv = soup.attributes.uv;
    for (let i = 0; i < uv.count; i += 3) {
      const u = [0, 1, 2].map((k) => uv.getX(i + k));
      if (Math.max(...u) - Math.min(...u) > 19) u.forEach((q, k) => q < 0 && uv.setX(i + k, q + 38));
    }
    cloth.push(soup);
    for (const s of [1, -1]) trim.push(tube([...Array(80)].map((_, i) => V(c.x + r * 0.79 * Math.cos((i / 80) * TAU), c.y + r * 0.79 * Math.sin((i / 80) * TAU), s * w * 0.75)), 0.0042, 200, 8, true));
    // temperature box and its lead
    const box = place(rbox(0.055, 0.034, 0.018, 0.005), { p: [c.x + r * 0.9 * Math.cos(2.2), c.y + r * 0.9 * Math.sin(2.2), w * 1.16], r: [0, 0, 2.2 - Math.PI / 2] });
    trim.push(box);
    const from = V(c.x + r * 0.9 * Math.cos(2.2), c.y + r * 0.9 * Math.sin(2.2) - 0.012, w * 1.22);
    lead.push(tube([from, from.clone().add(V(-0.02, -0.12, 0.05)), V(from.x - 0.04, 0.035, w + 0.12), V(from.x - 0.025, 0.0068, w + 0.2), V(from.x + 0.01, 0.0062, w + 0.27), V(from.x + 0.06, 0.0062, w + 0.33)], 0.0042, 70, 8));
    // in the wheel's own frame
    return Object.fromEntries([['cloth', cloth], ['trim', trim], ['lead', lead]].map(([k, list]) => [k, merge(list.splice(0)).translate(-c.x, -c.y, 0)]));
  };
  return [wrap(FA, 0.3, 0.06), wrap(RA, 0.315, 0.09)];
}

// light strips along the bottom of the fairing, and the pool of light below
export function glow() {
  const strip = [V(0.36, 0.1625, 0.118), V(0.2, 0.179, 0.112), V(0.05, 0.192, 0.106), V(-0.06, 0.199, 0.104)];
  const pool = new THREE.PlaneGeometry(2.5, 1.35).rotateX(-Math.PI / 2).translate(0.02, 0.004, 0);
  return { strips: merge(both(tube(strip, 0.0034, 60, 10))), pool };
}
