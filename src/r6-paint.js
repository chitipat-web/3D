// Liveries of the YZF-R6: the blue, the white with yellow wheels and the matt
// black of the 2017 on model, their graphics traced from the studio photos.
import * as THREE from 'three';
import { MARKS as K } from './r6-marks.js';
import { paint, setPaint, artwork, setArt, boxUV } from './sport-paint.js';

export const BOX = { cowl: [0.32, 0.8, 0.64, 1.12], side: [-0.12, 0.8, 0.46, 0.92], low: [-0.24, 0.72, 0.12, 0.78], tail: [-0.96, -0.42, 0.72, 1.04] };
export const UV = Object.fromEntries(Object.entries(BOX).map(([k, b]) => [k, boxUV(b)]));

const std = (o) => new THREE.MeshStandardMaterial(o);
export function r6Materials(M) {
  for (const k of ['cowl', 'sideR', 'sideL', 'lowR', 'lowL', 'bellyR', 'bellyL', 'tank', 'tail', 'fender']) M[k] = paint(k);
  M.wheel = paint('wheel', { side: THREE.FrontSide });
  Object.assign(M, {
    undertail: std({ color: '#363637', roughness: 0.58, side: THREE.DoubleSide }),
    magnesium: std({ color: '#343536', roughness: 0.5, metalness: 0.4 }),
    cover: std({ color: '#454648', roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
    forkFeet: std({ color: '#242425', roughness: 0.5, metalness: 0.3 }),
    engineCover: std({ color: '#3b3c3e', roughness: 0.42, metalness: 0.55 }),
    engine: std({ color: '#3f4041', roughness: 0.52, metalness: 0.5 }),
    can: std({ color: '#b5b1ad', roughness: 0.36, metalness: 1 }),
    titanCap: std({ color: '#cfccc8', roughness: 0.3, metalness: 0.95 }),
    chamber: std({ color: '#4c4743', roughness: 0.5, metalness: 0.8 }),
    amberReflector: std({ color: '#b8390a', roughness: 0.3, metalness: 0.1 }),
    yokeBlack: std({ color: '#343536', roughness: 0.62, metalness: 0.35 }),
    goldAnodised: std({ color: '#d98a0e', roughness: 0.3, metalness: 0.9 }),
    radiator: std({ color: '#3a3b3c', roughness: 0.6, metalness: 0.5 }),
  });
  M.leverBlack.color.set('#b9b7b4');
  M.leverBlack.metalness = 0.95;
  M.leverBlack.roughness = 0.3;
  M.frame.color.set('#2c2c2d');
  M.sprocket.color.set('#4a4845');
  M.seat.color.set('#2a2a2b');
  M.plastic.color.set('#29292a');
  M.mirrorShell.color.set('#5a5a5c');
  for (const [k, m] of Object.entries(M)) if (m.isMaterial) m.name = k;
  return M;
}

const GOLD = { color: '#c98a12', metalness: 0.9, roughness: 0.3 };
const matt = (color, metalness = 0.4, roughness = 0.46) => ({ color, metalness, roughness, coat: 0.08 });
export const R6_LIVERIES = {
  r6blue: {
    id: 'r6blue', name: 'Yamaha Blue', colors: 'ปี 2017–2020 · Team Yamaha Blue / Matte Silver', body: '#0a1c96',
    main: { color: '#0a1c96', metalness: 0.3, roughness: 0.34 }, silver: { color: '#d6d4d2', metalness: 0.45, roughness: 0.34 },
    wheel: { color: '#0a1c96', metalness: 0.3, roughness: 0.32 }, fork: GOLD, screenTint: '#c3ccd2',
  },
  r6white: {
    id: 'r6white', name: 'Intensity White', colors: 'ปี 2017 · Intensity White / Matte Silver / ล้อเหลือง', body: '#eceae8',
    main: { color: '#eceae8', metalness: 0, roughness: 0.3 }, silver: { color: '#aca7a4', metalness: 0.62, roughness: 0.4, coat: 0.2 },
    wheel: { color: '#cbd400', metalness: 0.05, roughness: 0.35 }, fork: { color: '#1c1c1d', metalness: 0.5, roughness: 0.3 }, screenTint: '#8a9298',
  },
  r6black: {
    id: 'r6black', name: 'Matte Raven Black', colors: 'ปี 2017–2020 · Matte Raven Black', body: '#2a2b2d',
    main: matt('#2a2b2d', 0.35, 0.52), silver: matt('#2a2b2d', 0.35, 0.52), wheel: { color: '#17181a', metalness: 0.4, roughness: 0.42, coat: 0.2 }, fork: GOLD, screenTint: '#c3ccd2',
  },
};

// the model name, placed into the slanted frame of its white-bike outline
const name = (q) => {
  // traced on the blue bike, where it runs 8 degrees downhill
  const c = Math.cos(0.143);
  const s = Math.sin(0.143);
  const up = ([x, y]) => [x * c - y * s, x * s + y * c];
  const all = K.r6.map(up);
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const [A, B, , D] = q;
  const to = (p) => {
    const [x, y] = up(p);
    const u = (x - x0) / (x1 - x0);
    const v = (y1 - y) / (y1 - y0);
    return [A[0] + u * (B[0] - A[0]) + v * (D[0] - A[0]), A[1] + u * (B[1] - A[1]) + v * (D[1] - A[1])];
  };
  return [K.r6.map(to), K.r6in.map(to)];
};
const YELLOW = '#c9d200';
const WHITE = '#e9e8e7';
const FONT = '700 $ "Kanit", Arial, sans-serif';

export function r6Art(L) {
  const art = { cowl: null, sideR: null, sideL: null, lowR: null, lowL: null, tail: null };
  const P = 1500;
  const both = (k, box, base, draw) => {
    art[k + 'R'] = artwork(box, P, base, draw);
    art[k + 'L'] = artwork(box, P, base, draw, true);
  };
  // the writing keeps its reading direction on the left side
  const logo = (q, fill) => ({ poly, g }, flip) => {
    void g;
    const [o, i] = name(q);
    if (!flip) return poly(o, fill, [i]);
    const xs = q.map((p) => p[0]);
    const m = Math.min(...xs) + Math.max(...xs);
    return poly(o.map(([x, y]) => [m - x, y]), fill, [i.map(([x, y]) => [m - x, y])]);
  };
  if (L.id === 'r6blue') {
    const silver = '#d3d1cf';
    art.cowl = artwork(BOX.cowl, P, L.body, ({ poly }) => poly(K.nose, WHITE));
    both('side', BOX.side, L.body, ({ poly }) => { poly(K.bar1, silver); poly(K.bar2, silver); for (const k of ['sl1', 'sl2', 'sl3', 'sl4']) poly(K[k], WHITE); });
    for (const f of [false, true]) {
      art[f ? 'lowL' : 'lowR'] = artwork(BOX.low, P, L.body, (d) => {
        d.poly(K.block, silver);
        d.poly(K.line, WHITE);
        for (const k of ['sl1', 'sl2', 'sl3', 'sl4']) d.poly(K[k], WHITE);
        // as traced; on the left the letters stand in the same place
        if (!f) d.poly(K.r6, WHITE, [K.r6in]);
        else {
          const m = 0.424 + 0.6;
          // mirrored about its middle, then sheared back onto the downhill line
          const t = ([x, y]) => [m - x, y + 0.286 * (x - m / 2)];
          d.poly(K.r6.map(t), WHITE, [K.r6in.map(t)]);
        }
      }, f);
    }
    art.tail = artwork(BOX.tail, P, L.silver.color, ({ poly }) => poly(K.tail, L.body));
  } else if (L.id === 'r6white') {
    art.cowl = artwork(BOX.cowl, P, L.body, ({ poly }) => { poly(K.noseK, '#17181a'); poly(K.noseY, YELLOW); });
    both('side', BOX.side, L.silver.color, ({ poly, text }) => {
      poly(K.upK, '#2a2b2c');
      poly(K.upY, YELLOW);
      const [a, b, , d] = K.yam;
      text('YAMAHA', (a[0] + b[0]) / 2, (a[1] + d[1]) / 2, 0.0125, b[0] - a[0], WHITE, FONT);
    });
    for (const f of [false, true]) {
      art[f ? 'lowL' : 'lowR'] = artwork(BOX.low, P, L.body, (d) => {
        d.poly(K.loK, '#2a2b2c');
        d.poly(K.loY, YELLOW);
        d.poly(K.ulw, '#17181a');
        logo(K.r6w, '#17181a')(d, f);
      }, f);
    }
    art.tail = artwork(BOX.tail, P, L.body, ({ poly }) => poly(K.tailY, YELLOW));
  } else {
    art.cowl = artwork(BOX.cowl, P, L.body, ({ poly }) => poly(K.nose, WHITE));
    for (const f of [false, true]) art[f ? 'lowL' : 'lowR'] = artwork(BOX.low, P, L.body, (d) => logo(K.r6k, WHITE)(d, f), f);
  }
  return art;
}

export function applyR6Livery(M, id) {
  const L = R6_LIVERIES[id] || R6_LIVERIES.r6blue;
  const blue = L.id === 'r6blue';
  for (const k of ['cowl', 'lowR', 'lowL', 'fender']) setPaint(M[k], L.main);
  for (const k of ['sideR', 'sideL', 'tank']) setPaint(M[k], blue ? L.main : L.silver);
  for (const k of ['bellyR', 'bellyL']) setPaint(M[k], blue ? L.silver : L.main);
  setPaint(M.tail, blue ? L.silver : L.main);
  setPaint(M.wheel, (M.wheel.userData.livery = L.wheel));
  setPaint(M.forkOuter, L.fork);
  M.screen.color.set(L.screenTint);
  setArt(M, r6Art(L));
  return L;
}
