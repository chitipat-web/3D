// The rider: race leathers, helmet, gloves and boots, all generated here.
// The suit is one skin over a set of bones (posed by rider-pose.js); the
// helmet, hands, feet and armour are solid pieces that follow their bone.
import * as THREE from 'three';
import { shiny } from './around.js';
import { solvePose, BODY, BONES, BALL } from './rider-pose.js';
import { bikeOfPaint } from './bikes.js';
import { limb, limbDistance, union, smin, smax, surface } from './sdf.js';
import { scrap } from './scrap.js';
import { once } from './ride-lean.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const { smoothstep } = THREE.MathUtils;
const REST = { tuck: 0.45 };
const bone = (name) => BONES.indexOf(name);
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);

const PALETTE = {
  krt: { base: '#17191b', dark: '#0e0f10', main: '#57c21a', light: '#e9ebe8', grey: '#4b5054', text: '#f2f4f0' },
  gray: { base: '#17191b', dark: '#0e0f10', main: '#a9afb3', light: '#eceeee', grey: '#4b5054', text: '#f2f4f0' },
  green27: { base: '#17191b', dark: '#0e0f10', main: '#57c21a', light: '#e9ebe8', grey: '#1c4f9c', text: '#f2f4f0' },
  silver27: { base: '#17191b', dark: '#0e0f10', main: '#1f63bd', light: '#d9dcdf', grey: '#75797d', text: '#f2f4f0' },
  blue27: { base: '#17191b', dark: '#0e0f10', main: '#a81d25', light: '#dfe2e6', grey: '#3f4d69', text: '#f2f4f0' },
  black27: { base: '#17191b', dark: '#0e0f10', main: '#55585c', light: '#b9bcc0', grey: '#2e3033', text: '#d5d8da' },
  gray26: { base: '#17191b', dark: '#0e0f10', main: '#57c21a', light: '#c3c6c9', grey: '#6a6d70', text: '#f2f4f0' },
  r6blue: { base: '#15171b', dark: '#0d0e11', main: '#1330c4', light: '#e6e8ea', grey: '#565b62', text: '#f2f4f6' },
  r6white: { base: '#17191b', dark: '#0e0f10', main: '#cbd400', light: '#eceeee', grey: '#565b60', text: '#f2f4f0' },
  r6black: { base: '#17191b', dark: '#0e0f10', main: '#55585c', light: '#b9bcc0', grey: '#2e3033', text: '#d5d8da' },
  cbrred: { base: '#17181b', dark: '#0e0f11', main: '#cc0d17', light: '#eceeee', grey: '#1f3f8f', text: '#f4f4f2' },
  cbrblack: { base: '#17191b', dark: '#0e0f10', main: '#7d1218', light: '#aeb1b5', grey: '#2e3033', text: '#d5d8da' },
};
// what is written on the leathers: across the back, the team, the maker, a number
const WORDS = { zx6r: ['NINJA', 'KRT', 'Kawasaki', '636'], r6: ['YZF-R6', 'R6', 'YAMAHA', '6'], cbr600rr: ['CBR', 'RR', 'HONDA', '1'] };
const colours = (paint) => ({ ...(PALETTE[paint] || PALETTE.krt), words: WORDS[bikeOfPaint(paint).id] });

// ---------------------------------------------------------------- suit shape
// Body volumes in the rest pose. group: 0 torso, 1 right limb, 2 left limb.
function suitParts({ J, F }) {
  const jacket = [];
  const pants = [];
  const loc = (name, x, y, z) => v3(x, y, z).applyMatrix4(F[name]);
  const ax = (name, i) => v3(0, 0, 0).setFromMatrixColumn(F[name], i);
  const ghost = (p) => ({ ...p, solid: false });
  // torso: X runs up the spine, Y points out of the back
  const z = ax('chest', 2);
  const top = { bone: bone('chest'), k: 0.05 };
  jacket.push(limb(loc('spine', -0.1, -0.03, 0), loc('spine', 0.1, -0.012, 0), [0.16, 0.112], [0.166, 0.116], z, { bone: bone('spine'), k: 0.05, cap: 0.1 }));
  jacket.push(limb(loc('spine', 0.13, -0.016, 0), loc('chest', -0.075, -0.012, 0), [0.17, 0.12], [0.182, 0.124], z, { ...top, cap: 0.1 }));
  jacket.push(limb(loc('chest', -0.03, 0.002, 0.075), loc('chest', -0.03, 0.002, -0.075), [0.088, 0.088], [0.088, 0.088], ax('chest', 0), top)); // across the shoulders
  for (const s of [1, -1]) {
    jacket.push(limb(loc('chest', -0.07, -0.075, s * 0.075), loc('chest', -0.1, -0.075, s * 0.07), [0.075, 0.05], [0.07, 0.045], z, top)); // chest
    jacket.push(limb(loc('chest', -0.05, 0.055, s * 0.08), loc('chest', -0.16, 0.05, s * 0.075), [0.07, 0.052], [0.055, 0.05], z, top)); // shoulder blade
    jacket.push(limb(loc('chest', 0.052, 0.012, s * 0.03), loc('chest', 0.0, 0.03, s * 0.135), [0.05, 0.05], [0.055, 0.055], Y, top)); // neck to shoulder
  }
  // speed hump behind the neck
  jacket.push(limb(loc('chest', 0.005, 0.105, 0), loc('chest', -0.17, 0.112, 0), [0.052, 0.046], [0.046, 0.03], z, { ...top, k: 0.035, cap: 0.045 }));
  // neck and collar
  const nk = J.head.clone().add(v3(-0.022, -0.075, 0));
  const nb = loc('chest', 0.03, 0.01, 0);
  jacket.push(limb(nb, nb.clone().lerp(nk, 0.42), [0.066, 0.068], [0.064, 0.066], z, { ...top, k: 0.03, cap: 0.012 }));
  jacket.push(limb(nb.clone().lerp(nk, 0.4), nk, [0.056, 0.06], [0.058, 0.064], z, { bone: bone('head'), k: 0.008 }));
  jacket.push(limb(loc('pelvis', 0.02, 0, 0), loc('pelvis', 0.12, 0, 0), [0.146, 0.106], [0.152, 0.108], z, { bone: bone('pelvis'), k: 0.05, cap: 0.08 }));

  for (const [n, s, g] of [['R', 1, 1], ['L', -1, 2]]) {
    const [S, E, W] = [J['shoulder' + n], J['elbow' + n], J['wrist' + n]];
    const a = { bone: bone('arm' + n), group: g };
    const f = { bone: bone('fore' + n), group: g };
    const az = ax('arm' + n, 2);
    const fz = ax('fore' + n, 2);
    jacket.push(limb(S.clone(), S.clone().lerp(E, 0.28), [0.071, 0.071], [0.064, 0.064], az, { ...a, k: 0.05 }));
    jacket.push(limb(S.clone().lerp(E, 0.25), S.clone().lerp(E, 0.7), [0.058, 0.062], [0.053, 0.057], az, { ...a, k: 0.03 }));
    jacket.push(limb(S.clone().lerp(E, 0.65), E, [0.052, 0.054], [0.0485, 0.0485], az, { ...a, k: 0.03 }));
    jacket.push(limb(E, E.clone().lerp(W, 0.35), [0.0485, 0.0485], [0.052, 0.049], fz, { ...f, k: 0.03 }));
    jacket.push(limb(E.clone().lerp(W, 0.3), E.clone().lerp(W, 0.68), [0.0505, 0.048], [0.0405, 0.0385], fz, { ...f, k: 0.03, cap: 0.02 }));

    const [H, K, A] = [J['hip' + n], J['knee' + n], J['ankle' + n]];
    const t = { bone: bone('thigh' + n), group: g };
    const c = { bone: bone('shin' + n), group: g };
    const tz = ax('thigh' + n, 2);
    const cz = ax('shin' + n, 2);
    pants.push(limb(H.clone().add(v3(0, 0, s * 0.004)), H.clone().lerp(K, 0.4), [0.09, 0.094], [0.081, 0.086], tz, { ...t, k: 0.04 }));
    pants.push(limb(H.clone().lerp(K, 0.35), H.clone().lerp(K, 0.93), [0.081, 0.085], [0.06, 0.062], tz, { ...t, k: 0.04 }));
    pants.push(limb(K, K.clone().lerp(A, 0.04), [0.059, 0.062], [0.057, 0.06], cz, { ...c, k: 0.035 }));
    pants.push(limb(K.clone().lerp(A, 0.04), K.clone().lerp(A, 0.52), [0.0535, 0.055], [0.045, 0.049], cz, { ...c, k: 0.03, cap: 0.02 }));
    pants.push(limb(K.clone().lerp(A, 0.4), A, [0.054, 0.058], [0.04, 0.045], cz, { ...c, solid: false }));
  }
  // hips and seat
  const pz = ax('pelvis', 2);
  const pv = { bone: bone('pelvis'), k: 0.05 };
  pants.push(limb(loc('pelvis', -0.01, 0.006, 0.055), loc('pelvis', -0.01, 0.006, -0.055), [0.094, 0.094], [0.094, 0.094], ax('pelvis', 0), pv));
  pants.push(limb(loc('pelvis', 0.02, 0.0, 0), loc('spine', 0.03, -0.028, 0), [0.146, 0.101], [0.146, 0.1], pz, { ...pv, cap: 0.05 }));
  for (const s of [1, -1]) pants.push(limb(loc('pelvis', -0.045, 0.028, s * 0.07), loc('pelvis', -0.005, 0.03, s * 0.075), [0.07, 0.068], [0.072, 0.068], pz, pv));
  pants.push(ghost(limb(loc('spine', 0.02, -0.02, 0), loc('spine', 0.12, -0.02, 0), [0.15, 0.1], [0.15, 0.1], pz, { bone: bone('spine') })));
  return { jacket, pants };
}

