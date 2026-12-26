// Sun, sky and air over the circuit. One place says how the light is (LOOKS);
// everything outdoors reads it from the shared uniforms in `air`.
import * as THREE from 'three';
import { edit } from './ride-mesh.js';
import { unpack } from './ride-baked.js';
import { noise2 } from './ride-ground.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { dropDepth, sent } from './scrap.js';

const { cos, sin, hypot, PI, max, min } = Math;
const smoothstep = (a, b, x) => ((t) => t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))));
const rgb = (r, g, b, k = 1) => new THREE.Color(r * k, g * k, b * k);

// sun: towards it, x and z; high: how far up, radians. key: its colour and
// strength on what it lights; sky: light from everywhere else, from above and
// from the ground. zenith, haze, glow: the sky overhead, at the horizon, and at
// the horizon below the sun. thin: how fast the haze thickens, per metre.
// real: the same under the photograph of a sky, whose own light it is; warm and
// cool: how it is graded towards the sun and away from it; disc: the sun itself.
export const LOOKS = {
  evening: {
    name: 'เย็น', sun: [-0.93, 0.37], high: 0.3,
    key: rgb(1, 0.69, 0.38), power: 6.6, above: '#a3b4d2', below: '#8a7350', hemi: 0.75, env: 0.95,
    zenith: rgb(0.085, 0.175, 0.40), haze: rgb(0.46, 0.49, 0.58), glow: rgb(1.5, 0.84, 0.40), thin: 1 / 2300,
    cloudSun: rgb(17, 9.8, 5), cloudSky: rgb(0.56, 0.60, 0.76), low: 1, exposure: 0.92,
    real: {
      high: 0.27, key: rgb(1, 0.78, 0.49), power: 4.7, hemi: 0, env: 1.1, above: '#ffffff', sky: rgb(0.165, 0.18, 0.235), thin: 1 / 2600,
      haze: rgb(0.27, 0.32, 0.38), glow: rgb(0.78, 0.58, 0.36), warm: [1.06, 0.90, 0.72], cool: [1, 1, 1], disc: rgb(1.5, 1.2, 0.8), exposure: 1.5,
    },
  },
  day: {
    name: 'กลางวัน', sun: [-0.54, 0.84], high: 0.72,
    key: rgb(1, 0.92, 0.80), power: 6.4, above: '#a9c4ee', below: '#6f6a55', hemi: 0.7, env: 1,
    zenith: rgb(0.075, 0.19, 0.50), haze: rgb(0.56, 0.67, 0.80), glow: rgb(0.98, 0.95, 0.88), thin: 1 / 2900,
    cloudSun: rgb(14.5, 13.3, 11.4), cloudSky: rgb(0.62, 0.74, 0.95), low: 0, exposure: 0.8,
    real: {
      high: 0.78, key: rgb(1, 0.96, 0.88), power: 5.9, hemi: 0, env: 0.9, above: '#ffffff', sky: rgb(0.36, 0.41, 0.55), thin: 1 / 3800, over: 0.62,
      haze: rgb(0.36, 0.40, 0.49), glow: rgb(0.80, 0.86, 0.96), warm: [1, 0.98, 0.95], cool: [1, 1, 1], disc: rgb(1.4, 1.4, 1.3), exposure: 0.8,
    },
  },
  // mist that the sun has not yet burnt away, from the other side than in the evening
  morning: {
    name: 'เช้าหมอก', only: true, sun: [0.86, -0.51], high: 0.42,
    real: {
      key: rgb(1, 0.90, 0.74), power: 2.5, hemi: 0, env: 1, above: '#ffffff', below: '#6f6a55', sky: rgb(1.08, 1.10, 1.20), thin: 1 / 700, lie: 0.0065,
      haze: rgb(0.70, 0.72, 0.78), glow: rgb(1.75, 1.55, 1.26), warm: [1.05, 0.98, 0.88], cool: [0.97, 0.99, 1.02], disc: rgb(1.6, 1.5, 1.3), exposure: 0.62,
    },
  },
  cloudy: {
    name: 'ครึ้ม', only: true, sun: [-0.54, 0.84], high: 0.61,
    real: {
      key: rgb(1, 0.97, 0.93), power: 0.35, hemi: 0, env: 1, above: '#ffffff', below: '#6f6a55', sky: rgb(1.45, 1.44, 1.46), thin: 1 / 1500,
      haze: rgb(0.72, 0.72, 0.74), glow: rgb(0.86, 0.81, 0.76), warm: [1, 1, 1], cool: [0.98, 0.99, 1.02], disc: rgb(0, 0, 0), exposure: 0.62,
    },
  },
  // wet: how wet everything on the ground is
  rain: {
    name: 'ฝนตก', only: true, wet: 1, sun: [-0.54, 0.84], high: 0.61,
    real: {
      photo: 'cloudy', key: rgb(1, 0.98, 0.96), power: 0.18, hemi: 0, env: 1, above: '#ffffff', below: '#6f6a55', sky: rgb(1.36, 1.40, 1.48), thin: 1 / 620,
      haze: rgb(0.64, 0.67, 0.71), glow: rgb(0.68, 0.69, 0.71), warm: [0.93, 0.96, 1], cool: [0.90, 0.94, 1], disc: rgb(0, 0, 0), exposure: 0.52,
    },
  },
};

