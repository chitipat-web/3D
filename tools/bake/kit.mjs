// A picture of each accessory by itself, for the page's accessories menu:
//   node tools/bake/kit.mjs [bike] [item,item...]
// Opens the page, fits one piece at a time and draws only that, from the side the
// page looks at it from. What sits far apart on the bike is put side by side, and
// of a left and a right one that are alike only one is drawn. Written into
// src/baked/kit-<bike>.js; SHEET=<folder> also writes a sheet with all of them.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [bike = 'zx6r', some = ''] = process.argv.slice(2);
export const SIZE = [360, 224];
// What the rules below do not get right. dir: seen from there; both: left and
// right; only: these meshes; see: the bike itself, from there; tip: turned in the
// picture (degrees)
const OWN = {
  tail: { see: bike !== 'zx6r' && [[-0.75, 0.3, 0.75], [-0.62, 0.86, 0], 1.25] },
  smoketail: { see: [[-1, 0.3, 0.42], [-0.76, 0.93, 0], 0.62] },
  yellow: { see: [[1, 0.1, 0.45], [0.7, 0.82, 0], 1.0] },
  glow: { see: [[0.35, 0.14, 1], [0, 0.42, 0], 2.7] },
  wings: { both: true }, levers: { both: true }, grips: { both: true }, hotgrips: { both: true }, clipons: { both: true }, raceswitch: { both: true },
  cooling: { also: ['RadiatorCore'], dir: [-0.8, 0.35, 0.75], apart: false },
  insert: { only: ['Insert', 'InsertBolt', 'InsertBore', 'InsertDark'], dir: [-0.75, 0.45, 0.75] },
  pads: { only: ['TankPad', 'KneePadRight'] }, lines: { tip: 62 }, fork: { tip: 58 },
};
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
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('[page]', m.text()));
await page.addInitScript((id) => {
  localStorage.setItem('zx6r-bike', id);
  localStorage.setItem('zx6r-place', 'studio');
}, bike);
await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/(.*)$/, (route) => {
  const f = path.join(root, 'node_modules/three', route.request().url().match(/three@[^/]+\/(.*)$/)[1]);
  route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f) });
});
await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: 'text/css', body: '' }));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 120000 });

