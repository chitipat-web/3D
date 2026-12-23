// The circuit the bike is ridden on: road, kerbs, run-off, barriers, trees,
// stands, hills and sky. Everything is generated here, textures included.
import * as THREE from 'three';
import { ROAD_HALF, WALL } from './ride-physics.js';
import { mergeGeometries } from './geom.js';
import { VERGE, country, noise2, shoulder } from './ride-ground.js';

export const SUN = new THREE.Vector3(-0.4, 0.68, 0.62).normalize();
const HAZE = '#c3d3e0';

let seed = 1;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const span = (a, b) => a + rnd() * (b - a);
const smooth = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------- textures
// tileable value noise, 0..1
function noiseTile(size, cells, octaves = 4, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= gain) {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const a = g[y0 * cells + x0] * (1 - tx) + g[y0 * cells + x1] * tx;
        const b = g[y1 * cells + x0] * (1 - tx) + g[y1 * cells + x1] * tx;
        out[y * size + x] += (a * (1 - ty) + b * ty) * amp;
      }
    }
    sum += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, { repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// paint a canvas pixel by pixel: f(i, x, y) -> [r, g, b]
function paint(size, f) {
  const [c, g] = canvas(size, size);
  const im = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = f(i, i % size, Math.floor(i / size));
    im.data.set([v[0], v[1], v[2], 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return [c, g];
}

const ROAD_TILE = 14; // metres of road per texture repeat

function asphalt(size) {
  const n = noiseTile(size, 8, 5);
  const fine = noiseTile(size, size / 4, 2, 0.8);
  const [c, g] = paint(size, (i, x) => {
    const d = (x / size - 0.5) * 2 * ROAD_HALF;
    // rubber laid down where the bikes run
    const line = Math.exp(-(((Math.abs(d) - 2.4) / 1.7) ** 2)) * 13;
    const v = 100 + (n[i] - 0.5) * 15 + (fine[i] - 0.5) * 34 + (rnd() - 0.5) * 30 - line;
    return [v, v * 0.995, v * 0.985];
  });
  const px = size / (2 * ROAD_HALF);
  // streaks of rubber and a few sealed joints
  for (let k = 0; k < 46; k++) {
    g.strokeStyle = `rgba(24,24,26,${span(0.02, 0.09)})`;
    g.lineWidth = span(1, 5);
    const x = size / 2 + (rnd() < 0.5 ? -1 : 1) * span(0.6, 4.2) * px;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, size);
    g.stroke();
  }
  g.strokeStyle = 'rgba(28,28,30,.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(size / 2, 0);
  g.lineTo(size / 2, size);
  g.stroke();
  // white edge lines, a little worn
  for (const s of [-1, 1]) {
    g.fillStyle = 'rgba(236,236,230,.93)';
    g.fillRect(size / 2 + s * 5.72 * px - 0.075 * px, 0, 0.15 * px, size);
  }
  return texture(c, { aniso: 16 });
}

function grass(size) {
  const n = noiseTile(size, 6, 6, 0.62);
  const m = noiseTile(size, 4, 3);
  const [c, g] = paint(size, (i) => {
    const v = 0.9 + (n[i] - 0.5) * 0.42 + (rnd() - 0.5) * 0.2;
    const dry = Math.max(0, m[i] - 0.45) * 0.9;
    return [(96 + dry * 60) * v, (122 + dry * 22) * v, (62 + dry * 22) * v];
  });
  for (let k = 0; k < size * 9; k++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const l = span(0.35, 1);
    g.strokeStyle = `rgba(${Math.round(70 + 74 * l)},${Math.round(92 + 72 * l)},${Math.round(42 + 40 * l)},.4)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + span(-3, 3), y - span(2, 6));
    g.stroke();
  }
  return texture(c);
}

function gravel(size) {
  const n = noiseTile(size, 10, 4, 0.7);
  const [c, g] = paint(size, (i) => {
    const v = 0.78 + (n[i] - 0.5) * 0.5 + (rnd() - 0.5) * 0.34;
    return [196 * v, 180 * v, 150 * v];
  });
  for (let k = 0; k < size * 5; k++) {
    const l = span(0.55, 1.15);
    g.fillStyle = `rgba(${190 * l},${176 * l},${150 * l},.8)`;
    g.fillRect(rnd() * size, rnd() * size, span(1, 3), span(1, 3));
  }
  return texture(c);
}

function kerb() {
  const [c, g] = canvas(64, 256);
  g.fillStyle = '#e9e7e2';
  g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#ad2c27';
  g.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(30,28,26,${span(0.02, 0.12)})`;
    g.fillRect(rnd() * 64, rnd() * 256, span(1, 7), span(1, 14));
  }
  return texture(c);
}

// A tree painted leaf by leaf, dark ones behind and lit ones in front.
// Returned as a data texture so the clear pixels can keep a green colour and
// the mip levels get no dark fringe.
function tree(kind) {
  const W = 384;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.strokeStyle = '#4a3d31';
  g.lineCap = 'round';
  const limb = (x, y, a, l, w) => {
    const x2 = x + Math.cos(a) * l;
    const y2 = y - Math.sin(a) * l;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    if (w > 2.4) for (const s of [-1, 1]) limb(x2, y2, a + s * span(0.25, 0.65), l * span(0.6, 0.85), w * 0.62);
  };
  limb(W / 2, H, Math.PI / 2, H * 0.24, kind === 2 ? 9 : 13);
  const tint = [[0.92, 0.93, 1.12], [1.05, 0.97, 1.02], [0.76, 0.86, 1.06]][kind];
  const blobs = [];
  const count = kind === 2 ? 60 : 44;
  for (let k = 0; k < count; k++) {
    if (kind === 2) {
      // conifer: tiers that narrow to the top
      const t = k / count;
      const half = (1 - t) ** 0.85 * W * 0.33 + 6;
      blobs.push([W / 2 + span(-1, 1) * half, H * 0.86 - t * H * 0.82, 16 + (1 - t) * 26, 9 + (1 - t) * 10]);
    } else {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      const [rx, ry, cy] = kind ? [0.3, 0.33, 0.37] : [0.38, 0.28, 0.35];
      blobs.push([W / 2 + Math.cos(a) * r * rx * W, H * cy + Math.sin(a) * r * ry * H, span(30, 52), span(24, 40)]);
    }
  }
  for (let pass = 0; pass < 3; pass++) for (const [bx, by, rx, ry] of blobs) {
    for (let k = 0; k < (kind === 2 ? 42 : 70); k++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * (1 - pass * 0.13);
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r;
      // light from the upper left
      const lit = 0.34 + pass * 0.2 + (-dy * 0.24 - dx * 0.13) + (0.55 - by / H) * 0.32 + span(-0.1, 0.1);
      const v = Math.max(0.16, Math.min(1.15, lit));
      g.fillStyle = `rgb(${Math.round(112 * v * tint[0])},${Math.round(142 * v * tint[1])},${Math.round(58 * v * tint[2])})`;
      g.beginPath();
      g.ellipse(bx + dx * rx, by + dy * ry, span(2, 5.4), span(1.4, 3.2), rnd() * 3, 0, 7);
      g.fill();
    }
  }
  const im = g.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const j = ((H - 1 - y) * W + x) * 4;
    const a = im[i + 3];
    if (a > 40) data.set([im[i], im[i + 1], im[i + 2], a], j);
    else data.set([58 * tint[0], 74 * tint[1], 32 * tint[2], a], j);
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function crowd() {
  const [c, g] = canvas(1024, 64);
  const shirts = ['#5cb81c', '#e8e6e1', '#1f2226', '#c8343a', '#2f5fa8', '#e2b53a', '#7a7f86', '#3f8f34', '#d9d5cc'];
  for (let x = 6; x < 1018; x += 15) {
    if (rnd() < 0.14) continue;
    const h = span(0, 7);
    g.fillStyle = shirts[Math.floor(rnd() * shirts.length)];
    g.beginPath();
    g.roundRect(x, 27 - h, 12, 40, 4);
    g.fill();
    g.fillStyle = ['#c99a78', '#8d6248', '#e0b899'][Math.floor(rnd() * 3)];
    g.beginPath();
    g.arc(x + 6, 20 - h, 5, 0, 7);
    g.fill();
    g.fillStyle = ['#241c18', '#3a2a20', '#5cb81c', '#e8e6e1'][Math.floor(rnd() * 4)];
    g.beginPath();
    g.arc(x + 6, 18.5 - h, 5, Math.PI, 0);
    g.fill();
  }
  return texture(c);
}

function banner(text, bg, fg, w = 1024, h = 128) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `italic 800 ${Math.round(h * 0.68)}px Kanit, "IBM Plex Sans Thai", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.54, w * 0.94);
  return texture(c, { repeat: false });
}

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
  m.renderOrder = -10;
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

// ---------------------------------------------------------------- geometry
// Strip along the track. rows: [offset, height above the road, u] across it, or
// a function of the sample index; v runs along the road, one unit per `tile`
// metres.
function ribbon(track, rows, { from = 0, to = track.n, tile = ROAD_TILE, every = 1, line = false } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const w = (typeof rows === 'function' ? rows(from) : rows).length;
  let k = 0;
  // whole number of tiles round the lap
  const per = to - from === track.n ? track.length / Math.round(track.length / tile) : tile;
  for (let i = from; ; i = Math.min(to, i + every)) {
    for (const [off, y, u] of typeof rows === 'function' ? rows(i) : rows) {
      const d = off + (line ? track.lineOff[track.at(i)] : 0);
      const [x, z] = track.point(i, d);
      pos.push(x, y + track.height(i, d), z);
      uv.push(u, (i * track.step) / per);
    }
    if (k) for (let j = 0; j < w - 1; j++) {
      const a = (k - 1) * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
    k++;
    if (i === to) break;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// runs of samples where f(i) holds, each at least `min` samples long
function runs(track, f, min) {
  const out = [];
  let a = -1;
  for (let i = 0; i <= track.n; i++) {
    const on = i < track.n && f(i);
    if (on && a < 0) a = i;
    if (!on && a >= 0) {
      if (i - a >= min) out.push([a, i]);
      a = -1;
    }
  }
  return out;
}

const offset = (m, f, u) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: u });

export function createWorld(track, { small = false } = {}) {
  seed = 20190636;
  const world = new THREE.Group();
  world.name = 'Circuit';
  const add = (g, m, name, { receive = false } = {}) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.receiveShadow = receive;
    world.add(o);
    return o;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.75, ...o });
  const TS = small ? 512 : 1024;

  // ---- grass: a shoulder along both sides of the road, as it was built, and
  // the country beyond it on a grid, which dips out of sight under the shoulder
  {
    const mat = offset(std({ map: grass(TS), vertexColors: true, roughness: 1 }), 2, 24);
    const tone = (x, z) => {
      const v = 0.86 + noise2(x * 0.0021 + 11, z * 0.0021 + 4) * 0.28;
      return [v * (0.94 + noise2(x * 0.017, z * 0.017 + 8) * 0.16), v, v * 0.94];
    };
    const sheet = (rows, cols, at, normal) => {
      const pos = [];
      const uv = [];
      const c = [];
      const idx = [];
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const [x, y, z] = at(r, q);
        pos.push(x, y, z);
        uv.push(x / 7, z / 7);
        c.push(...tone(x, z));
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
    const out = [5.6, 6.3, 7.6, 9.4, 11.2, 13.1, 15, 17, 19.4, 22, 24.6, 27.2, VERGE, VERGE + 0.5];
    const last = out.length - 1;
    for (const side of [-1, 1]) {
      const at = (r, q) => {
        const i = Math.min(track.n, r * 2);
        const d = side * out[side > 0 ? q : last - q];
        const [x, z] = track.point(i, d);
        const edge = Math.abs(d);
        return [x, shoulder(track, i, d) - (edge < 6 ? 0.04 : edge > VERGE ? 0.5 : 0.004), z];
      };
      const g = sheet(Math.ceil(track.n / 2) + 1, out.length, at);
      // the hem that closes the gap is lit like the grass next to it
      const nm = g.attributes.normal;
      for (let r = 0; r < nm.count / out.length; r++) {
        const [hem, next] = side > 0 ? [last, last - 1] : [0, 1];
        nm.setXYZ(r * out.length + hem, nm.getX(r * out.length + next), nm.getY(r * out.length + next), nm.getZ(r * out.length + next));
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
      dip.push(c.d < 13.5 ? 1.2 : 0.1 * (1 - smooth(Math.min(1, Math.max(0, (c.d - 20) / 7)))));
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

  // ---- road
  add(ribbon(track, [[-ROAD_HALF, 0, 0], [0, 0, 0.5], [ROAD_HALF, 0, 1]]), std({ map: asphalt(1024), roughness: 0.88 }), 'Road', { receive: true });
  // rubber on the racing line where bikes brake and drive out
  const skid = [];
  const slow = runs(track, (i) => track.lineV[track.at(i + 6)] < track.lineV[i] - 0.4, 12);
  for (const [a, b] of slow) for (const d of [-0.35, 0.1, 0.42]) {
    const w = span(0.05, 0.1);
    const s = Math.round(span(0, 8));
    skid.push(ribbon(track, [[d - w, 0.002, 0], [d + w, 0.002, 1]], { from: a + s, to: Math.max(a + s + 4, b - Math.round(span(0, 10))), line: true }));
  }
  if (skid.length) add(mergeGeometries(skid), offset(std({ color: '#0f0f10', transparent: true, opacity: 0.3, depthWrite: false }), -2, -8), 'SkidMarks', { receive: true });

  // ---- kerbs both sides of every corner, gravel outside it
  const kerbs = [];
  const traps = [];
  for (const [a, b] of runs(track, (i) => Math.abs(track.k[i]) > 1 / 210, 10)) {
    const side = Math.sign(track.k[Math.round((a + b) / 2)]);
    const [i0, i1] = [Math.max(0, a - 5), Math.min(track.n, b + 9)];
    const fade = (i) => smooth(Math.min(1, Math.min(i - i0, i1 - i) / 4));
    for (const s of [-1, 1]) kerbs.push(ribbon(track, (i) => { const f = fade(i); const r = [[5.95, 0.004, 0], [6.35, 0.004 + 0.026 * f, 0.33], [6.95, 0.004 + 0.034 * f, 0.8], [7.1, 0, 1]].map(([d, y, u]) => [s * (5.95 + (d - 5.95) * (0.15 + 0.85 * f)), y, u]); return s > 0 ? r : r.reverse(); }, { from: i0, to: i1, tile: 3 }));
    if (b - a > 16) traps.push(ribbon(track, (i) => { const f = smooth(Math.min(1, Math.min(i - i0, i1 - i) / 14)); const r = [0, 0.25, 0.5, 0.75, 1].map((q) => { const d = 7.6 + (0.1 + 5.4 * f) * q; return [d, 0.012 * Math.min(1, f * 4 + 0.2), d / 5]; }); return side > 0 ? r.map(([d, y, u]) => [-d, y, u]).reverse() : r; }, { from: i0, to: i1, tile: 5 }));
  }
  add(mergeGeometries(kerbs), offset(std({ map: kerb(), roughness: 0.7 }), -1, -4), 'Kerbs', { receive: true });
  add(mergeGeometries(traps), offset(std({ map: gravel(512), roughness: 1 }), -1, -6), 'Gravel');

  // ---- barrier: W-beam on posts, with foam blocks where bikes arrive fast
  {
    const beam = [[0, 0.34], [-0.05, 0.4], [-0.05, 0.44], [0, 0.5], [0, 0.55], [-0.05, 0.61], [-0.05, 0.65], [0, 0.71]];
    const rail = [-1, 1].map((s) => ribbon(track, beam.map(([d, y], j) => [s * (WALL + d), y, j / 7]), { tile: 4, every: 2 }));
    add(mergeGeometries(rail), std({ color: '#b9bec2', roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 1 }), 'Rails');
    const n = Math.floor(track.length / 4);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.78, 0.14).translate(0, 0.39, 0), std({ color: '#7d8286', roughness: 0.6, metalness: 0.5 }), n * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n * 2; i++) {
      const j = Math.floor(((i % n) * track.n) / n);
      const [x, z] = track.point(j, (i < n ? 1 : -1) * (WALL + 0.09));
      m.makeRotationY(track.yaw[j]).setPosition(x, track.height(j, (i < n ? 1 : -1) * WALL) - 0.06, z);
      posts.setMatrixAt(i, m);
    }
    posts.name = 'RailPosts';
    posts.frustumCulled = false;
    world.add(posts);
    const spots = [];
    for (const [a, b] of runs(track, (i) => Math.abs(track.k[i]) > 1 / 110, 8)) {
      const side = -Math.sign(track.k[Math.round((a + b) / 2)]);
      for (let i = a - 14; i < Math.round((a + b) / 2) + 6; i++) spots.push([track.at(i), side]);
    }
    const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.95, 0.5).translate(0, 0.475, 0), std({ roughness: 0.8 }), spots.length);
    const col = new THREE.Color();
    const tilt = new THREE.Matrix4();
    spots.forEach(([i, side], k) => {
      const [x, z] = track.point(i, side * (WALL - 0.32));
      m.makeRotationY(track.yaw[i]).multiply(tilt.makeRotationZ(Math.atan(track.climb[i]))).setPosition(x, track.height(i, side * WALL) - 0.02, z);
      foam.setMatrixAt(k, m);
      foam.setColorAt(k, col.set(['#4fae1c', '#e6e5e0', '#1d1f22'][Math.floor(k / 3) % 3]));
    });
    foam.name = 'FoamBarrier';
    foam.frustumCulled = false;
    world.add(foam);
  }

  // ---- start: chequered line, grid boxes, gantry, stand and garages
  {
    const [c, g] = canvas(256, 32);
    for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) {
      g.fillStyle = (x + y) % 2 ? '#17181a' : '#ecebe6';
      g.fillRect(x * 8, y * 8, 8, 8);
    }
    const [sx, sz] = track.point(0, 0);
    const yaw = track.yaw[0];
    const start = new THREE.Group();
    start.position.set(sx, track.h[0], sz);
    start.rotation.y = yaw;
    world.add(start);
    const put = (geo, mat, name) => {
      const o = new THREE.Mesh(geo, mat);
      o.name = name;
      o.receiveShadow = true;
      start.add(o);
      return o;
    };
    put(new THREE.PlaneGeometry(11.2, 1.4).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.002, 0), offset(std({ map: texture(c) }), -2, -10), 'StartLine');
    const grid = [];
    for (let k = 0; k < 9; k++) {
      const x = -6 - k * 7;
      const z = [-3.4, 0, 3.4][k % 3];
      for (const [w, h, dx, dz] of [[0.12, 1.5, 0, 0], [1, 0.12, -0.5, -0.75], [1, 0.12, -0.5, 0.75]]) grid.push(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(x + dx, 0.002, z + dz));
    }
    put(mergeGeometries(grid), offset(std({ color: '#e4e3dd' }), -2, -10), 'GridBoxes');
    const steel = std({ color: '#2a2d31', roughness: 0.5, metalness: 0.6, envMapIntensity: 1 });
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    put(mergeGeometries([box(0.4, 6.6, 0.4, 0, 3.3, -8.6), box(0.4, 6.6, 0.4, 0, 3.3, 8.6), box(0.5, 0.25, 17.6, 0, 6.6, 0), box(0.5, 0.25, 17.6, 0, 5, 0)]), steel, 'Gantry');
    const board = std({ map: banner('NINJA  ZX-6R', '#111316', '#6fce22', 2048, 192), roughness: 0.6 });
    put(new THREE.PlaneGeometry(16.6, 1.36).rotateY(-Math.PI / 2).translate(-0.27, 5.8, 0), board, 'GantryBoardFront');
    put(new THREE.PlaneGeometry(16.6, 1.36).rotateY(Math.PI / 2).translate(0.27, 5.8, 0), board, 'GantryBoardBack');

    // shadows of the gantry board on the road and of the garages on the grass
    const shade = offset(new THREE.MeshBasicMaterial({ color: '#0c0f14', transparent: true, opacity: 0.5, depthWrite: false }), -2, -14);
    put(mergeGeometries([new THREE.PlaneGeometry(1.15, 17.6).rotateX(-Math.PI / 2).translate(3.4, 0.003, -5.3), new THREE.PlaneGeometry(124, 6.6).rotateX(-Math.PI / 2).translate(4, 0.003, 19.2)]), shade, 'BuildingShadows');

    // grandstand on the left, its rows filled with people
    const L = 110;
    const steps = [];
    const people = [];
    for (let r = 0; r < 11; r++) {
      const z = -20.5 - r * 0.95;
      const y = 1.2 + r * 0.52;
      steps.push(box(L, y, 0.95, 0, y / 2, z));
      const p = new THREE.PlaneGeometry(L, 1.05).translate(0, y + 0.5, z + 0.1);
      const uv = p.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 6.3 + r * 0.37);
      people.push(p);
    }
    put(mergeGeometries(steps), std({ color: '#9a9d9f' }), 'Stand');
    put(mergeGeometries(people), new THREE.MeshStandardMaterial({ map: crowd(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide }), 'Crowd');
    const roof = [box(L + 4, 0.3, 14, 0, 11.4, -25.5), box(L + 4, 0.9, 0.3, 0, 11.2, -18.5), box(L, 11, 0.4, 0, 5.5, -31.4)];
    for (let k = -4; k <= 4; k++) roof.push(box(0.35, 11.2, 0.35, (k * L) / 8.4, 5.6, -30.6));
    put(mergeGeometries(roof), std({ color: '#dfe2e4', roughness: 0.55 }), 'StandRoof');
    put(new THREE.PlaneGeometry(60, 0.8).translate(0, 11.2, -18.33), std({ map: banner('KAWASAKI RACING TEAM', '#54b31a', '#ffffff', 2048, 64), roughness: 0.6 }), 'StandBoard');

    // garages on the right
    const pit = [box(120, 4.2, 9, 0, 2.1, 27), box(120, 3, 7, 0, 5.7, 28), box(124, 0.35, 12, 0, 7.4, 27)];
    put(mergeGeometries(pit), std({ color: '#e3e5e6', roughness: 0.7 }), 'Garages');
    const [dc, dg] = canvas(1024, 64);
    dg.fillStyle = '#d4d7d9';
    dg.fillRect(0, 0, 1024, 64);
    for (let k = 0; k < 16; k++) {
      dg.fillStyle = k % 5 === 2 ? '#1a1c1f' : k % 3 ? '#8c9297' : '#3f9418';
      dg.fillRect(k * 64 + 6, 12, 52, 52);
      for (let y = 18; y < 64; y += 7) {
        dg.fillStyle = 'rgba(0,0,0,.18)';
        dg.fillRect(k * 64 + 6, y, 52, 1.5);
      }
    }
    put(new THREE.PlaneGeometry(120, 4).rotateY(Math.PI).translate(0, 2, 22.45), std({ map: texture(dc), roughness: 0.6 }), 'GarageDoors');
    put(new THREE.PlaneGeometry(118, 1.7).rotateY(Math.PI).translate(0, 5.8, 24.45), std({ color: '#20292f', roughness: 0.12, metalness: 0.4, envMapIntensity: 1.2 }), 'GarageWindows');
  }

  // ---- boards along the barrier, and distance boards before slow corners
  {
    const kinds = [banner('NINJA ZX-6R', '#54b31a', '#ffffff'), banner('KAWASAKI', '#14161a', '#f2f1ec'), banner('636', '#f0efea', '#17191c'), banner('KRT', '#17191c', '#6fce22')];
    const lists = kinds.map(() => []);
    let k = 0;
    for (let i = 30; i < track.n - 40; i += 9) {
      if (Math.abs(track.k[i]) > 1 / 300 && k % 2) {
        k++;
        continue;
      }
      const side = k % 3 === 0 ? 1 : -1;
      if (i < 40 || i > track.n - 45) continue;
      const [x, z] = track.point(i, side * (WALL + 0.5));
      lists[k % 4].push(new THREE.PlaneGeometry(9, 1.12).rotateZ(-side * Math.atan(track.climb[i])).rotateY(track.yaw[i] + (side > 0 ? Math.PI : 0)).translate(x, 1.36 + track.height(i, side * WALL), z));
      k++;
    }
    lists.forEach((l, j) => l.length && add(mergeGeometries(l), std({ map: kinds[j], roughness: 0.65, side: THREE.DoubleSide }), 'Boards' + j));
    for (const d of [150, 100, 50]) {
      const tex = banner(String(d), '#f1f0ea', '#15171a', 256, 192);
      const g = [];
      for (const [a, b] of slow) {
        if (track.lineV[a] - track.lineV[track.at(b)] < 12) continue;
        const i = track.at(b - Math.round(d / track.step));
        for (const s of [-1, 1]) {
          const [x, z] = track.point(i, s * 9.2);
          const y = track.height(i, s * 9.2);
          g.push(new THREE.PlaneGeometry(1.1, 0.8).rotateY(track.yaw[i] - Math.PI / 2).translate(x, y + 1.15, z), new THREE.BoxGeometry(0.06, 0.9, 0.06).translate(x, y + 0.32, z));
        }
      }
      if (g.length) add(mergeGeometries(g), std({ map: tex, roughness: 0.7 }), 'Distance' + d);
    }
  }

  // ---- trees: two crossed cards each, with a soft shadow on the grass
  {
    const card = mergeGeometries([0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(0.75, 1).translate(0, 0.5, 0).rotateY(a)));
    const spots = [];
    const want = small ? 700 : 1500;
    for (let tries = 0; spots.length < want && tries < want * 12; tries++) {
      const x = span(-640, 640);
      const z = span(-260, 860);
      const { y, d } = country(track, x, z);
      if (d < 23 || (d < 40 && rnd() < 0.45)) continue;
      if (Math.abs(x + 60) < 90 && Math.abs(z) < 46) continue; // stand and garages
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
    blob.name = 'TreeShadows';
    blob.frustumCulled = false;
    world.add(blob);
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
  world.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  world.updateMatrixWorld(true);
  return world;
}

export const FOG = { color: HAZE, near: 160, far: 2900 };
