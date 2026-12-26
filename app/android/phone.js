// The Android app, as the page knows it (src/app.js): what MainActivity.java offers,
// and the way to the app's own drawing (src/far-link.js, FarPlayer.java). Comes before
// everything else in the app's page (tools/build-apk.mjs), and has to run in the
// oldest WebView there is.
window.ZX6RApp = (() => {
  const phone = window.ZX6RPhone;
  const is = JSON.parse(phone.about()); // page, draws, why, fast, wire
  let beat = null;

  // Bytes go by the wire, which does not keep the page waiting, where the WebView has
  // one for them; elsewhere as letters, one for each byte.
  const wire = is.wire && window.ZX6RWire;
  const letters = is.draws && new TextDecoder('x-user-defined');
  const under = new Map(); // on the wire: number -> [how many bytes, whom to tell]
  let load = 0;
  const arrived = (next) => { // all before this one
    for (const [k, [size, done]] of under) {
      if (k >= next) break;
      under.delete(k);
      load -= size;
      done();
    }
  };
  const way = {
    // returns what may have to be sent once more, or nothing when it is there already
    take(k, bytes, done) {
      if (!wire) {
        phone.take(is.page, k, letters.decode(bytes));
        return null;
      }
      const all = new Uint8Array(bytes.length + 8);
      new Uint32Array(all.buffer, 0, 2).set([is.page, k]);
      all.set(bytes, 8);
      wire.postMessage(all.buffer);
      under.set(k, [bytes.length, done]);
      load += bytes.length;
      if (load > 24e6) { // a whole circuit: not all of it at once
        const waiting = [...under.keys()];
        arrived(phone.through(is.page, waiting[waiting.length >> 1]));
      }
      return all.subarray(8);
    },
    // the answer, one letter for each byte, or the number of what has not come yet
    read(k, from, bytes) {
      const text = phone.read(is.page, k, from, letters.decode(bytes));
      if (text[0] === '1') return +text.slice(1);
      if (text[0] !== '0') throw new Error(text.slice(1));
      arrived(k + 1);
      return text.slice(1);
    },
  };

  return {
    fast: is.fast,
    by: 'OpenGL',
    why: is.why,
    quick: (on) => phone.quick(!!on),
    awake: (on) => phone.awake(!!on),
    save: (name, type) => phone.save(name, type),
    add: (piece) => phone.add(piece),
    end: (good) => phone.end(!!good),
    share: () => phone.share(),
    invite: (text) => phone.invite(text),
    shown: async () => JSON.parse(phone.shown()),
    drawBy: (who) => phone.drawBy(who),
    draws: is.draws ? { way, failed: (why) => phone.failed(is.page, why), set beat(f) { beat = f; phone.beats(is.page); } } : null,
    beat: (t, now, next) => {
      arrived(next);
      try { if (beat) beat(t, now); } catch (e) { setTimeout(() => { throw e; }); }
    },
  };
})();