const out = await page.evaluate(async ([own, only, [W, H]]) => {
  const THREE = await import('three');
  const { SETS } = await import('./src/accessories.js');
  const V = window.__viewer;
  V.renderer.setAnimationLoop(null);
  V.openPage('shop');
  await V.studio?.();
  V.lampsOn(Infinity);
  V.showNooks(0);
  const { kit, renderer, scene } = V;
  const bike = kit.bike;
  bike.position.set(0, 0, 0);
  // a scene of its own: the studio's light, no floor
  const set = new THREE.Scene();
  set.environment = scene.environment;
  set.environmentIntensity = 1.15;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  const back = new THREE.DirectionalLight(0xdfeaff, 1.4);
  set.add(sun, back);
  const K = 3;
  const store = new THREE.WebGLRenderTarget(W * K, H * K, { samples: 4 });
  store.texture.internalFormat = 'RGBA8';
  store.texture.colorSpace = THREE.SRGBColorSpace;
  store.isXRRenderTarget = true;
  const camera = new THREE.PerspectiveCamera(16, W / H, 0.05, 60);
  const pictures = {};

  // everything of these meshes in loose triangles, where it stands: one piece
  // for each material
  const loose = (meshes) => meshes.map((o) => {
    o.updateWorldMatrix(true, false);
    const flat = o.geometry.index ? o.geometry.toNonIndexed() : new THREE.BufferGeometry().copy(o.geometry);
    flat.morphAttributes = {};
    const list = [];
    const n = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      const g = n > 1 || o.isInstancedMesh ? new THREE.BufferGeometry().copy(flat) : flat;
      const m = o.matrixWorld.clone();
      if (o.isInstancedMesh) {
        const q = new THREE.Matrix4();
        o.getMatrixAt(i, q);
        m.multiply(q);
      }
      g.applyMatrix4(m);
      list.push(g);
    }
    return { name: o.name, material: o.material, list };
  });
  // which triangles hang together, or nearly
  const CELL = 0.035;
  function lumps(parts) {
    const cells = new Map();
    const boss = [];
    const root = (i) => {
      while (boss[i] !== i) i = boss[i] = boss[boss[i]];
      return i;
    };
    const p = new THREE.Vector3();
    const tris = [];
    parts.forEach((part, k) => part.list.forEach((g, q) => {
      const a = g.attributes.position;
      for (let t = 0; t < a.count; t += 3) {
        let id = -1;
        for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) {
          p.set(0, 0, 0);
          [x, y, z].forEach((s, j) => {
            p.x += a.getX(t + j) * s;
            p.y += a.getY(t + j) * s;
            p.z += a.getZ(t + j) * s;
          });
          const key = [p.x, p.y, p.z].map((v) => Math.floor(v / CELL)).join();
          let c = cells.get(key);
          if (c === undefined) {
            c = boss.length;
            boss.push(c);
            cells.set(key, c);
          }
          if (id < 0) id = c;
          else boss[root(c)] = root(id);
        }
        tris.push([k, q, t, id]);
      }
    }));
    for (const [key, c] of cells) {
      const [x, y, z] = key.split(',').map(Number);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) {
        const d = cells.get([x + i, y + j, z + l].join());
        if (d !== undefined) boss[root(d)] = root(c);
      }
    }
    const by = new Map();
    for (const [k, q, t, id] of tris) {
      const r = root(id);
      if (!by.has(r)) by.set(r, { tris: [], box: new THREE.Box3() });
      const L = by.get(r);
      L.tris.push([k, q, t]);
      const a = parts[k].list[q].attributes.position;
      for (let j = 0; j < 3; j++) L.box.expandByPoint(p.fromBufferAttribute(a, t + j));
    }
    return [...by.values()].map((L) => ({ ...L, size: L.box.getSize(new THREE.Vector3()), mid: L.box.getCenter(new THREE.Vector3()) }));
  }

  function shoot(name, meshes, dir, { both = false, tip = 0, apart = true } = {}) {
    const parts = loose(meshes);
    const d = new THREE.Vector3(...dir).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(d).normalize();
    const up = d.clone().cross(right);
    if (tip) {
      right.applyAxisAngle(d, (-tip * Math.PI) / 180);
      up.applyAxisAngle(d, (-tip * Math.PI) / 180);
    }
    let list = apart ? lumps(parts) : [{ tris: parts.flatMap((q, k) => q.list.flatMap((g, i) => Array.from({ length: g.attributes.position.count / 3 }, (_, t) => [k, i, t * 3]))) }];
    const p = new THREE.Vector3();
    for (const L of list) {
      L.on = new THREE.Box3(); // across, up, and towards the camera
      for (const [k, i, t] of L.tris) for (let j = 0; j < 3; j++) {
        p.fromBufferAttribute(parts[k].list[i].attributes.position, t + j);
        L.on.expandByPoint(new THREE.Vector3(p.dot(right), p.dot(up), p.dot(d)));
      }
      const s = L.on.getSize(new THREE.Vector3());
      L.area = s.x * s.y;
    }
    list.sort((a, b) => b.area - a.area);
    if (list.length > 1) {
      // the other side's twin
      if (!both) list = list.filter((L, i) => !list.some((M, j) => j !== i && Math.abs(L.mid.z + M.mid.z) < 0.03 && Math.abs(L.mid.z) > 0.03 && Math.abs(L.mid.x - M.mid.x) < 0.06 && Math.abs(L.mid.y - M.mid.y) < 0.06 && L.size.distanceTo(M.size) < 0.05 && L.on.getCenter(new THREE.Vector3()).z < M.on.getCenter(new THREE.Vector3()).z));
      const thin = (L) => { const q = L.on.getSize(new THREE.Vector3()); return Math.min(q.x, q.y) < 0.05 * Math.max(q.x, q.y); };
      list = list.filter((L, i) => !i || (L.area > list[0].area * 0.05 && !thin(L))).slice(0, 6);
      // what overlaps in the picture stays as it is
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < list.length && !again; i++) for (let j = i + 1; j < list.length && !again; j++) {
          const [a, b] = [list[i].on, list[j].on];
          const gap = Math.max(a.min.x - b.max.x, b.min.x - a.max.x, 0) + Math.max(a.min.y - b.max.y, b.min.y - a.max.y, 0);
          if (gap > 0.1 * Math.sqrt(list[0].area)) continue;
          a.union(b);
          list[i].tris.push(...list[j].tris);
          list.splice(j, 1);
          again = true;
        }
      }
      list.sort((a, b) => a.on.min.x - b.on.min.x);
    }
    // side by side, middles level
    const height = Math.max(...list.map((L) => L.on.max.y - L.on.min.y));
    const total = list.reduce((s, L) => s + L.on.max.x - L.on.min.x, 0);
    let x = 0;
    const group = new THREE.Group();
    const frame = new THREE.Box3();
    for (const L of list) {
      const move = right.clone().multiplyScalar(x - L.on.min.x).addScaledVector(up, -(L.on.min.y + L.on.max.y) / 2).addScaledVector(d, -(L.on.min.z + L.on.max.z) / 2);
      const heap = new Map();
      for (const [k, i, t] of L.tris) {
        const key = `${k} ${i}`;
        if (!heap.has(key)) heap.set(key, []);
        heap.get(key).push(t);
      }
      for (const [key, ts] of heap) {
        const [k, i] = key.split(' ').map(Number);
        const from = parts[k].list[i];
        const g = new THREE.BufferGeometry();
        for (const [n, a] of Object.entries(from.attributes)) {
          if (!a.array || a.isInterleavedBufferAttribute) continue;
          const s = a.itemSize;
          const to = new a.array.constructor(ts.length * 3 * s);
          ts.forEach((t, q) => to.set(a.array.subarray(t * s, (t + 3) * s), q * 3 * s));
          g.setAttribute(n, new THREE.BufferAttribute(to, s, a.normalized));
        }
        const m = new THREE.Mesh(g, parts[k].material);
        m.position.copy(move);
        m.renderOrder = parts[k].material.transparent ? 2 : 0;
        group.add(m);
      }
      const w = L.on.max.x - L.on.min.x;
      const [h, z] = [(L.on.max.y - L.on.min.y) / 2, (L.on.max.z - L.on.min.z) / 2];
      frame.expandByPoint(p.set(x, -h, -z)).expandByPoint(p.set(x + w, h, z));
      x += w + Math.max(total, height) * 0.05;
    }
    set.add(group);
    const [w, h, z] = frame.getSize(new THREE.Vector3()).toArray();
    const mid = frame.getCenter(new THREE.Vector3());
    const t = Math.tan((camera.fov * Math.PI) / 360) * 0.94;
    const far = Math.max(h / 2 / t, w / 2 / t / camera.aspect) + z / 2;
    const at = right.clone().multiplyScalar(mid.x).addScaledVector(up, mid.y).addScaledVector(d, mid.z);
    camera.position.copy(at).addScaledVector(d, far);
    camera.up.copy(up);
    camera.near = Math.max(0.02, far - z * 2 - 1);
    camera.updateProjectionMatrix();
    camera.lookAt(at);
    sun.position.copy(at).addScaledVector(d, 1.2).addScaledVector(up, 1.6).addScaledVector(right, -1.1);
    back.position.copy(at).addScaledVector(d, -0.8).addScaledVector(up, 0.7).addScaledVector(right, 1.6);
    for (const l of [sun, back]) {
      l.target.position.copy(at);
      l.target.updateMatrixWorld();
    }
    shot(name, set);
    group.removeFromParent();
    group.traverse((o) => o.geometry?.dispose());
    return `${list.length} ${(w * 100).toFixed(0)}x${(h * 100).toFixed(0)} cm`;
  }
  const canvas = new OffscreenCanvas(W * K, H * K);
  const small = new OffscreenCanvas(W, H);
  function shot(name, what) {
    renderer.shadowMap.autoUpdate = what === scene;
    renderer.shadowMap.needsUpdate = what === scene;
    renderer.setRenderTarget(store);
    renderer.setClearColor(0, 0);
    renderer.clear();
    const bg = what.background;
    what.background = null;
    renderer.render(what, camera);
    what.background = bg;
    const px = new Uint8Array(W * K * H * K * 4);
    renderer.readRenderTargetPixels(store, 0, 0, W * K, H * K, px);
    renderer.setRenderTarget(null);
    const g = canvas.getContext('2d');
    const im = g.createImageData(W * K, H * K);
    for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) {
      const [i, o] = [(y * W * K + x) * 4, ((H * K - 1 - y) * W * K + x) * 4];
      const a = px[i + 3];
      for (let q = 0; q < 3; q++) im.data[o + q] = a ? Math.min(255, (px[i + q] * 255) / a) : 0;
      im.data[o + 3] = a;
    }
    g.putImageData(im, 0, 0);
    const s = small.getContext('2d');
    s.clearRect(0, 0, W, H);
    s.imageSmoothingQuality = 'high';
    s.drawImage(canvas, 0, 0, W, H);
    pictures[name] = small.convertToBlob({ type: 'image/webp', quality: 0.82 }).then(async (b) => {
      const u = new Uint8Array(await b.arrayBuffer());
      let t = '';
      for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192));
      return btoa(t);
    });
  }

  const told = [];
  const want = (id) => !only.length || only.includes(id);
  for (const item of kit.items) {
    if (!want(item.id)) continue;
    const o = own[item.id] || {};
    kit.set([...(item.needs ? ['exhaust'] : []), item.id], { color: 'gold', wheel: 'stock' });
    kit.lights();
    bike.updateMatrixWorld(true);
    let meshes = (kit.parts.get(item.id) || []).filter((m) => m.visible);
    bike.traverse((m) => m.isMesh && m.userData.own && !meshes.includes(m) && meshes.push(m));
    if (item.id === 'chain') bike.traverse((m) => m.isMesh && [kit.M.chain, kit.M.sprocket].includes(m.material) && meshes.push(m));
    if (o.also) bike.traverse((m) => o.also.includes(m.name) && meshes.push(m));
    if (o.only) meshes = meshes.filter((m) => o.only.includes(m.name));
    if (o.see || !meshes.length) {
      // the bike there, as it looks with it
      const all = [];
      bike.traverseVisible((m) => m.isMesh && all.push(m));
      const [d, t, dist] = o.see || item.see;
      camera.position.set(...t).addScaledVector(new THREE.Vector3(...d).normalize(), (dist * Math.tan((30 * Math.PI) / 360)) / Math.tan((camera.fov * Math.PI) / 360));
      camera.up.set(0, 1, 0);
      camera.near = 0.5;
      camera.updateProjectionMatrix();
      camera.lookAt(...t);
      V.floor.visible = false;
      const g = V.garage.group.parent;
      V.garage.group.removeFromParent();
      shot(item.id, scene);
      g?.add(V.garage.group);
      told.push(`${item.id}: on the bike`);
    } else told.push(`${item.id}: ${shoot(item.id, meshes, o.dir || item.see[0], o)}`);
    await pictures[item.id];
  }
  // the ready-made sets, on the bike
  for (const [id, s] of [...Object.entries(SETS), ['none', { on: [], wheel: 'stock' }]]) {
    if (!want('set-' + id)) continue;
    kit.set(s.on.filter((q) => q !== 'stands' && q !== 'warmers'), { color: s.color, wheel: s.wheel });
    kit.lights();
    bike.updateMatrixWorld(true);
    const meshes = [];
    bike.traverseVisible((m) => m.isMesh && meshes.push(m));
    told.push(`set-${id}: ${shoot('set-' + id, meshes, [0.62, 0.16, 1], { apart: false })}`);
    await pictures['set-' + id];
  }
  const done = {};
  for (const [k, v] of Object.entries(pictures)) done[k] = await v;
  return { done, told };
}, [OWN, some ? some.split(',') : [], SIZE]);
console.log(out.told.join('\n'));
const file = path.join(root, `src/baked/kit-${bike}.js`);
let all = out.done;
if (some && fs.existsSync(file)) all = { ...(await import(file)).default, ...all };
fs.writeFileSync(file, `// The accessories one by one, and the bike in each set.\n// Made by tools/bake/kit.mjs; do not edit.\nexport default ${JSON.stringify(all, null, 1).replace(/"(\w+)":/g, '$1:')};\n`);
console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024), 'KB');
if (process.env.SHEET) {
  const names = Object.keys(some ? out.done : all);
  await page.setViewportSize({ width: 6 * 188, height: Math.ceil(names.length / 6) * 140 });
  await page.setContent(`<body style="margin:0;background:#111;display:flex;flex-wrap:wrap;gap:8px;font:11px sans-serif;color:#ccc">${names.map((n) => `<div style="width:180px"><img width=180 height=112 style="background:radial-gradient(circle at 50% 42%,#aeb6bb,#596267);border-radius:8px;display:block" src="data:image/webp;base64,${all[n]}">${n}</div>`).join('')}</body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(process.env.SHEET, `kit-${bike}.png`) });
}
await browser.close();
server.close();
