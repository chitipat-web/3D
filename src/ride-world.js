// The circuit the bike is ridden on: road, kerbs, run-off, country, trees,
// hills and sky. What stands along it is in ride-trackside.js. Everything is
// generated, textures included.
import * as THREE from 'three';
import { ROAD_HALF } from './ride-physics.js';
import { mergeGeometries } from './geom.js';
import { REACH, bedEnd, bedStart, country, noise2, opened, runs, shoulder } from './ride-ground.js';
import { cut, layered, mirrored, offset, ribbon, std, upright } from './ride-mesh.js';
import { asphalt, canvas, grass, gravel, kerb, paintedStrip, reseed, rnd, rubber, smooth, span, texture, tree, tuft } from './ride-textures.js';
import { SUN, buildTrackside } from './ride-trackside.js';

export { SUN };
const HAZE = '#c3d3e0';

// ---------------------------------------------------------------- sky
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: SUN }, haze: { value: new THREE.Color(HAZE) }, gain: { value: 1 }, mute: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 sun; uniform vec3 haze; uniform float gain; uniform float mute; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a*n2(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vP);
        float h = max(d.y, 0.0);
        vec3 c = mix(haze, vec3(0.17, 0.36, 0.7), 1.0 - exp(-h * 3.0));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0, 0.86, 0.66) * (0.22 * pow(s, 9.0) + 0.5 * pow(s, 90.0));
        // fair-weather cloud, thinning towards the horizon
        vec2 q = d.xz / (h + 0.16);
        float f = fbm(q * 1.35 + 3.0);
        float cover = smoothstep(0.5, 0.74, f) * smoothstep(0.015, 0.2, h);
        float shade = fbm(q * 1.35 + 3.0 + sun.xz * 0.22);
        vec3 cloud = mix(vec3(1.12, 1.1, 1.07), vec3(0.6, 0.66, 0.74), smoothstep(0.42, 0.82, shade));
        c = mix(c, cloud, cover * 0.9);
        c += vec3(1.0, 0.93, 0.8) * 26.0 * gain * smoothstep(0.99925, 0.9997, s) * (1.0 - cover);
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
  const sky = createSky();
  sky.scale.setScalar(50);
  sky.material.uniforms.gain.value = 1.6;
  sky.material.uniforms.mute.value = 0.5; // full blue tints shadows and dark plastic too strongly
  sky.material.toneMapped = false;
  env.add(sky);
  for (const [r, y, col] of [[48, -1.02, [0.15, 0.2, 0.09]], [9, -1, [0.24, 0.24, 0.235]]]) {
    const g = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col), toneMapped: false }));
    g.rotation.x = -Math.PI / 2;
    g.position.y = y;
    env.add(g);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(env, 0.01, 0.1, 100).texture;
  pm.dispose();
  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return t;
}

