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


const PROBE = `(async () => {
  const V = window.__viewer, r = V.renderer, gl = r.getContext(), c = r.domElement;
  const mean = (d) => { const m = [0, 0, 0, 0]; let mn = 255, mx = 0; for (let i = 0; i < d.length; i += 4) { for (let k = 0; k < 4; k++) m[k] += d[i + k]; mn = Math.min(mn, d[i + 1]); mx = Math.max(mx, d[i + 1]); } return m.map((x) => Math.round(x / d.length * 4)).join(',') + ' green ' + mn + '..' + mx; };
  const read = () => { const w = c.width, h = c.height, d = new Uint8Array(4 * 256 * 256); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels((w - 256) >> 1, (h - 256) >> 1, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, d); return mean(d); };
  const o = { ready: document.documentElement.className, lost: gl.isContextLost(), hidden: document.hidden, canvas: c.width + 'x' + c.height, frame: r.info.render.frame, programs: r.info.programs.length, memory: JSON.stringify(r.info.memory), err0: gl.getError(), storage: JSON.stringify({ ...sessionStorage }) };
  o.badPrograms = r.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.name + ': ' + gl.getProgramInfoLog(p.program) + ' | ' + gl.getShaderInfoLog(p.vertexShader) + ' | ' + gl.getShaderInfoLog(p.fragmentShader)).slice(0, 5);
  o.gtao = V.gtao.enabled; o.bloom = V.bloom.enabled;
  V.composer.render(); o.composer = read(); o.err1 = gl.getError();
  const scene = window.__bike.parent; let top = window.__bike; while (top.parent) top = top.parent;
  const pass = V.composer.passes.map((p) => p.constructor.name + (p.enabled ? '' : '-'));
  o.passes = pass.join(' ');
  o.calls = r.info.render.calls + ' ' + r.info.render.triangles;
  const cam = V.composer.passes[0].camera; o.camera = cam.position.toArray().map((x) => +x.toFixed(2)) + ' aspect ' + cam.aspect + ' fov ' + cam.fov + ' pm ' + cam.projectionMatrix.elements.slice(0, 12).map((x) => +x.toFixed(3));
  const rt = r.getRenderTarget(); r.setRenderTarget(null); r.render(top, cam); o.direct = read(); o.calls2 = r.info.render.calls + ' ' + r.info.render.triangles; o.err2 = gl.getError(); r.setRenderTarget(rt);
  o.env = top.environment && (top.environment.image?.width || top.environment.constructor.name); o.children = top.children.map((x) => x.type + (x.visible ? '' : '-')).join(' ');
  return JSON.stringify(o, null, 1);
})()`;
setTimeout(() => { say('time is up'); process.exit(1); }, 25 * 60000).unref();
adb('install', '-r', '-g', apk);
await tryFor('the home screen', () => /launcher/i.test(front()), 60);
if (process.env.DEBUGAPP) adb('shell', 'am', 'set-debug-app', APP);
for (let n = 1; n <= 7; n++) {
  try {
    say('---- start ' + n);
    adb('shell', 'am', 'force-stop', APP);
    if (n % 2) adb('shell', 'pm', 'clear', APP);
    adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity');
    let size = 0;
    const t = Date.now();
    while (Date.now() - t < 100000) { await wait(12000); picture('start' + n); size = fs.statSync(path.join(out, 'start' + n + '.png')).size; if (size > 200000) break; }
    say((size > 200000 ? 'drawn' : 'BLANK') + ' after ' + Math.round((Date.now() - t) / 1000) + ' s, ' + size);
    await connect();
    say(await run(PROBE));
    if (size <= 200000) {
      await wait(6000); picture('start' + n + '-after'); say('after the probe ' + fs.statSync(path.join(out, 'start' + n + '-after.png')).size);
      const url = await run(`(() => { const V = window.__viewer; V.composer.render(); return V.renderer.domElement.toDataURL('image/png'); })()`);
      fs.writeFileSync(path.join(out, 'start' + n + '-canvas.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
  } catch (e) { say('failed: ' + e.stack); }
}
process.exit(0);
