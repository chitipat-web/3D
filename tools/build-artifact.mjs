// Build a single-file page for publishing: bundles src/viewer.js (three.js
// stays external, loaded from the CDN via the import map) and inlines it
// into the head/body sections of index.html.
//   node tools/build-artifact.mjs [out]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || path.join(root, 'dist', 'zx6r-viewer.html');
const res = await build({
  entryPoints: [path.join(root, 'src/viewer.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  write: false,
  external: ['three', 'three/addons/*'],
  target: 'es2020',
  legalComments: 'none',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const pick = (tag) => {
  const a = html.indexOf(`<!-- artifact:${tag} -->`);
  const b = html.indexOf(`<!-- /artifact:${tag} -->`);
  if (a < 0 || b < 0) throw new Error('missing section ' + tag);
  return html.slice(a + `<!-- artifact:${tag} -->`.length, b).trim();
};
// The artifact host does not serve .hdr files, so the studio HDRI goes next
// to the page as base64 text (publish it at HDR_TXT) and the viewer decodes it.
const HDR_TXT = 'assets/studio_small_08_1k.hdr.txt';
// Pages there cannot reach a server, so no racing with friends either.
const hdrHint = `<script>window.__ZX6R_HDR_TXT = '${HDR_TXT}'; window.__ZX6R_ALONE = true;</script>`;
const search = '<meta name="claude:search" content="Motorcycle racing game and interactive 3D model of the 2019 Kawasaki Ninja ZX-6R (ZX636G), with Thai labels. Opens on a title screen with the bike in a dark garage lit by hexagon lamps. Turn and zoom the bike, pull its parts apart, read notes on 13 parts, start the engine with sound, switch between the green KRT and grey liveries, fit 12 aftermarket parts one by one (titanium slip-on exhaust, tail tidy, tall windscreen, single-seat cowl, CNC levers, crash protection, steering damper, winglets, carbon parts, tank pads, forged wheels, gold chain) in several colours, see the specifications and dimensions, or ride it round a race track: throttle, brakes, steering with lean, gears, engine sound, lap times, an animated rider in race leathers who tucks in and hangs off in corners, four cameras, keyboard or touch controls, and an autopilot.">';
const head = pick('head').replace('</title>', `</title>\n${search}`);
const page = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
</head>
<body>
${pick('body')}
${hdrHint}
<script type="module">
${js}</script>
</body>
</html>
`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, page);
const hdrOut = path.join(path.dirname(out), path.basename(HDR_TXT));
fs.writeFileSync(hdrOut, fs.readFileSync(path.join(root, 'assets/studio_small_08_1k.hdr')).toString('base64'));
console.log('wrote', out, (page.length / 1024).toFixed(1), 'KB');
console.log('wrote', hdrOut, '-> publish as', HDR_TXT);
