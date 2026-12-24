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
    // a second of video, small, as these phones draw slowly; once more with
    // the sound as it is, the way older iPhones get it
    const { clip } = V;
    clip.maker.stage.light = () => true;
    for (const raw of [false, true]) {
      globalThis.zx6rRawSound = raw;
      $('#film-video').click();
      if ($('#clip-go').disabled) { ok(!window.VideoEncoder, 'no video here, and it says so: ' + $('#clip-said').textContent); $('.clip-ask .clip-shut').click(); break; }
      clip.choice.seconds = raw ? 0.5 : 1;
      const t = Date.now();
      $('#clip-go').click();
      if (!raw) until('the first picture of the video', () => clip.maker.run?.n > 0 || clip.step !== 'run', 60000).then(() => console.log('STEP film'));
      if (!(await until('the video', () => clip.step !== 'run', 180000))) { clip.close(); break; }
      const { file } = clip;
      if (!file) { ok(false, 'no video: ' + $('#clip-said').textContent); clip.close(); break; }
      const v = $('#clip-video');
      v.muted = true;
      await until('it to be ready to play', () => v.readyState > 1 || v.error, 20000);
      v.play().catch(() => {});
      await until('it to play', () => v.currentTime > 0.1 || v.error, 20000);
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 });
      const g = c.getContext('2d');
      g.drawImage(v, 0, 0, 64, 36);
      const d = g.getImageData(0, 0, 64, 36).data;
      const tones = new Set();
      for (let i = 0; i < d.length; i += 4) tones.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      ok(!v.error && Math.abs(v.duration - file.clip.seconds) < 0.2 && v.videoWidth === file.clip.width && tones.size > 30, 'plays: ' + JSON.stringify(file.clip) + ' ' + file.name + ' ' + file.size + ' bytes in ' + ((Date.now() - t) / 1000).toFixed(0) + ' s, ' + v.duration.toFixed(2) + ' s ' + v.videoWidth + 'x' + v.videoHeight + ', ' + tones.size + ' colours' + (v.error ? ', ' + v.error.message : ''));
      const heard = await new OfflineAudioContext(2, 100, 48000).decodeAudioData(await file.arrayBuffer()).catch((e) => String(e));
      if (heard.length) { let top = 0; for (const x of heard.getChannelData(0)) top = Math.max(top, Math.abs(x)); ok(top > 0.05, 'and is heard: ' + heard.duration.toFixed(2) + ' s, up to ' + top.toFixed(2)); } else console.log('     its sound, taken apart: ' + heard);
      if (!raw) {
        console.log('STEP clip');
        await w(2000 * slow);
        window.__film = file;
        if (window.ZX6RApp.share) { $('#clip-keep').click(); await until('it to be kept', () => /Movies|files/.test($('#clip-said').textContent), 60000); }
      }
      $('.clip-done .clip-shut').click();
    }
    ok(!clip.step && V.ride.show, 'back to the replay');
    $('#film-close').click();
    ok(!V.ride.show && $('#film').hidden, 'and rides on');
    await w(1000);
    $('#ride-exit').click();
    await w(1500);
    ok(!V.ride.active, 'back in the studio');
  }
  $('#tab-files').click();
  // the iPhone opens a window for each: there the video is the one to see
  if (window.__film && !window.ZX6RApp.share) V.clip.save(window.__film, (t) => console.log('     ' + t));
  else $('#save-png').click();
  await w(6000 * slow);
  console.log('STEP share');
  await w(4000 * slow);
}
console.log('END');
