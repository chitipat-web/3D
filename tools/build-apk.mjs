// Builds the Android app, app/zx6r-2019.apk: the page with everything it needs
// inside, in a full-screen window (app/android).
//   ANDROID_HOME=… ZX6R_KEY=…/zx6r-app-key.p12 node tools/build-apk.mjs
//   ANDROID_HOME=… node tools/build-apk.mjs --test out.apk   for trying out only
// ANDROID_HOME holds Google's build-tools and platforms. Java 17 or newer.
//
// The key signs the app. Phones accept an update only when it has the same key
// as the app already there, so keep the file safe, and out of this repository.
// Raise app/android/version.txt for every build that is handed out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPage } from './app-page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'app/android');
const at = process.argv.indexOf('--test');
const test = at > 0;
const out = path.resolve(test ? process.argv[at + 1] : path.join(root, 'app/zx6r-2019.apk'));
const PASS = 'zx6r-app'; // only a formality: the file is the secret

const sdk = process.env.ANDROID_HOME;
if (!sdk) throw new Error('set ANDROID_HOME to the Android SDK');
const newest = (dir) => {
  const all = fs.readdirSync(path.join(sdk, dir)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return path.join(sdk, dir, all.at(-1));
};
const bin = newest('build-tools');
const jar = path.join(newest('platforms'), 'android.jar');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zx6r-apk-'));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts });
const tool = (name, args) => run(path.join(bin, name), args);

let key = process.env.ZX6R_KEY;
if (test) {
  key = path.join(tmp, 'test.p12');
  run('keytool', ['-genkeypair', '-keystore', key, '-storetype', 'PKCS12', '-storepass', PASS, '-alias', 'app', '-keyalg', 'EC', '-groupname', 'secp256r1', '-validity', '10000', '-dname', 'CN=test']);
} else if (!key || !fs.existsSync(key)) throw new Error('set ZX6R_KEY to the key file the app was first signed with');

try {
  // ---- the page
  await buildPage(path.join(tmp, 'assets/page'));

  // ---- the app around it
  const version = fs.readFileSync(path.join(src, 'version.txt'), 'utf8').trim();
  tool('aapt2', ['compile', '--dir', path.join(src, 'res'), '-o', path.join(tmp, 'res.zip')]);
  tool('aapt2', ['link', '-I', jar, '--manifest', path.join(src, 'AndroidManifest.xml'), '--java', path.join(tmp, 'gen'), '-A', path.join(tmp, 'assets'), '-o', path.join(tmp, 'app.zip'),
    '--min-sdk-version', '24', '--target-sdk-version', '35', '--version-code', version, '--version-name', version, ...(test ? ['--debug-mode'] : []), path.join(tmp, 'res.zip')]);
  const java = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.java')).map((f) => path.join(dir, f));
  fs.mkdirSync(path.join(tmp, 'classes'));
  run('javac', ['-nowarn', '-source', '11', '-target', '11', '-classpath', jar, '-d', path.join(tmp, 'classes'), ...java(path.join(src, 'java')), ...java(path.join(tmp, 'gen'))]);
  const classes = fs.readdirSync(path.join(tmp, 'classes'), { recursive: true }).filter((f) => f.endsWith('.class')).map((f) => path.join(tmp, 'classes', f));
  tool('d8', ['--release', '--min-api', '24', '--lib', jar, '--output', tmp, ...classes]);
  run('zip', ['-q', '-j', path.join(tmp, 'app.zip'), path.join(tmp, 'classes.dex')]);
  tool('zipalign', ['-f', '-p', '4', path.join(tmp, 'app.zip'), path.join(tmp, 'aligned.apk')]);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  tool('apksigner', ['sign', '--ks', key, '--ks-pass', 'pass:' + PASS, '--v4-signing-enabled', 'false', '--out', out, path.join(tmp, 'aligned.apk')]);
  const print = tool('apksigner', ['verify', '--print-certs', out]).match(/SHA-256 digest: (\w+)/)[1];
  console.log(`wrote ${out}: version ${version}, ${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB, signed by ${print.slice(0, 16)}…`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