// a look as it is with real things on the circuit, or as everything was drawn before
const mixed = {};
export const lookOf = (id, real) => (real ? (mixed[id] ??= { photo: id, ...LOOKS[id], ...LOOKS[id].real }) : LOOKS[id].only ? LOOKS.day : LOOKS[id]);
export const looksFor = (real) => Object.keys(LOOKS).filter((id) => real || !LOOKS[id].only);

export const SUN = new THREE.Vector3(0, 1, 0); // towards the sun
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
export const air = {
  airSun: { value: SUN },
  airHaze: { value: new THREE.Color() },
  airGlow: { value: new THREE.Color() },
  airThin: { value: 0.001 },
  airKey: { value: new THREE.Color() }, // the sun's light
  airSky: { value: new THREE.Color() }, // the light from the sky
  airFix: { value: 1 }, // undoes the dimming of the lamp while the bike is in the shade
  airMap: { value: white }, // where sun and sky reach the ground, seen from above
  airBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // its corner, and 1 / its size
  airLow: { value: null }, // how high the ground is, over the same box
  airWet: { value: 0 }, // rain on the ground
  airLie: { value: new THREE.Vector3(0, 0, 0.1) }, // mist on the ground: how thick, from what height, and 1 / how high it reaches
  airOver: { value: new THREE.Vector3() }, // clouds before the sun: how far they have come, and how much light they take
  airGo: { value: new THREE.Vector3(1, 0, 0) }, // which way over the ground the camera goes, x and z, and how far while a picture is taken
  airRound: { value: white }, // the light from all round, see ROUND
  airTime: { value: 0 }, // seconds, for the rings that drops make in it
  airSeen: { value: null }, // what stands round the road, as the road mirrors it (ride-mirror.js)
  airLook: { value: new THREE.Matrix4() }, // from a place before the camera to its place there
  airMirror: { value: new THREE.Vector4(0, 1, 0, 0) }, // the plane it is mirrored in, before the camera; w: 1 when there is a picture
};

