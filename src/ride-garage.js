// What fills the garages of the pits and dresses the front of the building:
// bikes on their stands, tool cabinets, screens, racks of tyres, crews, numbers
// over the doors, pipes, lamps, and rooms behind the glass upstairs.
import * as THREE from 'three';
import { mergeGeometries as mergeAll } from './geom.js';
import { unpack } from './ride-baked.js';
import { human, tubing } from './ride-crew.js';
import { fineEdges } from './ride-grass.js';
import { box, edit, indoors, std, tinted } from './ride-mesh.js';
import { canvas, rnd, span, texture } from './ride-textures.js';
import { sent } from './scrap.js';

const { PI } = Math;
const plane = (w, h, x, y, z, yaw = 0) => new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z);
const drum = (r, h, x, y, z, n = 12) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);

// name, wall, writing, which of the bikes, what the crew wears
const TEAMS = [
  { name: 'KRT', wall: '#17191c', ink: '#6fce22', bike: 0, top: '#4c9a1c', legs: '#1b1d20', bar: '#54b31a' },
  { name: 'TEAM 600', wall: '#dfe1e2', ink: '#b3161d', bike: 2, top: '#e2e4e5', legs: '#20242a', bar: '#c4232a' },
  { name: 'TEAM 36', wall: '#152f66', ink: '#f2f2f0', bike: 1, top: '#1d3f8c', legs: '#16181c', bar: '#1f4c94' },
  { name: 'RACING', wall: '#2a2d31', ink: '#e8b11f', bike: 0, top: '#2b2e33', legs: '#2b2e33', bar: '#e0a21c' },
];
export const teamOf = (k) => TEAMS[k % 4];

let sheet = null;
export async function loadBikes() {
  if (sheet) return;
  const { default: b } = await import('./baked/bikes.js');
  sheet = sent(await unpack(b.size, [b.cover], { colour: b.colour }));
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
}

// Bikes standing at [x, z, turn, which], looking towards -z: pictures from six
// sides, the one to show depends on where the camera is.
function bikes(places) {
  const [wide, high] = [2.45, (2.45 * 170) / 256];
  const g = new THREE.PlaneGeometry(wide, high).translate(0, high / 2 - 0.02, 0);
  const m = fineEdges(indoors(std({ map: sheet, color: new THREE.Color(1.9, 1.9, 1.9), roughness: 0.6, side: THREE.DoubleSide })), [1536, 512]);
  edit(m, 'bikes', (s) => {
    s.vertexShader = `attribute float which; varying vec4 vViews; varying float vNext;\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', `
        mat4 spot = modelMatrix * instanceMatrix;
        vec3 eye = ( cameraPosition - spot[ 3 ].xyz ) * mat3( spot );
        vec2 e = normalize( eye.xz );
        vec3 objectNormal = normalize( vec3( e.x, 0.35, e.y ) );`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3( e.y * position.x, position.y, - e.x * position.x );
        {
          float at = min( abs( atan( e.x, - e.y ) ) * 57.2958 / 23.0, 4.999 );
          vec2 q = vec2( e.x < 0.0 ? 1.0 - uv.x : uv.x, ( which + 1.0 - uv.y * 0.98 ) / 3.0 * ( 510.0 / 512.0 ) );
          vViews = vec4( ( floor( at ) + q.x ) / 6.0, q.y, ( floor( at ) + 1.0 + q.x ) / 6.0, q.y );
          vNext = smoothstep( 0.3, 0.7, fract( at ) );
        }`);
    s.fragmentShader = `varying vec4 vViews; varying float vNext;\n${s.fragmentShader}`
      .replace('#include <map_fragment>', 'vec4 view = mix( texture2D( map, vViews.xy ), texture2D( map, vViews.zw ), vNext );\ndiffuseColor *= view;');
  });
  const o = new THREE.InstancedMesh(g, m, places.length);
  const [M, T] = [new THREE.Matrix4(), new THREE.Matrix4()];
  places.forEach(([x, z, turn], k) => o.setMatrixAt(k, M.makeTranslation(x, 0.045, z).multiply(T.makeRotationY(turn))));
  g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from(places, (p) => p[3]), 1));
  o.computeBoundingSphere();
  o.boundingSphere.radius += 2;
  o.userData.cards = true;
  return o;
}

