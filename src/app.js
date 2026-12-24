// The page as an app: installed from the browser, full screen, and there
// without a connection. sw.js keeps the files (tools/build-sw.mjs writes it).
// Only where the page has a manifest: not in the single-file versions.
// Inside the phone apps (app/android, app/ios) the phone is asked through ZX6RApp.
const $ = (sel) => document.querySelector(sel);
const standalone = () => ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;

export const phoneApp = window.ZX6RApp ?? null;
const ua = navigator.userAgent;
// Controls for a thumb. A phone that also reports a mouse or a pen can deny
// having a coarse pointer, so a touchscreen in the app, and the first touch
// anywhere, count as well.
const COARSE = /\(pointer: ?coarse\)/g;
export const hasTouch = matchMedia('(pointer: coarse)').matches || (!!phoneApp && navigator.maxTouchPoints > 0);
function touchLayout() {
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = sheet.cssRules; } catch { /* the typefaces, from elsewhere */ }
    for (const { media } of rules) {
      const text = media ? media.mediaText.replace(COARSE, '(min-width: 1px)') : '';
      if (media && text !== media.mediaText) media.mediaText = text;
    }
  }
}
if (!matchMedia('(pointer: coarse)').matches) {
  if (hasTouch) touchLayout();
  else {
    const first = (e) => {
      if (e.pointerType !== 'touch') return;
      window.removeEventListener('pointerdown', first, true);
      touchLayout();
    };
    window.addEventListener('pointerdown', first, true);
  }
}

const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
// where the browser has the command, when the page cannot ask for it itself
function howTo() {
  if (ios) return ['แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ของเบราว์เซอร์', 'เลื่อนลงมาแล้วเลือก “เพิ่มไปยังหน้าจอโฮม”', 'แตะ “เพิ่ม” แล้วเปิดจากไอคอนที่หน้าจอโฮม'];
  if (android) return ['เปิดเมนูของเบราว์เซอร์ (จุดสามจุด)', 'เลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก”', 'เปิดจากไอคอนที่หน้าจอหลัก'];
  if (/Firefox/.test(ua)) return ['Firefox บนคอมพิวเตอร์อาจติดตั้งแอปจากเว็บไม่ได้', 'เปิดหน้านี้ใน Chrome หรือ Edge แล้วกดปุ่มนี้อีกครั้ง'];
  if (/^((?!Chrom|Edg).)*Safari/.test(ua)) return ['เปิดเมนูไฟล์ (File) ของ Safari', 'เลือก “เพิ่มไปยัง Dock” (Add to Dock)'];
  return ['กดไอคอนติดตั้งท้ายแถบที่อยู่เว็บ', 'หรือเปิดเมนูของเบราว์เซอร์แล้วเลือก “ติดตั้งแอป”'];
}

// the app file, for Android
const FILE_STEPS = ['กด “ดาวน์โหลดแอป” แล้วเปิดไฟล์ที่ได้', 'ถ้าเครื่องถาม ให้อนุญาตเบราว์เซอร์ติดตั้งแอป แล้วกดย้อนกลับ', 'กด “ติดตั้ง”'];

