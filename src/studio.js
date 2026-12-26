// Studio lighting: a photographed studio HDRI (with a procedural soft-box
// fallback) for reflections, plus key/fill lights and a shadow-catching floor.
// Shared by the viewer and the headless render tool.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// "Studio Small 08" by Sergej Majboroda, Poly Haven (CC0)
export const STUDIO_HDR = 'assets/studio_small_08_1k.hdr';

// Load the HDRI and turn it into a prefiltered environment map. `source` is a
// URL, or an ArrayBuffer with the .hdr file contents. Resolves null on failure.
// The rest matches the set of the official photos, whose light can be read
// from the paint (radiances relative to the white cyclorama, ~0.7):
//   overhead, depth: a large soft box over the bike, `depth` metres across
//   ground:          the white floor, which lights the faces that lean down
//   cap:             limit for the HDRI's own lamps, which would burn out
export async function loadStudioHDR(renderer, source = STUDIO_HDR, { overhead = 2.6, depth = 7, ground = 1, cap = 4 } = {}) {
  try {
    const loader = new RGBELoader();
    let tex;
    if (source instanceof ArrayBuffer) {
      const data = loader.parse(source);
      tex = new THREE.DataTexture(data.data, data.width, data.height, THREE.RGBAFormat, data.type);
      tex.colorSpace = THREE.LinearSRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.flipY = true;
      tex.needsUpdate = true;
    } else {
      tex = await loader.loadAsync(source);
    }
    neutralise(tex, { cap });
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    let env;
    if (overhead > 0) {
      const s = new THREE.Scene();
      s.background = tex;
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(16, depth),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(overhead, overhead, overhead), side: THREE.DoubleSide })
      );
      card.position.set(0, 4, 0);
      card.rotation.x = Math.PI / 2;
      s.add(card);
      if (ground > 0) s.add(groundCard(ground));
      env = pm.fromScene(s, 0, 0.1, 100).texture;
    } else {
      env = pm.fromEquirectangular(tex).texture;
    }
    pm.dispose();
    tex.dispose();
    return env;
  } catch (e) {
    console.warn('studio HDRI unavailable, using the procedural studio', e);
    return null;
  }
}

// The HDRI's soft boxes are bluish; the press photos were balanced to neutral
// white with warm blacks. Scale the channels to a warm-neutral mean and pull
// the remaining colour towards grey.
function neutralise(tex, { keep = 0.3, white = [1.03, 1, 0.955], cap = Infinity } = {}) {
  const d = tex.image && tex.image.data;
  if (!d) return;
  const half = tex.type === THREE.HalfFloatType;
  const get = half ? THREE.DataUtils.fromHalfFloat : (v) => v;
  const put = half ? THREE.DataUtils.toHalfFloat : (v) => v;
  const mean = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4 * 13) for (let k = 0; k < 3; k++) mean[k] += Math.min(get(d[i + k]), 4);
  const m = (mean[0] + mean[1] + mean[2]) / 3;
  if (!(m > 0)) return;
  const gain = mean.map((v, k) => (m / v) * white[k]);
  for (let i = 0; i < d.length; i += 4) {
    const c = [0, 1, 2].map((k) => get(d[i + k]) * gain[k]);
    const y0 = 0.25 * c[0] + 0.6 * c[1] + 0.15 * c[2];
    const y = Math.min(y0, cap);
    if (y < y0) for (let k = 0; k < 3; k++) c[k] *= y / y0;
    for (let k = 0; k < 3; k++) d[i + k] = put(Math.min(65000, y * white[k] * (1 - keep) + c[k] * keep));
  }
  tex.needsUpdate = true;
}

