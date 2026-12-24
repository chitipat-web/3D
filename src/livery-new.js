// The colours of the latest model years (2026 and 2027) on this bike's own
// panels. Graphics and finishes follow the maker's studio photos: the newer
// bodywork is cut differently, so each graphic sits where the same panel of
// the 2019 bike has room for it. Positions are in metres, seen from the side
// (x forward, y up); both sides carry the same design, the lettering reads the
// right way round on each.
//
// Every paint has its own finish: next to the picture of the colours goes one
// of the lacquer (red: clear coat, green: roughness, blue: metal), so matt and
// gloss parts can share a panel.

// colour, metal, roughness, clear coat
const PAINT = {
  lime: ['#47972b', 0.06, 0.4, 1],
  ebony: ['#141312', 0.15, 0.32, 1],
  black: ['#0f1012', 0.4, 0.3, 1], // Metallic Spark Black
  flat: ['#26272a', 0.45, 0.46, 0.08], // Metallic Flat Spark Black
  silver: ['#bfc1c4', 0.66, 0.3, 1], // Galaxy Silver
  gun: ['#4c4c4e', 0.55, 0.36, 0.6], // the darker panel between tank and cowl
  graphite: ['#747577', 0.45, 0.46, 0.1], // Metallic Matte Graphenesteel Gray
    twilight: ['#56627d', 0.42, 0.45, 0.1], // Metallic Matte Twilight Blue
  white: ['#e9ebee', 0, 0.35, 1],
  blue: ['#1c5cb4', 0.15, 0.35, 1],
  navy: ['#1f3a61', 0.2, 0.35, 1],
  slate: ['#434848', 0.35, 0.4, 0.6],
  red: ['#a81d25', 0.15, 0.35, 0.6],
  frost: ['#b9bdc4', 0.55, 0.42, 0.5],
  script: ['#8b8d91', 0.5, 0.4, 0.3],
  shade: ['#46474c', 0.4, 0.36, 0.5],
  trace: ['#6a6c71', 0.5, 0.4, 0.3],
  acid: ['#59b32f', 0.06, 0.4, 1],
  ink: ['#0b0b0c', 0.1, 0.35, 1],
};

// Letters of the ZX-6R mark: one unit high, leaning is added when drawn.
const GLYPH = {
  Z: { w: 1.5, p: [[[0, 0], [1.46, 0], [1.46, 0.2], [0.66, 0.2], [1.5, 0.82], [1.5, 1], [0.08, 1], [0.08, 0.8], [0.9, 0.8], [0, 0.16]]] },
  X: { w: 1.66, p: [[[0, 0], [0.5, 0], [0.86, 0.33], [1.2, 0], [1.72, 0], [1.13, 0.52], [1.62, 1], [1.12, 1], [0.82, 0.7], [0.5, 1], [-0.02, 1], [0.55, 0.52]]] },
  '-': { w: 0.5, p: [[[0, 0.42], [0.46, 0.42], [0.46, 0.62], [0, 0.62]]] },
  6: { w: 1.8, p: [[[0, 0.09], [0.08, 0], [1.6, 0], [1.72, 0.1], [1.72, 0.52], [1.61, 0.62], [0.36, 0.62], [0.36, 0.8], [1.76, 0.8], [1.8, 1], [0.1, 1], [0, 0.9]], [[0.36, 0.2], [0.36, 0.43], [1.36, 0.43], [1.36, 0.2]]] },
  3: { w: 1.74, p: [[[0, 0], [1.6, 0], [1.72, 0.1], [1.72, 0.9], [1.6, 1], [0, 1], [0, 0.8], [1.36, 0.8], [1.36, 0.6], [0.2, 0.6], [0.2, 0.4], [1.36, 0.4], [1.36, 0.2], [0, 0.2]]] },
  R: { w: 1.72, p: [[[0, 0], [0.34, 0], [0.34, 0.34], [0.74, 0.34], [1.22, 0], [1.8, 0], [1.2, 0.36], [1.5, 0.4], [1.62, 0.5], [1.62, 0.9], [1.5, 1], [0, 1]], [[0.34, 0.54], [0.34, 0.8], [1.28, 0.8], [1.28, 0.54]]] },
};

