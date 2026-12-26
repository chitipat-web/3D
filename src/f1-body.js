// Bodywork of the Formula One car: nose and survival cell, sidepods, engine
// cover with its fin, the intakes. Sections are [y, z] of the right side from
// the middle on top to the middle underneath, in the rule book's millimetres.
import * as THREE from 'three';
import { P, Skin, sections, sheet, plate, cap, mesh, span } from './f1-geom.js';
import { merge, mirrorZ, kf, smooth } from './geom.js';

// nose and survival cell, open above the driver from X = 1050 on
const TUB = [
  [-1204, [0, 168], [26, 167], [44, 165], [50, 160], [44, 155], [26, 152], [0, 151]],
  [-1196, [0, 190], [40, 188], [70, 181], [80, 162], [70, 144], [40, 137], [0, 136]],
  [-1170, [0, 216], [52, 213], [90, 200], [101, 168], [90, 138], [52, 127], [0, 126]],
  [-1100, [0, 252], [60, 248], [102, 231], [114, 188], [102, 148], [60, 131], [0, 129]],
  [-1000, [0, 294], [66, 290], [110, 270], [124, 214], [112, 166], [68, 143], [0, 140]],
  [-750, [0, 383], [76, 378], [120, 354], [136, 282], [126, 214], [80, 182], [0, 177]],
  [-500, [0, 456], [86, 451], [131, 426], [148, 344], [139, 264], [92, 222], [0, 214]],
  [-250, [0, 514], [98, 509], [144, 483], [161, 390], [153, 294], [104, 243], [0, 233]],
  [0, [0, 558], [112, 553], [158, 527], [174, 424], [167, 304], [116, 247], [0, 236]],
  [300, [0, 598], [130, 593], [178, 566], [196, 450], [190, 306], [134, 240], [0, 226]],
  [600, [0, 624], [150, 619], [202, 590], [222, 466], [216, 300], [154, 224], [0, 210]],
  [900, [0, 640], [176, 635], [230, 604], [252, 474], [246, 288], [178, 206], [0, 192]],
  [1050, [0, 645], [190, 640], [246, 608], [268, 476], [262, 280], [192, 192], [0, 178]],
  [1062, [96, 646], [194, 641], [248, 608], [269, 476], [263, 279], [193, 191], [0, 176]],
  [1100, [168, 647], [212, 643], [254, 609], [273, 476], [267, 276], [197, 187], [0, 172]],
  [1200, [214, 649], [240, 645], [270, 611], [284, 478], [277, 268], [206, 176], [0, 160]],
  [1400, [232, 656], [256, 651], [290, 614], [302, 482], [293, 254], [220, 156], [0, 138]],
  [1560, [232, 676], [258, 670], [299, 622], [313, 486], [303, 244], [230, 140], [0, 120]],
  [1700, [222, 716], [250, 709], [302, 638], [320, 490], [310, 236], [238, 126], [0, 106]],
  [1840, [202, 752], [234, 744], [302, 652], [322, 494], [314, 230], [242, 114], [0, 94]],
  [1920, [180, 762], [217, 754], [296, 655], [321, 496], [314, 226], [242, 108], [0, 88]],
  [2000, [152, 742], [186, 730], [262, 640], [300, 494], [308, 224], [236, 104], [0, 86]],
  [2120, [96, 660], [120, 650], [180, 590], [230, 480], [290, 224], [226, 104], [0, 84]],
];

