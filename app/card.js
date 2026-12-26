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
  const many = 10;
  const run = () => { V.renderFrame(); V.renderFrame(); g.tape.say(98, many); if (g.ahead.at) g.link.send(g.ahead.taken()); return new Float32Array(g.link.read(g.tape.taken(), 16).buffer)[0]; };
  const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  const f = (x) => x.toFixed(2).padStart(7);
  // a and b in turn, so that whatever else the machine does meets both
  const versus = (name, on, off, times = 7) => {
    const a = [], b = [];
    run();
    for (let i = 0; i < times; i++) { off(); a.push(run()); on(); b.push(run()); }
    off();
    const d = a.map((x, i) => b[i] - x);
    console.log('CARD ' + name.slice(0, 52).padEnd(52) + f(mid(a)) + ' ->' + f(mid(b)) + '  by' + f(mid(d)) + '  least' + f(Math.min(...a)) + ' ->' + f(Math.min(...b)) + '  by' + f(Math.min(...b) - Math.min(...a)));
  };
  const lean = (k) => { const { rungs } = V.pace; V.pace.apply({ ...rungs[1], share: k, lean: false, fast: true }); };
  console.log('CARD screen ' + V.picture.own.join('x') + ', ' + many + ' in a row');
  for (const [place, secs] of [['at the start', 5], ['on the way', 55]]) {
    for (let i = 0; i < secs * 60; i++) ride.update(1 / 60);
    console.log('CARD ==== ' + place + ' ' + ride.sim.dist.toFixed(0) + ' m');
    mode(0); lean(1);
    for (const k of [0.8, 0.6, 0.4, 0.2]) versus('sharp 1 -> ' + k, () => lean(k), () => lean(1));
    for (const k of [1, 0.6]) {
      lean(k);
      for (const [name, m] of [['nothing changed', 0], ['no shading: one colour', 2], ['only corners', 8], ['nothing blended', 32], ['no cut-outs drawn', 64], ['cut-outs without cutting', 16], ['flat angles: 1 sample', 4], ['no pictures to look at', 256], ['main pass empty', 128]]) versus('at ' + k + ' ' + name, () => mode(m), () => mode(0));
      versus('at ' + k + ' edges 0', () => { V.picture.edges = 0; }, () => { V.picture.edges = 4; });
    }
    lean(0.8); mode(0);
    const zoom = (V.camera.projectionMatrix.elements[5] * V.renderer.domElement.height) / 2, look = (z) => ride.world.userData.look(V.camera.position, z);
    for (const [name, z] of [['every triangle of the circuit', 1e9], ['half as many far ones', zoom / 3], ['very few far ones', zoom / 12]]) versus(name, () => look(z), () => look(zoom));
    versus('- shadow drawn', () => { ride.casting = false; }, () => { ride.casting = true; });
    // cut-outs at another place among what is solid; the nearest first; shadows not looked up
    const cut = (o) => o.material.alphaToCoverage || o.material.alphaTest > 0;
    const usual = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.material.rank ?? 0) - (b.material.rank ?? 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
    const sorts = {
      'cut-outs after the ground, before the sky': (a, b) => (cut(a) ? 80 : a.renderOrder) - (cut(b) ? 80 : b.renderOrder) || usual(a, b),
      'cut-outs after all that is solid': (a, b) => cut(a) - cut(b) || usual(a, b),
      'the nearest first': (a, b) => a.renderOrder - b.renderOrder || a.z - b.z || usual(a, b),
      'the nearest first, cut-outs last': (a, b) => cut(a) - cut(b) || a.renderOrder - b.renderOrder || a.z - b.z || usual(a, b),
      'the farthest first': (a, b) => b.renderOrder - a.renderOrder || b.z - a.z || usual(a, b),
    };
    for (const [name, by] of Object.entries(sorts)) versus('order: ' + name, () => V.renderer.setOpaqueSort(by), () => V.renderer.setOpaqueSort(usual), 9);
    const lit = []; V.scene.traverse((o) => { if (o.receiveShadow) lit.push(o); });
    versus('shadow not looked up', () => { for (const o of lit) o.receiveShadow = false; }, () => { for (const o of lit) o.receiveShadow = true; });
    versus('- mirrored', () => { ride.shiny = false; }, () => { ride.shiny = true; });
    const without = (name, list) => { const gone = list.filter((o) => o?.visible); if (gone.length) versus('- ' + name, () => { for (const o of gone) o.visible = false; }, () => { for (const o of gone) o.visible = true; }, 5); };
    without('our bike and rider', [ride.rig]);
    without('others', ride.race?.rivals.map((r) => r.bike.group) ?? []);
    without('sky', [ride.sky]);
    without('effects', [ride.effects.group]);
    without('all of the world', [ride.world]);
    // each kind of thing by itself
    const kinds = new Map(), seen = new Set(), draw = V.renderer.renderBufferDirect;
    V.renderer.renderBufferDirect = function (cam, scene, geometry, m, o) { if (cam === V.camera) seen.add(o); return draw.apply(this, arguments); };
    V.renderFrame(); V.renderer.renderBufferDirect = draw;
    V.scene.traverseVisible((o) => {
      const m = o.material; if (!m || Array.isArray(m) || !seen.has(o)) return;
      const how = (m.transparent ? 'T' : '') + (m.alphaTest > 0 || m.alphaToCoverage ? 'A' : '');
      let up = o; const name = []; while (up && up !== V.scene && name.length < 3) { if (up.name) name.unshift(up.name); up = up.parent; }
      const k = kinds.get(m.uuid) ?? { how, name: name.join('/').slice(-40), list: [] }; k.list.push(o); kinds.set(m.uuid, k);
    });
    const every = [...kinds.values()];
    without('everything blended', every.filter((k) => /T/.test(k.how)).flatMap((k) => k.list));
    without('everything cut out', every.filter((k) => /A/.test(k.how)).flatMap((k) => k.list));
    for (const k of [...every.filter((k) => k.how), ...every.filter((k) => !k.how)]) without((k.how || '-') + ' ' + k.name + ' x' + k.list.length, k.list);
    await w(50);
  }
} catch (e) { console.log('BAD ' + e.stack); }
console.log('END');
