// The dashes of the other bikes, laid out from press close-ups.
// YZF-R6: black tachometer to 18,000 with the gear window set into it, warning
// lamps and the LCD on its right, the shift light on top.
import * as THREE from 'three';
import { gaugeKit, gaugeDriver } from './gauge.js';

const DEG = Math.PI / 180;
export const R6_BOX = { x0: -2, x1: 2.6, y0: -1.4, y1: 1.8 };
// (tachometer face = 1, origin at its centre, y up)
const R6_SCALE = [[0, 276], [1, 269.5], [2, 259], [3, 248], [4, 236], [5, 222], [6, 207], [8, 171.5], [10, 134], [12, 97], [14, 60], [16, 23], [18, -5]];
const angle = (scale, k) => {
  const v = Math.max(0, Math.min(scale[scale.length - 1][0], k));
  const i = Math.max(1, scale.findIndex((q) => v <= q[0]));
  const [a, b] = [scale[i - 1], scale[i]];
  return (a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0])) * DEG;
};
const R6_SHIFT = 15000;
const R6_LAMPS = [[0.855, 0.97], [1.1, 1.0], [1.34, 1.03], [1.595, 1.06], [1.005, 0.735], [1.255, 0.77], [1.495, 0.8], [1.74, 0.83], [1.99, 0.87]];

