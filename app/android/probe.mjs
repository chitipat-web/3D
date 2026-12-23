// Installs the test app on a running emulator or a phone on USB, runs
// app/trial.js inside it, tries the back button and the saved picture.
//   node tools/build-apk.mjs --test zx6r-test.apk
//   node app/android/trial.mjs zx6r-test.apk <folder for the pictures>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const [apk, out] = process.argv.slice(2);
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



const READ = `const V = window.__viewer, r = V.renderer, gl = r.getContext(), c = r.domElement;
  const read = () => { V.composer.render(); const d = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(c.width >> 1, c.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return [...d].join(','); };
  const frame = () => new Promise((f) => requestAnimationFrame(() => setTimeout(f)));`;
setTimeout(() => { say('time is up'); process.exit(1); }, 22 * 60000).unref();
adb('install', '-r', '-g', apk);
await tryFor('the home screen', () => /launcher/i.test(front()), 60);
let blanks = 0;
for (let n = 1; n <= 14; n++) {
  try {
    say('---- start ' + n);
    adb('shell', 'am', 'force-stop', APP);
    if (n % 2) adb('shell', 'pm', 'clear', APP);
    adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity');
    await connect();
    const t = Date.now();
    await tryFor('ready', () => run(`document.documentElement.classList.contains('ready') && window.__viewer.renderer.info.render.frame > 30`), 60);
    const px = await run(`(() => { ${READ} return read(); })()`);
    say('ready after ' + Math.round((Date.now() - t) / 1000) + ' s; pixel ' + px);
    if (!px.endsWith(',0')) continue;
    blanks++;
    say('BLANK ' + blanks + ': ' + await run(`(async () => { ${READ}
      const o = [];
      const w = c.width, h = c.height;
      o.push('attrs ' + JSON.stringify(gl.getContextAttributes()) + ' status ' + gl.checkFramebufferStatus(gl.FRAMEBUFFER));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); const d = new Uint8Array(4); gl.readPixels(5, 5, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); o.push('red clear ' + [...d] + ' err ' + gl.getError());
      await frame(); o.push('next frame ' + read());
      c.width = w + 1; c.height = h; r.state.reset(); await frame(); o.push('one pixel wider ' + read());
      c.width = w; await frame(); o.push('back ' + read());
      c.width = w >> 1; c.height = h >> 1; await frame(); o.push('half ' + read());
      c.width = w; c.height = h; await frame(); o.push('back ' + read());
      const c2 = document.createElement('canvas'); c2.width = 200; c2.height = 200; const g2 = c2.getContext('webgl2', { antialias: true, alpha: false }); g2.clearColor(1, 0, 0, 1); g2.clear(g2.COLOR_BUFFER_BIT); g2.readPixels(5, 5, 1, 1, g2.RGBA, g2.UNSIGNED_BYTE, d); o.push('another canvas ' + [...d]);
      const c3 = document.createElement('canvas'); c3.width = 200; c3.height = 200; const g3 = c3.getContext('webgl2', { antialias: false, alpha: false }); g3.clearColor(1, 0, 0, 1); g3.clear(g3.COLOR_BUFFER_BIT); g3.readPixels(5, 5, 1, 1, g3.RGBA, g3.UNSIGNED_BYTE, d); o.push('another, not smoothed ' + [...d]);
      return o.join('\\n      ');
    })()`));
    for (let k = 1; k <= 3; k++) {
      await run('void setTimeout(() => location.reload(), 300)');
      await wait(3000);
      const again = await tryFor('ready again', async () => { try { return await run(`(() => { if (!(document.documentElement.classList.contains('ready') && window.__viewer?.renderer.info.render.frame > 30)) return ''; ${READ} return read(); })()`); } catch (e) { if (/gone|went away/.test(e.message)) throw e; return ''; } }, 60);
      say('     reload ' + k + ': ' + again);
      if (!again.endsWith(',0')) break;
    }
  } catch (e) { say('failed: ' + e.stack); }
}
say(blanks + ' blank');
process.exit(0);
