// Two pictures in one canvas, shown in turn by the app, against handing each over.
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 200000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * 3) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
const app = window.ZX6RApp;
const say = (l) => l.map((v) => +v.toFixed(2)).join(' ');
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
  const part = (y, ...rgb) => { gl.scissor(0, y, W, H); gl.clearColor(...rgb, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
  const go = () => {
    if (!on) return;
    requestAnimationFrame(go);
    if (n++ % every) return;
    part(H, 1, 0, 0); // the upper one: red
    part(0, 0, 0, 1); // the lower one: blue
  };
  go();
  app.quick(true);
  await w(1500);
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) { console.log('STEP plain' + k); await w(1500); }
  await app.shown();
  await w(3000);
  console.log('SHOWN plain, every second call:', say(await app.shown()));
  every = 1;
  await w(1000);
  await app.shown();
  await w(3000);
  console.log('SHOWN plain, every call:', say(await app.shown()));
  app.quick(false);
  on = false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  box.remove();
  await w(500);
}
if (await until('the bike', () => $('html.ready'))) {
  const V = window.__viewer;
  const old = localStorage.getItem('zx6r-pairs') === 'no';
  localStorage.setItem('zx6r-settings', JSON.stringify({ look: 'best', fps: 120 }));
  if (localStorage.getItem('zx6r-ride-course') !== 'buriram') { localStorage.setItem('zx6r-ride-course', 'buriram'); location.reload(); await w(60000); }
  console.log(old ? 'handed over' : 'two in one canvas', 'twice', V.beat.twice, 'pair', V.beat.pair);
  if (!old) await plain();
  $('#ride-start').click();
  if (await until('the ride', () => V.ride.active)) {
    V.ride.sim.auto = true;
    const pace = V.pace;
    pace.frame = () => {}; // stays as it is
    let drawn = 0;
    const { draw } = V.beat;
    V.beat.draw = (...a) => { drawn++; draw(...a); };
    for (const share of [1, 0.75, 0.5, 0.25, 1, 0.75, 0.5, 0.25]) {
      pace.fast = true;
      V.picture.share = share;
      await w(2500);
      await app.shown();
      drawn = 0;
      const t = performance.now();
      await w(5000);
      const s = await app.shown();
      console.log(`RATE ${old ? 'handed over' : 'two in one'} at ${share}: ${((drawn * 1000) / (performance.now() - t)).toFixed(1)} pictures a second drawn; canvas ${V.paper.width}x${V.paper.height}, calls every ${V.beat.lately.toFixed(1)} ms; app ${say(s)}`);
      if (!old && share === 0.75) { for (const k of ['a', 'b', 'c', 'd']) { console.log('STEP ride' + k + (drawn > 0 ? '' : '')); await w(1500); } }
    }
  }
  if (!old) { localStorage.setItem('zx6r-pairs', 'no'); location.reload(); await w(60000); }
}
console.log('END');