export function createR6Gauge() {
  if (typeof document === 'undefined') return null;
  const state = { rpm: 0, gear: 'N', on: true, speed: 0 };
  const kit = gaugeKit(R6_BOX, 2048, Math.round((2048 * 3.2) / 4.6));
  const { c, g, tex, X, Y, fill, disc, line, text, numeral, digit, number } = kit;
  const at = (k) => angle(R6_SCALE, k);
  const lamps = () => `${state.rpm < 100} ${state.rpm > R6_SHIFT}`;
  function draw() {
    const on = state.on;
    const ink = '#17170f';
    const lcd = on ? '#b9b183' : '#8d8f59';
    const white = '#f1f0ee';
    const red = '#e2231a';
    g.fillStyle = '#0b0b0b';
    g.fillRect(0, 0, c.width, c.height);
    // ---- LCD on the right, the tachometer cut out of it
    fill([[0.5, 0.42], [2.13, 0.57], [2.16, -0.1], [1.64, -0.95], [0.5, -0.95]], lcd);
    // ---- lamps
    const stopped = on && state.rpm < 100;
    const lit = { 4: ['#ffa21a', stopped || state.speed < 5], 6: ['#12d27c', state.gear === 'N'], 7: ['#ff8a1a', stopped] };
    R6_LAMPS.forEach(([x, y], i) => {
      const l = lit[i] && lit[i][1] && on ? lit[i][0] : '';
      disc(x, y, 0.096, '#040404');
      disc(x, y, 0.086, l || '#161616');
      if (i === 4) { text('ABS', x, y - 0.005, 0.075, l ? '#1c1206' : '#242424', { style: 'normal' }); }
      if (i === 6) text('N', x, y - 0.005, 0.13, l ? '#043a22' : '#242424', { style: 'normal' });
    });
    // ---- tachometer
    disc(0, 0, 1.1, '#101011');
    disc(0, 0, 1, '#0c0b0c');
    for (let i = 0; i <= 36; i++) {
      const k = i / 2;
      const major = i % 2 === 0;
      if (k < 1 && !major) continue;
      const a = at(k);
      const [r0, r1] = [major ? 0.85 : 0.89, 0.97];
      const w = major ? 0.017 : 0.007;
      const q = (r, s) => [r * Math.cos(a) - s * Math.sin(a), r * Math.sin(a) + s * Math.cos(a)];
      fill([q(r0, -w * 0.25), q(r1, -w), q(r1, w), q(r0, w * 0.25)], k >= 16.5 ? red : white);
    }
    // red zone
    g.beginPath();
    g.arc(X(0), Y(0), 0.955 * kit.unit(), -at(16.5), -at(18));
    g.lineWidth = 0.028 * kit.unit();
    g.strokeStyle = red;
    g.stroke();
    for (const k of [0, 2, 4, 8, 10, 12, 14, 16, 18]) {
      const a = at(k);
      const r = k < 6 ? 0.73 : k > 8 ? 0.76 : 0.77;
      numeral(String(k), r * Math.cos(a), r * Math.sin(a), 0.118, white, 0.16);
    }
    text('x1000 r/min', -0.03, 0.3, 0.088, white, { weight: '600' });
    text('GEAR', 0.42, -0.295, 0.075, white, { weight: '600' });
    // the model name stands where the 6 would be
    g.save();
    g.translate(X(-0.6), Y(-0.275));
    g.transform(1.35, 0, -0.35, 1, 0, 0);
    g.font = `800 ${Math.round(0.155 * kit.unit())}px Kanit, Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = white;
    g.fillText('R6', 0, 0);
    g.restore();
    // gear window
    const win = [[0.6, -0.225], [0.955, -0.175]];
    for (let i = 0; i <= 10; i++) { const a = (-10.5 - i * 3.75) * DEG; win.push([0.972 * Math.cos(a), 0.972 * Math.sin(a)]); }
    fill([...win, [0.655, -0.71]], lcd);
    if (state.gear === 'N') digit('-', 0.68, -0.38, 0.1, 0.2, 0.035, ink);
    else digit(String(state.gear), 0.7, -0.4, 0.115, 0.22, 0.036, ink);
    disc(0, 0, 0.165, '#1d1d1e');
    // ---- LCD figures
    if (on) {
      number('78', 1.36, 0.34, 0.085, 0.12, 0.02, ink);
      text('°C', 1.46, 0.395, 0.07, ink, { style: 'normal' });
      line([[1.13, 0.235], [1.52, 0.255]], 0.008, ink);
      text('TCS', 1.22, 0.165, 0.085, ink, { style: 'normal', weight: '600' });
      digit('1', 1.4, 0.13, 0.07, 0.15, 0.024, ink);
      line([[1.13, 0.01], [1.54, 0.03]], 0.008, ink);
      fill([[1.57, 0.31], [2.1, 0.33], [2.1, 0.22], [1.57, 0.2]], ink);
      text('MODE', 1.84, 0.262, 0.085, lcd, { style: 'normal' });
      fill([[1.75, 0.18], [1.94, 0.185], [1.94, 0.075], [1.75, 0.07]], ink);
      text('STD', 1.845, 0.125, 0.085, lcd, { style: 'normal' });
      number(Math.round(state.speed), 1.93, -0.24, 0.215, 0.4, 0.058, ink);
      text('km/h', 2.05, -0.03, 0.07, ink, { style: 'normal', weight: '600' });
      number('5', 1.76, -0.63, 0.085, 0.14, 0.022, ink);
      text('ODO', 0.98, -0.72, 0.075, ink, { style: 'normal', weight: '600' });
      line([[1.02, -0.85], [1.66, -0.84]], 0.008, ink);
    }
    // ---- buttons' lettering
    for (const [s, y] of [['SELECT', -0.07], ['RESET', -0.315]]) {
      fill([[-1.62, y + 0.05], [-1.19, y + 0.075], [-1.17, y - 0.045], [-1.6, y - 0.07]], white);
      text(s, -1.395, y, 0.088, '#111111', { style: 'normal' });
    }
    // ---- shift light
    disc(0.47, 1.29, 0.2, state.rpm > R6_SHIFT && on ? '#fff6dd' : '#8d8f92');
    if (!(state.rpm > R6_SHIFT && on)) for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) line([[0.47 - 0.19, 1.29 + i * 0.045 - s * 0.09], [0.47 + 0.19, 1.29 + i * 0.045 + s * 0.09]], 0.007, '#c9cbce');
    tex.needsUpdate = true;
  }
  const needle = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape([[-0.14, 0.016], [0.94, 0.007], [0.94, -0.007], [-0.14, -0.016]].map(([x, y]) => new THREE.Vector2(x, y)))),
    new THREE.MeshStandardMaterial({ name: 'needle', color: '#f7f6f5', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.32 })
  );
  needle.name = 'GaugeNeedle';
  return gaugeDriver({ kit, state, draw, lamps, needle, turn: (rpm) => { needle.rotation.z = at(rpm / 1000); } });
}

// a printed face, the picture spread over the box; k = metres per unit
export function gaugeFace(gauge, box, outlineGeo, k) {
  const p = outlineGeo.attributes.position;
  const uv = outlineGeo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / k - box.x0) / (box.x1 - box.x0), (p.getY(i) / k - box.y0) / (box.y1 - box.y0));
  const face = new THREE.Mesh(
    outlineGeo,
    new THREE.MeshPhysicalMaterial({
      name: 'gauge', map: gauge ? gauge.texture : null, emissiveMap: gauge ? gauge.texture : null, emissive: '#ffffff', emissiveIntensity: gauge ? 0.32 : 0,
      roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.05, color: gauge ? '#ffffff' : '#111111',
    })
  );
  face.name = 'GaugeFace';
  return face;
}

// CBR600RR: a colour screen that carries everything: the tachometer as a bar
// bent round the lower left corner, speed, gear in a box, the riding modes and
// the strip of shift lights above it. (screen = 2 x 1.18, origin at its centre)
export const CBR_BOX = { x0: -1.6, x1: 1.6, y0: -0.95, y1: 1.4 };
// thousands of revs: [inner edge of the bar, outer edge]
const CBR_BAR = [[0, -0.796, -0.179, -0.908, -0.158], [1, -0.777, -0.112, -0.885, -0.068], [2, -0.752, -0.055, -0.842, 0.052], [3, -0.7, 0.03, -0.776, 0.164], [4, -0.632, 0.1, -0.7, 0.262], [5, -0.55, 0.152, -0.605, 0.342], [6, -0.44, 0.202, -0.478, 0.4], [7, -0.33, 0.232, -0.352, 0.428], [9, -0.11, 0.244, -0.112, 0.438], [17.2, 0.93, 0.232, 0.93, 0.438]];
const CBR_NUMS = [[0, -0.965, -0.161], [1, -0.94, -0.069], [3, -0.825, 0.203], [5, -0.643, 0.396], [7, -0.384, 0.504], [9, -0.117, 0.516], [11, 0.123, 0.519], [13, 0.368, 0.527], [15, 0.635, 0.527], [17, 0.925, 0.527]];
const CBR_LEDS = [[-0.347, -0.215, -0.109, -0.247], [-0.141, -0.012, 0.09, -0.049], [0.051, 0.166, 0.264, 0.139], [0.243, 0.358, 0.457, 0.331], [0.43, 0.766, 0.862, 0.492]];
const CBR_SHIFT = 12800; // the first of the five lights; then one each 350 rpm

export function createCBRGauge() {
  if (typeof document === 'undefined') return null;
  const state = { rpm: 0, gear: 'N', on: true, speed: 0 };
  const kit = gaugeKit(CBR_BOX, 2048, Math.round((2048 * 2.35) / 3.2));
  const { c, g, tex, X, Y, fill, disc, line, text } = kit;
  const steps = 4; // quads per 1000 rpm
  const at = (k) => {
    const i = Math.max(1, CBR_BAR.findIndex((q) => k <= q[0]));
    const [a, b] = [CBR_BAR[i - 1], CBR_BAR[i]];
    const t = (k - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t);
  };
  const edge = (o, from = 0, to = 17.2) => Array.from({ length: 70 }, (_, i) => at(from + ((to - from) * i) / 69).slice(o, o + 2));
  const lights = () => (state.on ? Math.max(0, Math.min(6, Math.ceil((state.rpm - CBR_SHIFT) / 350))) : 0);
  const lamps = () => `${state.rpm < 100} ${lights()}`;
  const plain = { style: 'normal', weight: '500' };
  function draw() {
    const on = state.on;
    const ink = '#16181b';
    const grey = '#6d7177';
    const white = on ? '#dfe1ea' : '#3c3e42';
    const red = '#a31621';
    g.fillStyle = '#1b1c1d';
    g.fillRect(0, 0, c.width, c.height);
    // channel of the shift lights
    fill([[-0.52, 1.09], [-0.34, 0.8], [1.24, 0.79], [1.06, 1.1]], '#252627');
    const lit = lights();
    CBR_LEDS.forEach(([a, b, d, e], i) => {
      const flash = lit > 5 || i < lit;
      fill([[a, 1.045], [b, 1.045], [d, 0.912], [e, 0.912]], flash ? (i > 3 ? '#ff5a4a' : '#ffffff') : '#8f9193');
      if (!flash) for (let j = 1; j < 5; j++) line([[a + (e - a) * (j / 5), 1.045 - 0.133 * (j / 5)], [b + (d - b) * (j / 5), 1.045 - 0.133 * (j / 5)]], 0.007, '#c6c8c9');
    });
    // ---- lamps
    const stopped = on && state.rpm < 100;
    const arrow = (x, y, s, col) => fill([[x + s * 0.075, y], [x, y + 0.075], [x, y + 0.036], [x - s * 0.07, y + 0.036], [x - s * 0.07, y - 0.036], [x, y - 0.036], [x, y - 0.075]], col);
    const ringLamp = (x, y, s, l) => {
      g.beginPath();
      g.arc(X(x), Y(y), 0.068 * kit.unit(), 0, 7);
      g.lineWidth = 0.014 * kit.unit();
      g.strokeStyle = l;
      g.stroke();
      text(s, x, y, s.length > 1 ? 0.062 : 0.1, l, { style: 'normal', weight: '700' });
    };
    ringLamp(-0.575, 0.856, 'T', stopped ? '#f0922a' : '#2b2c2d');
    arrow(-1.262, 0.375, -1, '#263029');
    arrow(1.262, 0.381, 1, '#263029');
    text('N', -1.262, 0.56, 0.13, state.gear === 'N' && on ? '#2fd467' : '#263029', { style: 'normal' });
    ringLamp(1.265, 0.151, 'ABS', on && state.speed < 5 ? '#f0922a' : '#2b2c2d');
    const oil = stopped ? '#e8404a' : '#33282a';
    fill([[-1.35, 0.175], [-1.31, 0.185], [-1.24, 0.185], [-1.19, 0.165], [-1.17, 0.18], [-1.21, 0.125], [-1.31, 0.125]], oil);
    // ---- the screen
    g.beginPath();
    g.roundRect(X(-1), Y(0.59), 2 * kit.unit(), 1.18 * kit.unit(), 0.055 * kit.unit());
    g.fillStyle = white;
    g.fill();
    if (!on) { tex.needsUpdate = true; return; }
    // tachometer: track of the bar, its figures, red from 15,000
    const lane = [...edge(0), ...edge(2).reverse()];
    fill(lane, '#c9ccd8');
    fill([...edge(0, 15, 17.2), ...edge(2, 15, 17.2).reverse()], '#e3b9c0');
    line(edge(0), 0.0065, grey);
    for (const [k, x, y] of CBR_NUMS) text(String(k), x, y, 0.1, k > 14 ? red : ink, plain);
    for (let k = 1; k <= 17; k++) { const [, , a, b] = at(k); disc(a, b + (k > 5 ? 0.014 : 0.006), 0.0065, k > 14 ? red : ink); }
    line([[0.655, 0.458], [0.93, 0.458]], 0.008, red);
    text('10:24', -0.83, 0.508, 0.1, ink, plain);
    text('×1000 r/min', 0.76, 0.192, 0.062, ink, plain);
    // speed, gear
    text(String(Math.round(state.speed)), 0.3, -0.045, 0.42, '#33363b', { style: 'normal', weight: '600', align: 'right' });
    text('km/h', 0.435, -0.176, 0.075, ink, plain);
    fill([[0.604, 0.144], [0.925, 0.144], [0.925, -0.201], [0.604, -0.201]], ink);
    fill([[0.614, 0.134], [0.915, 0.134], [0.915, -0.191], [0.614, -0.191]], state.gear === 'N' ? '#bfe3c8' : '#c3c7d2');
    text(String(state.gear), 0.765, -0.045, 0.33, ink, { style: 'normal', weight: '700' });
    // warning field, figures below
    if (stopped && state.speed < 1) {
      fill([[0.365, -0.246], [0.978, -0.246], [0.978, -0.405], [0.365, -0.405]], '#e2a92c');
      text('SIDE STAND', 0.67, -0.332, 0.092, ink, { style: 'normal', weight: '600' });
    }
    line([[0.31, -0.435], [0.965, -0.435]], 0.005, grey);
    text('REV', 0.43, -0.485, 0.058, grey, plain);
    text(`${state.rpm < 100 ? 0 : 'MAX 15000'}`, 0.76, -0.53, 0.07, ink, plain);
    line([[-0.13, -0.41], [0.29, -0.41]], 0.005, grey);
    text('82 °C', 0.15, -0.36, 0.08, ink, plain);
    text('TOTAL', -0.055, -0.452, 0.058, grey, plain);
    text('1024 km', 0.16, -0.53, 0.075, ink, plain);
    // riding modes: power, torque control, wheelie, engine brake
    fill([[-0.985, -0.238], [-0.645, -0.238], [-0.59, -0.302], [-0.175, -0.302], [-0.175, -0.425], [-0.985, -0.425]], '#1c1e22');
    text('MODE 1', -0.82, -0.273, 0.07, '#e6e7ea', plain);
    [['P', '1'], ['T', '2'], ['W', '1'], ['EB', '3']].forEach(([a, b], i) => {
      const x = -0.884 + i * 0.2025;
      text(a, x, -0.367, 0.105, '#f0f1f3', plain);
      line([[x - 0.1, -0.427], [x + 0.1, -0.427], [x + 0.1, -0.548], [x - 0.1, -0.548], [x - 0.1, -0.427]], 0.006, ink);
      text(b, x, -0.49, 0.115, ink, { style: 'normal', weight: '600' });
    });
    tex.needsUpdate = true;
  }
  // the bar itself is a strip of its own: as many quads as there are revs
  const n = 17 * steps;
  const pos = [];
  const col = [];
  const idx = [];
  const [slate, hot] = [new THREE.Color('#1d3f7c'), new THREE.Color('#c4122a')];
  for (let i = 0; i <= n; i++) {
    const [a, b, d, e] = at(i / steps);
    pos.push(a, b, 0, d, e, 0);
    const q = i / steps > 14.9 ? hot : slate;
    col.push(q.r, q.g, q.b, q.r, q.g, q.b);
    if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const bar = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'revBar', vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }));
  bar.name = 'GaugeBar';
  const drive = gaugeDriver({ kit, state, draw, lamps, needle: bar, turn: (rpm) => { geo.setDrawRange(0, state.on ? 6 * Math.min(n, Math.round((rpm / 1000) * steps)) : 0); } });
  drive.bends = true; // drawn by itself: it changes its shape, not its place
  return drive;
}