// One canvas for the colours and a smaller one for the lacquer, drawn alike.
class Art {
  constructor(make, w, h, box, mirror = false) {
    this.box = box;
    this.mirror = mirror;
    this.map = make(w, h);
    this.coat = make(w / 4, h / 4);
    this.both = this.map ? [this.map, this.coat].map((c, i) => ({ g: c.getContext('2d'), W: c.width, H: c.height, lacquer: i === 1 })) : [];
  }

  #ink(q, p, blend) {
    if (q.lacquer) return `rgb(${p.slice(1).map((v, i) => Math.round([p[3], p[2], p[1]][i] * 255)).join()})`;
    if (!blend) return p[0];
    const { box } = this;
    const at = ([x, y]) => [((x - box.X0) / (box.X1 - box.X0)) * q.W, ((box.Y1 - y) / (box.Y1 - box.Y0)) * q.H];
    const gr = q.g.createLinearGradient(...at(blend[1]), ...at(blend[2]));
    gr.addColorStop(0, p[0]);
    gr.addColorStop(1, PAINT[blend[0]][0]);
    return gr;
  }

  // blend: [second paint, from point, to point]
  poly(paint, pts, blend) {
    const { box } = this;
    for (const q of this.both) {
      q.g.beginPath();
      pts.forEach(([x, y], i) => q.g[i ? 'lineTo' : 'moveTo'](((x - box.X0) / (box.X1 - box.X0)) * q.W, ((box.Y1 - y) / (box.Y1 - box.Y0)) * q.H));
      q.g.closePath();
      q.g.fillStyle = this.#ink(q, PAINT[paint], blend);
      q.g.fill();
    }
  }

  all(paint) {
    const { X0, X1, Y0, Y1 } = this.box;
    this.poly(paint, [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]);
  }

  // Runs f with the pen at (x, y), one unit = `size` metres, turned so that the
  // line falls by `fall` radians towards the front.
  #at(q, x, y, size, fall, f) {
    const { box, mirror } = this;
    const k = q.H / (box.Y1 - box.Y0);
    q.g.save();
    q.g.translate(((x - box.X0) / (box.X1 - box.X0)) * q.W, ((box.Y1 - y) / (box.Y1 - box.Y0)) * q.H);
    if (mirror) q.g.scale(-1, 1);
    q.g.rotate(mirror ? -fall : fall);
    q.g.scale(size * k, size * k);
    f(q.g);
    q.g.restore();
  }

  // the mark in its own letters, centred on (x, y)
  mark(paint, str, x, y, size, { fall = 0.2, lean = 0.32, wide = 1, gap = 0.2 } = {}) {
    const total = [...str].reduce((s, c) => s + GLYPH[c].w + gap, -gap);
    for (const q of this.both) this.#at(q, x, y, size, fall, (g) => {
      g.fillStyle = this.#ink(q, PAINT[paint]);
      let u = -total / 2;
      for (const c of str) {
        g.beginPath();
        for (const loop of GLYPH[c].p) {
          loop.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo']((u + a) * wide + lean * (b - 0.5), 0.5 - b));
          g.closePath();
        }
        g.fill('evenodd');
        u += GLYPH[c].w + gap;
      }
    });
  }

  text(paint, str, x, y, size, font, { fall = 0.2, wide = 1, bold = 0 } = {}) {
    for (const q of this.both) this.#at(q, x, y, size, fall, (g) => {
      g.scale(wide / 100, 1 / 100);
      g.font = font.replace('$', '100px');
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = this.#ink(q, PAINT[paint]);
      g.fillText(str, 0, 0);
      if (bold) {
        g.lineWidth = bold;
        g.lineJoin = 'round';
        g.strokeStyle = g.fillStyle;
        g.strokeText(str, 0, 0);
      }
    });
  }
}

