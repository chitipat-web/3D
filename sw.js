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
 "index.html": "e8e7ed73fd171b3c6a19",
 "manifest.webmanifest": "f1258e452afbcab0dc6c",
 "server/src/room.js": "69555a95a2db5305d603",
 "src/accessories.js": "88d31ff8646553bf61ce",
 "src/accessory-chassis.js": "1e84e656a2be685840d1",
 "src/accessory-extras.js": "8141b427e15176db1cca",
 "src/accessory-fittings.js": "69c20230998ab4a4cdd9",
 "src/accessory-items.js": "798cdc4a67c83d0d480c",
 "src/accessory-others.js": "d570cdd330d82173cb32",
 "src/accessory-parts.js": "9a54614e762e4ebd8412",
 "src/app.js": "9ac6bc7be3879dcd3d4a",
 "src/around.js": "f42d244437f859aa9ede",
 "src/baked/bikes.js": "92da1b0697e54dc0d0bb",
 "src/baked/grass.js": "e02e15614b9bd371589c",
 "src/baked/kit-cbr600rr.js": "20409a4b086cf539dbf9",
 "src/baked/kit-r6.js": "2c62f20e84fcd54cdb0b",
 "src/baked/kit-zx6r.js": "b288cf595f7ddbcdfc67",
 "src/baked/people.js": "0441d5ccba0eec12d18a",
 "src/baked/scan-grass.js": "b37e7e3b28f1e6c04616",
 "src/baked/scan-gravel.js": "ef58dbe4cc0728989579",
 "src/baked/scan-paint.js": "8db74740a749c6160ddc",
 "src/baked/scan-tar.js": "97dbf74517f2c7a1484b",
 "src/baked/scan-wall.js": "be24b16c511f1f741b59",
 "src/baked/sky-cloudy.js": "6f9b818d8036c6d73e98",
 "src/baked/sky-day.js": "63235e0216927f3f14e3",
 "src/baked/sky-evening.js": "0ab5c3da309a62585de6",
 "src/baked/sky-morning.js": "d7be48975502c387315b",
 "src/baked/sky.js": "c89fdfef8d0bc0390b9e",
 "src/baked/trees.js": "0d584b43b21e4f17a69e",
 "src/baked/trees3.js": "ef16504a9881346de76f",
 "src/beat.js": "d1f7894d3fc81b86b26c",
 "src/bike-pages.js": "f25d2043b2c2f56af9ce",
 "src/bike-sounds.js": "2824c0fb03b71a7f7d58",
 "src/bikes.js": "324132aee90d9a313f1d",
 "src/body.js": "d6a813ea6c3c23e617cd",
 "src/bots.js": "50cd4d3282f154ff0f1a",
 "src/brakes.js": "9482e81a6bde82ef82bd",
 "src/cage.js": "c37510756d7b90e386ed",
 "src/castings.js": "8e27eeaa53e1f56d5b61",
 "src/cbr-body.js": "fd8d43a8a02d6d73e65c",
 "src/cbr-cockpit.js": "ee84d55b2a63f3f7b3e9",
 "src/cbr-details.js": "ec7bb3ae69827656550c",
 "src/cbr-marks.js": "9f5522235d385e21149c",
 "src/cbr-mech.js": "31a8cde8d814fefec0fc",
 "src/cbr-nose.js": "6525a13b69e5455f37e7",
 "src/cbr-paint.js": "b75d97a117b76efcc4ef",
 "src/cbr-points.js": "5422b2922e1c2e07e0d1",
 "src/cbr-rear.js": "68089452eb8d675fa055",
 "src/cbr-shapes.js": "d50e405432f36124c8d6",
 "src/cbr.js": "675718609b386799db54",
 "src/chassis.js": "ec76435a21349d4d7392",
 "src/clip-panel.js": "aa8e0544022c48592eea",
 "src/clip.js": "4929b04e5896c551820e",
 "src/cockpit.js": "2614204e17be4a7db494",
 "src/controls.js": "8e018743d173d7b6e8a8",
 "src/cowl.js": "41f0cd65139133929747",
 "src/crowd.js": "04a45c985798ea170bdb",
 "src/engine-dsp.js": "687d71c89a82db737535",
 "src/engine-left.js": "e58a7451090f337bc020",
 "src/engine-rev.js": "605fcf011806c95149c2",
 "src/engine-sound.js": "a201e37a0d38bffc33f8",
 "src/engine.js": "ba2bbefc7bf0ae5f851d",
 "src/fender.js": "21bb89235fb95bc33b5f",
 "src/fonts.js": "55f2c8b6325770dfa260",
 "src/frame.js": "2c4226598de66bdf9853",
 "src/garage.js": "467c5cc47b9b3aec9974",
 "src/gauge.js": "8fba7375ecf301a55ab0",
 "src/geom.js": "9894288ba527427d2103",
 "src/ghost-path.js": "2860706fa9d99ad19de5",
 "src/ghost.js": "27f2ca61c6b480556c60",
 "src/grid.js": "5b6e784d74a162eea08b",
 "src/hands.js": "6aa8f53eae837779105a",
 "src/home.js": "0880c0d6c759248a4be1",
 "src/layout.js": "c6c07e1a75030a81c726",
 "src/livery-new.js": "bc08cf3636ace7eb2285",
 "src/livery.js": "564970a57eed6f634b87",
 "src/loan.js": "0f1725bbee46a488ef70",
 "src/lost.js": "9ca51d8cc365ac3eec5a",
 "src/materials.js": "b990e2a6793cb057f9a4",
 "src/metal-trial.js": "d35d79047f0124cf94d6",
 "src/models.js": "69ae5f2fe48b6af9ae1d",
 "src/mp4.js": "e37633cde63713ea05bc",
 "src/net-move.js": "11121cd2979fbaf91a7c",
 "src/net.js": "900f657949e57b979556",
 "src/nooks.js": "c3f8b61140799a82f0bd",
 "src/online.js": "1645a2881c1aefa9da5f",
 "src/panel.js": "f303d5934df0024f3032",
 "src/picture.js": "463493c6cbddde70c6f8",
 "src/points.js": "c7340fa52fbc9d53b2a9",
 "src/r6-body.js": "2b0450dbd2a7e46962ae",
 "src/r6-cockpit.js": "4e70269ee8111503bfe3",
 "src/r6-details.js": "cd64b136579c255b58d8",
 "src/r6-marks.js": "96144aa0305fac742f9e",
 "src/r6-mech.js": "2722191a172b6f7279b1",
 "src/r6-nose.js": "83c2958718d806191a7f",
 "src/r6-paint.js": "b50b0de7c1e7f85dec8c",
 "src/r6-points.js": "bff6fa13723e1a19a9b7",
 "src/r6-rear.js": "a415ebdb5c6df8ecbebe",
 "src/r6.js": "2caa6ba5423bf7aec5ab",
 "src/race.js": "0c36d0129dbb427b9971",
 "src/rear-view.js": "a9ea34b4b4ae231e3b12",
 "src/rear.js": "6fe19f8a202e0ad73bb5",
 "src/record.js": "3fe09df60a39b3d77a65",
 "src/replay-bar.js": "b6e82e092d160b63f423",
 "src/replay.js": "0cb7ec97dc511f029e22",
 "src/ride-air.js": "eca6e8d08a407568648c",
 "src/ride-around.js": "69695696dc21d2be555f",
 "src/ride-baked.js": "21eb78089a9208583287",
 "src/ride-courses.js": "ecfd4d0afb25d3530784",
 "src/ride-crew.js": "59f63c23be162880338a",
 "src/ride-effects.js": "0d9e11050b5d67a21235",
 "src/ride-garage.js": "629a9258f48846c0a617",
 "src/ride-grass.js": "066735aba6d5109a0a61",
 "src/ride-ground.js": "93bc5ac2385926946d42",
 "src/ride-lean.js": "5ba97a84b997444ea334",
 "src/ride-light.js": "d23b46c7a3c6f263e90d",
 "src/ride-mainstand.js": "27c5b8a66107e358ce4c",
 "src/ride-mesh.js": "05aa6830997960d97ec2",
 "src/ride-mirror.js": "8cf41a9e1d4eaf55b0be",
 "src/ride-objects.js": "4ea6cd3cdb2861712f86",
 "src/ride-pace.js": "13d478bb6bb843481fea",
 "src/ride-people.js": "193d51d1e101dcabd488",
 "src/ride-physics.js": "088c1d18dfc8127b9bb0",
 "src/ride-rain.js": "bc20548d323de690ac65",
 "src/ride-real.js": "14ca0bca14b90b53d8ce",
 "src/ride-rear.js": "54cb86c06106e23b6409",
 "src/ride-scans.js": "cfe66792066e6a9006cb",
 "src/ride-shade.js": "d49d3dd7885b25a8787c",
 "src/ride-textures.js": "dc59b622c18df4bff0f9",
 "src/ride-trackside.js": "a2d1a6299e1bf0597178",
 "src/ride-trees.js": "6eb4a7ad0d048926ee6a",
 "src/ride-trees3.js": "f5530dc90b6588b0a32c",
 "src/ride-verge.js": "7033652f25186947ee0e",
 "src/ride-water.js": "81c4d01ad121c7eab650",
 "src/ride-world.js": "690a1771e95396dece20",
 "src/ride.js": "da47c48f71fcfb97123d",
 "src/rider-fall.js": "5b237b2f63943c7540e0",
 "src/rider-pose.js": "df1683b98ef003d5808c",
 "src/rider.js": "e1d3059ee2d85ec266cf",
 "src/rival.js": "1ecc0148511205fc1394",
 "src/scrap.js": "e1bf5a85510a8379a7f0",
 "src/sdf.js": "8878df38407533089ce1",
 "src/settings-page.js": "c0c3e93de0ea1968a8d7",
 "src/settings.js": "4066db42a9ce4ff6a987",
 "src/signal.js": "1cfda42d06a791ab0687",
 "src/silencer.js": "bf6d1d8c12a56c64bfec",
 "src/solo.js": "514b162ee73c84bf9a73",
 "src/sport-gauge.js": "7717e2d95117da3f7a6d",
 "src/sport-paint.js": "fdffddba38e4d2a9d664",
 "src/sport-parts.js": "9e7ac74ee5da7135c1d2",
 "src/studio.js": "b8a1ca340428287a3119",
 "src/track-map.js": "06bed752625b4d1347cb",
 "src/try-phone.js": "554ce16f4e840237eb80",
 "src/tuning.js": "aff8bc7b0c6e09260cac",
 "src/vendor/delaunator.js": "3a62f99c9e16d89b636a",
 "src/vendor/meshopt_simplifier.js": "3f0c76f50b2ca7227106",
 "src/viewer.js": "e66317e7f533e37c36db",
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
