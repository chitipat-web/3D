// The page as the phone apps carry it: one folder with everything it needs,
// asking nothing of the network. Used by build-apk.mjs, which adds what the Android
// app draws with, and for iOS:
//   node tools/app-page.mjs app/ios/page
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function buildPage(page) {
  fs.rmSync(page, { recursive: true, force: true });
  fs.mkdirSync(path.join(page, 'assets/fonts'), { recursive: true });
  await build({ entryPoints: [path.join(root, 'src/viewer.js')], inject: [path.join(root, 'app/older-phones.js')], bundle: true, format: 'iife', minify: true, target: 'es2020', legalComments: 'none', outfile: path.join(page, 'viewer.js'), alias: { 'three/addons': path.join(root, 'node_modules/three/examples/jsm') } });
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const cut = (re, to = '') => {
    if (!re.test(html)) throw new Error('index.html has changed: ' + re);
    html = html.replace(re, to);
  };
  cut(/<link rel="manifest"[^>]*>\n/);
  cut(/(<link rel="(icon|apple-touch-icon)"[^>]*>\n)+/);
  cut(/(<link rel="preconnect"[^>]*>\n)+/);
  cut(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="fonts/ui.css">');
  cut(/<script type="importmap">[\s\S]*?<\/script>\n/);
  cut(/<script type="module" src="\.\/src\/viewer\.js"><\/script>/, '<script src="viewer.js"></script>');
  cut(/(<meta name="viewport" content="[^"]*)"/, '$1, maximum-scale=1, user-scalable=no"');
  // a phone that never updated its WebView: no "inset" before Chrome 87
  const css = html.match(/<style>([\s\S]*?)<\/style>/);
  if (/:(is|where|has)\(/.test(css[1])) throw new Error('an old WebView leaves out a whole rule for ":is(", ":where(" or ":has("');
  // more than eight stops are drawn another way, which the simulated phones with Android 14 and 16 do not survive
  for (const { index } of css[1].matchAll(/-gradient\(/g)) {
    let inside = '';
    for (let i = css[1].indexOf('(', index) + 1, depth = 1; ; i++) {
      depth += css[1][i] === '(' ? 1 : css[1][i] === ')' ? -1 : 0;
      if (!depth) break;
      if (depth === 1) inside += css[1][i]; // of "rgba(1, 2, 3)" only "rgba)" is left
    }
    const parts = inside.split(',').map((part) => part.trim().split(/\s+/));
    if (/deg$|^to$/.test(parts[0][0]) || parts[0].includes('at')) parts.shift();
    const stops = parts.reduce((n, part) => n + Math.max(1, part.length - 1), 0); // a colour with two places counts twice
    if (stops > 8) throw new Error(stops + ' colour stops in one gradient: ' + css[1].slice(index, index + 90));
  }
  const old = await transform(css[1], { loader: 'css', target: 'chrome80', minify: true });
  html = html.replace(css[0], () => `<style>${old.code}</style>`);
  // holding the throttle is not selecting text
  cut(/<\/head>/, '<style>html { touch-action: manipulation; } * { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }</style>\n</head>');
  if (/(src|href)="https?:\/\/(?!github\.com)/.test(html)) throw new Error('the page still loads something from outside');
  fs.writeFileSync(path.join(page, 'index.html'), html);
  fs.copyFileSync(path.join(root, 'assets/studio_small_08_1k.hdr'), path.join(page, 'assets/studio_small_08_1k.hdr'));
  for (const f of fs.readdirSync(path.join(root, 'assets/fonts'))) if (f.endsWith('.woff2')) fs.copyFileSync(path.join(root, 'assets/fonts', f), path.join(page, 'assets/fonts', f));
  fs.cpSync(path.join(root, 'app/fonts'), path.join(page, 'fonts'), { recursive: true });
}

// What goes before the game itself. The shaders in a language of its own are the app's;
// the page only has to know what they ask for (src/far.js).
export function first(page, shaders, ...more) {
  fs.writeFileSync(path.join(page, 'shaders.js'), `window.ZX6RShaders=${JSON.stringify(shaders)};`);
  const file = path.join(page, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const tag = '<script src="viewer.js"></script>';
  if (!html.includes(tag)) throw new Error('index.html has changed: no viewer.js');
  fs.writeFileSync(file, html.replace(tag, [...more, 'shaders.js'].map((f) => `<script src="${f}"></script>`).join('') + tag));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const to = path.resolve(process.argv[2] || path.join(root, 'app/ios/page'));
  await buildPage(to);
  // for FarPlayer.swift, each text once
  const all = JSON.parse(fs.readFileSync(path.join(root, 'app/ios/metal.json'), 'utf8'));
  const texts = [];
  const number = new Map();
  const [known, mine] = [{}, {}];
  for (const [name, { metal, ...rest }] of Object.entries(all)) {
    known[name] = rest;
    mine[name] = { ...rest, values: undefined, metal: metal.map((t) => number.get(t) ?? (number.set(t, texts.push(t) - 1), texts.length - 1)) };
  }
  fs.writeFileSync(path.join(to, 'metal.json'), JSON.stringify({ texts, shaders: mine }));
  first(to, known);
  console.log('wrote', to);
}
