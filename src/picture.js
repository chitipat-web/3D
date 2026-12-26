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

// Laid over the canvas. With as many pixels as the screen, each is taken as it
// is. With fewer, twelve around it make a pixel: which way an edge runs there is
// looked up first, and along the edge more is taken than across it, so that lines
// stay clean and crisp (after EASU in AMD's FidelityFX Super Resolution 1, MIT licence).
// Then what differs from its neighbours is lifted, never beyond them.
const SHOW = `
uniform sampler2D map;
uniform sampler2D glow;
uniform vec2 px;
uniform vec2 part;
uniform vec2 last;
uniform float crisp;
uniform float shine;
uniform bool same;
varying vec2 vUv;
vec3 at( int x, int y ) { return texelFetch( map, ivec2( x, y ), 0 ).rgb; }
float grey( vec3 c ) { return c.g + 0.5 * ( c.r + c.b ); }
// which way an edge runs at one of the four middle pixels, and how plain it is
void look( inout vec3 edge, float w, float up, float le, float mid, float ri, float lo ) {
  vec2 d = vec2( ri - le, lo - up );
  vec2 most = max( max( abs( vec2( ri, lo ) - mid ), abs( mid - vec2( le, up ) ) ), 1e-4 );
  vec2 l = min( abs( d ) / most, 1.0 );
  edge += vec3( d, dot( l, l ) ) * w;
}
// far: the square of how far it is, along the edge and across it
void take( inout vec4 sum, float far, float lob, float most, vec3 c ) {
  float d = min( far, most );
  float b = 0.4 * d - 1.0, a = lob * d - 1.0;
  sum += vec4( c, 1.0 ) * ( ( 1.5625 * b * b - 0.5625 ) * a * a );
}
void main() {
  ivec2 end = ivec2( last / px );
  vec2 pos = vUv * part / px - 0.5;
  vec3 col, low, high, near;
  if ( same ) {
    ivec2 at0 = ivec2( pos + 0.5 ), m = max( at0 - 1, 0 ), q = min( at0 + 1, end );
    col = at( at0.x, at0.y );
    vec3 n = at( at0.x, q.y ), s = at( at0.x, m.y ), w = at( m.x, at0.y ), o = at( q.x, at0.y );
    low = min( col, min( min( n, s ), min( w, o ) ) );
    high = max( col, max( max( n, s ), max( w, o ) ) );
    near = n + s + w + o;
  } else {
    vec2 f0 = floor( pos );
    vec2 p = pos - f0;
    ivec2 at0 = ivec2( f0 );
    ivec4 x = clamp( at0.x + ivec4( -1, 0, 1, 2 ), 0, end.x ), y = clamp( at0.y + ivec4( -1, 0, 1, 2 ), 0, end.y );
    vec3 b = at( x.y, y.x ), c = at( x.z, y.x ), e = at( x.x, y.y ), f = at( x.y, y.y ), g = at( x.z, y.y ), h = at( x.w, y.y );
    vec3 i = at( x.x, y.z ), j = at( x.y, y.z ), k = at( x.z, y.z ), l = at( x.w, y.z ), n = at( x.y, y.w ), m = at( x.z, y.w );
    low = min( min( f, g ), min( j, k ) );
    high = max( max( f, g ), max( j, k ) );
    vec3 wide = high - low;
    if ( max( wide.r, max( wide.g, wide.b ) ) < 0.006 ) col = mix( mix( f, g, p.x ), mix( j, k, p.x ), p.y ); // nothing to be seen there: one step of the screen's 255
    else {
      float F = grey( f ), G = grey( g ), J = grey( j ), K = grey( k );
      vec3 edge = vec3( 0.0 );
      look( edge, ( 1.0 - p.x ) * ( 1.0 - p.y ), grey( b ), grey( e ), F, G, J );
      look( edge, p.x * ( 1.0 - p.y ), grey( c ), F, G, grey( h ), K );
      look( edge, ( 1.0 - p.x ) * p.y, F, grey( i ), J, K, grey( n ) );
      look( edge, p.x * p.y, G, J, K, grey( l ), grey( m ) );
      float d2 = dot( edge.xy, edge.xy );
      vec2 way = d2 < 3e-5 ? vec2( 1.0, 0.0 ) : edge.xy / sqrt( d2 );
      float plain = 0.25 * edge.z * edge.z;
      vec2 len = vec2( 1.0 + ( 1.0 / max( abs( way.x ), abs( way.y ) ) - 1.0 ) * plain, 1.0 - 0.5 * plain );
      float lob = 0.5 - 0.29 * plain, most = 1.0 / lob;
      // ( dot( off, way ) * len.x )^2 + ( dot( off, across ) * len.y )^2 for all of them
      vec2 s = way * way, t = len * len;
      vec4 X = vec4( -1.0, 0.0, 1.0, 2.0 ) - p.x, Y = vec4( -1.0, 0.0, 1.0, 2.0 ) - p.y;
      vec4 XX = X * X * ( s.x * t.x + s.y * t.y ), YY = Y * Y * ( s.y * t.x + s.x * t.y );
      Y *= 2.0 * way.x * way.y * ( t.x - t.y );
      vec4 sum = vec4( 0.0 );
      take( sum, XX.y + YY.x + X.y * Y.x, lob, most, b );
      take( sum, XX.z + YY.x + X.z * Y.x, lob, most, c );
      take( sum, XX.x + YY.y + X.x * Y.y, lob, most, e );
      take( sum, XX.y + YY.y + X.y * Y.y, lob, most, f );
      take( sum, XX.z + YY.y + X.z * Y.y, lob, most, g );
      take( sum, XX.w + YY.y + X.w * Y.y, lob, most, h );
      take( sum, XX.x + YY.z + X.x * Y.z, lob, most, i );
      take( sum, XX.y + YY.z + X.y * Y.z, lob, most, j );
      take( sum, XX.z + YY.z + X.z * Y.z, lob, most, k );
      take( sum, XX.w + YY.z + X.w * Y.z, lob, most, l );
      take( sum, XX.y + YY.w + X.y * Y.w, lob, most, n );
      take( sum, XX.z + YY.w + X.z * Y.w, lob, most, m );
      col = clamp( sum.rgb / sum.a, low, high );
    }
    near = mix( b, n, p.y ) + mix( c, m, p.y ) + mix( e, h, p.x ) + mix( i, l, p.x );
  }
  // less where it is close to black or white already, so that nothing rings
  vec3 room = sqrt( clamp( min( low, 1.0 - high ) / max( high, 0.004 ), 0.0, 1.0 ) );
  vec3 k = -room * crisp * 0.2;
  col = clamp( ( near * k + col ) / ( 1.0 + 4.0 * k ), low, high );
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
    this.slim = false; // no more of them than the picture: the canvas was handed over, and is copied each time (beat.js)
    this.late = false;
    this.box = [4, 4, 1];
    this.edges = 4; // samples a pixel, for smooth edges
    this.crisp = 0.5;
    this.glow = false;
    this.own = [4, 4]; // the canvas, in pixels
    // Two pictures in one canvas, one above the other, that the iPhone app shows
    // in turn (beat.js). own is then the size of one of them.
    this.pair = false;
    this.low = null; // which of them is drawn: the lower one, the upper (false), or both alike
    this.box4 = new THREE.Vector4();
    const at = { px: { value: new THREE.Vector2() }, part: { value: new THREE.Vector2(1, 1) }, last: { value: new THREE.Vector2(1, 1) } };
    this.last = pass(SHOW, { map: { value: null }, glow: { value: null }, crisp: { value: 0 }, shine: { value: 0 }, same: { value: true }, ...at });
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
    const part = this.slim ? Math.min(1, s) : s < 0.46 ? 0.6 : s > 0.58 ? 1 : this.part;
    this.k = s / part;
    if (part === this.part) return;
    this.part = part;
    this.late = this.sized; // with the next picture: a canvas is empty once its size has changed
  }

  // w, h: CSS pixels; ratio: the screen's own to each of them
  size(w, h, ratio) {
    this.box = [w, h, ratio];
    this.late = false;
    ratio *= this.part;
    const own = [Math.max(1, Math.floor(w * ratio)), Math.max(1, Math.floor(h * ratio))];
    if (own[0] === this.own[0] && own[1] === this.own[1] && this.sized && this.paired === this.pair) return;
    this.sized = true;
    this.paired = this.pair;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, this.pair ? (own[1] * 2 + 0.01) / ratio : h, false);
    this.renderer.domElement.style?.setProperty('height', this.pair ? '200%' : '100%');
    this.own = own;
    this.room = 0;
    this.halos.forEach((t) => t.dispose());
    this.halos = [];
  }

  // pixels of the picture at the present share
  get pixels() {
    if (this.late) this.size(...this.box);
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
      if (t.samples) dropDepth(this.renderer, t); // with one sample it is the only one there is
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
    u.crisp.value = this.slim && this.part < 1 ? Math.min(1, this.crisp * 2) : this.crisp; // the browser enlarges it softly
    u.same.value = w === this.own[0] && h === this.own[1];
    u.shine.value = 0;
    if (this.glow) {
      u.glow.value = this.#halo(texture);
      u.shine.value = this.glow;
    }
    renderer.setRenderTarget(null);
    if (this.pair) {
      for (const low of this.low === null ? [false, true] : [this.low]) {
        this.#lay(low);
        last.render(renderer);
      }
      renderer.state.setScissorTest(false);
    } else last.render(renderer);
    renderer.shadowMap.autoUpdate = autoUpdate;
  }

  // draw only the upper or the lower half of the canvas from now on
  #lay(low) {
    const { state } = this.renderer;
    const [w, h] = this.own;
    this.box4.set(0, low ? 0 : h, w, h);
    state.viewport(this.box4);
    state.scissor(this.box4);
    state.setScissorTest(true);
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
