// The trees near the road in the round: limbs, and tufts of leaves that turn to
// the camera one by one (tools/bake/trees3.mjs). Further off the pictures of
// ride-trees.js take their place, dot by dot over the last few metres.
import * as THREE from 'three';
import { AIR, CLOUDS, air } from './ride-air.js';
import { unpack } from './ride-baked.js';
import { sent } from './scrap.js';

const CELL = 30; // metres of a square they are kept in
const MOVE = 2.5; // so far from the last place before they are looked up again

// from here the pictures begin, and from here there is nothing else; 0, 0: only them
export const nearTrees = { value: new THREE.Vector2(0, 0) };
// both kinds of tree use the same dots, one those the other leaves out
export const DOTS = `
uniform vec2 nearTrees;
float dotAt( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }`;

let made = null;
export async function loadNear() {
  if (made) return;
  const { default: b } = await import('./baked/trees3.js');
  const pictures = [sent(await unpack(b.size, [b.cover], { colour: b.colour })), sent(await unpack(b.size.map((n) => n / 2), [b.front, b.left, b.right, b.back]))];
  pictures[0].anisotropy = 2;
  const read = (s) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
  made = { pictures, kinds: Object.values(b.kind).map((k, i) => shape(k, i, read)) };
}

// one kind as one mesh: the limbs first, then four corners for every tuft
function shape(k, which, read) {
  const [wood, turn, index, thick, tufts] = [k.wood, k.turn, k.index, k.thick, k.tufts].map(read);
  const limbs = wood.length / 3;
  const STEP = 11; // numbers for a tuft
  const n = tufts.length / STEP;
  const verts = limbs + n * 4;
  const [pos, how, light, own] = [new Float32Array(verts * 3), new Float32Array(verts * 4), new Uint8Array(verts * 4), new Float32Array(verts * 4)];
  const idx = new Uint16Array(index.length + n * 6);
  idx.set(index);
  // rust: how high the bark of a pine turns red
  for (let i = 0; i < limbs; i++) {
    const y = wood[i * 3 + 1] / 1000;
    pos.set([wood[i * 3] / 1000, y, wood[i * 3 + 2] / 1000], i * 3);
    how.set([turn[i * 3] / 100, turn[i * 3 + 1] / 100, turn[i * 3 + 2] / 100, 0], i * 4);
    // up among the leaves little light gets to them
    const v = y < 1.4 ? 255 : 150;
    light.set([v, v, v, v], i * 4);
    own.set([-1, k.bark === 2 && thick[i] > 45 ? 2 : k.rust && y > k.rust ? 1 : 0, 0.7, thick[i] / 1000], i * 4);
  }
  for (let t = 0; t < n; t++) {
    const [x, y, z, r, roll, cell, ...rest] = tufts.subarray(t * STEP, t * STEP + STEP);
    for (let c = 0; c < 4; c++) {
      const i = limbs + t * 4 + c;
      pos.set([x / 1000, y / 1000, z / 1000], i * 3);
      how.set([(c & 1) * 2 - 1, (c >> 1) * 2 - 1, r / 1000, roll / 100], i * 4);
      light.set(rest.slice(0, 4), i * 4);
      own.set([which * 2 + cell, 0, rest[4] / 255, (t * 0.618) % 1], i * 4);
    }
    const o = limbs + t * 4;
    idx.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], index.length + t * 6);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('how', new THREE.BufferAttribute(how, 4)); // a corner, its reach and its turn; for limbs which way they face, and 0
  g.setAttribute('sun', new THREE.BufferAttribute(light, 4, true)); // what comes past the other tufts from the front, the left, the right and from behind
  g.setAttribute('own', new THREE.BufferAttribute(own, 4)); // picture (-1: a limb), bark, light from the sky, by chance or how thick
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return { g, high: k.high };
}

