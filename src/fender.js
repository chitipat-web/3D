// Front fender with the two fork covers, sculpted on points triangulated from
// the studio photos (points.js: ff*, fe*, fv*, fs*, fk*, c*).
import * as THREE from 'three';
import { cage } from './cage.js';
import { mirrorZ, merge, cyl } from './geom.js';
import { PT } from './points.js';

const mesh = (g, m, name) => {
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  return o;
};

// Amber reflector face: six wedges with a fine prism grid.
function reflectorTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9721c';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(128, 128);
    g.arc(128, 128, 190, (i / 6) * Math.PI * 2 + 0.2, ((i + 0.42) / 6) * Math.PI * 2 + 0.2);
    g.closePath();
    g.fillStyle = i % 2 ? '#a64a10' : '#f0913a';
    g.fill();
  }
  g.strokeStyle = 'rgba(90,30,0,0.35)';
  g.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 11) for (const s of [1, -1]) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + s * 150, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildFender(M) {
  const grp = new THREE.Group();
  grp.name = 'FrontFender';
  const p = { ...PT };
  Object.assign(p, {
    ff6: [0.578, 0.584, 0], ff7: [0.543, 0.556, 0],
    // plan shape of the nose and the lip over the tyre
    fe0: [0.852, 0.5775, 0.03], fe1: [0.818, 0.578, 0.05], fe2: [0.778, 0.5765, 0.062], fe3: [0.743, 0.558, 0.067],
    m1: [0.822, 0.592, 0.03], m2: [0.768, 0.605, 0.04], m3: [0.706, 0.612, 0.05], m4: [0.653, 0.61, 0.058], m5: [0.61, 0.599, 0.06], m6: [0.577, 0.581, 0.052], m7: [0.543, 0.553, 0.048],
    fv5: [0.687, 0.5665, 0.092], fv4: [0.65, 0.554, 0.109], fv2: [0.69, 0.5795, 0.083], fv3: [0.655, 0.574, 0.09],
    fs2: [0.685, 0.591, 0.092], fs3: [0.634, 0.592, 0.099], fs4: [0.614, 0.577, 0.1], fs6: [0.578, 0.572, 0.078], fs7: [0.543, 0.545, 0.07],
    cb2: [0.713, 0.47, 0.12], cb3: [0.747, 0.372, 0.1235], ca2: [0.667, 0.453, 0.1225], ca3: [0.709, 0.372, 0.125],
  });
  // the flank steps back a little into the fork cover along the fold
  const step = (a, dx, dy, dz) => [p[a][0] + dx, p[a][1] + dy, p[a][2] + dz];
  p.ge4 = step('fe4', 0.002, -0.008, -0.003);
  p.gk2 = step('fk2', 0.003, -0.008, 0.004);
  p.gk1 = step('fk1', 0.002, -0.008, -0.002);
  p.fk2 = step('fk2', 0, 0, 0.012);
  const g = cage({
    pts: p, mirror: 'join', levels: 4, out: { from: [0.66, 0.45, 0] }, thick: 0.0032, round: 0.0014, fair: 0,
    faces: [
      ['ff0', 'ff1', 'm1', 'fe0'], ['fe0', 'm1', 'fe1'], ['ff1', 'ff2', 'm2', 'm1'], ['m1', 'm2', 'fe2', 'fe1'],
      ['ff2', 'ff3', 'm3', 'm2'], ['m2', 'm3', 'fv1', 'fe2'], ['ff3', 'ff4', 'm4', 'm3'], ['m3', 'm4', 'fs2', 'fv1'],
      ['ff4', 'ff5', 'm5', 'm4'], ['m4', 'm5', 'fs3', 'fs2'], ['ff5', 'ff6', 'm6', 'm5'], ['m5', 'm6', 'fs6', 'fs4', 'fs3'], ['ff6', 'ff7', 'm7', 'm6'], ['m6', 'm7', 'fs7', 'fs6'],
      // flank with the air slot
      ['fe2', 'fv1', 'fv5', 'fe3'], ['fe3', 'fv5', 'fk2', 'fe4'], ['fv5', 'fv4', 'fk1', 'fk2'],
      ['fv1', 'fs2', 'fv2'], ['fs2', 'fs3', 'fv3', 'fv2'], ['fs3', 'fs4', 'fk0', 'fv3'], ['fv3', 'fk0', 'fk1', 'fv4'],
      // fork cover
      ['fe4', 'fk2', 'gk2', 'ge4'], ['fk2', 'fk1', 'gk1', 'gk2'],
      ['ge4', 'gk2', 'cb2', 'cc2'], ['gk2', 'gk1', 'ca2', 'cb2'], ['cc2', 'cb2', 'cb3', 'cc3'], ['cb2', 'ca2', 'ca3', 'cb3'],
    ],
    crease: [[2.2, 'fe2', 'fv1', 'fs2', 'fs3', 'fs4'], [2.4, 'fe4', 'fk2', 'fk1'], [2.2, 'ge4', 'gk2', 'gk1'], [2.2, 'gk2', 'cb2', 'cb3'], [1.2, 'fv3', 'fk0']],
    corner: ['cc3', 'ca3', 'fe4', 'cb3', 'fv1'],
    pin: Object.keys(p),
  });
  grp.add(mesh(g, M.primary, 'Fender'));

  // round amber reflectors in black cups, cover bolts
  const tex = reflectorTexture();
  const refl = new THREE.MeshPhysicalMaterial({ color: tex ? '#d8b9a6' : '#a85428', map: tex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#7a2c00', emissiveIntensity: 0.12 });
  refl.name = 'amberReflector';
  const cups = [];
  const faces = [];
  const bolts = [];
  const socket = [];
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.12, 0.02, 1).normalize());
  const at = (list, geo, pos) => {
    geo.applyQuaternion(q);
    geo.translate(...pos);
    list.push(geo);
  };
  const [rx, ry, rz] = PT.crefl;
  const cupG = cyl(0.029, 0.027, 0.013, 48);
  cupG.rotateX(Math.PI / 2);
  at(cups, cupG, [rx, ry, rz - 0.008]);
  const face = new THREE.SphereGeometry(0.075, 40, 8, 0, Math.PI * 2, 0, 0.36);
  face.rotateX(Math.PI / 2);
  face.translate(0, 0, -0.0702);
  face.computeVertexNormals();
  {
    // planar mapping for the wedge pattern
    const a = face.attributes.position;
    const uv = face.attributes.uv;
    for (let i = 0; i < a.count; i++) uv.setXY(i, 0.5 + a.getX(i) / 0.054, 0.5 + a.getY(i) / 0.054);
  }
  at(faces, face, [rx, ry, rz - 0.0022]);
  const b = PT.cbolt;
  const head = cyl(0.0062, 0.0068, 0.004, 24);
  head.rotateX(Math.PI / 2);
  at(bolts, head, [b[0], b[1], 0.1265]);
  const hex = cyl(0.003, 0.003, 0.001, 6);
  hex.rotateX(Math.PI / 2);
  at(socket, hex, [b[0], b[1], 0.1288]);
  const both = (l) => merge([...l, ...l.map((x) => mirrorZ(x))]);
  grp.add(mesh(both(cups), M.plastic, 'ReflectorCups'));
  grp.add(mesh(both(faces), refl, 'ForkReflectors'));
  grp.add(mesh(both(bolts), M.bolt, 'FenderBolts'));
  grp.add(mesh(both(socket), M.engineDark, 'FenderBoltSockets'));
  return grp;
}