// Folds in the leather: ridged noise, deepest where the suit bends.
const lattice = new Float32Array(4096);
for (let i = 0, a = 7; i < 4096; i++) lattice[i] = (a = (a * 48271) % 2147483647) / 2147483647;
function noise(x, y, z) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t) => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const at = (a, b, c) => lattice[(a & 15) | ((b & 15) << 4) | ((c & 15) << 8)];
  const row = (b, c) => at(i, b, c) + (at(i + 1, b, c) - at(i, b, c)) * u;
  const face = (c) => row(j, c) + (row(j + 1, c) - row(j, c)) * v;
  return face(k) + (face(k + 1) - face(k)) * w;
}
function crease(x, y, z, folds) {
  let a = 0.0006;
  for (const [c, r, amp] of folds) {
    const d2 = ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) / (r * r);
    if (d2 < 6) a += amp * Math.exp(-d2);
  }
  const wob = noise(x * 9 + 5, y * 9, z * 9) * 1.5;
  const n = noise(x * 27 + wob, y * 27 + wob, z * 15) * 0.7 + noise(x * 55, y * 55 + wob, z * 34) * 0.3;
  const ridge = 1 - Math.abs(2 * n - 1);
  return a * (ridge ** 3 * 1.6 - 0.45);
}

// ---------------------------------------------------------------- mapping
// A limb's texture runs along a curve through its joints: v along it, u
// round it, with u = 0.5 facing `out` and the seam on the other side.
function limbCurve(points, out, side = 1, n = 60) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const p = curve.getSpacedPoints(n);
  const len = curve.getLength();
  const T = p.map((_, i) => p[Math.min(n, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize());
  const N = [];
  for (let i = 0; i <= n; i++) {
    const o = typeof out === 'function' ? out(i / n) : out;
    N.push(o.clone().addScaledVector(T[i], -o.dot(T[i])).normalize());
  }
  const B = T.map((t, i) => v3(0, 0, 0).crossVectors(t, N[i]).multiplyScalar(side));
  return (q) => {
    let best = Infinity;
    let k = 0;
    for (let i = 0; i <= n; i++) {
      const d = p[i].distanceToSquared(q);
      if (d < best) {
        best = d;
        k = i;
      }
    }
    const d = tmp.copy(q).sub(p[k]);
    const v = k / n + d.dot(T[k]) / len;
    return [0.5 + Math.atan2(d.dot(B[k]), d.dot(N[k])) / (Math.PI * 2), v];
  };
}
const tmp = new THREE.Vector3();

// Skinned geometry: weights from the distance to each bone's volumes, one
// material group per region with its own texture coordinates.
function skin(parts, curves, box, h, trim, folds) {
  const body = union(parts);
  const f = (x, y, z) => {
    let d = body(x, y, z);
    if (Math.abs(d) < 0.012) d += crease(x, y, z, folds);
    return trim(d, x, y, z);
  };
  const g = surface(f, box[0], box[1], h);
  const p = g.attributes.position;
  const nrm = g.attributes.normal;
  const ids = [...new Set(parts.map((q) => q.bone))];
  const region = new Uint8Array(p.count);
  const bw = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const near = [9, 9, 9];
    const d = new Map(ids.map((b) => [b, 9]));
    for (const q of parts) {
      const e = limbDistance(q, x, y, z);
      if (q.solid && e < near[q.group]) near[q.group] = e;
      if (e < d.get(q.bone)) d.set(q.bone, e);
    }
    region[i] = near[1] < near[0] - 0.004 ? 1 : near[2] < near[0] - 0.004 ? 2 : 0;
    const list = [...d].sort((a, b) => a[1] - b[1]).slice(0, 4);
    const w = list.map(([, e]) => Math.exp(-(e - list[0][1]) / 0.017));
    const sum = w.reduce((a, b) => a + b, 0);
    bw.push([list.map(([b]) => b), w.map((e) => e / sum)]);
  }
  const out = { pos: [], nor: [], uv: [], si: [], sw: [] };
  const known = new Map();
  const lists = [[], [], []];
  const ix = g.index.array;
  const q = new THREE.Vector3();
  const cache = new Map();
  const uvAt = (r, i) => {
    const key = r * 1e6 + i;
    if (!cache.has(key)) cache.set(key, curves[r](q.fromBufferAttribute(p, i)));
    return cache.get(key);
  };
  for (let t = 0; t < ix.length; t += 3) {
    const tri = [ix[t], ix[t + 1], ix[t + 2]];
    const [a, b, c] = tri.map((i) => region[i]);
    const r = a === b || a === c ? a : b;
    const uv = tri.map((i) => uvAt(r, i));
    const wrap = Math.max(...uv.map((e) => e[0])) - Math.min(...uv.map((e) => e[0])) > 0.5;
    tri.forEach((i, j) => {
      const up = wrap && uv[j][0] < 0.5 ? 1 : 0;
      const key = `${r}|${up}|${i}`;
      let id = known.get(key);
      if (id === undefined) {
        id = out.pos.length / 3;
        known.set(key, id);
        out.pos.push(p.getX(i), p.getY(i), p.getZ(i));
        out.nor.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
        out.uv.push(uv[j][0] + up, uv[j][1]);
        for (let k = 0; k < 4; k++) {
          out.si.push(bw[i][0][k] ?? 0);
          out.sw.push(bw[i][1][k] ?? 0);
        }
      }
      lists[r].push(id);
    });
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  o.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  o.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.si, 4));
  o.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.sw, 4));
  o.setIndex(lists.flat());
  let from = 0;
  lists.forEach((l, i) => {
    if (l.length) o.addGroup(from, l.length, i);
    from += l.length;
  });
  // armour is cut from the smooth body, without the folds
  o.userData.field = (x, y, z) => trim(body(x, y, z), x, y, z);
  return o;
}

