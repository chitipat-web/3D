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
 "index.html": "d3627e1b87d0a9ab431d",
 "manifest.webmanifest": "f1258e452afbcab0dc6c",
 "server/src/room.js": "4b65cdb2178e27361ce2",
 "src/accessories.js": "f9069bed81ea5e7efae5",
 "src/accessory-chassis.js": "1e84e656a2be685840d1",
 "src/accessory-extras.js": "8141b427e15176db1cca",
 "src/accessory-fittings.js": "69c20230998ab4a4cdd9",
 "src/accessory-items.js": "798cdc4a67c83d0d480c",
 "src/accessory-others.js": "d570cdd330d82173cb32",
 "src/accessory-parts.js": "9a54614e762e4ebd8412",
 "src/app.js": "9ac6bc7be3879dcd3d4a",
 "src/around.js": "b1c41409ca2f83b17482",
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
 "src/bike-pages.js": "8ba3851ef75b39a561ef",
 "src/bike-sounds.js": "601accb39b5a7a991554",
 "src/bikes.js": "b49e28bdcd3bb5f65722",
 "src/body.js": "d6a813ea6c3c23e617cd",
 "src/bots.js": "9343ce06568b3c4901db",
 "src/brakes.js": "9482e81a6bde82ef82bd",
 "src/cage.js": "c37510756d7b90e386ed",
 "src/car-kit.js": "c2dcee11cf3e7cbc73c6",
 "src/car-ride.js": "3420e91e8f709e4c25bc",
 "src/car-rig.js": "aaee86237457da3652d7",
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
 "src/crowd.js": "d2ba6e2d98a814675fb9",
 "src/engine-dsp.js": "2958f91fba57e4c4efa8",
 "src/engine-left.js": "e58a7451090f337bc020",
 "src/engine-rev.js": "03a88acae773768b11f4",
 "src/engine-sound.js": "98d79da7fa3b10ba428c",
 "src/engine.js": "ba2bbefc7bf0ae5f851d",
 "src/f1-body.js": "514346fef3b552512658",
 "src/f1-cockpit.js": "90458cacd557a8fd7112",
 "src/f1-floor.js": "da5e648a86eaa24a98f0",
 "src/f1-geom.js": "7a525076a1bd0979e9ea",
 "src/f1-paint.js": "a78f0ab037bd41cf0cb6",
 "src/f1-wheels.js": "b13e9238cf18b88e668f",
 "src/f1-wings.js": "69b00febc92fa4f0d395",
 "src/f1.js": "074bb27e43a247c8fe56",
 "src/far-link.js": "76ddf6db8dcc71dae8d4",
 "src/far.js": "29eeafa9b379b6854bee",
 "src/fender.js": "21bb89235fb95bc33b5f",
 "src/fonts.js": "55f2c8b6325770dfa260",
 "src/frame.js": "2c4226598de66bdf9853",
 "src/garage.js": "e6b90e07a147a5025f36",
 "src/gauge.js": "915a5189cefbae454c3b",
 "src/geom.js": "9894288ba527427d2103",
 "src/ghost-path.js": "2860706fa9d99ad19de5",
 "src/ghost.js": "edf2740e57d36324f6a5",
 "src/grid.js": "7d8902d9d9dee57295f2",
 "src/ground-sounds.js": "bdd8ae6fbdcc81b4c5bd",
 "src/hands.js": "bfbedddcf1bb4932332a",
 "src/home.js": "518343c6b2235586c64b",
 "src/layout.js": "12915787f67f2c713784",
 "src/livery-new.js": "bc08cf3636ace7eb2285",
 "src/livery.js": "564970a57eed6f634b87",
 "src/loan.js": "27667d8a8f643a9c0a9b",
 "src/lost.js": "9ca51d8cc365ac3eec5a",
 "src/materials.js": "b990e2a6793cb057f9a4",
 "src/models.js": "e9ceca27edfbdb0e9d4c",
 "src/mp4.js": "e37633cde63713ea05bc",
 "src/net-move.js": "af6a659b39cef3c866c4",
 "src/net.js": "900f657949e57b979556",
 "src/nooks.js": "2c838a45e864fbea1e82",
 "src/online.js": "4f2710594b6c2d1acac3",
 "src/panel.js": "f303d5934df0024f3032",
 "src/picture.js": "f9c3237ab9c102570a27",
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
 "src/race.js": "98d170c055cce17b606c",
 "src/rear-view.js": "a9ea34b4b4ae231e3b12",
 "src/rear.js": "6fe19f8a202e0ad73bb5",
 "src/replay-bar.js": "b6e82e092d160b63f423",
 "src/replay.js": "4f9c87cc470181a2608b",
 "src/ride-air.js": "963b0481b0b24de62a86",
 "src/ride-around.js": "69695696dc21d2be555f",
 "src/ride-baked.js": "21eb78089a9208583287",
 "src/ride-car.js": "76214219405386537bb9",
 "src/ride-coarse.js": "a1b2571a52698873b1ce",
 "src/ride-courses.js": "3505352d92ab22d7f763",
 "src/ride-crew.js": "59f63c23be162880338a",
 "src/ride-ears.js": "9e273fdc2c6be8408240",
 "src/ride-effects.js": "0d9e11050b5d67a21235",
 "src/ride-garage.js": "629a9258f48846c0a617",
 "src/ride-grass.js": "066735aba6d5109a0a61",
 "src/ride-ground.js": "2881b2416e4d3f8f6607",
 "src/ride-lean.js": "5fa21bd6a41cfbff94ef",
 "src/ride-light.js": "2620689f896dff3df7ef",
 "src/ride-mainstand.js": "27c5b8a66107e358ce4c",
 "src/ride-mesh.js": "05aa6830997960d97ec2",
 "src/ride-mirror.js": "8cf41a9e1d4eaf55b0be",
 "src/ride-objects.js": "4ea6cd3cdb2861712f86",
 "src/ride-oval.js": "04c6d6dec22dcd35289f",
 "src/ride-pace.js": "ada91433994b85d57167",
 "src/ride-people.js": "193d51d1e101dcabd488",
 "src/ride-physics.js": "ee4c34b4bb562ca7c1aa",
 "src/ride-rain.js": "bc20548d323de690ac65",
 "src/ride-real.js": "d87ecf2dbd2635e689a8",
 "src/ride-rear.js": "54cb86c06106e23b6409",
 "src/ride-record.js": "ceac0db031c5e7df5c31",
 "src/ride-scans.js": "cfe66792066e6a9006cb",
 "src/ride-shade.js": "d49d3dd7885b25a8787c",
 "src/ride-textures.js": "dc59b622c18df4bff0f9",
 "src/ride-trackside.js": "56437ce12ea6f14b4eb5",
 "src/ride-trees.js": "9a1509dec99b7f51e265",
 "src/ride-trees3.js": "f5530dc90b6588b0a32c",
 "src/ride-verge.js": "7033652f25186947ee0e",
 "src/ride-water.js": "81c4d01ad121c7eab650",
 "src/ride-world.js": "094350af5874e1ca4c98",
 "src/ride.js": "a84dfd42d49924c48ffd",
 "src/rider-fall.js": "5b237b2f63943c7540e0",
 "src/rider-pose.js": "69bfd4486f25d88ceea7",
 "src/rider.js": "f6b5eac67bd7652e1d88",
 "src/rival.js": "04066e627581474898dd",
 "src/scrap.js": "e1bf5a85510a8379a7f0",
 "src/sdf.js": "8878df38407533089ce1",
 "src/settings-page.js": "01de06a7b402c2b2db66",
 "src/settings.js": "3658397f283db2201e9d",
 "src/signal.js": "1cfda42d06a791ab0687",
 "src/silencer.js": "bf6d1d8c12a56c64bfec",
 "src/solo.js": "514b162ee73c84bf9a73",
 "src/sport-gauge.js": "7717e2d95117da3f7a6d",
 "src/sport-paint.js": "e8b12978659f53e759dc",
 "src/sport-parts.js": "9e7ac74ee5da7135c1d2",
 "src/studio.js": "2f7b575f7433fc23eeac",
 "src/track-map.js": "06bed752625b4d1347cb",
 "src/try-phone.js": "554ce16f4e840237eb80",
 "src/tuning.js": "2dc4c7a5dbcca11572ac",
 "src/vendor/delaunator.js": "3a62f99c9e16d89b636a",
 "src/vendor/meshopt_simplifier.js": "3f0c76f50b2ca7227106",
 "src/viewer.js": "3a6df5ba24652c684842",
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