// colour of the haze along a ray, and how much of it there is
export const AIR = `
uniform vec3 airSun, airHaze, airGlow;
uniform float airThin;
vec3 airTint( vec3 ray ) {
  float s = max( dot( normalize( vec3( ray.x, 0.0, ray.z ) ), normalize( vec3( airSun.x, 0.0, airSun.z ) ) ) * 0.5 + 0.5, 0.0 );
  float close = s * s * s * s;
  float most = close * close;
  most *= most;
  return mix( airHaze, airGlow, close * s ) * ( 1.0 + 0.45 * most * most );
}
// The air close by is clear: a long lens looks through a few hundred metres of it.
// Mist lies low: how much of it is along a ray that climbs by so much on its way.
uniform vec3 airLie;
float airMist( float climb, float far ) {
  float over = max( - 1.0, ( cameraPosition.y - airLie.y ) * airLie.z );
  float rise = clamp( climb * airLie.z, - 40.0, 40.0 );
  return airLie.x * max( 0.0, far - 12.0 ) * exp( - over ) * ( abs( rise ) < 0.001 ? 1.0 : ( 1.0 - exp( - rise ) ) / rise );
}
float airClear( vec3 ray, float far ) { return exp( - far * far / ( far + 420.0 ) * airThin - airMist( ray.y, far ) ); }
vec3 airThrough( vec3 c, vec3 ray, float far ) { return mix( airTint( ray ), c, airClear( ray, far ) ); }`;

// The shade of clouds that go over: the same sum in the shaders and in cloudAt.
export const CLOUDS = `
uniform vec3 airOver;
float cloudAt( vec2 at ) {
  if ( airOver.z <= 0.0 ) return 1.0;
  vec2 p = at - airOver.xy;
  float v = sin( p.x * 0.021 + 1.3 * sin( p.y * 0.013 ) ) + sin( p.y * 0.017 + 1.6 * sin( p.x * 0.011 ) ) + 0.5 * sin( p.x * 0.047 + p.y * 0.039 );
  return 1.0 - airOver.z * smoothstep( 0.35, 1.25, v );
}`;
export function cloudAt(x, z) {
  const { x: ox, y: oz, z: deep } = air.airOver.value;
  if (!deep) return 1;
  const [a, b] = [x - ox, z - oz];
  const v = sin(a * 0.021 + 1.3 * sin(b * 0.013)) + sin(b * 0.017 + 1.6 * sin(a * 0.011)) + 0.5 * sin(a * 0.047 + b * 0.039);
  return 1 - deep * smoothstep(0.35, 1.25, v);
}
// Time goes on: they drift with the wind.
export function drift(dt) {
  air.airTime.value = (air.airTime.value + dt) % 600;
  const o = air.airOver.value;
  if (!o.z) return;
  o.x += 11 * dt;
  o.y += 4.5 * dt;
}

// A camera at speed does not catch single stones: what goes by close to it is
// drawn out into streaks. at: where it is now.
const OPEN = 1 / 90; // seconds a picture takes
const was = new THREE.Vector3();
let gone = 0;
export function rush(at, dt, much = 1) {
  if (!(dt > 0)) return;
  const [x, z] = [at.x - was.x, at.z - was.z];
  was.copy(at);
  const v = hypot(x, z) / dt;
  if (v > 140) return; // another camera
  gone += (v - gone) * min(1, dt * 12);
  const go = air.airGo.value;
  if (v > 1) go.set(x / (v * dt), z / (v * dt), 0);
  go.z = max(0, gone - 6) * OPEN * much;
}
// how much of a grain so wide (metres) goes that way, 0 to 1
export const SMEAR = `
uniform vec3 airGo;
float smearAt( vec2 p, float grain ) {
  float wide = abs( dot( dFdx( p ), airGo.xy ) ) + abs( dot( dFdy( p ), airGo.xy ) );
  return airGo.z / ( airGo.z + 4.0 * max( wide, grain ) + 0.05 );
}`;

