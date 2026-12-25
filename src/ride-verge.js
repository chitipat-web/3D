// Blades of grass that stand up along the road: short strips of them strewn over
// the verge, most of them facing whoever rides past, as high as a hand is wide.
// Only those close by are drawn, and they sink into the ground before they go.
import * as THREE from 'three';
import { bedStart, pitsOf, shoulder } from './ride-ground.js';
import { edit, glowing, matte, std, upright } from './ride-mesh.js';
import { grounded } from './ride-air.js';
import { canvas, rnd, span, texture } from './ride-textures.js';
import { meanOf } from './ride-scans.js';

const FAR = 62; // metres
const LONG = 48; // of the circuit in one piece, in metres
const WIDE = 5.5; // of the verge, on either side

// a strip of blades that repeats from left to right: grey, the ground tints it
function blades() {
  const [W, H] = [1024, 64];
  const [c, g] = canvas(W, H);
  g.lineCap = 'round';
  for (let k = 0; k < 1150; k++) {
    const l = k / 1150;
    const x = rnd() * W;
    const top = H * (1 - span(0.25, 0.96) * (0.72 + 0.28 * Math.sin(x * 0.043) * Math.sin(x * 0.0123 + 1)));
    const v = 92 + 120 * l * span(0.7, 1.15);
    const bend = span(-14, 14);
    const dry = rnd() < 0.16 ? 1 : 0;
    const shade = g.createLinearGradient(0, H, 0, top);
    const col = (q) => `rgb(${(v + dry * 34) * q},${(v + dry * 10) * q},${(v - dry * 22) * q})`;
    shade.addColorStop(0, col(0.6));
    shade.addColorStop(0.55, col(0.9));
    shade.addColorStop(1, col(1.1));
    g.strokeStyle = shade;
    g.lineWidth = span(1.2, 2.5);
    for (const o of [-W, 0, W]) {
      if (x + o < -20 || x + o > W + 20) continue;
      g.beginPath();
      g.moveTo(x + o, H + 2);
      g.quadraticCurveTo(x + o + bend * 0.2, (H + top) / 2, x + o + bend, top);
      g.stroke();
    }
  }
  const t = texture(c, { aniso: 2 });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Puts them into the world. Returns a function to call with the camera's place.
export function verge(track, world, { small = false } = {}) {
  const each = small ? 0.62 : 0.36; // square metres for one strip
  const beds = new Map(); // how far out gravel or tarmac takes the place of grass
  for (const c of track.corners) for (let i = c.a - 12; i <= c.b + 6; i++) beds.set(track.at(i) * 2 + (c.out > 0 ? 1 : 0), c.apron ? 7.4 : bedStart(c, i) - 0.5);
  const kerbs = new Set(track.kerbs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => track.at(a + k))));
  const [r, g, b] = meanOf('grass').toArray();
  const mat = matte(glowing(upright(grounded(std({ map: blades(), color: new THREE.Color(r * 2.7, g * 2.7, b * 2.7), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }))), 0.7));
  edit(mat, 'verge', (h) => {
    // what is far off sinks into the ground; the top of each row sways a little
    h.vertexShader = h.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float left = 1.0 - smoothstep( ${(FAR * 0.55).toFixed(1)}, ${(FAR * 0.95).toFixed(1)}, distance( ( modelMatrix * vec4( position, 1.0 ) ).xyz, cameraPosition ) );
      transformed.y -= ( 1.0 - left ) * 0.16;`);
  });
  const pieces = [];
  const count = Math.round(track.length / LONG);
  for (let k = 0; k < count; k++) {
    const [from, to] = [k, k + 1].map((v) => (v * track.n) / count);
    const pos = [];
    const uv = [];
    const idx = [];
    for (let n = ((to - from) * track.step * WIDE * 2) / each; n > 0; n--) {
      const s = from + rnd() * (to - from);
      const side = rnd() < 0.5 ? -1 : 1;
      const i = Math.floor(s) % track.n;
      const f = s - Math.floor(s);
      const wall = track.wall(i, side);
      if (side === pitsOf(track).side && wall < 13) continue;
      const d = (kerbs.has(i) ? 8.5 : 6.3) + rnd() * WIDE;
      if (d > (beds.get(i * 2 + (side > 0 ? 1 : 0)) ?? wall - 0.3) || track.k[i] * side * d > 0.8) continue;
      const on = (j, e) => { const [x, z] = track.point(j, e); return [x, shoulder(track, j, e), z]; };
      // the ground here, along the road and across it
      const [p, ahead, out] = [on(i, side * d), on(i + 1, side * d), on(i, side * (d + 1))];
      const along = ahead.map((v, c) => (v - p[c]) / track.step);
      const over = out.map((v, c) => v - p[c]);
      const turn = span(-0.8, 0.8);
      const [ca, sa] = [Math.cos(turn), Math.sin(turn)];
      const half = span(0.45, 0.75);
      const high = span(0.045, 0.1);
      const sway = span(-0.04, 0.04);
      const first = pos.length / 3;
      const u = rnd();
      for (const e of [-1, 1]) {
        const at = p.map((v, c) => v + along[c] * (f * track.step + e * half * sa) + over[c] * e * half * ca);
        pos.push(at[0], at[1] - 0.014, at[2], at[0] + along[0] * sway, at[1] + high, at[2] + along[2] * sway);
        uv.push(u + (e * half) / 1.5, 0, u + (e * half) / 1.5, 0.98);
      }
      idx.push(first, first + 2, first + 1, first + 2, first + 3, first + 1);
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    // lit as the ground under them is
    g.setAttribute('normal', new THREE.Int8BufferAttribute(Int8Array.from({ length: pos.length }, (_, k) => (k % 3 === 1 ? 127 : 0)), 3, true));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const o = new THREE.Mesh(g, mat);
    o.name = 'Verge';
    o.userData.cards = true; // too fine for the map of shades
    o.renderOrder = 63;
    world.add(o);
    pieces.push(o);
  }
  return (at) => {
    for (const o of pieces) o.visible = at.distanceTo(o.geometry.boundingSphere.center) - o.geometry.boundingSphere.radius < FAR;
  };
}
