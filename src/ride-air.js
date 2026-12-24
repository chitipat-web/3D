// Sun, sky and air over the circuit. One place says how the light is (LOOKS);
// everything outdoors reads it from the shared uniforms in `air`.
import * as THREE from 'three';
import { edit } from './ride-mesh.js';
import { unpack } from './ride-baked.js';
import { noise2 } from './ride-ground.js';
import { dropDepth } from './scrap.js';

const { cos, sin, hypot, PI, max, min } = Math;
const smoothstep = (a, b, x) => ((t) => t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))));
const rgb = (r, g, b, k = 1) => new THREE.Color(r * k, g * k, b * k);

// sun: towards it, x and z; high: how far up, radians. key: its colour and
// strength on what it lights; sky: light from everywhere else, from above and
// from the ground. zenith, haze, glow: the sky overhead, at the horizon, and at
// the horizon below the sun. thin: how fast the haze thickens, per metre.
export const LOOKS = {
  evening: {
    name: 'เย็น', sun: [-0.93, 0.37], high: 0.3,
    key: rgb(1, 0.69, 0.38), power: 6.6, above: '#a3b4d2', below: '#8a7350', hemi: 0.75, env: 0.95,
    zenith: rgb(0.085, 0.175, 0.40), haze: rgb(0.46, 0.49, 0.58), glow: rgb(1.5, 0.84, 0.40), thin: 1 / 2300,
    cloudSun: rgb(17, 9.8, 5), cloudSky: rgb(0.56, 0.60, 0.76), low: 1, exposure: 0.92,
  },
  day: {
    name: 'กลางวัน', sun: [-0.54, 0.84], high: 0.72,
    key: rgb(1, 0.92, 0.80), power: 6.4, above: '#a9c4ee', below: '#6f6a55', hemi: 0.7, env: 1,
    zenith: rgb(0.075, 0.19, 0.50), haze: rgb(0.56, 0.67, 0.80), glow: rgb(0.98, 0.95, 0.88), thin: 1 / 2900,
    cloudSun: rgb(14.5, 13.3, 11.4), cloudSky: rgb(0.62, 0.74, 0.95), low: 0, exposure: 0.8,
  },
};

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
};

// colour of the haze along a ray, and how much of it there is
export const AIR = `
uniform vec3 airSun, airHaze, airGlow;
uniform float airThin;
vec3 airTint( vec3 ray ) {
  float s = max( dot( normalize( vec3( ray.x, 0.0, ray.z ) ), normalize( vec3( airSun.x, 0.0, airSun.z ) ) ) * 0.5 + 0.5, 0.0 );
  float close = s * s * s * s;
  return mix( airHaze, airGlow, close * s ) * ( 1.0 + 0.45 * pow( close, 8.0 ) );
}
// The air close by is clear: a long lens looks through a few hundred metres of it.
vec3 airThrough( vec3 c, vec3 ray, float far ) { return mix( airTint( ray ), c, exp( - far * far / ( far + 420.0 ) * airThin ) ); }`;

// For anything made of a MeshStandardMaterial out there: haze instead of fog,
// and the lamp at its full strength also while it is dimmed for the bike.
export function outdoors(m) {
  m.fog = false;
  return edit(m, 'air', (h) => {
    Object.assign(h.uniforms, air);
    h.fragmentShader = h.fragmentShader
      .replace('#include <common>', `#include <common>\n${AIR}\nuniform float airFix;\nfloat airLit = 1.0;`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= airFix * airLit;'))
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
      .replace('#include <map_fragment>', 'airShade = texture2D( airMap, ( vAirAt - airBox.xy ) * airBox.zw ).rg;\nairLit = airShade.r;\n#include <map_fragment>')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= airShade.g;\nreflectedLight.indirectSpecular *= airShade.g * ( 0.5 + 0.5 * airShade.r );');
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
// the clouds, once unpacked
export async function loadSky() {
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

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...air, ...sky, gain: { value: 1 }, mute: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      ${AIR}
      uniform vec3 zenith, cloudSun, cloudSky; uniform float low, gain, mute; uniform sampler2D clouds; varying vec3 vP;
      void main(){
        vec3 d = normalize(vP);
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
        c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), mute);
        gl_FragColor = vec4(c, 1.0);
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
export function outdoorEnvironment(renderer) {
  const env = new THREE.Scene();
  const s = createSky();
  s.scale.setScalar(50);
  s.material.uniforms.gain.value = 0.5; // the lamp stands in for the sun itself
  s.material.uniforms.mute.value = 0.35; // full blue tints shadows and dark plastic too strongly
  s.material.toneMapped = false;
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
  const [x, z] = look.sun;
  const l = hypot(x, z);
  SUN.set((x / l) * cos(look.high), sin(look.high), (z / l) * cos(look.high));
  air.airHaze.value.copy(look.haze);
  air.airGlow.value.copy(look.glow);
  air.airThin.value = look.thin;
  air.airKey.value.copy(look.key).multiplyScalar(look.power);
  const up = new THREE.Color(look.above);
  air.airSky.value.copy(up).multiplyScalar(look.hemi * 0.5 + 0.55 * look.env);
  sky.zenith.value.copy(look.zenith);
  sky.cloudSun.value.copy(look.cloudSun);
  sky.cloudSky.value.copy(look.cloudSky);
  sky.low.value = look.low;
}

// ---------------------------------------------------------------- hills
// Three ridges on the horizon: woods, with fields lower down.
export function createHills() {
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
        const q = r + deep * t;
        // spurs that run down from the ridge
        const spur = (fold(ca * s * 1.7 + 30 + t * 0.35, sa * s * 1.7 + 30) - 0.5) * 0.62 * sin(t * PI);
        const wood = noise2(a * 61 * (r / 1150), t * 3.4 + s) * 0.6 + noise2(a * 190 * (r / 1150), t * 9 + s) * 0.4;
        // woods, with a few meadows low down
        const trees = smoothstep(0.3, 0.44, wood + t * 0.3);
        const jag = trees * (noise2(i * 0.9, s + j) - 0.3) * 9;
        pos.push(ca * q, max(-6, h * (0.1 + 1.05 * top) * t ** 1.15 * (1 + spur) + jag * t - 5), sa * q + 280);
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
    fragmentShader: `${AIR} uniform vec3 airKey, airSky; varying vec3 vC, vN, vW;
      void main(){
        vec3 n = normalize(vN); if (n.y < 0.0) n = -n;
        vec3 ray = vW - cameraPosition;
        vec3 c = vC * (airKey * max(0.04, dot(n, airSun) * 0.8 + 0.2) * 0.32 + airSky * 0.85);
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
