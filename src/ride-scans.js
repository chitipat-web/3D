// Real surfaces: scans of tarmac, grass, gravel, painted concrete and walls,
// see tools/bake/surfaces.py. One picture tells how the surface leans (red:
// along x, green: along z), how pale it is (blue) and how high (alpha); grass
// and gravel have one of their colours as well. Laid on by metres.
import * as THREE from 'three';
import { unpack } from './ride-baked.js';
import { SMEAR } from './ride-air.js';
import { edit, uneven } from './ride-mesh.js';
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
const LEAN = (k, flat = '') => `#include <normal_fragment_maps>
  normal = normalize( normal + ( viewMatrix * vec4( scanned.r - 0.5, 0.0, scanned.g - 0.5, 0.0 ) ).xyz * ${(2 * k).toFixed(2)}${flat} );`;

// Rain on tarmac and paint. Its film fills the hollows between the stones, and
// where the ground lies a little lower it stands in pools, with a ring wherever
// a drop falls in. What stands beside the road is mirrored in it (ride-mirror.js),
// sharp in the pools and drawn out towards the eye on the film. Without that
// picture the sky is taken away low over the road, where trees would hide it.
const WET = `
uniform float airWet, airTime;
uniform sampler2D airSeen;
uniform mat4 airLook;
uniform vec4 airMirror;
float pool = 0.0;
vec2 rings = vec2( 0.0 );
vec4 mirrored = vec4( 0.0 );
vec2 ringsAt( vec2 p, float t ) {
  vec2 cell = floor( p );
  vec3 r = fract( sin( vec3( dot( cell, vec2( 127.1, 311.7 ) ), dot( cell, vec2( 269.5, 183.3 ) ), dot( cell, vec2( 419.2, 371.9 ) ) ) ) * 43758.5453 );
  float age = fract( t + r.z );
  vec2 d = fract( p ) - 0.3 - 0.4 * r.xy;
  float l = length( d );
  float e = ( l - age * 0.3 ) * 34.0;
  return d / max( l, 0.01 ) * sin( e ) * exp( - e * e * 0.12 ) * ( 1.0 - age );
}
vec4 seenAt( vec3 p ) {
  vec4 s = airLook * vec4( p, 1.0 );
  vec4 c = texture2D( airSeen, s.xy / s.w );
  return vec4( c.rgb * c.rgb, 1.0 ) * c.a;
}`;
const SOAK = `
      if ( airWet > 0.0 ) {
        float lie = texture2D( scan, mat2( 0.28, 0.96, -0.96, 0.28 ) * on * 0.0131 ).a * 0.62 + years * 0.38;
        pool = airWet * smoothstep( 0.36, 0.52, lie + 0.06 );
        diffuseColor.rgb *= mix( 1.0, mix( 0.5, 0.34, pool ), airWet );
        if ( length( vViewPosition ) < 24.0 ) rings = ringsAt( vAirAt * 5.0, airTime * 1.9 ) + ringsAt( vAirAt * 4.1 + 7.7, airTime * 1.6 );
      }`;
const SHEEN = `
      if ( airWet > 0.0 ) {
        vec3 to = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
        float bare = smoothstep( 0.02, 0.3, to.y );
        if ( airMirror.w > 0.5 ) {
          vec3 p = - vViewPosition;
          float far = length( p );
          p += ( normal - airMirror.xyz ) * min( far, 9.0 ) * 0.22;
          vec3 along = normalize( p - airMirror.xyz * dot( airMirror.xyz, p ) ) * min( far * 0.1, 2.4 ) * ( 1.0 - 0.9 * pool );
          mirrored = ( seenAt( p - along * 0.75 ) + seenAt( p - along * 0.25 ) + seenAt( p + along * 0.25 ) + seenAt( p + along * 0.75 ) ) * 0.25;
          bare = ( 1.0 - mirrored.a ) * mix( 0.7, 1.0, bare );
        } else bare = mix( 0.34, 1.0, bare );
        reflectedLight.indirectSpecular *= mix( 1.0, bare, airWet );
      }`;
// that picture has the colours of the screen already, so it comes in last
const MIRRORED = `#include <colorspace_fragment>
      if ( mirrored.a > 0.0 ) {
        float lost = 1.0 - saturate( dot( geometryViewDir, normal ) );
        float back = airWet * ( 0.03 + 0.97 * lost * lost * lost * lost * lost ) * mix( 0.62, 0.95, pool );
        gl_FragColor.rgb = sqrt( gl_FragColor.rgb * gl_FragColor.rgb + mirrored.rgb * back );
      }`;