// busy(): riding, so not the moment to start again
export function setUpApp({ say, busy }) {
  if (!$('link[rel="manifest"]') || !('serviceWorker' in navigator) || !isSecureContext) return;
  const button = $('#install');
  const help = $('#install-help');
  let ask = null; // the browser's own question, once it is ready to be asked
  const show = () => { button.hidden = standalone(); };
  show();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ask = e;
    show();
  });
  window.addEventListener('appinstalled', () => {
    ask = null;
    button.hidden = true;
    help.close?.();
    say('ติดตั้งแล้ว เปิดได้จากไอคอนบนเครื่อง');
  });
  const browserWay = async () => {
    if (ask) {
      const e = ask;
      ask = null; // each can be asked once
      e.prompt();
      await e.userChoice.catch(() => {});
      return;
    }
    $('#install-steps').innerHTML = howTo().map((t) => `<li>${t}</li>`).join('');
    if (!help.open) help.showModal();
  };
  button.addEventListener('click', () => {
    if (!android) return browserWay();
    $('#install-file').hidden = false;
    $('#install-steps').innerHTML = FILE_STEPS.map((t) => `<li>${t}</li>`).join('');
    help.showModal();
  });
  $('#install-browser').addEventListener('click', () => {
    $('#install-file').hidden = true;
    if (ask) help.close();
    browserWay();
  });

  // ---- keeping the files, and changing to new ones
  const { serviceWorker } = navigator;
  const had = !!serviceWorker.controller;
  let touched = false;
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => (touched = true), { once: true, capture: true });
  const fresh = $('#fresh');
  const using = () => touched || busy();
  const notice = (press) => {
    fresh.hidden = false;
    fresh.onclick = () => {
      fresh.disabled = true;
      press();
    };
  };
  let again = false;
  const reload = () => {
    if (again) return;
    again = true;
    location.reload();
  };
  serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return; // the first time there is nothing to change
    // another window may have asked for it: never in the middle of a ride
    if (fresh.disabled || !using()) reload();
    else notice(reload);
  });
  // the old worker can be busy just then, so ask until it has made way
  const change = (worker, left = 20) => {
    if (worker.state !== 'installed' || !left) return;
    worker.postMessage('change');
    setTimeout(change, 700, worker, left - 1);
  };
  const offer = (worker) => {
    if (!had) return;
    // just opened: change at once, otherwise when asked to
    if (using()) notice(() => change(worker));
    else change(worker);
  };
  const start = async () => {
    const reg = await serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const follow = (worker) => worker?.addEventListener('statechange', () => worker.state === 'installed' && offer(worker));
    if (reg.waiting) offer(reg.waiting);
    follow(reg.installing); // the browser can be ahead of us
    reg.addEventListener('updatefound', () => follow(reg.installing));
    // ask for news now, and when an app left open is brought back
    let asked = 0;
    const look = () => {
      if (document.hidden || Date.now() - asked < 6e5) return;
      asked = Date.now();
      reg.update().catch(() => {}); // no connection
    };
    look();
    document.addEventListener('visibilitychange', look);
    // the typefaces come from elsewhere: keep the ones this device was given
    const { active } = await serviceWorker.ready;
    await document.fonts.ready;
    active.postMessage({ keep: performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) });
  };
  start().catch(() => {}); // still a page like any other
}

// ---------------------------------------------------------------- while riding
let lock = null;
async function awake() {
  try {
    lock = await navigator.wakeLock.request('screen');
  } catch {} // not everywhere, and not on a low battery
}
const full = () => document.fullscreenElement || document.webkitFullscreenElement;
export const canFill = () => !phoneApp && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
export async function fill(on = !full()) {
  const page = document.documentElement;
  try {
    if (on) await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen());
    else await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
  } catch {} // not allowed here
}
export const filled = () => !!full();
// the screen stays on for as long as `on` says so
export function stayAwake(on) {
  stayAwake.on = on;
  if (phoneApp) phoneApp.awake(on);
  else if (on) awake();
  else {
    lock?.release().catch(() => {});
    lock = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && stayAwake.on && !phoneApp) awake();
});

// ---------------------------------------------------------- saving from the app
// The app takes a file in pieces, as text. Says where it is, 'share' when the
// phone asks where to put it, or '' if it failed.
export async function keepFile(name, blob) {
  if (!(await phoneApp.save(name, blob.type || 'application/octet-stream'))) return '';
  const PIECE = 3 << 18; // a multiple of 3, so that the pieces join
  let good = true;
  for (let at = 0, n = 1; good && at < blob.size; at += PIECE, n++) {
    const bytes = new Uint8Array(await blob.slice(at, at + PIECE).arrayBuffer()); // a video can be large
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x6000) text += btoa(String.fromCharCode(...bytes.subarray(i, i + 0x6000)));
    good = await phoneApp.add(text);
    if (n % 12 === 0) await new Promise((r) => setTimeout(r)); // let the page move
  }
  return phoneApp.end(good);
}
