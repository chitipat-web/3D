// Woods, single trees and bushes. Each is one picture, grown and lit by
// tools/bake/trees.mjs, on a card that turns to the camera. The picture knows
// how much sun reaches every leaf from the front, the left, the right and from
// behind; which of these count depends on where the sun stands as you look.
import * as THREE from 'three';
import { AIR, CLOUDS, SUN, air } from './ride-air.js';
import { unpack } from './ride-baked.js';
import { country, hides, noise2, shoreAt, shoulder, toShore } from './ride-ground.js';
import { offset } from './ride-mesh.js';
import { rnd, span } from './ride-textures.js';
import { DOTS, nearTrees, standUp } from './ride-trees3.js';

// where in the picture, how many metres it is high, and how much of its width counts
const KIND = { oak: [0, 12.6], lime: [1, 10.1], poplar: [2, 13.7], spruce: [3, 12.2], pine: [4, 11.7], birch: [5, 10.5], bush: [6, 4.6], hedge: [7, 5] };
const WIDE = 0.75; // of its height

let pictures = null;
export async function loadTrees() {
  if (pictures) return;
  const { default: b } = await import('./baked/trees.js');
  pictures = [await unpack(b.size, [b.cover], { colour: b.colour }), await unpack(b.size, [b.front, b.left, b.right, b.back])];
  for (const t of pictures) t.anisotropy = 2;
}

