// Installs the test app on a running emulator or a phone on USB, runs
// app/trial.js inside it, tries the back button and the saved picture.
//   node tools/build-apk.mjs --test zx6r-test.apk
//   node app/android/trial.mjs zx6r-test.apk <folder for the pictures>
// PART=far: instead, everything that the app draws by itself (FarPlayer.java).
// STACKS=1: notes every 15 s what the app is at (stacks.txt; a simulated phone only).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const [apk, out] = process.argv.slice(2);
const part = process.env.PART || 'all';
const APP = 'io.github.chitipatweb.zx6r';
const slow = +(process.env.SLOW || 1);
const here = import.meta.dirname;
fs.mkdirSync(out, { recursive: true });
const log = fs.createWriteStream(path.join(out, 'trial.log'));
const say = (t) => { console.log(t); log.write(t + '\n'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 40000 }).trim();
const picture = (name) => { fs.writeFileSync(path.join(out, name + '.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 60000 })); };
// all the while, as a phone that hangs tells nothing afterwards
spawn('adb', ['logcat', '-b', 'main,system,crash,kernel'], { stdio: ['ignore', fs.openSync(path.join(out, 'logcat.txt'), 'w'), 'ignore'] }).unref();
let bad = 0;
const ok = (good, what) => { if (!good) bad++; say((good ? 'ok   ' : 'BAD  ') + what); };

const front = () => /topResumedActivity.*|mResumedActivity.*/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[0] ?? '';

const tryFor = async (what, f, sec = 60) => {
  for (const end = Date.now() + sec * 1000 * slow; ;) {
    try { const r = await f(); if (r) return r; } catch (e) { if (Date.now() > end) throw e; }
    if (Date.now() > end) throw new Error('waited too long for ' + what);
    await wait(1000);
  }
};

const alive = () => { try { return adb('shell', 'pidof', APP) || 'gone'; } catch (e) { return e.status === 1 && !e.stderr ? 'gone' : 'no answer from the phone: ' + (e.stderr || e.code); } };
let run; // evaluates on the page
let ended = false;
const sheets = {};
async function connect() {
  const pid = await tryFor('the app', () => adb('shell', 'pidof', APP));
  run = await tryFor('the page', async () => {
    adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
    const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
    const ws = new WebSocket(list.find((p) => p.url.includes('index.html')).webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = ws.onclose = j; });
    const waiting = {};
    let id = 0;
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) waiting[m.id]?.(m);
      else if (m.method === 'Runtime.consoleAPICalled') {
        const t = m.params.args.map((a) => a.value ?? a.description).join(' ');
        if (t.startsWith('BAD')) bad++;
        if (t === 'END') ended = true;
        const piece = /^PICTURE (\w+) (\d+) (.*)/.exec(t); // what the page got, in pieces
        if (piece) {
          if (+piece[2] === 0) sheets[piece[1]] = '';
          return void (sheets[piece[1]] += piece[3]);
        }
        say((m.params.type === 'log' ? '' : m.params.type + ': ') + t);
        if (t.startsWith('STEP ')) try { picture(t.slice(5)); } catch (x) { say('no picture: ' + x.message); }
      } else if (m.method === 'Runtime.exceptionThrown') ok(false, 'error on the page: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      else if (m.method === 'Inspector.targetCrashed') ok(false, 'the page crashed');
    };
    ws.onclose = () => { for (const k in waiting) waiting[k]({ gone: true }); };
    const send = (method, params = {}) => new Promise((r, j) => {
      if (ws.readyState !== WebSocket.OPEN) return j(new Error('the page went away'));
      const n = ++id;
      waiting[n] = (m) => { delete waiting[n]; m.gone ? j(new Error('the page went away')) : r(m); };
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    await send('Runtime.enable');
    await send('Inspector.enable');
    return async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
  });
}

if (process.env.STACKS) {
  try { adb('root'); adb('wait-for-device'); } catch (e) { say('no stacks: ' + e.message); }
  const file = fs.openSync(path.join(out, 'stacks.txt'), 'w');
  const note = () => {
    const pid = alive();
    if (!/^\d+$/.test(pid)) return;
    fs.writeSync(file, `==== ${new Date().toISOString()}\n`);
    spawn('adb', ['shell', `timeout 12 debuggerd -b ${pid}`], { stdio: ['ignore', file, 'ignore'] });
  };
  setInterval(note, 15000).unref();
}
const most = part === 'far' ? 30 : 22;
setTimeout(() => { // the page may never answer
  say('BAD  gave up after ' + most + ' minutes; the app: ' + alive());
  try { picture('stuck'); } catch {}
  process.exit(1);
}, most * 60000).unref(); // some of GitHub's machines are half as fast as the others

// a phone this slow drops a key press that waited five seconds behind the drawing
async function back(what, done) {
  for (let press = 1; ; press++) {
    adb('shell', 'input', 'keyevent', '4');
    try { return await tryFor('back ' + what, done, 8); } catch (e) { if (press === 3) throw e; }
    say('     back again, ' + what);
  }
}

try {
  say('Android ' + adb('shell', 'getprop', 'ro.build.version.release') + '; ' + (adb('shell', 'dumpsys', 'webviewupdate').match(/Current WebView package.*/)?.[0] ?? ''));
  adb('install', '-r', '-g', apk);
  // back has nowhere to go until the phone's own home screen is up
  await tryFor('the home screen', () => /launcher/i.test(front()), 40);
  // drawn without a graphics card one frame takes seconds, which Android would
  // take for a hang: it does not watch the clock on an app being debugged
  adb('shell', 'am', 'set-debug-app', '--persistent', APP); // also after the phone restarts it
  adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity');
  await connect();
  let was = '';
  await tryFor('the page to arrive', async () => {
    try {
      const is = await run(`location.href + ' ' + document.readyState`);
      if (is !== was) say('     ' + (was = is));
      return /index\.html (interactive|complete)$/.test(is);
    } catch (e) {
      say('again: ' + e.message + '; ' + alive());
      if (alive() === 'gone') adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity');
      await connect();
      return false;
    }
  }, 100);
  say(await run('navigator.userAgent'));
  const trial = `window.__slow = ${slow}; window.__part = '${part}'; window.__courses = ${process.env.COURSES ? JSON.stringify(process.env.COURSES.split(' ')) : 'null'}; (async () => { ${fs.readFileSync(path.join(here, '../trial.js'), 'utf8')} })()`;
  if (part === 'far') {
    for (let i = 0; i < 4 && !ended; i++) { // the app begins the page anew on the way
      if (i) {
        await wait(4000);
        await connect();
      }
      await run(trial).catch((e) => { if (!/went away/.test(e.message)) throw e; });
    }
    ok(ended, 'the trial came to its end');
    for (const [name, text] of Object.entries(sheets)) fs.writeFileSync(path.join(out, name + '-sheet.jpg'), Buffer.from(text, 'base64'));
    say(bad ? bad + ' BAD' : 'all good');
    log.end(() => process.exit(bad ? 1 : 0));
    await new Promise(() => {});
  }
  await run(trial);

  const files = await tryFor('the picture on the phone', () => /\d{5,} .*\.png/.exec(adb('shell', 'ls', '-l', '/sdcard/Pictures/ZX-6R/ /sdcard/Android/data/' + APP + '/files/ 2>/dev/null || true'))?.[0], 20);
  ok(true, 'the picture is on the phone: ' + files);
  if (await run('!!window.__film')) {
    const film = await tryFor('the video on the phone', () => /\d{4,} .*\.(mp4|mov)/.exec(adb('shell', 'ls', '-l', '/sdcard/Movies/ZX-6R/ /sdcard/Android/data/' + APP + '/files/ 2>/dev/null || true'))?.[0], 20);
    ok(true, 'the video is on the phone: ' + film);
  }

  // the buttons next: few pixels now, or a key press waits behind the drawing
  await run('window.__viewer.setQuality(0); window.__viewer.renderer.setPixelRatio(0.25)');
  await run(`document.querySelector('#ride-start').click()`);
  await tryFor('the circuit', () => run('window.__viewer.ride.active'), 120);
  await back('out of the ride', () => run('!window.__viewer.ride.active'));
  ok(true, 'back leaves the ride');
  await wait(1500);
  await back('out of the app', () => !front().includes(APP));
  ok(true, 'back again leaves the app');
  adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity');
  await tryFor('the app in front', () => front().includes(APP), 20);
  ok((await run(`document.documentElement.classList.contains('ready')`)), 'and it is still there on return');
} catch (e) {
  ok(false, e.stack);
  try { picture('failed'); } catch {}
}
say(bad ? bad + ' BAD' : 'all good');
log.end(() => process.exit(bad ? 1 : 0));
