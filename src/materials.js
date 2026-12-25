// Material library and liveries for the ZX-6R model.
import * as THREE from 'three';
import { scrap } from './scrap.js';
import { rearGlass } from './rear-view.js';

export const LIVERIES = {
  krt: {
    id: 'krt',
    name: 'KRT Edition',
    colors: 'ปี 2019 · Lime Green / Ebony / Metallic Graphite Gray',
    // candy lime: under the lacquer the flakes throw a wide, slightly golden shine
    primary: { color: '#47972b', metalness: 0.06, roughness: 0.4, ior: 1.95, shine: '#fff2c4' },
    body: { color: '#161412', metalness: 0.15, roughness: 0.32 },
    accent: { color: '#504d4c', metalness: 0.55, roughness: 0.35 },
    stripeA: '#4fae2b', // lime green
    stripeB: '#cfe03a', // yellow-green
    stripeC: '#b3b0af', // silver line
    stripeD: '#807c7c', // graphite panel
    panel: '#3a3735', // side cover and mid cowl ground
    tail: { color: '#8b8886', metalness: 0.78, roughness: 0.3 },
    lower: '#474341', // lower fairing (satin graphite; matched to the side photos' brightness)
    tankLogo: '#16181b',
    rim: '#58b52c',
    script: '#ffffff',
    screenTint: '#7d878e',
  },
  gray: {
    id: 'gray',
    name: 'Pearl Storm Gray',
    colors: 'ปี 2019 · Pearl Storm Gray / Metallic Spark Black',
    primary: { color: '#8b9096', metalness: 0.45, roughness: 0.3 },
    body: { color: '#121316', metalness: 0.45, roughness: 0.3 },
    accent: { color: '#5d6168', metalness: 0.55, roughness: 0.33 },
    stripeA: '#9aa0a6',
    stripeB: '#c8343a',
    stripeC: '#d4d8dc',
    stripeD: '#5d6168',
    tail: { color: '#7d8187', metalness: 0.5, roughness: 0.32 },
    tankLogo: '#c8343a',
    rim: '#c8343a',
    script: '#e9ecef',
    screenTint: '#b9c1c7',
  },
  // ---- the latest model years, on the same bodywork (artwork: livery-new.js)
  green27: {
    id: 'green27', year: 2027, name: 'Lime Green', colors: 'ปี 2027 · Lime Green / Ebony',
    primary: { color: '#47972b', metalness: 0.06, roughness: 0.4, ior: 1.95, shine: '#fff2c4' },
    body: { color: '#141312', metalness: 0.15, roughness: 0.32 },
    accent: { color: '#504d4c', metalness: 0.55, roughness: 0.35 },
    side: { ior: 1.6 },
    tail: { color: '#47972b', metalness: 0.06, roughness: 0.4, ior: 1.95, shine: '#fff2c4' },
    tankLogo: '#16181b', screenTint: '#7d878e',
  },
  silver27: {
    id: 'silver27', year: 2027, name: 'Galaxy Silver', colors: 'ปี 2027 · Galaxy Silver / Metallic Matte Graphenesteel Gray / Metallic Comet Blue',
    primary: { color: '#bfc1c4', metalness: 0.66, roughness: 0.3 },
    body: { color: '#2e2f30', metalness: 0.55, roughness: 0.4 },
    accent: { color: '#4a4b4d', metalness: 0.55, roughness: 0.35 },
    tail: { color: '#bfc1c4', metalness: 0.66, roughness: 0.3 },
    wheel: { color: '#174f9c', metalness: 0.6, roughness: 0.3 },
    tankLogo: '#16181b', screenTint: '#8b959c',
  },
  blue27: {
    id: 'blue27', year: 2027, name: 'Twilight Blue', colors: 'ปี 2027 · Metallic Matte Twilight Blue',
    primary: { color: '#56627d', metalness: 0.42, roughness: 0.45, coat: 0.1 },
    body: { color: '#141312', metalness: 0.15, roughness: 0.32 },
    accent: { color: '#4a4b4d', metalness: 0.55, roughness: 0.35 },
    tail: { color: '#56627d', metalness: 0.42, roughness: 0.45, coat: 0.1 },
    wheel: { color: '#7e1119', metalness: 0.5, roughness: 0.3 },
    tankLogo: '#c3c7cd', screenTint: '#8b959c',
  },
  black27: {
    id: 'black27', year: 2027, name: 'Spark Black', colors: 'ปี 2027 · Metallic Spark Black / Metallic Flat Spark Black',
    primary: { color: '#26272a', metalness: 0.45, roughness: 0.46, coat: 0.08 },
    tank: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    body: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    accent: { color: '#3a3b3d', metalness: 0.55, roughness: 0.35 },
    tail: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    tankLogo: '#b9bcc0', screenTint: '#7d878e',
  },
  gray26: {
    id: 'gray26', year: 2026, name: 'Graphenesteel Gray', colors: 'ปี 2026 · Metallic Matte Graphenesteel Gray / Metallic Spark Black',
    primary: { color: '#a3a4a7', metalness: 0.62, roughness: 0.42, coat: 0.12 },
    tank: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    body: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    accent: { color: '#3a3b3d', metalness: 0.55, roughness: 0.35 },
    tail: { color: '#0f1012', metalness: 0.4, roughness: 0.3 },
    tankLogo: '#b9bcc0', screenTint: '#7d878e',
  },
};
const WHEEL = { color: '#0c0c0d', metalness: 0.35, roughness: 0.28 }; // black, as on most of them

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