// What a thing gets from all round, by where it looks and how rough it is. three.js
// keeps that on the six sides of a cube laid out flat, blurred in steps, and works
// out for every pixel, and for each of three looks at it, which side it is and
// where on it: a third of all the work a phone's graphics card has with a wall or
// a stand. Here the four roughest steps (1, 0.8, 0.667, 0.533; it goes evenly from
// one to the next) lie side by side, each folded open like an octahedron, so that
// every way has its place after one short sum.
const FINE = 64; // points along an edge of each
const ROUND = `
uniform sampler2D airRound;
vec2 roundIn( vec3 way ) {
  vec3 w = ( vec4( way, 0.0 ) * viewMatrix ).xyz;
  w /= abs( w.x ) + abs( w.y ) + abs( w.z );
  vec2 at = w.y >= 0.0 ? w.xz : ( 1.0 - abs( w.zx ) ) * vec2( w.x >= 0.0 ? 1.0 : - 1.0, w.z >= 0.0 ? 1.0 : - 1.0 );
  return at * vec2( ${(0.125 - 0.125 / FINE).toFixed(9)}, ${(0.5 - 0.5 / FINE).toFixed(9)} ) + vec2( 0.125, 0.5 );
}
vec3 roundRough( vec3 way, float rough ) {
  float step1 = rough >= 0.8 ? ( 1.0 - rough ) * 5.0 : ( 0.8 - rough ) * 7.5 + 1.0;
  float first = clamp( floor( step1 ), 0.0, 2.0 );
  vec2 at = roundIn( way ) + vec2( first * 0.25, 0.0 );
  return mix( textureLod( airRound, at, 0.0 ).rgb, textureLod( airRound, at + vec2( 0.25, 0.0 ), 0.0 ).rgb, step1 - first );
}`;
const swap = (text, was, is) => {
  if (!text.includes(was)) throw new Error(`three.js has changed: ${was}`);
  return text.replace(was, is);
};
const allRound = () => `${ROUND}\n` + swap(swap(swap(THREE.ShaderChunk.envmap_physical_pars_fragment,
  'vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );', ''),
'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', 'vec3 envMapColor = textureLod( airRound, roundIn( normal ), 0.0 ).rgb;'),
'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', '#ifdef DULL\n\t\t\treturn roundRough( reflectVec, roughness ) * envMapIntensity;\n\t\t\t#else\n\t\t\tif ( roughness > 0.5334 ) return roundRough( reflectVec, roughness ) * envMapIntensity;\n\t\t\treflectVec = inverseTransformDirection( reflectVec, viewMatrix );').replace(/(getIBLRadiance[\s\S]*?return envMapColor\.rgb \* envMapIntensity;)/, '$1\n\t\t\t#endif');
// sky: what PMREMGenerator has made
function opened(renderer, sky) {
  const { width, height } = sky.image;
  const most = Math.log2(height) - 2;
  const pass = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { envMap: { value: sky } },
    defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / width, CUBEUV_TEXEL_HEIGHT: 1 / height, CUBEUV_MAX_MIP: most.toFixed(1) },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `uniform sampler2D envMap; varying vec2 vUv;
      #include <common>
      #include <cube_uv_reflection_fragment>
      void main() {
        float part = floor( vUv.x * 4.0 );
        // the outermost points lie right on the edge, so that what is folded meets
        vec2 at = ( floor( vec2( fract( vUv.x * 4.0 ), vUv.y ) * ${FINE.toFixed(1)} ) / ${(FINE - 1).toFixed(1)} ) * 2.0 - 1.0;
        vec3 way = vec3( at.x, 1.0 - abs( at.x ) - abs( at.y ), at.y );
        if ( way.y < 0.0 ) way.xz = ( 1.0 - abs( way.zx ) ) * vec2( at.x >= 0.0 ? 1.0 : - 1.0, at.y >= 0.0 ? 1.0 : - 1.0 );
        gl_FragColor = textureCubeUV( envMap, normalize( way ), part < 0.5 ? 1.0 : 0.8 - ( part - 1.0 ) / 7.5 );
      }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  const t = new THREE.WebGLRenderTarget(FINE * 4, FINE, { type: THREE.HalfFloatType, depthBuffer: false });
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(t);
  pass.render(renderer);
  renderer.setRenderTarget(old);
  pass.material.dispose();
  return t.texture;
}

// For anything made of a MeshStandardMaterial out there: haze instead of fog,
// and the lamp at its full strength also while it is dimmed for the bike.
export function outdoors(m) {
  m.fog = false;
  return edit(m, 'air', (h) => {
    Object.assign(h.uniforms, air);
    h.fragmentShader = h.fragmentShader
      .replace('#include <common>', `#include <common>\n${AIR}${CLOUDS}\nuniform float airFix;\nfloat airLit = 1.0;`)
      .replace('#include <envmap_physical_pars_fragment>', allRound)
      .replace('#include <lights_fragment_begin>', 'airLit *= cloudAt( cameraPosition.xz + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xz );\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= airFix * airLit;'))
      .replace('#include <tonemapping_fragment>', `
        gl_FragColor.rgb = airThrough( gl_FragColor.rgb, ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz, length( vViewPosition ) );
        #include <tonemapping_fragment>`);
  });
}

