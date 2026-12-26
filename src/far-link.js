// From the page to the phone app and back. What far.js has written down goes to the
// iPhone's as the body of a request to the app's own address (/far/… , PageFiles in
// app/ios/ZX6R/PageController.swift): of all the ways out of a page that is the one
// which keeps it waiting the least. The Android app brings a way of its own along
// (app/android/phone.js). Each has a number, since they may overtake each other;
// whoever wants an answer at once waits for it, and takes along what the app has not
// got yet.
import { Far, SAY } from './far.js';

// The stand-in for WebGL, or null where the app does not draw: an older one, or one
// that had trouble with it. shaders: window.ZX6RShaders, put into the app's page by
// tools/app-page.mjs.
export function openFar(canvas) {
  const draws = globalThis.ZX6RApp?.draws;
  const shaders = globalThis.ZX6RShaders;
  if (!draws || !shaders) return null;
  let over = false;
  const fail = (why) => {
    if (over) return;
    over = true;
    console.warn('the app does not draw:', why);
    draws.failed(String(why)); // from now on the page does
  };
  const link = draws.link ?? phone(draws.way ?? requests, fail, () => over); // tests bring one along
  if (!link) return null;
  const far = new Far(canvas, shaders, link);
  // The app calls with every beat of the screen: when its picture will be seen, and
  // what time it is, both in ms by a clock of its own.
  far.beats = (f) => {
    let ahead = Infinity;
    draws.beat = (t, now) => {
      const by = performance.now() - now;
      if (!(by > ahead && by < ahead + 100)) ahead = by; // some calls take longer to get here
      far.due = t;
      try {
        f(t + ahead);
      } finally {
        far.due = 0;
      }
    };
  };
  return far;
}

const requests = {
  // done(why) is called later, with nothing when all is well; returns the bytes to keep until then
  take(k, bytes, done) {
    const own = bytes.slice();
    fetch(`/far/take/${k}`, { method: 'POST', body: own }).then(async (r) => done(r.ok ? '' : (await r.text()) || r.status), done);
    return own;
  },
  // The answer, or the number of what has not come yet. A page may wait for text
  // only: one letter for each byte.
  read(k, from, body) {
    const q = new XMLHttpRequest();
    q.open('POST', `/far/read/${k}/${from}`, false);
    q.overrideMimeType('text/plain; charset=x-user-defined');
    q.send(body);
    if (q.status === 200) return q.responseText;
    if (q.status === 409) return +q.responseText;
    throw new Error(`the app says ${q.status} ${q.responseText.slice(0, 200)}`);
  },
};

function phone(way, fail, over) {
  const under = new Map(); // on their way: number -> bytes
  let n = 0;
  const send = (bytes) => {
    if (over()) return;
    const k = ++n;
    try {
      const own = way.take(k, bytes, (why) => {
        under.delete(k);
        if (why) fail(why);
      });
      if (own) under.set(k, own);
    } catch (e) {
      fail(e?.message ?? e);
    }
  };
  const read = (bytes, size) => {
    const k = ++n;
    let from = k;
    let body = bytes;
    for (let i = 0; i < 40; i++) {
      const text = way.read(k, from, body);
      if (typeof text === 'string') {
        const got = new Uint8Array(size);
        for (let q = 0; q < size; q++) got[q] = text.charCodeAt(q); // & 255 by itself
        return got;
      }
      // something before it is still on its way: all of it once more, together with this;
      // and again, if some of that has arrived meanwhile
      from = text;
      const all = [];
      for (let q = from; q < k; q++) {
        if (!under.has(q)) throw new Error(`number ${q} is lost`);
        all.push(under.get(q));
      }
      all.push(bytes);
      body = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
      all.reduce((at, b) => (body.set(b, at), at + b.length), 0);
    }
    throw new Error('the app does not answer');
  };

  // Does it work here? Its answer to these is the same, one more each.
  try {
    const some = new Uint32Array([0x7a783672, 1, 0xfffefdfc]);
    const back = new Uint32Array(read(new Uint8Array([SAY.same, some.length, 0, 0, ...new Uint8Array(some.buffer)]), 12).buffer);
    if (some.some((v, i) => back[i] !== (v + 1) >>> 0)) throw new Error(`a wrong answer: ${back}`);
  } catch (e) {
    fail(e?.message ?? e);
    return null;
  }
  return {
    send,
    get sent() {
      return n;
    },
    // has the app done all up to this one?
    through(k) {
      const [first] = under.keys();
      return over() || first === undefined || first > k;
    },
    read(bytes, size) {
      try {
        return read(bytes, size);
      } catch (e) {
        fail(e?.message ?? e);
        return new Uint8Array(size);
      }
    },
  };
}