// the boards along the back wall of a garage, four teams side by side
function boards() {
  const [W, H] = [512, 256];
  const [c, g] = canvas(W * 4, H);
  TEAMS.forEach(({ name, wall, ink }, k) => {
    g.save();
    g.beginPath();
    g.rect(k * W, 0, W, H);
    g.clip();
    g.translate(k * W, 0);
    g.fillStyle = wall;
    g.fillRect(0, 0, W, H);
    // stripes that sweep across the boards
    g.fillStyle = ink;
    for (const [x, w, a] of [[330, 60, 0.9], [404, 22, 0.75], [440, 9, 0.6], [-60, 40, 0.35]]) {
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(x, H);
      g.lineTo(x + 130, 0);
      g.lineTo(x + 130 + w, 0);
      g.lineTo(x + w, H);
      g.fill();
    }
    g.globalAlpha = 1;
    g.font = 'italic 800 58px Kanit, Arial, sans-serif';
    g.textAlign = 'left';
    g.fillText(name, 34, 96, 290);
    g.font = '600 15px Kanit, Arial, sans-serif';
    g.fillText('SUPERSPORT 600 · PIT ' + (k + 1), 38, 122);
    // where one board meets the next
    for (let x = 0; x <= W; x += 102.4) {
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.fillRect(x - 1, 0, 2, H);
      g.fillStyle = 'rgba(255,255,255,.16)';
      g.fillRect(x + 1, 0, 1, H);
    }
    // lamps from above, shade below and in the corners
    for (const [x0, y0, x1, y1, stops] of [[0, 0, 0, H, [[0, 'rgba(255,255,255,.3)'], [0.35, 'rgba(255,255,255,.05)'], [1, 'rgba(0,0,0,.5)']]], [0, 0, W, 0, [[0, 'rgba(0,0,0,.4)'], [0.14, 'rgba(0,0,0,0)'], [0.86, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.4)']]]]) {
      const q = g.createLinearGradient(x0, y0, x1, y1);
      for (const [t, v] of stops) q.addColorStop(t, v);
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  });
  return texture(c);
}

// timing pages and graphs, 4 x 2 of them
function pages() {
  const [c, g] = canvas(512, 256);
  for (let k = 0; k < 8; k++) {
    const [x, y] = [(k % 4) * 128, (k >> 2) * 128];
    g.fillStyle = '#05080c';
    g.fillRect(x, y, 128, 128);
    if (k % 2) {
      for (let r = 0; r < 9; r++) {
        g.fillStyle = r === 0 ? '#2d6cc0' : ['#e9edf0', '#e9edf0', '#48d06a', '#d94be0'][Math.floor(rnd() * 4)];
        for (const [a, w] of [[8, 10], [24, 34], [66, 22], [94, 22]]) g.fillRect(x + a, y + 10 + r * 12.5, w * span(0.7, 1), 5);
      }
    } else for (let r = 0; r < 4; r++) {
      g.strokeStyle = ['#e04a3a', '#48c8e8', '#e8c848', '#58d868'][r];
      g.lineWidth = 2;
      g.beginPath();
      for (let q = 0; q <= 20; q++) g.lineTo(x + 6 + q * 5.8, y + 20 + r * 27 + Math.sin(q * (0.5 + r * 0.22) + k) * 8 + rnd() * 4);
      g.stroke();
    }
  }
  return texture(c, { repeat: false });
}
const page = (g, k) => {
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((k % 4) + uv.getX(i)) / 4, 1 - ((k >> 2) % 2 + 1 - uv.getY(i)) / 2);
  return g;
};

// 1 to 28, white on black, 7 x 4 of them
function numbers() {
  const [c, g] = canvas(448, 256);
  g.fillStyle = '#14161a';
  g.fillRect(0, 0, 448, 256);
  g.fillStyle = '#f3f3ef';
  g.font = '800 46px Kanit, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let k = 0; k < 28; k++) g.fillText(String(k + 1), (k % 7) * 64 + 32, Math.floor(k / 7) * 64 + 35);
  return texture(c, { repeat: false });
}

// Rooms behind the windows of the upper floor, as one sees them from below: the
// lamps on the ceiling, blinds, and people at the glass. 24 m of it.
export function lounge() {
  const [W, H] = [1024, 128];
  const [c, g] = canvas(W, H);
  const q = g.createLinearGradient(0, 0, 0, H);
  q.addColorStop(0, '#5a5c58');
  q.addColorStop(0.34, '#3a3c3b');
  q.addColorStop(0.4, '#23272a');
  q.addColorStop(1, '#111417');
  g.fillStyle = q;
  g.fillRect(0, 0, W, H);
  // rows of lamps, narrower towards the back
  for (const [y, h, a] of [[7, 5, 1], [19, 3.4, 0.85], [28, 2.4, 0.7], [35, 1.8, 0.55]]) {
    g.fillStyle = `rgba(255,246,224,${a})`;
    for (let x = 14; x < W; x += 85.3) g.fillRect(x + y * 0.4, y, 46 - y * 0.5, h);
  }
  // the back wall with pictures and doors
  for (let k = 0; k < 12; k++) {
    g.fillStyle = ['#4a4038', '#2f3d4c', '#54524b', '#3f2b2b'][k % 4];
    g.fillRect(20 + k * 85 + span(0, 20), 50, span(20, 40), span(16, 30));
  }
  // people, some with a glass in their hand
  for (let k = 0; k < 15; k++) {
    const [x, s] = [span(10, W - 10), span(0.85, 1.1)];
    g.fillStyle = ['#0b0c0e', '#1a1f2a', '#2c2320', '#5e5f60', '#5a1d1d', '#1f4a26'][Math.floor(rnd() * 6)];
    g.beginPath();
    g.ellipse(x, 104, 10 * s, 28 * s, 0, 0, 7);
    g.fill();
    g.fillStyle = '#6d5140';
    g.beginPath();
    g.ellipse(x, 104 - 33 * s, 5 * s, 6.4 * s, 0, 0, 7);
    g.fill();
  }
  // blinds, drawn down more or less
  for (let k = 0; k < 10; k++) if (rnd() < 0.5) {
    const h = span(16, 74);
    g.fillStyle = 'rgba(176,178,174,.8)';
    g.fillRect(k * 102.4 + 3, 0, 96, h);
    g.fillStyle = 'rgba(70,72,72,.45)';
    for (let y = 3; y < h; y += 4) g.fillRect(k * 102.4 + 3, y, 96, 1.2);
  }
  return texture(c);
}
// a pane of it, w metres wide; from: where in the row of rooms it begins
export function pane(g, w, from = rnd()) {
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, from + (uv.getX(i) * w) / 24);
  return g;
}

// Tools, tyres and crew of the garage whose door is at x; k: its number
function workshop(k, x, { rooms, screens, stands, FRONT, deep, bw }) {
  const t = teamOf(k);
  const back = FRONT + deep;
  const R = (g, c) => rooms.push(tinted(g, c));
  // boards in the team's colour along both sides
  for (const s of [-1, 1]) {
    R(box(0.05, 2.3, deep - 1.2, x + s * (bw / 2 - 0.14), 1.2, FRONT + deep / 2 + 0.4), t.wall);
    R(box(0.06, 0.1, deep - 1.2, x + s * (bw / 2 - 0.145), 2.36, FRONT + deep / 2 + 0.4), t.ink);
  }
  // mats under the bikes
  R(box(4.9, 0.012, 3.3, x, 0.052, FRONT + 3.3), '#26282b');
  for (const e of [-1, 1]) R(box(0.07, 0.014, 3.3, x + e * 2.42, 0.053, FRONT + 3.3), t.ink);
  // cabinets with drawers, a worktop on them, and a wall of tools
  const units = 7;
  for (let q = 0; q < units; q++) {
    const u = x - 2.9 + q * 0.82;
    const c = q % 3 === 1 ? '#8f1d1d' : q % 3 ? '#33373c' : '#c9cccd';
    R(box(0.8, 0.86, 0.6, u, 0.5, back - 0.42), c);
    for (let d = 0; d < 4; d++) R(box(0.62, 0.022, 0.02, u, 0.24 + d * 0.19, back - 0.735), '#e3e5e6');
  }
  R(box(units * 0.82, 0.05, 0.68, x - 0.44, 0.955, back - 0.43), '#17191b');
  for (let q = 0; q < 5; q++) R(box(span(0.14, 0.34), span(0.1, 0.24), 0.2, x - 2.9 + q * 1.05 + span(0, 0.3), 1.08, back - 0.5), ['#c4232a', '#1f4c94', '#d9dadb', '#e0a21c', '#22252a'][Math.floor(rnd() * 5)]);
  for (let q = 0; q < 2; q++) {
    const u = x - 1.5 + q * 1.5;
    R(box(0.98, 0.6, 0.05, u, 1.72, back - 0.3), '#0b0c0e');
    R(box(0.05, 0.5, 0.05, u, 1.3, back - 0.27), '#0b0c0e');
    screens.push(page(plane(0.9, 0.52, u, 1.72, back - 0.34, PI), k * 3 + q));
  }
  // a rack of tyres, some with their warmers on
  const rx = x + bw / 2 - 0.75;
  for (const h of [0.12, 0.86, 1.6]) for (const e of [-0.24, 0.24]) R(box(0.05, 0.04, 2.3, rx + e, h, back - 2.1), '#a9adb0');
  for (const z of [back - 3.2, back - 1]) for (const e of [-0.24, 0.24]) R(box(0.05, 2.2, 0.05, rx + e, 1.1, z), '#a9adb0');
  for (const h of [0.44, 1.18, 1.92]) for (let q = 0; q < 8; q++) if (rnd() < 0.86) R(drum(0.31, 0.19, 0, 0, 0, 14).rotateX(PI / 2).translate(rx, h, back - 3.05 + q * 0.27), h > 1.8 || rnd() < 0.3 ? t.ink : '#141517');
  // a trolley, a stool, a jug of fuel and a hose on its reel
  const tx = x - bw / 2 + 0.75;
  R(box(0.75, 0.78, 0.48, tx, 0.56, FRONT + 4.6), '#b0191f');
  for (let d = 0; d < 5; d++) R(box(0.02, 0.018, 0.4, tx + 0.385, 0.26 + d * 0.145, FRONT + 4.6), '#e3e5e6');
  for (const [a, b] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]]) R(drum(0.07, 0.05, 0, 0, 0, 8).rotateX(PI / 2).translate(tx + a, 0.1, FRONT + 4.6 + b), '#111214');
  R(drum(0.18, 0.06, tx + 0.2, 0.6, FRONT + 6, 10), '#17191c');
  R(drum(0.03, 0.55, tx + 0.2, 0.3, FRONT + 6, 6), '#a9adb0');
  R(drum(0.15, 0.4, tx - 0.1, 0.25, FRONT + 3.4, 10), '#d9dadb');
  R(new THREE.TorusGeometry(0.24, 0.05, 5, 12).rotateY(PI / 2).translate(x - bw / 2 + 0.2, 1.7, FRONT + 2), '#1f4c94');
  // the lamps hang on a frame
  for (const z of [2, 5]) R(box(bw - 1.9, 0.05, 0.3, x, 4.29, FRONT + z), '#caced0');
  // two bikes, their noses to the door
  for (const e of [-1, 1]) if (e < 0 || k % 3) stands.push([x + e * 1.35 + span(-0.1, 0.1), FRONT + 3.2 + span(-0.3, 0.3), e * -0.12 + span(-0.08, 0.08), t.bike]);
  // the crew
  const wear = { top: t.top, legs: t.legs, cap: t.ink };
  const crew = [[-2.4, 2.1, 'busy', -1.7], [0, 5.2, 'busy', PI], [2.55, 2.2, 'crossed', 0.4], [0.1, 1.2, 'hips', -0.3], [-0.2, 3.4, 'busy', 1.4]];
  const first = Math.floor(rnd() * 5);
  for (let q = 0; q < 2 + (k % 2); q++) {
    const [a, b, arms, turn] = crew[(first + q * 2) % 5];
    rooms.push(...human(x + a, 0.045, FRONT + b, { ...wear, arms, turn: turn + span(-0.3, 0.3), skin: Math.floor(rnd() * 3), size: span(0.96, 1.05), headset: q === 1 }));
  }
}