// vertex colours from a function of position
function tint(g, f) {
  const p = g.attributes.position;
  const out = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i))).toArray(out, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

// ---------------------------------------------------------------- leathers
const suitTexture = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

// Two canvases drawn together: colour, and height for the bump map.
class Leather {
  constructor(w, h, pal) {
    this.w = w;
    this.h = h;
    this.pal = pal;
    [this.c, this.b] = [0, 1].map(() => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c.getContext('2d');
    });
    this.c.fillStyle = pal.base;
    this.c.fillRect(0, 0, w, h);
    this.b.fillStyle = '#808080';
    this.b.fillRect(0, 0, w, h);
    // grain
    let s = 5;
    const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    for (let i = 0; i < (w * h) / 60; i++) {
      this.b.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},.10)`;
      this.b.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
    }
  }

  path(g, pts, close = true) {
    g.beginPath();
    pts.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u * this.w, (1 - v) * this.h));
    if (close) g.closePath();
  }

  // a leather panel with its stitched edge; drawn again one turn on, for
  // panels that cross the seam
  panel(pts, color, seam = true) {
    for (const k of [-1, 0, 1]) {
      const q = pts.map(([u, v]) => [u + k, v]);
      if (Math.max(...q.map((e) => e[0])) < 0 || Math.min(...q.map((e) => e[0])) > 1) continue;
      this.path(this.c, q);
      this.c.fillStyle = color;
      this.c.fill();
      if (seam) this.seam([...q, q[0]]);
    }
  }

  seam(pts) {
    for (const [g, style, w] of [[this.c, 'rgba(0,0,0,.5)', 3], [this.b, '#3a3a3a', 5]]) {
      this.path(g, pts, false);
      g.strokeStyle = style;
      g.lineWidth = w;
      g.lineJoin = 'round';
      g.stroke();
    }
    this.path(this.c, pts, false);
    this.c.setLineDash([5, 4]);
    this.c.strokeStyle = 'rgba(190,195,190,.28)';
    this.c.lineWidth = 1;
    this.c.stroke();
    this.c.setLineDash([]);
  }

  // stretch panel: ribs across the limb
  ribs(u0, u1, v0, v1, pitch) {
    const [x0, x1] = [u0 * this.w, u1 * this.w];
    this.c.fillStyle = this.pal.dark;
    this.c.fillRect(x0, (1 - v1) * this.h, x1 - x0, (v1 - v0) * this.h);
    for (let y = (1 - v1) * this.h; y < (1 - v0) * this.h; y += pitch) {
      const g = this.b.createLinearGradient(0, y, 0, y + pitch);
      g.addColorStop(0, '#202020');
      g.addColorStop(0.5, '#e8e8e8');
      g.addColorStop(1, '#202020');
      this.b.fillStyle = g;
      this.b.fillRect(x0, y, x1 - x0, pitch);
      this.c.fillStyle = 'rgba(255,255,255,.05)';
      this.c.fillRect(x0, y + pitch * 0.3, x1 - x0, pitch * 0.35);
    }
    this.seam([[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]]);
  }

  holes(u0, u1, v0, v1, step) {
    for (let y = (1 - v1) * this.h, r = 0; y < (1 - v0) * this.h; y += step, r++) for (let x = u0 * this.w + (r % 2) * step * 0.5; x < u1 * this.w; x += step) {
      for (const [g, s] of [[this.c, 'rgba(0,0,0,.6)'], [this.b, '#202020']]) {
        g.fillStyle = s;
        g.beginPath();
        g.arc(x, y, step * 0.17, 0, 7);
        g.fill();
      }
    }
  }

  // creases that run across the limb, for the inside of a bend
  creases(u, du, v, dv, n) {
    for (let i = 0; i < n; i++) {
      const y = v - dv + (2 * dv * (i + 0.5)) / n;
      const g = this.b;
      g.strokeStyle = 'rgba(40,40,40,.55)';
      g.lineWidth = 7;
      g.lineCap = 'round';
      const wob = Math.sin(i * 2.4) * 0.012;
      this.path(g, [[u - du, y + wob], [u - du * 0.4, y - wob], [u + du * 0.3, y + wob * 0.6], [u + du, y - wob]], false);
      g.stroke();
    }
  }

  // angle: 0 reads round the limb, 90 along it; flip for mirrored limbs
  text(str, u, v, size, color, { angle = 0, flip = false, font = 'italic 800', family = 'Kanit', outline = null } = {}) {
    const g = this.c;
    g.save();
    g.translate(u * this.w, (1 - v) * this.h);
    if (flip) g.scale(-1, 1);
    g.rotate((angle * Math.PI) / 180);
    g.font = `${font} ${size}px "${family}", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (outline) {
      g.strokeStyle = outline;
      g.lineWidth = size * 0.14;
      g.lineJoin = 'round';
      g.strokeText(str, 0, 0);
    }
    g.fillStyle = color;
    g.fillText(str, 0, 0);
    g.restore();
  }

  textures() {
    const map = suitTexture(this.c.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = suitTexture(this.b.canvas);
    bumpMap.format = THREE.RedFormat; // it is grey
    return { map, bumpMap };
  }
}

