// Written by tools/build-sw.mjs: change it there.
const FILES = {
 "assets/fonts/kanit-800-italic-latin.woff2": "420cf2d9c89b5cb5abee",
 "assets/fonts/kanit-900-italic-latin.woff2": "d76adbc2824d17e1aa5a",
 "assets/fonts/kaushan-script-latin.woff2": "addcc80ddcc170ff8c97",
 "assets/studio_small_08_1k.hdr": "f6a989f89432eb4eee31",
 "icons/apple-touch-icon.png": "73d55ac05a2ab410f16f",
 "icons/favicon-48.png": "ab0629d80bda3fb1dba1",
 "icons/icon-192.png": "a2554f713d116ab32a15",
 "icons/icon-512.png": "d159b449cfd500f686e1",
 "icons/maskable-512.png": "d3fc78676758bced7b13",
 "index.html": "e6245c59466a34d6abc7",
 "manifest.webmanifest": "592586d090b65bafa5a6",
 "server/src/room.js": "bcbf5ef793e7401d258f",
 "src/accessories.js": "86fd15c3ab2bc0cde0bc",
 "src/accessory-chassis.js": "36bbe9ae10735f460a31",
 "src/accessory-fittings.js": "b87fa7fca5632b557e8c",
 "src/accessory-parts.js": "debd595b32cbde6779ed",
 "src/app.js": "9ac6bc7be3879dcd3d4a",
 "src/baked/sky.js": "c89fdfef8d0bc0390b9e",
 "src/baked/trees.js": "0d584b43b21e4f17a69e",
 "src/beat.js": "e9c0e79324b932876e09",
 "src/body.js": "d6a813ea6c3c23e617cd",
 "src/bots.js": "f042f6d6d3f4b0f09157",
 "src/brakes.js": "9482e81a6bde82ef82bd",
 "src/cage.js": "ae6ab7783a948836da76",
 "src/castings.js": "8e27eeaa53e1f56d5b61",
 "src/chassis.js": "605ac656e1d23c985d03",
 "src/clip-panel.js": "aa8e0544022c48592eea",
 "src/clip.js": "3f15504e13448162012f",
 "src/cockpit.js": "d10c56ebec6e771cc7dd",
 "src/controls.js": "5615c1694d80156f4ccb",
 "src/cowl.js": "41f0cd65139133929747",
 "src/crowd.js": "a6542e3980ef74d6a90d",
 "src/engine-dsp.js": "f007a2b4aa7f9e76bc26",
 "src/engine-left.js": "e58a7451090f337bc020",
 "src/engine-rev.js": "79bd9bcdde3fd610e284",
 "src/engine-sound.js": "f65d805bb5c79b823fc6",
 "src/engine.js": "7fa24d0003390469d5cd",
 "src/fender.js": "21bb89235fb95bc33b5f",
 "src/fonts.js": "55f2c8b6325770dfa260",
 "src/frame.js": "7c1b9b658d9e4d38bb2c",
 "src/garage.js": "7f4f1020d0b19b96bcd8",
 "src/gauge.js": "fa46c0fd1205ce9dad64",
 "src/geom.js": "cf9f8e3da04d0317eb1f",
 "src/ghost-path.js": "2860706fa9d99ad19de5",
 "src/ghost.js": "4473b58b3fcfbe1fa293",
 "src/grid.js": "5b6e784d74a162eea08b",
 "src/home.js": "65d47994c67e0451dd0d",
 "src/layout.js": "0ebddb9b7112514d0b75",
 "src/livery-new.js": "f1bbbd3503429c9b51a9",
 "src/livery.js": "7570895b27951ef7568b",
 "src/lost.js": "be21a7b93c003e0d121f",
 "src/materials.js": "befd1e3344ff84b82c00",
 "src/mp4.js": "e37633cde63713ea05bc",
 "src/net-move.js": "11121cd2979fbaf91a7c",
 "src/net.js": "900f657949e57b979556",
 "src/nooks.js": "b05dc84d1af35a8ad1d1",
 "src/online.js": "f9863b95dc53fe39036c",
 "src/panel.js": "f303d5934df0024f3032",
 "src/points.js": "c7340fa52fbc9d53b2a9",
 "src/race.js": "b470fe2145f52fb21db5",
 "src/rear.js": "0c71ac61dbc0c819708a",
 "src/replay-bar.js": "b6e82e092d160b63f423",
 "src/replay.js": "39769a577a9f6a7ddfcf",
 "src/ride-air.js": "8facb07f97e28b998f94",
 "src/ride-baked.js": "21eb78089a9208583287",
 "src/ride-courses.js": "4167d12ddc1ad64a2675",
 "src/ride-effects.js": "fcf510417affa29b0841",
 "src/ride-ground.js": "ccf65d1ca1d42c48cc73",
 "src/ride-light.js": "0f5422b0c7c7f706eec3",
 "src/ride-mesh.js": "684e60d9fb484cd57252",
 "src/ride-pace.js": "f59931bfcdf39a7aa474",
 "src/ride-physics.js": "4db2defd31780a63f35d",
 "src/ride-real.js": "ca108409af10604c5f9f",
 "src/ride-shade.js": "56117faf438b68bad7b3",
 "src/ride-textures.js": "97b1e421c8454023d518",
 "src/ride-trackside.js": "5397a81912c76e3bdbc1",
 "src/ride-trees.js": "5d010fe7992e7392db97",
 "src/ride-world.js": "6ccc6ad382bce7b05b47",
 "src/ride.js": "3e64830fe2e68abcec65",
 "src/rider-fall.js": "5b237b2f63943c7540e0",
 "src/rider-pose.js": "53211a847186ff1e71ea",
 "src/rider.js": "663415edcb50c4f0d22f",
 "src/rival.js": "abb0eb66f2c0ac78bfb9",
 "src/sdf.js": "8878df38407533089ce1",
 "src/signal.js": "1cfda42d06a791ab0687",
 "src/silencer.js": "bf6d1d8c12a56c64bfec",
 "src/solo.js": "f280a81de159796f68ca",
 "src/studio.js": "b8a1ca340428287a3119",
 "src/track-map.js": "06bed752625b4d1347cb",
 "src/tuning.js": "49e0edad4a5aa153672a",
 "src/vendor/delaunator.js": "3a62f99c9e16d89b636a",
 "src/vendor/meshopt_simplifier.js": "3f0c76f50b2ca7227106",
 "src/viewer.js": "0999f743f883642c04c2",
 "src/zx6r.js": "f06d47c0e27bdc71ea11"
};
const CDN = [
 "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/renderers/CSS2DRenderer.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/exporters/GLTFExporter.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/CopyShader.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/Pass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/ShaderPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/MaskPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/GTAOShader.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/PoissonDenoiseShader.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/math/SimplexNoise.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/GTAOPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/LuminosityHighPassShader.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/OutputShader.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/OutputPass.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/geometries/DecalGeometry.js",
 "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js"
];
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

const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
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
