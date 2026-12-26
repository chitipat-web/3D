// Floor of the Formula One car: the stepped floor with its cut and curled
// edges, the boards at its front corners, plank and diffuser.
import * as THREE from 'three';
import { P, sheet, plate, mesh, span } from './f1-geom.js';
import { kf, merge, mirrorZ, smooth, clamp } from './geom.js';

const both = (g) => merge([g, mirrorZ(g)]);
// half as wide as this, at each X
const EDGE = kf([[372, 25], [420, 60], [560, 150], [760, 330], [960, 520], [1080, 640], [1160, 706], [1260, 742], [1500, 748], [2000, 744], [2500, 730], [2800, 712], [2905, 690], [2945, 640], [2985, 560], [3020, 505], [3060, 482], [3300, 470], [3560, 462], [3700, 455]]);
// how high its underside is: up at the mouths beside the bib, then flat, then the diffuser
const under = (x, y) => {
  const mouth = 118 * (1 - smooth(1020, 1560, x)) * smooth(150, 330, y) * (0.75 + 0.25 * smooth(300, 700, y));
  const out = x > 2860 ? ((x - 2860) / 840) : 0;
  const tunnel = 205 * out ** 1.28 * smooth(60, 140, y);
  return 50 + mouth + tunnel;
};
const over = (x, y) => under(x, y) + 14 + 12 * smooth(500, 200, y);

