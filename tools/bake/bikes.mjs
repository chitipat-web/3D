// Pictures of the three bikes as they stand in the pit garages, on stands and
// with warmers on their tyres, each from six sides from dead ahead round to
// behind:
//   node tools/bake/bikes.mjs <out folder>
// Writes bikes.bin for pack.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(process.argv[2] || 'bake-out');
fs.mkdirSync(out, { recursive: true });
const SIZE = [256, 170];
const VIEWS = [0, 22, 45, 68, 92, 118]; // degrees from dead ahead
const WIDE = 2.45; // metres across a picture
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const shoot = async (bike) => {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 240 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.addInitScript((id) => {
    localStorage.setItem('zx6r-bike', id);
    localStorage.setItem('zx6r-place', 'studio');
  }, bike);
  await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/(.*)$/, (route) => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'node_modules/three', route.request().url().match(/three@[^/]+\/(.*)$/)[1])) }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 120000 });
  return page.evaluate(async ([VIEWS, [W, H], WIDE]) => {
    const THREE = await import('three');
    const V = window.__viewer;
    V.renderer.setAnimationLoop(null);
    V.openPage('shop');
    await V.studio?.();
    V.lampsOn(Infinity);
    const { kit, renderer, scene } = V;
    const bike = kit.bike;
    bike.position.set(0, 0, 0);
    kit.set(['stands', 'warmers'].filter((id) => kit.items.some((q) => q.id === id)), { color: 'black', wheel: 'stock' });
    kit.lights();
    bike.updateMatrixWorld(true);
    V.floor.visible = false;
    V.garage.group.removeFromParent();
    const K = 3;
    const store = new THREE.WebGLRenderTarget(W * K, H * K, { samples: 4 });
    store.texture.internalFormat = 'RGBA8';
    store.texture.colorSpace = THREE.SRGBColorSpace;
    store.isXRRenderTarget = true;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.needsUpdate = true;
    scene.background = scene.fog = null;
    const camera = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, (WIDE * H) / W - 0.02, -0.02, 0.1, 60);
    const list = [];
    for (const a of VIEWS) {
      const [yaw, up] = [(a * Math.PI) / 180, 0.07];
      camera.position.set(Math.cos(yaw) * Math.cos(up) * 20, Math.sin(up) * 20, Math.sin(yaw) * Math.cos(up) * 20);
      camera.lookAt(0, 0, 0);
      renderer.setRenderTarget(store);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      const px = new Uint8Array(W * K * H * K * 4);
      renderer.readRenderTargetPixels(store, 0, 0, W * K, H * K, px);
      renderer.setRenderTarget(null);
      const p = new Float32Array(W * H * 4);
      for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) {
        const i = ((H * K - 1 - y) * W * K + x) * 4;
        const o = (Math.floor(y / K) * W + Math.floor(x / K)) * 4;
        for (let q = 0; q < 3; q++) p[o + q] += (px[i + q] / 255) ** 2.2; // already less where it covers less
        p[o + 3] += px[i + 3] / 255;
      }
      // past the edges the colour goes on
      const known = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) if (p[i * 4 + 3] > 0.5) { known[i] = 1; for (let q = 0; q < 3; q++) p[i * 4 + q] /= p[i * 4 + 3]; p[i * 4 + 3] /= K * K; } else p[i * 4 + 3] /= K * K;
      for (let pass = 0; pass < 8; pass++) {
        const add = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!known[y * W + x]) {
          const r = [0, 0, 0, 0];
          for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const [X, Y] = [x + u, y + v];
            if (X < 0 || Y < 0 || X >= W || Y >= H || !known[Y * W + X]) continue;
            for (let q = 0; q < 3; q++) r[q] += p[(Y * W + X) * 4 + q];
            r[3]++;
          }
          if (r[3]) add.push([y * W + x, r]);
        }
        for (const [i, r] of add) { known[i] = 1; for (let q = 0; q < 3; q++) p[i * 4 + q] = r[q] / r[3]; }
      }
      const b = new Uint8Array(W * H * 4);
      for (let i = 0; i < b.length; i++) b[i] = Math.min(255, Math.round((i % 4 === 3 ? p[i] : p[i] ** (1 / 2.2)) * 255));
      let s = '';
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
      list.push(btoa(s));
    }
    return list;
  }, [VIEWS, SIZE, WIDE]);
};
const all = await Promise.all(['zx6r', 'r6', 'cbr600rr'].map(shoot));
fs.writeFileSync(path.join(out, 'bikes.bin'), Buffer.concat(all.flat().map((s) => Buffer.from(s, 'base64'))));
await browser.close();
server.close();
