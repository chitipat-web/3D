// Instrument cluster of the 2019 ZX-6R, laid out from the press close-up of
// the dash (rectified): warning lamps and two knobs in the left wing, the
// analogue tachometer with the gear/clock LCD set into it, and the main LCD
// in the right wing. The texture is redrawn when gear, speed or lamps change;
// the needle is a part of its own, so that turning it costs nothing.
import * as THREE from 'three';

// cluster coordinates: tachometer radius = 1, origin at its centre, y up
export const GAUGE_BOX = { x0: -2.2, x1: 2.65, y0: -1.6, y1: 1.6 };
const arc = (r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
});
export const GAUGE_OUTLINE = [
  ...arc(1.22, 128, 78, 8).slice(1), [0.3, 1.37], [2.14, 0.95], [2.3, 0.86], [2.52, 0.2], [2.27, -0.82], [2.16, -0.93], [0.5, -1.42], [0.36, -1.2],
  ...arc(1.24, -76, -112, 6), [-0.6, -1.4], [-0.74, -1.43], [-1.6, -1.18], [-1.84, -0.98], [-2.05, 0.4], [-1.86, 1.05], [-1.74, 1.14], [-0.76, 1.42],
];
export const GAUGE_LEFT = [...arc(1.13, 126, 238, 16), [-0.78, -1.21], [-1.5, -1.02], [-1.66, -0.86], [-1.86, 0.36], [-1.7, 0.92], [-0.76, 1.2]];
export const GAUGE_RIGHT = [...arc(1.13, -58, 58, 16), [0.66, 1.16], [2.0, 0.78], [2.32, 0.2], [2.1, -0.74], [0.68, -1.2]];

// the two setting knobs (modelled in 3-D on the cluster)
export const GAUGE_KNOBS = [[-1.22, 0.47], [-1.14, -0.62]];

const SHIFT = 14500; // rpm at which the shift light comes on
// tachometer: the scale is squeezed below 4000 rpm
const SCALE = [[0, 263.5], [1, 254.5], [2, 247], [3, 238.5], [4, 230], [5, 218], [6, 206], [8, 179], [10, 156], [12, 131], [14, 106.5], [16, 81.5], [18, 59]];
const angleAt = (k) => {
  const v = Math.max(0, Math.min(18, k));
  for (let i = 1; i < SCALE.length; i++) if (v <= SCALE[i][0]) {
    const [a, b] = [SCALE[i - 1], SCALE[i]];
    return ((a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0])) * Math.PI) / 180;
  }
  return (59 * Math.PI) / 180;
};
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', N: 'efabc' };

// Where the phone app draws, the page has to read each picture itself to pass it on:
// quick only as long as the graphics card has no part in it.
export const readable = { willReadFrequently: !!globalThis.ZX6RApp?.draws };