// The garages with everything in them. open(k): is the door of number k up?
// doors: the shutters of the others. to: the group all of it belongs to
export function fitGarages({ to, put, views, paint, dim, doors, bays, bw, x0, FRONT, deep, open }) {
  const [screens, stands, back, plates, lamps] = [views.map((p, k) => page(plane(0.72, 0.43, ...p), k)), [], [], [], []];
  const groups = []; // what stands in four garages side by side, and before them
  for (let k = 0; k < bays; k++) {
    const x = x0 + (k + 0.5) * bw;
    const t = teamOf(k);
    const { rooms, parts } = (groups[k >> 2] ||= { rooms: [], parts: [] });
    if (open(k)) {
      const p = plane(bw - 0.2, 4.2, x, 2.1, FRONT + deep - 0.1, PI);
      const { uv } = p.attributes;
      for (let q = 0; q < 4; q++) uv.setX(q, (uv.getX(q) + (k % 4)) / 4);
      back.push(p);
      workshop(k, x, { rooms, screens, stands, FRONT, deep, bw });
      // half of a shutter still hangs down at some doors
      parts.push(tinted(box(bw - 0.62, 0.3, 0.16, x, 4.3, FRONT + 0.26), '#9ba1a5'));
    } else {
      doors.push(plane(bw - 0.6, 4.3, x, 2.15, FRONT + 0.3, PI));
      parts.push(tinted(box(bw - 0.62, 0.1, 0.09, x, 0.06, FRONT + 0.27), '#3a3e42'), tinted(box(0.34, 0.07, 0.05, x, 0.95, FRONT + 0.26), '#2a2d30'));
      for (const e of [-1, 1]) parts.push(tinted(box(0.09, 4.3, 0.12, x + e * (bw / 2 - 0.34), 2.15, FRONT + 0.26), '#7c8287'));
    }
    // the team over the door, and the number of the garage
    parts.push(tinted(box(bw - 0.7, 0.5, 0.08, x, 4.72, FRONT - 0.03), t.bar));
    const n = plane(0.62, 0.62, x + bw / 2 - 0.02, 3.62, FRONT - 0.012, PI);
    const { uv } = n.attributes;
    for (let q = 0; q < 4; q++) uv.setXY(q, ((k % 7) + uv.getX(q)) / 7, 1 - (Math.floor(k / 7) + 1 - uv.getY(q)) / 4);
    plates.push(n);
    // a lamp under the slab, a kerb round the pillar, now and then a pipe or an extinguisher
    lamps.push(new THREE.PlaneGeometry(1.5, 0.16).rotateX(PI / 2).translate(x, 4.355, FRONT - 0.2));
    const px = x0 + (k + 1) * bw;
    parts.push(tinted(box(0.66, 0.32, 0.76, px, 0.16, FRONT + 0.35), '#43474b'));
    for (const e of [-0.31, 0.31]) parts.push(tinted(box(0.045, 1.3, 0.045, px + e, 0.97, FRONT + 0.01), '#e0b21c'));
    if (k % 3 === 0) parts.push(tinted(tubing([[px + 0.41, 4.4, FRONT + 0.1, 0.055], [px + 0.41, 2.6, FRONT + 0.1, 0.055], [px + 0.41, 0.05, FRONT + 0.1, 0.055]], 6), '#9aa1a6'));
    if (k % 2 === 0) parts.push(tinted(drum(0.085, 0.5, px + 0.12, 0.75, FRONT - 0.1, 8), '#c0181c'), tinted(drum(0.03, 0.1, px + 0.12, 1.05, FRONT - 0.1, 6), '#16181a'));
    if (k % 5 === 2) for (let q = 0; q < 4; q++) parts.push(tinted(drum(0.31, 0.2, px - 0.9, 0.12 + q * 0.21, FRONT - 0.75, 14), q % 2 ? '#1b1c1e' : '#121314'));
    if (k % 4 === 1) parts.push(...human(px - 1.3, 0.02, FRONT - 1.1, { top: t.top, legs: t.legs, cap: t.ink, arms: ['crossed', 'hips', 'down'][k % 3], turn: span(-0.5, 0.5), skin: k, headset: true }));
  }
  for (const { rooms, parts } of groups) {
    if (rooms.length) put(mergeAll(rooms), dim, 'PitThings');
    put(mergeAll(parts), paint, 'PitFront');
  }
  const map = boards();
  put(mergeAll(back), indoors(std({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22, roughness: 0.7 })), 'GarageInside');
  put(mergeAll(screens), new THREE.MeshBasicMaterial({ map: pages(), color: new THREE.Color(1.15, 1.15, 1.15) }), 'GarageScreens');
  put(mergeAll(plates), std({ map: numbers(), roughness: 0.5 }), 'GarageNumbers');
  if (sheet) {
    const o = bikes(stands);
    o.name = 'GarageBikes';
    to.add(o);
  }
  return lamps;
}

