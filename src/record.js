// For the trial of drawing without the browser: everything that the graphics
// chip is told during some seconds of a ride, written down as one file. The iPhone
// app draws the same pictures from it with Metal, so that the two ways can be
// compared on the same phone: same shapes, same shaders, same order.
//
// The file: the pictures themselves, one long tape of 32-bit words, see TAPE; a store
// of pieces, each beginning at a multiple of 16 bytes; the head that points into
// both, as JSON; the length of the head; "ZXM1". A phone ends a page that takes too
// much memory: so all of it leaves the page as soon as it is known, in small pieces.

// what is on the tape: a word that says what, then so many more
export const TAPE = {
  pass: 1, // target, colour in (0 as it was, 1 clear, 2 whatever), colour out (0 thrown away, 1 kept, 2 put together, 3 both), put together into, depth in, depth out, r, g, b, a, depth
  view: 2, // x, y, w, h
  cut: 3, // on, x, y, w, h
  pipe: 4, // which
  shape: 5, // which
  maps: 6, // which set of pictures
  value: 7, // program, first word, how many, words
  draw: 8, // corners or indices, first, how often
  bytes: 9, // buffer, first byte, how many words, words
  paint: 10, // picture, x, y, w, h, how many words, words
  mips: 11, // picture
  end: 0, // of a picture
};

const texts = new WeakMap(); // texture -> what is known of it
const places = new WeakMap(); // where a value goes -> [program, name]
const sources = new Set(); // what the card has got its shapes and pictures from

const BOUND = { 0xde1: 0x8069, 0x8513: 0x8514, 0x806f: 0x806a, 0x8c1a: 0x8c1d }; // 2D, cube, 3D, layers -> what is bound there
const kind = (target) => (target >= 0x8515 && target <= 0x851a ? 0x8513 : target);

// Before the first canvas is used: WebGL does not tell later how large a texture is.
export function watch() {
  const P = WebGL2RenderingContext.prototype;
  if (P.watched) return;
  P.watched = true;
  const after = (name, note) => {
    const f = P[name];
    P[name] = function (...a) {
      const r = f.apply(this, a);
      note(this, a, r);
      return r;
    };
  };
  const know = (gl, target, more) => {
    const t = gl.getParameter(BOUND[kind(target)]);
    if (t) texts.set(t, { ...texts.get(t), target: kind(target), ...more });
  };
  after('texStorage2D', (gl, [target, levels, format, w, h]) => know(gl, target, { levels, format, w, h, d: 1, made: false }));
  after('texStorage3D', (gl, [target, levels, format, w, h, d]) => know(gl, target, { levels, format, w, h, d, made: false }));
  after('texImage2D', (gl, [target, level, format, w, h, ...rest]) => {
    if (level) return;
    const source = rest.length === 1 ? rest[0] : null; // a picture instead of numbers
    know(gl, target, { levels: 1, format, w: source ? source.width : w, h: source ? source.height : h, d: 1, made: false });
  });
  after('texImage3D', (gl, [target, level, format, w, h, d]) => level || know(gl, target, { levels: 1, format, w, h, d, made: false }));
  after('generateMipmap', (gl, [target]) => {
    const t = texts.get(gl.getParameter(BOUND[kind(target)]));
    if (t) Object.assign(t, { made: true, levels: Math.floor(Math.log2(Math.max(t.w, t.h))) + 1 });
  });
  after('getUniformLocation', (gl, [program, name], at) => at && places.set(at, [program, name]));
  const from = (what) => {
    const big = what?.buffer ?? what;
    if (big instanceof HTMLCanvasElement || big instanceof ImageBitmap || (big instanceof ArrayBuffer && big.byteLength > 20000)) sources.add(big);
  };
  after('bufferData', (gl, a) => from(a[1]));
  for (const k of ['texImage2D', 'texSubImage2D', 'texSubImage3D']) after(k, (gl, a) => from(a.findLast((x) => typeof x === 'object')));
}

// The game is over: the card has all of it, and the page needs the room.
export function letGo() {
  for (const s of sources) {
    if (s instanceof HTMLCanvasElement) s.width = s.height = 0;
    else if (s instanceof ImageBitmap) s.close();
    else if (s.transfer) s.transfer(0);
    else structuredClone(s, { transfer: [s] });
  }
  sources.clear();
}

