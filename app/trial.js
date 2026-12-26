// Runs inside the phone apps while they are tried out (android/trial.mjs,
// ios/trial.sh). STEP lines ask for a picture. __slow: how patient to be.
// __part: 'ride' without the video, 'make' without playing it, 'all', or 'far': all
// that the app draws by itself (FarPlayer.swift, FarPlayer.java), and the way back;
// __courses: on which circuits
const slow = window.__slow || 1;
const part = window.__part || 'all';
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 90000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms * slow) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
const $ = (q) => document.querySelector(q);
// GitHub's Macs draw without a graphics card and give up now and then: the app
// has to come back by itself, but only so often
const lost = JSON.parse(sessionStorage.getItem('zx6r-lost'))?.times || 0;
if (lost > 2) return console.log('BAD the graphics card went away ' + lost + ' times'), console.log('END');
if (lost) console.log('     the graphics card went away, the app started again by itself');
const ok = (good, what) => console.log((good ? 'ok   ' : 'BAD  ') + what);
// How the app draws: pictures a second, and ms a picture for the card and for the app
const metal = async (what, ms = 3000) => {
  const { far, pace } = window.__viewer;
  const app = window.ZX6RApp;
  const ask = app.shown; // counts from one question to the next, and the page asks as well
  const all = [0, 0, 0, 0, 0, 0, 0];
  await ask();
  app.shown = async () => {
    const l = await ask();
    l.forEach((v, i) => (all[i] += i < 5 ? v : v * l[2]));
    return l;
  };
  await w(ms);
  await app.shown();
  for (let i = 0; i < 20 * slow && all[2] < 4; i++) { await w(1000); await app.shown(); } // a simulated phone may have no graphics card
  app.shown = ask;
  const [s, beats, shown, , late] = all;
  const [card, own] = [all[5] / Math.max(1, shown), all[6] / Math.max(1, shown)];
  ok(shown > 3, what + ': ' + (shown / s).toFixed(0) + ' pictures a second of ' + (beats / s).toFixed(0) + ', ' + late + ' late, card ' + card.toFixed(1) + ' ms, app ' + own.toFixed(1) + ' ms, share ' + (pace?.share ?? 1).toFixed(2));
  for (const [name, text] of far.lack) console.log('BAD  no such shader: ' + name + ' ' + (text[1].match(/SHADER_NAME (.*)/)?.[1] ?? ''));
  far.lack.clear();
  if (far.odd.size) console.log('BAD  not passed on: ' + [...far.odd].join(' '));
};
// and what the page gets when it wants to have a picture itself; name: trial.sh keeps it
const sheet = (name) => {
  const { far, renderFrame } = window.__viewer;
  far.keep = true;
  const t = performance.now();
  renderFrame();
  far.keep = false;
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d');
  c.drawImage(far.sheet, 0, 0, 64, 36);
  const seen = new Set();
  const d = c.getImageData(0, 0, 64, 36).data;
  for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
  if (name) {
    const p = Object.assign(document.createElement('canvas'), { width: 960, height: Math.round((960 * far.sheet.height) / far.sheet.width) });
    p.getContext('2d').drawImage(far.sheet, 0, 0, p.width, p.height);
    const text = p.toDataURL('image/jpeg', 0.8).split(',')[1];
    const long = 900; // of a line, which a terminal passes on whole
    for (let i = 0; i * long < text.length; i++) console.log('PICTURE ' + name + ' ' + String(i).padStart(4, '0') + ' ' + text.slice(i * long, (i + 1) * long));
  }
  ok(seen.size > 30, 'a picture for the page itself: ' + far.sheet.width + 'x' + far.sheet.height + ', ' + seen.size + ' colours, after ' + (performance.now() - t).toFixed(0) + ' ms');
};
if (part === 'far') {
  const step = localStorage.getItem('trial-far');
  if (!(await until('the bike', () => $('html.ready')))) return console.log('END');
  const V = window.__viewer;
  const app = window.ZX6RApp;
  await w(3000);
  if (step === 'fallen') { // the page draws now, and says why
    ok(!V.far && app.why === 'ลองดู', 'after trouble the page draws by itself: ' + app.why);
    console.log('STEP fallen');
    await w(3000 * slow);
    localStorage.setItem('trial-far', 'again');
    app.drawBy('metal');
    return;
  }
  ok(V.far, 'the app draws' + (V.far ? '' : ': ' + app.why));
  if (!V.far) return console.log('END');
  if (step === 'again') {
    await metal('and once more by the app');
    console.log('STEP again');
    await w(3000 * slow);
    localStorage.removeItem('trial-far');
    return console.log('END');
  }
  const { ride } = V;
  await metal('title page');
  console.log('STEP studio');
  await w(2500 * slow);
  sheet('title');
  $('#tab-files').click();
  for (const [id, name] of [['r6', 'yamaha'], ['cbr600rr', 'honda'], ['zx6r', 'kawasaki']]) {
    await V.choose(id);
    await w(2500);
    await metal('garage, ' + id);
    console.log('STEP ' + name);
    sheet(name);
    await w(2500 * slow);
  }
  $('#go-home').click();
  for (const course of window.__courses || ['straight', 'buriram', 'hills']) {
    ride.setCourse(course);
    const race = course !== 'straight';
    const t = performance.now();
    if (race) {
      $('#menu-net').click();
      $('#net-tab-solo').click();
      await w(300);
      for (let i = 0; i < 3 && window.__viewer.online.duel.course !== course; i++) $('#solo-course').click(); // a race has a choice of its own
      $('#solo-go').click();
    } else $('#ride-start').click();
    if (!(await until(course, () => ride.active, 120000))) break;
    console.log('     made ready in ' + ((performance.now() - t) / 1000).toFixed(1) + ' s, ' + V.far.pipes.size + ' ways to draw');
    if (race) await until('the lights', () => ride.race.t > 0, 60000);
    ok(ride.track.course.id === course, 'on ' + course);
    if (race) ride.coast();
    else $('#ride-auto').click();
    await w(6000);
    for (const light of ride.looks.all) {
      await ride.setLight(light);
      await w(1500);
      await metal(course + ', ' + light);
      console.log('STEP ' + course + light);
      sheet(course + light);
      await w(2000 * slow);
    }
    for (const view of ['rider', 'side', 'front']) {
      ride.setView(view);
      await w(1200);
      await metal(course + ', ' + view, 1500);
      console.log('STEP ' + course + view);
      sheet(course + view);
      await w(2000 * slow);
    }
    ride.setView('chase');
    if (!race) {
      for (const share of [0.8, 0.5]) { // as on a phone that cannot keep up
        V.picture.share = share;
        await metal('with ' + share * 100 + '% of the pixels', 1500);
      }
      console.log('STEP soft');
      sheet('soft');
      await w(2000 * slow);
      V.picture.share = V.pace.share;
      $('#ride-replay').click();
      await w(2500);
      await metal('replay');
      console.log('STEP replay');
      sheet('replay');
      await w(2000 * slow);
      $('#film-close').click();
    }
    $('#ride-exit').click();
    if (race) $('#ride-exit').click();
    await w(1500);
    if (race) $('#net-home').click();
    await w(500);
  }
  ok(!ride.active, 'back on the title screen');
  localStorage.setItem('trial-far', 'fallen');
  app.draws.failed('ลองดู');
  return;
}
if (await until('the bike', () => $('html.ready'))) {
  const V = window.__viewer;
  const gl = V.renderer.getContext();
  ok(isSecureContext, 'secure context; ' + gl.getParameter(gl.VERSION) + '; ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio);
  ok([...document.fonts].some((f) => /Plex Sans Thai/.test(f.family) && f.status === 'loaded'), 'typefaces come from the app');
  ok($('#install').hidden && $('#save-offline').hidden && !$('#ar-link').hidden, 'install and HTML buttons hidden, AR shown');
  localStorage.setItem('trial', '1');
  ok(localStorage.getItem('trial') === '1', 'keeps records');
  const seen = () => ['#home', '#shop-bar', '.dock', '#ride-gas'].map((q) => +($(q).offsetHeight > 0)).join('');
  ok(seen() === '1000', 'only the title screen: ' + seen());
  await w(2500);
  // where the app draws, its first picture takes a simulated phone a while
  if (window.__viewer.far) {
    let n = 0;
    for (let i = 0; i < 90 * slow && n < 2; i++) { n += (await window.ZX6RApp.shown())[2]; if (n < 2) await w(1000); }
    ok(n > 1, 'the app shows its pictures');
  }
  console.log('STEP studio');
  await w(5000 * slow);
  if (V.ride.track.course.id !== 'straight') $('#pick-course').click(); // chosen already, if the app had to start again
  ok(V.ride.track.course.id === 'straight', 'the circuit with the long straight: ' + $('#home-about').textContent);
  $('#ride-start').click();
  const watch = setInterval(() => V.ride.active ? clearInterval(watch) : console.log('     made ready: ' + $('#ride-load').style.getPropertyValue('--done') + ', ' + V.renderer.info.programs.length + ' shaders'), 10000);
  if (await until('the circuit', () => V.ride.active, 120000)) {
    ok($('#ride-full').hidden, 'no full-screen button');
    ok($('#ride-gas').offsetHeight > 0 && $('#ride-steer').offsetHeight > 0, 'throttle and steering for the thumbs');
    ok(seen() === '0001', 'and nothing of the other pages: ' + seen());
    ok(['#ride-gas', '#ride-brake', '#ride-steer'].every((q) => !$(q).dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }))), 'a finger held on them is not for picking text');
    // what there is to say stays above the road: the upper third of the screen
    const said = ['#ride-warn', '#ride-fall'].map((q) => {
      const e = $(q), was = e.hidden;
      e.hidden = false;
      const r = e.getBoundingClientRect();
      e.hidden = was;
      return r.bottom / innerHeight;
    }).concat(innerWidth > innerHeight ? $('.ride-dash').getBoundingClientRect().bottom / innerHeight : 0);
    ok(Math.max(...said) < 1 / 3, 'and the road ahead stays clear: ' + said.map((x) => Math.round(x * 100) + '%').join(' '));
    await w(1500);
    console.log('STEP grid');
    await w(4000 * slow);
    $('#ride-auto').click();
    await w(12000 * slow);
    for (let i = 0; i < 40 * slow && V.ride.sim.v * 3.6 < 31; i++) await w(1000);
    console.log('STEP ride');
    ok(V.ride.sim.v * 3.6 > 30, 'rides: ' + Math.round(V.ride.sim.v * 3.6) + ' km/h, ' + $('#ride-fps').textContent + ' pictures a second here');
    console.log('sound: ' + V.engine.mode + ' ' + V.engine.ctx?.state);
    if (V.far) {
      await metal('the app draws');
      sheet();
    } else ok(V.beat.twice === window.ZX6RApp?.fast > 90, 'goes for 120 by itself where the screen can show it: ' + V.beat.twice);
    if (V.beat.twice) { // drawn twice for each time the browser calls
      const n = V.renderer.info.render.frame;
      const t = performance.now();
      let calls = 0;
      const count = () => { calls++; if (performance.now() - t < 3000) requestAnimationFrame(count); };
      count();
      await w(3200);
      const s = (performance.now() - t) / 1000;
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d');
      // straight after drawing: an ordinary canvas is empty again later on
      await new Promise((r) => requestAnimationFrame(() => r(c.drawImage($('#stage canvas'), 0, 0, 64, 36))));
      const seen = new Set();
      const d = c.getImageData(0, 0, 64, 36).data;
      for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      const { share, lean, fast, rate } = V.pace;
      console.log('     called ' + (calls / s).toFixed(0) + ' times a second, best ' + V.beat.best.toFixed(1) + ' ms, drew ' + ((V.renderer.info.render.frame - n) / s).toFixed(0) + ' (each more than one pass), ' + V.pace.fps.toFixed(0) + ' pictures, share ' + share.toFixed(2) + (lean ? ', nothing mirrored' : '') + (fast ? ', fast' : ', settled at 60') + ', asked for ' + rate);
      ok(seen.size > 30, (V.beat.pair ? 'two pictures in one canvas: ' : 'drawn through a canvas that was handed over: ') + seen.size + ' colours on the page');
      if (V.beat.pair) { // the app moves the lower one up in time; a simulated screen shows only 60, where the page gives up after a while
        const app = window.ZX6RApp;
        const { shown } = app;
        const all = [0, 0, 0, 0, 0];
        app.shown = async () => { const l = await shown(); l.forEach((v, i) => { all[i] += v; }); return l; };
        const { frame } = V.pace;
        V.pace.frame = () => {};
        V.pace.fast = true;
        await w(3400);
        const { pair } = V.picture;
        await app.shown();
        app.shown = shown;
        V.pace.frame = frame;
        ok(pair && all[2] > 3 && Math.abs(all[2] - all[3]) <= Math.max(2, all[2] * 0.2), 'the app shows both of them: ' + all.map((v) => +v.toFixed(1)).join(' ') + (pair ? '' : ', but there were not two') + (V.beat.native ? ', called quickly already' : ''));
      }
    }
    await w(4000 * slow);
    // the other light of the day, and back
    for (const back of [false, true]) {
      const was = V.ride.look;
      const t = performance.now();
      $('#ride-light').click();
      const ms = Math.round(performance.now() - t);
      await w(1500 * slow);
      ok(V.ride.look !== was && V.ride.casts.seen.d.some((v) => v < 60) && V.ride.casts.seen.d.some((v) => v > 250), (back ? 'and back' : 'other light') + ': ' + V.ride.look + ' after ' + ms + ' ms');
    }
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
    for (const raw of part === 'ride' ? [] : part === 'make' ? [false] : [false, true]) {
      globalThis.zx6rRawSound = raw;
      $('#film-video').click();
      if ($('#clip-go').disabled) { ok(!window.VideoEncoder, 'no video here, and it says so: ' + $('#clip-said').textContent); $('.clip-ask .clip-shut').click(); break; }
      clip.choice.seconds = raw ? 0.5 : 1;
      const t = Date.now();
      $('#clip-go').click();
      const tell = setInterval(() => { const { state, run } = clip.maker; if (clip.step === 'run') console.log('     video: ' + (state || 'nothing') + ', drawn ' + run?.n + ' of ' + run?.total + ', packed ' + run?.chunks?.length + ', waiting ' + run?.encoder?.encodeQueueSize + ', ' + (run?.way ? run.way.codec + ' ' + run.way.latencyMode : '')); else clearInterval(tell); }, 5000);
      if (!raw) until('the first picture of the video', () => clip.maker.run?.n > 0 || clip.step !== 'run', 60000).then(() => console.log('STEP film'));
      if (!(await until('the video', () => clip.step !== 'run', 180000))) { clip.close(); break; }
      const { file } = clip;
      if (!file) {
        ok(false, 'no video: ' + $('#clip-said').textContent);
        clip.close();
        // which part of it is to blame
        for (const codec of ['avc1.42e01f', 'avc1.42001f', 'avc1.4d001f', 'avc1.64001f', 'vp8', 'vp09.00.31.08']) for (const from of ['canvas', 'plain canvas', 'bytes']) for (const format of codec.startsWith('avc') ? ['avc', 'annexb'] : ['']) {
          const t = Date.now();
          let said = '';
          const got = [];
          let e = null;
          try {
            const config = { codec, width: 1280, height: 720, framerate: 30, bitrate: 5e6, latencyMode: 'quality', ...(format && { avc: { format } }) };
            const { supported } = await VideoEncoder.isConfigSupported(config);
            if (!supported) { console.log('     ' + codec + ': not here'); break; }
            e = new VideoEncoder({ output: (c, m) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); got.push(c.type + ' ' + c.byteLength + ' ' + [...b.subarray(0, 6)].map((x) => x.toString(16)).join('.') + (m?.decoderConfig ? ' config ' + (m.decoderConfig.description?.byteLength ?? 'without description') : '')); }, error: (x) => (said += x.name + ' ' + x.message + '; ') });
            e.configure(config);
            const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
            const g = c.getContext('2d', { alpha: false, willReadFrequently: from !== 'canvas' });
            for (let i = 0; i < 3; i++) {
              g.fillStyle = ['#5cb81c', '#15171a', '#f1f3f4'][i];
              g.fillRect(0, 0, 1280, 300 + i * 90);
              const at = { timestamp: i * 33333 };
              const f = from === 'bytes' ? new VideoFrame(g.getImageData(0, 0, 1280, 720).data, { ...at, format: 'RGBA', codedWidth: 1280, codedHeight: 720 }) : new VideoFrame(c, at);
              e.encode(f, { keyFrame: !i });
              f.close();
            }
            await Promise.race([e.flush(), w(9000).then(() => (said += 'took too long'))]);
          } catch (x) { said += x.name + ' ' + x.message; }
          if (e && e.state !== 'closed') e.close();
          console.log('     ' + codec + ' ' + format + ' from ' + from + ': ' + (Date.now() - t) + ' ms, ' + got.join(' | ') + ' ' + said);
        }
        break;
      }
      if (part === 'make') { ok(true, 'made: ' + JSON.stringify(file.clip) + ' ' + file.size + ' bytes in ' + ((Date.now() - t) / 1000).toFixed(0) + ' s'); $('.clip-done .clip-shut').click(); break; }
      const v = $('#clip-video');
      v.muted = true;
      await until('it to be ready to play', () => v.readyState > 1 || v.error, 45000);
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
      if (heard.getChannelData) { let top = 0; for (const x of heard.getChannelData(0)) top = Math.max(top, Math.abs(x)); ok(top > 0.05, 'and is heard: ' + heard.duration.toFixed(2) + ' s, up to ' + top.toFixed(2)); } else console.log('     its sound, taken apart: ' + heard);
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
    ok(!V.ride.active && seen() === '1000', 'back on the title screen: ' + seen());
  }
  $('#tab-files').click();
  ok(seen() === '0110', 'the garage with its tools: ' + seen());
  // revving the engine: the needle turns, the picture under it stays as it is
  {
    let face, needle;
    V.scene.traverse((o) => { if (o.name === 'GaugeFace') face = o; if (o.name === 'GaugeNeedle') needle = o; });
    if ($('#engine-rev').disabled) $('#engine-start').click();
    await until('the engine', () => V.engine.rpm > 900, 30000);
    const { version } = face.material.map;
    const gas = (type) => $('#engine-rev').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1 }));
    const low = needle.rotation.z;
    let top = 0, far = 0, pictures = 0, going = true;
    const look = () => { pictures++; top = Math.max(top, V.engine.rpm); far = Math.max(far, Math.abs(needle.rotation.z - low)); if (going) requestAnimationFrame(look); };
    look();
    gas('pointerdown');
    await until('full throttle', () => top > 9000, 90000);
    gas('pointerup');
    await w(1000 * slow);
    going = false;
    ok(far > 0.4 && face.material.map.version - version < 8, 'revs in the garage to ' + Math.round(top) + ' rpm: ' + pictures + ' pictures, dials painted ' + (face.material.map.version - version) + ' times, needle turned ' + Math.round(far * 57.3) + ' degrees');
    $('#engine-start').click();
  }
  // the other circuit takes the place of the first, with two computer riders on it
  if (part !== 'make') {
    $('#go-home').click();
    const { geometries, textures } = V.renderer.info.memory;
    $('#menu-net').click();
    $('#net-tab-solo').click();
    for (const [q, text] of [['#solo-course', 'เนินเขา'], ['#solo-laps', '1 รอบ'], ['#solo-bots', '2 คัน']]) for (let i = 0; i < 6 && $(q + ' b').textContent !== text; i++) $(q).click();
    await w(1500);
    console.log('STEP solo');
    await w(3000 * slow);
    $('#solo-go').click();
    if (await until('the race', () => V.ride.active, 150000)) {
      const { race } = V.ride;
      ok(V.ride.world.userData.track.course.id === 'hills' && V.renderer.info.memory.textures <= textures + 16, 'the circuit with the hills: ' + geometries + ' meshes and ' + textures + ' pictures before, ' + V.renderer.info.memory.geometries + ' and ' + V.renderer.info.memory.textures + ' now');
      await until('the lights', () => race.t > 0, 60000);
      V.ride.coast();
      await until('the computer riders to be on their way', () => race.rivals.every((r) => r.s > 20), 60000);
      await w(2000);
      console.log('STEP race');
      const { voices } = V.engine.crowd || {};
      ok(race.rivals.length === 2 && race.rivals.every((r) => r.s > 20 && r.bike.group.visible), 'computer riders ' + race.rivals.map((r) => r.s.toFixed(0)).join(' and ') + ' m on, place ' + $('#race-place').textContent + ', ' + (voices ? voices.filter((v) => v.id !== null).length + ' of them heard' : 'no sound'));
      await w(4000 * slow);
      $('#ride-exit').click();
      $('#ride-exit').click();
      await w(1500);
      ok(!V.ride.active && !$('#net-solo').hidden && $('#online').offsetHeight > 0, 'back on the race page');
      $('#net-home').click();
    }
    $('#tab-files').click();
  }
  // the iPhone opens a window for each: there the video is the one to see
  if (window.__film && !window.ZX6RApp.share) V.clip.save(window.__film, (t) => console.log('     ' + t));
  else $('#save-png').click();
  await w(6000 * slow);
  console.log('STEP share');
  await w(4000 * slow);
}
console.log('END');