const VERTEX = `
  attribute vec4 how, sun, own, place; attribute vec4 tone;
  uniform vec3 airSun; uniform float airTime; uniform vec2 nearTrees;
  varying vec2 vUv; varying vec3 vTone, vRay; varying vec4 vFrom; varying vec2 vLit; varying float vHere; varying vec4 vBark;
  void main() {
    float d = distance( cameraPosition.xz, place.xz );
    vHere = 1.0 - smoothstep( nearTrees.x, nearTrees.y, d );
    if ( vHere <= 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
    float c = cos( tone.w ), s = sin( tone.w );
    mat3 turn = mat3( c, 0.0, - s, 0.0, 1.0, 0.0, s, 0.0, c );
    // the wind: all of it leans, and every tuft for itself
    float gust = airTime * 0.9 + place.x * 0.05 + place.z * 0.037;
    vec2 lean = vec2( sin( gust ) + 0.5 * sin( gust * 2.3 + 1.0 ), cos( gust * 0.8 ) * 0.6 ) * 0.0011 * position.y * position.y;
    vec3 p = place.xyz + turn * position * place.w;
    p.xz += lean * place.w;
    // the sun, as the tree has it
    vec3 to = airSun * turn;
    vec2 l = normalize( to.xz );
    vec4 side = vec4( l.y * max( l.y, 0.0 ), l.x * min( l.x, 0.0 ), l.x * max( l.x, 0.0 ), l.y * min( l.y, 0.0 ) );
    float past = pow( max( 0.0, dot( sun, side ) ), 0.6 ) * 1.15;
    vTone = tone.rgb;
    if ( own.x < 0.0 ) {
      vec3 n = turn * how.xyz;
      vUv = vec2( 0.0 );
      vFrom = vec4( 0.0 );
      vLit = vec2( past * past * max( 0.0, dot( n, airSun ) ), 0.35 + 0.3 * n.y );
      vBark = vec4( own.y, position.y, atan( how.x, how.z ), own.w );
    } else {
      vec3 eye = normalize( cameraPosition - p );
      vec3 right = normalize( vec3( eye.z, 0.0, - eye.x ) );
      vec3 up = cross( eye, right );
      float roll = how.w + 0.05 * sin( airTime * 2.1 + own.w * 40.0 );
      vec2 q = mat2( cos( roll ), sin( roll ), - sin( roll ), cos( roll ) ) * how.xy;
      p += ( right * q.x + up * q.y ) * how.z * place.w;
      // towards the eye, so that the limbs run through its middle
      p += eye * how.z * place.w * 0.35;
      p += right * 0.03 * sin( airTime * 1.7 + own.w * 60.0 );
      float flip = fract( own.w * 7.0 ) < 0.5 ? - 1.0 : 1.0;
      vec2 inside = vec2( 0.5 + how.x * 0.49 * flip, 0.5 - how.y * 0.49 );
      vUv = ( vec2( mod( own.x, 4.0 ), floor( own.x / 4.0 ) ) + inside ) * 0.25;
      vec2 e = normalize( eye.xz ), a = normalize( airSun.xz );
      float ahead = dot( e, a ), across = dot( right.xz, a ) * flip;
      vFrom = vec4( ahead * max( ahead, 0.0 ), across * min( across, 0.0 ), across * max( across, 0.0 ), ahead * min( ahead, 0.0 ) );
      vLit = vec2( past, own.z );
      vBark = vec4( - 1.0, 0.0, 0.0, 0.0 );
    }
    vRay = p - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
  }`;
