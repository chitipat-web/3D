// The lake inside the circuit: the sky and the far bank stand in it, broken up
// by the wind, and at its edge one sees the ground. The bank comes from a
// picture drawn from under the water (src/ride-mirror.js), the sky straight
// from its own shader.
import * as THREE from 'three';
import { AIR, CLOUDS, air, skyShader } from './ride-air.js';
import { country, shoreAt } from './ride-ground.js';

// a small picture of the slopes of waves, which joins up with itself
let waves = null;
function ripples() {
  if (waves) return waves;
  const N = 128;
  const px = new Uint8Array(N * N * 4);
  const list = Array.from({ length: 26 }, (_, i) => {
    // more of them along the wind than across it
    const a = 0.5 + ((i * 0.618034) % 1 - 0.5) * 3.4;
    const f = 2 + (i / 26) ** 1.4 * 15;
    const k = [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f)];
    return [...k, i * 2.399, 1 / Math.max(1, Math.hypot(...k)) ** 0.9];
  });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let [sx, sy, h] = [0, 0, 0];
    for (const [kx, ky, p, a] of list) {
      const w = ((x * kx + y * ky) / N) * Math.PI * 2 + p;
      const c = Math.cos(w) * a;
      const l = Math.hypot(kx, ky) || 1;
      sx += (c * kx) / l;
      sy += (c * ky) / l;
      h += Math.sin(w) * a;
    }
    px.set([sx, sy, h].map((v) => Math.round(127.5 + Math.max(-1, Math.min(1, v * 0.42)) * 127.5)), (y * N + x) * 4);
    px[(y * N + x) * 4 + 3] = 255;
  }
  waves = new THREE.DataTexture(px, N, N);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true;
  waves.anisotropy = 4;
  waves.needsUpdate = true;
  return waves;
}

// real: under the photograph of a sky
export function createWater(track, { real = false } = {}) {
  const { lake } = track.course;
  const [ROUND, OUT] = [72, 12];
  const pos = [];
  const deep = [];
  const idx = [];
  for (let r = 0; r <= OUT; r++) for (let q = 0; q < ROUND; q++) {
    const [x, z] = shoreAt(lake, (q / ROUND) * Math.PI * 2, 1.05 * (r / OUT) ** 0.6);
    pos.push(x, lake.level, z);
    deep.push(lake.level - country(track, x, z).y);
    if (r) {
      const [a, b] = [r * ROUND + q, r * ROUND + ((q + 1) % ROUND)];
      idx.push(a - ROUND, b, a, a - ROUND, b - ROUND, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1));
  g.setIndex(idx);
  const sky = skyShader(real);
  // the picture of the bank, see Mirror
  const seen = { mirror: { value: new THREE.Vector4(0, 1, 0, 0) }, look: { value: new THREE.Matrix4() }, seen: { value: null } };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...air, ...sky.uniforms, ...seen, waves: { value: ripples() } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute float deep; varying vec3 vW; varying float vDeep;
      void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; vDeep = deep; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `
      ${AIR}${CLOUDS}${sky.code}
      uniform sampler2D waves, seen; uniform mat4 look; uniform vec4 mirror; uniform vec3 airKey, airSky; uniform float airTime, airWet;
      varying vec3 vW; varying float vDeep;
      vec4 bankAt(vec2 at){ return texture2D(seen, clamp(at, 0.002, 0.998)); }
      void main(){
        vec3 ray = vW - cameraPosition;
        float far = length(ray);
        vec3 v = ray / far;
        vec2 p = vW.xz;
        float t = airTime;
        // (airTime starts again after 600 s: each of these has gone round whole times by then)
        vec2 s = texture2D(waves, p * 0.093 + vec2(10.0, 6.0) / 600.0 * t).rg
          + texture2D(waves, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.041 + vec2(5.0, -2.0) / 600.0 * t).rg
          + 0.7 * texture2D(waves, mat2(0.28, -0.96, 0.96, 0.28) * p * 0.27 + vec2(-13.0, 20.0) / 600.0 * t).rg - 1.35;
        // gusts darken one part and leave another like glass
        float gust = smoothstep(0.3, 0.75, texture2D(waves, p * 0.0061 + vec2(1.0, 0.0) / 600.0 * t).b);
        s *= mix(0.035 + 0.075 * gust, 0.13, airWet);
        if (airWet > 0.0) s += (texture2D(waves, p * 1.3 + fract(t * 7.3) * vec2(0.7, 0.3)).rg - 0.5) * 0.10 * exp(-far * 0.03);
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        // seen at a flat angle, the sides of the waves that face the eye are most of what there is
        float flat1 = clamp(dot(-v, n), 0.0, 1.0);
        float back = 0.02 + 0.98 * pow(1.0 - flat1, 5.0) / (1.0 + 2.2 * gust + 2.0 * airWet);
        vec3 r = reflect(v, n);
        r.y = abs(r.y) + 0.012;
        r = normalize(r);
        vec4 bank = vec4(0.0);
        if (mirror.w > 0.0) {
          vec4 q = look * viewMatrix * vec4(vW, 1.0);
          vec2 at = q.xy / q.w;
          vec2 side = normalize(vec2(-v.z, v.x));
          vec2 off = vec2(dot(s, side) * 0.35, dot(s, vec2(v.x, v.z)) * 0.9);
          vec2 tall = vec2(0.0, 0.004 + 0.022 * gust);
          bank = 0.25 * (bankAt(at + off - 1.5 * tall) + bankAt(at + off * 0.8 - 0.5 * tall) + bankAt(at + off * 1.2 + 0.5 * tall) + bankAt(at + off + 1.5 * tall));
        }
        float sun = cloudAt(p);
        float murk = 1.0 - exp(-max(vDeep, 0.0) * 1.9);
        vec3 light = airKey * sun * max(airSun.y, 0.05) * 0.32 + airSky;
        vec3 body = mix(vec3(0.050, 0.043, 0.022), vec3(0.014, 0.030, 0.021), murk) * light;
        vec3 above = skyIn(r) * (1.0 - bank.a);
        // the sun on the waves, a broad path of it far away
        float sharp = mix(700.0, 60.0, smoothstep(5.0, 160.0, far));
        float glint = pow(max(dot(n, normalize(airSun - v)), 0.0), sharp) * (sharp + 2.0) * 0.04;
        above += min(airKey * sun * glint, vec3(9.0));
        float full = 1.0 - (1.0 - back) * (1.0 - murk);
        vec3 c = (above * back + body * (1.0 - back) * murk) / full;
        gl_FragColor = vec4(airThrough(c, ray, far), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // that picture has the colours of the screen already
        gl_FragColor.rgb = sqrt(gl_FragColor.rgb * gl_FragColor.rgb + bank.rgb * bank.rgb * back / full);
        gl_FragColor.a = full * smoothstep(-0.01, 0.10, vDeep);
      }`,
  });
  const o = new THREE.Mesh(g, m);
  o.name = 'Water';
  o.userData.seen = seen;
  g.computeBoundingSphere();
  return o;
}

const cone = new THREE.Frustum();
const M = new THREE.Matrix4();
const ball = new THREE.Sphere();
// can it be seen from there, near enough to tell what stands in it?
export function inView(water, camera, most = 330) {
  ball.copy(water.geometry.boundingSphere);
  if (camera.position.distanceTo(ball.center) > most + ball.radius) return false;
  cone.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return cone.intersectsSphere(ball);
}
