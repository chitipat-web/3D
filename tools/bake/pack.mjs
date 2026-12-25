// Puts the baked pictures together for the page, in src/baked/:
//   node tools/bake/pack.mjs <folder with the .bin files>
// Only what is in the folder is made anew.
// Grey planes as WebP, written into modules, so that every version of the page
// (web, one file, phone apps) carries them the same way.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CELL, KINDS } from './trees.mjs';
import { SKY } from './sky.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const from = path.resolve(process.argv[2] || 'bake-out');
const to = path.join(root, 'src/baked');
fs.mkdirSync(to, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage();
// planes: one (grey) or three (colour) of w x h bytes; shrink: by this much
const webp = async (planes, w, h, quality, shrink = 1) => {
  const b64 = planes.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength).toString('base64'));
  return page.evaluate(async ([b, w, h, quality, shrink]) => {
    const p = b.map((s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
    const c = new OffscreenCanvas(w, h);
    const g = c.getContext('2d');
    const im = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      for (let q = 0; q < 3; q++) im.data[i * 4 + q] = p[q % p.length][i];
      im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    let k = c;
    if (shrink > 1) {
      k = new OffscreenCanvas(w / shrink, h / shrink);
      const d = k.getContext('2d');
      d.imageSmoothingQuality = 'high';
      d.drawImage(c, 0, 0, w / shrink, h / shrink);
    }
    const blob = await k.convertToBlob({ type: 'image/webp', quality });
    const u = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(s);
  }, [b64, w, h, quality, shrink]);
};
const write = (name, note, out) => {
  const text = `// ${note}\n// Made by tools/bake; do not edit.\nexport default ${JSON.stringify(out, null, 1).replace(/"(\w+)":/g, '$1:')};\n`;
  fs.writeFileSync(path.join(to, name), text);
  console.log(name, Math.round(text.length / 1024), 'KB:', Object.entries(out).map(([k, v]) => (typeof v === 'string' ? `${k} ${Math.round(v.length / 1365)}` : '')).join(' '));
};

const have = (name) => fs.existsSync(path.join(from, name));

if (KINDS.every((k) => have(`tree-${k}.bin`))) { // trees: four across, two down
  const [cw, ch] = CELL;
  const [W, H] = [cw * 4, ch * 2];
  const planes = Array.from({ length: 8 }, () => new Uint8Array(W * H));
  KINDS.forEach((kind, k) => {
    const b = fs.readFileSync(path.join(from, `tree-${kind}.bin`));
    const [x, y] = [(k % 4) * cw, Math.floor(k / 4) * ch];
    planes.forEach((p, q) => { for (let r = 0; r < ch; r++) p.set(b.subarray(q * cw * ch + r * cw, q * cw * ch + (r + 1) * cw), (y + r) * W + x); });
  });
  write('trees.js', 'The trees: what they cover, their colour, and the sun from four sides.', {
    size: [W, H],
    cover: await webp([planes[0]], W, H, 0.5),
    colour: await webp(planes.slice(1, 4), W, H, 0.85, 2),
    front: await webp([planes[4]], W, H, 0.3),
    left: await webp([planes[5]], W, H, 0.25),
    right: await webp([planes[6]], W, H, 0.25),
    back: await webp([planes[7]], W, H, 0.25),
  });
}
if (have('trees3.bin')) { // trees in the round: tufts, two of a kind side by side, four across and four down
  const N = 256;
  const W = N * 4;
  const all = fs.readFileSync(path.join(from, 'trees3.bin'));
  const planes = Array.from({ length: 8 }, (_, q) => {
    const p = new Uint8Array(W * W);
    for (let k = 0; k < 16; k++) for (let r = 0; r < N; r++) {
      const at = (k * 8 + q) * N * N + r * N;
      p.set(all.subarray(at, at + N), (Math.floor(k / 4) * N + r) * W + (k % 4) * N);
    }
    return p;
  });
  const kinds = JSON.parse(fs.readFileSync(path.join(from, 'trees3.json'), 'utf8'));
  const short = (a) => Buffer.from(Int16Array.from(a).buffer).toString('base64');
  const kind = Object.fromEntries(Object.entries(kinds).map(([k, { high, bark, rust, ...lists }]) => [k, { high, bark, rust, ...Object.fromEntries(Object.entries(lists).map(([n, a]) => [n, short(a)])) }]));
  write('trees3.js', 'Trees in the round: their limbs, where their tufts of leaves are, and pictures of these.', {
    size: [W, W],
    kind,
    cover: await webp([planes[0]], W, W, 0.5),
    colour: await webp(planes.slice(1, 4), W, W, 0.8, 2),
    front: await webp([planes[4]], W, W, 0.25, 2),
    left: await webp([planes[5]], W, W, 0.2, 2),
    right: await webp([planes[6]], W, W, 0.2, 2),
    back: await webp([planes[7]], W, W, 0.2, 2),
  });
}
if (have('grass.bin')) { // two across and four down, then the row of short grass
  const all = fs.readFileSync(path.join(from, 'grass.bin'));
  const planes = (list, W, H, w, h, across) => {
    const p = Array.from({ length: 4 }, () => new Uint8Array(W * H));
    list.forEach((b, k) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 4; q++) p[q][(Math.floor(k / across) * h + y) * W + (k % across) * w + x] = b[(y * w + x) * 4 + q]; });
    return p;
  };
  const n = 512 * 256 * 4;
  const sheet = planes(Array.from({ length: 8 }, (_, k) => all.subarray(k * n, (k + 1) * n)), 1024, 1024, 512, 256, 2);
  const row = planes([all.subarray(8 * n)], 1024, 128, 1024, 128, 1);
  write('grass.js', 'Grass and weeds, from scans of Poly Haven (CC0): what they cover and their colour.', {
    size: [1024, 1024],
    row: [1024, 128],
    cover: await webp([sheet[3]], 1024, 1024, 0.55),
    colour: await webp(sheet.slice(0, 3), 1024, 1024, 0.72),
    rowCover: await webp([row[3]], 1024, 128, 0.55),
    rowColour: await webp(row.slice(0, 3), 1024, 128, 0.7),
  });
}
if (have('bikes.bin')) { // six views of each of the three
  const [w, h, W, H] = [256, 170, 1536, 512];
  const all = fs.readFileSync(path.join(from, 'bikes.bin'));
  const p = Array.from({ length: 4 }, () => new Uint8Array(W * H));
  for (let k = 0; k < 18; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 4; q++) p[q][(Math.floor(k / 6) * h + y) * W + (k % 6) * w + x] = all[(k * w * h + y * w + x) * 4 + q];
  write('bikes.js', 'The bikes as they stand in the pits, from six sides: what they cover and their colour.', { size: [W, H], cover: await webp([p[3]], W, H, 0.6), colour: await webp(p.slice(0, 3), W, H, 0.8) });
}
if (have('sky.bin')) { // clouds: top row is the zenith
  const [W, H] = SKY;
  const b = fs.readFileSync(path.join(from, 'sky.bin'));
  const a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const most = [1, 1, 0.45, 0.8];
  const plane = (q) => { const p = new Uint8Array(W * H); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) p[(H - 1 - r) * W + c] = Math.round(255 * Math.min(1, a[(r * W + c) * 4 + q] / most[q]) ** (q > 1 ? 0.5 : 1)); return p; };
  write('sky.js', 'Clouds: how much they hide, light from the sky, and from a high and a low sun.', {
    size: [W, H],
    most,
    cover: await webp([plane(0)], W, H, 0.55),
    sky: await webp([plane(1)], W, H, 0.5),
    high: await webp([plane(2)], W, H, 0.5),
    low: await webp([plane(3)], W, H, 0.5),
  });
}
await browser.close();