// sidepods and engine cover. The first four points are the spine: they start
// behind the driver's head, at the roll hoop.
const INLET = 1262; // the sidepods' mouths
export const HOOP = 1975;
const COVER = [
  [INLET, [180, 560], [200, 566], [222, 572], [246, 580], [332, 589], [596, 592], [697, 520], [664, 418], [452, 366], [240, 344]],
  [1290, [180, 560], [200, 566], [222, 572], [246, 583], [332, 597], [604, 602], [709, 520], [676, 402], [462, 340], [240, 306]],
  [1400, [180, 560], [200, 566], [222, 574], [246, 588], [336, 604], [612, 606], [714, 510], [692, 368], [492, 268], [262, 190]],
  [1600, [180, 562], [200, 570], [222, 580], [246, 595], [338, 606], [612, 596], [714, 482], [704, 324], [558, 196], [352, 84]],
  [1800, [180, 566], [200, 576], [222, 588], [248, 602], [336, 604], [602, 570], [712, 448], [706, 286], [592, 156], [436, 62]],
  [HOOP - 30, [180, 600], [196, 606], [220, 612], [254, 614], [332, 602], [586, 542], [708, 414], [702, 256], [598, 136], [474, 60]],
  [HOOP, [0, 966], [64, 950], [104, 872], [186, 706], [318, 602], [582, 536], [706, 406], [700, 250], [598, 133], [477, 60]],
  [2100, [0, 963], [50, 946], [96, 852], [176, 692], [304, 586], [554, 505], [690, 372], [690, 226], [594, 124], [483, 60]],
  [2300, [0, 938], [42, 918], [90, 812], [164, 654], [284, 544], [502, 446], [648, 316], [656, 197], [576, 115], [481, 60]],
  [2550, [0, 886], [36, 864], [80, 752], [146, 594], [252, 480], [424, 368], [560, 252], [586, 167], [532, 106], [460, 60]],
  [2800, [0, 826], [31, 803], [70, 690], [128, 536], [214, 422], [338, 302], [450, 206], [490, 147], [460, 100], [412, 61]],
  [3050, [0, 762], [27, 740], [60, 632], [110, 484], [178, 376], [260, 262], [342, 186], [380, 141], [366, 100], [336, 63]],
  [3250, [0, 708], [24, 688], [54, 586], [97, 450], [154, 352], [212, 256], [266, 190], [292, 150], [282, 110], [256, 70]],
  [3450, [0, 652], [22, 634], [50, 546], [86, 428], [130, 344], [168, 268], [196, 214], [206, 176], [198, 142], [176, 108]],
  [3600, [0, 606], [21, 590], [47, 518], [78, 418], [108, 350], [130, 292], [142, 248], [144, 216], [136, 188], [116, 162]],
  [3690, [0, 572], [21, 558], [45, 500], [70, 414], [90, 356], [102, 308], [108, 272], [108, 246], [101, 224], [84, 204]],
];

export const tubAt = sections(TUB);
export const coverAt = sections(COVER);

export function bodySkins() {
  const tub = new Skin(
    span([-1204, -1170, 8], [-1170, -1000, 8], [-1000, 1050, 40], [1050, 1110, 14], [1110, 1400, 12], [1400, 2120, 26]),
    tubAt,
    { res: 7 },
  );
  const cover = new Skin(
    span([INLET, INLET + 40, 7], [INLET + 40, HOOP - 30, 26], [HOOP - 30, HOOP, 1], [HOOP, 3690, 60]),
    coverAt,
    { res: 6, skip: (x, k) => k < 3 && x < HOOP },
  );
  return { tub, cover };
}

// Mouth of a duct: from the skin's own edge round a lip and back into the dark.
// ring: points on the edge, in order; back: metres rearwards; tight: how much
// narrower it is there
function duct(ring, { lip = 0.012, back = 0.3, tight = 0.72, rise = 0 } = {}) {
  const mid = ring.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(ring.length);
  const at = (dx, share, up = 0) => ring.map((p) => {
    const d = new THREE.Vector3().subVectors(p, mid).setX(0);
    const l = d.length() || 1;
    return new THREE.Vector3(p.x + dx, mid.y + d.y * share + up, mid.z + d.z * share).add(d.multiplyScalar(share === 1 ? 0 : 0 / l));
  });
  const inset = (dx, by) => ring.map((p) => {
    const d = new THREE.Vector3().subVectors(p, mid).setX(0);
    const l = d.length() || 1;
    return new THREE.Vector3(p.x + dx, p.y - (d.y / l) * by, p.z - (d.z / l) * by);
  });
  const rounded = [0, 0.25, 0.5, 0.75, 1].map((t) => inset(lip * 0.75 * Math.sin(Math.PI * t), lip * t));
  const inner = [0.15, 0.4, 0.7, 1].map((t) => at(-back * t, 1 - (1 - tight) * t ** 0.7, rise * t));
  return { lip: sheet(rounded.map((r) => [...r, r[0]])), inner: [rounded[4], ...inner].map((r) => [...r, r[0]]), end: inner[3] };
}

