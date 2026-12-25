// The shade of everything that stands still: drawn once from above for the
// light chosen, as the sun throws it on the hilly ground, and then only looked
// up. Red: how much sun gets there; green: how much of the sky.
import * as THREE from 'three';
import { air, SUN } from './ride-air.js';

const MARGIN = 46; // metres round the circuit
const MOST = [5.6e6, 9.2e6, 16.6e6]; // dots in the map
const FLOOR = -40; // lowest and
const DEPTH = 80; // highest ground, for the height map

const flat = new THREE.PlaneGeometry(2, 2);
const screen = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Shade {
  // fine: 0 coarse, 1, or 2 as fine as can be
  constructor(renderer, track, world, { fine = 2, real = false } = {}) {
    this.real = real; // darker right at the foot of things
    const small = fine < 2;
    this.renderer = renderer;
    const [x0, x1, z0, z1] = [Math.min(...track.x), Math.max(...track.x), Math.min(...track.z), Math.max(...track.z)];
    // all of what stands on the left of the start too
    const [wide, deep, back] = [x1 - x0 + 2 * MARGIN, z1 - z0 + MARGIN + (track.course.behind ?? MARGIN), track.course.behind ?? MARGIN];
    this.box = new THREE.Vector4(x0 - MARGIN, z0 - back, 1 / wide, 1 / deep);
    // as fine on every circuit, as far as graphics cards and their memory go
    const w = Math.min([3584, 4608, 6144][fine], renderer.capabilities.maxTextureSize, Math.floor(Math.sqrt((MOST[fine] * wide) / deep) / 64) * 64, Math.round((wide * [2.24, 3.36, 4.48][fine]) / 64) * 64);
    this.size = [w, Math.round((w * this.box.z) / this.box.w / 64) * 64];
    this.small = small;
    this.ground = [];
    this.things = [];
    world.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === 'Country' || o.name === 'Shoulder') this.ground.push(o);
      else if (o.material.isMeshStandardMaterial && !o.material.transparent && !o.material.edits?.some(([k]) => k === 'ground') && !o.userData.cards) this.things.push(o);
    });
    // as wide as this.size over 16, one byte a metre or so, for the bike itself
    this.seen = null;
  }

  dispose() {
    this.map?.dispose();
    this.low?.dispose();
  }

  // Draws things into a target straight from above; they place themselves.
  #stamp(target, things, material) {
    const s = new THREE.Scene();
    s.matrixWorldAutoUpdate = false;
    s.overrideMaterial = material;
    s.children = things; // stays where they are in the world
    const was = things.map((o) => [o.frustumCulled, o.visible]);
    for (const o of things) {
      o.frustumCulled = false;
      o.visible = true;
    }
    this.renderer.setRenderTarget(target);
    this.renderer.render(s, this.camera ??= new THREE.Camera());
    things.forEach((o, i) => ([o.frustumCulled, o.visible] = was[i]));
    s.children = [];
  }

  #pass(target, fragmentShader, uniforms) {
    const m = new THREE.ShaderMaterial({ vertexShader: screen, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.#stamp(target, [new THREE.Mesh(flat, m)], null);
    m.dispose();
  }

  // casts: what the trees throw, a geometry with uv, already lying on the
  // ground; leaves: their picture, cover in alpha
  draw(casts, leaves) {
    const { renderer, box, size: [w, h], small } = this;
    const before = { target: renderer.getRenderTarget(), auto: renderer.autoClear, shadows: renderer.shadowMap.autoUpdate, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = false;
    const target = (tw, th, o = {}) => new THREE.WebGLRenderTarget(tw, th, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    const at = { box: { value: box } };
    const place = 'gl_Position = vec4( ( at - box.xy ) * box.zw * 2.0 - 1.0, 0.0, 1.0 );';
    const world = `vec4 p = vec4( position, 1.0 );
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p;`;

    // how high the ground is
    const lie = target(640, Math.round((640 * h) / w), { type: THREE.HalfFloatType });
    renderer.setClearColor(0x000000, 1);
    const high = new THREE.ShaderMaterial({
      uniforms: at, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `uniform vec4 box; varying float y; void main(){ ${world} vec2 at = p.xz; y = p.y; ${place} }`,
      fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4( y, 0.0, 0.0, 1.0 ); }',
    });
    // from above there is no nearer or farther: the last one counts, the other way
    // round than in the ride, where the shoulder comes before the country
    const turn = () => this.ground.forEach((o) => { o.renderOrder *= -1; });
    turn();
    this.#stamp(lie, this.ground, high);
    turn();
    high.dispose();

    // what stands there, thrown down along the sun, and straight down
    renderer.setClearColor(0xffffff, 1);
    const sun = target(w, h, { format: THREE.RedFormat, samples: small ? 0 : 4 });
    const foot = target(w >> (this.real ? 1 : 2), h >> (this.real ? 1 : 2), { format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    const cast = { value: new THREE.Vector2(-SUN.x / SUN.y, -SUN.z / SUN.y) };
    const throwing = new THREE.ShaderMaterial({
      uniforms: { ...at, fall: cast, lie: { value: lie.texture } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `uniform vec4 box; uniform vec2 fall; uniform sampler2D lie;
        float ground( vec2 q ) { return textureLod( lie, ( q - box.xy ) * box.zw, 0.0 ).r; }
        void main(){ ${world}
          vec2 at = p.xz;
          for ( int i = 0; i < 6; i ++ ) at = mix( at, p.xz + fall * max( 0.0, p.y - ground( at ) ), 0.75 );
          ${place} }`,
      fragmentShader: 'void main(){ gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 ); }',
    });
    this.#stamp(sun, this.things, throwing);
    const leafy = new THREE.ShaderMaterial({
      uniforms: { ...at, leaves: { value: leaves }, dark: { value: 0.93 } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      vertexShader: `uniform vec4 box; varying vec2 vUv; void main(){ vUv = uv; vec2 at = position.xz; ${place} }`,
      fragmentShader: 'uniform sampler2D leaves; uniform float dark; varying vec2 vUv; void main(){ gl_FragColor = vec4( 0.0, 0.0, 0.0, smoothstep( 0.12, 0.75, texture2D( leaves, vUv ).a ) * dark ); }',
    });
    const mesh = new THREE.Mesh(casts, leafy);
    renderer.autoClear = false;
    this.#stamp(sun, [mesh], null);
    renderer.autoClear = true;
    cast.value.set(0, 0);
    this.#stamp(foot, this.things, throwing);
    leafy.dispose();
    throwing.dispose();

    // both together, with soft edges; nothing falls on the outermost line
    const both = `uniform sampler2D sun, foot; uniform vec2 px; varying vec2 vUv;
      void main(){
        float s = texture2D( sun, vUv ).r * 0.36;
        s += ( texture2D( sun, vUv + px * vec2( 1.1, 0.4 ) ).r + texture2D( sun, vUv + px * vec2( - 1.1, - 0.4 ) ).r + texture2D( sun, vUv + px * vec2( - 0.4, 1.1 ) ).r + texture2D( sun, vUv + px * vec2( 0.4, - 1.1 ) ).r ) * 0.16;
        float f = 0.0;
        for ( int i = 0; i < 8; i ++ ) f += textureLod( foot, vUv + px * vec2( cos( float( i ) * 0.785 ), sin( float( i ) * 0.785 ) ) * SPREAD, 2.0 ).r / 8.0;
        #ifdef CLOSE
        float n = 0.0;
        for ( int i = 0; i < 8; i ++ ) n += textureLod( foot, vUv + px * vec2( cos( float( i ) * 0.785 + 0.4 ), sin( float( i ) * 0.785 + 0.4 ) ) * CLOSE, 1.0 ).r / 8.0;
        f = f * 0.55 + n * 0.45;
        #endif
        vec2 e = min( vUv, 1.0 - vUv ) / px;
        float inside = step( 2.0, min( e.x, e.y ) );
        gl_FragColor = vec4( mix( 1.0, s, inside ), mix( 1.0, LEAST + ( 1.0 - LEAST ) * f, inside ), 1.0, 1.0 );
      }`.replace(/LEAST/g, this.real ? '0.22' : '0.4').replace('SPREAD', (small ? 3 : 6).toFixed(1));
    const uniforms = { sun: { value: sun.texture }, foot: { value: foot.texture }, px: { value: new THREE.Vector2(1 / w, 1 / h) } };
    this.map ??= target(w, h, { format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: small ? 4 : 8 });
    this.#pass(this.map, (this.real ? `#define CLOSE ${(small ? 1.6 : 2.4).toFixed(1)}\n` : '') + both, uniforms);

    // and a small one to read here
    const [sw, sh] = [1024, Math.round((1024 * h) / w)];
    const little = target(sw, sh);
    this.#pass(little, 'uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = vec4( texture2D( map, vUv ).rg, 0.0, 1.0 ); }', { map: { value: this.map.texture } });
    const px = new Uint8Array(sw * sh * 4);
    renderer.readRenderTargetPixels(little, 0, 0, sw, sh, px);
    const seen = new Uint8Array(sw * sh);
    for (let i = 0; i < seen.length; i++) seen[i] = px[i * 4];
    this.seen = { w: sw, h: sh, d: seen };

    for (const t of [sun, foot, little]) t.dispose();
    this.low?.dispose();
    this.low = lie;
    air.airLow.value = lie.texture;
    renderer.setRenderTarget(before.target);
    renderer.autoClear = before.auto;
    renderer.shadowMap.autoUpdate = before.shadows;
    renderer.setClearColor(before.colour, before.alpha);
    air.airMap.value = this.map.texture;
    air.airBox.value.copy(box);
  }

  // is this place inside the map?
  has(x, z) {
    const { box } = this;
    const [u, v] = [(x - box.x) * box.z, (z - box.y) * box.w];
    return u > 0.004 && v > 0.004 && u < 0.996 && v < 0.996;
  }

  // how much sun there is, 0..1
  at(x, z) {
    if (!this.seen || !this.has(x, z)) return 1;
    const { w, h, d } = this.seen;
    const u = (x - this.box.x) * this.box.z * w - 0.5;
    const v = (z - this.box.y) * this.box.w * h - 0.5;
    const [i, j] = [Math.max(0, Math.min(w - 2, Math.floor(u))), Math.max(0, Math.min(h - 2, Math.floor(v)))];
    const [f, g] = [u - i, v - j];
    const k = j * w + i;
    return ((d[k] * (1 - f) + d[k + 1] * f) * (1 - g) + (d[k + w] * (1 - f) + d[k + w + 1] * f) * g) / 255;
  }
}