function paintTorso(pal) {
  const t = new Leather(1536, 896, pal); // about 1.0 x 0.58 m
  const both = (pts, color) => {
    t.panel(pts, color);
    t.panel(pts.map(([u, v]) => [1 - u, v]), color);
  };
  both([[0.0, 0.1], [0.16, 0.1], [0.2, 0.42], [0.12, 0.62], [0, 0.66]], pal.grey);
  both([[0.17, 0.02], [0.27, 0.02], [0.345, 0.5], [0.33, 0.62], [0.24, 0.5]], pal.main); // flank
  both([[0.275, 0.02], [0.295, 0.02], [0.37, 0.52], [0.335, 0.64], [0.35, 0.5]], pal.light);
  both([[0.15, 1.05], [0.13, 0.78], [0.2, 0.62], [0.36, 0.66], [0.43, 0.8], [0.44, 1.05]], pal.main); // yoke over the shoulders
  both([[0.125, 1.05], [0.105, 0.78], [0.19, 0.6], [0.2, 0.62], [0.13, 0.78], [0.15, 1.05]], pal.light);
  both([[0.365, 0.63], [0.385, 0.62], [0.452, 0.79], [0.456, 1.05], [0.44, 1.05], [0.43, 0.8]], pal.light);
  t.ribs(0.34, 0.66, 0.04, 0.19, 13);
  t.holes(0.385, 0.615, 0.22, 0.3, 11);
  t.text(pal.words[0], 0.5, 0.41, 118, pal.text);
  t.text(pal.words[1], 0.5, 0.63, 62, pal.main);
  t.seam([[0.0, 0], [0.0, 1]]);
  t.seam([[0.999, 0], [0.999, 1]]);
  return t.textures();
}

function paintArm(pal, flip) {
  const t = new Leather(512, 896, pal); // about 0.34 x 0.6 m
  t.panel([[-0.1, -0.05], [1.1, -0.05], [1.1, 0.12], [0.72, 0.15], [0.5, 0.24], [0.28, 0.15], [-0.1, 0.12]], pal.main); // shoulder
  t.panel([[0.28, 0.15], [0.5, 0.24], [0.72, 0.15], [0.72, 0.18], [0.5, 0.27], [0.28, 0.18]], pal.light);
  t.ribs(0.3, 0.7, 0.47, 0.6, 12);
  t.panel([[0.3, 0.64], [0.7, 0.64], [0.62, 0.99], [0.38, 0.99]], pal.main);
  t.panel([[0.24, 0.64], [0.295, 0.64], [0.375, 0.99], [0.33, 0.99]], pal.light);
  t.panel([[0.76, 0.64], [0.705, 0.64], [0.625, 0.99], [0.67, 0.99]], pal.light);
  t.creases(0.0, 0.16, 0.53, 0.07, 5);
  t.creases(1.0, 0.16, 0.53, 0.07, 5);
  t.text(pal.words[2], 0.5, 0.36, 50, pal.text, { angle: 180, flip: !flip });
  t.text(pal.words[3], 0.5, 0.71, 64, pal.dark, { angle: 180, flip: !flip });
  return t.textures();
}

function paintLeg(pal, flip) {
  const t = new Leather(768, 1216, pal); // about 0.5 x 0.84 m
  // u: 0.5 front of the leg, 0.25 / 0.75 outer or inner side
  t.panel([[0.56, 0.1], [0.92, 0.12], [0.9, 0.2], [0.8, 0.44], [0.62, 0.34]], pal.main); // outer thigh
  t.panel([[0.52, 0.09], [0.55, 0.095], [0.615, 0.34], [0.8, 0.445], [0.79, 0.475], [0.59, 0.365]], pal.light);
  t.panel([[0.08, 0.12], [0.38, 0.12], [0.36, 0.4], [0.12, 0.42]], pal.grey); // inner thigh, suede
  t.ribs(0.34, 0.68, 0.375, 0.455, 12);
  t.panel([[0.36, 0.6], [0.66, 0.6], [0.6, 0.95], [0.42, 0.95]], pal.main);
  t.panel([[0.67, 0.6], [0.7, 0.6], [0.64, 0.95], [0.61, 0.95]], pal.light);
  t.creases(0.0, 0.17, 0.5, 0.06, 5);
  t.creases(1.0, 0.17, 0.5, 0.06, 5);
  t.creases(0.5, 0.2, 0.03, 0.05, 4);
  t.text(pal.words[2], 0.745, 0.255, 76, pal.text, { angle: flip ? 82 : -98, flip, outline: pal.dark });
  return t.textures();
}

