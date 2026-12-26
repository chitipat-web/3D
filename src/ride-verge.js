// Blades of grass that stand up along the road: short strips of them strewn over
// the verge, most of them facing whoever rides past, as high as a hand is wide.
// Only those close by are drawn, and they sink into the ground before they go.
import * as THREE from 'three';
import { bedStart, pitsOf, shoulder } from './ride-ground.js';
import { edit, glowing, matte, sparse, std, upright } from './ride-mesh.js';
import { grounded } from './ride-air.js';
import { rnd, span } from './ride-textures.js';
import { meanOf } from './ride-scans.js';
import { fineEdges, shortRow, wetted } from './ride-grass.js';

const FAR = 62; // metres
const LONG = 48; // of the circuit in one piece, in metres
const WIDE = 5.5; // of the verge, on either side

// Puts them into the world. Returns a function to call with the camera's place.
export function verge(track, world, { small = false } = {}) {
  const each = small ? 0.62 : 0.36; // square metres for one strip
  const beds = new Map(); // how far out gravel or tarmac takes the place of grass
  for (const c of track.corners) for (let i = c.a - 12; i <= c.b + 6; i++) beds.set(track.at(i) * 2 + (c.out > 0 ? 1 : 0), c.apron ? 7.4 : bedStart(c, i) - 0.5);
  const kerbs = new Set(track.kerbs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => track.at(a + k))));
  const [r, g, b] = meanOf('grass').toArray();
  const mat = sparse(matte(glowing(upright(grounded(std({ map: shortRow(), color: new THREE.Color(r * 5.6, g * 5.6, b * 5.6), side: THREE.DoubleSide, roughness: 1 }))), 0.3)));
  fineEdges(mat, [1024, 128]);
  wetted(mat, 'vMapUv.y');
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
      const turn = span(-0.8, 0.8);
      const [ca, sa] = [Math.cos(turn), Math.sin(turn)];
      const half = span(0.45, 0.75);
      // none of it over the tarmac: its ends are cut straight
      const d = (kerbs.has(i) ? 8.4 : 6.1) + half * ca + rnd() * WIDE;
      if (d > (beds.get(i * 2 + (side > 0 ? 1 : 0)) ?? wall - 0.3) || track.k[i] * side * d > 0.8) continue;
      const on = (j, e) => { const [x, z] = track.point(j, e); return [x, shoulder(track, j, e), z]; };
      // the ground here, along the road and across it
      const [p, ahead, out] = [on(i, side * d), on(i + 1, side * d), on(i, side * (d + 1))];
      const along = ahead.map((v, c) => (v - p[c]) / track.step);
      const over = out.map((v, c) => v - p[c]);
      const high = span(0.05, 0.11);
      const sway = span(-0.04, 0.04);
      const first = pos.length / 3;
      const u = rnd();
      for (const e of [-1, 1]) {
        const at = p.map((v, c) => v + along[c] * (f * track.step + e * half * sa) + over[c] * e * half * ca);
        pos.push(at[0], at[1] - 0.014, at[2], at[0] + along[0] * sway, at[1] + high, at[2] + along[2] * sway);
        // as wide as they are for this height; the first row of the picture is its top
        const q = u + (e * half) / (high * 8);
        uv.push(q, 0.99, q, 0.02);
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
