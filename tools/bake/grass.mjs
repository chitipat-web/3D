// Pictures of grass and weeds to stand up beside the road, taken of models
// scanned from the real plants (Poly Haven, CC0):
//   node tools/bake/grass.mjs <folder with the models> <out folder>
// The folder has one of its own for each model: model.gltf and what belongs to
// it, alpha.png (the outlines, which the glTF files leave out) and, for grass
// that has it, dry.jpg. Writes grass.bin for pack.mjs.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [models, out] = [process.argv[2], process.argv[3] || 'bake-out'].map((d) => path.resolve(d));
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>');
  const f = u.startsWith('/three/') ? path.join(root, 'node_modules', u) : path.join(models, u);
  fs.readFile(f, (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(d)));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(e.message));
page.on('console', (m) => console.log(m.text()));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const pictures = await page.evaluate(async () => {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const [W, H] = [512, 256]; // pixels of one picture
  const SS = 4; // rays by which each of them is made, across and down
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0, 0);
  const picture = async (url) => Object.assign(await new THREE.TextureLoader().loadAsync(url), { flipY: false, anisotropy: 8 });
  const plants = {};
  for (const name of ['grass_medium_01', 'grass_medium_02', 'grass_bermuda_01', 'dandelion_01', 'weed_plant_02', 'shrub_04']) {
    const { scene } = await new GLTFLoader().loadAsync(`/${name}/model.gltf`);
    const alphaMap = await picture(`/${name}/alpha.png`);
    const dry = name.startsWith('grass_medium') ? await picture(`/${name}/dry.jpg`) : null;
    if (dry) dry.colorSpace = THREE.SRGBColorSpace;
    const parts = {};
    for (const o of [...scene.children]) {
      const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(o.quaternion));
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      g.translate(-(min.x + max.x) / 2, -Math.max(0, min.y), -(min.z + max.z) / 2);
      parts[o.name.replace(`${name}_`, '').replace('_LOD0', '')] = { g, wide: max.x - min.x, high: max.y - min.y };
    }
    const { map, normalMap } = Object.values(scene.children)[0].material;
    const mat = (m) => {
      const s = new THREE.MeshLambertMaterial({ map: m, alphaMap, normalMap, alphaTest: 0.4, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
      return s;
    };
    plants[name] = { parts, green: mat(map), dry: dry && mat(dry) };
    console.log(name, Object.entries(parts).map(([k, p]) => `${k} ${p.wide.toFixed(2)}x${p.high.toFixed(2)}`).join(', '));
  }
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const span = (a, b) => a + (b - a) * rnd();
  // One picture: a bed of plants, `high` metres of it. sow: how many of which,
  // [model, pieces, how many, size, dry share, how far they spread]
  const shoot = (sow, high, [w, h] = [W, H], round = false) => {
    const wide = (high * w) / h;
    const scene = new THREE.Scene();
    for (const [name, pick, n, size, dry = 0, spread = 0.8, deep = 0.12] of sow) {
      const { parts, green, dry: brown } = plants[name];
      const some = Object.entries(parts).filter(([k]) => new RegExp(pick).test(k));
      for (let i = 0; i < n; i++) {
        const [, p] = some[Math.floor(rnd() * some.length)];
        const x = round ? ((i + rnd()) / n - 0.5) * wide : (rnd() * 0.6 + rnd() * 0.4 - 0.5) * wide * 0.9 * spread;
        const k = size * span(0.8, 1.15) * (round ? 1 : 1 - 0.35 * Math.abs(x / wide) * 2);
        for (const o of round ? [-wide, 0, wide] : [0]) {
          const m = new THREE.Mesh(p.g, brown && rnd() < dry ? brown : green);
          m.position.set(x + o, 0, 0);
          m.scale.setScalar(k);
          m.castShadow = m.receiveShadow = true;
          scene.add(m);
        }
        const [turn, z] = [rnd() * 6.283, span(-deep, deep)];
        for (const m of scene.children.slice(round ? -3 : -1)) { m.rotation.y = turn; m.position.z = z; }
      }
    }
    // light from the whole sky, more of it from above
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a7a, 1.5));
    for (const [x, y, z, e] of [[0.4, 1, 0.7, 1.4], [-0.7, 1, 0.3, 0.9]]) {
      const sun = new THREE.DirectionalLight(0xffffff, e);
      sun.position.set(x * 3, y * 3, z * 3);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -wide * 0.7, right: wide * 0.7, top: wide * 0.6, bottom: -wide * 0.6, near: 0.1, far: 9 });
      sun.shadow.bias = -0.002;
      scene.add(sun);
    }
    const eye = new THREE.OrthographicCamera(-wide / 2, wide / 2, high * 0.985, -high * 0.015, 0.1, 20);
    eye.position.set(0, 0.7, 5);
    eye.lookAt(0, 0, 0);
    renderer.setSize(w * SS, h * SS, false);
    renderer.render(scene, eye);
    const c = new OffscreenCanvas(w * SS, h * SS);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(renderer.domElement, 0, 0);
    const d = g.getImageData(0, 0, w * SS, h * SS).data;
    const px = new Float32Array(w * h * 4);
    for (let y = 0; y < h * SS; y++) for (let x = 0; x < w * SS; x++) {
      const i = (y * w * SS + x) * 4;
      if (d[i + 3] < 128) continue;
      const o = (Math.floor(y / SS) * w + Math.floor(x / SS)) * 4;
      for (let q = 0; q < 3; q++) px[o + q] += (d[i + q] / 255) ** 2.2;
      px[o + 3]++;
    }
    // past the edges the colour goes on, so that nothing dark creeps in
    let mean = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i += 4) for (let q = 0; q < 4; q++) mean[q] += px[i + q];
    mean = mean.map((v) => v / mean[3]);
    const known = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (px[i * 4 + 3]) { known[i] = 1; for (let q = 0; q < 3; q++) px[i * 4 + q] /= px[i * 4 + 3]; px[i * 4 + 3] /= SS * SS; }
    for (let pass = 0; pass < 12; pass++) {
      const add = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (known[y * w + x]) continue;
        const r = [0, 0, 0, 0];
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [X, Y] = [x + a, y + b];
          if (X < 0 || Y < 0 || X >= w || Y >= h || !known[Y * w + X]) continue;
          for (let q = 0; q < 3; q++) r[q] += px[(Y * w + X) * 4 + q];
          r[3]++;
        }
        if (r[3]) add.push([y * w + x, r]);
      }
      for (const [i, r] of add) { known[i] = 1; for (let q = 0; q < 3; q++) px[i * 4 + q] = r[q] / r[3]; }
    }
    for (let i = 0; i < w * h; i++) if (!known[i]) for (let q = 0; q < 3; q++) px[i * 4 + q] = mean[q];
    // the lawn gives the short ones most of their colour
    if (round) for (let i = 0; i < px.length; i += 4) { const v = px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1; for (let q = 0; q < 3; q++) px[i + q] = v + (px[i + q] - v) * 0.3; }
    // all of them as light as one another
    const even = 0.17 / (mean[0] * 0.3 + mean[1] * 0.6 + mean[2] * 0.1);
    for (let i = 0; i < px.length; i++) if (i % 4 < 3) px[i] = Math.min(1, px[i] * even);
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.round((i % 4 === 3 ? px[i] : px[i] ** (1 / 2.2)) * 255));
    let s = '';
    for (let i = 0; i < out.length; i += 32768) s += String.fromCharCode(...out.subarray(i, i + 32768));
    return { w, h, mean, rgba: btoa(s) };
  };
  return [
    shoot([['grass_medium_01', 'large|tall', 90, 1.7, 0.06, 0.95]], 0.5),
    shoot([['grass_medium_02', '.', 80, 1.25, 0, 1], ['grass_medium_01', 'mid', 40, 1.5, 0.05, 1]], 0.5),
    shoot([['grass_medium_01', 'large|tall|mid', 80, 1.75, 0.8, 0.95]], 0.5),
    shoot([['grass_medium_01', 'mid|small', 80, 1.2, 0.05, 1], ['dandelion_01', '.', 14, 1, 0, 0.9]], 0.32),
    shoot([['weed_plant_02', '.', 26, 1.9, 0, 0.9, 0.2], ['grass_medium_02', '.', 34, 0.9, 0.05, 1], ['grass_medium_01', 'mid|small', 40, 1.2, 0.1, 1]], 0.36),
    shoot([['shrub_04', '.', 5, 1.3, 0, 0.7, 0.2], ['grass_medium_01', 'mid|large', 60, 1.3, 0.15, 1]], 0.42),
    shoot([['grass_medium_01', 'tall|large', 50, 1.7, 0.3, 0.7], ['grass_medium_02', '.', 40, 1.35, 0.1, 0.9]], 0.55),
    shoot([['grass_medium_02', '.', 60, 1.0, 0.25, 1], ['weed_plant_02', '.', 9, 1.5, 0, 0.9], ['dandelion_01', '.', 6, 1.2, 0, 0.9]], 0.4),
    // short grass, in a row that goes on for ever
    shoot([['grass_medium_01', 'tiny|small', 60, 0.62, 0.15], ['grass_medium_02', '.', 60, 0.8, 0.25], ['grass_bermuda_01', 'medium|seed|dead', 40, 1.1]], 0.17, [1024, 128], true),
  ];
});
const all = pictures.map(({ w, h, mean, rgba }, i) => { console.log(i, w, h, 'mean', mean.map((v) => v.toFixed(3)).join(' ')); return Buffer.from(rgba, 'base64'); });
fs.writeFileSync(path.join(out, 'grass.bin'), Buffer.concat(all));
await browser.close();
server.close();
