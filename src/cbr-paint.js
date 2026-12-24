// Liveries of the CBR600RR (2021 on): the red with blue and white of the race
// team, and the matt black; their graphics traced from the studio photos.
import * as THREE from 'three';
import { MARKS as K } from './cbr-marks.js';
import { paint, setPaint, artwork, setArt, boxUV } from './sport-paint.js';
import { scrap } from './scrap.js';

export const BOX = { side: [-0.02, 0.62, 0.32, 0.8], belly: [-0.42, 0.4, 0.12, 0.42], cowl: [0.42, 0.78, 0.62, 0.86], nose: [0.36, 0.8, 0.72, 1.1], tank: [-0.24, 0.2, 0.68, 1.0], tail: [-0.98, 0.0, 0.56, 1.05] };
export const UV = Object.fromEntries(Object.entries(BOX).map(([k, b]) => [k, boxUV(b)]));
const PAINTED = ['sideR', 'sideL', 'bellyR', 'bellyL', 'cowlR', 'cowlL', 'nose', 'tank', 'tail', 'fender'];

const std = (o) => new THREE.MeshStandardMaterial(o);
export function cbrMaterials(M) {
  for (const k of PAINTED) M[k] = paint(k);
  M.wheel = paint('wheel', { side: THREE.FrontSide });
  Object.assign(M, {
    tankBlack: std({ color: '#343537', roughness: 0.5, metalness: 0.1 }),
    cover: std({ color: '#343536', roughness: 0.58, metalness: 0.05, side: THREE.DoubleSide }),
    undertail: std({ color: '#2c2c2d', roughness: 0.6, side: THREE.DoubleSide }),
    forkFeet: std({ color: '#242425', roughness: 0.5, metalness: 0.3 }),
    engineCover: std({ color: '#37383a', roughness: 0.45, metalness: 0.5 }),
    engine: std({ color: '#3f4041', roughness: 0.52, metalness: 0.5 }),
    can: std({ color: '#2b2b2c', roughness: 0.45, metalness: 0.2 }),
    chamber: std({ color: '#c9c4bb', roughness: 0.24, metalness: 1 }),
    silver: std({ color: '#c4c4c2', roughness: 0.36, metalness: 0.9 }),
    amberReflector: std({ color: '#e0730c', roughness: 0.25, metalness: 0.1, emissive: '#5a2200', emissiveIntensity: 0.4 }),
    yokeBlack: std({ color: '#2f3031', roughness: 0.6, metalness: 0.35 }),
    goldAnodised: std({ color: '#d3c39c', roughness: 0.32, metalness: 0.92 }),
    radiator: std({ color: '#2b2c2d', roughness: 0.6, metalness: 0.5 }),
    caliper: std({ color: '#8a5230', roughness: 0.4, metalness: 0.6 }),
    caliperPlate: std({ color: '#2b2f33', roughness: 0.42, metalness: 0.4 }),
    letters: std({ color: '#c6c9ca', roughness: 0.4, metalness: 0.3 }),
    blueAnodised: std({ color: '#1d4f9e', roughness: 0.32, metalness: 0.9 }),
    fluidWhite: new THREE.MeshPhysicalMaterial({ color: '#dcdcd2', roughness: 0.42, transparent: true, opacity: 0.93, emissive: '#cfcfc2', emissiveIntensity: 0.12 }),
  });
  M.engineDark.color.set('#2c2d2e');
  M.leverBlack.color.set('#c9c7c4');
  M.leverBlack.metalness = 0.95;
  M.leverBlack.roughness = 0.26;
  M.frame.color.set('#2b2c2d');
  M.sprocket.color.set('#4a4845');
  M.seat.color.set('#29292a');
  M.plastic.color.set('#29292a');
  M.mirrorShell.color.set('#3a3b3c');
  for (const [k, m] of Object.entries(M)) if (m.isMaterial) m.name = k;
  return M;
}

const RED = '#c40a12';
const BLUE = '#0d3aa0';
const matt = (color, metalness = 0.4, roughness = 0.46) => ({ color, metalness, roughness, coat: 0.08 });
export const CBR_LIVERIES = {
  cbrred: {
    id: 'cbrred', name: 'Grand Prix Red', colors: 'ปี 2021 เป็นต้นมา · แดง Grand Prix Red ลายสามสี HRC', body: RED,
    main: { color: RED, metalness: 0.1, roughness: 0.3 }, wheel: { color: '#17181a', metalness: 0.4, roughness: 0.42, coat: 0.2 }, fork: { color: '#1b1b1c', metalness: 0.5, roughness: 0.3 }, screenTint: '#cfd6d8',
  },
  cbrblack: {
    id: 'cbrblack', name: 'Mat Ballistic Black Metallic', colors: 'ปี 2024 เป็นต้นมา · ดำด้าน Mat Ballistic Black Metallic', body: '#26282b',
    main: matt('#26282b', 0.45, 0.5), wheel: { color: '#17181a', metalness: 0.4, roughness: 0.42, coat: 0.2 }, fork: { color: '#1b1b1c', metalness: 0.5, roughness: 0.3 }, screenTint: '#9aa2a6',
  },
};