export function buildBody(M) {
  const g = new THREE.Group();
  g.name = 'Bodywork';
  const { tub, cover } = bodySkins();
  g.add(mesh(tub.geometry(), M.tub, 'Tub'));
  g.add(mesh(cover.geometry(), M.cover, 'EngineCover'));

  // the sidepods' mouths: letterboxes high beside the driver
  const dark = [];
  const lips = [];
  const cores = [];
  {
    const [y0, y1] = [1, 1];
    const row = cover.rows[0];
    const x = cover.xs[0];
    const edge = [];
    for (let j = 3 * cover.res; j <= 9 * cover.res; j++) edge.push(P(x, row[j][0], row[j][1]));
    // closed along the survival cell's flank
    const [a, b] = [row[9 * cover.res], row[3 * cover.res]];
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      edge.push(P(x, a[0] + (b[0] - a[0]) * t - Math.sin(Math.PI * t) * 6 * y0, a[1] + (b[1] - a[1]) * t * y1));
    }
    const d = duct(edge, { lip: 0.011, back: 0.34, tight: 0.8, rise: -0.05 });
    const inner = sheet(d.inner);
    const end = cap(d.end, false, (p) => [p.z * 9, p.y * 9]);
    lips.push(d.lip, mirrorZ(d.lip));
    dark.push(inner, mirrorZ(inner));
    cores.push(end, mirrorZ(end));
  }
  // the air intake above the driver, in three by two struts
  {
    const row = cover.rows[cover.xs.indexOf(HOOP)];
    const half = [];
    for (let j = 0; j <= 2.55 * cover.res; j++) half.push(row[j]);
    const [yb, zb] = half[half.length - 1];
    const under = [0.75, 0.45, 0.15].map((t) => [yb * t, zb - 16 * (1 - t * t)]);
    const right = [...half, ...under];
    const ring = [...right.map(([y, z]) => P(HOOP, y, z)), ...right.slice(1).reverse().map(([y, z]) => P(HOOP, -y, z))];
    const d = duct(ring, { lip: 0.012, back: 0.13, tight: 0.62 });
    lips.push(d.lip);
    dark.push(sheet(d.inner), cap(d.end, false));
    for (const s of [1, -1]) dark.push(plate([[HOOP + 4, 812], [HOOP + 4, 922], [HOOP + 70, 905], [HOOP + 70, 822]], (x, z) => s * (20 + (900 - z) * 0.12), 5, { step: 60 }));
    // the wall under it, down to the headrest
    const low = right[right.length - 1];
    const wall = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const j = Math.round((2.55 + (4 - 2.55) * t) * cover.res);
      const [y, z] = row[Math.min(4 * cover.res, j)];
      const c = low[1] + (612 - low[1]) * t;
      wall.push([-1, -0.6, -0.25, 0, 0.25, 0.6, 1].map((q) => P(HOOP - 24 * (1 - q * q) * smooth(0, 0.3, t), y * q, z + (c - z) * (1 - q * q))));
    }
    g.add(mesh(sheet(wall), M.carbon, 'HoopWall'));
  }
  g.add(mesh(merge(lips), M.lip, 'IntakeLips'));
  g.add(mesh(merge(dark), M.inside, 'Ducts'));
  g.add(mesh(merge(cores), M.core, 'Radiators'));

  // fin on the spine, to its limit: 950 high, then down to 825
  const top = kf(COVER.filter(([x]) => x >= HOOP).map(([x, p]) => [x, p[1]]));
  const fin = [];
  for (let i = 0; i <= 24; i++) {
    const x = 2380 + (3270 - 2380) * (i / 24);
    fin.push([x, Math.min(952, 938 + 14 * smooth(2380, 2520, x)) - 125 * Math.max(0, (x - 2500) / 750) ** 1.15]);
  }
  fin.push([3300, 802], [3318, 772]);
  for (let i = 0; i <= 12; i++) {
    const x = 3345 - (3345 - 2320) * (i / 12);
    fin.push([x, top(x) - 18]);
  }
  g.add(mesh(plate(fin, () => 0, 9, { step: 40, uv: (p, side) => [((1.7 - p.x) * 1000 - 2320) / 1030, side ? (p.y * 1000 - 42 - 640) / 680 + (side > 0 ? 0 : 0.5) : 0.02] }), M.fin, 'Fin'));

  // the tail's end round the exhaust
  const n = cover.xs.length - 1;
  const last = cover.rows[n];
  const ringR = last.map(([y, z]) => P(3690, y, z));
  const ringL = last.slice(1, -1).reverse().map(([y, z]) => P(3690, -y, z));
  const bottom = [0.66, 0.33, 0, -0.33, -0.66].map((t) => P(3690, last[last.length - 1][0] * t, last[last.length - 1][1] - 6 * (1 - t * t)));
  const d = duct([...ringR, ...bottom, ...ringL], { lip: 0.006, back: -0.16, tight: 0.82 });
  g.add(mesh(sheet(d.inner, { flip: true }), M.inside, 'TailInside'));
  g.add(mesh(cap([...tub.rows[0].map(([y, z]) => P(-1204, y, z)), ...tub.rows[0].slice(1, -1).reverse().map(([y, z]) => P(-1204, -y, z))], false), M.nosePaint, 'NoseTip'));
  g.add(mesh(cap(d.end, true), M.inside, 'TailWall'));
  return { group: g, tub, cover, spine: top };
}