const EARTH = 'vec3( 0.150, 0.118, 0.080 )'; // bare, dry
// Grass and gravel: the scan is the colour. Laid on once more at a larger size
// and turned, so that it does not repeat, and in patches as wide as a field.
// blur: how far to blur those two, where single stones would grow into slabs.
// rim: it has `rim`, how far from the middle of the road it is, and at the road's
// edge grows thinner and gives way to bare earth.
export const covered = (m, name, { lean = 1, patch = 0.7, blur = 0, metres = scans[name].metres, rim = false } = {}) => edit(m, `covered ${name} ${lean} ${patch} ${blur} ${metres} ${rim}`, (h) => {
  lay(h, name);
  if (rim) h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute float rim;\nvarying float vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform sampler2D scan, scanColour;\nuniform vec3 scanMean;\nuniform float airWet;\nvec4 scanned;${rim ? `\nvarying float vRim;${SMEAR}` : ''}`)
    .replace('#include <map_fragment>', `
      vec2 on = vAirAt * ${(1 / metres).toFixed(4)};
      float away = length( vViewPosition );
      scanned = texture2D( scan, on );
      vec3 c1 = texture2D( scanColour, mat2( 0.8, 0.6, -0.6, 0.8 ) * on * 0.31 + 0.37, ${blur.toFixed(1)} ).rgb / scanMean;
      vec3 c2 = texture2D( scanColour, mat2( 0.28, -0.96, 0.96, 0.28 ) * on * 0.023 + 0.11, ${blur.toFixed(1)} ).rgb / scanMean;
      vec3 c0 = texture2D( scanColour, on ).rgb;${rim ? `
      float smear = vRim < 40.0 ? 0.85 * smearAt( vAirAt, 0.03 ) : 0.0;
      if ( smear > 0.02 ) {
        c0 = mix( c0, texture2D( scanColour, vec2( vRim * ${(1 / metres).toFixed(4)}, dot( vAirAt, vec2( 0.0021, 0.0034 ) ) ) ).rgb, smear );
        scanned = mix( scanned, vec4( 0.5 ), smear );
      }` : ''}
      diffuseColor.rgb *= mix( scanMean, c0, 0.35 + 0.65 * exp( - away * 0.03 ) );
      diffuseColor.rgb *= mix( vec3( 1.0 ), c1, 0.55 ) * mix( vec3( 1.0 ), c2, ${patch.toFixed(2)} );
      diffuseColor.rgb *= 1.0 - 0.34 * airWet;
      // little light gets down between the blades and the stones
      diffuseColor.rgb *= mix( 1.0, 0.45 + 0.9 * scanned.a, exp( - away * 0.05 ) );${rim ? `
      float bare = 1.0 - smoothstep( 0.02, 0.62, vRim - 6.0 + ( scanned.a - 0.5 ) * 0.7 - ( c1.g - 0.9 ) * 0.4 );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${EARTH} * ( 0.55 + 0.9 * scanned.a ) * ( 1.0 - 0.4 * airWet ), bare * 0.92 );` : ''}`)
    .replace('#include <normal_fragment_maps>', LEAN(lean));
});

// Tarmac and concrete under paint of their own: the scan gives the grain, and
// at a much larger size what years have done to it. worn: where the paint has
// come off, down to this colour.
// road: it is the road itself, 12 m from edge to edge of its picture.
export const grained = (m, name, { lean = 1, tone = 1, old = 0.5, metres = scans[name].metres, worn = null, road = false } = {}) => edit(uneven(m), `grained ${name} ${lean} ${tone} ${old} ${metres} ${worn} ${road}`, (h) => {
  lay(h, name);
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform sampler2D scan;\nvec4 scanned;${WET}${road ? SMEAR : ''}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 on = vAirAt * ${(1 / metres).toFixed(4)};
      scanned = texture2D( scan, on );
      float years = texture2D( scan, mat2( 0.6, 0.8, -0.8, 0.6 ) * on * 0.071 ).a - 0.5;${road ? `
      float smear = smearAt( vAirAt, 0.02 );
      if ( smear > 0.02 ) scanned = mix( scanned, vec4( 0.5, 0.5, mix( 0.5, texture2D( scan, vec2( vMapUv.x * ${(12 / metres).toFixed(3)}, vMapUv.y * 0.05 ) ).b, 0.55 ), 0.5 ), smear );` : ''}
      ${worn ? `diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${worn.join()} ), 0.85 * smoothstep( 0.66, 0.78, scanned.a * 0.5 + texture2D( scan, on.yx * 0.23 ).a * 0.5 ) );` : ''}
      diffuseColor.rgb *= max( 0.0, 1.0 + ( scanned.b * 2.0 - 1.0 ) * ${tone.toFixed(2)} ) * ( 1.0 + years * ${old.toFixed(2)} );${road ? `
      // earth and dust that lie along the edge
      float dust = 1.0 - smoothstep( 0.0, 0.2, 6.0 - abs( vMapUv.x * 12.0 - 6.0 ) + ( scanned.a - 0.5 ) * 0.3 + years * 0.35 );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${EARTH} * ( 0.6 + 0.8 * scanned.a ), dust * 0.8 );` : ''}${SOAK}`)
    .replace('#include <normal_fragment_maps>', LEAN(lean, ' * ( 1.0 - airWet * ( 0.45 + 0.52 * pool ) ) + ( viewMatrix * vec4( rings.x, 0.0, rings.y, 0.0 ) ).xyz * ( 0.05 + 0.2 * pool )'))
    // against a low sun the stones stand in each other's way
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.55;${SHEEN}`)
    .replace('#include <colorspace_fragment>', MIRRORED)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min( 1.0, roughnessFactor * ( 1.12 - 0.3 * scanned.a ) );\nroughnessFactor = mix( roughnessFactor, mix( 0.3, 0.06, pool ), airWet );');
});

// Marks that lie on the road as a thin sheet: under water there is little to see
// of them, and they must not lie over what the water mirrors.
export const soaked = (m) => edit(m, 'soaked', (h) => {
  h.fragmentShader = h.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float airWet;')
    .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1.0 - 0.8 * airWet;');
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