// The white studio floor as the paint sees it: bright out to the horizon and
// darker right under the bike, where its own shadow falls.
function groundCard(radiance) {
  const g = new THREE.RingGeometry(0.02, 12, 64, 24);
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    const t = Math.min(1, Math.max(0, (r - 0.2) / 0.55));
    const v = radiance * (0.25 + 0.75 * t * t * (3 - 2 * t));
    c.set([v, v * 0.985, v * 0.96], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = -1.1;
  return m;
}

function gradientSphere(top, horizon, bottom) {
  const geo = new THREE.SphereGeometry(30, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      horizon: { value: new THREE.Color(horizon) },
      bottom: { value: new THREE.Color(bottom) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.6)) : mix(horizon, bottom, pow(-h, 0.4));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  return new THREE.Mesh(geo, mat);
}

function softbox(w, h, intensity, color = '#ffffff') {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

export function createEnvironment(renderer, { dark = false } = {}) {
  const env = new THREE.Scene();
  env.add(dark ? gradientSphere('#3a3f46', '#1c1f24', '#0b0c0e') : gradientSphere('#c9d0d8', '#8e959e', '#3b3f45'));
  // overhead strip box, two side boxes and a low rim card
  const top = softbox(8, 2.2, dark ? 5 : 4.2);
  top.position.set(0, 9, 0);
  top.rotation.x = Math.PI / 2;
  env.add(top);
  const left = softbox(6, 3.5, dark ? 2.6 : 2.2);
  left.position.set(-2, 3.5, 8);
  left.lookAt(0, 0.6, 0);
  env.add(left);
  const right = softbox(6, 3.5, dark ? 2.2 : 1.8);
  right.position.set(3, 3.2, -8);
  right.lookAt(0, 0.6, 0);
  env.add(right);
  const front = softbox(3, 4, dark ? 1.8 : 1.5, '#f4f7ff');
  front.position.set(9, 3, 1);
  front.lookAt(0, 0.6, 0);
  env.add(front);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.035).texture;
  pm.dispose();
  return tex;
}

export function addStudioLights(scene, { dark = false, shadowSize = 2048 } = {}) {
  const key = new THREE.DirectionalLight(0xffffff, dark ? 2.0 : 2.4);
  key.position.set(2.2, 5.5, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 14 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 4;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xfff4e8, dark ? 0.5 : 0.7);
  fill.position.set(-3, 2.2, -2.5);
  scene.add(fill);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, dark ? 0.25 : 0.35);
  scene.add(hemi);
  return { key, fill, hemi };
}

// Soft contact shadow under the bike, as in the press photos: dark and tight
// where the tyres touch, wide and pale along the body between them.
function contactShadow(car = false) {
  if (typeof document === 'undefined') return null;
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // plane covers x -1.7..1.7, z -0.85..0.85, or for the car twice that
  const size = car ? 6.8 : 3.4;
  const blob = (x, z, rx, rz, a, core = 0) => {
    g.save();
    g.translate((x / size + 0.5) * W, (z / size + 0.25) * 2 * H);
    g.scale((rx / size) * W, ((rz * 2) / size) * H);
    const r = g.createRadialGradient(0, 0, core, 0, 0, 1);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      r.addColorStop(t, `rgba(20,16,13,${a * (1 - t * t * (3 - 2 * t))})`);
    }
    g.fillStyle = r;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  if (car) {
    blob(-0.2, 0, 3.1, 1.35, 0.34);
    blob(-0.55, 0, 1.9, 1, 0.72, 0.35);
    blob(-0.5, 0, 1.5, 0.75, 0.6, 0.3);
    blob(0.9, 0, 1.1, 0.42, 0.5);
    blob(2.5, 0, 0.62, 1.12, 0.42);
    for (const x of [1.7, -1.7]) for (const z of [x > 0 ? 0.81 : 0.7625, x > 0 ? -0.81 : -0.7625]) {
      blob(x, z, 0.52, 0.36, 0.42);
      blob(x, z, 0.24, x > 0 ? 0.2 : 0.25, 0.85, 0.35);
    }
  } else {
    blob(0, 0, 1.35, 0.52, 0.34);
    blob(0.05, 0, 0.85, 0.3, 0.3);
    for (const x of [0.7, -0.7]) {
      blob(x, 0, 0.42, 0.2, 0.42);
      blob(x, 0, 0.17, 0.085, 0.8, 0.25);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.z = 0.0012;
  m.renderOrder = -1;
  m.name = 'ContactShadow';
  return m;
}

// the same shade for one of the car's size, or for a bike again
export const shadeOf = (() => {
  const made = {};
  return (car) => (made[car ? 'car' : 'bike'] ??= contactShadow(car));
})();

export function createFloor(color) {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'Floor';
  const cs = shadeOf(false);
  if (cs) floor.add(cs);
  return floor;
}
