// only on this branch: what the card spends its time on, in the app on a simulated iPhone
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (q) => document.querySelector(q);
const until = async (what, f, ms = 300000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) { console.log('BAD waited too long for ' + what); return false; } await w(200); } console.log('ok   ' + what + ' after ' + (Date.now() - t) + ' ms'); return true; };
try {
  if (!(await until('the bike', () => $('html.ready')))) return console.log('END');
  const V = window.__viewer, app = window.ZX6RApp, { ride } = V;
  if (!V.far) { console.log('BAD the app does not draw: ' + app.why); return console.log('END'); }
  await w(2000);
  ride.setCourse('monza'); await ride.setLight('day');
  $('#menu-net').click(); $('#net-tab-solo').click(); await w(300);
  for (let i = 0; i < 6 && V.online.duel.course !== 'monza'; i++) { $('#solo-course').click(); await w(50); }
  $('#solo-go').click();
  if (!(await until('monza', () => ride.active))) return console.log('END');
  await until('the lights', () => ride.race.t > 0, 60000);
  ride.coast?.(); ride.sim.auto = true;
  await w(1500);
  app.beat = () => {};
  await w(300);
  const g = V.renderer.getContext();
  const say = (what, n) => { g.tape.say(what, n); };
  const mode = (m) => { say(99, 1 | m); };
  const many = 24;
  const run = () => { V.renderFrame(); V.renderFrame(); g.tape.say(98, many); if (g.ahead.at) g.link.send(g.ahead.taken()); return [...new Float32Array(g.link.read(g.tape.taken(), 16).buffer)]; };
  const best = (n = 4) => { let b = null; for (let i = 0; i < n; i++) { const r = run(); if (!b || r[0] < b[0]) b = r; } return b; };
  const say2 = (name, r, from) => console.log('CARD ' + name.padEnd(34) + r[0].toFixed(2).padStart(7) + ' ms' + (from ? (r[0] - from).toFixed(2).padStart(8) : '        ') + '   card says ' + r[1].toFixed(2) + ', telling ' + r[2].toFixed(2) + ', ' + Math.round(r[3] / 1024) + ' KB');
  const lean = (k) => { const { rungs } = V.pace; V.pace.apply({ ...rungs[1], share: k, lean: false, fast: true }); };
  console.log('CARD screen ' + V.picture.own.join('x') + ', ' + many + ' in a row');
  for (const [place, secs] of [['at the start', 5], ['on the way', 55]]) {
    for (let i = 0; i < secs * 60; i++) ride.update(1 / 60);
    console.log('CARD ==== ' + place + ' ' + ride.sim.dist.toFixed(0) + ' m');
    mode(0);
    for (const k of [1, 0.8, 0.6, 0.4, 0.2]) { lean(k); say2('sharp ' + k, best(6)); }
    for (const k of [1, 0.6]) {
      lean(k); mode(0);
      const from = best(6)[0];
      console.log('CARD -- at ' + k + ': ' + from.toFixed(2));
      for (const [name, m] of [['no shading: one colour', 2], ['only corners', 8], ['nothing blended', 32], ['no cut-outs drawn', 64], ['cut-outs without cutting', 16], ['flat angles: 1 sample', 4], ['no pictures to look at', 256], ['main pass empty', 128], ['one colour, nothing blended', 34]]) { mode(m); say2(name, best(), from); }
      mode(0);
      for (const n of [0, 4]) { V.picture.edges = n; say2('edges ' + n, best(), from); }
      say2('again as it is', best(), from);
    }
    lean(0.8); mode(0);
    const from = best(6)[0];
    console.log('CARD -- at 0.8 without: ' + from.toFixed(2));
    const without = (name, list) => { const gone = list.filter((o) => o?.visible); if (!gone.length) return; for (const o of gone) o.visible = false; say2('- ' + name, best(), from); for (const o of gone) o.visible = true; };
    const zoom = (V.camera.projectionMatrix.elements[5] * V.renderer.domElement.height) / 2;
    for (const [name, z] of [['every triangle of the circuit', 1e9], ['half as many far ones', zoom / 3], ['very few far ones', zoom / 12]]) { ride.world.userData.look(V.camera.position, z); say2(name, best(), from); }
    ride.world.userData.look(V.camera.position, zoom);
    ride.casting = false; say2('- shadow drawn', best(), from); ride.casting = true;
    ride.shiny = false; say2('- mirrored', best(), from); ride.shiny = true;
    without('our bike and rider', [ride.rig]);
    without('others', ride.race?.rivals.map((r) => r.bike.group) ?? []);
    without('sky', [ride.sky]);
    without('effects', [ride.effects.group]);
    const kids = [...ride.world.children].filter((o) => o.visible);
    const names = new Map();
    for (const o of kids) names.set(o.name || o.type, [...(names.get(o.name || o.type) ?? []), o]);
    for (const [name, list] of names) without(name + (list.length > 1 ? ' x' + list.length : ''), list);
    without('all of the world', [ride.world]);
    // what is drawn over other things, or cut out: each kind by itself
    const kinds = new Map();
    V.scene.traverseVisible((o) => {
      const m = o.material; if (!m || Array.isArray(m) || !o.isMesh) return;
      const how = (m.transparent ? 'T' : '') + (m.alphaTest > 0 || m.alphaToCoverage ? 'A' : '') + (m.transmission ? 'G' : '');
      let up = o, name = []; while (up && up !== V.scene && name.length < 3) { if (up.name) name.unshift(up.name); up = up.parent; }
      const key = m.uuid; const k = kinds.get(key) ?? { how, name: name.join('/').slice(-40), list: [] }; k.list.push(o); kinds.set(key, k);
    });
    for (const k of [...kinds.values()].filter((k) => k.how)) without(k.how + ' ' + k.name + ' x' + k.list.length, k.list);
    without('everything blended', [...kinds.values()].filter((k) => /T/.test(k.how)).flatMap((k) => k.list));
    without('everything cut out', [...kinds.values()].filter((k) => /A/.test(k.how)).flatMap((k) => k.list));
    say2('again as it is, 2', best(), from);
    for (const k of [...kinds.values()].filter((k) => !k.how)) without(k.name + ' x' + k.list.length, k.list);
    say2('again as it is', best(), from);
    await w(50);
  }
} catch (e) { console.log('BAD ' + e.stack); }
console.log('END');
