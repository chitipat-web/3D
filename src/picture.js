// What goes to the screen. The canvas always has the screen's own pixels; the
// picture is drawn into a store of its own, with as many pixels as there is time
// for, and laid over the canvas by a last pass that keeps fine lines crisp. So
// the sharpness can change from one frame to the next without anything being
// made anew: a canvas that changes its size makes a phone stumble.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { dropDepth } from './scrap.js';

const vertexShader = 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4( position.xy, 0.0, 1.0 );\n}';
const pass = (fragmentShader, uniforms, more = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more }));
const store = (w, h, more = {}) => {
  const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, resolveDepthBuffer: false, resolveStencilBuffer: false, ...more });
  t.texture.internalFormat = 'RGBA8'; // the colours are written ready for the screen
  t.texture.generateMipmaps = false;
  return t;
};

// Laid over the canvas: the four nearest rows and columns make a pixel, so that
// it stays crisp when there are fewer of them than on the screen; then what
// differs from its neighbours is lifted, never beyond them.
const SHOW = `
uniform sampler2D map;
uniform sampler2D glow;
uniform vec2 px;
uniform vec2 part;
uniform vec2 last;
uniform float crisp;
uniform float shine;
varying vec2 vUv;
vec3 at( vec2 p ) { return textureLod( map, clamp( p, 0.5 * px, last ), 0.0 ).rgb; }
void main() {
  vec2 uv = vUv * part;
  vec2 pos = uv / px;
  vec2 mid = floor( pos - 0.5 ) + 0.5;
  vec2 f = pos - mid;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) );
  vec2 w1 = 1.0 + f * f * ( -2.5 + 1.5 * f );
  vec2 w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) );
  vec2 w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2;
  vec2 p0 = ( mid - 1.0 ) * px;
  vec2 p12 = ( mid + w2 / w12 ) * px;
  vec2 p3 = ( mid + 2.0 ) * px;
  float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
  vec3 col = ( at( vec2( p12.x, p0.y ) ) * a + at( vec2( p0.x, p12.y ) ) * b + at( p12 ) * c + at( vec2( p3.x, p12.y ) ) * d + at( vec2( p12.x, p3.y ) ) * e ) / ( a + b + c + d + e );
  vec3 n = at( uv + vec2( 0.0, px.y ) ), s = at( uv - vec2( 0.0, px.y ) ), w = at( uv - vec2( px.x, 0.0 ) ), o = at( uv + vec2( px.x, 0.0 ) );
  vec3 low = min( col, min( min( n, s ), min( w, o ) ) );
  vec3 high = max( col, max( max( n, s ), max( w, o ) ) );
  // less where it is close to black or white already, so that nothing rings
  vec3 room = sqrt( clamp( min( low, 1.0 - high ) / max( high, 0.004 ), 0.0, 1.0 ) );
  vec3 k = -room * crisp * 0.2;
  col = clamp( ( ( n + s + w + o ) * k + col ) / ( 1.0 + 4.0 * k ), low, high );
  if ( shine > 0.0 ) col += textureLod( glow, vUv, 0.0 ).rgb * shine * ( 1.0 - 0.6 * col );
  gl_FragColor = vec4( col, 1.0 );
}`;
// what is as bright as the screen can show, a quarter of the size
const BRIGHT = `
uniform sampler2D map;
uniform vec2 px;
uniform vec2 part;
uniform vec2 last;
varying vec2 vUv;
vec3 at( vec2 p ) { vec3 c = textureLod( map, min( p, last ), 0.0 ).rgb; return c * smoothstep( 0.9, 1.0, max( c.r, max( c.g, c.b ) ) ); }
void main() {
  vec2 uv = vUv * part;
  gl_FragColor = vec4( ( at( uv + px * vec2( -1.0, -1.0 ) ) + at( uv + px * vec2( 1.0, -1.0 ) ) + at( uv + px * vec2( -1.0, 1.0 ) ) + at( uv + px ) ) * 0.25, 1.0 );
}`;
const DOWN = `
uniform sampler2D map;
uniform vec2 px;
varying vec2 vUv;
void main() {
  vec3 c = textureLod( map, vUv, 0.0 ).rgb * 4.0;
  c += textureLod( map, vUv + px, 0.0 ).rgb + textureLod( map, vUv - px, 0.0 ).rgb + textureLod( map, vUv + vec2( px.x, -px.y ), 0.0 ).rgb + textureLod( map, vUv + vec2( -px.x, px.y ), 0.0 ).rgb;
  gl_FragColor = vec4( c / 8.0, 1.0 );
}`;
const UP = `
uniform sampler2D map;
uniform vec2 px;
uniform float much;
varying vec2 vUv;
void main() {
  vec3 c = ( textureLod( map, vUv + px * vec2( 0.5, 0.5 ), 0.0 ).rgb + textureLod( map, vUv + px * vec2( -0.5, 0.5 ), 0.0 ).rgb + textureLod( map, vUv + px * vec2( 0.5, -0.5 ), 0.0 ).rgb + textureLod( map, vUv - px * 0.5, 0.0 ).rgb ) * 2.0;
  c += textureLod( map, vUv + vec2( px.x, 0.0 ), 0.0 ).rgb + textureLod( map, vUv - vec2( px.x, 0.0 ), 0.0 ).rgb + textureLod( map, vUv + vec2( 0.0, px.y ), 0.0 ).rgb + textureLod( map, vUv - vec2( 0.0, px.y ), 0.0 ).rgb;
  gl_FragColor = vec4( c / 12.0 * much, 1.0 );
}`;