// ---------------------------------------------------------------- side panels
// Everything on a side is drawn into one picture; the panels meet along these
// lines (the seam runs under the edge of the outer panel).
const COVER = [[-0.5, 0.7], [-0.3, 0.708], [-0.2, 0.692], [-0.13, 0.672], [-0.072, 0.645], [0.0, 0.668], [0.1, 0.693], [0.184, 0.709], [0.215, 0.755], [0.16, 0.8], [0.1, 0.84], [-0.5, 0.84]];
const COWL = [[0.12, 0.41], [0.2, 0.436], [0.245, 0.47], [0.272, 0.51], [0.28, 0.55], [0.292, 0.576], [0.34, 0.634], [0.384, 0.678], [0.43, 0.708], [0.5, 0.7385], [0.55, 0.752], [0.62, 0.7645], [0.7, 0.763], [0.75, 0.748], [0.82, 0.72], [0.82, 0.62], [0.5, 0.337], [0.375, 0.3605], [0.151, 0.4025]];
const BROW = [[0.575, 0.93], [0.633, 0.8475], [0.66, 0.842], [0.72, 0.826], [0.8, 0.79], [0.85, 0.93]]; // beside the nose, over the lamp
const LOWER = [[0.46, 0.3585], [0.375, 0.3605], [0.151, 0.4025], [0.06, 0.37], [-0.04, 0.33], [-0.105, 0.291], [-0.15, 0.17], [-0.15, 0.1], [0.46, 0.1]];
const TAILEND = [[-0.1, 0.3], [-0.15, 0.1], [-0.4, 0.1], [-0.4, 0.3]]; // of the lower fairing
const NINJA = 'italic 700 $ "Kaushan Script", "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive';

// the arrow of 2027 with the large mark: [front, middle, rear, ZX-, 6, R]
function arrow(a, [front, middle, rear, zx, six, r], cx = 0.488, cy = 0.65) {
  const at = (pts) => pts.map(([u, v]) => [cx - (u - 500) / 2244, cy - (v - 245) / 2244]);
  a.poly(front, at([[50, 155], [372, 113], [390, 140], [235, 157], [330, 208], [430, 245], [415, 300], [530, 310], [607, 358], [470, 365], [400, 310], [370, 280], [270, 225], [190, 222]]));
  a.poly(middle, at([[235, 157], [385, 132], [378, 100], [440, 88], [600, 110], [652, 128], [645, 152], [562, 204], [430, 247], [325, 207]]));
  a.poly(rear, at([[650, 148], [715, 145], [780, 200], [820, 285], [845, 320], [750, 407], [620, 385], [605, 358], [530, 310], [415, 300], [428, 246], [560, 200]]));
  const p = (u, v) => at([[u, v]])[0];
  a.mark(zx, 'ZX-', ...p(528, 186), 0.0195, { fall: 0.15, wide: 1.2, lean: 0.5 });
  // the 6 comes first when read: towards the front on the left side, towards
  // the back on the right one
  const [u, v] = a.mirror ? [[511, 262], [704, 240]] : [[668, 230], [474, 283]];
  a.mark(six, '6', ...p(...u), 0.044, { fall: 0.12, lean: 0.22, wide: 1.02 });
  a.mark(r, 'R', ...p(...v), 0.033, { fall: 0.12, lean: 0.22, wide: 1.12 });
}
// its small companion on the side cover
function flash(a, [front, middle, rear], cx = -0.012, cy = 0.731) {
  const at = (pts) => pts.map(([u, v]) => [cx + u, cy + v]);
  a.poly(rear, at([[0.05, -0.028], [0.03, -0.006], [-0.02, 0.01], [-0.055, 0.012], [-0.087, 0.024], [-0.148, 0.009], [-0.1, -0.012], [0.02, -0.03]]));
  a.poly(front, at([[0.147, 0.011], [0.091, 0.02], [0.047, 0.0156], [0.02, 0.005], [0.045, -0.01], [0.05, -0.028], [0.102, -0.02]]));
  a.poly(middle, at([[0.047, 0.0156], [0.014, 0.03], [-0.07, 0.024], [-0.055, 0.012], [-0.02, 0.01], [0.02, 0.005]]));
}
// the mark in one line on its band, small letters first
function badge(a) {
  const [small, big] = a.mirror ? [[0.497, 0.6], [0.407, 0.6235]] : [[0.383, 0.6275], [0.474, 0.606]];
  a.mark('ink', 'ZX-', ...small, 0.0185, { fall: 0.21, wide: 1.05, lean: 0.4 });
  a.mark('ink', '6R', ...big, 0.03, { fall: 0.21, wide: 1.05, lean: 0.3 });
}
// rows of small bent strokes, like the edges of cut leather
function scales(a, paint, x, y, n, rows, fall = 0.23) {
  const [c, s] = [Math.cos(fall), Math.sin(fall)];
  const at = (u, v) => [x + u * c + v * s, y - u * s + v * c];
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const u = (i + (j % 2) / 2) * 0.03 + j * 0.004;
    const v = -j * 0.0085;
    const w = 0.0021;
    a.poly(paint, [at(u, v), at(u + 0.012, v + 0.006), at(u + 0.022, v), at(u + 0.022 - w, v - w), at(u + 0.012, v + 0.006 - w * 1.3), at(u + w, v - w)]);
  }
}