export function createWorld(track, { small = false } = {}) {
  reseed(20190636);
  const world = new THREE.Group();
  world.name = 'Circuit';
  const add = (g, m, name, { receive = false } = {}) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.receiveShadow = receive;
    world.add(o);
    return o;
  };
  const TS = small ? 512 : 1024;

  // ---- grass: a shoulder along both sides of the road, as it was built, and
  // the country beyond it on a grid, which dips out of sight under the shoulder
  {
    const mat = layered(offset(std({ map: grass(TS), vertexColors: true, roughness: 1 }), 2, 24));
    const tone = (x, z, mown = 0) => {
      const v = (0.86 + noise2(x * 0.0021 + 11, z * 0.0021 + 4) * 0.28) * (1 + mown);
      // drier on the higher ground, greener where it was mown
      const dry = noise2(x * 0.011 + 3, z * 0.011) * 0.16 * (mown ? 0.5 : 1);
      return [v * (0.94 + noise2(x * 0.017, z * 0.017 + 8) * 0.16 + dry), v * (1 + dry * 0.35), v * 0.94];
    };
    const sheet = (rows, cols, at, normal) => {
      const pos = [];
      const uv = [];
      const c = [];
      const idx = [];
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const [x, y, z, mown] = at(r, q);
        pos.push(x, y, z);
        uv.push(x / 7, z / 7);
        c.push(...tone(x, z, mown));
        const k = r * cols + q;
        if (r && q) idx.push(k - cols - 1, k - cols, k, k - cols - 1, k, k - 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: rows * cols }, (_, k) => normal(Math.floor(k / cols), k % cols)).flat(), 3));
      else g.computeVertexNormals();
      return g;
    };
    // columns: beside the road, across the run-off in mown stripes, behind the
    // barrier, and a hem that closes the gap to the country
    const MOWN = 8;
    const out = (w) => [5.6, 6.3, 7.6, ...Array.from({ length: MOWN }, (_, k) => 7.6 + ((w + 0.5 - 7.6) * (k + 1)) / MOWN), w + 2.4, w + 4.4, w + 6.6, w + 9, w + 11.4, w + REACH, w + REACH + 0.5];
    const last = out(14).length - 1;
    const step = small ? 3 : 2;
    for (const side of [-1, 1]) {
      const at = (r, q) => {
        const i = Math.min(track.n, r * step);
        const w = track.wall(i, side);
        const c = side > 0 ? q : last - q;
        // short of the middle of a tight corner, seen from its inside
        const d = side * Math.min(out(w)[c], 0.93 / Math.max(1e-6, track.k[track.at(i)] * side));
        const [x, z] = track.point(i, d);
        return [x, shoulder(track, i, d) - (c < 1 ? 0.04 : c === last ? 0.5 : 0.004), z, c > 1 && c < 3 + MOWN ? (c % 2 ? 0.055 : -0.045) : 0];
      };
      const g = sheet(Math.ceil(track.n / step) + 1, last + 1, at);
      // the hem is lit like the grass next to it
      const nm = g.attributes.normal;
      for (let r = 0; r < nm.count / (last + 1); r++) {
        const [hem, next] = side > 0 ? [last, last - 1] : [0, 1];
        const k = r * (last + 1);
        nm.setXYZ(k + hem, nm.getX(k + next), nm.getY(k + next), nm.getZ(k + next));
      }
      add(g, mat, 'Shoulder', { receive: true }).renderOrder = -4;
    }
    const axis = (from, to) => {
      const a = [];
      for (let v = from; v <= to; v += 10) a.push(v);
      for (let w = 14; a[a.length - 1] < 2600; w *= 1.4) a.push(a[a.length - 1] + w);
      for (let w = 14; a[0] > -2600; w *= 1.4) a.unshift(a[0] - w);
      return a;
    };
    const xs = axis(-640, 660);
    const zs = axis(-250, 850);
    const y = [];
    const dip = [];
    for (const z of zs) for (const x of xs) {
      const c = country(track, x, z);
      y.push(c.y);
      const d = c.d - (c.wall + REACH - 30);
      dip.push(d < 13.5 ? 1.2 : 0.38 * (1 - smooth(Math.min(1, Math.max(0, (d - 20) / 7)))));
    }
    const W = xs.length;
    const h = (r, q) => y[Math.min(zs.length - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, q))];
    const run = (a, i) => a[Math.min(a.length - 1, i + 1)] - a[Math.max(0, i - 1)];
    const n = new THREE.Vector3();
    const g = sheet(zs.length, W, (r, q) => [xs[q], y[r * W + q] - dip[r * W + q] - 0.004, zs[r]], (r, q) => n.set((h(r, q - 1) - h(r, q + 1)) / run(xs, q), 1, (h(r - 1, q) - h(r + 1, q)) / run(zs, r)).normalize().toArray());
    // seen from above
    for (let k = 0, a = g.index.array; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]];
    add(g, mat, 'Country').renderOrder = -5;
  }

  // ---- road: darker on the racing line, and newer in some places
  const braking = (i) => Math.min(1, Math.max(0, (track.lineV[track.at(i)] - track.lineV[track.at(i + 6)]) / 3));
  const driving = (i) => Math.min(1, Math.max(0, (track.lineV[track.at(i + 6)] - track.lineV[track.at(i)]) / 2)) * Math.min(1, Math.abs(track.lineK[track.at(i)]) * 90);
  const load = Float32Array.from({ length: track.n }, (_, i) => 0.2 + 0.8 * Math.min(1, Math.max(braking(i), 0.8 * driving(i), Math.min(1, Math.abs(track.lineK[i]) * 45) * 0.62)));
  // sections resurfaced: from, to in metres, shade
  const NEW = [[520, 716, 0.86], [1310, 1575, 1.09], [2050, 2330, 0.9]];
  const tar = asphalt(1024);
  const mat = std({ ...tar.road, bumpScale: 1.1, roughness: 0.86, vertexColors: true });
  add(ribbon(track, (i) => {
    const j = track.at(i);
    const s = j * track.step;
    const patch = NEW.find(([a, b]) => s >= a && s < b)?.[2] ?? 1;
    const old = 0.96 + noise2(s * 0.013, 4) * 0.12;
    return [-6, -4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8, 6].map((d) => [d, 0, (d + ROAD_HALF) / (2 * ROAD_HALF), patch * old * (1 - 0.3 * load[j] * Math.exp(-(((d - track.lineOff[j]) / 1.9) ** 2)))]);
  }), mat, 'Road', { receive: true });
  add(ribbon(track, (i) => {
    const a = load[track.at(i)];
    return [[-2, 0], [-1, 0.75], [0, 1], [1, 0.75], [2, 0]].map(([d, q], k) => [d, 0.001, k / 4, [0.05, 0.05, 0.055, q * Math.min(1, 0.25 + a)]]);
  }, { line: true, tile: 23 }), offset(std({ map: rubber(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7 }), -2, -6), 'Rubber', { receive: true });
  // black marks where bikes brake and drive out
  const skid = [];
  const slow = runs(track, (i) => track.lineV[track.at(i + 6)] < track.lineV[i] - 0.4, 12);
  for (const [a, b] of slow) for (let q = 0; q < 6; q++) {
    const w = span(0.04, 0.1);
    const d = span(-1.3, 1.3);
    const s = Math.round(a + (b - a) * span(0.3, 0.75));
    const e = Math.min(b + 4, s + Math.round(span(8, 40)));
    if (e - s > 4) skid.push(ribbon(track, (i) => { const f = Math.min(1, (i - s) / 3, (e - i) / 6); return [[d - w, 0.002, 0, [1, 1, 1, f]], [d + w, 0.002, 1, [1, 1, 1, f]]]; }, { from: s, to: e, line: true }));
  }
  if (skid.length) add(mergeGeometries(skid), offset(std({ color: '#0d0d0e', vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }), -2, -8), 'SkidMarks', { receive: true });
  // repairs: patches and cracks sealed with tar
  {
    const g = [];
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(rnd() * track.n);
      const d = span(-5.2, 5.2);
      if (k % 4 === 0) {
        const [w, l] = [span(0.7, 1.7), Math.round(span(1, 4))];
        g.push(ribbon(track, [[Math.max(-5.5, d - w), 0.001, 0, [1, 1, 1, 0.5]], [Math.min(5.5, d + w), 0.001, 1, [1, 1, 1, 0.5]]], { from: i, to: i + l }));
      } else {
        const [f, q] = [span(0.2, 0.7), span(0, 9)];
        g.push(ribbon(track, (j) => { const c = Math.max(-5.4, Math.min(5.4, d + (noise2(j * f, q) - 0.5) * 2.6)); return [[c - 0.035, 0.0015, 0, [1, 1, 1, 1]], [c + 0.035, 0.0015, 1, [1, 1, 1, 1]]]; }, { from: i, to: i + Math.round(span(5, 26)) }));
      }
    }
    add(mergeGeometries(g), offset(std({ color: '#1b1b1d', vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.55 }), -2, -4), 'Repairs', { receive: true });
  }

  // ---- kerbs both sides of every corner, with a green strip behind them
  const kerbs = [];
  const strips = [];
  for (const [i0, i1] of track.kerbs) {
    const fade = (i) => smooth(Math.min(1, Math.min(i - i0, i1 - i) / 4));
    for (const s of [-1, 1]) {
      kerbs.push(ribbon(track, (i) => { const f = fade(i); return mirrored(s, [[5.95, 0.004, 0], [6.25, 0.004 + 0.018 * f, 0.26], [6.65, 0.004 + 0.034 * f, 0.6], [7, 0.004 + 0.036 * f, 0.93], [7.1, 0, 1]].map(([d, y, u]) => [5.95 + (d - 5.95) * (0.15 + 0.85 * f), y, u])); }, { from: i0, to: i1, tile: 3 }));
      strips.push(ribbon(track, (i) => { const f = fade(i); return mirrored(s, [[7.08, 0.006, 0], [7.08 + 1.1 * f + 0.02, 0.006, 1]]); }, { from: i0, to: i1, tile: 4 }));
    }
  }
  add(mergeGeometries(kerbs), offset(std({ map: kerb(), roughness: 0.62 }), -1, -4), 'Kerbs', { receive: true });
  add(mergeGeometries(strips), offset(std({ map: paintedStrip(), roughness: 0.8 }), -1, -10), 'KerbStrips', { receive: true });

  // ---- run-off outside the corners: gravel, or tarmac with painted bands
  {
    const beds = [];
    const paved = [];
    const bands = [];
    const letters = [];
    for (const c of track.corners) {
      const [i0, i1] = [c.a - 12, c.b + 6];
      const lay = (from, to, tile, list) => list.push(ribbon(track, (i) => mirrored(c.out, Array.from({ length: 9 }, (_, q) => {
        const [d0, d1] = [from(i), Math.max(from(i) + 0.02, to(i))];
        // the edges are not cut with a ruler
        const rough = c.kind === 'gravel' && list === beds ? (q === 0 ? -1 : q === 8 ? 1 : 0) * noise2(i * 0.31, q + c.a) * 0.4 * opened(c, i) : 0;
        const d = d0 + ((d1 - d0) * q) / 8 + rough;
        return [d, 0.012 * Math.min(1, opened(c, i) * 5 + 0.2), d / tile, list === beds ? 0.94 + noise2(i * 0.12, d * 0.3) * 0.16 : 0.98 + noise2(i * 0.05, d * 0.12 + 7) * 0.16];
      })), { from: i0, to: i1, tile }));
      if (c.kind === 'gravel') lay((i) => bedStart(c, i), (i) => bedEnd(track, c, i), 5, beds);
      else lay((i) => bedStart(c, i), (i) => bedEnd(track, c, i), 12, paved);
      if (c.apron) lay(() => 7.6, (i) => bedStart(c, i), 12, paved);
      if (c.kind === 'paved') {
        // bands that get wider the further out they are
        for (const [d, w, k] of [[9.4, 0.3, 0], [11.4, 0.45, 1], [14, 0.6, 0], [17.2, 0.75, 1], [21, 0.9, 0]]) {
          const col = k ? [0.36, 0.68, 0.14] : [0.86, 0.86, 0.83];
          for (const [a, b] of runs({ n: i1 - i0 }, (i) => bedEnd(track, c, i0 + i) > d + w + 0.6, 6)) bands.push(ribbon(track, mirrored(c.out, [[d - w, 0.016, 0, col], [d + w, 0.016, 1, col]]), { from: i0 + a, to: i0 + b, tile: 3 }));
        }
      }
    }
    add(mergeGeometries(beds), offset(std({ map: gravel(TS), roughness: 1, vertexColors: true }), -1, -8), 'Gravel', { receive: true });
    add(mergeGeometries(paved), offset(std({ ...tar.plain, color: '#fbfbfb', bumpScale: 1.1, roughness: 0.9, vertexColors: true }), -1, -6), 'RunOff', { receive: true });
    add(mergeGeometries(bands), offset(std({ vertexColors: true, roughness: 0.75 }), -2, -12), 'RunOffPaint', { receive: true });
  }

  // ---- everything that stands along the road; it says where no trees grow
  const clear = buildTrackside(track, world, { small, slow, tar: tar.plain });

  // ---- trees: two crossed cards each, with a soft shadow on the grass
  {
    const card = mergeGeometries([0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(0.75, 1).translate(0, 0.5, 0).rotateY(a)));
    const spots = [];
    const want = small ? 700 : 1500;
    for (let tries = 0; spots.length < want && tries < want * 12; tries++) {
      const x = span(-640, 640);
      const z = span(-260, 860);
      const { y, d, wall } = country(track, x, z);
      if (d < wall + 8 || (d < wall + 24 && rnd() < 0.45)) continue;
      if (clear.some(([a, b, q]) => Math.hypot(a - x, b - z) < q)) continue;
      if (d > 90 && noise2(x * 0.012, z * 0.012) < 0.42) continue; // clearings
      spots.push([x, y, z]);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const up = new THREE.Vector3();
    const col = new THREE.Color();
    const per = Math.ceil(spots.length / 3);
    const [bc, bg] = canvas(128, 128);
    const rg = bg.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(10,16,6,.62)');
    rg.addColorStop(0.6, 'rgba(10,16,6,.4)');
    rg.addColorStop(1, 'rgba(10,16,6,0)');
    bg.fillStyle = rg;
    bg.fillRect(0, 0, 128, 128);
    const blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), offset(new THREE.MeshBasicMaterial({ map: texture(bc, { repeat: false }), transparent: true, depthWrite: false }), -1, -6), spots.length);
    for (let k = 0; k < 3; k++) {
      const list = spots.slice(k * per, (k + 1) * per);
      // sunlight is painted into the picture, so no shading on top
      const mat = new THREE.MeshBasicMaterial({ map: tree(k), alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.25, 1.25) });
      mat.alphaToCoverage = true;
      const im = new THREE.InstancedMesh(card, mat, list.length);
      list.forEach(([x, y, z], i) => {
        const h = span(7.5, 13.5) * (k === 2 ? 1.15 : 1);
        q.setFromAxisAngle(Y, rnd() * Math.PI);
        m.compose(new THREE.Vector3(x, y - 0.25, z), q, new THREE.Vector3(h * span(0.9, 1.15), h, h * span(0.9, 1.15)));
        im.setMatrixAt(i, m);
        const v = span(0.82, 1.15);
        im.setColorAt(i, col.setRGB(v * span(0.92, 1.12), v, v * span(0.86, 1)));
        // its shadow lies on the slope
        const [sx, sz] = [x - (SUN.x / SUN.y) * h * 0.4, z - (SUN.z / SUN.y) * h * 0.4];
        const y0 = country(track, sx, sz).y;
        up.set((y0 - country(track, sx + 4, sz).y) / 4, 1, (y0 - country(track, sx, sz + 4).y) / 4).normalize();
        m.compose(new THREE.Vector3(sx, y0 + 0.1, sz), q.setFromUnitVectors(Y, up), new THREE.Vector3(h * 0.95, 1, h * 0.8));
        blob.setMatrixAt(k * per + i, m);
      });
      im.name = 'Trees' + k;
      im.frustumCulled = false;
      world.add(im);
    }
    // bushes behind the barriers
    const low = [];
    for (let tries = 0; low.length < (small ? 260 : 620) && tries < 9000; tries++) {
      const i = Math.floor(rnd() * track.n);
      const side = rnd() < 0.5 ? -1 : 1;
      if (noise2(i * 0.045, side * 3 + 5) < 0.5) continue;
      const d = side * (track.wall(i, side) + span(5.5, 12));
      if (track.k[i] * d > 0.8) continue;
      const [x, z] = track.point(i, d);
      if (clear.some(([a, b, q]) => Math.hypot(a - x, b - z) < q)) continue;
      low.push([x, shoulder(track, i, d), z]);
    }
    const bush = new THREE.InstancedMesh(mergeGeometries([0, 1, 2].map((a) => new THREE.PlaneGeometry(1.5, 1).translate(0, 0.5, 0).rotateY((a * Math.PI) / 3))), new THREE.MeshBasicMaterial({ map: tree(3), alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true, color: new THREE.Color(1.2, 1.2, 1.2) }), low.length);
    low.forEach(([x, y, z], i) => {
      const h = span(1, 2.6);
      m.compose(new THREE.Vector3(x, y - 0.12, z), q.setFromAxisAngle(Y, rnd() * 3), new THREE.Vector3(h * span(0.9, 1.5), h, h * span(0.9, 1.5)));
      bush.setMatrixAt(i, m);
      const v = span(0.75, 1.1);
      bush.setColorAt(i, col.setRGB(v * span(0.9, 1.15), v, v * 0.9));
    });
    bush.name = 'Bushes';
    bush.frustumCulled = false;
    world.add(bush);
    blob.name = 'TreeShadows';
    blob.frustumCulled = false;
    world.add(blob);
  }

  // ---- longer grass along the barriers, where no mower gets
  {
    const list = [];
    const want = small ? 3500 : 13000;
    for (let tries = 0; list.length < want && tries < want * 4; tries++) {
      const i = rnd() * track.n;
      const j = Math.floor(i);
      const side = rnd() < 0.5 ? -1 : 1;
      const w = track.wall(j, side);
      if (side > 0 && w < 13) continue; // the pits
      const close = rnd();
      const d = side * (close < 0.5 ? w + span(-0.25, 1.4) : close < 0.93 ? w + 1.4 + rnd() * rnd() * 10 : span(8.4, 9.1));
      if (close >= 0.5 && close < 0.93 && noise2(i * 0.14, d * 0.3) < 0.42) continue;
      if (track.k[j] * d > 0.8) continue;
      const [x, z] = track.point(j, d);
      list.push([x + Math.cos(track.yaw[j]) * (i - j) * track.step, shoulder(track, j, d) + (i - j) * track.step * track.climb[j], z - Math.sin(track.yaw[j]) * (i - j) * track.step, close < 0.93 ? span(0.22, 0.55) : span(0.07, 0.13)]);
    }
    const card = mergeGeometries([0, 1].map((a) => new THREE.PlaneGeometry(1.5, 1).translate(0, 0.48, 0).rotateY(a * 1.5)));
    // lit from above, whichever way the card faces
    for (let k = 0; k < card.attributes.normal.count; k++) card.attributes.normal.setXYZ(k, 0, 1, 0);
    const im = new THREE.InstancedMesh(card, upright(std({ map: tuft(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 })), list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    list.forEach(([x, y, z, h], k) => {
      m.compose(new THREE.Vector3(x, y - 0.02, z), q.setFromAxisAngle(Y, rnd() * 3.2), new THREE.Vector3(h * span(0.9, 1.7), h, h));
      im.setMatrixAt(k, m);
      const v = span(0.85, 1.2);
      im.setColorAt(k, col.setRGB(v * span(0.95, 1.2), v, v * 0.95));
    });
    im.name = 'LongGrass';
    im.frustumCulled = false;
    world.add(im);
  }

  // ---- hills on the horizon, two ridges deep
  for (const [r, h, col, s] of [[1500, 120, '#6d8a6c', 5], [2200, 260, '#7f98a6', 11]]) {
    const N = 220;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const t = noise2(Math.cos(a) * s * 0.7 + s, Math.sin(a) * s * 0.7 + 9) * 0.7 + noise2(Math.cos(a) * s * 2.6 + 3, Math.sin(a) * s * 2.6 + s) * 0.3;
      pos.push(Math.cos(a) * r, -4, Math.sin(a) * r + 280, Math.cos(a) * (r + 160), h * (0.18 + 0.95 * t), Math.sin(a) * (r + 160) + 280);
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    add(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }), 'Hills').frustumCulled = false;
  }
  world.userData.look = cut(world, {
    area: [Math.min(...track.x), Math.min(...track.z), Math.max(...track.x), Math.max(...track.z)],
    far: { LongGrass: 170, AirFence: 520, MarshalPosts: 520, RailPosts: 300 },
  });
  world.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    // sharpness of the ground far ahead, one of the dearer things to draw
    for (const k of ['map', 'bumpMap']) if (o.material?.[k]) o.material[k].anisotropy = Math.min(o.material[k].anisotropy, small ? 4 : 8);
  });
  world.updateMatrixWorld(true);
  return world;
}

export const FOG = { color: HAZE, near: 160, far: 2900 };