export class Picture {
  constructor(renderer) {
    this.renderer = renderer;
    this.k = 1; // share of the canvas's pixels, along an edge
    this.part = 1; // share of the screen's own pixels that the canvas has
    this.box = [4, 4, 1];
    this.edges = 4; // samples a pixel, for smooth edges
    this.crisp = 0.5;
    this.glow = false;
    this.own = [4, 4]; // the canvas, in pixels
    const at = { px: { value: new THREE.Vector2() }, part: { value: new THREE.Vector2(1, 1) }, last: { value: new THREE.Vector2(1, 1) } };
    this.last = pass(SHOW, { map: { value: null }, glow: { value: null }, crisp: { value: 0 }, shine: { value: 0 }, ...at });
    this.bright = pass(BRIGHT, { map: { value: null }, ...at });
    this.down = pass(DOWN, { map: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = pass(UP, { map: { value: null }, px: { value: new THREE.Vector2() }, much: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.at = at;
    this.halos = [];
    // Once the samples of the ride's picture are put together, neither they nor how
    // far away they were is of use. A phone draws in small tiles, and unless it is
    // told so, writes all of that out to memory: far more than the picture itself.
    const gl = renderer.getContext();
    const { blitFramebuffer } = gl;
    this.thrift = false;
    gl.blitFramebuffer = (...a) => {
      if (this.thrift) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      blitFramebuffer.apply(gl, a);
      if (this.thrift) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    };
  }

  // The store that scenes are drawn into. Shaders see it as the screen itself:
  // the same programs, with the same curve of light and colours, serve both.
  get target() {
    if (this.sheet && this.sheet.samples !== this.edges) this.#drop();
    if (!this.sheet) {
      this.sheet = store(4, 4, { depthBuffer: true, samples: this.edges, colorSpace: THREE.SRGBColorSpace });
      this.sheet.isXRRenderTarget = true;
      this.room = 0;
    }
    return this.sheet;
  }

  // a flat one, for a picture that other passes have made
  get flat() {
    return (this.plain ??= store(4, 4));
  }

  #drop() {
    this.sheet?.dispose();
    this.sheet = null;
  }

  // How sharp: the share of the screen's own pixels, along an edge. Below half
  // of them the canvas has fewer as well, for a card that has trouble with the
  // last pass alone.
  get share() {
    return this.k * this.part;
  }

  set share(s) {
    const part = s < 0.46 ? 0.6 : s > 0.58 ? 1 : this.part;
    this.k = s / part;
    if (part === this.part) return;
    this.part = part;
    if (this.sized) this.size(...this.box);
  }

  // w, h: CSS pixels; ratio: the screen's own to each of them
  size(w, h, ratio) {
    this.box = [w, h, ratio];
    ratio *= this.part;
    const own = [Math.max(1, Math.floor(w * ratio)), Math.max(1, Math.floor(h * ratio))];
    if (own[0] === this.own[0] && own[1] === this.own[1] && this.sized) return;
    this.sized = true;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.own = own;
    this.room = 0;
    this.halos.forEach((t) => t.dispose());
    this.halos = [];
  }

  // pixels of the picture at the present share
  get pixels() {
    return this.own.map((n) => Math.max(1, Math.round(n * this.k)));
  }

  // Enough of a store for this share, and not far too much of one: only its
  // corner is used, which costs nothing to change.
  #fit() {
    const t = this.target;
    const { k } = this;
    if (!(k <= this.room && k > this.room * 0.66)) {
      this.room = this.room && k > this.room ? Math.min(Math.max(1, k), k * 1.12) : k;
      this.size0 = this.own.map((n) => Math.max(1, Math.ceil(n * this.room)));
      t.width = t.height = 0; // so that it is taken for another size, whatever part was in use
      t.setSize(...this.size0);
      dropDepth(this.renderer, t);
    }
    const [w, h] = this.pixels;
    t.viewport.set(0, 0, w, h);
    // the part to be put together from its samples
    [t.width, t.height] = [w, h];
    return [w, h];
  }

  draw(scene, camera) {
    const { renderer } = this;
    const [w, h] = this.#fit();
    this.before?.(scene, camera, [w, h]);
    renderer.setRenderTarget(this.sheet);
    this.thrift = true;
    try {
      renderer.render(scene, camera);
    } finally {
      this.thrift = false;
    }
    this.show(this.sheet.texture, w, h, ...this.size0);
  }

  // texture: the picture, in the first w × h of its W × H pixels
  show(texture, w, h, W = w, H = h) {
    const { renderer, at, last } = this;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    at.px.value.set(1 / W, 1 / H);
    at.part.value.set(w / W, h / H);
    at.last.value.set((w - 0.5) / W, (h - 0.5) / H);
    const u = last.material.uniforms;
    u.map.value = texture;
    u.crisp.value = this.crisp;
    u.shine.value = 0;
    if (this.glow) {
      u.glow.value = this.#halo(texture);
      u.shine.value = this.glow;
    }
    renderer.setRenderTarget(null);
    last.render(renderer);
    renderer.shadowMap.autoUpdate = autoUpdate;
  }

  // light that spreads from the brightest spots
  #halo(texture) {
    const { renderer, bright, down, up, halos } = this;
    const [w, h] = this.own;
    if (!halos.length) {
      const k = Math.min(1, 1400 / Math.max(w, h)) / 4;
      for (const n of [1, 2, 4, 8, 16]) halos.push(store(Math.max(2, Math.round((w * k) / n)), Math.max(2, Math.round((h * k) / n))));
    }
    const { autoClear } = renderer;
    bright.material.uniforms.map.value = texture;
    renderer.setRenderTarget(halos[0]);
    bright.render(renderer);
    for (let i = 1; i < halos.length; i++) {
      down.material.uniforms.map.value = halos[i - 1].texture;
      down.material.uniforms.px.value.set(1 / halos[i - 1].width, 1 / halos[i - 1].height);
      renderer.setRenderTarget(halos[i]);
      down.render(renderer);
    }
    renderer.autoClear = false;
    for (let i = halos.length - 1; i > 0; i--) {
      up.material.uniforms.map.value = halos[i].texture;
      up.material.uniforms.px.value.set(1 / halos[i].width, 1 / halos[i].height);
      up.material.uniforms.much.value = 0.62;
      renderer.setRenderTarget(halos[i - 1]);
      up.render(renderer);
    }
    renderer.autoClear = autoClear;
    return halos[0].texture;
  }
}
