// The garage at night behind the title screen: a round hall with a ceiling of
// hexagon lights, light bars along the wall, and a polished floor that mirrors
// all of it and the bike.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { limitGlints } from './nooks.js';
import { dropDepth, scrap } from './scrap.js';

const MIRROR = 28; // the layer of what shows in the floor
const HIGH = 3.5; // the ceiling
const WIDE = 7.6; // from the middle to the wall
// the light bars and the paint on the floor go with the bike
const TONES = {
  zx6r: { light: new THREE.Color(0.2, 1, 0.03), paint: '#76d61c', line: 'rgba(126,211,33,0.55)' },
  r6: { light: new THREE.Color(0.03, 0.3, 1.5), paint: '#2f7dff', line: 'rgba(60,130,255,0.6)' },
  cbr600rr: { light: new THREE.Color(1.35, 0.07, 0.04), paint: '#f0382c', line: 'rgba(240,60,44,0.6)' },
  f1: { light: new THREE.Color(1.3, 0.62, 0.05), paint: '#f2b52c', line: 'rgba(245,190,60,0.6)' },
};
const toneOf = (kind) => TONES[kind?.id] || TONES.zx6r;
const COOL = new THREE.Color(0.86, 0.95, 1);
const { cos, sin, PI, hypot, sqrt, abs, max, min } = Math;

const canvas = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// a flat bar from a to b, facing `up` (a unit vector across which it has its width)
function bar([ax, ay, az], [bx, by, bz], wide, face) {
  const a = new THREE.Vector3(ax, ay, az);
  const along = new THREE.Vector3(bx, by, bz).sub(a);
  const side = new THREE.Vector3().crossVectors(along, face).normalize().multiplyScalar(wide / 2);
  const g = new THREE.BufferGeometry();
  const p = [a.clone().sub(side), a.clone().add(side), a.clone().add(along).sub(side), a.clone().add(along).add(side)];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((q) => q.toArray()), 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  return g;
}

// The hexagon lights: every edge once.
function hexagons(r, across, along) {
  const down = new THREE.Vector3(0, -1, 0);
  const seen = new Set();
  const out = [];
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const x = r * 1.5 * i;
    const z = r * sqrt(3) * (j + (i & 1 ? 0.5 : 0));
    if ((x / along) ** 2 + (z / across) ** 2 > 1) continue;
    for (let k = 0; k < 6; k++) {
      const p = [k, k + 1].map((q) => [x + r * cos((q * PI) / 3), z + r * sin((q * PI) / 3)]);
      const key = p.map(([a, b]) => `${a.toFixed(2)},${b.toFixed(2)}`).sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const [[ax, az], [bx, bz]] = p;
      const cut = 0.035 / hypot(bx - ax, bz - az); // the joints between the tubes
      const mix = (t) => [ax + (bx - ax) * t, HIGH - 0.06, az + (bz - az) * t];
      out.push(bar(mix(cut), mix(1 - cut), 0.05, down));
    }
  }
  return mergeGeometries(out);
}

// Light bars on the wall, slanted like the stripes on the bike: [angle, from,
// to, width, how far it leans].
function wallBars(list) {
  return mergeGeometries(list.map(([a, y0, y1, w, lean = 0]) => {
    const at = (q, y) => [(WIDE - 0.06) * cos(q), y, (WIDE - 0.06) * sin(q)];
    return bar(at(a, y0), at(a + lean, y1), w, new THREE.Vector3(-cos(a), 0, -sin(a)));
  }));
}