const FRAGMENT = `
  ${AIR}${CLOUDS}${DOTS}
  uniform sampler2D leaves, light; uniform vec3 airKey, airSky; uniform float calm, shade;
  varying vec2 vUv; varying vec3 vTone, vRay; varying vec4 vFrom; varying vec2 vLit; varying float vHere; varying vec4 vBark;
  float speck( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  void main() {
    if ( vHere < 1.0 && dotAt( gl_FragCoord.xy ) >= vHere ) discard;
    vec3 sunlight = airKey * cloudAt( cameraPosition.xz + vRay.xz );
    vec3 col;
    float a = 1.0;
    if ( vBark.x >= - 0.5 ) {
      // furrows along the trunk; the rings of a birch run round it
      float w = vBark.z * max( vBark.w, 0.05 ) * 26.0;
      float rough = mix( speck( vec2( w * 1.7, vBark.y * 5.0 ) ), speck( vec2( w * 3.1 + 5.0, vBark.y * 13.0 ) ), 0.5 );
      vec3 own = vec3( 0.115, 0.09, 0.068 );
      if ( vBark.x > 1.5 ) own = speck( vec2( w * 0.4, vBark.y * 11.0 ) ) < 0.14 ? vec3( 0.05 ) : vec3( 0.5, 0.49, 0.45 );
      else if ( vBark.x > 0.5 ) own = vec3( 0.21, 0.105, 0.055 );
      own *= ( 0.62 + 0.7 * rough ) * shade;
      col = own * ( sunlight * vLit.x * 0.8 + airSky * vLit.y );
    } else {
      vec4 c = texture2D( leaves, vUv );
      vec2 dx = dFdx( vUv ) * 1024.0, dy = dFdy( vUv ) * 1024.0;
      float level = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
      a = c.a * ( 1.0 + level * 0.24 );
      a = ( a - 0.45 ) / max( fwidth( a ), 0.08 ) + 0.5;
      if ( a <= 0.02 ) discard;
      vec4 k = texture2D( light, vUv );
      float all = dot( k, vec4( 0.25 ) ) * vLit.y;
      vec3 sun = sunlight * vLit.x * dot( k, vFrom ) * mix( vec3( 1.0 ), vec3( 1.05, 1.02, 0.62 ), vFrom.w );
      vec3 own = c.rgb * c.rgb * vTone * shade;
      own = max( vec3( 0.0 ), mix( vec3( dot( own, vec3( 0.3, 0.6, 0.1 ) ) ), own, calm ) );
      col = own * ( sun * vec3( 0.52, 0.56, 0.56 ) + airSky * ( 0.1 + 1.7 * all ) );
    }
    gl_FragColor = vec4( airThrough( col, vRay, length( vRay ) ), min( a, 1.0 ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// list: the trees of ride-trees.js; reach: how far off they still stand in the
// round, m. Returns the meshes, and what to call with the place of the camera.
export function standUp(list, { reach, real }) {
  const [leaves, light] = made.pictures;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, nearTrees, leaves: { value: leaves }, light: { value: light }, calm: { value: real ? 0.62 : 1 }, shade: { value: real ? 0.8 : 1 } },
    alphaToCoverage: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    side: THREE.DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const cells = new Map();
  const key = (i, j) => i * 4096 + j;
  for (const q of list) {
    const k = key(Math.floor(q[0] / CELL), Math.floor(q[2] / CELL));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(q);
  }
  const ROOM = 48; // of one kind at the same time
  const meshes = made.kinds.map(({ g, high }, k) => {
    const own = new THREE.InstancedBufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a);
    own.setIndex(g.index);
    const [place, tone] = [new Float32Array(ROOM * 4), new Float32Array(ROOM * 4)].map((a) => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    own.setAttribute('place', place);
    own.setAttribute('tone', tone);
    own.instanceCount = 0;
    const o = new THREE.Mesh(own, material);
    Object.assign(o, { name: 'NearTrees', frustumCulled: false, visible: false });
    Object.assign(o.userData, { cards: true, count: 0, high, k });
    // the small pictures for mirrors and paint do with the flat ones
    o.onBeforeRender = (r, s, camera) => { own.instanceCount = camera.userData.apart ? 0 : o.userData.count; };
    return o;
  });
  const last = new THREE.Vector3(1e9, 0, 0);
  const found = made.kinds.map(() => []);
  const look = (at) => {
    if (Math.hypot(at.x - last.x, at.z - last.z) < MOVE) return;
    last.copy(at);
    const R = reach + MOVE;
    for (const f of found) f.length = 0;
    const [i0, i1, j0, j1] = [at.x - R, at.x + R, at.z - R, at.z + R].map((v) => Math.floor(v / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of cells.get(key(i, j)) || []) {
      const d = (q[0] - at.x) ** 2 + (q[2] - at.z) ** 2;
      if (d < R * R) found[q[4]].push([d, q]);
    }
    let most = reach;
    meshes.forEach((o, k) => {
      const f = found[k].sort((a, b) => a[0] - b[0]);
      // more than there is room for: all of them give way sooner
      if (f.length > ROOM) most = Math.min(most, Math.sqrt(f[ROOM][0]) - MOVE);
      const n = Math.min(ROOM, f.length);
      const { place, tone } = o.geometry.attributes;
      for (let t = 0; t < n; t++) {
        const q = f[t][1];
        place.array.set([q[0], q[1], q[2], q[3] / o.userData.high], t * 4);
        tone.array.set([q[6], q[7], q[8], (q[0] * 1.7 + q[2] * 2.3) % 6.283], t * 4);
      }
      place.needsUpdate = tone.needsUpdate = n > 0;
      o.userData.count = n;
      o.visible = n > 0;
    });
    nearTrees.value.set(Math.max(4, most - 7), Math.max(5, most));
  };
  return { meshes, look };
}