const WHITE = '#e8e8e6';
const SKY = '#4f97d8';
const NAVY = '#141a33';
// lettering for the left side: turned about its middle and put back on the
// slope it has on the right (k: smaller there; dx: moved along)
const turn = (all, slope, k = 1, dx = 0) => {
  const xs = all.flat().map((p) => p[0]);
  const m = Math.min(...xs) + Math.max(...xs);
  const ys = all.flat().map((p) => p[1]);
  const c = (Math.min(...ys) + Math.max(...ys)) / 2;
  return (l) => l.map(([x, y]) => [m / 2 + dx + (m / 2 - x) * k, c + slope * (-dx) + (y + slope * (m - 2 * x) - c) * k]);
};
export function cbrArt(L) {
  const P = 1500;
  const art = Object.fromEntries(PAINTED.filter((k) => k !== 'fender').map((k) => [k, null]));
  const black = L.id === 'cbrblack';
  const ink = black ? '#b9bcc0' : WHITE;
  for (const f of [false, true]) {
    const s = f ? 'L' : 'R';
    const honda = f ? turn([K.bH, K.bA], -0.075, 0.88, 0.048) : (l) => l;
    art['belly' + s] = artwork(BOX.belly, P, L.body, ({ poly }) => {
      poly(honda(K.bH), ink);
      poly(honda(K.bO), ink, [honda(K.bOi)]);
      poly(honda(K.bN), ink);
      poly(honda(K.bD), ink, [honda(K.bDi)]);
      poly(honda(K.bA), ink, [honda(K.bAi)]);
    }, f);
    const cbr = f ? turn([K.sC, K.sR], -0.27) : (l) => l;
    art['side' + s] = artwork(BOX.side, P, L.body, ({ poly, text }) => {
      if (!black) {
        poly(K.sW, WHITE);
        poly(K.sB, BLUE);
        poly(K.fB, BLUE);
        poly(K.fW, WHITE);
        poly(K.fN1, NAVY);
        poly(K.fN2, NAVY);
        poly(K.sN, NAVY);
        poly(K.sG, NAVY);
        poly(K.sL, SKY);
        poly(K.lip, RED);
      }
      poly(cbr(K.sC), ink, [cbr(K.sCh)]);
      poly(cbr(K.sR), ink);
      const [a, b] = K.s6;
      text('600RR', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.0088, b[0] - a[0], '#c3c5c4', 'italic 800 $ "Kanit", Arial, sans-serif', Math.atan2(b[1] - a[1], b[0] - a[0]));
    }, f);
    if (black) continue;
    const hrc = f ? turn([K.hR1, K.hR3, K.hB1, K.hB2], -0.27) : (l) => l;
    art['cowl' + s] = artwork(BOX.cowl, P, L.body, ({ g, poly }) => {
      g.lineJoin = 'miter';
      g.lineWidth = 0.0013;
      g.strokeStyle = WHITE;
      for (const [k, c] of [['hR1', '#d81f26'], ['hR2', '#d81f26'], ['hR3', '#d81f26'], ['hB1', '#1256b8'], ['hB2', '#1256b8']]) {
        poly(hrc(K[k]), c);
        g.stroke();
      }
      poly(hrc(K.hW1), WHITE);
      poly(hrc(K.hW2), WHITE);
    }, f);
  }
  if (!black) {
    art.nose = artwork(BOX.nose, P, L.body, ({ poly }) => {
      poly(K.nW, WHITE);
      poly(K.nK, '#28292b');
    });
    art.tank = artwork(BOX.tank, P, L.body, ({ poly }) => {
      poly(K.tB, BLUE);
      poly(K.tN, NAVY);
      poly(K.tL, SKY);
      poly(K.tW, WHITE);
      poly(K.tW2, WHITE);
    });
    art.tail = artwork(BOX.tail, P, L.body, ({ poly }) => {
      poly(K.aB, BLUE);
      poly(K.aN, NAVY);
      poly(K.aL, SKY);
      poly(K.aW, WHITE);
      poly(K.aW2, WHITE);
    });
  }
  return art;
}

export function applyCBRLivery(M, id) {
  const L = CBR_LIVERIES[id] || CBR_LIVERIES.cbrred;
  for (const k of PAINTED) setPaint(M[k], L.main);
  setPaint(M.wheel, (M.wheel.userData.livery = L.wheel));
  setPaint(M.forkOuter, L.fork);
  M.screen.color.set(L.screenTint);
  setArt(M, cbrArt(L));
  // the black field of the nose is satin like the tank's cover: no clear coat
  // inside it
  const satin = L.id === 'cbrblack' ? null : artwork(BOX.nose, 500, '#ffffff', ({ poly }) => poly(K.nK, '#101010'));
  if (satin) satin.colorSpace = THREE.NoColorSpace;
  scrap(M.nose.clearcoatMap);
  M.nose.clearcoatMap = satin;
  M.nose.needsUpdate = true;
  return L;
}