// ---------------------------------------------------------------- helmet
// Centre between the ears; X forward, Y up, Z right.
function helmetParts(h) {
  const shellParts = [
    limb(v3(-0.012, 0.012, 0), v3(-0.012, 0.012, 0), [0.1235, 0.137], [0.1235, 0.137], Z, { cap: 0.139, axis: X }),
    limb(v3(0.012, -0.058, 0), v3(0.012, -0.058, 0), [0.112, 0.074], [0.112, 0.074], Z, { cap: 0.139, axis: X, k: 0.035 }),
    limb(v3(0.078, -0.082, 0.028), v3(0.078, -0.082, -0.028), [0.07, 0.036], [0.07, 0.036], X, { cap: 0.03, k: 0.03 }), // chin
    limb(v3(-0.06, -0.04, 0), v3(-0.06, -0.055, 0), [0.106, 0.09], [0.104, 0.088], Z, { cap: 0.06, k: 0.04 }),
    limb(v3(-0.085, 0.098, 0), v3(-0.158, 0.066, 0), [0.062, 0.018], [0.05, 0.006], Z, { cap: 0.01, k: 0.03 }), // spoiler
  ];
  const outer = union(shellParts);
  // a point on the shell, from angles round and above the eye port's centre
  const onShell = (az, el, lift = 0) => {
    const d = v3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    let [a, b] = [0.05, 0.25];
    for (let i = 0; i < 30; i++) {
      const m = (a + b) / 2;
      if (outer(d.x * m, 0.008 + d.y * m, d.z * m) < lift) a = m;
      else b = m;
    }
    return d.multiplyScalar(a).add(v3(0, 0.008, 0));
  };
  // eye port, in angles seen from the centre
  const port = (x, y, z) => {
    const az = Math.abs(Math.atan2(z, x));
    const el = Math.atan2(y - 0.008, Math.hypot(x, z));
    const w = 1.34;
    const mid = -0.03 + 0.05 * (az / w) ** 2;
    const half = 0.40 - 0.2 * Math.min(1.2, az / w) ** 2.2;
    const q = (Math.abs(az / w) ** 4 + Math.abs((el - mid) / half) ** 4) ** 0.25;
    return (q - 1) * 0.05;
  };
  const shell = surface((x, y, z) => {
    let d = outer(x, y, z);
    if (d > 0.012) return d;
    const e = d;
    if (e > -0.03) d = smax(d, -smax(port(x, y, z), -(e + 0.0075), 0.002), 0.0025);
    // opening for the head
    d = smax(d, -limbDistance(neckHole, x, y, z), 0.008);
    // chin vent
    return smax(d, -limbDistance(chin, x, y, z), 0.003);
  }, [-0.19, -0.16, -0.14], [0.175, 0.17, 0.14], h);
  const visor = surface((x, y, z) => { const e = outer(x, y, z); return Math.abs(e) > 0.03 ? Math.abs(e) - 0.011 : smax(smax(e + 0.0008, -(e + 0.011), 0.001), port(x, y, z) - 0.0035, 0.0015); }, [-0.02, -0.095, -0.135], [0.165, 0.095, 0.135], h * 0.8, { eps: 0.005 });
  // colour by place: rim and inside dark, the rest from the painted map
  const uv = [];
  const col = [];
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    uv.push(0.5 - Math.atan2(z, x) / (Math.PI * 2), 0.5 + Math.atan2(y, Math.hypot(x, z)) / Math.PI);
    const c = outer(x, y, z) < -0.0045 ? 0.03 : 1;
    col.push(c, c, c);
  }
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shell.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // vents: two on the forehead with a slider each, two at the back
  const vents = [];
  for (const e of [1, -1]) {
    vents.push([onShell(e * 0.24, 0.80), onShell(e * 0.42, 1.02), 0.013, 0.0105, 0.0052], [onShell(e * 0.29, 0.865, 0.0045), onShell(e * 0.345, 0.945, 0.0045), 0.0045, 0.0045, 0.0028]);
    vents.push([onShell(e * (Math.PI - 0.62), 0.6), onShell(e * (Math.PI - 0.5), 0.36), 0.0095, 0.0075, 0.0045]);
  }
  const vent = vents.map(([a, b, w0, w1, t]) => {
    const out = a.clone().add(b).normalize();
    const f = union([limb(a, b, [w0, t], [w1, t * 0.8], v3(0, 0, 0).crossVectors(b.clone().sub(a), out), { cap: w0 * 0.7 })]);
    const box = [a.clone().min(b).subScalar(0.018), a.clone().max(b).addScalar(0.018)].map((q) => q.toArray());
    return surface(f, box[0], box[1], 0.0022 * (h / 0.005));
  });
  // rubber seal round the eye port
  const ring = [];
  for (let i = 0; i < 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const root = (c) => Math.sign(c) * Math.sqrt(Math.abs(c));
    const az = 1.345 * root(Math.cos(t));
    const u = Math.abs(az) / 1.34;
    ring.push(onShell(az, -0.03 + 0.05 * u * u + (0.404 - 0.2 * Math.min(1.2, u) ** 2.2) * root(Math.sin(t)), -0.0008));
  }
  const seal = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 260, 0.004, 8, true);
  // and the edge roll round the neck opening
  const zero = (f, a, b) => {
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2;
      if (f(m) < 0) a = m;
      else b = m;
    }
    return a;
  };
  const edge = [];
  for (let i = 0; i < 72; i++) {
    const [c, s] = [Math.cos((i / 72) * Math.PI * 2), Math.sin((i / 72) * Math.PI * 2)];
    const at = (y) => {
      const r = zero((q) => limbDistance(neckHole, c * q - 0.015, y, s * q), 0.02, 0.2);
      return v3(c * r - 0.015, y, s * r);
    };
    const y = -zero((d) => outer(...at(-d).toArray()), 0.05, 0.17);
    edge.push(at(y + 0.0065));
  }
  const roll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 144, 0.0052, 8, true);
  // visor pivots
  const pivots = [1, -1].map((s) => {
    const c = onShell(s * 1.43, 0.02);
    const n = c.clone().setY(0.2 * c.y).normalize();
    const g = new THREE.LatheGeometry([[0, 0.0045], [0.006, 0.0045], [0.0065, 0.0032], [0.0125, 0.0032], [0.0165, 0.0008], [0.017, -0.006]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 36);
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, n)).translate(c.x, c.y, c.z);
  });
  return { shell: splitSeam(shell), visor, seal, roll, pivots, vent };
}
const neckHole = limb(v3(-0.018, -0.17, 0), v3(-0.012, -0.045, 0), [0.088, 0.098], [0.083, 0.095], Z, { cap: 0.08 });
const chin = limb(v3(0.156, -0.078, 0.03), v3(0.156, -0.078, -0.03), [0.007, 0.012], [0.007, 0.012], Y, { cap: 0.008 });

// triangles that cross u = 0/1 (the back of the helmet) get their own points
function splitSeam(g) {
  const uv = g.attributes.uv;
  const ix = Array.from(g.index.array);
  const extra = new Map();
  const data = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, Array.from(a.array)]));
  for (let t = 0; t < ix.length; t += 3) {
    const us = [0, 1, 2].map((k) => uv.getX(ix[t + k]));
    if (Math.max(...us) - Math.min(...us) < 0.5) continue;
    for (let k = 0; k < 3; k++) {
      if (us[k] > 0.5) continue;
      const i = ix[t + k];
      if (!extra.has(i)) {
        extra.set(i, data.position.length / 3);
        for (const [n, a] of Object.entries(g.attributes)) for (let c = 0; c < a.itemSize; c++) data[n].push(a.array[i * a.itemSize + c] + (n === 'uv' && c === 0 ? 1 : 0));
      }
      ix[t + k] = extra.get(i);
    }
  }
  const o = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) o.setAttribute(n, new THREE.Float32BufferAttribute(data[n], a.itemSize));
  o.setIndex(ix);
  return o;
}

