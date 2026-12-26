// The phone apps draw the game by themselves. three.js does not know: it talks to a
// graphics card as ever, only that this here stands in for WebGL. What it is told
// goes onto a tape, and the tape to the app for every picture: the iPhone's draws with
// Metal (app/ios/ZX6R/FarPlayer.swift), Android's with OpenGL (FarPlayer.java in
// app/android). Nothing is drawn in the page, and nothing asked back, but for the few
// pictures that the game wants to look at itself (readPixels).
//
// The tape: 32-bit words. Each thing said begins with one that holds what it is (the
// lowest 8 bits) and how many words follow. Everything has a number, given here and
// never used twice; the app first hears of it when it is needed. What has to be there
// before the drawing begins (from 20 on, and pictures that nothing has looked at yet)
// is on a tape of its own, which comes first.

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

// What two shaders may differ in and still look much the same: [the name of all
// of its kind, which of these it has].
const SMALL = /^#define (SHADER_TYPE \w+|USE_FOG|OPAQUE|DOUBLE_SIDED|FLIP_SIDED|USE_SHADOWMAP|SHADOWMAP_TYPE_\w+)[ \t]*\n/gm;
export function kindOf(text) {
  const has = new Set();
  const rest = text.replace(SMALL, (_, what) => (has.add(what), ''));
  return [nameOf(rest), [...has].sort()];
}

export const SAY = {
  end: 0, // of a picture: its number, and in two words (a double) when it should be seen, in ms by the app's clock; 0: at once
  pass: 1, // target, colour in (0 as it was, 1 clear, 2 whatever), colour out (0 thrown away, 1 kept, 2 put together, 3 both), put together into, depth in, depth out (0, 1), r, g, b, a, depth
  view: 2, // x, y, w, h
  cut: 3, // x, y, w, h
  pipe: 4, // which
  shape: 5, // which
  maps: 6, // the pictures that the shader looks at, in the order of "program"
  value: 7, // program * 65536 + first word, words
  draw: 8, // corners or indices, first, how often
  bytes: 9, // buffer, first byte, how many, words
  paint: 10, // picture, level, layer, x, y, w, h, words: rows without gaps
  mips: 11, // picture
  wipe: 12, // 1 colour + 2 depth, r, g, b, a, depth: only what "cut" leaves
  drop: 13, // 1 buffer, 2 picture, 3 store; which: after this picture
  read: 14, // target, x, y, w, h, bytes a pixel: the page waits for the answer; nothing wide: only until all is drawn
  same: 15, // three words: the answer is each of them and one more (far-link.js)
  buffer: 20, // which, bytes, 1 if it holds indices; maybe words
  texture: 21, // which, kind, format, w, h, d, levels
  sampler: 22, // picture, wrap x, y, z, smaller, larger, anisotropy
  store: 23, // which, format, w, h, samples
  target: 24, // which, colour: (0 none, 1 a picture, 2 a store), which, level, layer; depth: the same four; w, h, samples, format. 0: the screen; with 1 for its colour it is not shown, but kept for the page
  program: 25, // which, its name in two words, then for each picture it looks at: place + 256 * halves (1 corners, 2 pixels)
  pipeMade: 26, // which, program, mode, blend (0 or 1, two ways, four factors), mask, depth (0 or 1, how, written), side, front, push (0 or 1, two floats), cover, format, samples, depth there, the screen, then for each input: place, numbers, type, 0…1, stride, per instance, whole
  shapeMade: 27, // which, buffer of the indices or 0, their type, then for each input: place, buffer, offset
};

const TYPES = { float: 0x1406, vec2: 0x8b50, vec3: 0x8b51, vec4: 0x8b52, int: 0x1404, ivec2: 0x8b53, ivec3: 0x8b54, ivec4: 0x8b55, uint: 0x8b56, uvec2: 0x8b57, uvec3: 0x8b58, uvec4: 0x8b59, mat2: 0x8b5a, mat3: 0x8b5b, mat4: 0x8b5c };
const SAMPLERS = { sampler2D: [0x8b5e, 0], samplerCube: [0x8b60, 1], sampler3D: [0x8b5f, 2], sampler2DArray: [0x8dc1, 3], sampler2DShadow: [0x8b62, 0] };
const KINDS = { 0xde1: 0, 0x8513: 1, 0x806f: 2, 0x8c1a: 3 };
const BYTES = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x822f: 4, 0x822e: 4, 0x8230: 8, 0x8059: 4 };
const LOOSE = { 0x1908: 0x8058, 0x1903: 0x8229, 0x8227: 0x822b, 0x1902: 0x81a6 }; // formats without a size
const LIMITS = {
  0x1f02: 'WebGL 2.0', 0x8b8c: 'WebGL GLSL ES 3.00', 0x1f00: 'WebKit', 0x1f01: 'WebKit WebGL',
  0xd33: 16384, 0x851c: 16384, 0x8073: 2048, 0x88ff: 2048, 0x84e8: 16384, 0x8872: 16, 0x8b4c: 16, 0x8b4d: 32, 0x8869: 16, 0x8dfb: 1024, 0x8dfd: 1024, 0x8dfc: 31,
  0x8d57: 4, 0x8a2f: 24, 0x84ff: 16, 0x8824: 8, 0x8cdf: 8, 0x8b9a: 0x1908, 0x8b9b: 0x1401,
};
const PIECE = 4 << 20; // bytes of a picture that go at once
const G = globalThis.WebGL2RenderingContext ?? {};
const EXTRA = {
  EXT_color_buffer_float: {}, EXT_color_buffer_half_float: {}, OES_texture_float_linear: {},
  EXT_texture_filter_anisotropic: { TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff },
  KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR: 0x91b1 },
};

class Tape {
  constructor() {
    this.ints = new Uint32Array(1 << 17);
    this.floats = new Float32Array(this.ints.buffer);
    this.at = 0;
  }

  room(n) {
    if (this.at + n <= this.ints.length) return;
    const wide = new Uint32Array(Math.max(this.ints.length * 2, this.at + n + 4096));
    wide.set(this.ints.subarray(0, this.at));
    this.ints = wide;
    this.floats = new Float32Array(wide.buffer);
  }