// The front of the plain building above its garages: joints between the panels,
// beams under the roof, machines on top of it, people on the balcony.
export function dressFront({ parts, L, mid, x0, FRONT, bw, bays, wall }) {
  const P = (g, c) => parts.push(tinted(g, c));
  for (let x = x0; x <= x0 + L + 0.1; x += bw / 2) P(box(0.03, 0.62, 0.012, x, 8.45, FRONT - 2.806), '#8c9296');
  for (let x = x0; x <= x0 + L + 0.1; x += bw) P(box(0.03, 0.72, 0.012, x, 4.75, FRONT - 0.006), '#8c9296');
  P(box(L + 3, 0.05, 0.25, mid, 8.77, FRONT - 2.7), '#5c6266');
  for (let k = 0; k <= bays; k++) P(box(0.14, 0.32, 4.1, x0 + k * bw, 8.2, FRONT - 0.6), '#d3d7d9');
  for (const z of [-1.9, 0.2]) P(box(L + 2, 0.1, 0.1, mid, 8.3, FRONT + z), '#c4c9cc');
  P(box(L, 0.24, 0.12, mid, 5.32, FRONT + 1.42), '#5c6266');
  P(box(L, 0.2, 0.14, mid, 8.2, FRONT + 1.44), '#5c6266');
  // on the roof: machines with fans, ducts and a rail
  for (let k = 0; k < 9; k++) {
    const x = x0 + 12 + k * 20;
    for (const e of [-0.8, 0.8]) {
      P(drum(0.5, 0.08, x + e, 9.69, FRONT + 6, 12), '#3a3f43');
      P(drum(0.12, 0.1, x + e, 9.72, FRONT + 6, 8), '#9aa1a6');
    }
    for (let q = 0; q < 5; q++) P(box(3, 0.05, 0.03, x, 8.75 + q * 0.17, FRONT + 4.785), '#6f767a');
    P(box(0.5, 0.45, 5, x + 2.4, 8.9, FRONT + 8), '#b4babd');
  }
  for (let x = x0; x <= x0 + L; x += 3.75) P(box(0.05, 0.75, 0.05, x, 9, FRONT + 0.4), '#9aa1a6');
  P(box(L, 0.045, 0.045, mid, 9.36, FRONT + 0.4), '#9aa1a6');
  // tables on the balcony
  for (let k = 1; k < bays; k += 3) {
    const x = x0 + k * bw + 1.4;
    P(drum(0.42, 0.04, x, 6.26, FRONT + 0.4, 10), '#e6e8e8');
    P(drum(0.04, 1, x, 5.76, FRONT + 0.4, 6), '#7a8084');
  }
  P(box(L + 0.6, 0.16, 0.06, mid, 4.43, FRONT - 0.02), wall);
}