export function buildFloor(M) {
  const g = new THREE.Group();
  g.name = 'Floor';
  const xs = span([372, 420, 4], [420, 1300, 24], [1300, 2800, 26], [2800, 3100, 24], [3100, 3700, 16]);
  const cols = [0, 0.08, 0.17, 0.27, 0.38, 0.5, 0.62, 0.73, 0.82, 0.89, 0.94, 0.97, 0.985, 1];
  const face = (f) => xs.map((x) => cols.map((c) => {
    const e = EDGE(x);
    const y = e * c;
    // the last centimetres curl up along the sidepods
    const curl = smooth(0.955, 1, c) * 13 * smooth(1300, 1500, x) * (1 - smooth(2700, 2900, x));
    return P(x, y, f(x, y) + curl);
  }));
  const [top, low] = [face(over), face(under)];
  const last = cols.length - 1;
  const rim = sheet(xs.map((_, i) => [top[i][last], low[i][last]]), { flip: true });
  const back = sheet([top[xs.length - 1], low[xs.length - 1]], { flip: true });
  g.add(mesh(both(merge([sheet(top, { flip: true, uv: (p) => [p.x * 2, p.z * 2] }), sheet(low, { flip: false, uv: (p) => [p.x * 2, p.z * 2] }), rim, back])), M.carbon, 'FloorPanel'));

  // slots and little wings along the edge ahead of the rear tyre
  const edges = [];
  const strip = (x0, x1, y, z, wide, up, n = 14) => {
    const row = (t) => {
      const x = x0 + (x1 - x0) * t;
      const e = Math.sin(Math.PI * clamp(t, 0.02, 0.98)) ** 0.35;
      return [[0, 0], [0.35, up * 0.2], [0.7, up * 0.6], [1, up]].map(([q, h]) => P(x, y(x) + wide * q * e, z + h * e));
    };
    const rows = Array.from({ length: n + 1 }, (_, i) => row(i / n));
    const lower = rows.map((r) => r.map((p) => new THREE.Vector3(p.x, p.y - 0.004, p.z)));
    edges.push(sheet(rows, { flip: true }), sheet(lower, { flip: false }), sheet(rows.map((r, i) => [r[3], lower[i][3]]), { flip: true }), sheet(rows.map((r, i) => [r[0], lower[i][0]]), { flip: false }));
  };
  strip(1500, 2350, (x) => EDGE(x) - 34, 82, 44, 26);
  strip(2380, 2790, (x) => EDGE(x) - 40, 80, 48, 34, 10);
  for (let i = 0; i < 7; i++) edges.push(plate([[1560 + i * 180, 58], [1640 + i * 180, 58], [1640 + i * 180, 98], [1570 + i * 180, 98]], (x) => EDGE(x) - 22, 3, { step: 60 }));
  g.add(mesh(both(merge(edges)), M.carbonGloss, 'FloorEdge'));

  // boards at the front corners: three slats leaning in, on a foot, with stays
  const boards = [];
  const bow = (x) => 872 - 150 * smooth(700, 1340, x) - 34 * smooth(760, 660, x);
  const slats = [
    [[664, 74], [1338, 74], [1336, 168], [1100, 186], [668, 150]],
    [[672, 162], [1130, 200], [1290, 214], [1270, 258], [980, 262], [690, 232]],
    [[700, 246], [1000, 278], [1180, 300], [1110, 372], [900, 392], [742, 330]],
  ];
  slats.forEach((o, i) => boards.push(plate(o, (x, z) => bow(x) - (z - 74) * 0.12 - i * 9, 6, { step: 30 })));
  boards.push(plate([[640, 52], [1352, 52], [1352, 66], [640, 66]], (x) => bow(x) + 6, 46, { step: 60 }));
  for (const [x, z] of [[760, 300], [1010, 330], [1240, 120], [1270, 230]]) {
    const y0 = x < 1100 ? 300 : EDGE(x) - 60;
    if (x > 1100) boards.push(plate([[x, z - 20], [x + 70, z - 20], [x + 66, z - 12], [x + 4, z - 12]], () => (bow(x) + y0) / 2, Math.abs(bow(x) - y0), { step: 80 }));
  }
  g.add(mesh(both(merge(boards)), M.carbonGloss, 'FloorBoards'));

  // fences under the front, seen in the mouths
  const fences = [];
  for (const [y, x0, lean] of [[250, 700, 0.18], [390, 800, 0.32], [540, 930, 0.42]]) {
    fences.push(plate([[x0, 58], [1520, 50], [1400, 78], [1150, 150], [x0 + 40, 172]], (x) => y - (x - x0) * lean * 0.25, 5, { step: 60 }));
  }
  // walls and strakes of the diffuser
  const walls = [];
  walls.push(plate([[2990, 34], [3695, 60], [3695, 262], [3560, 226], [3300, 146], [3050, 84], [2990, 66]], (x) => EDGE(x) - 4, 6, { step: 40 }));
  for (const y of [170, 290, 395]) walls.push(plate([[3080, 40], [3680, 78], [3690, 246], [3560, 214], [3300, 136], [3080, 82]], (x) => y + (x - 3080) * 0.05, 4, { step: 60 }));
  g.add(mesh(both(merge([...fences, ...walls])), M.carbonGloss, 'FloorFences'));

  // plank: a worn wooden board with its titanium skids
  const board = [];
  const row = (x, w) => [[-w, 50], [-w, 0], [0, 0], [w, 0], [w, 50]].map(([y, z]) => P(x, y, z));
  board.push(sheet([[424, 40], [450, 90], [520, 125], [3050, 125]].map(([x, w]) => row(x, w)), { flip: false }));
  g.add(mesh(merge(board), M.plank, 'Plank'));
  const skids = [];
  for (const [x, y] of [[640, 0], [1780, 74], [1780, -74], [2960, 70], [2960, -70]]) skids.push(sheet([[x, -34], [x + 110, -34]].map(([a, w]) => [P(a, y + w, -1.5), P(a, y - w, -1.5)]), { flip: true }));
  g.add(mesh(merge(skids), M.titanium, 'Skids'));
  // the bib under the driver's legs
  const bib = sheet([[380, 10], [440, 60], [520, 128], [1230, 300]].map(([x, w]) => [P(x, 0, 76), P(x, w * 0.7, 74), P(x, w, 62), P(x, w, 52)]), { flip: true });
  g.add(mesh(both(bib), M.carbon, 'Bib'));
  return g;
}
