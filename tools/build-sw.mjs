// Writes sw.js, the service worker that keeps the page on the device: the list
// of files with their fingerprints, and what to do with them. Run it after any
// change to the page, or phones keep the old version.
//   node tools/build-sw.mjs          writes sw.js
//   node tools/build-sw.mjs --check  only says whether it is up to date
//   node tools/build-sw.mjs <dir>    for a copy of the page somewhere else
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || home); // or a copy of the page
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const three = html.match(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@([\d.]+)\//);
const { version } = JSON.parse(fs.readFileSync(path.join(home, 'node_modules/three/package.json'), 'utf8'));
if (!three || three[1] !== version) throw new Error(`index.html loads three ${three?.[1]}, node_modules has ${version}`);

// every module the page really loads, our own and those of three.js
const { metafile } = await build({ entryPoints: [path.join(root, 'src/viewer.js')], bundle: true, format: 'esm', write: false, metafile: true, absWorkingDir: root, logLevel: 'error', alias: { 'three/addons': path.join(home, 'node_modules/three/examples/jsm'), three: path.join(home, 'node_modules/three') } });
const inputs = Object.keys(metafile.inputs).map((f) => f.replace(/^.*node_modules\/three\//, 'node_modules/three/'));
// (the rules of a race are the server's: the page runs them itself when riding alone)
const ours = (f) => f.startsWith('src/') || f === 'server/src/room.js';
const own = inputs.filter(ours);
const cdn = inputs.filter((f) => f.startsWith('node_modules/three/')).map((f) => three[0] + f.slice('node_modules/three/'.length));
const odd = inputs.filter((f) => !ours(f) && !f.startsWith('node_modules/three/'));
if (odd.length) throw new Error('loaded from an unexpected place: ' + odd);
const list = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const files = ['index.html', 'manifest.webmanifest', ...own, ...list('assets').filter((f) => /\.(hdr|woff2)$/.test(f)), ...list('icons')].sort();
const print = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 20);
const table = Object.fromEntries(files.map((f) => [f, print(f)]));

const text = `// Written by tools/build-sw.mjs: change it there.
const FILES = ${JSON.stringify(table, null, 1)};
const CDN = ${JSON.stringify(cdn, null, 1)};
const STORE = 'zx6r-files';
const FONTS = 'zx6r-fonts';
const here = (f) => new URL(f, self.registration.scope).href;
const key = (f) => here(f) + '?print=' + FILES[f];

// A file counts only when its fingerprint is right: just after an update the
// host can still hand out an old one for a while.
async function keep(store, f) {
  if (await store.match(key(f))) return;
  const res = await fetch(here(f), { cache: 'no-cache' });
  if (!res.ok) throw new Error(f + ' ' + res.status);
  const body = await res.arrayBuffer();
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!sum.startsWith(FILES[f])) throw new Error(f + ' is not the new one yet');
  await store.put(key(f), new Response(body, { headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream' } }));
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const store = await caches.open(STORE);
  const jobs = [
    ...Object.keys(FILES).map((f) => () => keep(store, f)),
    ...CDN.map((u) => async () => {
      if (await store.match(u)) return;
      const res = await fetch(u);
      if (!res.ok) throw new Error(u + ' ' + res.status);
      await store.put(u, res);
    }),
  ];
  // a few at a time, so that the page itself loads first
  await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await jobs.shift()(); }));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const store = await caches.open(STORE);
  const now = new Set([...Object.keys(FILES).map(key), ...CDN]);
  for (const r of await store.keys()) if (!now.has(r.url)) await store.delete(r);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data === 'change') e.waitUntil(self.skipWaiting());
  else if (Array.isArray(e.data?.keep)) e.waitUntil(caches.open(FONTS).then((c) => Promise.all(e.data.keep.filter((u) => typeof u === 'string' && FONT.test(u)).map(async (u) => (await c.match(u)) || c.add(u).catch(() => {})))));
});

const FONT = /^https:\\/\\/fonts\\.(googleapis|gstatic)\\.com\\//;
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  const plain = url.origin + url.pathname;
  if (FONT.test(request.url)) {
    e.respondWith(caches.open(FONTS).then(async (c) => {
      const had = await c.match(request.url);
      if (had) return had;
      const res = await fetch(request);
      if (res.ok) c.put(request.url, res.clone());
      return res;
    }));
    return;
  }
  const { scope } = self.registration;
  let f = plain.startsWith(scope) ? decodeURI(plain.slice(scope.length)) : null;
  if (f === '') f = 'index.html';
  const at = f !== null && Object.hasOwn(FILES, f) ? key(f) : CDN.includes(request.url) ? request.url : null;
  if (at) e.respondWith(caches.open(STORE).then((c) => c.match(at)).then((r) => r || fetch(request)));
});
`;
const out = path.join(root, 'sw.js');
if (process.argv.includes('--check')) {
  const good = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text;
  console.log(good ? 'ok   sw.js is up to date' : 'BAD  sw.js is out of date: run node tools/build-sw.mjs');
  process.exit(good ? 0 : 1);
}
fs.writeFileSync(out, text);
const size = files.reduce((s, f) => s + fs.statSync(path.join(root, f)).size, 0) + inputs.filter((f) => f.startsWith('node_modules')).reduce((s, f) => s + fs.statSync(path.join(home, f)).size, 0);
console.log(`wrote sw.js: ${files.length} files of our own, ${cdn.length} of three.js, ${(size / 1024 / 1024).toFixed(1)} MB before compression`);
