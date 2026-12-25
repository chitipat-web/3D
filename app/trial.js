// How long one picture on the grid takes, whatever the pixels: for comparing two versions.
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 200000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * 3) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const PART = window.__part || 'ride';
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

    const no = () => {};
    const swap = (o, k, v) => { const own = Object.prototype.hasOwnProperty.call(o, k); const was = o[k]; o[k] = v; return () => { if (own) o[k] = was; else delete o[k]; }; };
    const hide = (...l) => { const off = l.filter((o) => o && o.visible); for (const o of off) o.visible = false; return () => { for (const o of off) o.visible = true; }; };
    const world = (re) => { const l = []; ride.world.traverse((o) => o.isMesh && re.test(o.name) && l.push(o)); return hide(...l); };
    const pass = (what, share, n, on) => cost(what, share, 'chase', n, {}).catch((e) => console.log('BAD ' + e)).finally(on);
    const tests = {
      'as it is': () => no,
      'bones in the middle': () => swap(V.drawing, 'early', false),
      'no rider': () => hide(ride.rider.group),
      'no rivals': () => hide(...ride.race.rivals.map((r) => r.bike.group)),
      'no own bike and rider': () => hide(ride.rig),
      'no world': () => hide(ride.world),
      'no sky': () => hide(ride.sky),
      'no shadow': () => swap(V.renderer.shadowMap, 'render', no),
      'no cube': () => swap(ride.around, 'draw', no),
      'no trees and grass': () => world(/Tree|Grass|Bush|Country|Hills/),
      'no fences and rails': () => world(/Fence|Rail|Wire|Shoulder|Posts/),
      'no pits and crowd': () => world(/Pit|Garage|Crowd|Stand/),
      'three corners a draw': () => { const a = ['drawElements', 'drawElementsInstanced'].map((k) => { const f = P[k]; P[k] = function (m, c, t, o, i) { return k === 'drawElements' ? f.call(this, m, Math.min(c, 3), t, o) : f.call(this, m, Math.min(c, 3), t, o, 1); }; return () => (P[k] = f); }); return () => a.forEach((f) => f()); },
      'as it is, again': () => no,
    };
    const keep = PART === 'ride' ? 1 : 0;
    if (PART === 'ride') {
      for (const [k, f] of Object.entries(tests)) await pass(k, 0.12, 14, f());
      await cost('from the saddle', 0.12, 'rider', 14);
    } else {
      const { invalidateFramebuffer } = P;
      for (let t = 0; t < 3; t++) {
        await cost('at 100%', 1, 'chase', 8);
        P.invalidateFramebuffer = no;
        await cost('at 100%, samples kept', 1, 'chase', 8);
        P.invalidateFramebuffer = invalidateFramebuffer;
        V.drawing.early = false;
        await cost('at 100%, bones in the middle', 1, 'chase', 8);
        V.drawing.early = true;
        V.picture.edges = 1;
        await cost('at 100%, one sample', 1, 'chase', 8);
        V.picture.edges = 4;
        await cost('at 60%', 0.6, 'chase', 8);
      }
      console.log('     ' + gl.getSupportedExtensions().join(' '));
    }
    await cost('count', 0.12, 'chase', 4, { count: true });
  }
}
console.log('END');