function paintHelmet(pal) {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // a: degrees from straight ahead, b: degrees above level
  const P = (a, b) => [(0.5 + a / 360) * W, (0.5 - b / 180) * H];
  const poly = (pts, color) => {
    for (const s of [1, -1]) for (const k of [-1, 0, 1]) {
      g.beginPath();
      pts.forEach(([a, b], i) => {
        const [x, y] = P(a * s, b);
        g[i ? 'lineTo' : 'moveTo'](x + k * W, y);
      });
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }
  };
  g.fillStyle = pal.base;
  g.fillRect(0, 0, W, H);
  poly([[-2, 92], [182, 92], [182, 62], [120, 52], [60, 60], [-2, 50]], pal.main); // crown
  poly([[-2, 50], [60, 60], [120, 52], [182, 62], [182, 57], [118, 46], [62, 54], [-2, 44]], pal.light);
  poly([[72, 40], [150, 30], [182, 38], [182, 8], [140, -4], [96, 4]], pal.main); // sweep to the back
  poly([[96, 0], [140, -8], [182, 4], [182, -3], [138, -15], [90, -6]], pal.light);
  poly([[-2, -28], [40, -26], [84, -22], [124, -28], [110, -44], [40, -50], [-2, -52]], pal.main); // chin bar
  poly([[-2, -24.5], [40, -22.5], [86, -18.5], [128, -25], [124, -28], [84, -22], [40, -26], [-2, -28]], pal.light);
  const text = (s, a, b, size, color, font = 'italic 900') => {
    const [x, y] = P(a, b);
    g.save();
    g.translate(x, y);
    g.scale(1 / Math.max(0.3, Math.cos((b * Math.PI) / 180)), 1);
    g.font = `${font} ${size}px "Kanit", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(s, 0, 0);
    g.restore();
  };
  for (const s of [1, -1]) {
    text(pal.words[3], s * 124, 21, 104, pal.dark);
    text(pal.words[1], s * 60, -36, 58, pal.dark);
  }
  text(pal.words[0], 0, 40, 40, pal.text);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- hands, feet
// Right hand round the bar. X forward from the wrist, Z outwards along the
// bar (its centre at 0,0), Y up. Mirrored for the left.
function gloveGeometry(h) {
  const on = (deg, r, z) => v3(Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r, z);
  const W = v3(-0.09, 0, -0.004);
  const parts = [limb(W.clone().add(v3(-0.012, 0, 0)), W.clone().add(v3(0.022, 0.006, 0)), [0.034, 0.029], [0.038, 0.027], Z, { k: 0.012 })];
  const fingers = [[-0.0345, 0.0112, 0.96], [-0.0115, 0.0117, 1], [0.0115, 0.0114, 0.98], [0.0335, 0.0102, 0.92]];
  for (const [z, r, s] of fingers) {
    const mcp = on(97, 0.046 * s, z * 1.02);
    const pip = on(14, 0.0405 * s, z);
    const dip = on(-54, 0.0335, z);
    const tip = on(-104, 0.0315, z);
    parts.push(limb(W.clone().add(v3(0.004, 0.006, z * 0.55)), mcp, [0.017, 0.016], [0.0135, 0.0145], Z, { k: 0.014 })); // back of the hand
    parts.push(limb(mcp, pip, [r * 1.05, r * 1.08], [r, r * 1.04], Z, { k: 0.005 }));
    parts.push(limb(pip, dip, [r, r], [r * 0.93, r * 0.93], Z, { k: 0.004 }));
    parts.push(limb(dip, tip, [r * 0.93, r * 0.93], [r * 0.85, r * 0.85], Z, { k: 0.004 }));
  }
  // heel of the hand on the bar, and the thumb under it
  parts.push(limb(v3(-0.062, -0.012, 0.022), v3(-0.032, 0.012, 0.018), [0.024, 0.016], [0.026, 0.014], Z, { k: 0.014 }));
  parts.push(limb(v3(-0.068, -0.012, -0.03), v3(-0.036, -0.018, -0.044), [0.019, 0.018], [0.0145, 0.0145], Y, { k: 0.014 }));
  parts.push(limb(v3(-0.036, -0.018, -0.044), v3(-0.012, -0.033, -0.047), [0.0135, 0.0135], [0.0125, 0.0125], Y, { k: 0.006 }));
  parts.push(limb(v3(-0.012, -0.033, -0.047), v3(0.014, -0.032, -0.044), [0.0125, 0.0125], [0.0108, 0.0108], Y, { k: 0.004 }));
  const f = union(parts);
  const box = [[-0.145, -0.065, -0.075], [0.065, 0.075, 0.065]];
  const glove = surface(f, box[0], box[1], h);
  // hard guard over the knuckles, and sliders on the fingers
  const knuckles = [limb(on(118, 0.054, -0.026), on(118, 0.054, 0.026), [0.019, 0.0085], [0.018, 0.0085], v3(1, 0.55, 0), { cap: 0.017, k: 0.004 })];
  for (const [z, r, s] of fingers) {
    knuckles.push(limb(on(98, 0.0535 * s, z), on(96, 0.0535 * s, z), [0.0105, 0.0085], [0.0105, 0.0085], Z, { k: 0.007 }));
    knuckles.push(limb(on(66, 0.0525 * s, z), on(40, 0.0505 * s, z), [r * 0.72, 0.0055], [r * 0.66, 0.005], Z, { k: 0.001 }));
  }
  const guard = surface(union(knuckles), [-0.07, 0.005, -0.065], [0.065, 0.085, 0.065], h * 0.75);
  return { glove, guard };
}

// Right boot from the ankle: X towards the toes, Y up.
function bootGeometry(h) {
  const sole = BALL.y; // bottom of the sole
  const parts = [
    limb(v3(0, 0, 0), v3(0.012, -0.03, 0), [0.041, 0.047], [0.041, 0.047], Z, { k: 0.03 }),
    limb(v3(-0.034, -0.03, 0), v3(-0.036, -0.058, 0), [0.032, 0.034], [0.033, 0.036], Z, { k: 0.03 }), // heel
    limb(v3(0.03, -0.034, 0), v3(0.118, -0.062, 0.002), [0.038, 0.04], [0.045, 0.026], Z, { k: 0.03 }), // instep
    limb(v3(0.118, -0.064, 0.002), v3(0.172, -0.07, -0.004), [0.045, 0.025], [0.03, 0.018], Z, { k: 0.02, cap: 0.024 }), // toes
  ];
  const f = union(parts);
  const foot = (x, y, z) => smax(f(x, y, z), sole + 0.008 - y, 0.004);
  const boot = surface(foot, [-0.09, -0.105, -0.065], [0.215, 0.065, 0.065], h);
  // sole: the foot's outline a little proud, with an arch in front of the heel
  const outline = (x, z) => Math.min(f(x, sole + 0.022, z), f(x, sole + 0.03, z) + 0.001);
  const under = surface((x, y, z) => {
    const arch = 0.012 * smoothstep(x, -0.012, 0.012) * (1 - smoothstep(x, 0.05, 0.085)) + 0.008 * smoothstep(x, 0.13, 0.2);
    const tread = 0.0014 * Math.max(0, Math.sin(x * 420)) * (y < sole + 0.004 ? 1 : 0);
    return smax(outline(x, z) - 0.003, Math.max(sole + arch * 0.9 + tread - y, y - (sole + 0.013 + arch * 0.25)), 0.003);
  }, [-0.09, -0.105, -0.065], [0.215, -0.06, 0.065], h);
  const guard = surface((x, y, z) => smin(
    smax(Math.abs(f(x, y, z) - 0.001) - 0.003, Math.hypot(x - 0.158, (y + 0.066) * 1.6, z - 0.034) - 0.03, 0.002), // toe slider
    smin(smax(Math.abs(f(x, y, z) - 0.001) - 0.003, Math.hypot(x + 0.066, (y + 0.04) * 0.8, z) - 0.034, 0.002), // heel cup
      smax(Math.abs(f(x, y, z) - 0.001) - 0.0035, Math.hypot(x - 0.002, y + 0.002, Math.abs(z) - 0.043) - 0.021, 0.002), 0.001), 0.001), // ankle
  [-0.09, -0.105, -0.07], [0.215, 0.045, 0.07], h);
  return { boot, under, guard };
}

function mirrored(g) {
  const o = g.clone();
  for (const n of ['position', 'normal']) {
    const a = o.attributes[n];
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i));
  }
  const ix = o.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  return o;
}

// ---------------------------------------------------------------- assembly
export class Rider {
  // detail: 1 is full, larger is coarser
  // later: not all at once, which takes a phone about a second; see finish()
  constructor({ livery = 'krt', detail = 1, later = false } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Rider';
    this.eyes = new THREE.Vector3(); // where the head is now
    this.rest = solvePose(REST, 'zx6r'); // the same body on every bike
    this.bones = BONES.map((n) => {
      const b = new THREE.Bone();
      b.name = 'Rider-' + n;
      b.matrixAutoUpdate = false;
      b.matrix.copy(this.rest.F[n]);
      this.group.add(b);
      return b;
    });
    this.byName = Object.fromEntries(BONES.map((n, i) => [n, this.bones[i]]));
    this.skeleton = new THREE.Skeleton(this.bones, BONES.map((n) => this.rest.F[n].clone().invert()));
    once(this.skeleton);
    this.#materials();
    this.steps = this.#build(detail);
    this.wants = livery;
    if (later) return;
    for (const _ of this.steps);
    this.setLivery(livery);
  }

  // one piece after the other, with a breath in between
  async finish(breathe) {
    for (const _ of this.steps) await breathe();
    this.setLivery(this.wants);
    return this;
  }

  #materials() {
    const leather = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.56, metalness: 0, bumpScale: 2.2, clearcoat: 0.08, clearcoatRoughness: 0.5, ...o });
    this.mat = {
      torso: leather(), armR: leather(), armL: leather(), legR: leather(), legL: leather(),
      hip: leather({ color: '#17191b' }),
      glove: new THREE.MeshStandardMaterial({ roughness: 0.62, vertexColors: true }),
      boot: new THREE.MeshPhysicalMaterial({ roughness: 0.46, vertexColors: true, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#131415', roughness: 0.85 }),
      hard: new THREE.MeshPhysicalMaterial({ color: '#1d1f21', roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      metal: new THREE.MeshStandardMaterial({ color: '#8f9498', roughness: 0.38, metalness: 0.85 }),
      trim: new THREE.MeshStandardMaterial({ color: '#0f1011', roughness: 0.5 }),
      slider: new THREE.MeshStandardMaterial({ color: '#b9bdbb', roughness: 0.6 }),
      shell: shiny(new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04, vertexColors: true })),
      visor: shiny(new THREE.MeshPhysicalMaterial({ color: '#0b0d10', roughness: 0.05, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.5, iridescenceIOR: 1.6 })),
    };
  }

  #add(geometry, material, boneName, name, matrix = null) {
    if (matrix) geometry.applyMatrix4(matrix);
    const m = new THREE.Mesh(geometry, material);
    m.name = 'Rider' + name;
    m.castShadow = m.receiveShadow = true;
    (boneName ? this.byName[boneName] : this.group).add(m);
    return m;
  }

  *#build(detail) {
    const { J, F } = this.rest;
    const { jacket, pants } = suitParts(this.rest);
    const col = (n, i) => v3(0, 0, 0).setFromMatrixColumn(F[n], i);
    const inv = (n) => F[n].clone().invert();
    const h = 0.0085 * detail;

    // jacket and trousers meet at the waist, the jacket on the outside
    const hem = J.pelvis.clone().addScaledVector(col('pelvis', 0), 0.062);
    const hx = col('pelvis', 0);
    const plane = (x, y, z) => (x - hem.x) * hx.x + (y - hem.y) * hx.y + (z - hem.z) * hx.z;
    const spineLine = [J.pelvis.clone().addScaledVector(col('pelvis', 0), -0.04), J.pelvis, J.spine, J.chest, J.chest.clone().addScaledVector(col('chest', 0), 0.09)];
    const torso = limbCurve(spineLine, (t) => col(t < 0.5 ? 'spine' : 'chest', 1));
    const armCurve = (n, s) => limbCurve([J['shoulder' + n], J['shoulder' + n].clone().lerp(J['elbow' + n], 0.8), J['elbow' + n].clone().lerp(J['wrist' + n], 0.2), J['wrist' + n]], v3(-0.55, -0.1, s * 0.83).normalize(), -s);
    const legCurve = (n, s) => limbCurve([J['hip' + n], J['hip' + n].clone().lerp(J['knee' + n], 0.86), J['knee' + n].clone().lerp(J['ankle' + n], 0.14), J['ankle' + n]], (t) => col(t < 0.5 ? 'thigh' + n : 'shin' + n, 1), s);
    const skinMesh = (g, mats, name) => {
      const m = new THREE.SkinnedMesh(g, mats);
      m.name = 'Rider' + name;
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.bind(this.skeleton, new THREE.Matrix4());
      this.group.add(m);
      return m;
    };
    const folds = (...list) => list.flatMap(([n, r, a]) => (J[n] ? [[J[n], r, a]] : [[J[n + 'R'], r, a], [J[n + 'L'], r, a]]));
    const m = this.mat;
    const jg = skin(jacket, [torso, armCurve('R', 1), armCurve('L', -1)], [[-0.42, 0.78, -0.42], [0.36, 1.42, 0.42]], h, (d, x, y, z) => smax(d - 0.003, -plane(x, y, z), 0.008), folds(['elbow', 0.075, 0.0032], ['shoulder', 0.1, 0.0022], ['spine', 0.14, 0.002]));
    this.jacket = skinMesh(jg, [m.torso, m.armR, m.armL], 'Jacket');
    yield;
    const pg = skin(pants, [torso, legCurve('R', 1), legCurve('L', -1)], [[-0.6, 0.45, -0.42], [0.06, 1.2, 0.42]], h, (d, x, y, z) => smax(d, plane(x, y, z) - 0.06, 0.01), folds(['knee', 0.09, 0.0026], ['hip', 0.13, 0.0011]));
    this.pants = skinMesh(pg, [m.hip, m.legR, m.legL], 'Trousers');
    yield;

    // armour cut from the suit's own surface, so that it lies flat on it
    const plate = (field, centre, radius, squash, thick, mat, boneName, name, lift = 0.002) => {
      const R = inv(boneName);
      const c = centre.clone();
      const e = R.elements;
      const near = Math.max(...squash) * radius + 0.012;
      const cl = c.clone().applyMatrix4(R);
      const g = surface((x, y, z) => {
        const lx = (e[0] * x + e[4] * y + e[8] * z + e[12] - cl.x) / squash[0];
        const ly = (e[1] * x + e[5] * y + e[9] * z + e[13] - cl.y) / squash[1];
        const lz = (e[2] * x + e[6] * y + e[10] * z + e[14] - cl.z) / squash[2];
        return smax(Math.abs(field(x, y, z) - lift) - thick, Math.hypot(lx, ly, lz) - radius, 0.004);
      }, [c.x - near, c.y - near, c.z - near], [c.x + near, c.y + near, c.z + near], 0.0036 * detail);
      return this.#add(g, mat, boneName, name, R);
    };
    const jf = jg.userData.field;
    const pf = pg.userData.field;
    for (const [n, s] of [['R', 1], ['L', -1]]) {
      const at = (b, x, y, z) => v3(x, y, z).applyMatrix4(F[b]);
      const outA = v3(-0.35, 0.35, s * 0.87).normalize();
      plate(jf, J['shoulder' + n].clone().addScaledVector(outA, 0.07), 0.052, [1.15, 1, 1], 0.0045, m.metal, 'arm' + n, 'ShoulderCup');
      const outE = J['elbow' + n].clone().multiplyScalar(2).sub(J['shoulder' + n]).sub(J['wrist' + n]).normalize();
      plate(jf, J['elbow' + n].clone().addScaledVector(outE, 0.05).lerp(J['wrist' + n], 0.08), 0.035, [1.4, 1, 1], 0.0055, m.hard, 'fore' + n, 'ElbowSlider');
      // knee: the slider puck on its outer side
      const outK = col('shin' + n, 2).multiplyScalar(s).addScaledVector(col('shin' + n, 1), 0.55).normalize();
      plate(pf, at('shin' + n, 0.018, 0, 0).addScaledVector(outK, 0.064), 0.031, [1.5, 1, 1], 0.0095, m.slider, 'shin' + n, 'KneeSlider', 0.006);
      yield;
    }

    // gloves, with gauntlets on the forearm
    const { glove, guard } = gloveGeometry(0.0036 * detail);
    const pal = PALETTE.krt;
    tint(glove, (x, y, z) => (y > 0.012 && x < -0.03 && Math.abs(z) < 0.02 ? '#2a2d30' : pal.base));
    const left = [mirrored(glove), mirrored(guard)];
    this.#add(glove, m.glove, 'handR', 'GloveRight');
    this.#add(guard, m.hard, 'handR', 'KnuckleGuardRight');
    this.#add(left[0], m.glove, 'handL', 'GloveLeft');
    this.#add(left[1], m.hard, 'handL', 'KnuckleGuardLeft');
    yield;
    const L = BODY.foreArm;
    for (const [n, name] of [['R', 'Right'], ['L', 'Left']]) {
      const cuffPart = limb(v3(L - 0.105, 0, 0), v3(L - 0.004, 0, 0), [0.0525, 0.0495], [0.0385, 0.036], Z, { cap: 0.012 });
      const cuff = surface((x, y, z) => smax(limbDistance(cuffPart, x, y, z) - 0.0018 * smoothstep(0.006 - Math.abs(x - (L - 0.035)), 0, 0.002), L - 0.106 - x, 0.004), [L - 0.13, -0.06, -0.065], [L + 0.02, 0.06, 0.065], 0.0045 * detail);
      tint(cuff, (x) => (Math.abs(x - (L - 0.035)) < 0.007 ? '#34383b' : x < L - 0.1045 ? '#050505' : pal.base));
      this.#add(cuff, m.glove, 'fore' + n, 'Gauntlet' + name);
    }
    yield;

    // boots: foot, and shaft up the shin
    const { boot, under, guard: toe } = bootGeometry(0.0042 * detail);
    tint(boot, (x, y, z) => (y < -0.05 && x > 0.06 ? '#101112' : pal.base));
    this.#add(boot, m.boot, 'footR', 'BootRight');
    this.#add(under, m.rubber, 'footR', 'SoleRight');
    this.#add(toe, m.hard, 'footR', 'BootGuardRight');
    this.#add(mirrored(boot), m.boot, 'footL', 'BootLeft');
    this.#add(mirrored(under), m.rubber, 'footL', 'SoleLeft');
    this.#add(mirrored(toe), m.hard, 'footL', 'BootGuardLeft');
    yield;
    const S = BODY.shin;
    this.bootBands = [];
    for (const [n, name] of [['R', 'Right'], ['L', 'Left']]) {
      const shaft = [limb(v3(S - 0.235, -0.004, 0), v3(S - 0.13, -0.004, 0), [0.0615, 0.0675], [0.055, 0.0605], Z, { cap: 0.012 }), limb(v3(S - 0.14, -0.004, 0), v3(S - 0.03, 0, 0), [0.0555, 0.061], [0.043, 0.049], Z, { k: 0.03, cap: 0.03 })];
      const f = union(shaft);
      const g = surface((x, y, z) => smax(f(x, y, z), S - 0.236 - x, 0.004), [S - 0.26, -0.085, -0.075], [S + 0.03, 0.085, 0.075], 0.0055 * detail);
      this.#add(tint(g, (x, y) => (x < S - 0.2345 ? '#050505' : x < S - 0.222 ? '#2c3033' : pal.base)), m.boot, 'shin' + n, 'BootShaft' + name);
      this.#add(surface((x, y, z) => smax(Math.abs(f(x, y, z) - 0.0015) - 0.0035, ((Math.abs(x - (S - 0.137)) / 0.082) ** 4 + (z / 0.034) ** 4 + (y < 0 ? 9 : 0)) ** 0.25 * 0.03 - 0.03, 0.004), [S - 0.235, 0, -0.06], [S - 0.01, 0.085, 0.06], 0.005 * detail), m.hard, 'shin' + n, 'BootPlate' + name);
    }

    yield;

    // helmet
    const { shell, visor, seal, roll, pivots, vent } = helmetParts(0.005 * detail);
    this.#add(shell, m.shell, 'head', 'Helmet');
    this.#add(visor, m.visor, 'head', 'Visor');
    this.#add(seal, m.trim, 'head', 'VisorSeal');
    this.#add(roll, m.trim, 'head', 'HelmetEdge');
    vent.forEach((g) => this.#add(g, m.trim, 'head', 'HelmetVent'));
    pivots.forEach((g) => this.#add(g, m.trim, 'head', 'VisorPivot'));
  }

  setLivery(name) {
    const pal = colours(name);
    if (typeof document === 'undefined' || this.livery === name) return;
    this.livery = name;
    const set = (mat, tex) => {
      for (const [k, t] of Object.entries(tex)) {
        scrap(mat[k]);
        mat[k] = t;
      }
      mat.needsUpdate = true;
    };
    const { mat } = this;
    set(mat.torso, paintTorso(pal));
    set(mat.armR, paintArm(pal, false));
    set(mat.armL, paintArm(pal, true));
    set(mat.legR, paintLeg(pal, false));
    set(mat.legL, paintLeg(pal, true));
    set(mat.shell, { map: paintHelmet(pal) });
  }

  pose(s) {
    const { J, F } = solvePose(s, undefined, true);
    BONES.forEach((n, i) => this.bones[i].matrix.copy(F[n]));
    this.eyes.copy(J.head);
  }

  // For a camera inside the helmet: the head and torso are not drawn, but
  // still cast their shadow.
  firstPerson(on) {
    if (on === this.inside) return;
    this.inside = on;
    for (const m of this.#head()) m.colorWrite = m.depthWrite = !on;
  }

  // the ambient-occlusion pass draws with its own material, so there the
  // same parts have to go altogether
  skipHidden(on) {
    for (const m of this.#head()) m.visible = !(on && this.inside);
  }

  #head() {
    const { torso, shell, visor, trim } = this.mat;
    return [torso, shell, visor, trim];
  }
}
