// Real surfaces: scans of tarmac, grass, gravel, painted concrete and walls,
// see tools/bake/surfaces.py. One picture tells how the surface leans (red:
// along x, green: along z), how pale it is (blue) and how high (alpha); grass
// and gravel have one of their colours as well. Laid on by metres.
import * as THREE from 'three';
import { unpack } from './ride-baked.js';
import { edit } from './ride-mesh.js';
import { sent } from './scrap.js';

const FROM = {
  tar: () => import('./baked/scan-tar.js'),
  grass: () => import('./baked/scan-grass.js'),
  gravel: () => import('./baked/scan-gravel.js'),
  paint: () => import('./baked/scan-paint.js'),
  wall: () => import('./baked/scan-wall.js'),
};
const FEW = ['paint', 'wall']; // seen in small pieces only
const scans = {};
let made = 0;

// fine: with all the pixels they have
export async function loadScans(fine) {
  const size = fine ? 1024 : 512;
  if (made === size) return;
  for (const [name, get] of Object.entries(FROM)) {
    const { default: b } = await get();
    const s = FEW.includes(name) ? 512 : size;
    const old = scans[name];
    const lean = sent(await unpack([s, s], [b.east, b.south, b.tone, b.high]));
    const colour = b.colour ? sent(await unpack([s, s], [], { colour: b.colour })) : null;
    if (colour) colour.colorSpace = THREE.SRGBColorSpace;
    for (const t of [lean, colour]) if (t) Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: fine ? 8 : 4 });
    old?.lean.value.dispose();
    old?.colour.value?.dispose();
    // whoever has one of these keeps it: only what is inside changes
    scans[name] = { lean: old?.lean ?? { value: null }, colour: old?.colour ?? { value: null }, mean: { value: new THREE.Vector3(...(b.mean ?? [1, 1, 1])) }, metres: b.metres };
    scans[name].lean.value = lean;
    scans[name].colour.value = colour;
  }
  made = size;
}

const lay = (h, name) => {
  const s = scans[name];
  h.uniforms.scan = s.lean;
  h.uniforms.scanColour = s.colour;
  h.uniforms.scanMean = s.mean;
};
// the ground's own x and z, which `grounded` hands on
const LEAN = (k) => `#include <normal_fragment_maps>
  normal = normalize( normal + ( viewMatrix * vec4( scanned.r - 0.5, 0.0, scanned.g - 0.5, 0.0 ) ).xyz * ${(2 * k).toFixed(2)} );`;

// Grass and gravel: the scan is the colour. Laid on once more at a larger size
// and turned, so that it does not repeat, and in patches as wide as a field.
export const covered = (m, name, { lean = 1, patch = 0.7, metres = scans[name].metres } = {}) => edit(m, `covered ${name} ${lean} ${patch} ${metres}`, (h) => {
  lay(h, name);
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D scan, scanColour;\nuniform vec3 scanMean;\nvec4 scanned;')
    .replace('#include <map_fragment>', `
      vec2 on = vAirAt * ${(1 / metres).toFixed(4)};
      float away = length( vViewPosition );
      scanned = texture2D( scan, on );
      vec3 c1 = texture2D( scanColour, mat2( 0.8, 0.6, -0.6, 0.8 ) * on * 0.31 + 0.37 ).rgb / scanMean;
      vec3 c2 = texture2D( scanColour, mat2( 0.28, -0.96, 0.96, 0.28 ) * on * 0.023 + 0.11 ).rgb / scanMean;
      diffuseColor.rgb *= mix( scanMean, texture2D( scanColour, on ).rgb, 0.35 + 0.65 * exp( - away * 0.03 ) );
      diffuseColor.rgb *= mix( vec3( 1.0 ), c1, 0.55 ) * mix( vec3( 1.0 ), c2, ${patch.toFixed(2)} );
      // little light gets down between the blades and the stones
      diffuseColor.rgb *= mix( 1.0, 0.45 + 0.9 * scanned.a, exp( - away * 0.05 ) );`)
    .replace('#include <normal_fragment_maps>', LEAN(lean));
});

// Tarmac and concrete under paint of their own: the scan gives the grain, and
// at a much larger size what years have done to it. worn: where the paint has
// come off, down to this colour.
export const grained = (m, name, { lean = 1, tone = 1, old = 0.5, metres = scans[name].metres, worn = null } = {}) => edit(m, `grained ${name} ${lean} ${tone} ${old} ${metres} ${worn}`, (h) => {
  lay(h, name);
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D scan;\nvec4 scanned;')
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 on = vAirAt * ${(1 / metres).toFixed(4)};
      scanned = texture2D( scan, on );
      float years = texture2D( scan, mat2( 0.6, 0.8, -0.8, 0.6 ) * on * 0.071 ).a - 0.5;
      ${worn ? `diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${worn.join()} ), 0.85 * smoothstep( 0.66, 0.78, scanned.a * 0.5 + texture2D( scan, on.yx * 0.23 ).a * 0.5 ) );` : ''}
      diffuseColor.rgb *= max( 0.0, 1.0 + ( scanned.b * 2.0 - 1.0 ) * ${tone.toFixed(2)} ) * ( 1.0 + years * ${old.toFixed(2)} );`)
    .replace('#include <normal_fragment_maps>', LEAN(lean))
    // against a low sun the stones stand in each other's way
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.55;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min( 1.0, roughnessFactor * ( 1.12 - 0.3 * scanned.a ) );');
});

// Walls, by the picture they already have: `times` of the scan to one of it.
export const weathered = (m, times = [1, 1], tone = 1.6) => edit(m, `weathered ${times} ${tone}`, (h) => {
  lay(h, 'wall');
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D scan;')
    .replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= max( 0.0, 1.0 + ( texture2D( scan, vMapUv * vec2( ${times.map((v) => v.toFixed(2)).join()} ) ).b * 2.0 - 1.0 ) * ${tone.toFixed(2)} );`);
});

export const meanOf = (name) => scans[name].mean.value;
