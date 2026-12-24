// Runs inside the phone apps while they are tried out (android/trial.mjs,
// ios/trial.sh). STEP lines ask for a picture. __slow: how patient to be.
const slow = window.__slow || 1;
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 90000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * slow) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
// GitHub's Macs draw without a graphics card and give up now and then: the app
// has to come back by itself, but only so often
const lost = JSON.parse(sessionStorage.getItem('zx6r-lost'))?.times || 0;
if (lost > 2) return console.log('BAD the graphics card went away ' + lost + ' times'), console.log('END');
if (lost) console.log('     the graphics card went away, the app started again by itself');
const ok = (good, what) => console.log((good ? 'ok   ' : 'BAD  ') + what);
if (await until('the bike', () => $('html.ready'))) {
  const V = window.__viewer;
  const gl = V.renderer.getContext();
  ok(isSecureContext, 'secure context; ' + gl.getParameter(gl.VERSION) + '; ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio);
  ok([...document.fonts].some((f) => /Plex Sans Thai/.test(f.family) && f.status === 'loaded'), 'typefaces come from the app');
  ok($('#install').hidden && $('#save-offline').hidden && !$('#ar-link').hidden, 'install and HTML buttons hidden, AR shown');
  localStorage.setItem('trial', '1');
  ok(localStorage.getItem('trial') === '1', 'keeps records');
  await w(2500);
  console.log('STEP studio');
  await w(5000 * slow);
  $('#ride-start').click();
  const watch = setInterval(() => V.ride.active ? clearInterval(watch) : console.log('     made ready: ' + $('#ride-load').style.getPropertyValue('--done') + ', ' + V.renderer.info.programs.length + ' shaders'), 10000);
  if (await until('the circuit', () => V.ride.active, 120000)) {
    ok($('#ride-full').hidden, 'no full-screen button');
    ok($('#ride-gas').offsetHeight > 0 && $('#ride-steer').offsetHeight > 0, 'throttle and steering for the thumbs');
    await w(1500);
    console.log('STEP grid');
    await w(4000 * slow);
    $('#ride-auto').click();
    await w(12000 * slow);
    console.log('STEP ride');
    ok(V.ride.sim.v * 3.6 > 30, 'rides: ' + Math.round(V.ride.sim.v * 3.6) + ' km/h, ' + $('#ride-fps').textContent + ' pictures a second here');
    console.log('sound: ' + V.engine.mode + ' ' + V.engine.ctx?.state);
    await w(4000 * slow);
    $('#ride-replay').click();
    const from = V.ride.show?.t;
    await w(3000 * slow);
    console.log('STEP replay');
    ok(V.ride.show?.t > from && $('#film').offsetHeight > 0 && $('#ride-gas').offsetHeight === 0, 'plays it again: ' + from?.toFixed(1) + ' s to ' + V.ride.show?.t.toFixed(1) + ' s');
    await w(3000 * slow);
    $('#film-close').click();
    ok(!V.ride.show && $('#film').hidden, 'and rides on');
    await w(1000);
    $('#ride-exit').click();
    await w(1500);
    ok(!V.ride.active, 'back in the studio');
  }
  $('#tab-files').click();
  $('#save-png').click();
  await w(6000 * slow);
  console.log('STEP share');
  await w(4000 * slow);
}
console.log('END');
