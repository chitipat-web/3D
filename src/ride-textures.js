// Textures of the circuit, all painted here: asphalt, grass, gravel, paint,
// tyres, wire, trees and people.
import * as THREE from 'three';

let seed = 1;
export const reseed = (v) => { seed = v; };
export const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
export const span = (a, b) => a + rnd() * (b - a);
export const smooth = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------- textures
// tileable value noise, 0..1
function noiseTile(size, cells, octaves = 4, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= gain) {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    const lo = new Int32Array(size);
    const hi = new Int32Array(size);
    const mix = new Float32Array(size);
    for (let x = 0; x < size; x++) {
      const f = (x / size) * cells;
      lo[x] = Math.floor(f);
      hi[x] = (lo[x] + 1) % cells;
      mix[x] = smooth(f - lo[x]);
    }
    for (let y = 0, k = 0; y < size; y++) {
      const [a, b, t] = [lo[y] * cells, hi[y] * cells, mix[y]];
      for (let x = 0; x < size; x++, k++) {
        const [l, h, m] = [lo[x], hi[x], mix[x]];
        const p = g[a + l] + (g[a + h] - g[a + l]) * m;
        const q = g[b + l] + (g[b + h] - g[b + l]) * m;
        out[k] += (p + (q - p) * t) * amp;
      }
    }
    sum += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

export function texture(c, { repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// paint a canvas pixel by pixel: f(i, x, y) -> [r, g, b]
function paint(size, f) {
  const [c, g] = canvas(size, size);
  const im = g.createImageData(size, size);
  const px = im.data;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const v = f(i, x, y);
    px[i * 4] = v[0];
    px[i * 4 + 1] = v[1];
    px[i * 4 + 2] = v[2];
    px[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return [c, g];
}

export const ROAD_TILE = 14; // metres of road per texture repeat

// Road surface: colour and, for the light catching the stones, height.
// road: with the white lines and the joint between the two lanes; plain: without
export function asphalt(size, tone = 100) {
  const n = noiseTile(size, 8, 5);
  const fine = noiseTile(size, size / 4, 2, 0.8);
  const grain = Float32Array.from({ length: size * size }, rnd);
  const [c, g] = paint(size, (i) => {
    // pale and dark stones in the binder
    const stone = grain[i] > 0.93 ? 26 : grain[i] < 0.1 ? -20 : 0;
    const v = tone + (n[i] - 0.5) * 16 + (fine[i] - 0.5) * 36 + (grain[i] - 0.5) * 22 + stone;
    return [v, v * 0.995, v * 0.985];
  });
  const px = size / 12;
  const [pc, pg] = canvas(size / 2, size / 2);
  pg.drawImage(c, 0, 0, size / 2, size / 2);
  {
    // streaks left by the paving machine, and the joint in the middle
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '20,20,22' : '170,168,164'},${span(0.015, 0.05)})`;
      g.fillRect(rnd() * size, 0, span(1, 9), size);
    }
    g.fillStyle = 'rgba(24,24,26,.5)';
    for (let y = 0; y < size; y += 8) g.fillRect(size / 2 - 1 + Math.sin(y * 0.02) * 1.5 + span(-0.6, 0.6), y, span(1.5, 3), 8);
    // white edge lines, a little worn
    for (const s of [-1, 1]) {
      g.fillStyle = 'rgba(232,232,226,.95)';
      g.fillRect(size / 2 + s * 5.72 * px - 0.075 * px, 0, 0.15 * px, size);
      g.fillStyle = 'rgba(90,90,90,.35)';
      for (let k = 0; k < 420; k++) g.fillRect(size / 2 + s * 5.72 * px + span(-0.075, 0.06) * px, rnd() * size, span(0.6, 2), span(1, 5));
    }
  }
  const [bc] = paint(size, (i) => {
    const v = 128 + (grain[i] - 0.5) * 120 + (fine[i] - 0.5) * 150;
    return [v, v, v];
  });
  const bump = texture(bc, { aniso: 8 });
  bump.colorSpace = THREE.NoColorSpace;
  return { road: { map: texture(c, { aniso: 16 }), bumpMap: bump }, plain: { map: texture(pc), bumpMap: bump } };
}

// Rubber laid down on the racing line: streaks that thin out to both sides.
export function rubber() {
  const [c, g] = canvas(256, 512);
  for (let k = 0; k < 520; k++) {
    const u = 0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.3;
    const a = span(0.03, 0.16);
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = span(1, 7);
    const y = rnd() * 512;
    const l = span(60, 400);
    for (const o of [0, -512]) {
      g.beginPath();
      g.moveTo(u * 256, y + o);
      g.lineTo(u * 256 + span(-3, 3), y + l + o);
      g.stroke();
    }
  }
  const t = texture(c);
  t.premultiplyAlpha = false;
  return t;
}

export function grass(size) {
  const n = noiseTile(size, 6, 6, 0.62);
  const m = noiseTile(size, 4, 3);
  const [c, g] = paint(size, (i) => {
    const v = 0.9 + (n[i] - 0.5) * 0.42 + (rnd() - 0.5) * 0.2;
    const dry = Math.max(0, m[i] - 0.45) * 0.9;
    return [(96 + dry * 60) * v, (122 + dry * 22) * v, (62 + dry * 22) * v];
  });
  for (let k = 0; k < size * 9; k++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const l = span(0.35, 1);
    g.strokeStyle = `rgba(${Math.round(70 + 74 * l)},${Math.round(92 + 72 * l)},${Math.round(42 + 40 * l)},.4)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + span(-3, 3), y - span(2, 6));
    g.stroke();
  }
  return texture(c);
}

// raked gravel; the furrows run along the road
export function gravel(size) {
  const n = noiseTile(size, 10, 4, 0.7);
  const wave = noiseTile(size, 4, 2);
  const [c, g] = paint(size, (i, x) => {
    const furrow = Math.sin((x / size) * Math.PI * 2 * 14 + (wave[i] - 0.5) * 5) * 0.06;
    const v = 0.76 + furrow + (n[i] - 0.5) * 0.42 + (rnd() - 0.5) * 0.32;
    return [200 * v, 186 * v, 160 * v];
  });
  for (let k = 0; k < size * 9; k++) {
    const l = span(0.5, 1.16);
    const x = rnd() * size;
    const y = rnd() * size;
    const r = span(1, 2.6);
    g.fillStyle = 'rgba(70,62,50,.35)';
    g.fillRect(x + 0.8, y + 0.8, r, r);
    g.fillStyle = `rgba(${196 * l},${184 * l},${162 * l},.9)`;
    g.fillRect(x, y, r, r);
  }
  return texture(c);
}

// painted kerb: u across it, v along, red and white blocks
export function kerb() {
  const [c, g] = canvas(128, 512);
  g.fillStyle = '#e4e2dc';
  g.fillRect(0, 0, 128, 512);
  g.fillStyle = '#b1261f';
  g.fillRect(0, 0, 128, 256);
  // shallow ribs across it
  for (let y = 0; y < 512; y += 32) {
    g.fillStyle = 'rgba(0,0,0,.16)';
    g.fillRect(0, y, 128, 4);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(0, y + 4, 128, 4);
  }
  // rubber from tyres that ran over it, most of it near the road
  for (let k = 0; k < 160; k++) {
    g.fillStyle = `rgba(26,24,24,${span(0.03, 0.14)})`;
    g.fillRect(rnd() * rnd() * 110, rnd() * 512, span(2, 9), span(40, 220));
  }
  for (let k = 0; k < 1500; k++) {
    g.fillStyle = `rgba(${rnd() < 0.6 ? '40,36,34' : '235,230,224'},${span(0.03, 0.16)})`;
    g.fillRect(rnd() * 128, rnd() * 512, span(1, 5), span(1, 6));
  }
  return texture(c);
}

// green paint on concrete, worn, with a pale edge
export function paintedStrip(col = '#2f7a35') {
  const [c, g] = canvas(128, 512);
  g.fillStyle = col;
  g.fillRect(0, 0, 128, 512);
  for (let k = 0; k < 2600; k++) {
    g.fillStyle = `rgba(${rnd() < 0.55 ? '20,40,20' : '170,176,160'},${span(0.02, 0.12)})`;
    g.fillRect(rnd() * 128, rnd() * 512, span(1, 9), span(1, 12));
  }
  g.fillStyle = 'rgba(30,30,28,.4)';
  for (const y of [0, 256]) g.fillRect(0, y, 128, 2);
  return texture(c);
}

// Wall of old tyres, four high: the side that faces the road for u below 0.62,
// their tops above. v: 8 tyres to a tile.
export function tyres(colours = ['#17181a', '#17181a', '#e2e1dc', '#e2e1dc', '#4aa51c', '#4aa51c', '#17181a', '#17181a']) {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#060607';
  g.fillRect(0, 0, S, S);
  const W = S * 0.62;
  const h = W / 4;
  const w = S / 8;
  for (let y = 0; y < 8; y++) {
    for (let k = 0; k < 4; k++) {
      const x = k * h;
      const tone = span(0.82, 1.08);
      g.save();
      g.beginPath();
      g.roundRect(x + 2, y * w + 1, h - 3, w - 2, 13);
      g.clip();
      g.fillStyle = colours[y];
      g.fillRect(x, y * w, h, w);
      // round body: darker towards both ends and at the bottom
      for (const [x0, y0, x1, y1, stops] of [
        [x, y * w, x, y * w + w, [[0, 0.75], [0.3, 0.1], [0.55, 0], [1, 0.8]]],
        [x, 0, x + h, 0, [[0, 0.7], [0.35, 0.1], [0.75, 0], [1, 0.45]]],
      ]) {
        const q = g.createLinearGradient(x0, y0, x1, y1);
        for (const [t, a] of stops) q.addColorStop(t, `rgba(4,4,6,${Math.min(1, a * tone)})`);
        g.fillStyle = q;
        g.fillRect(x, y * w, h, w);
      }
      g.fillStyle = 'rgba(0,0,0,.4)';
      for (let q = 0.3; q < 0.8; q += 0.16) g.fillRect(x + q * h, y * w, 2.5, w);
      g.restore();
    }
    // the top one from above
    const [cx, cy] = [W + (S - W) / 2, (y + 0.5) * w];
    for (const [r, f] of [[1, colours[y]], [0.86, '#1d1e20'], [0.52, '#050506']]) {
      g.fillStyle = f;
      g.beginPath();
      g.ellipse(cx, cy, ((S - W) / 2 - 2) * r, (w / 2 - 1) * r, 0, 0, 7);
      g.fill();
    }
  }
  return texture(c);
}

// wire mesh, 2 m to a tile
export function wire() {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(206,212,216,.85)';
  g.beginPath();
  for (let k = -S; k < S * 2; k += S / 20) {
    g.moveTo(k, 0);
    g.lineTo(k + S, S);
    g.moveTo(k, S);
    g.lineTo(k + S, 0);
  }
  g.stroke();
  g.strokeStyle = 'rgba(220,225,228,1)';
  g.lineWidth = 3;
  for (const y of [2, S / 2, S - 2]) {
    g.beginPath();
    g.moveTo(y, 0);
    g.lineTo(y, S);
    g.stroke();
  }
  return texture(c);
}

// a clump of grass to stand up on a card
export function tuft() {
  const W = 128;
  const H = 96;
  const [c, g] = canvas(W, H);
  g.lineCap = 'round';
  for (let k = 0; k < 150; k++) {
    const l = k / 150;
    const x = W / 2 + (rnd() + rnd() - 1) * W * 0.4;
    const top = H - span(0.35, 0.95) * H * (1 - Math.abs(x / W - 0.5) * 1.1);
    const v = 0.5 + l * 0.6;
    const dry = rnd() < 0.2 ? 34 : 0;
    g.strokeStyle = `rgb(${(92 + dry) * v},${(120 + dry * 0.5) * v},${(52 + dry * 0.4) * v})`;
    g.lineWidth = span(1.2, 2.6);
    g.beginPath();
    g.moveTo(x, H + 2);
    g.quadraticCurveTo(x + span(-4, 4), (H + top) / 2, x + span(-20, 20), top);
    g.stroke();
  }
  const t = texture(c, { repeat: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function concrete(size = 512, tone = 176) {
  const n = noiseTile(size, 5, 5);
  const [c, g] = paint(size, (i) => {
    const v = tone + (n[i] - 0.5) * 44 + (rnd() - 0.5) * 14;
    return [v, v * 0.99, v * 0.965];
  });
  // stains running down from the top
  for (let k = 0; k < 26; k++) {
    g.fillStyle = `rgba(60,56,50,${span(0.02, 0.07)})`;
    g.fillRect(rnd() * size, 0, span(2, 10), span(0.2, 1) * size);
  }
  return texture(c);
}

// back wall of a pit garage with its team's colours, tools, tyres and a bike
// under a cover; four of them side by side
export function garage() {
  const W = 512;
  const [c, g] = canvas(W * 4, 256);
  const teams = [['#1c1e21', '#6fce22'], ['#e8e9ea', '#1c1e21'], ['#1b3c7a', '#f2f2f0'], ['#7a1c1c', '#f0ece4']];
  teams.forEach(([bg, fg], k) => {
    const x = k * W;
    g.fillStyle = bg;
    g.fillRect(x, 0, W, 256);
    g.fillStyle = fg;
    g.fillRect(x, 40, W, 9);
    g.font = 'italic 800 30px Kanit, Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(['KRT', 'RACING', 'TEAM 36', 'NINJA CUP'][k], x + W / 2, 88);
    // light from the ceiling
    const q = g.createLinearGradient(0, 0, 0, 256);
    q.addColorStop(0, 'rgba(255,255,255,.34)');
    q.addColorStop(0.5, 'rgba(0,0,0,0)');
    q.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = q;
    g.fillRect(x, 0, W, 256);
    // benches, screens and stacks of tyres
    for (let j = 0; j < 5; j++) {
      const bx = x + 14 + j * 100;
      g.fillStyle = ['#8e1f1f', '#3a3e43', '#c4c7c9'][Math.floor(rnd() * 3)];
      g.fillRect(bx, 176, 84, 66);
      g.fillStyle = 'rgba(0,0,0,.35)';
      for (let d = 0; d < 4; d++) g.fillRect(bx + 4, 186 + d * 14, 76, 2);
      if (rnd() < 0.6) {
        g.fillStyle = '#0c1014';
        g.fillRect(bx + 18, 132, 50, 32);
        g.fillStyle = '#5f9ec4';
        g.fillRect(bx + 21, 135, 44, 26);
      }
    }
    g.fillStyle = '#0b0b0c';
    for (let j = 0; j < 4; j++) for (const tx of [x + 118, x + 392]) {
      g.beginPath();
      g.roundRect(tx, 226 - j * 17, 48, 16, 6);
      g.fill();
    }
    // the bike on its stand
    const bx = x + 256;
    g.fillStyle = '#0a0a0b';
    for (const d of [-44, 44]) {
      g.beginPath();
      g.arc(bx + d, 228, 21, 0, 7);
      g.fill();
    }
    g.fillStyle = fg;
    g.beginPath();
    g.moveTo(bx - 62, 178);
    g.quadraticCurveTo(bx - 20, 190, bx + 6, 172);
    g.quadraticCurveTo(bx + 34, 160, bx + 58, 186);
    g.lineTo(bx + 30, 226);
    g.lineTo(bx - 26, 226);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(bx - 26, 204, 54, 22);
  });
  return texture(c);
}

// A tree painted leaf by leaf, dark ones behind and lit ones in front.
// Returned as a data texture so the clear pixels can keep a green colour and
// the mip levels get no dark fringe.
// kind: 0 broad, 1 tall, 2 conifer, 3 bush
export function tree(kind) {
  const W = 384;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.strokeStyle = '#4a3d31';
  g.lineCap = 'round';
  const limb = (x, y, a, l, w) => {
    const x2 = x + Math.cos(a) * l;
    const y2 = y - Math.sin(a) * l;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    if (w > 2.4) for (const s of [-1, 1]) limb(x2, y2, a + s * span(0.25, 0.65), l * span(0.6, 0.85), w * 0.62);
  };
  if (kind < 3) limb(W / 2, H, Math.PI / 2, H * 0.24, kind === 2 ? 9 : 13);
  const tint = [[0.92, 0.93, 1.12], [1.05, 0.97, 1.02], [0.76, 0.86, 1.06], [0.98, 0.98, 0.98]][kind];
  const blobs = [];
  const count = kind === 2 ? 60 : 44;
  for (let k = 0; k < count; k++) {
    if (kind === 2) {
      // conifer: tiers that narrow to the top
      const t = k / count;
      const half = (1 - t) ** 0.85 * W * 0.33 + 6;
      blobs.push([W / 2 + span(-1, 1) * half, H * 0.86 - t * H * 0.82, 16 + (1 - t) * 26, 9 + (1 - t) * 10]);
    } else {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      const [rx, ry, cy] = [[0.38, 0.28, 0.35], [0.3, 0.33, 0.37], , [0.38, 0.36, 0.56]][kind];
      blobs.push([W / 2 + Math.cos(a) * r * rx * W, H * cy + Math.sin(a) * r * ry * H, span(30, 52), span(24, 40)]);
    }
  }
  for (let pass = 0; pass < 3; pass++) for (const [bx, by, rx, ry] of blobs) {
    for (let k = 0; k < (kind === 2 ? 42 : 70); k++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * (1 - pass * 0.13);
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r;
      // light from the upper left
      const lit = 0.34 + pass * 0.2 + (-dy * 0.24 - dx * 0.13) + (0.55 - by / H) * 0.32 + span(-0.1, 0.1);
      const v = Math.max(0.16, Math.min(1.15, lit));
      g.fillStyle = `rgb(${Math.round(112 * v * tint[0])},${Math.round(142 * v * tint[1])},${Math.round(58 * v * tint[2])})`;
      g.beginPath();
      g.ellipse(bx + dx * rx, by + dy * ry, span(2, 5.4), span(1.4, 3.2), rnd() * 3, 0, 7);
      g.fill();
    }
  }
  const im = g.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const j = ((H - 1 - y) * W + x) * 4;
    const a = im[i + 3];
    if (a > 40) data.set([im[i], im[i + 1], im[i + 2], a], j);
    else data.set([58 * tint[0], 74 * tint[1], 32 * tint[2], a], j);
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// a row of people sitting; now and then an empty seat
export function crowd() {
  const [c, g] = canvas(2048, 96);
  const shirts = ['#5cb81c', '#4a9a1e', '#e8e6e1', '#1f2226', '#c8343a', '#2f5fa8', '#e2b53a', '#7a7f86', '#d9d5cc', '#23272b'];
  const skins = ['#c99a78', '#8d6248', '#e0b899', '#b07f5e'];
  for (let x = 4; x < 2034; x += 20) {
    if (rnd() < 0.12) {
      g.fillStyle = '#2c5f22'; // seat
      g.fillRect(x + 2, 50, 16, 46);
      continue;
    }
    const h = span(0, 10);
    const w = span(15, 18);
    const s = shirts[Math.floor(rnd() * shirts.length)];
    const skin = skins[Math.floor(rnd() * 4)];
    g.fillStyle = s;
    g.beginPath();
    g.roundRect(x + 10 - w / 2, 38 - h, w, 62, 6);
    g.fill();
    // arms: some of them waving, some with a flag
    const up = rnd();
    g.strokeStyle = up < 0.16 ? skin : s;
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 4, 44 - h);
    g.lineTo(x + (up < 0.16 ? 1 : 4), up < 0.16 ? 22 - h : 64 - h);
    g.moveTo(x + 16, 44 - h);
    g.lineTo(x + (up < 0.1 ? 19 : 16), up < 0.1 ? 22 - h : 64 - h);
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(x + 10 - w / 2, 66 - h, w, 34);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(x + 10, 28 - h, 6.6, 0, 7);
    g.fill();
    g.fillStyle = ['#241c18', '#3a2a20', '#5cb81c', '#e8e6e1', '#17181a'][Math.floor(rnd() * 5)];
    g.beginPath();
    g.arc(x + 10, 26 - h, 6.8, Math.PI, 0);
    g.fill();
  }
  const t = texture(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function banner(text, bg, fg, w = 1024, h = 128) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `italic 800 ${Math.round(h * 0.68)}px Kanit, "IBM Plex Sans Thai", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.54, w * 0.94);
  return texture(c, { repeat: false });
}
