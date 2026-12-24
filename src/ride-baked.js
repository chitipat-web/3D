// The pictures in src/baked/: trees and clouds, made by tools/bake.
import * as THREE from 'three';

let desk = null;
// one grey or coloured picture as its pixels, stretched to w x h
async function pixels(b64, w, h) {
  const img = new Image();
  img.src = 'data:image/webp;base64,' + b64;
  await img.decode();
  if (!desk) desk = document.createElement('canvas');
  desk.width = w;
  desk.height = h;
  const g = desk.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

// Up to four grey planes, or one of colour and one grey, as one texture. Its
// first row is the top of the picture. Read in one by one: a phone has little
// room for pictures.
export async function unpack([w, h], planes, { colour = null } = {}) {
  const out = new Uint8Array(w * h * 4);
  let at = 0;
  if (colour) {
    const p = await pixels(colour, w, h);
    out.set(p);
    at = 3;
  }
  for (const b of planes) {
    const p = await pixels(b, w, h);
    for (let i = 0, n = w * h * 4; i < n; i += 4) out[i + at] = p[i];
    at++;
  }
  desk.width = desk.height = 1;
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
