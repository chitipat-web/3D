// The people on the stands: 48 of them, made by tools/bake/people.py, sat down
// at random. Each is a card that turns a little towards the camera; some jump
// and wave, and nobody keeps quite still.
import * as THREE from 'three';
import { air } from './ride-air.js';
import { unpack } from './ride-baked.js';
import { edit, sparse, std } from './ride-mesh.js';
import { sent } from './scrap.js';

const sheet = { colour: { value: null }, lean: { value: null } };
let made = null;

export async function loadPeople() {
  if (made) return;
  const { default: b } = await import('./baked/people.js');
  const colour = sent(await unpack(b.size, [b.cover], { colour: b.colour }));
  colour.colorSpace = THREE.SRGBColorSpace;
  colour.anisotropy = 4;
  const lean = sent(await unpack(b.size.map((n) => n / 2), [b.east, b.north]));
  Object.assign(sheet, { colour: { value: colour }, lean: { value: lean } });
  made = b;
}

// places: [x, y, z] of the feet, in the stand's own axes, looking towards -z
export function crowd(places, rnd) {
  const { grid: [cols, rows], metres: [wide, high] } = made;
  const n = places.length;
  const [pos, uv, who, normal, index] = [new Float32Array(n * 12), new Float32Array(n * 8), new Float32Array(n * 16), new Float32Array(n * 12), new Uint32Array(n * 6)];
  let last = -1;
  places.forEach(([x, y, z], i) => {
    let k = last;
    while (k === last) k = Math.floor(rnd() * cols * rows); // nobody beside themself
    last = k;
    const flip = rnd() < 0.5 ? -1 : 1;
    const size = 0.94 + rnd() * 0.1;
    const phase = rnd();
    for (let c = 0; c < 4; c++) {
      const [u, v] = [c & 1, c >> 1];
      pos.set([x, y + v * high * size, z], (i * 4 + c) * 3);
      normal.set([0, 0, -1], (i * 4 + c) * 3);
      who.set([(u - 0.5) * wide * size, v, phase, flip], (i * 4 + c) * 4);
      uv.set([((k % cols) + (flip > 0 ? 1 - u : u)) / cols, (Math.floor(k / cols) + 1 - v) / rows], (i * 4 + c) * 2);
    }
    index.set([0, 2, 1, 1, 2, 3].map((q) => i * 4 + q), i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('who', new THREE.BufferAttribute(who, 4)); // across, up, phase, turned round
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 1;
  return g;
}

export function people() {
  const m = std({
    map: sheet.colour.value,
    roughness: 0.9,
    alphaTest: 0.5,
    alphaToCoverage: true,
    // the picture itself stays opaque: the page must not show through the edges
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    side: THREE.DoubleSide,
  });
  return edit(sparse(m), 'people', (h) => {
    h.uniforms.lean = sheet.lean;
    h.uniforms.airTime = air.airTime;
    h.vertexShader = h.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 who; uniform float airTime; varying vec3 vAcross, vFront; varying float vTurned;`)
      .replace('#include <beginnormal_vertex>', `
      vec3 eye = ( cameraPosition - modelMatrix[ 3 ].xyz ) * mat3( modelMatrix ) - position;
      float turn = clamp( atan( eye.x, - eye.z ), - 0.75, 0.75 );
      vec3 across = vec3( cos( turn ), 0.0, sin( turn ) );
      vec3 objectNormal = vec3( sin( turn ), 0.0, - cos( turn ) );
      vAcross = normalize( ( modelMatrix * vec4( across, 0.0 ) ).xyz );
      vFront = normalize( ( modelMatrix * vec4( objectNormal, 0.0 ) ).xyz );
      vTurned = who.w;`)
      .replace('#include <begin_vertex>', `
      vec3 transformed = position + across * who.x;
      float beat = airTime * ( 5.0 + 3.0 * who.z ) + who.z * 60.0;
      transformed.y += step( 0.72, who.z ) * 0.07 * max( 0.0, sin( beat ) );
      transformed += across * who.y * 0.018 * sin( airTime * ( 0.9 + who.z ) + who.z * 40.0 );`);
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D lean; varying vec3 vAcross, vFront; varying float vTurned;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 bent = texture2D( lean, vMapUv ).rg * 2.0 - 1.0;`)
      .replace('#include <normal_fragment_maps>', `
      // seen from the front the sheet's east is on the left
      normal = normalize( ( viewMatrix * vec4( - vAcross * bent.x * vTurned + vec3( 0.0, bent.y, 0.0 ) + vFront * sqrt( max( 0.05, 1.0 - dot( bent, bent ) ) ), 0.0 ) ).xyz );`);
  });
}