// Which shaders: the same text always has the same name, whatever the material is called.
export function nameOf(text) {
  text = text.replace(/^#define SHADER_NAME .*$/gm, '');
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

// of a value: how many numbers, in how many columns, and whether they are whole ones
const TYPES = {
  0x1406: ['f', 1], 0x8b50: ['f', 2], 0x8b51: ['f', 3], 0x8b52: ['f', 4],
  0x1404: ['i', 1], 0x8b53: ['i', 2], 0x8b54: ['i', 3], 0x8b55: ['i', 4],
  0x1405: ['u', 1], 0x8dc6: ['u', 2], 0x8dc7: ['u', 3], 0x8dc8: ['u', 4],
  0x8b56: ['i', 1], 0x8b57: ['i', 2], 0x8b58: ['i', 3], 0x8b59: ['i', 4],
  0x8b5a: ['f', 2, 2], 0x8b5b: ['f', 3, 3], 0x8b5c: ['f', 4, 4],
};
const FORMATS = { 0x8058: 'rgba8', 0x8c43: 'srgb8', 0x881a: 'rgba16f', 0x8814: 'rgba32f', 0x8229: 'r8', 0x822b: 'rg8', 0x8051: 'rgb8', 0x8c3a: 'rg11b10f', 0x822d: 'r16f', 0x822f: 'rg16f', 0x822e: 'r32f', 0x8059: 'rgb10a2', 0x81a5: 'depth16', 0x81a6: 'depth24', 0x8cac: 'depth32f', 0x88f0: 'depth24s8', 0x8cad: 'depth32fs8', 0x1908: 'rgba8', 0x1907: 'rgb8' };
const SIZE = { rgba8: 4, srgb8: 4, rgb8: 4, r8: 1, rg8: 2, rgb10a2: 4, rgba32f: 16 }; // bytes a pixel, as they are written down; the others: half floats, 8
const words = (b) => new Uint32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
const SOME = 1 << 19; // numbers of a texture that are read at once

// library: { [nameOf(shaders)]: { block: bytes, values: [[name, first word, words from one of a list to the next, from one column to the next], …] } }, or nothing: to find out which shaders there are
export class Recorder {
  constructor(gl, library = null) {
    this.gl = gl;
    this.library = library;
    this.lack = new Map(); // shaders that the library has not got: name -> their text
    this.odd = new Map(); // what could not be written down -> how often
    this.store = []; // pieces of the file
    this.length = 0;
    this.head = { textures: [], buffers: [], programs: [], pipes: [], shapes: [], maps: [], targets: [], stores: [], frames: [] };
    this.known = new Map(); // of all of those
    this.tape = new Uint32Array(1 << 20);
    this.at = 0;
    this.gone = 0; // words that have left already
    this.floats = new Float32Array(this.tape.buffer);
    this.own = {}; // the gl functions as they were
    this.events = [];
  }

  #strange(what) {
    this.odd.set(what, (this.odd.get(what) ?? 0) + 1);
  }

  #keep(bytes) {
    const at = this.length;
    this.store.push(bytes);
    this.length += bytes.byteLength;
    const rest = -this.length & 15;
    if (rest) {
      this.store.push(new Uint8Array(rest));
      this.length += rest;
    }
    return [at, bytes.byteLength];
  }

  // the number of something in its list
  #no(list, key, make) {
    let of = this.known.get(list);
    if (!of) this.known.set(list, (of = new Map()));
    let n = of.get(key);
    if (n === undefined) {
      n = this.head[list].length;
      of.set(key, n);
      this.head[list].push(null);
      this.head[list][n] = make();
    }
    return n;
  }

  // ---- things
  #buffer(b) {
    return this.#no('buffers', b, () => {
      const { gl } = this;
      const was = gl.getParameter(0x8f36);
      this.own.bindBuffer(0x8f36, b);
      const size = gl.getBufferParameter(0x8f36, 0x8764);
      this.own.bindBuffer(0x8f36, was);
      return { size, at: -1, live: false, b };
    });
  }

  #corners(one) {
    const { gl } = this;
    const bind = this.own.bindBuffer ?? gl.bindBuffer.bind(gl);
    const was = gl.getParameter(0x8f36);
    bind(0x8f36, one.b);
    const all = new Uint8Array(one.size);
    gl.getBufferSubData(0x8f36, 0, all);
    bind(0x8f36, was);
    return all;
  }

  // Something changes on the way: what was in it before belongs to the file.
  #lives(one) {
    one.live = true;
    if (one.at < 0 && !one.drawn) one.at = this.#keep(one.b ? this.#corners(one) : this.#pixels(one))[0];
  }

  // What is in a texture: rows from the bottom up, as WebGL has them. All that is
  // given back is written over by the next one, if it is to go into the same box.
  #read(t, info, level, layer, x, y, w, h, box = null) {
    const { gl } = this;
    const own = this.own.bindFramebuffer ? this.own : { bindFramebuffer: gl.bindFramebuffer.bind(gl), bindBuffer: gl.bindBuffer.bind(gl) };
    const was = gl.getParameter(0x8caa);
    const pack = gl.getParameter(0x88ed);
    if (pack) own.bindBuffer(0x88eb, null);
    own.bindFramebuffer(0x8ca8, (this.eye ??= gl.createFramebuffer()));
    if (info.target === 0xde1) gl.framebufferTexture2D(0x8ca8, 0x8ce0, 0xde1, t, level);
    else if (info.target === 0x8513) gl.framebufferTexture2D(0x8ca8, 0x8ce0, 0x8515 + layer, t, level);
    else gl.framebufferTextureLayer(0x8ca8, 0x8ce0, t, level, layer);
    const name = FORMATS[info.format];
    const fine = !SIZE[name];
    const few = 4 / (SIZE[name] ?? 8); // some have less than four numbers
    let out = null;
    if (gl.checkFramebufferStatus(0x8ca8) !== 0x8cd5) this.#strange(`cannot read ${name ?? info.format}`);
    else {
      const n = w * h * 4;
      const Kind = name === 'rgba32f' ? Float32Array : fine ? Uint16Array : Uint8Array;
      gl.readPixels(x, y, w, h, 0x1908, name === 'rgba32f' ? 0x1406 : fine ? 0x140b : 0x1401, (out = box ? new Kind(box, 0, n) : new Kind(n)));
      out = new Uint8Array(out.buffer, 0, out.byteLength);
      if (few > 1) {
        const all = out;
        out = box ? all.subarray(0, n / few) : new Uint8Array(n / few); // each comes before what is still to be read
        if (few === 4) for (let i = 0; i < out.length; i++) out[i] = all[i * 4];
        else for (let i = 0, k = 0; i < n; i += 4) {
          out[k++] = all[i];
          out[k++] = all[i + 1];
        }
      }
    }
    gl.framebufferTexture2D(0x8ca8, 0x8ce0, 0xde1, null, 0);
    own.bindFramebuffer(0x8ca8, was);
    if (pack) own.bindBuffer(0x88eb, pack);
    return out;
  }

  #texture(t) {
    return this.#no('textures', t, () => {
      const info = texts.get(t);
      if (!info) {
        this.#strange('a texture nobody knows');
        return { format: 'rgba8', w: 1, h: 1, d: 1, kind: 0xde1, levels: 1, wrap: [0, 0, 0], min: 0, mag: 0, fine: 1, made: false, live: false, drawn: false, at: this.#keep(new Uint8Array(16))[0] };
      }
      const { gl } = this;
      const one = { kind: info.target, format: FORMATS[info.format] ?? info.format, w: info.w, h: info.h, d: info.target === 0x8513 ? 6 : info.d, levels: info.levels, made: info.made, live: false, drawn: false, at: -1 };
      const was = gl.getParameter(BOUND[info.target]);
      this.own.bindTexture(info.target, t);
      one.wrap = [0x2802, 0x2803, 0x8072].map((p) => gl.getTexParameter(info.target, p));
      [one.min, one.mag] = [0x2801, 0x2800].map((p) => gl.getTexParameter(info.target, p));
      one.fine = gl.getExtension('EXT_texture_filter_anisotropic') ? gl.getTexParameter(info.target, 0x84fe) : 1;
      this.own.bindTexture(info.target, was);
      one.t = t;
      return one;
    });
  }

  // all that is in it, some rows at a time: every size, unless the smaller ones are made from the first
  *#rows(one) {
    const info = texts.get(one.t);
    this.box ??= new ArrayBuffer(SOME * 4);
    for (let level = 0; level < (one.made ? 1 : one.levels); level++) {
      const [w, h] = [Math.max(1, one.w >> level), Math.max(1, one.h >> level)];
      const d = one.kind === 0x806f ? Math.max(1, one.d >> level) : one.d;
      const few = Math.max(1, Math.floor(SOME / 4 / w));
      const box = w * 16 > this.box.byteLength ? null : this.box;
      for (let layer = 0; layer < d; layer++) for (let y = 0; y < h; y += few) {
        const n = Math.min(few, h - y);
        yield this.#read(one.t, info, level, layer, 0, y, w, n, box) ?? new Uint8Array(w * n * (SIZE[one.format] ?? 8));
      }
    }
  }

  #pixels(one) {
    const parts = [...this.#copies(this.#rows(one))];
    const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    return all;
  }

  *#copies(rows) {
    for (const p of rows) yield p.slice();
  }

  #program(p) {
    return this.#no('programs', p, () => {
      const { gl } = this;
      const text = ['', ''];
      for (const s of gl.getAttachedShaders(p)) text[+(gl.getShaderParameter(s, 0x8b4f) === 0x8b30)] = gl.getShaderSource(s);
      const name = nameOf(text.join('\n//\n'));
      const known = this.library?.[name];
      if (!known) this.lack.set(name, text);
      const values = new Map(); // name -> [kind, numbers in a column, columns, [first word, to the next, to the next column]]
      const samplers = new Map(); // name -> unit
      const units = new Map(); // name -> kind of texture
      const first = [];
      for (let i = 0; i < gl.getProgramParameter(p, 0x8b86); i++) {
        const u = gl.getActiveUniform(p, i);
        const type = TYPES[u.type];
        const base = u.name.replace(/\[0\]$/, '');
        for (let k = 0; k < u.size; k++) {
          const full = u.size > 1 || u.name !== base ? `${base}[${k}]` : base;
          const now = gl.getUniform(p, gl.getUniformLocation(p, full));
          if (type) first.push([full, typeof now === 'object' ? now : [now]]);
          else {
            samplers.set(full, now);
            units.set(full, u.type);
          }
        }
        if (type) values.set(base, [type[0], type[1], type[2] ?? 1, null]);
      }
      for (const [n, ...where] of known?.values ?? []) if (values.has(n)) values.get(n)[3] = where;
      const inputs = [];
      for (let i = 0; i < gl.getProgramParameter(p, 0x8b89); i++) {
        const { name: called, type } = gl.getActiveAttrib(p, i);
        const at = gl.getAttribLocation(p, called);
        if (at >= 0) inputs.push([called, at, { 0x8b5a: 2, 0x8b5b: 3, 0x8b5c: 4 }[type] ?? 1]); // a matrix takes a place for each of its columns
      }
      const one = { name, inputs: Object.fromEntries(inputs.map(([called, ...where]) => [called, where])), block: known?.block ?? 0, start: 0 };
      Object.defineProperty(one, 'live', { value: { values, samplers, units, first } });
      return one;
    });
  }

  #layout(vao) {
    let one = this.vaos.get(vao);
    if (one && !one.changed) return one;
    const { gl } = this;
    const attrs = [];
    for (let i = 0; i < 16; i++) {
      if (!gl.getVertexAttrib(i, 0x8622)) continue;
      const g = (p) => gl.getVertexAttrib(i, p);
      attrs.push([i, this.#buffer(g(0x889f)), g(0x8623), g(0x8625), +g(0x886a), g(0x8624) || 0, gl.getVertexAttribOffset(i, 0x8645), g(0x88fe), +g(0x88fd)]);
    }
    const index = gl.getParameter(0x8895);
    one = { attrs, index: index ? this.#buffer(index) : -1, changed: false };
    this.vaos.set(vao, one);
    return one;
  }

  // ---- where it draws to
  #store(r) { // a renderbuffer
    return this.#no('stores', r, () => {
      const { gl } = this;
      const was = gl.getParameter(0x8ca7);
      gl.bindRenderbuffer(0x8d41, r);
      const [w, h, format, samples] = [0x8d42, 0x8d43, 0x8d44, 0x8cab].map((p) => gl.getRenderbufferParameter(0x8d41, p));
      gl.bindRenderbuffer(0x8d41, was);
      return { w, h, format: FORMATS[format] ?? format, samples };
    });
  }

  #target(f) {
    if (!f) return this.#no('targets', 'screen', () => ({ color: null, depth: null, screen: true, w: this.gl.drawingBufferWidth, h: this.gl.drawingBufferHeight, format: 'rgba8', samples: 0 }));
    const { gl } = this;
    const was = gl.getParameter(0x8ca6);
    this.own.bindFramebuffer(0x8ca9, f);
    const part = (at) => {
      const g = (p) => gl.getFramebufferAttachmentParameter(0x8ca9, at, p);
      const type = g(0x8cd0);
      if (!type) return null;
      if (type === 0x8d41) return [0, this.#store(g(0x8cd1)), 0, 0]; // a store
      const face = g(0x8cd3);
      return [1, this.#texture(g(0x8cd1)), g(0x8cd2), face ? face - 0x8515 : g(0x8cd4)]; // a texture: which, level, face
    };
    const color = part(0x8ce0);
    const depth = part(0x8d00);
    this.own.bindFramebuffer(0x8ca9, was);
    return this.#no('targets', JSON.stringify([color, depth]), () => {
      const of = (p) => p && this.head[p[0] ? 'textures' : 'stores'][p[1]];
      for (const p of [color, depth]) if (p?.[0]) {
        const one = of(p);
        if (one.at < 0 && one.used && !one.drawn) one.at = this.#keep(this.#pixels(one))[0]; // looked at before it is drawn anew
        one.drawn = true;
      }
      const a = of(color) ?? of(depth);
      const level = (color ?? depth)?.[2] ?? 0;
      return { color, depth, screen: false, w: Math.max(1, a.w >> level), h: Math.max(1, a.h >> level), format: of(color)?.format ?? null, samples: a.samples ?? 0 };
    });
  }

  // ---- a picture, as it is told
  start() {
    const { gl, own } = this;
    const get = (p) => gl.getParameter(p);
    const s = (this.state = {
      program: get(0x8b8d), vao: get(0x85b5), into: get(0x8ca6), from: get(0x8caa), unit: get(0x84e0) - 0x84c0,
      on: Object.fromEntries([0xbe2, 0xb71, 0xb44, 0x8037, 0x809e, 0xc11, 0xb90].map((k) => [k, gl.isEnabled(k)])),
      blend: [0x8009, 0x883d, 0x80c9, 0x80c8, 0x80cb, 0x80ca].map(get), depth: [get(0xb74), +get(0xb72)], mask: [...get(0xc23)].map(Number),
      side: get(0xb45), front: get(0xb46), push: [get(0x8038), get(0x2a00)], view: [...get(0xba2)], cut: [...get(0xc10)], clear: [...get(0xc22)], far: get(0xb73),
    });
    s.maps = [];
    for (let i = 0; i < 32; i++) {
      gl.activeTexture(0x84c0 + i);
      s.maps.push(new Map(Object.entries(BOUND).map(([target, p]) => [+target, get(p)])));
    }
    gl.activeTexture(0x84c0 + s.unit);
    this.vaos = new WeakMap();
    this.seen = new Set(); // programs whose first values are written down
    const mine = (name, note) => {
      const f = gl[name];
      const had = Object.hasOwn(gl, name);
      own[name] = f.bind(gl);
      this.undo.push(() => (had ? (gl[name] = f) : delete gl[name]));
      gl[name] = (...a) => {
        const before = note(a);
        const r = f.apply(gl, a);
        if (typeof before === 'function') before();
        return r;
      };
    };
    this.undo = [];
    mine('useProgram', ([p]) => void (s.program = p));
    mine('bindVertexArray', ([v]) => void (s.vao = v));
    mine('bindBuffer', ([target]) => void (target === 0x8893 && this.#stale()));
    for (const k of ['vertexAttribPointer', 'vertexAttribIPointer', 'enableVertexAttribArray', 'disableVertexAttribArray', 'vertexAttribDivisor']) mine(k, () => this.#stale());
    mine('bindFramebuffer', ([target, f]) => {
      if (target !== 0x8ca8) s.into = f;
      if (target !== 0x8ca9) s.from = f;
    });
    mine('activeTexture', ([u]) => void (s.unit = u - 0x84c0));
    mine('bindTexture', ([target, t]) => void s.maps[s.unit].set(target, t));
    mine('enable', ([k]) => void (s.on[k] = true));
    mine('disable', ([k]) => void (s.on[k] = false));
    mine('blendFunc', ([a, b]) => void s.blend.splice(2, 4, a, b, a, b));
    mine('blendFuncSeparate', (a) => void s.blend.splice(2, 4, ...a));
    mine('blendEquation', ([a]) => void s.blend.splice(0, 2, a, a));
    mine('blendEquationSeparate', (a) => void s.blend.splice(0, 2, ...a));
    mine('depthFunc', ([f]) => void (s.depth[0] = f));
    mine('depthMask', ([on]) => void (s.depth[1] = +on));
    mine('colorMask', (a) => void (s.mask = a.map(Number)));
    mine('cullFace', ([f]) => void (s.side = f));
    mine('frontFace', ([f]) => void (s.front = f));
    mine('polygonOffset', (a) => void (s.push = a));
    mine('viewport', (a) => void (s.view = a));
    mine('scissor', (a) => void (s.cut = a));
    mine('clearColor', (a) => void (s.clear = a));
    mine('clearDepth', ([d]) => void (s.far = d));
    mine('clear', ([mask]) => void this.events.push({ clear: mask, into: this.#target(s.into), color: [...s.clear], far: s.far, view: [...s.view], cut: s.on[0xc11] ? [...s.cut] : null }));
    mine('blitFramebuffer', (a) => {
      if (a[8] & 0x4000) this.events.push({ blit: a, from: this.#target(s.from), into: this.#target(s.into) });
    });
    mine('bufferSubData', ([target, first, data, from = 0, length = 0]) => {
      const b = this.#bound(target);
      const n = this.#buffer(b);
      this.#lives(this.head.buffers[n]);
      const size = data.BYTES_PER_ELEMENT ?? 1;
      const bytes = new Uint8Array(data.buffer ?? data, (data.byteOffset ?? 0) + from * size, length ? length * size : data.byteLength - from * size);
      this.events.push({ bytes: n, first, data: this.#whole(bytes) });
    });
    mine('bufferData', ([target, data]) => {
      const b = this.#bound(target);
      if (!this.known.get('buffers')?.has(b)) return; // it is new
      if (typeof data === 'number') return this.#strange('bufferData without data');
      const n = this.#buffer(b);
      const one = this.head.buffers[n];
      this.#lives(one);
      one.size = Math.max(one.size, data.byteLength);
      this.events.push({ bytes: n, first: 0, data: this.#whole(new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength)) });
    });
    mine('texSubImage2D', (a) => {
      const t = s.maps[s.unit].get(kind(a[0]));
      const n = this.#texture(t);
      this.#lives(this.head.textures[n]);
      if (a[0] !== 0xde1 || a[1]) return this.#strange('texSubImage2D elsewhere');
      const [, , x, y] = a;
      const [w, h] = a.length > 7 ? [a[4], a[5]] : [a[6].width, a[6].height];
      if (a[7] === 0x1406 && a[8] && FORMATS[texts.get(t).format] === 'rgba32f') {
        this.events.push({ paint: n, box: [x, y, w, h], data: words(Float32Array.from(a[8].subarray(a[9] ?? 0, (a[9] ?? 0) + w * h * 4))) });
        return;
      }
      return () => {
        const data = this.#read(t, texts.get(t), 0, 0, x, y, w, h);
        if (data) this.events.push({ paint: n, box: [x, y, w, h], data: words(data) });
      };
    });
    mine('texImage2D', (a) => void (a.at(-1) && this.#strange('texImage2D on the way')));
    mine('generateMipmap', ([target]) => {
      const n = this.#texture(s.maps[s.unit].get(target));
      this.events.push({ mips: n });
      const one = this.head.textures[n];
      one.levels = Math.floor(Math.log2(Math.max(one.w, one.h))) + 1;
      one.made = true;
    });
    for (const k of ['f', 'i', 'ui']) for (let n = 1; n <= 4; n++) {
      mine(`uniform${n}${k}`, ([at, ...v]) => this.#value(at, v));
      mine(`uniform${n}${k}v`, ([at, v, from = 0, length = 0]) => this.#value(at, from || length ? v.slice(from, from + (length || v.length)) : v));
    }
    for (const k of ['2', '3', '4']) mine(`uniformMatrix${k}fv`, ([at, turned, v]) => {
      if (turned) this.#strange('a matrix on its side');
      this.#value(at, v);
    });
    // the stretches of ride-lean.js: one command for the page, several for the card
    let several = false;
    mine('drawElements', ([mode, count, type, first]) => {
      several = false;
      return () => several || this.#draw(mode, count, type, first, 1);
    });
    mine('drawElementsInstanced', ([mode, count, type, first, times]) => void this.#draw(mode, count, type, first, times));
    mine('drawArrays', ([mode, first, count]) => void this.#draw(mode, count, 0, first, 1));
    mine('drawArraysInstanced', ([mode, first, count, times]) => void this.#draw(mode, count, 0, first, times));
    const many = gl.getExtension('WEBGL_multi_draw');
    if (many) {
      const each = (name, note) => {
        const f = many[name];
        many[name] = (...a) => {
          several = true;
          note(a);
          f.apply(many, a);
        };
        this.undo.push(() => delete many[name]);
      };
      each('multiDrawElementsWEBGL', ([mode, counts, c, type, starts, o, n]) => {
        for (let i = 0; i < n; i++) if (counts[c + i]) this.#draw(mode, counts[c + i], type, starts[o + i], 1);
      });
      each('multiDrawArraysWEBGL', ([mode, starts, o, counts, c, n]) => {
        for (let i = 0; i < n; i++) if (counts[c + i]) this.#draw(mode, counts[c + i], 0, starts[o + i], 1);
      });
    }
  }

  // what is on the screen
  look(x, y, w, h, into) {
    const { gl, own } = this;
    const was = gl.getParameter(0x8caa);
    own.bindFramebuffer(0x8ca8, null);
    gl.readPixels(x, y, w, h, 0x1908, 0x1401, into);
    own.bindFramebuffer(0x8ca8, was);
  }

  stop() {
    this.undo.reverse().forEach((f) => f());
    this.undo = [];
    this.own = {};
  }

  #stale() {
    const { vao } = this.state;
    return () => {
      const one = this.vaos.get(vao);
      if (one) one.changed = true;
    };
  }

  #bound(target) {
    return this.gl.getParameter(target === 0x8892 ? 0x8894 : target === 0x8893 ? 0x8895 : target === 0x8a11 ? 0x8a28 : target);
  }

  #whole(bytes) { // in words
    const out = new Uint8Array((bytes.length + 3) & ~3);
    out.set(bytes);
    return new Uint32Array(out.buffer);
  }

  #value(at, v) {
    const [p, name] = places.get(at) ?? [];
    if (!p) return void (at && this.#strange('a value for nobody'));
    // Its first values are asked for before any of them changes.
    const n = this.#program(p);
    const { samplers } = this.head.programs[n].live;
    this.#begin(n);
    if (samplers.has(name)) samplers.set(name, v[0]);
    else if (samplers.has(`${name}[0]`)) v.forEach((u, i) => samplers.set(`${name}[${i}]`, u));
    else this.events.push({ value: n, name, v: Array.from(v) });
  }

  #begin(n) {
    if (this.seen.has(n)) return;
    this.seen.add(n);
    const one = this.head.programs[n];
    if (!this.library?.[one.name]) return;
    const block = new Uint32Array(one.block >> 2);
    for (const [name, v] of one.live.first) for (const [at, w] of this.#words(one, name, v)) block.set(w, at);
    one.start = this.#keep(new Uint8Array(block.buffer))[0];
  }

  // where the numbers of a value go: [[first word, words], …]
  #words(program, name, v) {
    const m = /^(.*)\[(\d+)\]$/.exec(name);
    const one = program.live.values.get(name) ?? (m && program.live.values.get(m[1]));
    if (!one) {
      this.#strange(`no such value: ${name}`);
      return [];
    }
    const skip = program.live.values.has(name) ? 0 : +m[2];
    const [type, rows, columns, where] = one;
    const list = type === 'f' ? Float32Array.from(v) : Int32Array.from(v, Number);
    const w = new Uint32Array(list.buffer);
    const out = [];
    if (!where) return out; // no use is made of it
    const [first, next, column] = where;
    for (let i = 0; i * rows * columns < w.length; i++) for (let c = 0; c < columns; c++) {
      const from = (i * columns + c) * rows;
      out.push([first + (skip + i) * next + c * column, w.subarray(from, from + rows)]);
    }
    return out;
  }

  #draw(mode, count, type, first, times) {
    if (!count || !times) return;
    const s = this.state;
    const p = this.#program(s.program);
    this.#begin(p);
    const program = this.head.programs[p];
    const vao = this.#layout(s.vao);
    const into = this.#target(s.into);
    const target = this.head.targets[into];
    const attrs = vao.attrs.filter(([i]) => Object.values(program.inputs).some(([at, wide]) => i >= at && i < at + wide));
    const shape = this.#no('shapes', JSON.stringify([attrs, type ? vao.index : -1, type]), () => ({ attrs, index: type ? vao.index : -1, type }));
    const look = {
      program: p, mode, attrs: attrs.map(([i, , ...rest]) => [i, ...rest]), blend: s.on[0xbe2] ? [...s.blend] : null, mask: [...s.mask],
      depth: s.on[0xb71] ? [...s.depth] : null, side: s.on[0xb44] ? s.side : 0, front: s.front, push: s.on[0x8037] ? [...s.push] : null, cover: s.on[0x809e],
      format: target.format, samples: target.samples, deep: !target.screen && !!target.depth, screen: !!target.screen,
    };
    // the offsets are the shape's own
    look.attrs = attrs.map(([i, , size, t, norm, stride, , divisor, whole]) => [i, size, t, norm, stride, divisor, whole]);
    const pipe = this.#no('pipes', JSON.stringify(look), () => look);
    const maps = [];
    for (const [name, unit] of program.live.samplers) {
      const type = program.live.units.get(name);
      const t = s.maps[unit].get({ 0x8b5e: 0xde1, 0x8b60: 0x8513, 0x8b5f: 0x806f, 0x8dc1: 0x8c1a, 0x8b62: 0xde1 }[type] ?? 0xde1);
      const n = t ? this.#texture(t) : -1;
      if (n >= 0) this.head.textures[n].used = true;
      maps.push([name.replace(/\[0\]$/, ''), n]);
    }
    const set = this.#no('maps', JSON.stringify([p, maps]), () => ({ program: p, maps: Object.fromEntries(maps) }));
    this.events.push({ draw: [count, type ? first / (type === 0x1405 ? 4 : type === 0x1403 ? 2 : 1) : first, times], into, pipe, shape, set, view: [...s.view], cut: s.on[0xc11] ? [...s.cut] : null });
  }

  // ---- the end of a picture: in passes, as Metal wants them
  #put(...w) {
    if (this.at + w.length + 8 > this.tape.length) this.#more(w.length);
    for (const x of w) this.tape[this.at++] = x;
  }

  #more(n) {
    const wide = new Uint32Array(Math.max(this.tape.length * 2, this.at + n + 1024));
    wide.set(this.tape.subarray(0, this.at));
    this.tape = wide;
    this.floats = new Float32Array(wide.buffer);
  }

  #puts(list) {
    if (this.at + list.length + 8 > this.tape.length) this.#more(list.length);
    this.tape.set(list, this.at);
    this.at += list.length;
  }

  frame() {
    const { head } = this;
    const passes = [];
    let pass = null;
    const begin = (into) => {
      if (pass?.into !== into) passes.push((pass = { into, does: [], clear: null, far: null, put: -1, loads: true }));
    };
    let ahead = []; // before the next pass
    for (const e of this.events) {
      if (e.clear) {
        const t = head.targets[e.into];
        const all = !e.cut || (e.cut[0] <= 0 && e.cut[1] <= 0 && e.cut[2] >= t.w && e.cut[3] >= t.h);
        if (!all) this.#strange(`part of a target cleared: ${e.cut} of ${t.w}, ${t.h}`);
        if (pass?.into === e.into && pass.does.length) {
          if (!(e.clear & 0x4000)) this.#strange('depth cleared half way');
          pass = null;
        }
        begin(e.into);
        if (e.clear & 0x4000) pass.clear = e.color;
        if (e.clear & 0x100) pass.far = e.far;
        pass.ahead = [...(pass.ahead ?? []), ...ahead];
        ahead = [];
      } else if (e.draw) {
        begin(e.into);
        pass.ahead = [...(pass.ahead ?? []), ...ahead];
        ahead = [];
        pass.does.push(e);
      } else if (e.blit) {
        const from = passes.findLast((p) => p.into === e.from);
        const to = head.targets[e.into];
        if (from && head.targets[e.from].samples && to.color?.[0]) from.put = e.into;
        else this.#strange('a copy that is no putting together');
        pass = null;
      } else if (e.value !== undefined || e.bytes !== undefined) {
        // In the middle of a pass as well: the card gets another copy of it.
        if (pass) pass.does.push(e);
        else ahead.push(e);
      } else {
        ahead.push(e); // pictures: only between passes
        if (e.mips !== undefined) pass = null;
      }
    }
    for (const [i, p] of passes.entries()) {
      const t = head.targets[p.into];
      const next = passes.slice(i + 1).find((q) => q.into === p.into);
      const again = next && !next.clear;
      const out = p.put >= 0 ? (again ? 3 : 2) : t.samples && !again ? 0 : 1;
      for (const e of p.ahead ?? []) this.#event(e);
      const color = p.clear ?? [0, 0, 0, 0];
      this.#put(TAPE.pass, p.into, p.clear ? 1 : t.screen ? 2 : 0, out, p.put >= 0 ? p.put : 0xffffffff, p.far === null ? (i && passes.slice(0, i).some((q) => q.into === p.into) ? 0 : 2) : 1, next && next.far === null ? 1 : 0);
      for (const f of [...color, p.far ?? 1]) {
        this.#put(0);
        this.floats[this.at - 1] = f;
      }
      this.now = {};
      for (const e of p.does) this.#event(e);
    }
    for (const e of ahead) this.#event(e);
    this.#put(TAPE.end);
    head.frames.push(this.gone + this.at);
    this.events = [];
  }

  // What is on the tape by now, to be sent off before the next picture.
  taken() {
    const some = new Uint8Array(this.tape.buffer, 0, this.at * 4);
    this.gone += this.at;
    this.at = 0;
    return some;
  }

  #event(e) {
    if (e.value !== undefined) {
      for (const [first, w] of this.#words(this.head.programs[e.value], e.name, e.v)) this.#put(TAPE.value, e.value, first, w.length, ...w);
    } else if (e.bytes !== undefined) {
      this.#put(TAPE.bytes, e.bytes, e.first, e.data.length);
      this.#puts(e.data);
    } else if (e.paint !== undefined) {
      this.#put(TAPE.paint, e.paint, ...e.box, e.data.length);
      this.#puts(e.data);
    } else if (e.mips !== undefined) this.#put(TAPE.mips, e.mips);
    else {
      const { now } = this;
      const changed = (k, v) => now[k] !== `${v}` && ((now[k] = `${v}`), true);
      const t = this.head.targets[e.into];
      if (changed('view', e.view)) this.#put(TAPE.view, ...e.view.map((x) => x >>> 0));
      const cut = e.cut ?? [0, 0, t.w, t.h];
      if (changed('cut', cut)) this.#put(TAPE.cut, ...cut.map((x) => x >>> 0));
      if (changed('pipe', e.pipe)) this.#put(TAPE.pipe, e.pipe);
      if (changed('shape', e.shape)) this.#put(TAPE.shape, e.shape);
      if (changed('set', e.set)) this.#put(TAPE.maps, e.set);
      this.#put(TAPE.draw, ...e.draw);
    }
  }

  // The rest of the file, once all of the tape is gone: what never changed is only
  // read now. Each piece has to be used before the next is asked for. how(share): how far it is
  // shot: { frame, pixels } one of the pictures as it was on the screen here
  async *file(more = {}, shot = null, how = () => {}) {
    const { head } = this;
    if (this.at) throw new Error('some of the tape is still here');
    this.tape = this.floats = null;
    const rest = [...head.buffers, ...head.textures].filter((one) => one.at < 0 && !one.drawn);
    const give = function* (list) {
      yield* list.splice(0);
    };
    // the store begins behind the tape
    const long = this.gone * 4;
    const pad = -long & 15;
    yield new Uint8Array(pad);
    for (const one of [...head.buffers, ...head.textures]) if (one.at >= 0) one.at += long + pad;
    for (const one of head.programs) one.start += long + pad;
    this.length += long + pad;
    yield* give(this.store);
    for (const [i, one] of rest.entries()) {
      if (one.b) one.at = this.#keep(this.#corners(one))[0];
      else {
        one.at = this.length;
        for (const p of this.#rows(one)) {
          this.length += p.length;
          yield p;
        }
        this.#keep(new Uint8Array(-this.length & 15));
      }
      yield* give(this.store);
      how((i + 1) / rest.length);
    }
    if (this.eye) this.gl.deleteFramebuffer(this.eye);
    this.eye = this.box = null;
    const at2 = shot ? this.#keep(shot.pixels)[0] : -1;
    yield* give(this.store);
    const plain = ({ t, b, used, ...one }) => one;
    const text = new TextEncoder().encode(JSON.stringify({ ...head, ...more, buffers: head.buffers.map(plain), textures: head.textures.map(plain), tape: [0, this.gone], shot: shot ? [shot.frame, at2] : null }));
    yield text;
    const end = new Uint8Array(8);
    new DataView(end.buffer).setUint32(0, text.length, true);
    end.set([0x5a, 0x58, 0x4d, 0x31], 4);
    yield end;
  }
}
