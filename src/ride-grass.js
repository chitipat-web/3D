// Tall grass and weeds along the barriers: pictures of real plants, taken by
// tools/bake/grass.mjs, on cards that stand crosswise.
import * as THREE from 'three';
import { air } from './ride-air.js';
import { unpack } from './ride-baked.js';
import { edit } from './ride-mesh.js';
import { sent } from './scrap.js';

const [ACROSS, DOWN] = [2, 4]; // pictures of the sheet
// which of them grow where, the common ones more often
const GREEN = [0, 0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 6];
const WARM = [0, 0, 1, 1, 2, 2, 6, 6, 6, 7]; // no dandelions there
const SHORT = [3, 0, 1];

let made = null;
export async function loadGrass() {
  if (made) return;
  const { default: b } = await import('./baked/grass.js');
  const [sheet, row] = [sent(await unpack(b.size, [b.cover], { colour: b.colour })), sent(await unpack(b.row, [b.rowCover], { colour: b.rowColour }))];
  for (const t of [sheet, row]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  row.wrapS = THREE.RepeatWrapping;
  made = { sheet, row };
}
export const hasGrass = () => !!made;
export const shortRow = () => made.row;

// Blades are thinner than a dot of the screen before long: what is left of them
// in the smaller pictures counts for more, and their edges are soft.
export function fineEdges(m, [w, h]) {
  Object.assign(m, { alphaTest: 0, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  return edit(m, 'fineEdges', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 dx = dFdx( vMapUv ) * vec2( ${w.toFixed(1)}, ${h.toFixed(1)} ), dy = dFdy( vMapUv ) * vec2( ${w.toFixed(1)}, ${h.toFixed(1)} );
        float level = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        float a = diffuseColor.a * ( 1.0 + level * 0.3 );
        diffuseColor.a = clamp( ( a - 0.4 ) / max( fwidth( a ), 0.1 ) + 0.5, 0.0, 1.0 );
        if ( diffuseColor.a < 0.03 ) discard;
      }`);
  });
}

// Wet blades are darker, as the ground under them is, and little light gets down
// to their feet. foot: where that is in the picture, 0 to 1 from the tips down.
export const wetted = (m, foot = '0.0') => edit(m, `wetted ${foot}`, (s) => {
  s.uniforms.airWet = air.airWet;
  if (!s.fragmentShader.includes('uniform float airWet')) s.fragmentShader = `uniform float airWet;\n${s.fragmentShader}`;
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= ( 1.0 - 0.42 * airWet ) * ( 1.0 - 0.45 * ${foot} );`);
});

// m: a material as other cards have it. Returns it with the pictures, one of
// them for every instance ('cell'), swaying a little.
export function dressed(m) {
  m.map = made.sheet;
  fineEdges(m, [1024, 1024]);
  wetted(m);
  return edit(m, 'grassCells', (s) => {
    s.uniforms.airTime = air.airTime;
    if (!s.vertexShader.includes('uniform float airTime')) s.vertexShader = `uniform float airTime;\n${s.vertexShader}`;
    s.vertexShader = `attribute float cell;\n${s.vertexShader}`
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        {
          float which = floor( abs( cell ) );
          vec2 q = vec2( cell < 0.0 ? 1.0 - uv.x : uv.x, 1.0 - uv.y ) * vec2( 0.98, 0.97 ) + vec2( 0.01, 0.012 );
          vMapUv = ( vec2( mod( which, ${ACROSS.toFixed(1)} ), floor( which / ${ACROSS.toFixed(1)} ) ) + q ) / vec2( ${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)} );
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += uv.y * uv.y * 0.05 * ( sin( airTime * 1.7 + instanceMatrix[ 3 ].x * 0.3 ) + 0.5 * sin( airTime * 4.1 + instanceMatrix[ 3 ].z ) );`);
  });
}

// the picture for one clump, turned round for every other one
export function pick(chance, { warm, short }) {
  const of = short ? SHORT : warm ? WARM : GREEN;
  const k = chance * of.length;
  return (of[Math.floor(k)] + 0.5) * (k % 1 < 0.5 ? -1 : 1);
}