  // what, and all its words; returns where they begin
  say(what, ...words) {
    const n = words.length;
    this.room(n + 1);
    const { ints } = this;
    let { at } = this;
    ints[at++] = what | (n << 8);
    for (let i = 0; i < n; i++) ints[at++] = words[i];
    this.at = at;
    return at - n;
  }

  // the same with room for bytes behind it, to be filled in by whoever asks
  long(what, size, ...words) {
    const more = (size + 3) >> 2;
    this.room(words.length + more + 1);
    const { at } = this;
    this.ints[at] = what | ((words.length + more) << 8);
    this.ints.set(words, at + 1);
    this.at = at + 1 + words.length + more;
    if (more) this.ints[this.at - 1] = 0;
    return new Uint8Array(this.ints.buffer, (at + 1 + words.length) * 4, size);
  }

  // all of it; what is said next is written over it
  taken() {
    const { at } = this;
    this.at = 0;
    return new Uint8Array(this.ints.buffer, 0, at * 4);
  }
}

// shaders: { [nameOf(both texts)]: one of app/ios/metal.json without the Metal texts }
// link: { send(bytes), read(bytes, size) -> the answer }: the bytes are used again as soon as these are through
export class Far {
  constructor(canvas, shaders, link) {
    this.canvas = canvas;
    this.shaders = shaders;
    this.link = link;
    this.lack = new Map(); // shaders nobody has translated: name -> their text
    this.near = new Map(); // those that another one of their kind stands in for: name -> its name
    this.kinds = new Map(); // kind -> the names of all that are known
    for (const [name, { like }] of Object.entries(shaders)) if (like) this.kinds.set(like[0], [...(this.kinds.get(like[0]) ?? []), name]);
    this.odd = new Map(); // what could not be passed on -> how often
    this.due = 0; // when the picture that is being drawn should be seen, by the app's clock
    this.keep = false; // the page wants to have the pictures itself: they come onto "sheet", and are not shown
    this.sheet = document.createElement('canvas');
    this.tape = new Tape();
    this.ahead = new Tape();
    this.n = 0; // the last number given
    this.picture = 1;
    this.draws = 0; // in this picture
    // as WebGL has it to begin with
    this.program = null;
    this.vao = this.own = this.createVertexArray();
    this.array = this.pack = this.copyFrom = this.copyTo = this.renderbuffer = null;
    this.into = this.from = null;
    this.unit = 0;
    this.bound = new Array(32 * 4).fill(null);
    this.blending = this.deep = this.culls = this.pushes = this.covers = this.cuts = false;
    this.blend = [0x8006, 0x8006, 1, 0, 1, 0];
    this.depth = 0x201;
    this.writes = true;
    this.mask = 15;
    this.side = 0x405;
    this.front = 0x901;
    this.push = [0, 0];
    this.box = [0, 0, canvas.width, canvas.height];
    this.scissorBox = [0, 0, canvas.width, canvas.height];
    this.colour = [0, 0, 0, 0];
    this.far = 1;
    this.store = { 0xcf5: 4, 0xcf2: 0, 0xcf4: 0, 0xcf3: 0, 0x806e: 0, 0x806d: 0, 0x9240: false, 0x9241: false, 0xd05: 4 };
    // what the app knows
    this.pass = null;
    this.last = new Map(); // of this picture: target -> its last pass
    this.targets = new Map();
    this.sorts = new Map();
    this.looks = [];
    this.now = new Array(17).fill(0);
    this.pipes = new Map();
    this.shapes = new Map();
    this.forms = new Map();
    this.canvases = new WeakMap(); // those that have been sent -> what of them the app has
    this.look = -1;
    this.pipe = this.shape = -1;
    this.mapsOf = null;
    this.screen = null;
    this.extra = {
      ...EXTRA,
      WEBGL_multi_draw: {
        multiDrawElementsWEBGL: (mode, counts, c, type, starts, o, n) => { for (let i = 0; i < n; i++) this.#draw(mode, counts[c + i], type, starts[o + i], 1); },
        multiDrawArraysWEBGL: (mode, starts, o, counts, c, n) => { for (let i = 0; i < n; i++) this.#draw(mode, counts[c + i], 0, starts[o + i], 1); },
      },
      WEBGL_lose_context: { loseContext() {}, restoreContext() {} },
    };
  }

  get drawingBufferWidth() { return this.canvas.width; }
  get drawingBufferHeight() { return this.canvas.height; }

  #strange(what) {
    if (!this.odd.has(what)) console.warn('not passed on to the app:', what);
    this.odd.set(what, (this.odd.get(what) ?? 0) + 1);
  }

  #send() {
    if (this.ahead.at) this.link.send(this.ahead.taken());
    if (this.tape.at) this.link.send(this.tape.taken());
  }

  // The picture is complete.
  show() {
    moment[0] = this.due;
    this.tape.say(SAY.end, this.picture, half[0], half[1]);
    this.#send();
    this.pass = null;
    this.last.clear();
    this.picture++;
    if (this.keep) this.#look();
    const { draws } = this;
    this.draws = 0;
    return draws;
  }

  // ---- what can be asked
  getContextAttributes() { return { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, desynchronized: false, xrCompatible: false }; }
  getSupportedExtensions() { return Object.keys(this.extra); }
  getExtension(name) { return this.extra[name] ?? null; }
  getError() { return 0; }
  isContextLost() { return false; }
  getShaderPrecisionFormat() { return { rangeMin: 127, rangeMax: 127, precision: 23 }; }
  isEnabled(k) { return !!{ 0xbe2: this.blending, 0xb71: this.deep, 0xb44: this.culls, 0x8037: this.pushes, 0x809e: this.covers, 0xc11: this.cuts }[k]; }

  getParameter(p) {
    if (p in LIMITS) return LIMITS[p];
    if (p in this.store) return this.store[p];
    switch (p) {
      case 0xba2: return new Int32Array(this.box);
      case 0xc10: return new Int32Array(this.scissorBox);
      case 0x8b8d: return this.program;
      case 0x8ca6: return this.into;
      case 0x8caa: return this.from;
      case 0x8ca7: return this.renderbuffer;
      case 0x8069: return this.bound[this.unit * 4];
      case 0x84e0: return 0x84c0 + this.unit;
      default: this.#strange(`getParameter ${p}`);
    }
    return null;
  }

