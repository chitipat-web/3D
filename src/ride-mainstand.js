// The grandstand of a circuit where it stands on top of the garages: a floor of
// lounges behind glass, 24 rows of seats above it, and a roof held by masts at
// the back. Axes of the pits: x along the lane, z away from it.
import * as THREE from 'three';
import { mergeGeometries } from './geom.js';
import { box, std, tinted } from './ride-mesh.js';
import { banner } from './ride-textures.js';

const { atan2, hypot, PI } = Math;
const WHITE = '#e4e7e8';
const STEEL = '#9aa2a7';
const [ROWS, RISE, DEEP] = [24, 0.54, 0.9];
const FLOOR = 8.9; // of the stand, above the garages and the lounges
const FOOT = FLOOR + 1.1; // the first row

const plane = (w, h, x, y, z, yaw = 0) => new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z);
// a beam from one place to another, as seen from the end of the stand
const strut = (x, [y0, z0], [y1, z1], w, h) => new THREE.BoxGeometry(w, h, hypot(y1 - y0, z1 - z0)).rotateX(-atan2(y1 - y0, z1 - z0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2);

// red, white, blue, white, red, each with its share of the height
function thaiFlag(list, x, y, z, turn) {
  list.push(tinted(box(0.07, 5, 0.07, x, y + 2.5, z), '#d4d8da'));
  let top = y + 4.9;
  for (const [share, c] of [[1, '#a51931'], [1, '#f4f5f8'], [2, '#2d2a4a'], [1, '#f4f5f8'], [1, '#a51931']]) {
    const h = (share * 1.8) / 6;
    const g = new THREE.PlaneGeometry(2.7, h, 7, 1).translate(1.38, top - h / 2, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 2.6 + turn) * 0.13 * p.getX(k));
    list.push(tinted(g.translate(x, 0, z), c));
    top -= h;
  }
}