// For what lies on the ground: the shade of trees and buildings.
export function grounded(m) {
  return edit(m, 'ground', (h) => {
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAirAt;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 airAt = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        airAt = instanceMatrix * airAt;
      #endif
      vAirAt = ( modelMatrix * airAt ).xz;`);
    h.fragmentShader = h.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAirAt;\nuniform sampler2D airMap;\nuniform vec4 airBox;\nvec2 airShade = vec2( 1.0 );')
      .replace('#include <map_fragment>', 'vec2 airQ = ( vAirAt - airBox.xy ) * airBox.zw;\nvec2 airEdge = min( airQ, 1.0 - airQ );\nairShade = mix( vec2( 1.0 ), texture2D( airMap, airQ ).rg, step( 0.0, min( airEdge.x, airEdge.y ) ) );\nairLit = airShade.r;\n#include <map_fragment>')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= airShade.g;\nreflectedLight.indirectSpecular *= airShade.g * ( 0.5 + 0.5 * airShade.r );');
  });
}

// For what stands on the ground: little light gets to its foot, and nothing that
// stands outside all year stays as white as new paint.
export function standing(m) {
  return edit(m, 'standing', (h) => {
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D airLow;\nuniform vec4 airBox;\nvarying float vOver;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 stood = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        stood = instanceMatrix * stood;
      #endif
      stood = modelMatrix * stood;
      vOver = stood.y - textureLod( airLow, ( stood.xz - airBox.xy ) * airBox.zw, 0.0 ).r;`);
    h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOver;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb /= 1.0 + 0.45 * diffuseColor.rgb;')
      .replace('#include <aomap_fragment>', `float foot = max( 0.0, vOver );
        float close = 0.6 * exp( - foot * 3.2 ) + 0.18 * exp( - foot * 0.55 );
        reflectedLight.indirectDiffuse *= 1.0 - close;
        reflectedLight.indirectSpecular *= 1.0 - close;
        reflectedLight.directDiffuse *= 1.0 - 0.35 * close;`);
  });
}

