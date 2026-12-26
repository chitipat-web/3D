// The iPhone app draws with shaders that were turned into Metal's language before
// (app/ios/metal.json). This goes through the garage and round the circuits with
// what stands in for WebGL there (src/far.js), draws nothing, and says which ones
// are missing:
//   node tools/check-metal.mjs <vehicle> <circuits,…> [lights,…] [race] [new.json]
// new.json: those, to be translated with tools/metal-shaders.mjs. LOOK=smooth… and
// SCENE=drawn choose the picture settings. Needs a Chromium (CHROMIUM=…).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [bike = 'zx6r', courses = 'hills', lights = 'evening,rain', race = '', out = ''] = process.argv.slice(2);
const all = JSON.parse(fs.readFileSync(path.join(root, 'app/ios/metal.json'), 'utf8'));
const known = JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, { metal, ...rest }]) => [k, rest])));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const file = path.join(root, new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await (await browser.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route(/cdn\.jsdelivr\.net\/npm\/three@[^/]+\//, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'node_modules/three', r.request().url().split(/three@[^/]+\//)[1])) }));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
await page.addInitScript(`for (const [k, v] of Object.entries(${JSON.stringify({
  'zx6r-bike': bike, 'zx6r-ride-course': courses.split(',')[0], 'zx6r-ride-light': lights.split(',')[0],
  'zx6r-settings': JSON.stringify({ look: process.env.LOOK || 'best', scene: process.env.SCENE || 'real', fps: 60, volume: 0 }),
})})) localStorage.setItem(k, v);
window.ZX6RShaders = ${known};
window.ZX6RApp = { draws: { failed() {}, link: { send() {}, read: (_, size) => new Uint8Array(size) } }, awake() {}, quick() {}, shown: async () => [1, 1, 1, 1, 1], state: async () => ({}), invite() {} };
requestAnimationFrame(function go(t) { window.ZX6RApp.draws.beat?.(t, performance.now()); requestAnimationFrame(go); });`);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
if (!(await page.evaluate(() => __viewer.renderer.getContext().lack instanceof Map))) throw new Error('the page draws by itself');

const draw = 'for (let i = 0; i < 3; i++) V.renderFrame();';
await page.evaluate(new Function('race', `const V = __viewer; V.renderer.setAnimationLoop(null); Object.freeze(Object.assign(ZX6RApp.draws, { beat: null }));
  for (const k of [0, 1, 2]) { V.shots.start(k); V.shots.t = 3; V.fitted(); ${draw} }
  if (race) return;
  V.openPage('shop');
  if (V.kind === 'f1') for (const k of [['f1soft', 'f1low'], ['f1hard', 'f1high'], []]) { V.fitKit(k); ${draw} }
  V.explode(1); ${draw} V.explode(0);
  for (const b of document.querySelectorAll('[role=tab]')) { b.click(); V.renderFrame(); }`), race);
// every paint, in the garage and on the circuit: some have shaders of their own
if (!race) {
  await page.evaluate(async ({ course, light }) => {
    const V = __viewer;
    const paints = [...document.querySelectorAll('[data-livery]')];
    for (const p of paints) {
      p.click();
      V.renderFrame();
      V.ride.setCourse(course);
      await V.ride.setLight(light);
      await V.ride.enter();
      V.ride.sim.auto = true;
      for (let i = 0; i < 20; i++) V.ride.update(1 / 60);
      V.renderFrame();
      V.renderFrame();
      V.ride.exit();
    }
    paints[0]?.click();
  }, { course: courses.split(',')[0], light: lights.split(',')[0] });
}
for (const course of courses.split(',')) {
  for (const [j, light] of lights.split(',').entries()) {
    await page.evaluate(async ({ course, light, race, first }) => {
      const V = __viewer;
      const { ride } = V;
      if (!ride.active) ride.setCourse(course);
      await ride.setLight(light);
      if (!ride.active && race) {
        V.online.duel.bots = 5;
        await V.online.alone();
        for (let i = 0; i < 900 && !(ride.active && ride.race?.ride); i++) await new Promise((r) => setTimeout(r, 50));
      } else if (!ride.active) await ride.enter();
      const { sim } = ride;
      const go = (n, dt = 1 / 60) => {
        for (let i = 0; i < n; i++) ride.update(dt);
        V.renderFrame();
        V.renderFrame();
      };
      sim.auto = true;
      for (const view of ['chase', 'rider', 'front', 'side', 'both']) {
        ride.setView(view);
        for (const part of race ? [0] : [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
          if (!race) sim.reset(Math.floor(part * sim.track.n), 0);
          if (!race) sim.v = 40;
          go(race ? 40 : 6);
        }
      }
      if (race || !first) return;
      sim.reset(Math.floor(sim.track.n / 5), 14); // over the grass, and all of it once more
      Object.assign(sim, { v: 40, auto: false });
      for (let i = 0; i < 10; i++) go(8);
      sim.auto = true;
      ride.watch();
      for (const view of ['tv', 'drone', 'chase', 'rider', 'both']) {
        ride.setView(view);
        go(12, 1 / 30);
      }
      ride.unwatch();
    }, { course, light, race, first: !j });
  }
  await page.evaluate(() => __viewer.ride.exit());
}
const [lack, near, odd] = await page.evaluate(() => {
  const g = __viewer.renderer.getContext();
  return [Object.fromEntries(g.lack), g.near.size, [...g.odd.keys()]];
});
const n = Object.keys(lack).length;
if (out) fs.writeFileSync(out, JSON.stringify(lack));
for (const [name, texts] of Object.entries(lack)) console.log('BAD ', name, /#define SHADER_NAME (\S*)/.exec(texts[1])?.[1] || /#define SHADER_TYPE (\S*)/.exec(texts[1])?.[1]);
for (const what of [...odd, ...errors]) console.log('BAD ', what);
console.log(n || odd.length || errors.length ? `${n} shaders missing, ${near} of them have a stand-in` : `metal OK: ${bike}, ${courses}, ${lights}${race && ', race'}`);
await browser.close();
server.close();
process.exit(n || odd.length || errors.length ? 1 : 0);