  // ---- how it draws
  #switch(k, on) {
    switch (k) {
      case 0xbe2: this.blending = on; break;
      case 0xb71: this.deep = on; break;
      case 0xb44: this.culls = on; break;
      case 0x8037: this.pushes = on; break;
      case 0x809e: this.covers = on; break;
      case 0xc11: this.cuts = on; this.newCut = true; return;
      case 0xb90: case 0xbd0: return; // stencil, dither
      default: this.#strange(`enable ${k}`);
    }
    this.look = -1;
  }
  enable(k) { this.#switch(k, true); }
  disable(k) { this.#switch(k, false); }
  blendFunc(a, b) { this.blend = [this.blend[0], this.blend[1], a, b, a, b]; this.look = -1; }
  blendFuncSeparate(a, b, c, d) { this.blend = [this.blend[0], this.blend[1], a, b, c, d]; this.look = -1; }
  blendEquation(a) { this.blend = [a, a, ...this.blend.slice(2)]; this.look = -1; }
  blendEquationSeparate(a, b) { this.blend = [a, b, ...this.blend.slice(2)]; this.look = -1; }
  blendColor() {}
  depthFunc(f) { this.depth = f; this.look = -1; }
  depthMask(on) { this.writes = !!on; this.look = -1; }
  colorMask(r, g, b, a) { this.mask = +!!r + 2 * !!g + 4 * !!b + 8 * !!a; this.look = -1; }
  cullFace(f) { this.side = f; this.look = -1; }
  frontFace(f) { this.front = f; this.look = -1; }
  polygonOffset(a, b) { this.push = [a, b]; this.look = -1; }
  lineWidth() {}
  stencilFunc() {}
  stencilMask() {}
  stencilOp() {}
  clearStencil() {}
  hint() {}
  viewport(x, y, w, h) { this.box = [x, y, w, h]; this.newView = true; }
  scissor(x, y, w, h) { this.scissorBox = [x, y, w, h]; this.newCut = true; }
  clearColor(r, g, b, a) { this.colour = [r, g, b, a]; }
  clearDepth(d) { this.far = d; }
  flush() {}
  finish() {}

  // ---- shaders
  createShader(type) { return { type, text: '' }; }
  shaderSource(s, text) { s.text = text; }
  getShaderSource(s) { return s.text; }
  compileShader() {}
  getShaderParameter(s, p) { return p === 0x8b4f ? s.type : true; }
  getShaderInfoLog() { return ''; }
  deleteShader() {}
  createProgram() { return { id: ++this.n, texts: ['', ''], known: null, places: new Map(), units: [], kinds: [], list: [], inputs: [] }; }
  attachShader(p, s) { p.texts[+(s.type === 0x8b30)] = s.text; }
  detachShader() {}
  getAttachedShaders() { return []; }
  bindAttribLocation() {}
  deleteProgram() {}
  getProgramInfoLog() { return ''; }
  validateProgram() {}

  linkProgram(p) {
    let name = nameOf(p.texts.join('\n//\n'));
    let known = this.shaders[name];
    if (!known) {
      this.lack.set(name, p.texts);
      // better a part without its haze than none at all
      const [kind, has] = kindOf(p.texts.join('\n//\n'));
      const far = (other) => {
        const theirs = this.shaders[other].like[1];
        return has.filter((w) => !theirs.includes(w)).length + theirs.filter((w) => !has.includes(w)).length;
      };
      const best = (this.kinds.get(kind) ?? []).sort((a, b) => far(a) - far(b))[0];
      if (!best) return;
      this.near.set(name, best);
      known = this.shaders[(name = best)];
    }
    p.known = known;
    p.texts = null;
    for (const [n, first, next, column, type, many = 0] of known.values) {
      const kind = TYPES[type];
      if (!kind) this.#strange(`a value of type ${type}`);
      const columns = /^mat/.test(type) ? +type[3] : 1;
      const rows = +(/\d/.exec(type)?.[0] ?? 1);
      p.list.push({ name: many ? `${n}[0]` : n, type: kind, size: many || 1 });
      // a value, or one of a list and all that come after it
      for (let i = 0; i < (many || 1); i++) {
        const at = { p, map: -1, first: first + i * next, next, column, rows, columns };
        if (many) p.places.set(`${n}[${i}]`, at);
        if (!i) p.places.set(n, at);
      }
    }
    const maps = [];
    for (const [n, [halves, at, many = 0]] of Object.entries(known.maps)) {
      const [type, kind] = SAMPLERS[known.kinds[n]] ?? (this.#strange(`a sampler of type ${known.kinds[n]}`), [0x8b5e, 0]);
      p.list.push({ name: many ? `${n}[0]` : n, type, size: many || 1 });
      p.places.set(n, { p, map: maps.length, many: many || 1 });
      if (many) p.places.set(`${n}[0]`, p.places.get(n));
      for (let i = 0; i < (many || 1); i++) {
        p.units.push(0);
        p.kinds.push(kind);
        maps.push(at + i + 256 * halves);
      }
    }
    for (const n of Object.keys(known.inputs)) p.inputs.push({ name: n, type: n === 'instanceMatrix' ? 0x8b5c : 0x8b52, size: 1 });
    p.seen = new Array(maps.length).fill(null);
    this.ahead.say(SAY.program, p.id, parseInt(name.slice(0, 8), 16), parseInt(name.slice(8), 16), ...maps);
  }

  getProgramParameter(p, k) { return k === 0x8b86 ? p.list.length : k === 0x8b89 ? p.inputs.length : true; }
  getActiveUniform(p, i) { return p.list[i]; }
  getUniformLocation(p, name) { return p.places.get(name) ?? null; }
  getActiveAttrib(p, i) { return p.inputs[i]; }
  getAttribLocation(p, name) { return p.known?.inputs[name] ?? -1; }
  useProgram(p) { this.program = p; }

  // ---- their values
  setValues(at, v, whole, from = 0, length = 0) {
    if (!at) return;
    if (at.map >= 0) {
      for (let i = 0; i < at.many; i++) at.p.units[at.map + i] = v[from + i];
      return;
    }
    const { rows, columns, next, column, first, p } = at;
    const each = rows * columns;
    const many = Math.max(1, Math.floor((length || v.length - from) / each));
    // from the first number to the last one, with the gaps that Metal has between them
    const one = columns > 1 ? columns * column : rows;
    const n = (many - 1) * next + one;
    const { tape } = this;
    tape.room(n + 2);
    const to = whole ? tape.ints : tape.floats;
    tape.ints[tape.at] = SAY.value | ((n + 1) << 8);
    tape.ints[tape.at + 1] = p.id * 65536 + first;
    const start = tape.at + 2;
    if (columns === 1 ? many === 1 || next === rows : column === rows && many === 1) for (let i = 0; i < n; i++) to[start + i] = v[from + i];
    else for (let i = 0; i < many; i++) for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) to[start + i * next + c * column + r] = v[from + i * each + c * rows + r];
    tape.at += n + 2;
  }

  #one(at, n, whole, a, b, c, d) {
    if (!at) return;
    if (at.map >= 0) {
      at.p.units[at.map] = a;
      return;
    }
    const { tape } = this;
    tape.room(n + 2);
    let i = tape.at;
    tape.ints[i++] = SAY.value | ((n + 1) << 8);
    tape.ints[i++] = at.p.id * 65536 + at.first;
    const to = whole ? tape.ints : tape.floats;
    to[i++] = a;
    if (n > 1) to[i++] = b;
    if (n > 2) to[i++] = c;
    if (n > 3) to[i++] = d;
    tape.at = i;
  }
  uniform1f(at, a) { this.#one(at, 1, false, a); }
  uniform2f(at, a, b) { this.#one(at, 2, false, a, b); }
  uniform3f(at, a, b, c) { this.#one(at, 3, false, a, b, c); }
  uniform4f(at, a, b, c, d) { this.#one(at, 4, false, a, b, c, d); }
  uniform1i(at, a) { this.#one(at, 1, true, a); }
  uniform2i(at, a, b) { this.#one(at, 2, true, a, b); }
  uniform3i(at, a, b, c) { this.#one(at, 3, true, a, b, c); }
  uniform4i(at, a, b, c, d) { this.#one(at, 4, true, a, b, c, d); }
  uniform1ui(at, a) { this.#one(at, 1, true, a); }

  // ---- corners
  createBuffer() { return { id: ++this.n, size: -1, data: null }; }
  deleteBuffer(b) { if (b?.size >= 0) this.tape.say(SAY.drop, 1, b.id); }
  bindBuffer(target, b) {
    if (target === 0x8893) {
      this.vao.index = b;
      this.vao.program = null;
    } else if (target === 0x8892) this.array = b;
    else if (target === 0x88eb) this.pack = b;
    else if (target === 0x8f36) this.copyFrom = b;
    else if (target === 0x8f37) this.copyTo = b;
    else if (b) this.#strange(`bindBuffer ${target}`);
  }
  #buffer(target) { return target === 0x8893 ? this.vao.index : target === 0x8892 ? this.array : target === 0x88eb ? this.pack : target === 0x8f36 ? this.copyFrom : this.copyTo; }

  bufferData(target, data) {
    const b = this.#buffer(target);
    if (target === 0x88eb) return; // for reading back: stays here
    const size = typeof data === 'number' ? data : data?.byteLength ?? 0;
    b.size = size;
    if (typeof data === 'number') return void this.ahead.say(SAY.buffer, b.id, size, +(target === 0x8893));
    this.ahead.long(SAY.buffer, size, b.id, size, +(target === 0x8893)).set(new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, size));
    this.#loading();
  }

  bufferSubData(target, first, data, from = 0, length = 0) {
    const wide = data.BYTES_PER_ELEMENT ?? 1;
    const size = length ? length * wide : data.byteLength - from * wide;
    if (size > 0) this.tape.long(SAY.bytes, size, this.#buffer(target).id, first, size).set(new Uint8Array(data.buffer ?? data, (data.byteOffset ?? 0) + from * wide, size));
  }

  getBufferSubData(target, first, into, from = 0, length = into.length) { // what readPixels has put there
    const wide = into.BYTES_PER_ELEMENT;
    new Uint8Array(into.buffer, into.byteOffset + from * wide, length * wide).set(this.#buffer(target).data.subarray(first, first + length * wide));
  }

  createVertexArray() { return { on: 0, attrs: new Array(16).fill(null), index: null, program: null, shape: -1, form: -1 }; }
  bindVertexArray(v) { this.vao = v ?? this.own; }
  deleteVertexArray() {}
  enableVertexAttribArray(i) { this.vao.on |= 1 << i; this.vao.program = null; }
  disableVertexAttribArray(i) { this.vao.on &= ~(1 << i); this.vao.program = null; }
  #attribute(i, size, type, norm, stride, offset, whole) {
    const { vao } = this;
    vao.attrs[i] = { b: this.array, size, type, norm: +!!norm, stride, offset, whole, per: vao.attrs[i]?.per ?? 0 };
    vao.program = null;
  }
  vertexAttribPointer(i, size, type, norm, stride, offset) { this.#attribute(i, size, type, norm, stride, offset, 0); }
  vertexAttribIPointer(i, size, type, stride, offset) { this.#attribute(i, size, type, 0, stride, offset, 1); }
  vertexAttribDivisor(i, per) {
    const { vao } = this;
    vao.attrs[i] = { ...vao.attrs[i], per };
    vao.program = null;
  }
  // of what is not there; the shaders do without it
  vertexAttrib1fv() {}
  vertexAttrib2fv() {}
  vertexAttrib3fv() {}
  vertexAttrib4fv() {}

  // the corners of the bound shape, as this shader takes them
  #lay(vao, p) {
    const form = [];
    const shape = [vao.index?.id ?? 0];
    for (const { name, type } of p.inputs) for (let at = p.known.inputs[name], end = at + (type === 0x8b5c ? 4 : 1); at < end; at++) {
      const a = vao.attrs[at];
      if (!(vao.on & (1 << at)) || !a?.b) continue;
      form.push(at, a.size, a.type, a.norm, a.stride, a.per, a.whole);
      shape.push(at, a.b.id, a.offset);
    }
    let key = form.join();
    let n = this.forms.get(key);
    if (n === undefined) this.forms.set(key, (n = this.forms.size));
    vao.form = n;
    vao.words = form;
    key = shape.join();
    n = this.shapes.get(key);
    if (n === undefined) {
      this.shapes.set(key, (n = this.shapes.size));
      const [index, ...rest] = shape;
      this.ahead.say(SAY.shapeMade, n, index, ...rest);
    }
    vao.shape = n;
    vao.program = p;
  }

  // ---- pictures
  createTexture() { return { id: ++this.n, kind: 0, format: 0, w: 0, h: 0, d: 1, levels: 1, told: false, wrap: [0x2901, 0x2901, 0x2901], min: 0x2702, mag: 0x2601, fine: 1, fresh: true, used: 0, drawn: 0 }; }
  deleteTexture(t) { if (t?.told) this.tape.say(SAY.drop, 2, t.id); }
  activeTexture(u) { this.unit = u - 0x84c0; }
  bindTexture(target, t) { this.bound[this.unit * 4 + KINDS[target]] = t; }
  #texture(target) { return this.bound[this.unit * 4 + (target >= 0x8515 && target <= 0x851a ? 1 : KINDS[target])]; }
  pixelStorei(k, v) { this.store[k] = v; }

  texParameteri(target, k, v) {
    const t = this.#texture(target);
    const { wrap, min, mag, fine } = t;
    if ((k === 0x2802 ? wrap[0] : k === 0x2803 ? wrap[1] : k === 0x8072 ? wrap[2] : k === 0x2801 ? min : k === 0x2800 ? mag : k === 0x84fe ? fine : NaN) === v) return; // three.js says it again with every new picture
    if (k === 0x2802) t.wrap[0] = v;
    else if (k === 0x2803) t.wrap[1] = v;
    else if (k === 0x8072) t.wrap[2] = v;
    else if (k === 0x2801) t.min = v;
    else if (k === 0x2800) t.mag = v;
    else if (k === 0x84fe) t.fine = v;
    else return void (k === 0x884c && v ? this.#strange('a texture that compares') : 0);
    t.fresh = true;
  }
  texParameterf(target, k, v) { this.texParameteri(target, k, v); }

  #size(target, levels, format, w, h, d) {
    const t = this.#texture(target);
    const face = target >= 0x8515 && target <= 0x851a;
    format = LOOSE[format] ?? format;
    if (face && t.kind && t.w === w && t.h === h && t.format === format) return t; // one more side of it
    Object.assign(t, { kind: face ? 0x8513 : target, levels, format, w, h, d: face || target === 0x8513 ? 6 : d, told: false, stamp: (t.stamp ?? 0) + 1 });
    return t;
  }
  #tell(t) {
    if (t.told || !t.kind) return;
    t.told = true;
    this.ahead.say(SAY.texture, t.id, t.kind, t.format, t.w, t.h, t.d, t.levels);
  }
  texStorage2D(target, levels, format, w, h) { this.#size(target, levels, format, w, h, 1); }
  texStorage3D(target, levels, format, w, h, d) { this.#size(target, levels, format, w, h, d); }

  texImage2D(target, level, format, ...rest) {
    const source = rest.length === 3 ? rest[2] : null;
    const [w, h] = source ? [source.width, source.height] : rest;
    if (level) return this.#strange('texImage2D: a smaller one');
    this.#size(target, 1, format, w, h, 1);
    if (source) this.texSubImage2D(target, 0, 0, 0, rest[0], rest[1], source);
    else if (rest[5]) this.texSubImage2D(target, 0, 0, 0, w, h, rest[3], rest[4], rest[5], rest[6]);
  }
  texImage3D(target, level, format, w, h, d, border, form, type, data) {
    if (level) return this.#strange('texImage3D: a smaller one');
    this.#size(target, 1, format, w, h, d);
    if (data) this.texSubImage3D(target, 0, 0, 0, 0, w, h, d, form, type, data);
  }

  texSubImage2D(target, level, x, y, ...rest) {
    const t = this.#texture(target);
    const layer = target >= 0x8515 ? target - 0x8515 : 0;
    if (rest.length === 3) { // a canvas or the like
      const { data, width, height } = pixels(rest[2]);
      const wide = BYTES[t.format];
      t.still = false;
      if (wide === 4 && !level && !layer && !x && !y && !this.store[0x9241] && rest[2].getContext) {
        const part = this.#changed(t, rest[2], data, width, height);
        if (part) {
          const [a, b, w, h] = part;
          if ((t.still = !w)) return; // it is there already
          const from = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
          return this.#paint(t, 0, 0, a, this.store[0x9240] ? height - b - h : b, w, h, from, width * 4, (b * width + a) * 4, 4);
        }
      }
      let all = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      if (wide < 4) { // only red, or red and green
        const some = new Uint8Array(width * height * wide);
        for (let i = 0; i < some.length; i++) some[i] = all[wide === 1 ? i * 4 : (i >> 1) * 4 + (i & 1)];
        all = some;
      } else if (wide > 4) return this.#strange(`a canvas for format ${t.format}`);
      return this.#paint(t, level, layer, x, y, width, height, all, width * wide, 0, wide);
    }
    const [w, h, , , data, from = 0] = rest;
    return this.#given(t, level, layer, x, y, w, h, 1, data, from);
  }
  // A dash in front of the rider is drawn anew many times a second, and most of it stays
  // as it was. Which part of a canvas is new, [x, y, w, h] from its first row on; null: all.
  #changed(t, canvas, data, w, h) {
    const was = this.canvases.get(canvas);
    if (!was || was.t !== t || was.stamp !== t.stamp || was.flip !== this.store[0x9240] || was.w !== w || was.h !== h) {
      this.canvases.set(canvas, { t, stamp: t.stamp, flip: this.store[0x9240], w, h, words: null });
      return null;
    }
    const now = new Uint32Array(data.buffer, data.byteOffset, w * h);
    const { words } = was;
    was.words = now; // whoever asks a canvas gets a copy, which is ours from here on
    if (!words) return null; // the second time: seems to go on like that
    let [a, b, c, d] = [w, -1, -1, 0];
    for (let y = 0, at = 0; y < h; y++, at += w) {
      let i = 0;
      while (i < w && now[at + i] === words[at + i]) i++;
      if (i === w) continue;
      let k = w - 1;
      while (now[at + k] === words[at + k]) k--;
      if (b < 0) b = y;
      d = y;
      if (i < a) a = i;
      if (k > c) c = k;
    }
    return b < 0 ? [0, 0, 0, 0] : [a, b, c - a + 1, d - b + 1];
  }
  texSubImage3D(target, level, x, y, z, w, h, d, form, type, data, from = 0) { this.#given(this.#texture(target), level, z, x, y, w, h, d, data, from); }

  // out of a list of numbers
  #given(t, level, z, x, y, w, h, d, data, from) {
    const wide = BYTES[t.format];
    if (!wide) return this.#strange(`pixels of format ${t.format}`);
    const { store } = this;
    const align = store[0xcf5];
    const row = Math.ceil(((store[0xcf2] || w) * wide) / align) * align;
    const all = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const start = from * data.BYTES_PER_ELEMENT + store[0xcf3] * row + store[0xcf4] * wide;
    const page = row * (store[0x806e] || h);
    for (let i = 0; i < d; i++) this.#paint(t, level, z + i, x, y, w, h, all, row, start + (i + store[0x806d]) * page, wide);
  }

  #paint(t, level, layer, x, y, w, h, from, row, start, wide) {
    this.#tell(t);
    if (wide !== BYTES[t.format]) return this.#strange(`a picture for format ${t.format}`);
    const before = t.used !== this.picture && t.drawn !== this.picture;
    if (!before) this.pass = null; // the drawing has to stop for it
    const line = w * wide;
    const flip = this.store[0x9240];
    const some = Math.max(1, Math.floor(PIECE / line)); // rows at once
    for (let y0 = 0; y0 < h; y0 += some) {
      const n = Math.min(some, h - y0);
      const to = (before ? this.ahead : this.tape).long(SAY.paint, n * line, t.id, level, layer, x, y + y0, w, n);
      if (row === line && !flip) to.set(from.subarray(start + y0 * row, start + (y0 + n) * row));
      else for (let i = 0; i < n; i++) {
        const at = start + (flip ? h - 1 - y0 - i : y0 + i) * row;
        to.set(from.subarray(at, at + line), i * line);
      }
      if (this.store[0x9241] && wide === 4) for (let i = 0; i < to.length; i += 4) {
        const a = to[i + 3];
        for (let k = 0; k < 3; k++) to[i + k] = Math.round((to[i + k] * a) / 255);
      }
      this.#loading();
    }
  }

  // There is no need to wait for the end of a picture with it.
  #loading() {
    if (this.ahead.at * 4 >= PIECE) this.link.send(this.ahead.taken());
  }

  generateMipmap(target) {
    const t = this.#texture(target);
    if (!t.told) t.levels = Math.floor(Math.log2(Math.max(t.w, t.h))) + 1;
    else if (t.still) return;
    this.#tell(t);
    const before = t.used !== this.picture && t.drawn !== this.picture;
    if (!before) this.pass = null;
    if (t.levels > 1) (before ? this.ahead : this.tape).say(SAY.mips, t.id);
  }

  // ---- where it draws to
  createRenderbuffer() { return { id: ++this.n, format: 0, w: 0, h: 0, samples: 0, told: false }; }
  bindRenderbuffer(_, r) { this.renderbuffer = r; }
  deleteRenderbuffer(r) { if (r?.told) this.tape.say(SAY.drop, 3, r.id); }
  renderbufferStorage(target, format, w, h) { this.renderbufferStorageMultisample(target, 0, format, w, h); }
  renderbufferStorageMultisample(_, samples, format, w, h) {
    const r = this.renderbuffer;
    if (r.told) r.stamp = (r.stamp ?? 0) + 1;
    Object.assign(r, { samples, format, w, h, told: false });
  }
  createFramebuffer() { return { colour: null, depth: null, target: null, key: '' }; }
  deleteFramebuffer() {}
  bindFramebuffer(target, f) {
    if (target !== 0x8ca8) this.into = f;
    if (target !== 0x8ca9) this.from = f;
  }
  #attach(target, place, what) {
    const f = target === 0x8ca8 ? this.from : this.into;
    if (place === 0x8ce0) f.colour = what;
    else if (place === 0x8d00 || place === 0x821a) f.depth = what;
    else if (what) this.#strange(`attached to ${place}`);
    f.target = null;
  }
  framebufferTexture2D(target, place, side, t, level) { this.#attach(target, place, t && { t, level, layer: side === 0xde1 ? 0 : side - 0x8515 }); }
  framebufferTextureLayer(target, place, t, level, layer) { this.#attach(target, place, t && { t, level, layer }); }
  framebufferRenderbuffer(target, place, _, r) { this.#attach(target, place, r && { r, level: 0, layer: 0 }); }
  checkFramebufferStatus() { return 0x8cd5; }
  drawBuffers() {}
  readBuffer() {}
  invalidateFramebuffer() {} // what nobody loads again is not kept anyway

  #target(f) {
    if (!f) {
      const { width: w, height: h } = this.canvas;
      const { keep } = this;
      if (this.screen?.w !== w || this.screen.h !== h || this.screen.keep !== keep) {
        this.screen = { id: 0, w, h, keep, samples: 0, deep: false, looked: null, colour: null, sort: this.#sort(0, 0, 0, 1) };
        this.ahead.say(SAY.target, 0, +keep, 0, 0, 0, 0, 0, 0, 0, w, h, 0, 0);
      }
      return this.screen;
    }
    const { colour, depth } = f;
    if (f.target && f.stamps === (colour?.t ?? colour?.r)?.stamp && f.stamps2 === (depth?.t ?? depth?.r)?.stamp) return f.target;
    const words = [];
    for (const part of [colour, depth]) {
      const own = part?.t ?? part?.r;
      if (part?.t) this.#tell(own);
      else if (own && !own.told) {
        own.told = true;
        this.ahead.say(SAY.store, own.id, own.format, own.w, own.h, own.samples);
      }
      words.push(part ? (part.t ? 1 : 2) : 0, own?.id ?? 0, part?.level ?? 0, part?.layer ?? 0);
    }
    f.stamps = (colour?.t ?? colour?.r)?.stamp;
    f.stamps2 = (depth?.t ?? depth?.r)?.stamp;
    const a = (colour?.t ?? colour?.r) ?? (depth?.t ?? depth?.r);
    const level = (colour ?? depth)?.level ?? 0;
    const [w, h] = [Math.max(1, a.w >> level), Math.max(1, a.h >> level)];
    const format = colour ? a.format : 0;
    const samples = a.samples ?? 0;
    const key = `${words} ${w} ${h} ${format}`;
    let one = this.targets.get(key);
    if (!one) {
      one = { id: ++this.n, w, h, samples, deep: !!depth, looked: depth?.t ?? null, colour: colour?.t ?? null, sort: this.#sort(format, samples, +!!depth, 0), format };
      this.targets.set(key, one);
      this.ahead.say(SAY.target, one.id, ...words, w, h, samples, format);
    }
    return (f.target = one);
  }
  #sort(...of) {
    const key = of.join();
    if (!this.sorts.has(key)) this.sorts.set(key, { n: this.sorts.size, of });
    return this.sorts.get(key);
  }

  #open(target) {
    const before = this.last.get(target) ?? null;
    // what was put together from several samples a pixel is thrown away with its picture
    const lost = target === this.screen || (target.samples && !before);
    // and the depth begins far away, whoever forgets to say so (three.js does, for the light of
    // the surroundings): in a browser it is so, on the card itself it is whatever was there
    const at = this.tape.say(SAY.pass, target.id, lost ? 2 : 0, target.samples ? 0 : 1, 0xffffffff, before || target.looked ? 0 : 1, +!!target.looked, 0, 0, 0, 0, 0);
    this.tape.floats[at + 10] = 1;
    this.pass = { target, at, before, draws: 0 };
    this.last.set(target, this.pass);
    if (target.colour) target.colour.drawn = this.picture;
    if (target.looked) target.looked.drawn = this.picture;
    this.newView = this.newCut = true;
    this.pipe = this.shape = -1;
    this.mapsOf = null;
    return this.pass;
  }

  // Something is drawn into it: what it takes over from the one before has to be kept there.
  #begins({ at, before }) {
    if (!before) return;
    const { ints } = this.tape;
    if (ints[at + 1] === 0) ints[before.at + 2] |= 1;
    if (ints[at + 4] === 0 && before.target.deep) ints[before.at + 5] = 1;
  }

  clear(mask) {
    const target = this.#target(this.into);
    const [x, y, w, h] = this.scissorBox;
    let pass = this.pass?.target === target ? this.pass : this.#open(target);
    if (this.cuts && (x > 0 || y > 0 || x + w < target.w || y + h < target.h)) {
      if (!pass.draws++) this.#begins(pass);
      this.#places(target);
      const at = this.tape.say(SAY.wipe, +!!(mask & 0x4000) + 2 * !!(mask & 0x100 && target.deep), 0, 0, 0, 0, 0);
      this.tape.floats.set(this.colour, at + 1);
      this.tape.floats[at + 5] = this.far;
      this.pipe = this.shape = -1;
      this.mapsOf = null;
      return;
    }
    if (pass.draws) pass = this.#open(target);
    if (mask & 0x4000) {
      this.tape.ints[pass.at + 1] = 1;
      this.tape.floats.set(this.colour, pass.at + 6);
    }
    if (mask & 0x100) {
      this.tape.ints[pass.at + 4] = 1;
      this.tape.floats[pass.at + 10] = this.far;
    }
  }

  blitFramebuffer(x0, y0, x1, y1, a0, b0, a1, b1, mask) {
    if (!(mask & 0x4000)) return;
    const from = this.#target(this.from);
    const to = this.#target(this.into);
    const pass = this.last.get(from);
    // The corner in use, or all of it: the card puts the whole store together
    // either way, and nobody reads what lies outside the corner.
    const corner = !x0 && !y0 && !a0 && !b0 && a1 === x1 && b1 === y1 && x1 <= from.w && y1 <= from.h && to.w === from.w && to.h === from.h;
    if (!pass || !from.samples || !to.colour || !corner) return void this.#strange(`a copy that is no putting together: ${[!!pass, from.samples, !!to.colour, x0, y0, x1, y1, a0, b0, a1, b1, from.w, from.h, to.w, to.h]}`);
    if (mask & 0x100 && this.into.depth?.t) this.#strange('depth put together');
    this.tape.ints[pass.at + 2] |= 2;
    this.tape.ints[pass.at + 3] = to.id;
    to.colour.drawn = this.picture;
    this.pass = null;
  }

  // ---- a drawing
  #places(target) {
    if (this.newView) {
      this.newView = false;
      this.tape.say(SAY.view, ...this.box);
    }
    if (this.newCut) {
      this.newCut = false;
      if (this.cuts) this.tape.say(SAY.cut, ...this.scissorBox);
      else this.tape.say(SAY.cut, 0, 0, target.w, target.h);
    }
  }

  #lookNow() {
    const push = this.pushes ? this.push : null;
    const { blend, blending, deep, now } = this;
    // asked a hundred times a picture: without making anything for it
    now[0] = blending ? 1 : 0;
    for (let i = 0; i < 6; i++) now[i + 1] = blending ? blend[i] : 0;
    now[7] = this.mask;
    now[8] = deep ? 1 : 0;
    now[9] = deep ? this.depth : 0x207;
    now[10] = deep && this.writes ? 1 : 0;
    now[11] = this.culls ? this.side : 0;
    now[12] = this.front;
    now[13] = this.covers ? 1 : 0;
    now[14] = push ? 1 : 0;
    now[15] = push ? push[0] : 0;
    now[16] = push ? push[1] : 0;
    let one = this.looks.find(isNow, now);
    if (!one) this.looks.push((one = { n: this.looks.length, now: now.slice(), words: now.slice(0, 13), push, cover: now[13] }));
    this.lookOf = one;
    this.look = one.n;
  }

  #pipe(key, p, mode, target) {
    const { words, push, cover } = this.lookOf;
    const id = this.pipes.size;
    this.pipes.set(key, id);
    const at = this.ahead.say(SAY.pipeMade, id, p.id, mode, ...words, +!!push, 0, 0, cover, ...target.sort.of, ...this.vao.words);
    if (push) this.ahead.floats.set(push, at + 3 + words.length + 1);
    return id;
  }

  #draw(mode, count, type, first, times) {
    const p = this.program;
    if (!(count > 0) || !(times > 0) || !p?.known) return;
    const target = this.#target(this.into);
    const pass = this.pass?.target === target ? this.pass : this.#open(target);
    if (!pass.draws++) this.#begins(pass);
    if (this.newView || this.newCut) this.#places(target);
    const { vao, tape } = this;
    if (vao.program !== p) this.#lay(vao, p);
    if (this.look < 0) this.#lookNow();
    const key = (((p.id * 1024 + this.look) * 1024 + vao.form) * 8 + mode) * 64 + target.sort.n;
    if (key !== this.pipe) {
      const id = this.pipes.get(key) ?? this.#pipe(key, p, mode, target);
      this.pipe = key;
      this.tape.say(SAY.pipe, id);
    }
    if (vao.shape !== this.shape) {
      this.shape = vao.shape;
      this.tape.say(SAY.shape, vao.shape);
    }
    // what it looks at
    const { units, kinds, seen } = p;
    let same = this.mapsOf === p;
    for (let i = 0; i < units.length; i++) {
      const t = this.bound[units[i] * 4 + kinds[i]];
      if (seen[i] !== t) {
        seen[i] = t;
        same = false;
      }
      if (!t) continue;
      t.used = this.picture;
      if (!t.told) this.#tell(t);
      if (t.fresh && t.told) {
        t.fresh = false;
        this.ahead.say(SAY.sampler, t.id, ...t.wrap, t.min, t.mag, t.fine);
      }
    }
    if (!same) {
      this.mapsOf = p;
      const n = units.length;
      tape.room(n + 1);
      tape.ints[tape.at++] = SAY.maps | (n << 8);
      for (let i = 0; i < n; i++) tape.ints[tape.at++] = seen[i]?.told ? seen[i].id : 0;
    }
    tape.room(5);
    const { ints } = tape;
    ints[tape.at++] = SAY.draw | (4 << 8);
    ints[tape.at++] = count;
    ints[tape.at++] = type ? first / (type === 0x1405 ? 4 : type === 0x1403 ? 2 : 1) : first;
    ints[tape.at++] = times;
    ints[tape.at++] = type;
    this.draws++;
  }
  drawElements(mode, count, type, first) { this.#draw(mode, count, type, first, 1); }
  drawElementsInstanced(mode, count, type, first, times) { this.#draw(mode, count, type, first, times); }
  drawArrays(mode, first, count) { this.#draw(mode, count, 0, first, 1); }
  drawArraysInstanced(mode, first, count, times) { this.#draw(mode, count, 0, first, times); }

  // ---- looked at here: the page waits for it
  readPixels(x, y, w, h, form, type, into) {
    const wide = (form === 0x1908 ? 4 : form === 0x8227 ? 2 : 1) * (type === 0x1406 ? 4 : type === 0x140b ? 2 : 1);
    const size = w * h * wide;
    // the screen is nobody's business, but whoever asks can tell when it is drawn
    const got = this.from ? this.#read(this.#target(this.from).id, x, y, w, h, wide, size) : (this.#read(0, 0, 0, 0, 0, 0, 0), new Uint8Array(size).fill(255));
    if (typeof into === 'number') this.pack.data = got;
    else new Uint8Array(into.buffer, into.byteOffset, into.byteLength).set(got.subarray(0, into.byteLength));
  }
  #read(...of) {
    const size = of.pop();
    this.pass = null;
    this.tape.say(SAY.read, ...of);
    if (this.ahead.at) this.link.send(this.ahead.taken());
    const got = this.link.read(this.tape.taken(), size);
    this.last.clear(); // cannot be changed any more
    this.picture++;
    return got;
  }
  // The last picture, for the page itself: its first row on top, as a canvas has it.
  #look() {
    const { width: w, height: h } = this.canvas;
    const { sheet } = this;
    if (sheet.width !== w || sheet.height !== h) [sheet.width, sheet.height] = [w, h];
    const got = this.#read(0, 0, 0, w, h, 4, w * h * 4);
    sheet.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(got.buffer), w, h), 0, 0);
  }

  // How far the app has got: all before the mark is on its way to the card.
  fenceSync() {
    if (this.tape.at) this.tape.say(SAY.end, this.picture);
    this.#send();
    this.pass = null;
    this.last.clear();
    this.picture++;
    return { no: this.link.sent };
  }
  clientWaitSync() { return 0x911a; }
  getSyncParameter({ no }) { return no && !this.link.through(no) ? 0x9118 : 0x9119; }
  deleteSync() {}
}

// the same names and numbers as the real one
for (const k of Object.getOwnPropertyNames(G)) if (typeof G[k] === 'number') Far.prototype[k] = G[k];
for (const n of [1, 2, 3, 4]) for (const k of ['f', 'i', 'ui']) {
  Far.prototype[`uniform${n}${k}v`] = function (at, v, from, length) { this.setValues(at, v, k !== 'f', from, length); };
  Far.prototype[`uniform${n}${k}`] ??= function (at, ...v) { this.setValues(at, v, k !== 'f'); };
}
for (const n of [2, 3, 4]) Far.prototype[`uniformMatrix${n}fv`] = function (at, _, v, from, length) { this.setValues(at, v, false, from, length); };

// What is on a canvas or in a picture, its first row on top, colours not mixed with how solid they are.
const moment = new Float64Array(1);
const half = new Uint32Array(moment.buffer);
function isNow({ now }) {
  for (let i = 0; i < now.length; i++) if (now[i] !== this[i]) return false;
  return true;
}
let desk = null;
function pixels(source) {
  if (source.data) return source;
  const { width, height } = source;
  let g = source.getContext?.('2d');
  if (!g) {
    desk ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    desk.canvas.width = width;
    desk.canvas.height = height;
    g = desk;
    g.drawImage(source, 0, 0);
  }
  const got = g.getImageData(0, 0, width, height);
  if (g === desk) desk.canvas.width = desk.canvas.height = 1;
  return got;
}
