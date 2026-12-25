// The circuits to choose from. No rendering in here.
//   layout   corner points in metres (x, z), clockwise from above; the first is
//            on the start line, on a straight along +X
//   points   into how many the smooth curve through them is cut
//   profile  metres along the lap -> height. Level past the stands
//   banks    corners built differently: from, to in metres, share of the usual
//            banking
//   pace     as fast as the racing line ever gets, m/s
//   land     country drawn on a fine grid: x from, to, z from, to
//   woods    where trees grow, near the road and all round, and how many more
//   lake     its middle, half its length and width, how far it is turned, how
//            high the water stands, how deep it is, and from where on the
//            road one looks over it, metres from the start
//   renewed  sections resurfaced: from, to in metres, shade
//   paved    corners with tarmac outside them, besides the fastest ones
//   stands   people outside a corner (its number, metres further on) or on the
//            left of the road (metres from the start): length, rows
//   post     one more marshal post, on the right; bridge: a footbridge
//   runup    metres before the line where the stock bike sets off for a flying lap
//   target   flying laps of each stock bike by itself, s (tools/check-ghost.mjs)
export const COURSES = {
  // a rise before the first corner and a plunge into the valley, a long climb to
  // the far side, a steep way down behind the hill, and a last rise back
  hills: {
    id: 'hills',
    name: 'เนินเขา',
    about: 'โค้งต่อเนื่อง ขึ้นลงเขา',
    layout: [
      [-60, 0], [120, 0], [290, 4], [392, 34], [424, 118], [368, 190], [262, 206], [186, 262], [206, 350], [300, 396], [372, 462], [352, 556], [246, 598],
      [120, 574], [24, 498], [-58, 408], [-150, 372], [-246, 414], [-352, 402], [-404, 312], [-352, 226], [-250, 206], [-226, 140], [-288, 104], [-352, 74], [-376, 34], [-340, 4], [-250, 0], [-160, 0],
    ],
    points: 1600,
    profile: [[0, 0], [165, 0], [235, 2.2], [300, 2.6], [360, -0.6], [500, -11.4], [600, -16], [700, -18], [820, -17.6], [930, -13], [1040, -4.8], [1150, 4.2], [1260, 11.2], [1340, 13.6], [1425, 13.2], [1515, 8.4], [1600, 1.2], [1690, -6.4], [1780, -9.4], [1880, -8.6], [1980, -3.8], [2090, 2.4], [2170, 4.8], [2240, 4.7], [2340, 0.6], [2440, -3.2], [2520, -3.7], [2620, -2], [2730, -0.1], [2790, 0]],
    banks: [[700, 990, 1.5], [1735, 1870, 0.15], [2500, 2680, 1.25]],
    pace: 68,
    land: [-640, 660, -250, 850],
    woods: { near: [-500, 520, -110, 710], wide: [-1000, 1040, -640, 1230], more: 1 },
    lake: { x: 505, z: -16, size: [80, 47], turn: 0.15, level: -9.4, deep: 2.8, seen: [270, 470] },
    cells: [3, 3],
    renewed: [[520, 716, 0.86], [1310, 1575, 1.09], [2050, 2330, 0.9]],
    stands: [{ corner: 0, on: -16, long: 54, rows: 11 }, { corner: 4, on: 0, long: 40, rows: 9 }, { corner: 5, on: -60, long: 44, rows: 9, desk: true }, { corner: 7, on: 8, long: 44, rows: 10 }],
    post: 1400,
    bridge: 1462,
    runup: 400,
    target: { zx6r: { real: 91.34, easy: 85.8, wet: 103.17 }, r6: { real: 91.63, easy: 86.53, wet: 103.83 }, cbr600rr: { real: 91.85, easy: 86.87, wet: 103.99 } },
  },
  // 1.2 km flat out past the stands and downhill, a hard stop at the end of it,
  // long quick bends round the infield, a hairpin on top of the hill, and a
  // banked sweep back on to the straight.
  straight: {
    id: 'straight',
    name: 'ทางตรงยาว',
    about: 'ทางตรง 1.2 กม. แตะ 250 km/h',
    layout: [
      [-250, 0], [-100, 0], [100, 0], [300, 0], [500, 0], [640, 0], [702, 12], [730, 56], [706, 98], [640, 112],
      [540, 122], [462, 160], [438, 232], [474, 298], [548, 326], [626, 352], [672, 416], [664, 494], [604, 548],
      [510, 566], [380, 566], [240, 566], [140, 560], [66, 520], [-4, 478], [-86, 484], [-160, 528], [-250, 562], [-340, 562], [-384, 528], [-372, 482],
      [-300, 446], [-236, 398], [-222, 326], [-274, 268], [-352, 262], [-420, 300], [-500, 328], [-596, 308], [-684, 246], [-728, 156], [-712, 66], [-650, 12], [-560, 0], [-420, 0],
    ],
    points: 2500,
    profile: [[0, 0], [190, 0], [340, -4], [520, -8.6], [700, -8], [860, -3.4], [950, -2.4], [1080, -5.6], [1230, -11.4], [1360, -14], [1490, -12.2], [1650, -6], [1810, -1.6], [1930, -0.6], [2110, -2.2], [2260, -2.6], [2410, 1.2], [2570, 6.2], [2730, 10.2], [2860, 11.6], [2980, 10.6], [3110, 6], [3250, 1.4], [3390, -1.4], [3560, -1.6], [3730, -0.6], [3850, 0], [4150, 0]],
    banks: [[3630, 3990, 1.8]],
    pace: 90,
    land: [-960, 970, -250, 810],
    woods: { near: [-830, 850, -110, 680], wide: [-1240, 1240, -640, 1200], more: 1.35 },
    lake: { x: 296, z: 90, size: [86, 46], turn: -0.04, level: -9.4, deep: 3, seen: [200, 520] },
    cells: [5, 3],
    paved: [0, 3, 7, 8],
    renewed: [[640, 930, 0.87], [1905, 2280, 1.08], [2985, 3230, 0.9]],
    stands: [{ corner: 0, on: -8, long: 60, rows: 13 }, { at: 700, long: 72, rows: 11 }, { corner: 4, on: 0, long: 40, rows: 9, desk: true }, { corner: 5, on: 6, long: 50, rows: 11 }, { corner: 8, on: -60, long: 44, rows: 9 }],
    post: 420,
    bridge: 2080,
    runup: 1200,
    target: { zx6r: { real: 117.57, easy: 112.67, wet: 132.66 }, r6: { real: 118.59, easy: 113.28, wet: 132.71 }, cbr600rr: { real: 119.1, easy: 113.87, wet: 132.86 } },
  },
};