const SIDE = {
  green27(a) {
    a.all('ebony');
    a.poly('lime', COVER);
    a.poly('lime', COWL);
    a.poly('lime', BROW);
    a.poly('lime', LOWER);
    // stripes on the cover
    a.poly('blue', [[-0.235, 0.7195], [-0.118, 0.7575], [-0.082, 0.7555], [0.03, 0.732], [0.15, 0.7065], [0.085, 0.7], [-0.018, 0.714], [-0.107, 0.691]], ['navy', [-0.08, 0.7], [0.04, 0.7]]);
    a.poly('white', [[-0.118, 0.7575], [-0.09, 0.7665], [0.005, 0.7515], [0.055, 0.7635], [0.2, 0.738], [0.186, 0.71], [0.15, 0.7065], [0.03, 0.732], [-0.082, 0.7555]]);
    // white and blue fields of the cowl
    a.poly('white', [[0.341, 0.629], [0.36, 0.666], [0.385, 0.687], [0.52, 0.661], [0.655, 0.634], [0.61, 0.618], [0.57, 0.594], [0.535, 0.566], [0.492, 0.543], [0.425, 0.603]]);
    a.poly('navy', [[0.341, 0.629], [0.425, 0.603], [0.492, 0.543], [0.463, 0.505], [0.378, 0.533], [0.319, 0.585]], ['blue', [0.35, 0.6], [0.46, 0.545]]);
    a.poly('lime', [[0.388, 0.683], [0.42, 0.6755], [0.405, 0.6745]]);
    a.mark('ink', 'ZX', 0.464, 0.6425, 0.041, { fall: 0.17, wide: 1.22, lean: 0.75, gap: 0 });
    a.mark('ink', 'ZX-6R', 0.374, 0.482, 0.0165, { fall: 0.24, wide: 1.02, lean: 0.4 });
    a.text('ink', 'Ninja', a.mirror ? 0.09 : 0.055, 0.259, 0.082, NINJA, { fall: 0.2, wide: 1.25, bold: 3.5 });
  },
  silver27(a) {
    a.all('gun');
    a.poly('graphite', LOWER);
    a.poly('graphite', TAILEND);
    a.poly('silver', COVER);
    a.poly('silver', COWL);
    a.poly('silver', BROW);
    flash(a, ['navy', 'slate', 'blue']);
    arrow(a, ['blue', 'slate', 'navy', 'white', 'white', 'white']);
    a.text('white', 'Ninja', a.mirror ? 0.09 : 0.055, 0.259, 0.078, NINJA, { fall: 0.2, wide: 1.25, bold: 3.5 });
  },
  blue27(a) {
    a.all('ebony');
    a.poly('twilight', COVER);
    a.poly('twilight', COWL);
    a.poly('twilight', BROW);
    flash(a, ['white', 'slate', 'red']);
    arrow(a, ['red', 'slate', 'frost', 'red', 'red', 'white']);
    a.text('script', 'Ninja', a.mirror ? 0.09 : 0.055, 0.259, 0.078, NINJA, { fall: 0.2, wide: 1.25, bold: 3.5 });
  },
  black27(a) {
    a.all('black');
    a.poly('flat', COWL);
    a.poly('flat', BROW);
    a.poly('flat', LOWER);
    a.poly('shade', [[-0.235, 0.7195], [-0.118, 0.7575], [-0.03, 0.748], [0.2, 0.735], [0.186, 0.71], [0.085, 0.7], [-0.018, 0.714], [-0.107, 0.691]]);
    a.poly('shade', [[0.334, 0.62], [0.366, 0.662], [0.565, 0.6165], [0.53, 0.562], [0.32, 0.6]]);
    badge(a);
    scales(a, 'trace', 0.42, 0.678, 6, 3);
    scales(a, 'trace', 0.335, 0.586, 5, 3);
    a.text('script', 'Ninja', a.mirror ? 0.09 : 0.055, 0.259, 0.078, NINJA, { fall: 0.2, wide: 1.25, bold: 3.5 });
  },
  gray26(a) {
    a.all('black');
    a.poly('graphite', COWL);
    a.poly('graphite', BROW);
    a.poly('acid', [[-0.205, 0.7475], [-0.07, 0.7585], [0.04, 0.7325], [0.2, 0.7435], [0.178, 0.7125], [0.03, 0.722], [-0.075, 0.7485]], ['lemon', [0.0, 0.73], [-0.19, 0.75]]);
    a.poly('acid', [[0.334, 0.62], [0.36, 0.662], [0.585, 0.6145], [0.54, 0.57], [0.47, 0.577], [0.318, 0.6]]);
    badge(a);
    scales(a, 'ink', 0.4, 0.682, 6, 3);
    scales(a, 'ink', 0.325, 0.586, 6, 3);
    a.text('script', 'Ninja', a.mirror ? 0.09 : 0.055, 0.259, 0.078, NINJA, { fall: 0.2, wide: 1.25, bold: 3.5 });
  },
};
PAINT.lemon = ['#d5da3a', 0.03, 0.4, 1];

