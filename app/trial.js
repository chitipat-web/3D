// Two pictures in one canvas, shown in turn by the app: the right one each time?
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 200000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * 3) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
const app = window.ZX6RApp;
const say = (l) => l.map((v) => +v.toFixed(2)).join(' ');
const step = async (name) => { console.log('STEP ' + name); await w(9000); };
async function plain() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;z-index:99;background:#000';
  const c = document.createElement('canvas');
  c.style.cssText = 'display:block;width:100%;height:200%';
  box.append(c);
  document.body.append(box);
  const [W, H] = [innerWidth * 3, innerHeight * 3];
  c.width = W;
  c.height = H * 2;
  const gl = c.getContext('webgl2', { antialias: false, depth: false });
  gl.enable(gl.SCISSOR_TEST);
  let n = 0, on = true, every = 2;
  const part = (x, y, w, h, ...rgb) => { gl.scissor(x, y, w, h); gl.clearColor(...rgb, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
  const go = () => {
    if (!on) return;
    requestAnimationFrame(go);
    if (n++ % every) return;
    part(0, H, W, H, 1, 0, 0); // the upper one: red
    part(0, H * 2 - 300, 300, 300, 1, 1, 1); // and white at its upper left
    part(W - 150, H, 150, 150, 0, 0, 0); // and black at its lower right
    part(0, 0, W, H, 0, 0, 1); // the lower one: blue
    part(0, H - 300, 300, 300, 1, 1, 0); // and yellow at its upper left
    part(W - 150, 0, 150, 150, 0, 1, 0); // and green at its lower right
  };
  go();
  app.quick(true);
  await w(4000);
  await app.shown();
  await w(3000);
  console.log('SHOWN plain, every second call:', say(await app.shown()));
  on = false; // the last lower one stays
  await w(1000);
  await step('lower');
  app.quick(false);
  await w(500);
  await step('upper');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  box.remove();
  await w(500);
}
if (await until('the bike', () => $('html.ready'))) {
  const V = window.__viewer;
  const old = localStorage.getItem('zx6r-pairs')?.startsWith('no');
  localStorage.setItem('zx6r-settings', JSON.stringify({ look: 'best', fps: 120, count: true }));
  localStorage.setItem('zx6r-ride-light', 'rain');
  if (localStorage.getItem('zx6r-ride-course') !== 'buriram') { localStorage.setItem('zx6r-ride-course', 'buriram'); location.reload(); await w(60000); }
  console.log(old ? 'handed over' : 'two in one canvas', 'twice', V.beat.twice, 'pair', V.beat.pair);
  if (!old) await plain();
  $('#ride-start').click();
  if (await until('the ride', () => V.ride.active)) {
    V.ride.sim.auto = true;
    const { pace } = V;
    const { frame } = pace;
    pace.frame = () => {}; // stays as it is
    let drawn = 0;
    const { draw } = V.beat;
    V.beat.draw = (...a) => { drawn++; draw(...a); };
    for (const share of [1, 0.5]) {
      pace.fast = true;
      V.picture.share = share;
      await w(3000);
      await app.shown();
      drawn = 0;
      const t = performance.now();
      await w(8000);
      const s = await app.shown();
      console.log(`RATE ${old ? 'handed over' : 'two in one'} at ${share}: ${((drawn * 1000) / (performance.now() - t)).toFixed(1)} pictures a second drawn; canvas ${V.paper.width}x${V.paper.height}, calls every ${V.beat.lately.toFixed(1)} ms; app ${say(s)}`);
    }
    if (!old) {
      const { call } = V.beat;
      V.beat.call = () => {}; // the last lower one stays
      await w(1500);
      await step('ridelower');
      app.quick(false);
      await w(500);
      await step('rideupper');
      V.beat.call = call;
      app.quick(true);
      // and without: one picture at a time in a canvas of the usual size
      pace.fast = false;
      await w(3000);
      console.log('steady', V.paper.width, V.paper.height, V.picture.pair);
      await step('steady');
      pace.fast = true;
      await w(4000);
      console.log('again', V.paper.width, V.paper.height, V.picture.pair, say(await app.shown()));
    }
    pace.frame = frame;
    // the phone's own measuring
    $('#ride-menu, #ride-more')?.click();
    V.settingsPage.open('picture');
    const press = [...document.querySelectorAll('.set-box button')].find((b) => /วัด/.test(b.textContent));
    press?.click();
    const line = () => [...document.querySelectorAll('.set-box p')].map((p) => p.textContent).find((x) => /^v57/.test(x));
    if (await until('its measuring', line, 40000)) { console.log('TRY ' + line()); await step(old ? 'tryold' : 'trynew'); }
    V.settingsPage.close();
  }
  if (!old) { localStorage.setItem('zx6r-pairs', 'no 57'); location.reload(); await w(60000); }
}
console.log('END');