// ---------------------------------------------------------------- colours
// The curve of the ride's pictures: soft shoulder and toe like film, cool in the
// shadows and warm in the lights. In place of three.js's empty custom curve.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  // a very bright colour goes towards white
  float peak = max( color.r, max( color.g, color.b ) );
  color = mix( color, vec3( peak ), 0.22 * peak / ( peak + 2.5 ) );
  vec3 c = ( color * ( 2.5 * color + 0.03 ) ) / ( color * ( 2.43 * color + 0.62 ) + 0.13 );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c *= mix( vec3( 0.98, 1.0, 1.03 ), vec3( 1.02, 1.0, 0.97 ), smoothstep( 0.0, 0.5, l ) );
  return clamp( mix( vec3( l ), c, 1.1 ), 0.0, 1.0 );
}`);
// the same in the pass that finishes a picture with glow
export function finish(pass) {
  pass.material.fragmentShader = pass.material.fragmentShader.replace('#ifdef SRGB_TRANSFER', '#ifndef NEUTRAL_TONE_MAPPING\n gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );\n #endif\n #ifdef SRGB_TRANSFER');
  pass.material.needsUpdate = true;
}

// ---------------------------------------------------------------- sky
let picture = null;
const sky = {
  zenith: { value: new THREE.Color() },
  cloudSun: { value: new THREE.Color() },
  cloudSky: { value: new THREE.Color() },
  low: { value: 0 },
  clouds: { value: white },
};
// The photographs, see tools/bake/skies.py: a small picture of how bright each
// part of the sky is, and a large one of what differs from it, in doublings.
const PHOTOS = {
  evening: () => import('./baked/sky-evening.js'),
  day: () => import('./baked/sky-day.js'),
  cloudy: () => import('./baked/sky-cloudy.js'),
  morning: () => import('./baked/sky-morning.js'),
};
let photo = null;
const real = {
  small: { value: white },
  large: { value: white },
  reach: { value: 1 },
  warm: { value: new THREE.Vector3(1, 1, 1) },
  cool: { value: new THREE.Vector3(1, 1, 1) },
  disc: { value: new THREE.Color() },
  expose: { value: 1 },
  heights: { value: new THREE.Vector2(1, 1) }, // of the sun, in the photograph and here
};
async function loadPhoto(id, fine) {
  const name = id + (fine ? '+' : '');
  if (photo?.name === name) return;
  const { default: b } = await PHOTOS[id]();
  const large = sent(await unpack(fine ? b.size : b.half, [], { colour: fine ? b.fine : b.rough }));
  large.wrapS = THREE.RepeatWrapping;
  large.generateMipmaps = false;
  large.minFilter = THREE.LinearFilter;
  const raw = Uint8Array.from(atob(b.base), (c) => c.charCodeAt(0));
  const steps = new Int16Array(raw.buffer);
  const half = new Uint16Array((steps.length / 3) * 4);
  for (let i = 0; i < steps.length / 3; i++) for (let c = 0; c < 3; c++) half[i * 4 + c] = THREE.DataUtils.toHalfFloat(steps[i * 3 + c] / 1000);
  const small = new THREE.DataTexture(half, ...b.small, THREE.RGBAFormat, THREE.HalfFloatType);
  small.wrapS = THREE.RepeatWrapping;
  small.magFilter = small.minFilter = THREE.LinearFilter;
  small.needsUpdate = true;
  photo?.textures.forEach((t) => t.dispose());
  photo = { name, high: b.high, textures: [small, large] };
  real.small.value = small;
  real.large.value = large;
  real.reach.value = 2 * b.reach;
}

// the clouds, once unpacked
export async function loadSky({ photo: id } = {}, fine = false) {
  if (id) return loadPhoto(id, fine);
  if (picture) return;
  const { default: b } = await import('./baked/sky.js');
  picture = await unpack(b.size, [b.cover, b.sky, b.high, b.low]);
  picture.wrapS = THREE.RepeatWrapping;
  picture.generateMipmaps = false;
  picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  sky.clouds.value = picture;
  sky.most = b.most;
}

// The sky in a direction, as part of a shader that has AIR in it. From a photograph, turned so that its sun stands where the
// lamp is:
const PHOTOGRAPHED = `
uniform sampler2D small, large; uniform float reach, gain, mute, clear, expose; uniform vec3 warm, cool, disc; uniform vec2 heights;
vec3 skyIn(vec3 d){
  float up = asin(clamp(d.y, 0.0, 1.0));
  float s = dot(d, airSun);
  float high = up * mix(heights.x / heights.y, 1.0, smoothstep(0.6, 1.0, up / 1.5707963 / max(heights.y, 0.5)));
  vec2 at = vec2(0.5 + (atan(d.z, d.x) - atan(airSun.z, airSun.x)) / 6.2831853, 1.0 - high / 1.5707963);
  vec3 c = exp2(textureLod(small, at, 0.0).rgb + (textureLod(large, at, 0.0).rgb - 0.5) * reach);
  c *= mix(cool, warm, smoothstep(-0.2, 1.0, s));
  // what is much brighter than the rest would only be white
  float most = max(c.r, max(c.g, c.b)) * expose;
  c *= mix(1.0, (0.75 + 0.55 * (1.0 - exp(-(most - 0.75) / 1.6))) / max(most, 0.75), step(0.75, most) * clear);
  c += disc * 20.0 * gain * smoothstep(0.99972, 0.99988, s);
  // far off everything goes into the haze
  c = mix(c, airTint(d), 1.0 - (1.0 - 0.85 * exp(-up * 15.0)) * exp(-airLie.x / airLie.z * exp(-(cameraPosition.y - airLie.y) * airLie.z) / max(d.y, 0.004)));
  return mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), mute);
}`;
// and drawn, with the clouds of tools/bake/sky.mjs:
const DRAWN = `
uniform vec3 zenith, cloudSun, cloudSky; uniform float low, gain, mute; uniform sampler2D clouds;
vec3 skyIn(vec3 d){
  float up = asin(clamp(d.y, 0.0, 1.0));
  float s = max(dot(d, airSun), 0.0);
  vec3 edge = airTint(d);
  // blue overhead, brighter and paler further down, brightest round the sun
  vec3 c = mix(zenith, edge * vec3(0.72, 0.86, 1.02), exp(-up * 3.1));
  c += airGlow * (0.16 * pow(s, 7.0) + 0.42 * pow(s, 60.0) + 1.3 * pow(s, 900.0));
  // the row for this height; see lift() in tools/bake/sky.mjs
  float v = (-0.22 + sqrt(0.0484 + 3.12 * up / 1.5707963)) / 1.56;
  float u = 0.5 + (atan(d.z, d.x) - atan(airSun.z, airSun.x)) / 6.2831853;
  vec4 k = textureLod(clouds, vec2(u, 1.0 - v), 0.0);
  float lit = mix(k.b * k.b * 0.45, k.a * k.a * 0.8, low);
  c = c * (1.0 - k.r) + cloudSun * lit + cloudSky * k.g * 0.85;
  c += airGlow * 30.0 * gain * smoothstep(0.99972, 0.99988, s) * (1.0 - k.r);
  // far off everything goes into the haze
  c = mix(c, edge, exp(-up * 9.0));
  return mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), mute);
}`;
// gain: how much of the sun itself; mute: how much greyer than it is
export const skyShader = (photo, gain = 0) => ({ code: photo ? PHOTOGRAPHED : DRAWN, uniforms: { ...(photo ? real : sky), gain: { value: gain }, mute: { value: 0 }, clear: { value: 1 } } });

// real: from the photograph
export function createSky(real = false) {
  const { code, uniforms } = skyShader(real, 1);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...air, ...uniforms },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${AIR}${code}
    varying vec3 vP;
    void main(){
      gl_FragColor = vec4(skyIn(normalize(vP)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.frustumCulled = false;
  m.renderOrder = 90; // after all that hides it
  return m;
}

// Reflections for the open air: the sky above, road and grass below.
export function outdoorEnvironment(renderer, look) {
  const env = new THREE.Scene();
  const s = createSky(!!look.photo);
  s.scale.setScalar(50);
  s.material.uniforms.gain.value = 0.5; // the lamp stands in for the sun itself
  s.material.uniforms.mute.value = 0.35; // full blue tints shadows and dark plastic too strongly
  s.material.toneMapped = false;
  if (look.photo) s.material.uniforms.clear.value = 0;
  env.add(s);
  const lit = SUN.y * 1.6 + 0.25;
  for (const [r, y, col] of [[48, -1.02, [0.105, 0.12, 0.07]], [22, -1, [0.165, 0.165, 0.165]]]) {
    const c = new THREE.Color(...col).multiply(air.airKey.value.clone().multiplyScalar(lit * 0.32).add(air.airSky.value));
    const g = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    g.rotation.x = -PI / 2;
    g.position.y = y;
    env.add(g);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(env, 0.01, 0.1, 100);
  pm.dispose();
  dropDepth(renderer, t);
  t.texture.userData.round = opened(renderer, t.texture);
  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return t.texture;
}

// From now on the light is like this. Lamps and reflections are up to the ride.
export function setLook(look) {
  air.airWet.value = look.photo ? look.wet || 0 : 0;
  air.airLie.value.x = look.photo ? look.lie || 0 : 0;
  air.airOver.value.z = look.photo ? look.over || 0 : 0;
  const [x, z] = look.sun;
  const l = hypot(x, z);
  SUN.set((x / l) * cos(look.high), sin(look.high), (z / l) * cos(look.high));
  air.airHaze.value.copy(look.haze);
  air.airGlow.value.copy(look.glow);
  air.airThin.value = look.thin;
  air.airKey.value.copy(look.key).multiplyScalar(look.power);
  if (look.photo) {
    air.airSky.value.copy(look.sky);
    real.warm.value.set(...look.warm);
    real.cool.value.set(...look.cool);
    real.disc.value.copy(look.disc);
    real.expose.value = look.exposure;
    real.heights.value.set(photo.high, look.high);
    return;
  }
  const up = new THREE.Color(look.above);
  air.airSky.value.copy(up).multiplyScalar(look.hemi * 0.5 + 0.55 * look.env);
  sky.zenith.value.copy(look.zenith);
  sky.cloudSun.value.copy(look.cloudSun);
  sky.cloudSky.value.copy(look.cloudSky);
  sky.low.value = look.low;
}

// ---------------------------------------------------------------- hills
// Three ridges on the horizon: woods, with fields lower down.
export function createHills({ heart = [0, 280], ridge = 1, rim = 0 } = {}) {
  const g = new THREE.BufferGeometry();
  const [pos, col, idx] = [[], [], []];
  const N = 640;
  const R = 9;
  const fold = (x, y) => noise2(x, y) * 0.55 + noise2(x * 2.1 + 5, y * 2.1) * 0.27 + noise2(x * 4.4, y * 4.4 + 9) * 0.13 + noise2(x * 9.1, y * 9.1) * 0.05;
  for (const [r, deep, h, s] of [[1150, 420, 110, 5], [1750, 520, 205, 11], [2500, 600, 340, 23]]) {
    const first = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * PI * 2;
      const [ca, sa] = [cos(a), sin(a)];
      const top = fold(ca * s * 0.42 + s, sa * s * 0.42 + 9);
      for (let j = 0; j < R; j++) {
        const t = j / (R - 1);
        const q = r + rim + deep * t;
        // spurs that run down from the ridge
        const spur = (fold(ca * s * 1.7 + 30 + t * 0.35, sa * s * 1.7 + 30) - 0.5) * 0.62 * sin(t * PI);
        const wood = noise2(a * 61 * (r / 1150), t * 3.4 + s) * 0.6 + noise2(a * 190 * (r / 1150), t * 9 + s) * 0.4;
        // woods, with a few meadows low down
        const trees = smoothstep(0.3, 0.44, wood + t * 0.3);
        const jag = trees * (noise2(i * 0.9, s + j) - 0.3) * 9;
        pos.push(ca * q + heart[0], max(-6, ridge * h * (0.1 + 1.05 * top) * t ** 1.15 * (1 + spur) + jag * t - 5), sa * q + heart[1]);
        const v = 0.8 + 0.4 * noise2(i * 0.53 + s, j * 1.7);
        col.push(...[[0.085, 0.032], [0.105, 0.055], [0.04, 0.022]].map(([a, b]) => (a + (b - a) * trees) * v));
        if (i && j) {
          const k = first + i * R + j;
          idx.push(k - R - 1, k - R, k, k - R - 1, k, k - 1);
        }
      }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: air,
    vertexShader: `attribute vec3 color; varying vec3 vC, vN, vW;
      void main(){ vC = color; vN = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `${AIR}${CLOUDS} uniform vec3 airKey, airSky; varying vec3 vC, vN, vW;
      void main(){
        vec3 n = normalize(vN); if (n.y < 0.0) n = -n;
        vec3 ray = vW - cameraPosition;
        vec3 c = vC * (airKey * cloudAt(vW.xz) * max(0.04, dot(n, airSun) * 0.8 + 0.2) * 0.32 + airSky * 0.85);
        gl_FragColor = vec4(airThrough(c, ray, length(ray)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m);
  o.name = 'Hills';
  o.frustumCulled = false;
  return o;
}
