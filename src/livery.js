// Livery artwork drawn on canvases at runtime (no external images).
//
// SIDE: one texture for every side-facing panel (fairings, side covers, tail),
// mapped with a side projection over SIDE_BOX. FRONT: the nose panels, mapped
// with a front projection over FRONT_BOX. Coordinates below are the traced
// positions of the 2019 KRT Edition graphics, in metres.
import * as THREE from 'three';
import { newSide, newTail } from './livery-new.js';

export const SIDE_BOX = { X0: -1.02, X1: 1.0, Y0: 0.1, Y1: 1.11 };
export const FRONT_BOX = { Z0: -0.26, Z1: 0.26, Y0: 0.66, Y1: 0.96 };

const canvas = (w, h) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

function finish(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export const sideUV = (x, y) => [(x - SIDE_BOX.X0) / (SIDE_BOX.X1 - SIDE_BOX.X0), (y - SIDE_BOX.Y0) / (SIDE_BOX.Y1 - SIDE_BOX.Y0)];
function painter(c, box, flipX = false) {
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const sx = W / (box.X1 - box.X0);
  const sy = H / (box.Y1 - box.Y0);
  const P = (x, y) => [((x - box.X0) / (box.X1 - box.X0)) * W, (1 - (y - box.Y0) / (box.Y1 - box.Y0)) * H];
  const poly = (pts, fill) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [px, py] = P(x, y);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // band of constant width w between A and B (perpendicular offset d)
  const band = (A, B, d, w, fill, skew = 0) => {
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const l = Math.hypot(dx, dy);
    const nx = -dy / l;
    const ny = dx / l;
    const o = (Q, k) => [Q[0] + nx * k, Q[1] + ny * k];
    poly([o(A, d), o([B[0] + skew, B[1]], d), o([B[0] + skew, B[1]], d + w), o(A, d + w)], fill);
  };
  // slanted parallelogram "slash": centre c, length l along dir, thickness t, lean
  const slash = (cx, cy, l, t, fill, ang = 0.18, lean = 0.55) => {
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const a = [cx - (ux * l) / 2, cy - (uy * l) / 2];
    const b = [cx + (ux * l) / 2, cy + (uy * l) / 2];
    poly([a, b, [b[0] + lean * t, b[1] + t], [a[0] + lean * t, a[1] + t]], fill);
  };
  const text = (x, y, str, size, { font = 'Arial', weight = '800', style = 'italic', color = '#fff', rot = 0, sxk = 1, align = 'center' } = {}) => {
    const [px, py] = P(x, y);
    g.save();
    g.translate(px, py);
    if (flipX) g.scale(-1, 1);
    g.rotate(rot);
    g.scale(sxk, 1);
    g.font = `${style} ${weight} ${Math.round(size * sy)}px ${font}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(str, 0, 0);
    g.restore();
  };
  return { g, P, poly, band, slash, text, sx, sy, W, H };
}

// Web fonts are used when the page has loaded them (the viewer re-draws the
// livery once fonts are ready); otherwise the system fallbacks apply.
export const LIVERY_FONTS = ['700 64px "Kaushan Script"', 'italic 800 64px "Kanit"'];
const SCRIPT = '"Kaushan Script", "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive';
const BOLD = '"Kanit", "Arial Black", "Helvetica Neue", Arial, sans-serif';

// ---------------------------------------------------------------- side
// KRT side graphics. The studio side photos were unwrapped onto the model's
// own surface through the solved cameras and the colour regions outlined
// there, separately for each side (the two sides are not mirror images).
// Keys: A lime, B yellow-green, C silver, D graphite, K black field.
const RIGHT_SIDE = [
  // side cover
  ['K', [[0.082, 0.739], [0.094, 0.757], [0.155, 0.742], [0.118, 0.7345]]],
  ['D', [[0.118, 0.7345], [0.155, 0.743], [0.204, 0.731], [0.19, 0.7195], [0.165, 0.7235]]],
  ['A', [[-0.06, 0.8015], [-0.05, 0.84], [0.05, 0.84], [0.045, 0.817], [0.1, 0.798], [0.204, 0.757], [0.24, 0.7535], [0.213, 0.742], [0.185, 0.7485], [0.09, 0.776], [0.0, 0.796]]],
  ['B', [[-0.085, 0.8005], [-0.05, 0.8], [0.06, 0.7765], [0.2, 0.741], [0.207, 0.736], [0.185, 0.7345], [0.06, 0.7685], [-0.072, 0.793]]],
  ['C', [[-0.22, 0.756], [-0.165, 0.7535], [0.085, 0.697], [0.07, 0.6925], [0.045, 0.6925], [-0.19, 0.7455], [-0.22, 0.751]]],
  ['B', [[-0.008, 0.7215], [0.016, 0.747], [0.03, 0.7505], [0.05, 0.7485], [0.181, 0.7215], [0.176, 0.712], [0.16, 0.7035], [0.145, 0.7005], [0.085, 0.7005], [0.035, 0.711]]],
  ['K', [[0.033, 0.7195], [0.038, 0.7245], [0.132, 0.706], [0.118, 0.7035], [0.075, 0.711]]],
  ['A', [[-0.047, 0.669], [-0.049, 0.677], [-0.03, 0.699], [-0.002, 0.696], [-0.001, 0.687], [-0.01, 0.68], [-0.028, 0.672]]],
  // mid cowl, upper tail
  ['B', [[0.158, 0.691], [0.17, 0.698], [0.2, 0.7055], [0.206, 0.699], [0.2, 0.69], [0.178, 0.687]]],
  ['B', [[0.11, 0.693], [0.165, 0.691], [0.187, 0.683], [0.186, 0.678], [0.15, 0.686]]],
  ['C', [[0.08, 0.6905], [0.11, 0.6895], [0.2, 0.672], [0.19, 0.66], [0.17, 0.659], [0.1, 0.674], [0.07, 0.686]]],
  ['A', [[0.008, 0.653], [0.05, 0.6725], [0.07, 0.669], [0.168, 0.655], [0.155, 0.638], [0.14, 0.633], [0.11, 0.6355]]],
  ['A', [[0.06, 0.634], [0.13, 0.6215], [0.128, 0.618], [0.06, 0.6305]]],
  ['B', [[-0.033, 0.636], [-0.015, 0.644], [-0.005, 0.6435], [0.12, 0.615], [0.108, 0.6015], [0.1, 0.6005], [-0.02, 0.632]]],
  ['C', [[-0.03, 0.6335], [-0.015, 0.63], [0.1, 0.5995], [0.09, 0.572], [0.07, 0.572]]],
  // mid cowl, front
  ['D', [[0.35, 0.613], [0.36, 0.628], [0.538, 0.5945], [0.535, 0.579], [0.38, 0.6105]]],
  ['B', [[0.373, 0.634], [0.385, 0.6455], [0.4, 0.645], [0.505, 0.6245], [0.517, 0.619], [0.5195, 0.612], [0.515, 0.605], [0.5, 0.6025]]],
  ['B', [[0.412, 0.6745], [0.42, 0.6765], [0.475, 0.6635], [0.47, 0.6605], [0.44, 0.664], [0.413, 0.672]]],
  ['A', [[0.42, 0.6835], [0.43, 0.6845], [0.505, 0.661], [0.47, 0.6675]]],
  ['A', [[0.325, 0.5865], [0.345, 0.606], [0.36, 0.61], [0.42, 0.597], [0.487, 0.5855], [0.46, 0.5835], [0.46, 0.58], [0.4895, 0.5475], [0.482, 0.5455], [0.45, 0.5475], [0.43, 0.57], [0.415, 0.5895], [0.36, 0.602], [0.342, 0.5865]]],
  ['A', [[0.302, 0.57], [0.36, 0.56], [0.39, 0.549], [0.44, 0.547], [0.492, 0.543], [0.483, 0.531], [0.46, 0.5295], [0.4, 0.5415], [0.35, 0.554], [0.303, 0.564]]],
  ['B', [[0.285, 0.5465], [0.299, 0.56], [0.46, 0.5225], [0.471, 0.5205], [0.453, 0.5045], [0.443, 0.504]]],
  ['D', [[0.28, 0.542], [0.449, 0.4995], [0.41, 0.468], [0.384, 0.432], [0.35, 0.388], [0.245, 0.437], [0.225, 0.447], [0.25, 0.47], [0.27, 0.5]]],
  ['B', [[0.215, 0.4375], [0.225, 0.4425], [0.275, 0.414], [0.31, 0.3955], [0.338, 0.383], [0.312, 0.379], [0.301, 0.383], [0.28, 0.4], [0.25, 0.42]]],
];
const LEFT_SIDE = [
  ['K', [[0.045, 0.711], [0.053, 0.7465], [0.07, 0.759], [0.15, 0.743], [0.137, 0.729], [0.15, 0.7215], [0.135, 0.7085], [0.11, 0.7]]],
  ['K', [[-0.22, 0.741], [-0.19, 0.739], [-0.11, 0.721], [-0.14, 0.7], [-0.22, 0.705]]],
  ['D', [[0.137, 0.73], [0.15, 0.742], [0.195, 0.7325], [0.185, 0.724], [0.17, 0.7215], [0.15, 0.7205]]],
  ['A', [[-0.055, 0.8025], [-0.03, 0.807], [0.015, 0.8175], [0.04, 0.8115], [0.2, 0.7575], [0.24, 0.7535], [0.212, 0.742], [0.17, 0.7535], [0.06, 0.779]]],
  ['B', [[-0.08, 0.7935], [-0.06, 0.798], [0.2, 0.74], [0.196, 0.7335], [0.17, 0.7375]]],
  ['C', [[-0.22, 0.756], [-0.165, 0.7545], [0.082, 0.6985], [0.07, 0.692], [0.045, 0.6915], [-0.19, 0.7455], [-0.22, 0.751]]],
  ['B', [[0.048, 0.7505], [0.056, 0.7495], [0.1, 0.7355], [0.138, 0.7075], [0.132, 0.7015], [0.106, 0.6995]]],
  ['B', [[0.155, 0.6915], [0.198, 0.703], [0.217, 0.705], [0.222, 0.6985], [0.241, 0.6915], [0.225, 0.6805], [0.205, 0.6815], [0.17, 0.6875]]],
  ['C', [[0.075, 0.6835], [0.1, 0.691], [0.12, 0.6905], [0.212, 0.6765], [0.198, 0.662], [0.15, 0.6705], [0.1, 0.68]]],
  ['A', [[0.049, 0.6565], [0.052, 0.663], [0.092, 0.6735], [0.15, 0.6635], [0.095, 0.6455]]],
  ['A', [[0.162, 0.6625], [0.187, 0.6615], [0.178, 0.6485]]],
  ['A', [[0.08, 0.6275], [0.142, 0.622], [0.132, 0.6175]]],
  ['B', [[-0.03, 0.634], [-0.013, 0.6445], [0.0, 0.6425], [0.13, 0.614], [0.107, 0.601], [0.095, 0.6035]]],
  ['C', [[-0.03, 0.6325], [0.0, 0.625], [0.107, 0.5995], [0.09, 0.572], [0.07, 0.572]]],
  ['D', [[0.358, 0.617], [0.369, 0.632], [0.54, 0.5955], [0.538, 0.579], [0.5, 0.5865]]],
  ['B', [[0.382, 0.6405], [0.413, 0.6705], [0.42, 0.67], [0.497, 0.6515], [0.523, 0.6225], [0.49, 0.6295], [0.407, 0.6495], [0.418, 0.643], [0.432, 0.6225]]],
  ['B', [[0.424, 0.681], [0.431, 0.685], [0.472, 0.675], [0.465, 0.671], [0.445, 0.6745]]],
  ['A', [[0.435, 0.6965], [0.442, 0.6975], [0.52, 0.6705], [0.48, 0.679], [0.45, 0.6885]]],
  ['A', [[0.34, 0.6], [0.344, 0.6075], [0.385, 0.6005], [0.435, 0.5855], [0.448, 0.5915], [0.476, 0.583], [0.513, 0.5535], [0.505, 0.55], [0.45, 0.5625], [0.37, 0.578], [0.354, 0.587]]],
  ['A', [[0.305, 0.5685], [0.312, 0.5725], [0.39, 0.5505], [0.44, 0.544], [0.452, 0.5465], [0.494, 0.535], [0.483, 0.5275], [0.455, 0.5295], [0.39, 0.5445], [0.35, 0.556]]],
  ['B', [[0.288, 0.5495], [0.299, 0.562], [0.469, 0.518], [0.447, 0.503]]],
  ['D', [[0.28, 0.545], [0.445, 0.4995], [0.41, 0.468], [0.384, 0.432], [0.35, 0.388], [0.245, 0.437], [0.225, 0.447], [0.25, 0.47], [0.27, 0.5]]],
  ['B', [[0.215, 0.4375], [0.229, 0.4425], [0.28, 0.411], [0.333, 0.381], [0.302, 0.379], [0.282, 0.3995]]],
];

// pixels along a side of the bike; a phone's screen has no use for all of them
let long = 4096;
export const sideSize = (n) => (long = n);

export function sideLivery(L, mirror = false) {
  const fresh = newSide(L, mirror, canvas, SIDE_BOX, long);
  if (fresh) {
    const t = finish(fresh.map);
    t.userData.coat = finish(fresh.coat);
    t.userData.coat.colorSpace = THREE.NoColorSpace;
    return t;
  }
  const c = canvas(long, long / 2);
  if (!c) return null;
  const box = { X0: SIDE_BOX.X0, X1: SIDE_BOX.X1, Y0: SIDE_BOX.Y0, Y1: SIDE_BOX.Y1 };
  const { g, poly, text } = painter(c, box, mirror);
  const base = L.body.color;
  g.fillStyle = base;
  g.fillRect(0, 0, c.width, c.height);
  // side cover and mid cowl: satin graphite under the graphics
  const panel = L.panel || base;
  // (it deepens to black towards the upper cowl, without an edge)
  {
    const px = (x) => ((x - box.X0) / (box.X1 - box.X0)) * c.width;
    const py = (y) => ((box.Y1 - y) / (box.Y1 - box.Y0)) * c.height;
    const gr = g.createLinearGradient(px(0.49), py(0.707), px(0.418), py(0.611));
    gr.addColorStop(0, base);
    gr.addColorStop(1, panel);
    g.fillStyle = gr;
    g.fillRect(px(-0.24), py(0.86), px(0.62) - px(-0.24), py(0.35) - py(0.86));
  }
  const COL = { A: L.stripeA, B: L.stripeB, C: L.stripeC, D: L.stripeD, K: base };
  for (const [k, pts] of mirror ? LEFT_SIDE : RIGHT_SIDE) poly(pts, COL[k]);
  // ---- lower fairing (P4): dark graphite with the team wordmark (its top
  // follows the seam with P2, a hair above it, and it runs back over both
  // sides' tails)
  poly([[0.46, 0.362], [0.46, 0.13], [-0.34, 0.13], [-0.34, 0.25], [-0.13, 0.252], [-0.04, 0.33], [0.06, 0.37], [0.151, 0.403], [0.375, 0.361]], L.lower || L.body.color);
  // (the mirrored canvas flips the turn as well, hence the sign)
  const slope = mirror ? -0.2 : 0.2;
  text(mirror ? 0.08 : 0.069, mirror ? 0.257 : 0.254, 'Kawasaki', 0.042, { font: BOLD, weight: '900', style: 'italic', color: '#f2f3f4', rot: slope, sxk: mirror ? 1.0 : 1.15 });
  if (L.id === 'krt') text(mirror ? 0.062 : 0.057, mirror ? 0.23 : 0.228, 'Racing Team', 0.023, { font: BOLD, weight: '800', style: 'italic', color: '#d5d8db', rot: slope, sxk: 1.18 });
  // ---- upper cowl script
  text(0.568, 0.703, 'Ninja', 0.05, { font: SCRIPT, weight: '700', style: 'italic', color: '#dfe2e5', rot: mirror ? -0.28 : 0.28, sxk: 1.4 });
  return finish(c);
}

// ------------------------------------------------- tail cowl model graphic
// Laid out along the cowl's outer edge (u, from the tail tip forward; w, in
// from that edge) as on the press close-up: a lime wedge edged in black with
// the model name, and a yellow flash behind it.
export const TAIL_DECAL = { len: 1.16, wid: 0.42 };
export function tailDecal(L, mirror = false) {
  const fresh = newTail(L, mirror, canvas, TAIL_DECAL);
  if (fresh) return finish(fresh);
  const c = canvas(1024, 370);
  if (!c) return null;
  const g = c.getContext('2d');
  const P = (u, w) => [(u / TAIL_DECAL.len) * c.width, (w / TAIL_DECAL.wid) * c.height];
  const poly = (pts, col) => {
    g.beginPath();
    pts.forEach(([u, w], i) => (i ? g.lineTo(...P(u, w)) : g.moveTo(...P(u, w))));
    g.closePath();
    g.fillStyle = col;
    g.fill();
  };
  const dark = '#3b3937';
  poly([[0.333, 0.06], [1.06, 0.34], [0.966, 0.03]], dark);
  const [x0] = P(0.42, 0);
  const [x1] = P(1.03, 0);
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, L.id === 'krt' ? '#9ccf4d' : L.stripeC);
  gr.addColorStop(1, L.stripeA);
  poly([[0.4, 0.078], [1.036, 0.305], [0.955, 0.075]], gr);
  poly([[0.17, 0.008], [0.255, 0.05], [0.66, 0.04], [0.45, 0.018]], L.stripeB);
  // model name, reading from the tail forward on the right and from the
  // front back on the left
  g.save();
  const [tx, ty] = P(0.79, 0.142);
  g.translate(tx, ty);
  g.rotate(0.21);
  if (mirror) g.scale(-1, 1);
  else g.scale(1, -1);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = `italic 800 62px ${BOLD}`;
  const a = g.measureText('ZX-6').width;
  const r = g.measureText('R').width;
  g.fillStyle = dark;
  g.fillText('ZX-6', -(a + r) / 2, 0);
  g.lineWidth = 7;
  g.strokeStyle = dark;
  g.strokeText('R', -(a + r) / 2 + a + 2, 0);
  g.fillStyle = L.stripeB;
  g.fillText('R', -(a + r) / 2 + a + 2, 0);
  g.restore();
  return finish(c);
}

// ---------------------------------------------------------------- tank wordmark
export function tankLogo(L, color) {
  const c = canvas(1024, 192);
  if (!c) return null;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.font = `italic 800 132px ${BOLD}`;
  g.fillStyle = color || L.tankLogo || '#0d0e10';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.translate(c.width / 2, c.height / 2 + 6);
  g.scale(1.06, 1);
  g.fillText('Kawasaki', 0, 0);
  g.restore();
  return finish(c);
}

// ---------------------------------------------------------------- front (nose)
export function frontLivery(L) {
  const c = canvas(1024, 600);
  if (!c) return null;
  const box = { X0: FRONT_BOX.Z0, X1: FRONT_BOX.Z1, Y0: FRONT_BOX.Y0, Y1: FRONT_BOX.Y1 };
  const { g, poly } = painter(c, box);
  g.fillStyle = L.primary.color;
  g.fillRect(0, 0, c.width, c.height);
  // Black brow over the outer half of each headlight and down its outer end
  // (v15: traced from both side photos and the nose close-up): the green V
  // arm follows the lens top edge only as far as z = 0.152, then rises
  // steeply and runs on up to the mirror mount; everything outboard of that
  // line, down to the lens, is black.
  const seam = 'rgba(0,0,0,0.55)';
  for (const s of [-1, 1]) {
    const edge = [[0.145, 0.78], [0.152, 0.797], [0.161, 0.812], [0.173, 0.824], [0.185, 0.834], [0.197, 0.845], [0.21, 0.856], [0.222, 0.866], [0.235, 0.877], [0.27, 0.9]];
    const wedge = [...edge.map(([z, y]) => [s * z, y]), [s * 0.27, 0.66], [s * 0.145, 0.66]];
    poly(wedge, L.body.color);
    // thin shadow line along the edge of the green arm
    for (let i = 1; i < edge.length - 1; i++) {
      const [a, b] = [wedge[i], wedge[i + 1]];
      poly([a, b, [b[0], b[1] + 0.0016], [a[0], a[1] + 0.0016]], seam);
    }
  }
  return finish(c);
}