// { map, coat } canvases for one side of a new livery, or null
export function newSide(L, mirror, make, box, long = 4096) {
  if (!SIDE[L.id]) return null;
  const a = new Art(make, long, long / 2, box, mirror);
  if (!a.map) return null;
  SIDE[L.id](a);
  return a;
}

// ------------------------------------------------------------- tail graphic
// u runs from the tail tip forward along the cowl's outer edge, w in from it
const TAIL = {
  green27: [['white', [[0.2, 0.01], [0.62, 0.115], [1.07, 0.335], [0.97, 0.1], [0.7, 0.035]]], ['blue', [[0.45, 0.012], [0.72, 0.075], [1.0, 0.17], [0.96, 0.03]]]],
  silver27: [['blue', [[0.4, 0.012], [0.7, 0.08], [1.05, 0.29], [0.97, 0.03]]], ['white', [[0.45, 0.075], [0.72, 0.17], [1.04, 0.33], [0.7, 0.09]]]],
  blue27: [['red', [[0.4, 0.012], [0.7, 0.08], [1.05, 0.29], [0.97, 0.03]]], ['frost', [[0.45, 0.075], [0.72, 0.17], [1.04, 0.33], [0.7, 0.09]]]],
  black27: [['shade', [[0.4, 0.012], [0.7, 0.1], [1.05, 0.31], [0.97, 0.03]]]],
  gray26: [['lemon', [[0.3, 0.012], [0.6, 0.06], [1.02, 0.17], [0.96, 0.03]]], ['acid', [[0.6, 0.06], [0.75, 0.14], [1.05, 0.31], [1.02, 0.17]]]],
};
const TAIL_MARK = { green27: 'ink', silver27: 'white', blue27: 'white', black27: 'ink', gray26: 'ink' };
export function newTail(L, mirror, make, size) {
  if (!TAIL[L.id]) return null;
  const a = new Art(make, 1024, 370, { X0: 0, X1: size.len, Y0: 0, Y1: size.wid }, false);
  if (!a.map) return null;
  const { g } = a.both[0];
  // rows run in from the edge, so the picture is upside down in w
  const up = (pts) => pts.map(([u, w]) => [u, size.wid - w]);
  for (const [paint, pts] of TAIL[L.id]) a.poly(paint, up(pts));
  g.save();
  g.translate((0.83 / size.len) * a.map.width, (0.1 / size.wid) * a.map.height);
  g.rotate(0.27);
  if (mirror) g.scale(-1, 1);
  else g.scale(1, -1);
  g.scale(44, 44);
  g.fillStyle = PAINT[TAIL_MARK[L.id]][0];
  let u = -2.85;
  for (const c of '636') {
    g.beginPath();
    for (const loop of GLYPH[c].p) {
      loop.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](u + x + 0.3 * y, 0.5 - y));
      g.closePath();
    }
    g.fill('evenodd');
    u += GLYPH[c].w + 0.2;
  }
  g.restore();
  return a.map;
}