// clear: circles [x, z, radius] with nothing in them
// real: in the calmer greens of a photograph
// round: so many metres round the camera they stand in the round
export function plant(track, clear, { small = false, real = false, round: reach = 0 } = {}) {
  const list = []; // x, y, z, height of its card, which, mirrored, red, green, blue
  const free = (x, z) => !clear.some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < q * q);
  const add = (x, y, z, kind, size, tone = 1) => {
    const v = tone * span(0.82, 1.14);
    const warm = span(-0.08, 0.1);
    list.push([x, y - 0.12 * size, z, KIND[kind][1] * size, KIND[kind][0], rnd() < 0.5 ? -1 : 1, v * (1 + warm), v, v * (1 - warm)]);
  };
  const { lake } = track.course;
  const dry = (x, z) => !lake || toShore(lake, x, z) > 1.12;
  const { near, wide: round, more, warm, open, along = 0, leafy, tall = 1 } = track.course.woods;
  const want = (small ? 1500 : 3400) * more;
  for (let tries = 0; list.length < want && tries < want * 9; tries++) {
    // most of them where one can see them from the road
    let x;
    let z;
    if (along && rnd() < along) {
      const i = Math.floor(rnd() * track.n);
      const s = rnd() < 0.5 ? -1 : 1;
      [x, z] = track.point(i, s * (track.wall(i, s) + 8 + 62 * rnd() ** 1.6));
    } else {
      const wide = rnd() < 0.42;
      const [x0, x1, z0, z1] = wide ? round : near;
      x = span(x0, x1);
      z = span(z0, z1);
    }
    const wood = noise2(x * 0.0088 + 2, z * 0.0088 + 6) * 0.68 + noise2(x * 0.031, z * 0.031 + 3) * 0.32;
    if (wood < (along ? 0.36 : 0.5) && rnd() > 0.035) continue;
    const { y, d, wall, side } = country(track, x, z);
    if (open && side > 0 && rnd() > open) continue;
    if (d < wall + 8 || (d < wall + 17 && rnd() < 0.5) || !free(x, z) || !dry(x, z) || hides(track, x, z)) continue;
    const cold = noise2(x * 0.0061 + 40, z * 0.0061 + 11) + span(-0.07, 0.07);
    const r = rnd();
    const kind = leafy ? (r < 0.5 ? 'oak' : r < 0.86 ? 'lime' : r < 0.95 ? 'birch' : 'poplar') : warm ? (r < 0.46 ? 'lime' : r < 0.94 ? 'oak' : 'poplar') : cold < 0.4 ? (r < 0.72 ? 'spruce' : r < 0.93 ? 'pine' : 'birch') : cold > 0.72 && r < 0.3 ? 'poplar' : r < 0.42 ? 'oak' : r < 0.8 ? 'lime' : r < 0.95 ? 'birch' : 'pine';
    // smaller at the edge of a wood
    add(x, y, z, kind, tall * span(0.72, 1.22) * (0.84 + 0.4 * Math.min(1, Math.max(0, (wood - 0.5) * 5))));
    if (rnd() < 0.32) {
      const [bx, bz] = [x + span(-5, 5), z + span(-5, 5)];
      const q = country(track, bx, bz);
      if (q.d > q.wall + 5 && free(bx, bz) && dry(bx, bz)) add(bx, q.y, bz, rnd() < 0.6 ? 'bush' : 'hedge', span(0.7, 1.5), 0.92);
    }
  }
  // some on the banks of the lake, where they do not hide it from the road
  for (let k = 0; lake && k < 90; k++) {
    const [x, z] = shoreAt(lake, rnd() * Math.PI * 2, span(1.13, 1.55));
    const { y, d, wall } = country(track, x, z);
    if (d < wall + 12 || !free(x, z) || hides(track, x, z)) continue;
    add(x, y, z, ...((r) => (r < 0.3 ? ['birch', span(0.7, 1.1)] : r < 0.5 ? ['lime', span(0.6, 0.95)] : ['bush', span(0.7, 1.7)]))(rnd()));
  }
  // bushes behind the barriers
  const low = list.length + (small ? 300 : 700) * more;
  for (let tries = 0; list.length < low && tries < 9000; tries++) {
    const i = Math.floor(rnd() * track.n);
    const side = rnd() < 0.5 ? -1 : 1;
    if (noise2(i * 0.045, side * 3 + 5) < 0.5) continue;
    const d = side * (track.wall(i, side) + span(4.6, 12));
    if (track.k[i] * d > 0.8) continue;
    const [x, z] = track.point(i, d);
    if (!free(x, z) || hides(track, x, z)) continue;
    add(x, shoulder(track, i, d), z, rnd() < 0.45 ? 'bush' : 'hedge', span(0.5, 1.15));
  }

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('place', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((q) => q.slice(0, 4))), 4));
  g.setAttribute('look', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((q) => [q[4], q[5]])), 2));
  g.setAttribute('tone', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((q) => q.slice(6))), 3));
  g.instanceCount = list.length;
  const [leaves, light] = pictures;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...air, nearTrees: { value: new THREE.Vector2() }, leaves: { value: leaves }, light: { value: light }, calm: { value: real ? 0.62 : 1 }, shade: { value: real ? 0.8 : 1 } },
    alphaToCoverage: true,
    // the picture itself stays opaque: the page must not show through the leaves
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 place; attribute vec2 look; attribute vec3 tone;
      uniform vec3 airSun; uniform vec2 nearTrees;
      varying vec2 vUv; varying vec3 vTone, vRay; varying vec4 vFrom; varying float vHere;
      void main() {
        vHere = 1.0 - smoothstep( nearTrees.x, nearTrees.y + 0.001, distance( cameraPosition.xz, place.xz ) );
        if ( vHere >= 1.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
        vec2 to = normalize( cameraPosition.xz - place.xz );
        vec3 side = vec3( to.y, 0.0, - to.x );
        vec3 p = place.xyz + side * position.x * place.w * ${WIDE} + vec3( 0.0, position.y * place.w, 0.0 );
        // a hair inside its square, so that no neighbour shows
        vec2 q = vec2( 0.5 + position.x * look.y * 0.985, 1.0 - position.y * 0.992 );
        vUv = ( vec2( mod( look.x, 4.0 ), floor( look.x / 4.0 ) ) + q ) * vec2( 0.25, 0.5 );
        vec2 s = normalize( airSun.xz );
        float ahead = dot( to, s );
        float right = dot( side.xz, s ) * look.y;
        vFrom = vec4( ahead * max( ahead, 0.0 ), right * min( right, 0.0 ), right * max( right, 0.0 ), ahead * min( ahead, 0.0 ) );
        vTone = tone;
        vRay = p - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: `
      ${AIR}${CLOUDS}${DOTS}
      uniform sampler2D leaves, light; uniform vec3 airKey, airSky; uniform float calm, shade;
      varying vec2 vUv; varying vec3 vTone, vRay; varying vec4 vFrom; varying float vHere;
      void main() {
        if ( vHere > 0.0 && dotAt( gl_FragCoord.xy ) < vHere ) discard;
        vec4 c = texture2D( leaves, vUv );
        // smaller pictures would lose their thin parts
        vec2 dx = dFdx( vUv ) * vec2( 1536.0, 1024.0 ), dy = dFdy( vUv ) * vec2( 1536.0, 1024.0 );
        float level = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        float a = c.a * ( 1.0 + level * 0.22 );
        a = ( a - 0.45 ) / max( fwidth( a ), 0.08 ) + 0.5;
        if ( a <= 0.02 ) discard;
        vec4 k = texture2D( light, vUv );
        float all = dot( k, vec4( 0.25 ) );
        // leaves with the light behind them glow yellow
        vec3 sun = airKey * cloudAt( cameraPosition.xz + vRay.xz ) * dot( k, vFrom ) * mix( vec3( 1.0 ), vec3( 1.05, 1.02, 0.62 ), vFrom.w );
        vec3 own = c.rgb * c.rgb * vTone * shade;
        own = max( vec3( 0.0 ), mix( vec3( dot( own, vec3( 0.3, 0.6, 0.1 ) ) ), own, calm ) );
        vec3 col = own * ( sun * vec3( 0.52, 0.56, 0.56 ) + airSky * ( 0.12 + 1.6 * all ) );
        gl_FragColor = vec4( airThrough( col, vRay, length( vRay ) ), min( a, 1.0 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'Trees';
  mesh.frustumCulled = false;
  const stood = reach ? standUp(list, { reach, real }) : null;
  // seen in a mirror all of them are pictures
  mesh.onBeforeRender = (r, s, camera) => {
    const v = m.uniforms.nearTrees.value;
    if (stood && !camera.userData.apart) v.copy(nearTrees.value);
    else v.set(-2, -1);
  };

  // Their shadows, on the slopes they fall on: those that count for the road go
  // into the map, the others are drawn as they are.
  const far = new THREE.Mesh(new THREE.BufferGeometry(), offset(new THREE.ShaderMaterial({
    uniforms: { ...air, leaves: { value: leaves } },
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vRay; void main(){ vUv = uv; vRay = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `${AIR} uniform sampler2D leaves; uniform vec3 airKey, airSky; varying vec2 vUv; varying vec3 vRay;
      void main(){
        float far = length( vRay );
        // as deep as the sun is strong beside the sky, and lost in the haze like everything
        float sun = airKey.g * airSun.y;
        float deep = 0.66 * sun / ( sun + 3.1 * airSky.g ) * airClear( vRay, far ) * smoothstep( 620.0, 180.0, far );
        gl_FragColor = vec4( 0.0, 0.0, 0.0, smoothstep( 0.15, 0.7, texture2D( leaves, vUv ).a ) * deep );
      }`,
  }), -2, -8));
  far.name = 'TreeShadows';
  far.frustumCulled = false;
  far.renderOrder = -3;
  const cast = (shade) => {
    const parts = [0, 1].map(() => ({ pos: [], uv: [], idx: [] }));
    const [lx, lz] = [-SUN.x / SUN.y, -SUN.z / SUN.y];
    const l = Math.hypot(lx, lz);
    const [sx, sz] = [-lz / l, lx / l]; // across the shadow
    for (const [x, y, z, h, which, turned] of list) {
      const inside = shade.has(x, z) || shade.has(x + lx * h, z + lz * h);
      const p = parts[inside ? 0 : 1];
      const first = p.pos.length / 3;
      const steps = inside ? 3 : 4;
      const half = (h * WIDE) / 2;
      for (let k = 0; k <= steps; k++) {
        const up = (k / steps) * h;
        let [px, pz, gy] = [x + lx * up, z + lz * up, y];
        for (let q = 0; q < 2 && k; q++) {
          gy = country(track, px, pz).y;
          const f = Math.max(0, y + up - gy);
          [px, pz] = [px + (x + lx * f - px) * 0.8, pz + (z + lz * f - pz) * 0.8];
        }
        for (const e of [-1, 1]) {
          p.pos.push(px + sx * half * e, gy + (inside ? 0.12 : 0.2), pz + sz * half * e);
          p.uv.push(((which % 4) + 0.5 + 0.49 * e * turned) / 4, (Math.floor(which / 4) + 1 - (k / steps) * 0.99) / 2);
        }
        if (k) {
          const i = first + k * 2;
          p.idx.push(i - 2, i - 1, i, i - 1, i + 1, i);
        }
      }
    }
    const [near, away] = parts.map(({ pos, uv, idx }) => {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      q.setIndex(idx);
      return q;
    });
    far.geometry.dispose();
    far.geometry = away;
    return near;
  };
  return { mesh, far, cast, leaves, near: stood };
}
