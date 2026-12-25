// How long one picture on the grid takes, whatever the pixels: for comparing two versions.
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 200000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * 3) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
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
    const { ride } = V;
    const gl = V.renderer.getContext();
    const P = Object.getPrototypeOf(gl);
    const px = new Uint8Array(4);
    let cmds = 0;
    const names = Object.getOwnPropertyNames(P).filter((k) => typeof Object.getOwnPropertyDescriptor(P, k).value === 'function');
    const cost = async (what, share, view, n, { draws = true, count = false } = {}) => {
      ride.setView(view);
      V.picture.share = share;
      ride.quick = true;
      for (let k = 0; k < 16; k++) { ride.update(1 / 120); V.renderFrame(); }
      const kept = {};
      if (count) { cmds = 0; for (const k of names) { const f = P[k]; kept[k] = f; P[k] = function (...a) { cmds++; return f.apply(this, a); }; } }
      if (!draws) for (const k of names) if (/^draw(A|E)/.test(k)) { kept[k] = P[k]; P[k] = function () {}; }
      const list = [];
      for (let r = 0; r < 7; r++) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t0 = performance.now();
        let js = 0;
        for (let k = 0; k < n; k++) { const t = performance.now(); ride.update(1 / 120); V.renderFrame(); js += performance.now() - t; }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        list.push([(performance.now() - t0) / n, js / n]);
        await w(60);
      }
      for (const k in kept) P[k] = kept[k];
      list.sort((a, b) => a[0] - b[0]);
      console.log(`COST ${what}: ${list[3][0].toFixed(2)} ms a picture (from ${list[0][0].toFixed(2)} to ${list[6][0].toFixed(2)}), page ${list[3][1].toFixed(2)} ms` + (count ? `, ${(cmds / (7 * n)).toFixed(0)} commands` : ''));
    };
    for (let turn = 0; turn < 2; turn++) {
      await cost('grid, hardly any pixels', 0.12, 'chase', 20);
      await cost('the same without the draws', 0.12, 'chase', 20, { draws: false });
      await cost('grid from the saddle, hardly any pixels', 0.12, 'rider', 20);
      await cost('grid at 60%', 0.6, 'chase', 8);
      await cost('grid at 100%', 1, 'chase', 5);
    }
    await cost('count', 0.12, 'chase', 4, { count: true });
  }
}
console.log('END');
