// The circuits to choose from. No rendering in here.
//   layout   corner points in metres (x, z), clockwise from above; the first is
//            on the start line, on a straight along +X
//   points   into how many the smooth curve through them is cut
//   even     how often that curve is evened out, 260 if not given: less keeps
//            tight corners tight
//   swift    a racing line that uses all of the road, not the shortest way
//   profile  metres along the lap -> height. Level past the stands
//   banks    corners built differently: from, to in metres, share of the usual
//            banking
//   pace     as fast as the racing line ever gets, m/s
//   pit      which side the pits are on, where their wall runs and where the
//            lane leaves and joins the road, metres from the start line
//   paint    of every other band on the run-off tarmac
//   over     the grandstand stands on top of the garages
//   behind   how far left of the start its shadows are drawn, m
//   relief   how much the country rolls, 1 if not given; ridge: the same for the
//            hills on the horizon; heart: the middle of it all, x and z
//   land     country drawn on a fine grid: x from, to, z from, to
//   woods    where trees grow, near the road and all round, and how many more;
//            warm: only the trees of a warm country; open: how many of them are
//            left inside the circuit, to look over it from the stand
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
    target: { zx6r: { real: 91.45, easy: 85.8, wet: 103.13 }, r6: { real: 91.67, easy: 86.53, wet: 103.79 }, cbr600rr: { real: 91.88, easy: 86.87, wet: 103.96 } },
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
    target: { zx6r: { real: 117.49, easy: 112.67, wet: 132.62 }, r6: { real: 118.52, easy: 113.28, wet: 132.67 }, cbr600rr: { real: 119.03, easy: 113.87, wet: 132.83 } },
  },
  // The circuit at Buriram in Thailand, 4.554 km and twelve corners: flat, two
  // long straights to a hairpin at the far end, then the winding part in front of
  // the grandstand, which stands on top of the garages. The line is traced from
  // OpenStreetMap ((c) OpenStreetMap contributors, ODbL).
  buriram: {
    id: 'buriram',
    name: 'บุรีรัมย์',
    about: 'ผังเดียวกับสนามจริง 12 โค้ง',
    layout: [
      [0, 0], [60.6, 0], [121.1, 0], [169.6, 0], [205.9, 0], [224, 0.1], [239.1, 0.1], [251.2, 0], [263.4, -0.3], [275.7, -0.5], [287.9, 0.1], [299.7, 2.6], [310.3, 7.7], [318.8, 15.5], [325.1, 25.6], [329.1, 37],
      [331.9, 49], [334.2, 61.1], [337.1, 75.9], [340.9, 93.6], [348.6, 129.1], [361.3, 188.3], [373.9, 247.6], [386.6, 306.8], [399.4, 366], [412.1, 425.2], [424.8, 484.4], [435.6, 534.7], [440.7, 558.4], [444.5, 576.2], [447.8, 590.9], [451.3, 605.7],
      [455.1, 620.3], [459.4, 634.8], [463.9, 649.3], [483.2, 706.7], [502.6, 764], [521.9, 821.4], [534.5, 858.7], [542.2, 881.7], [548, 898.9], [552.8, 913.2], [556.9, 924.6], [561.1, 936.1], [564.9, 947.7], [567.4, 959.5], [567.7, 971.5], [565, 983],
      [559.2, 993.4], [550.7, 1002], [540.2, 1008.1], [528.4, 1011.1], [516.3, 1011], [504.8, 1007.6], [494.8, 1001.2], [486.8, 992.4], [481, 981.9], [476.8, 970.5], [473.3, 958.8], [468.3, 941.2], [463, 923.9], [451.2, 886.4], [433.4, 828.5], [415.5, 770.7],
      [397.6, 712.8], [379.7, 654.9], [361.9, 597.1], [344, 539.2], [326.1, 481.4], [308.2, 423.5], [290.3, 365.7], [277.8, 325.2], [267.1, 290.4], [261.9, 273], [257.5, 258.6], [254, 247], [250.2, 235.5], [246.1, 224.1], [241.3, 212.9], [235.6, 202.2],
      [228.9, 192.2], [220.9, 183.2], [211.6, 175.5], [201.4, 169.2], [190.5, 164], [179.2, 159.6], [167.7, 155.5], [145, 147.2], [88.3, 126], [57, 114.3], [40, 108.1], [25.8, 102.9], [11.8, 97.5], [0.5, 92.9], [-10.9, 88.3], [-22.6, 84.3],
      [-34.4, 82.3], [-46, 83.4], [-56.4, 88.4], [-64.6, 96.7], [-70.1, 107.2], [-72.7, 119], [-73.3, 131.2], [-73, 143.5], [-72.3, 155.7], [-71.5, 167.7], [-69.8, 179.6], [-66.9, 191.2], [-62.5, 202.4], [-56.6, 213], [-49.4, 222.8], [-41, 231.5],
      [-31.4, 238.9], [-20.9, 244.7], [-9.7, 248.9], [2.1, 251.3], [14.1, 252.5], [26.3, 252.9], [38.4, 252.9], [59.6, 253], [71.7, 252.9], [83.9, 252.8], [96, 253.1], [107.9, 254.6], [119.2, 258], [129.9, 263.3], [139.8, 270.3], [149.1, 278.3],
      [157.5, 287], [164.9, 296.5], [170.8, 306.8], [175.5, 317.9], [179.4, 329.3], [183, 341], [189.5, 361.2], [203.8, 404.3], [222.7, 461.8], [234.1, 496.3], [239.7, 513.6], [244.4, 527.9], [249.2, 542.2], [253.2, 553.7], [257.4, 565.3], [260.9, 577.1],
      [262.8, 589], [262, 600.6], [257.9, 611.4], [250.8, 620.8], [241.7, 628.9], [231.6, 636], [221.4, 642.8], [206.4, 653.1], [186.7, 667], [174.4, 675.7], [164.6, 682.9], [154.7, 690], [144.7, 696.8], [134.2, 702.9], [123, 707.3], [111.3, 709.6],
      [99.3, 709.3], [87.7, 706.3], [76.9, 700.8], [67.5, 693.1], [60, 683.5], [54.7, 672.7], [52, 661], [51.9, 649.1], [54.2, 637.4], [58.1, 625.9], [62.8, 614.6], [67.6, 603.5], [72, 592.1], [75.4, 580.5], [77.4, 568.7], [77.9, 556.7],
      [76.8, 544.7], [74.2, 532.8], [70.2, 521.4], [65.2, 510.3], [59.2, 499.8], [52.2, 489.9], [44.3, 480.8], [35.5, 472.5], [26, 465.1], [16, 458.3], [5.7, 451.8], [-4.6, 445.5], [-14.9, 439], [-24.8, 432.1], [-34.1, 424.4], [-42.4, 415.7],
      [-49.7, 406.1], [-56.2, 395.9], [-62, 385.3], [-67.6, 374.5], [-81.5, 347.6], [-99.7, 312.7], [-108, 296.6], [-115, 283.1], [-122.2, 269.8], [-129.6, 256.6], [-141.8, 235.6], [-158.6, 206.9], [-170.7, 185.9], [-182.7, 164.9], [-198.9, 135.8], [-210.5, 114.5],
      [-217.7, 101.2], [-225, 88.1], [-231, 77.6], [-237.2, 67.1], [-243.4, 56.3], [-248.5, 45], [-251.1, 33.3], [-249.9, 21.9], [-244.6, 11.9], [-235.7, 4.7], [-224.5, 0.7], [-212.3, -0.6], [-199.8, -0.6], [-187.6, -0.1], [-172.5, 0.1], [-157.4, 0.1],
      [-124.2, 0], [-63.6, 0],
    ],
    points: 2300,
    even: 30,
    swift: true,
    profile: [[0, 0], [300, 0], [700, -0.8], [1250, -1.6], [1900, -0.6], [2400, 0.3], [2900, 1], [3400, 0.7], [3900, 0], [4554, 0]],
    banks: [],
    pace: 90,
    pit: { side: -1, from: -96, to: 112, open: -166, close: 214 },
    over: true,
    behind: 96,
    relief: 0.14,
    heart: [150, 470],
    ridge: 0.1,
    paint: [0.02, 0.05, 0.26],
    land: [-470, 780, -260, 1220],
    woods: { near: [-420, 740, -200, 1180], wide: [-1000, 1300, -700, 1640], more: 1.1, warm: true, open: 0.12 },
    cells: [3, 4],
    paved: [0, 5, 8, 9, 10],
    renewed: [[1120, 1420, 0.88], [2650, 2900, 1.07]],
    stands: [],
    post: 700,
    runup: 1200,
    target: { zx6r: { real: 125.6, easy: 118.37, wet: 139.28 }, r6: { real: 125.83, easy: 119.42, wet: 140.22 }, cbr600rr: { real: 126.17, easy: 119.86, wet: 140.59 } },
  },
};