// parts: what the pit building is made of, in colours. Returns panes of glass.
export function mainStand({ to, put, stand, parts, L, mid, FRONT, small, navy }) {
  const FACE = FRONT - 1.6;
  const BACK = FACE + ROWS * DEEP;
  const TOP = FOOT + ROWS * RISE;
  const [left, right] = [mid - L / 2, mid + L / 2];

  // lounges over the garages, behind a balcony
  parts.push(
    tinted(box(L + 0.6, 0.75, 1.2, mid, 4.75, FRONT + 0.6), WHITE),
    tinted(box(L + 1, 0.24, 4, mid, 5.12, FRONT + 0.3), '#b9bec1'),
    tinted(box(L + 1, 0.55, BACK - FACE + 0.8, mid, FLOOR - 0.28, (BACK + FACE) / 2), WHITE),
    tinted(box(L, 0.05, 0.05, mid, 6.25, FACE - 0.05), STEEL),
    tinted(box(L, 0.05, 0.05, mid, 5.75, FACE - 0.05), STEEL),
  );
  for (let x = left; x <= right + 0.1; x += 2.5) parts.push(tinted(box(0.05, 1.05, 0.05, x, 5.75, FACE - 0.05), STEEL));
  for (let x = left; x <= right + 0.1; x += 3.75) parts.push(tinted(box(0.09, 3.3, 0.12, x, 6.9, FRONT + 1.45), '#33383c'));
  for (let x = left; x <= right + 0.1; x += 15) parts.push(tinted(box(0.5, 3.6, 0.5, x, 6.9, FACE + 0.5), WHITE));

  // the house behind the garages: walls, bands of windows, doors at the back
  parts.push(
    tinted(box(L + 0.6, FLOOR, 0.3, mid, FLOOR / 2, BACK), '#d3d8da'),
    tinted(box(L + 0.62, 0.5, 0.34, mid, 4.7, BACK), navy),
  );
  for (const x of [left - 0.15, right + 0.15]) parts.push(tinted(box(0.3, FLOOR, BACK - FRONT - 1.4, x, FLOOR / 2, (BACK + FRONT + 1.4) / 2), '#d3d8da'));

  // rows of seats, with a parapet in front and walls at the ends and the back
  parts.push(...stand(to, { L, rows: ROWS, x: mid, z: FACE, rise: RISE, deep: DEEP, foot: FOOT, cellar: -FLOOR, colour: '#24408f' }));
  parts.push(tinted(box(L + 0.6, 1.5, 0.16, mid, FLOOR + 1, FACE - 0.1), WHITE), tinted(box(L + 0.6, 0.12, 0.3, mid, FLOOR + 1.78, FACE - 0.1), STEEL));
  for (const x of [left - 0.15, right + 0.15]) for (let r = 0; r < ROWS; r++) parts.push(tinted(box(0.3, 2.2 + r * RISE, DEEP, x, FLOOR + (2.2 + r * RISE) / 2, FACE + (r + 0.5) * DEEP), '#ccd2d5'));
  parts.push(tinted(box(L + 0.6, TOP + 2.6 - FLOOR, 0.3, mid, (TOP + 2.6 + FLOOR) / 2, BACK + 0.15), '#c3cace'));

  // the roof: two sheets on trusses, from masts behind the last row
  const EAVES = [TOP + 8.2, FACE + 1.5];
  const RIDGE = [TOP + 5.4, BACK + 2.4];
  parts.push(tinted(strut(mid, [EAVES[0] + 0.55, EAVES[1]], [RIDGE[0] + 0.55, RIDGE[1]], L + 9, 0.28), '#f1f3f4'));
  parts.push(tinted(box(L + 9, 1.5, 0.3, mid, EAVES[0] + 0.45, EAVES[1] - 0.1), navy), tinted(box(L + 9, 0.7, 0.26, mid, RIDGE[0] + 0.4, RIDGE[1]), WHITE));
  const masts = small ? 9 : 14;
  for (let k = 0; k <= masts; k++) {
    const x = left - 1 + ((L + 2) * k) / masts;
    const knee = [TOP + 1.2, BACK + 0.9];
    parts.push(
      tinted(box(0.55, RIDGE[0] + 5.6, 0.7, x, (RIDGE[0] + 5.6) / 2, BACK + 1.3), STEEL),
      tinted(strut(x, EAVES, RIDGE, 0.24, 0.42), STEEL),
      tinted(strut(x, knee, [EAVES[0] * 0.45 + RIDGE[0] * 0.55 - 0.2, EAVES[1] * 0.45 + RIDGE[1] * 0.55], 0.2, 0.26), STEEL),
      tinted(strut(x, [RIDGE[0] + 5.4, BACK + 1.3], [EAVES[0] * 0.72 + RIDGE[0] * 0.28 + 0.6, EAVES[1] * 0.72 + RIDGE[1] * 0.28], 0.11, 0.11), '#eceeef'),
    );
  }
  for (let q = 1; q < 6; q++) parts.push(tinted(box(L + 6, 0.16, 0.12, mid, EAVES[0] + ((RIDGE[0] - EAVES[0]) * q) / 6 + 0.32, EAVES[1] + ((RIDGE[1] - EAVES[1]) * q) / 6), STEEL));
  const n = small ? 5 : 8;
  for (let k = 0; k < n; k++) thaiFlag(parts, left + 6 + ((L - 12) * k) / (n - 1), EAVES[0] + 1, EAVES[1] + 0.4, k * 1.7);

  put(mergeGeometries([plane(74, 1.24, mid, EAVES[0] + 0.45, EAVES[1] - 0.27, PI)]), std({ map: banner('BURIRAM INTERNATIONAL CIRCUIT', navy, '#ffffff', 2048, 34), roughness: 0.6 }), 'StandBoard');
  const rows = [];
  for (let x = left + 17; x < right - 12; x += 36) rows.push(plane(30, 1.16, x, FLOOR + 1.02, FACE - 0.2, PI));
  put(mergeGeometries(rows), std({ map: banner('ZX-6R   ·   YZF-R6   ·   CBR600RR', WHITE, navy, 2048, 78), roughness: 0.6 }), 'StandFrontBoards');

  return [
    plane(L, 3.3, mid, 6.9, FRONT + 1.5, PI),
    plane(L - 4, 1.5, mid, 6.9, BACK + 0.2, 0),
    plane(L - 4, 1.3, mid, 2.6, BACK + 0.2, 0),
  ];
}
