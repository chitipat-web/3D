// How each bike's engine and exhausts are built, for the sound model (engine-dsp.js):
// lengths and widths in metres. Strokes, compression, valve sizes of the Honda
// and gear teeth are the makers' figures. The pipes were then searched for so
// that the noise of a standing bike, half a metre from its silencer at half its
// peak revs, comes to what its papers and the makers of exhausts say.
// Of a pipe: [length, diameter, what is left of a wave at its end, up to which Hz].
export const SOUNDS = {
  // 94 dB standing at 6,750 rpm; Akrapovič states 96–104 for its slip-on and 102–108 for a whole system
  // cylinders that are least alike: it growls
  zx6r: {
    out: [0.022, 0.0076, 116, 392], into: [0.027, 0.0088, 322, 608], trim: [1.022, 0.982, 0.966, 1.03],
    horn: 0.105, duct: [0.42, 0.068, 0.97, 5000], teeth: 40, rear: 43,
    stock: {
      head: [0.337, 0.322, 0.327, 0.34], headD: 0.0355, pair: [0.297, 0.306], pairD: 0.042,
      box: [0.117, 0.1, 0.895, 3040], link: [0.62, 0.05, 0.944, 8000], body: [[0.143, 0.1, 0.784, 1670], [0.03, 0.05, 0.96, 3000], [0.0564, 0.1, 0.891, 3460], [0.0911, 0.042, 0.97, 5000]],
    },
    slip: { body: [[0.413, 0.0486, 0.848, 1020]] },
    gp: { link: [0.53, 0.05, 0.9, 8000], body: [[0.16, 0.0539, 0.95, 2800]] },
    full: { box: [0.13, 0.052, 0.955, 9000], link: [0.62, 0.05, 0.91, 5220], body: [[0.426, 0.0521, 0.883, 900]] },
  },
  // 97 dB standing at 7,250 rpm; 101–104 with a slip-on, 107.8 with a whole system
  // long valve opening, short pipes: the hardest and highest of the three; its trumpets shrink at high revs and a valve half shuts the exhaust at low ones
  r6: {
    stroke: 0.0425, squeeze: 13.1, out: [0.022, 0.0079, 108, 396], into: [0.027, 0.0092, 316, 614], trim: [1.01, 0.985, 0.98, 1.025],
    horn: 0.1, short: 0.06, shortAt: 10500, duct: [0.36, 0.07, 0.97, 5600], teeth: 41, rear: 45, tick: 1.15, whine: 1.3, ring: 1.08,
    stock: {
      head: [0.31, 0.308, 0.31, 0.313], headD: 0.035, pair: [0.262, 0.266], pairD: 0.0415, flap: [0.72, 3000, 7000],
      box: [0.149, 0.1, 0.91, 2070], link: [0.44, 0.05, 0.932, 8000], body: [[0.143, 0.1, 0.769, 2510], [0.0529, 0.05, 0.96, 3000], [0.05, 0.1, 0.888, 3800], [0.132, 0.042, 0.97, 5000]],
    },
    slip: { body: [[0.311, 0.046, 0.623, 900]] },
    gp: { body: [[0.142, 0.0487, 0.813, 5150]] },
    full: { box: [0.13, 0.052, 0.922, 9000], link: [0.44, 0.05, 0.924, 9000], body: [[0.418, 0.046, 0.873, 1300]] },
  },
  // 94 dB standing at 7,000 rpm; 99.5–103.2 with a whole system
  // a long pipe up to the tail and cylinders that run evenly: round and smooth
  cbr600rr: {
    stroke: 0.0425, squeeze: 12.2, out: [0.0225, 0.0078, 113, 390], into: [0.0275, 0.009, 324, 611], trim: [1.008, 0.995, 0.99, 1.007],
    horn: 0.1, duct: [0.47, 0.066, 0.96, 4300], teeth: 36, rear: 42, tick: 0.8, whine: 0.7, ring: 0.94,
    stock: {
      head: [0.335, 0.33, 0.332, 0.337], headD: 0.0355, pair: [0.3, 0.305], pairD: 0.042,
      box: [0.113, 0.1, 0.792, 1600], link: [0.95, 0.05, 0.874, 8000], body: [[0.112, 0.1, 0.886, 1200], [0.03, 0.05, 0.96, 3000], [0.05, 0.1, 0.85, 2030], [0.134, 0.0401, 0.97, 5000]],
    },
    slip: { body: [[0.32, 0.0469, 0.744, 900]] },
    gp: { body: [[0.196, 0.06, 0.97, 1300]] },
    full: { box: [0.13, 0.052, 0.921, 9000], link: [0.95, 0.05, 0.882, 3680], body: [[0.352, 0.0472, 0.63, 900]] },
  },
};
