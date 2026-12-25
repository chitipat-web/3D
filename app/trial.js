// What it costs to hand a picture over (transferControlToOffscreen), by the size of the canvas.
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 200000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * 3) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
const { port1, port2 } = new MessageChannel();
let done;
port1.onmessage = () => done();
const ping = () => new Promise((r) => { done = r; port2.postMessage(0); });
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const px = new Uint8Array(4);
const [W, H] = [2622, 1206];
async function blank(what, k, { alpha = true, handed = true, n = 90 } = {}) {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99';
  c.width = Math.round(W * k);
  c.height = Math.round(H * k);
  document.body.append(c);
  await w(100);
  const p = handed ? c.transferControlToOffscreen() : new OffscreenCanvas(c.width, c.height);
  const gl = p.getContext('webgl2', { alpha, antialias: false, depth: false });
  const list = [];
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    gl.clearColor((i % 30) / 30, 0.3, 0.5, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const t = performance.now();
    await ping();
    await ping();
    list.push(performance.now() - t);
  }
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  console.log(`COST ${what}: ${((performance.now() - t0) / n).toFixed(2)} ms a picture, waiting ${mid(list).toFixed(2)}`);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  c.remove();
  await w(200);
}
if (await until('the bike', () => $('html.ready'))) {
  const V = window.__viewer;
  localStorage.setItem('zx6r-settings', JSON.stringify({ look: 'best', fps: 120 }));
  if (localStorage.getItem('zx6r-ride-course') !== 'buriram') { localStorage.setItem('zx6r-ride-course', 'buriram'); location.reload(); await w(60000); }
  $('#menu-net').click();
  await w(800);
  for (let i = 0; i < 6 && !/^5/.test($('#solo-bots b').textContent); i++) $('#solo-bots').click();
  $('#solo-go').click();
  if (await until('the race', () => V.ride.active)) {
    await w(1500);
    V.renderer.setAnimationLoop(null);
    await w(500);
    for (let turn = 0; turn < 3; turn++) {
      await blank('an empty picture, not shown', 1, { handed: false });
      await blank('an empty picture at 100%', 1);
      await blank('an empty picture at 100%, no alpha', 1, { alpha: false });
      await blank('an empty picture at 75%', 0.75);
      await blank('an empty picture at 60%', 0.6);
      await blank('an empty picture at 25%', 0.25);
    }
    const { ride, picture } = V;
    const gl = V.renderer.getContext();
    const to = (canvas, share) => {
      picture.part = canvas;
      picture.k = share / canvas;
      picture.sized = false;
      picture.size(...picture.box);
    };
    const game = async (what, canvas, share, n = 8) => {
      ride.setView('chase');
      ride.quick = true;
      to(canvas, share);
      const step = async () => { const t = performance.now(); ride.update(1 / 120); V.renderFrame(); const js = performance.now() - t; await ping(); await ping(); return [js, performance.now() - t - js]; };
      for (let k = 0; k < 12; k++) await step();
      const list = [], js = [], wait = [];
      for (let r = 0; r < 7; r++) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t0 = performance.now();
        for (let k = 0; k < n; k++) { const [a, b] = await step(); js.push(a); wait.push(b); }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        list.push((performance.now() - t0) / n);
        await w(60);
      }
      list.sort((a, b) => a - b);
      console.log(`COST game, ${what}: ${list[3].toFixed(2)} ms a picture (from ${list[0].toFixed(2)} to ${list[6].toFixed(2)}), page ${mid(js).toFixed(2)}, waiting ${mid(wait).toFixed(2)}`);
    };
    for (let turn = 0; turn < 3; turn++) {
      await game('canvas 100%, picture 100%', 1, 1);
      await game('canvas 100%, picture 75%', 1, 0.75);
      await game('canvas 75%, picture 75%', 0.75, 0.75);
      await game('canvas 60%, picture 60%', 0.6, 0.6);
      await game('canvas 100%, picture 12%', 1, 0.12);
      await game('canvas 12%, picture 12%', 0.12, 0.12);
    }
  }
}
console.log('END');