// Faceted chrome reflector pattern for the headlight housings.
function facetTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = 8;
  const pts = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const edge = i === 0 || j === 0 || i === n || j === n;
    pts.push([(i + (edge ? 0 : (rnd() - 0.5) * 0.7)) * (256 / n), (j + (edge ? 0 : (rnd() - 0.5) * 0.7)) * (256 / n)]);
  }
  const P = (i, j) => pts[j * (n + 1) + i];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    for (const tri of [[P(i, j), P(i + 1, j), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i, j + 1)]]) {
      const v = 165 + Math.floor(rnd() * 90);
      g.fillStyle = `rgb(${v},${v},${Math.min(255, v + 6)})`;
      g.beginPath();
      g.moveTo(...tri[0]);
      g.lineTo(...tri[1]);
      g.lineTo(...tri[2]);
      g.closePath();
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fine wire mesh of the ram-air intake (dark cells, satin wires).
// rubber dash pad: a fine hexagon pattern pressed into dark rubber
function hexTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 444;
  const g = c.getContext('2d');
  g.fillStyle = '#343231';
  g.fillRect(0, 0, 512, 444);
  g.lineWidth = 4;
  const nx = 8;
  const r = 512 / nx / Math.sqrt(3);
  const ny = Math.round(444 / (1.5 * r) / 2) * 2;
  const ry = 444 / ny / 1.5;
  for (const [o, col] of [[1.6, '#4a4746'], [0, '#1f1d1d']]) {
    g.strokeStyle = col;
    for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
      const x = (i + (j & 1 ? 0.5 : 0)) * (512 / nx) + o;
      const y = j * 1.5 * ry + o;
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = ((60 * k + 30) * Math.PI) / 180;
        g.lineTo(x + r * Math.cos(a), y + ry * Math.sin(a));
      }
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function grilleTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0a0a';
  g.fillRect(0, 0, 256, 256);
  g.lineWidth = 6;
  for (let k = 0; k < 256; k += 32) {
    g.strokeStyle = '#3f3c3b';
    g.beginPath();
    g.moveTo(k + 16, 0);
    g.lineTo(k + 16, 256);
    g.moveTo(0, k + 16);
    g.lineTo(256, k + 16);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Black dealer plate with the wordmark (as on the press-photo bike).
function plateTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 330;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2624';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#0c0a09';
  for (const x of [150, 362]) {
    g.beginPath();
    g.arc(x, 46, 13, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#f2f3f4';
  g.font = 'italic 900 108px "Kanit", "Arial Black", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Kawasaki', c.width / 2, c.height / 2 + 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createMaterials() {
  const M = {
    // ---- livery driven paint
    primary: phys({ color: '#5fb52a', roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    tank: phys({ color: '#5fb52a', roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    body: phys({ color: '#0b0c0e', roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    accent: phys({ color: '#4a4e53', roughness: 0.35, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
    decalSide: phys({ color: '#ffffff', roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.09, side: THREE.DoubleSide }),
    decalTank: phys({ color: '#ffffff', roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    decalTail: phys({ color: '#ffffff', roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    decalSideL: phys({ color: '#ffffff', roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.09, side: THREE.DoubleSide }),
    // lower fairing: same artwork, satin finish so the belly does not mirror
    // the bright floor (it reads dark in the studio photos)
    decalLower: phys({ color: '#ffffff', roughness: 0.5, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
    decalLowerL: phys({ color: '#ffffff', roughness: 0.5, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
    decalFront: phys({ color: '#ffffff', roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
    tankLogo: std({ color: '#ffffff', roughness: 0.3, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    screenLogo: std({ color: '#ffffff', roughness: 0.4, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    tailMark: std({ color: '#ffffff', roughness: 0.3, metalness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    tailMarkL: std({ color: '#ffffff', roughness: 0.3, metalness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    screenBand: phys({ color: '#101214', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
    rimStripe: std({ color: '#62c02c', roughness: 0.35, metalness: 0.1 }),
    plate: std({ color: '#ffffff', map: plateTexture(), roughness: 0.45, metalness: 0.1 }),

    // ---- plastics, rubber, trim
    plastic: std({ color: '#1f1c1a', roughness: 0.6, metalness: 0.0, side: THREE.DoubleSide }),
    plasticGloss: phys({ color: '#12100f', roughness: 0.25, metalness: 0.1, clearcoat: 0.6, side: THREE.DoubleSide }),
    rubber: std({ color: '#1b1b1c', roughness: 0.75, metalness: 0 }),
    hose: std({ color: '#322f2e', roughness: 0.55, metalness: 0 }),
    fluidCup: std({ color: '#dcdad4', roughness: 0.35, metalness: 0 }),
    brakeFluid: std({ color: '#b9a878', roughness: 0.35, metalness: 0 }),
    killSwitch: std({ color: '#a8261c', roughness: 0.5, metalness: 0 }),
    leverBlack: std({ color: '#4a4643', roughness: 0.38, metalness: 0.45 }),
    // back wall of the fairing vents: reads as a shadowed cavity
    ventDark: std({ color: '#060607', roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
    tire: std({ color: '#1f1c1a', roughness: 0.68, metalness: 0 }),
    seat: std({ color: '#38332f', roughness: 0.62, metalness: 0, side: THREE.DoubleSide }),
    seatStitch: std({ color: '#1f1c1a', roughness: 0.8 }),

    // ---- metals
    wheel: phys({ color: '#0c0c0d', roughness: 0.28, metalness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    chrome: std({ color: '#f2f4f6', roughness: 0.06, metalness: 1, side: THREE.DoubleSide }),
    mirrorGlass: rearGlass(std({ color: '#f2f4f6', roughness: 0.06, metalness: 1, side: THREE.DoubleSide })),
    steel: std({ color: '#c8c5c1', roughness: 0.3, metalness: 1 }),
    // (v19: machined stainless reads mid-light grey in the side photos,
    // median 146 on the front disc's ring; it was 88)
    disc: std({ color: '#b9b7b6', roughness: 0.3, metalness: 1 }),
    alu: std({ color: '#c6c3bf', roughness: 0.3, metalness: 1 }),
    aluDark: std({ color: '#35312f', roughness: 0.42, metalness: 0.45 }),
    // cast aluminium frame and swingarm, black painted: reads dark grey in
    // the studio photos (matched to the side photos' brightness)
    frame: phys({ color: '#464342', roughness: 0.45, metalness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    forkOuter: std({ color: '#332f2d', roughness: 0.36, metalness: 0.4 }),
    forkInner: std({ color: '#d5d2cf', roughness: 0.07, metalness: 1 }),
    engine: std({ color: '#565250', roughness: 0.5, metalness: 0.6 }),
    // cast side covers (alternator, clutch): warm satin metallic gray, as in the photos
    // cast covers: satin silver with a warm cast (photos), domed so they
    // catch graded highlights
    engineCover: std({ color: '#948f88', roughness: 0.3, metalness: 0.85 }),
    engineDark: std({ color: '#504d49', roughness: 0.5, metalness: 0.5 }),
    engineBlack: std({ color: '#2e2a28', roughness: 0.45, metalness: 0.35 }),
    caliper: std({ color: '#332f2c', roughness: 0.46, metalness: 0.35 }),
    brakePad: std({ color: '#5a3a24', roughness: 0.55, metalness: 0.4 }),
    // (v19: plain steel plates read light grey in the photos; the rollers
    // between them darker, so the links show instead of a dotted line)
    chain: std({ color: '#7f7b77', roughness: 0.42, metalness: 0.9 }),
    chainPin: std({ color: '#45474b', roughness: 0.5, metalness: 0.8 }),
    sprocket: std({ color: '#a29e9a', roughness: 0.36, metalness: 1 }),
    exhaust: phys({ color: '#181513', roughness: 0.28, metalness: 0.65, clearcoat: 0.6, clearcoatRoughness: 0.08 }),
    exhaustTip: std({ color: '#d3cfcb', roughness: 0.14, metalness: 1, side: THREE.DoubleSide }),
    // (v19: warmer, so the canister reads neutral light grey like the side
    // photo instead of picking up the studio's blue)
    brushed: phys({ color: '#8f8b88', roughness: 0.33, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.2 }),
    // stainless headers, faintly heat-tinted (pale bronze-grey in the 3/4 photo)
    exhaustHot: std({ color: '#76716a', roughness: 0.36, metalness: 0.9 }),
    exhaustHot2: std({ color: '#4a4338', roughness: 0.45, metalness: 0.9, side: THREE.DoubleSide }),
    chamber: std({ color: '#8b857f', roughness: 0.38, metalness: 1 }),
    heatGuard: std({ color: '#2b2725', roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }),
    radiator: std({ color: '#1c1a18', roughness: 0.7, metalness: 0.3 }),
    bolt: std({ color: '#cfccc8', roughness: 0.25, metalness: 1 }),
    gold: std({ color: '#c8a24a', roughness: 0.3, metalness: 1 }),

    // ---- glass and lights
    screen: phys({ color: '#c3ccd2', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    lens: phys({ color: '#ffffff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    lensRed: phys({ color: '#8f1512', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
    // faceted chrome reflector: semi-gloss so it reads bright silver in the
    // studio light from any angle, as in the photos
    headlightInner: std({ color: '#eef1f4', roughness: 0.26, metalness: 0.72, map: facetTexture(), side: THREE.DoubleSide }),
    // headlight reflector: polished, flat-shaded facets; faintly lit with the lights on
    hood: std({ color: '#524e50', roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }),
    grille: std({ color: '#ffffff', map: grilleTexture(), roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }),
    lampCut: std({ color: '#f2f5fa', roughness: 0.12, metalness: 0.85, emissive: '#e6efff', emissiveIntensity: 0.12, vertexColors: true, envMapIntensity: 1.7, side: THREE.DoubleSide }),
    signalCut: std({ color: '#f6f7fa', roughness: 0.2, metalness: 0.7, envMapIntensity: 1.7, vertexColors: true, side: THREE.DoubleSide }),
    lampWall: std({ color: '#5d6166', roughness: 0.18, metalness: 0.95, side: THREE.DoubleSide }),
    mirrorShell: std({ color: '#474241', roughness: 0.46, metalness: 0.12 }),
    gaugeFrame: std({ color: '#8f9294', roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }),
    plugRim: std({ color: '#8b8785', roughness: 0.45, metalness: 0.35 }),
    plugDark: std({ color: '#262423', roughness: 0.6, metalness: 0.1 }),
    dashPanel: std({ color: '#2b2928', roughness: 0.55, metalness: 0.05 }),
    hexPad: std({ color: '#ffffff', map: hexTexture(), roughness: 0.72, metalness: 0 }),
    controlBlack: std({ color: '#2f2c2b', roughness: 0.46, metalness: 0.25 }),
    yoke: std({ color: '#3a3736', roughness: 0.42, metalness: 0.6 }),
    lampFacets: std({ color: '#e9edf2', roughness: 0.08, metalness: 1, emissive: '#dfe9ff', emissiveIntensity: 0.08, side: THREE.DoubleSide }),
    lampBezel: phys({ color: '#121112', roughness: 0.4, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.04, side: THREE.DoubleSide }),
    screenEdge: std({ color: '#6f8088', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.7 }),
    led: std({ color: '#ffffff', emissive: '#e9f3ff', emissiveIntensity: 2.4, roughness: 0.3 }),
    ledRed: std({ color: '#ff2a2a', emissive: '#ff1010', emissiveIntensity: 1.6, roughness: 0.4 }),
    tailInner: std({ color: '#a8201c', roughness: 0.22, metalness: 0.55, emissive: '#5a0604', emissiveIntensity: 0.35, side: THREE.DoubleSide }),
    amber: std({ color: '#ffae2a', emissive: '#ff8c00', emissiveIntensity: 0.25, roughness: 0.3 }),
    reflector: std({ color: '#6e0a10', roughness: 0.3, metalness: 0.3 }),
    gauge: std({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25 }),
    mesh: std({ color: '#0a0a0b', roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide }),
  };
  // NB: with scene.environment (no per-material envMap) three.js r170 uses
  // scene.environmentIntensity for every material and ignores
  // material.envMapIntensity, so reflections are tuned by clearcoat roughness
  // and by the environment rotation in the viewer instead.
  for (const k of ['body', 'accent', 'decalSide', 'decalSideL', 'plasticGloss', 'primary', 'tank', 'decalFront', 'decalTank', 'decalTail']) M[k].clearcoatRoughness = 0.035;
  M.wheel.clearcoatRoughness = 0.16;
  for (const k of ['primary', 'tank', 'body', 'accent', 'decalSide', 'decalSideL', 'decalLower', 'decalLowerL', 'decalFront', 'decalTank', 'decalTail', 'plasticGloss']) paintShader(M[k]);
  turned(M.disc);
  for (const [k, m] of Object.entries(M)) m.name = k;
  // the lamp's facets glow with their own brightness when the LEDs are on
  M.lampCut.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\t#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor * vColor;\n\t#endif');
  };
  return M;
}

// Ground on a turntable, like a brake disc: the fine rings of the grinding
// pull every reflection out across them, into the bright fans that wander over
// a disc as one walks past. For parts built round the z axis of their frame.
const IBL = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
function turned(m) {
  m.userData.plain = true; // while riding, any grey metal will do
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = `varying vec3 vRing;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRing = normalMatrix * vec3( - position.y, position.x, 0.0 ) * step( 0.9, abs( normal.z ) );')}`;
    sh.fragmentShader = `varying vec3 vRing;\n${sh.fragmentShader.replace('#include <lights_fragment_maps>', `
      vec3 across = geometryNormal;
      if ( dot( vRing, vRing ) > 1e-5 ) {
        vec3 ring = normalize( vRing );
        across = normalize( mix( geometryNormal, normalize( geometryViewDir - ring * dot( geometryViewDir, ring ) ), 0.6 ) );
      }
      ${THREE.ShaderChunk.lights_fragment_maps.replace(IBL, 'getIBLRadiance( geometryViewDir, across, material.roughness )')}`)}`;
  };
  m.customProgramCacheKey = () => 'turned';
}

// Painted panels are double sided; their inner faces (seen through gaps in
// the bodywork) show bare black plastic instead of the paint and artwork.
// The directional key light only shades and casts shadows: the paint mirrors
// the soft boxes of the studio, not a bare lamp. Faces that lean down see the
// bike's own dark underside as much as the white floor.
export function paintShader(m) {
  const back = typeof globalThis !== 'undefined' && globalThis.__backDebug ? 'vec3( 1.0, 0.0, 1.0 )' : 'vec3( 0.012 )';
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n\tif ( ! gl_FrontFacing ) diffuseColor.rgb = ${back};`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directSpecular = vec3( 0.0 );\n\t#ifdef USE_CLEARCOAT\n\tclearcoatSpecularDirect = vec3( 0.0 );\n\t#endif\n\tfloat under = 1.0 - 0.75 * smoothstep( 0.1, 0.65, - inverseTransformDirection( normal, viewMatrix ).y );\n\treflectedLight.indirectSpecular *= under;\n\t#ifdef USE_CLEARCOAT\n\tclearcoatSpecularIndirect *= under;\n\t#endif')
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\n\tif ( ! gl_FrontFacing ) {\n\t\tmaterial.roughness = 0.75;\n\t\t#ifdef USE_CLEARCOAT\n\t\tmaterial.clearcoat = 0.0;\n\t\t#endif\n\t}'
      );
  };
  m.customProgramCacheKey = () => 'bareBack' + back;
}

// a panel whose paints differ in finish takes it from a picture (red: clear
// coat, green: roughness, blue: metal)
function lacquer(m, t) {
  m.metalnessMap = m.roughnessMap = m.clearcoatMap = t || null;
  if (t) m.metalness = m.roughness = 1;
}

export function applyLivery(M, livery, textures) {
  const L = LIVERIES[livery] || LIVERIES.krt;
  const set = (mat, spec) => {
    mat.color.set(spec.color);
    mat.metalness = spec.metalness;
    mat.roughness = spec.roughness;
    mat.ior = spec.ior || 1.5;
    mat.specularColor.set(spec.shine || '#ffffff');
    mat.clearcoat = spec.coat ?? 1;
    mat.needsUpdate = true;
  };
  set(M.primary, L.primary);
  set(M.tank, L.tank || L.primary);
  set(M.body, L.body);
  set(M.accent, L.accent);
  set(M.decalTail, L.tail || L.accent);
  // the coloured tape on the rims belongs to the 2019 liveries
  M.rimStripe.visible = !!L.rim;
  if (L.rim) M.rimStripe.color.set(L.rim);
  if (M.rimText) M.rimText.visible = !!L.rim;
  const wheel = (M.wheel.userData.livery = L.wheel || WHEEL);
  M.wheel.color.set(wheel.color);
  M.wheel.metalness = wheel.metalness;
  M.wheel.roughness = wheel.roughness;
  M.screen.color.set(L.screenTint);
  if (textures) {
    for (const key of Object.keys(textures)) {
      if (!M[key]) continue;
      const t = textures[key](L);
      if (t) {
        if (M[key].map) {
          scrap(M[key].map.userData.coat);
          scrap(M[key].map);
        }
        M[key].map = t;
        // the nose texture is mostly the primary colour; keep its finish
        const spec = key === 'decalFront' ? L.primary : L.body;
        M[key].metalness = spec.metalness;
        M[key].roughness = spec.roughness;
        if (M[key].isMeshPhysicalMaterial) {
          const own = (key.startsWith('decalSide') && L.side) || spec;
          M[key].ior = own.ior || 1.5;
          M[key].specularColor.set(own.shine || '#ffffff');
          lacquer(M[key], t.userData.coat);
        }
        M[key].needsUpdate = true;
      }
    }
  }
  // the lower fairing shares the side artwork
  if (M.decalLower && M.decalSide.map) {
    M.decalLower.map = M.decalSide.map;
    M.decalLowerL.map = M.decalSideL.map;
    for (const [low, side] of [[M.decalLower, M.decalSide], [M.decalLowerL, M.decalSideL]]) {
      Object.assign(low, side.metalnessMap ? { metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: side.clearcoatRoughness } : { metalness: 0.05, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3 });
      low.metalnessMap = low.roughnessMap = low.clearcoatMap = side.metalnessMap;
      low.ior = side.metalnessMap ? side.ior : 1.5;
      low.specularColor.set(side.metalnessMap ? side.specularColor : '#ffffff');
    }
    M.decalLower.needsUpdate = M.decalLowerL.needsUpdate = true;
  }
  return L;
}