const PANELS = 20; // round the wall
// kind: whose names are on it, or null for none yet; tone: of the stripe
function wallPicture(kind, tone) {
  const t = canvas(2048, 512, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#1d2320');
    s.addColorStop(0.5, '#131816');
    s.addColorStop(1, '#080a09');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    // four panels to a picture, ribbed from side to side
    const one = w / 4;
    for (let k = 0; k < 4; k++) {
      for (let x = 8; x < one - 8; x += 16) {
        g.fillStyle = 'rgba(255,255,255,0.028)';
        g.fillRect(k * one + x, 26, 3, h - 80);
        g.fillStyle = 'rgba(0,0,0,0.32)';
        g.fillRect(k * one + x + 9, 26, 5, h - 80);
      }
      g.fillStyle = '#050706';
      g.fillRect(k * one - 4, 0, 8, h);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(k * one + 4, 0, 2, h);
    }
    g.fillStyle = '#0a0d0b';
    g.fillRect(0, h - 58, w, 58);
    g.fillStyle = tone.line;
    g.fillRect(0, h - 62, w, 4);
    if (!kind) return;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [x, t] of [[w * 0.25, kind.over], [w * 0.75, kind.name]]) {
      const font = (size) => (g.font = `italic 900 ${size}px Kanit, 'Arial Black', sans-serif`);
      font(250);
      font(Math.min(250, (250 * 850) / g.measureText(t).width));
      g.fillStyle = 'rgba(226,238,230,0.15)';
      g.fillText(t, x, h * 0.45);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(-PANELS / 4, 1); // seen from the inside
  return t;
}

// paint on the floor: a bay for the bike, in white and a colour
function floorPicture(color) {
  return canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, w);
    const m = w / 7; // seven metres across
    g.translate(w / 2, w / 2);
    // scuffs and dust
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.02 + 0.035 * rnd()})`;
      g.lineWidth = 0.5 + rnd() * 1.6;
      g.beginPath();
      const [x, y, r, a] = [(rnd() - 0.5) * w, (rnd() - 0.5) * w, 20 + rnd() * 130, rnd() * 6.3];
      g.arc(x, y, r, a, a + 0.2 + rnd() * 0.7);
      g.stroke();
    }
    const slab = (x, y, ww, hh, lean) => {
      g.beginPath();
      g.moveTo(x + lean, y);
      g.lineTo(x + ww + lean, y);
      g.lineTo(x + ww, y + hh);
      g.lineTo(x, y + hh);
      g.fill();
    };
    for (const s of [1, -1]) {
      g.save();
      g.scale(1, s);
      g.fillStyle = 'rgba(232,240,235,0.9)';
      slab(-1.75 * m, 0.93 * m, 3.1 * m, 0.045 * m, 0.03 * m);
      g.fillStyle = color;
      for (let k = 0; k < 3; k++) slab((1.45 + k * 0.17) * m, 0.93 * m, 0.1 * m, 0.045 * m, 0.03 * m);
      g.restore();
    }
  });
}

export class Garage {
  constructor({ small = false } = {}) {
    this.small = small;
    this.group = new THREE.Group();
    this.group.name = 'Garage';
    this.room = new THREE.Group(); // all of it but the floor
    this.group.add(this.room);
    this.every = small ? 2 : 1;
    this.count = 0;

    const glow = (color, k) => {
      const m = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), fog: false });
      m.userData.full = m.color.clone();
      return m;
    };
    this.tubes = new THREE.Mesh(hexagons(0.62, 2.3, 4.2), glow(COOL, 7));
    const lime = [];
    const white = [];
    for (let k = 0; k < PANELS; k++) {
      const a = ((k + 0.5) / PANELS) * 2 * PI;
      if (k % 5 === 1) for (let q = 0; q < 3; q++) lime.push([a + (q - 1) * 0.05, 0.42, 2.75, 0.07 - 0.018 * q, 0.13]);
      else if (k % 5 === 3) white.push([a, 0.42, 2.9, 0.045]);
    }
    this.tone = TONES.zx6r;
    this.lime = new THREE.Mesh(wallBars(lime), glow(this.tone.light, 5));
    this.white = new THREE.Mesh(wallBars(white), glow(COOL, 5));
    this.lamps = [this.tubes, this.lime, this.white];

    const wall = new THREE.CylinderGeometry(WIDE, WIDE, HIGH, PANELS * 3, 1, true);
    const picture = wallPicture(null, this.tone);
    this.wall = new THREE.Mesh(wall, new THREE.MeshBasicMaterial({ map: picture, side: THREE.BackSide, fog: false }));
    this.wall.position.y = HIGH / 2;
    const top = new THREE.Mesh(new THREE.CircleGeometry(WIDE, 48), new THREE.MeshBasicMaterial({ color: 0x0a0d0c, fog: false }));
    top.rotation.x = PI / 2;
    top.position.y = HIGH;
    this.top = top;
    this.room.add(this.wall, top, ...this.lamps);

    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const paint = floorPicture(this.tone.paint);
    const m = new THREE.MeshLambertMaterial({ color: 0x363d3f }); // the shine is all in the mirror
    this.uniforms = { gPaint: { value: paint }, gMirror: { value: this.target.texture }, gSize: { value: new THREE.Vector2(1, 1) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xy;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nuniform sampler2D gPaint, gMirror;\nuniform vec2 gSize;')
        .replace('#include <map_fragment>', `
          vec3 paint = max( abs( vAt.x ), abs( vAt.y ) ) < 3.5 ? texture2D( gPaint, vAt / 7.0 + 0.5 ).rgb : vec3( 0.0 );
          diffuseColor.rgb += paint * 0.85;`)
        .replace('#include <opaque_fragment>', `
          // what the polish shows: sharp and soft at once, more of it at a flat angle
          vec2 at = gl_FragCoord.xy / gSize;
          float dust = 0.5 + 0.5 * sin( vAt.x * 2.7 + sin( vAt.y * 3.1 ) ) * sin( vAt.y * 2.3 + sin( vAt.x * 1.9 ) );
          float lod = 0.4 + 1.2 * dust;
          vec2 px = 0.5 * exp2( lod ) / vec2( textureSize( gMirror, 0 ) ); // four half a pixel off: no steps along the edges
          vec3 sharp = 0.25 * ( textureLod( gMirror, at + px, lod ).rgb + textureLod( gMirror, at - px, lod ).rgb + textureLod( gMirror, at + vec2( px.x, - px.y ), lod ).rgb + textureLod( gMirror, at - vec2( px.x, - px.y ), lod ).rgb );
          vec3 shown = 0.68 * min( sharp, vec3( 3.0 ) ) + 0.36 * min( textureLod( gMirror, at, 4.2 ).rgb, vec3( 2.0 ) );
          float flat_ = 1.0 - max( dot( normalize( vViewPosition ), normal ), 0.0 );
          outgoingLight += shown * ( 0.12 + 0.6 * flat_ * flat_ * flat_ ) * ( 1.0 - 0.5 * dot( paint, vec3( 0.33 ) ) );
          outgoingLight *= smoothstep( ${WIDE.toFixed(1)}, 1.2, length( vAt ) ) * 0.8 + 0.2; // a pool of light round the bike
          #include <opaque_fragment>`);
    };
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(WIDE, 64), m);
    this.floor.rotation.x = -PI / 2;
    this.floor.receiveShadow = true;
    this.floor.name = 'GarageFloor';
    this.group.add(this.floor);
    for (const o of [this.wall, top, ...this.lamps]) o.layers.enable(MIRROR);
  }

  // the soft shadow under the bike, as in the studio
  shade(contact) {
    if (!contact) return;
    const mat = contact.material.clone();
    mat.opacity = 0.85;
    this.under?.removeFromParent();
    this.under?.material.dispose();
    const s = (this.under = new THREE.Mesh(contact.geometry, mat));
    s.position.z = 0.004;
    s.scale.setScalar(1 / this.group.scale.x);
    this.floor.add(s);
  }

  // the hall for a bike, or for a car, which needs more of it
  size(k) {
    this.group.scale.setScalar(k);
    this.group.updateMatrixWorld(true);
  }

  // for that bike; lettered: its names too, once their typeface is there
  words(kind, lettered = true) {
    const tone = toneOf(kind);
    const swap = (old, t) => {
      scrap(old);
      return t;
    };
    const { material } = this.wall;
    material.map = swap(material.map, wallPicture(lettered ? kind : null, tone));
    if (tone === this.tone) return;
    this.tone = tone;
    const { gPaint } = this.uniforms;
    gPaint.value = swap(gPaint.value, floorPicture(tone.paint));
    this.lime.material.userData.full.copy(tone.light).multiplyScalar(5);
    this.env?.dispose(); // the paint reflects them
    this.env = null;
  }

  // What the paint reflects: the same lights, and dim soft boxes at the sides
  // that give the black panels their shape.
  environment(renderer) {
    if (this.env) return this.env.texture;
    const s = new THREE.Scene();
    const add = (g, color, k, place) => {
      const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), side: THREE.DoubleSide }));
      place?.(o);
      s.add(o);
      return o;
    };
    const dark = new THREE.Color(0.02, 0.024, 0.022);
    add(new THREE.SphereGeometry(20, 24, 12), dark, 1);
    add(this.tubes.geometry, COOL, 26, (o) => (o.position.y = -0.6));
    add(new THREE.PlaneGeometry(7, 3.4), COOL, 1.1, (o) => (o.position.set(0, HIGH - 0.4, 0), (o.rotation.x = PI / 2)));
    add(this.lime.geometry, this.tone.light, 5, (o) => (o.position.y = -0.6));
    add(this.white.geometry, COOL, 9, (o) => (o.position.y = -0.6));
    for (const z of [1, -1]) {
      add(new THREE.PlaneGeometry(7, 0.9), COOL, 2.4, (o) => { o.position.set(0.4, 1.5, z * 6.4); o.lookAt(0, 0, 0); });
      add(new THREE.PlaneGeometry(9, 1.5), COOL, 0.95, (o) => { o.position.set(0, -0.1, z * 6.2); o.lookAt(0, 0, 0); });
    }
    add(new THREE.PlaneGeometry(1.6, 2.2), COOL, 1.2, (o) => { o.position.set(6.4, 1.6, 1.2); o.lookAt(0, 0, 0); });
    add(new THREE.CircleGeometry(WIDE, 48), new THREE.Color(0.1, 0.112, 0.108), 1, (o) => { o.rotation.x = PI / 2; o.position.y = -0.6; });
    const pm = new THREE.PMREMGenerator(renderer);
    this.env = pm.fromScene(s, 0.006, 0.1, 60, { size: 512 });
    pm.dispose();
    dropDepth(renderer, this.env);
    const lamps = [this.tubes, this.lime, this.white].map((o) => o.geometry);
    for (const o of s.children) {
      if (!lamps.includes(o.geometry)) o.geometry.dispose();
      o.material.dispose();
    }
    return this.env.texture;
  }

  // 0 dark, 1 all on; the lamps come on one group after the other
  light(k) {
    const part = (from, to) => {
      const t = min(1, max(0, (k - from) / (to - from)));
      return t <= 0 ? 0 : t >= 1 ? 1 : t * (0.55 + 0.45 * sin(t * 47) * sin(t * 31)); // they flicker first
    };
    const [a, b, c] = [part(0.35, 0.8), part(0, 0.4), part(0.2, 0.6)];
    [a, b, c].forEach((v, i) => this.lamps[i].material.color.copy(this.lamps[i].material.userData.full).multiplyScalar(v));
    this.wall.material.color.setScalar(0.12 + 0.88 * max(a, 0.4 * b));
    return a;
  }

  // Nobody in here for a while: what only the hall needs, off the graphics card.
  // It comes back by itself.
  rest() {
    for (const t of [this.target, this.wall.material.map, this.uniforms.gPaint.value]) t.dispose();
    this.away = true;
  }

  // everything of the bike that is large enough to show in the floor
  notice(...things) {
    for (const t of things) t?.traverse((o) => {
      if (o.isLight) o.layers.enable(MIRROR);
      if (!o.isMesh) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius > 0.05 || o.isInstancedMesh) o.layers.enable(MIRROR);
    });
  }

  // Draws the hall and the bike upside down, for the floor to show. The camera
  // stays where it is, so that each point of the floor finds its mirror image at
  // its own place on the screen.
  // size: of the picture it is seen in, in pixels
  reflect(renderer, scene, camera, { size, bike, key, fill, spin = 0 }) {
    const n = this.count++;
    if (!n || (n % this.every && !this.away)) return; // the first picture has enough to wait for, and the lamps are still off
    this.away = false;
    const { x, y } = this.uniforms.gSize.value.set(...size);
    const k = min(1, (this.small ? 900 : 1200) / max(x, y));
    const [w, h] = [max(4, Math.round(x * k)), max(4, Math.round(y * k))];
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    dropDepth(renderer, this.target);
    const was = { mask: camera.layers.mask, power: key.intensity, dim: fill.intensity, side: fill.position.clone(), bg: scene.background, y: bike.position.y, shadows: renderer.shadowMap.autoUpdate, due: renderer.shadowMap.needsUpdate, target: renderer.getRenderTarget() };
    camera.layers.set(MIRROR);
    // the shadows of the hall do not fit upside down: the other lamp stands in
    fill.intensity = key.intensity;
    fill.position.set(key.position.x, -key.position.y, key.position.z);
    key.intensity = 0;
    scene.background = null;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    this.room.scale.y = bike.scale.y = -1;
    bike.position.y = -was.y;
    scene.environmentRotation.set(PI, spin, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    // three.js works out the rider's pose once a picture, and drawing the shadows
    // counts for the next one: upside down it is a picture of its own
    renderer.info.render.frame++;
    for (const l of this.lamps) l.material.color.multiplyScalar(0.6); // or their edges come out as steps
    limitGlints(8); // one of them would light up a whole patch of the blurred picture
    renderer.render(scene, camera);
    limitGlints();
    for (const l of this.lamps) l.material.color.multiplyScalar(1 / 0.6);
    renderer.info.render.frame++;
    renderer.setRenderTarget(was.target);
    scene.environmentRotation.set(0, spin, 0);
    this.room.scale.y = bike.scale.y = 1;
    bike.position.y = was.y;
    renderer.shadowMap.autoUpdate = was.shadows;
    renderer.shadowMap.needsUpdate = was.due;
    scene.background = was.bg;
    key.intensity = was.power;
    fill.intensity = was.dim;
    fill.position.copy(was.side);
    camera.layers.mask = was.mask;
  }
}