// Drawing tools for a dash picture, in the dash's own coordinates (the ZX-6R's
// here, those of the other bikes in sport-gauge.js).
export function gaugeKit(box, width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d', readable);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let K = c.width / (box.x1 - box.x0);
  const X = (x) => (x - box.x0) * K;
  const Y = (y) => (box.y1 - y) * K;
  const path = (pts, close = true) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    if (close) g.closePath();
  };
  const fill = (pts, col) => {
    path(pts);
    g.fillStyle = col;
    g.fill();
  };
  const disc = (x, y, r, col) => {
    g.beginPath();
    g.arc(X(x), Y(y), r * K, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  };
  const line = (pts, w, col) => {
    path(pts, false);
    g.lineWidth = w * K;
    g.strokeStyle = col;
    g.stroke();
  };
  const text = (s, x, y, size, col, { weight = '700', align = 'center', style = 'italic', font = 'Kanit, "Arial Narrow", Arial, sans-serif' } = {}) => {
    g.font = `${style} ${weight} ${Math.round(size * K)}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(s, X(x), Y(y));
  };
  // squared numerals like the printed scale: strokes on a 2 x 4 grid with
  // rounded joins
  const STROKES = {
    0: [[[0, 0], [2, 0], [2, 4], [0, 4], [0, 0]]], 1: [[[0.5, 3.4], [1.1, 4], [1.1, 0]]], 2: [[[0, 3.9], [2, 3.9], [2, 2.1], [0, 1.9], [0, 0], [2, 0]]],
    3: [[[0, 4], [2, 4], [2, 0], [0, 0]], [[0.4, 2.1], [2, 2.1]]], 4: [[[1.2, 4], [0, 1.2], [2.1, 1.2]], [[1.6, 2.4], [1.6, 0]]], 5: [[[2, 4], [0, 4], [0, 2.2], [2, 2.2], [2, 0], [0, 0]]],
    6: [[[1.9, 4], [0, 4], [0, 0], [2, 0], [2, 2.2], [0, 2.2]]], 8: [[[0, 0], [2, 0], [2, 4], [0, 4], [0, 0]], [[0, 2.1], [2, 2.1]]],
  };
  const numeral = (str, x, y, h, col, w = 0.15) => {
    const u = h / 4;
    const adv = 2.95 * u;
    const x0 = x - ((str.length - 1) * adv) / 2 - u;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    [...str].forEach((ch, i) => (STROKES[ch] || []).forEach((q) => line(q.map(([a, b]) => [x0 + i * adv + a * u * 0.95 + (b - 2) * u * 0.1, y - h / 2 + b * u]), h * w, col)));
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
  };
  // seven-segment digit, slightly slanted
  const digit = (ch, x, y, w, h, t, col) => {
    const s = SEG[ch];
    if (!s) return;
    const P = (u, v) => [x + u * w + (v - 0.5) * h * 0.1, y + (v - 0.5) * h];
    const seg = { a: [[0, 1], [1, 1]], b: [[1, 1], [1, 0.5]], c: [[1, 0.5], [1, 0]], d: [[0, 0], [1, 0]], e: [[0, 0.5], [0, 0]], f: [[0, 1], [0, 0.5]], g: [[0, 0.5], [1, 0.5]] };
    g.lineCap = 'butt';
    for (const k of s) {
      const [a, b] = seg[k].map(([u, v]) => P(u, v));
      const d = [(b[0] - a[0]) * 0.07, (b[1] - a[1]) * 0.07];
      line([[a[0] + d[0], a[1] + d[1]], [b[0] - d[0], b[1] - d[1]]], t, col);
    }
  };
  const number = (s, xr, y, w, h, t, col) => {
    [...String(s)].reverse().forEach((ch, i) => digit(ch, xr - w - i * w * 1.5, y, w, h, t, col));
  };
  const resize = (w) => {
    c.width = w;
    c.height = Math.round((w * height) / width);
    K = w / (box.x1 - box.x0);
    tex.dispose(); // its size on the graphics card is fixed
  };
  return { c, g, tex, X, Y, unit: () => K, path, fill, disc, line, text, numeral, digit, number, resize };
}

// What the garage and the ride use to run a dash: set() redraws when something
// other than the needle has changed, turn() moves the needle alone.
export function gaugeDriver({ kit, state, draw, lamps, needle, turn }) {
  draw();
  turn(0);
  return {
    texture: kit.tex,
    needle, // in cluster coordinates, to be scaled
    draw,
    set(next) {
      const lit = lamps();
      let changed = false;
      for (const k of Object.keys(next)) {
        if (state[k] === next[k]) continue;
        state[k] = next[k];
        if (k !== 'rpm') changed = true;
      }
      turn(state.rpm);
      if (changed || lamps() !== lit) draw();
    },
    // Redrawn many times a second while riding, a picture this large would
    // hold up the frames: a smaller one is sharp enough from the saddle.
    size(width = 2048) {
      if (kit.c.width === width) return;
      kit.resize(width);
      draw();
    },
    turn,
    state,
  };
}

export function createGauge() {
  if (typeof document === 'undefined') return null;
  const state = { rpm: 0, gear: 'N', on: true, speed: 0 };
  const kit = gaugeKit(GAUGE_BOX, 2048, 1351);
  const { c, g, tex, X, Y, fill, disc, line, text, numeral, digit, number } = kit;

  function draw() {
    const on = state.on;
    const lcd = on ? '#e6e7ee' : '#c3c6cb';
    const ink = '#1d1b1a';
    g.fillStyle = '#1c1a19';
    g.fillRect(0, 0, c.width, c.height);
    // wings: satin graphite floors
    for (const w of [GAUGE_LEFT, GAUGE_RIGHT]) {
      const gr = g.createLinearGradient(0, Y(1.3), 0, Y(-1.3));
      gr.addColorStop(0, '#8b9091');
      gr.addColorStop(0.35, '#6d7274');
      gr.addColorStop(1, '#575b5d');
      fill(w, gr);
    }
    // ---- left wing: lamps and knobs
    const lamp = (x, y, sym, col, lit) => {
      fill([[x - 0.17, y + 0.1], [x + 0.13, y + 0.16], [x + 0.17, y - 0.08], [x - 0.13, y - 0.14]], '#0d0c0c');
      if (sym) text(sym, x, y, sym.length > 2 ? 0.12 : 0.17, lit ? col : '#4a4746', { style: 'normal' });
    };
    const G = '#2fc35a';
    const O = '#ef8a2a';
    fill([[-1.17, 0.66], [-1.1, 0.97], [-0.86, 0.9], [-0.92, 0.6]], '#0d0c0c');
    fill([[-1.13, 0.79], [-1.02, 0.89], [-1.02, 0.83], [-0.92, 0.81], [-0.93, 0.74], [-1.03, 0.76], [-1.04, 0.69]], on ? G : '#3c4a40');
    lamp(-1.44, 0.6, 'KTRC', O, on);
    lamp(-1.47, 0.38, '⛭', O, on && state.rpm < 100);
    lamp(-1.52, 0.16, '≡D', '#3aa0ff', false);
    lamp(-1.14, 0.17, '△', O, on && state.rpm < 100);
    lamp(-1.42, -0.05, state.gear === 'N' ? 'N' : '', G, on);
    lamp(-1.52, -0.27, 'ABS', O, on && state.speed < 5);
    lamp(-1.16, -0.24, '', O, false);
    lamp(-1.42, -0.5, '', O, false);
    lamp(-1.28, -0.74, '', O, false);
    for (const [x, y] of GAUGE_KNOBS) disc(x, y, 0.17, '#2a2b2c');
    // ---- tachometer
    disc(0, 0, 1.12, '#141312');
    disc(0, 0, 1.03, '#8b8886');
    const face = g.createRadialGradient(X(-0.2), Y(0.3), 0.1 * kit.unit(), X(0), Y(0), kit.unit());
    face.addColorStop(0, on ? '#a5a9aa' : '#8f9394');
    face.addColorStop(1, on ? '#83888a' : '#6d7173');
    disc(0, 0, 0.98, face);
    const white = '#f4f2f0';
    const red = '#d8454c';
    for (let i = 0; i <= 36; i++) {
      const k = i / 2;
      if (k < 4 && i % 2) continue;
      const a = angleAt(k);
      const major = i % 4 === 0 || k <= 4;
      const r0 = k <= 4 ? 0.52 : major ? 0.42 : 0.5;
      line([[r0 * Math.cos(a), r0 * Math.sin(a)], [0.6 * Math.cos(a), 0.6 * Math.sin(a)]], major ? 0.011 : 0.007, k >= 16 ? red : white);
    }
    for (const k of [0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18]) {
      const a = angleAt(k);
      const r = k > 4 ? 0.78 : 0.82;
      numeral(String(k), r * Math.cos(a), r * Math.sin(a), k > 4 ? 0.135 : 0.115, k >= 16 ? red : white, k > 4 ? 0.17 : 0.16);
    }
    text('x1000', -0.14, 0.325, 0.088, white, { weight: '600' });
    text('r/min', 0.16, 0.27, 0.07, white, { weight: '600' });
    // gear and clock window
    fill([[0.2, 0.0], [0.42, 0.42], [0.86, 0.62], [0.99, 0.2], [0.96, -0.36], [0.6, -0.86], [0.26, -0.34]], '#1a1817');
    fill([[0.25, 0.0], [0.45, 0.32], [0.88, 0.36], [0.94, -0.02], [0.86, -0.42], [0.5, -0.46], [0.28, -0.3]], lcd);
    text('GEAR', 0.64, 0.25, 0.1, ink);
    if (state.gear === 'N') {
      line([[0.5, -0.14], [0.53, 0.15], [0.72, -0.14], [0.75, 0.15]], 0.045, ink);
    } else digit(String(state.gear), 0.53, 0.0, 0.17, 0.28, 0.045, ink);
    line([[0.3, -0.18], [0.92, -0.17]], 0.006, ink);
    text('CLOCK', 0.42, -0.24, 0.055, ink);
    number('100', 0.86, -0.34, 0.08, 0.13, 0.02, ink);
    text(':', 0.55, -0.335, 0.13, ink, { style: 'normal' });
    // the hub that the needle comes out of
    fill([[0.12, 0.13], [-0.06, 0.18], [-0.18, 0.05], [-0.13, -0.13], [0.05, -0.18], [0.18, -0.05]], '#0f0e0e');
    // ---- right wing: main LCD
    fill([[0.84, 0.52], [1.92, 0.52], [2.08, 0.2], [1.98, -0.64], [0.84, -0.64], [1.08, -0.4], [1.16, -0.05], [1.12, 0.26]], '#0f0e0e');
    const LX = [[0.93, 0.5], [1.9, 0.5], [1.96, -0.6], [0.95, -0.6], [1.17, -0.3], [1.21, 0.02], [1.15, 0.28]];
    fill(LX, lcd);
    text('TRIP A', 1.32, 0.36, 0.07, ink, { weight: '600' });
    number('00', 1.86, 0.4, 0.075, 0.12, 0.02, ink);
    text('km', 1.86, 0.28, 0.055, ink, { weight: '600' });
    line([[1.18, 0.22], [1.6, 0.22], [1.63, 0.3]], 0.006, ink);
    number(Math.round(state.speed), 1.86, 0.02, 0.17, 0.32, 0.045, ink);
    text('km/h', 1.8, -0.2, 0.065, ink);
    text('POWER  KTRC  KQS', 1.5, -0.24, 0.06, ink, { weight: '600' });
    line([[1.18, -0.18], [1.72, -0.18]], 0.006, ink);
    fill([[1.2, -0.3], [1.3, -0.3], [1.27, -0.52], [1.17, -0.52]], ink);
    text('F', 1.235, -0.41, 0.12, lcd);
    digit('1', 1.4, -0.41, 0.07, 0.16, 0.025, ink);
    text('AV', 1.58, -0.33, 0.055, ink, { weight: '600' });
    for (const x of [1.62, 1.72, 1.82]) digit('-', x, -0.42, 0.06, 0.1, 0.02, ink);
    text('km/L', 1.84, -0.53, 0.06, ink);
    // fuel and temperature bars round the tachometer
    for (let i = 0; i < 6; i++) {
      const a = ((24 - i * 4.4) * Math.PI) / 180;
      line([[1.17 * Math.cos(a), 1.17 * Math.sin(a)], [1.25 * Math.cos(a), 1.25 * Math.sin(a)]], 0.05, ink);
    }
    // right arrow lamp and shift light
    fill([[0.72, 0.68], [0.74, 0.9], [1.0, 0.92], [1.2, 0.72]], '#0d0c0c');
    fill([[0.8, 0.77], [0.9, 0.77], [0.9, 0.72], [1.0, 0.81], [0.9, 0.89], [0.9, 0.84], [0.8, 0.84]], '#3c4a40');
    const shift = on && state.rpm > SHIFT;
    fill([[0.76, -0.94], [0.8, -0.76], [1.08, -0.76], [1.04, -0.94]], shift ? '#ffb347' : '#c8642c');
    tex.needsUpdate = true;
  }
  const lamps = () => `${state.rpm < 100} ${state.rpm > SHIFT}`;
  const needle = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape([[0.14, 0.037], [0.88, 0.008], [0.88, -0.008], [0.14, -0.037]].map(([x, y]) => new THREE.Vector2(x, y)))),
    new THREE.MeshStandardMaterial({ name: 'needle', color: '#f7f6f5', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.32 })
  );
  needle.name = 'GaugeNeedle';
  const turn = (rpm) => {
    needle.rotation.z = angleAt(rpm / 1000);
  };
  return gaugeDriver({ kit, state, draw, lamps, needle, turn });
}
