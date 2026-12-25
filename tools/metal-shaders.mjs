// Turns the ride's shaders, as three.js hands them to WebGL, into Metal's own
// language, for the trial of drawing without the browser (src/record.js).
//   node tools/metal-shaders.mjs <shaders.json> app/ios/metal.json [check.json]
// shaders.json: { name: [corners, pixels] }, as the recorder finds them, added to
// those that are there already. Needs glslangValidator and spirv-cross (apt install
// glslang-tools spirv-cross). check.json: the same ones turned back into WebGL's
// language, to see in a browser that nothing got lost on the way.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
const run = promisify(execFile);
const [from, to, check] = process.argv.slice(2);
const room = mkdtempSync(join(tmpdir(), 'shaders-'));
const read = (f) => (f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {});
const library = read(to);
const back = read(check);
const SLOTS = { mat2: 2, mat3: 3, mat4: 4 };

// What goes in and out gets numbers by its name, the same in both halves.
const LINE = /^([ \t]*)((?:layout\s*\([^)]*\)\s*)?)((?:(?:flat|smooth|centroid|highp|mediump|lowp|invariant)\s+)*)(in|out)\s+((?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*(\[\s*\d+\s*\])?\s*;/gm;
const ONE = /;[ \t]+(?=(?:(?:flat|smooth|centroid|highp|mediump|lowp)\s+)*(?:in|out)\s)/g;
const MANY = /^([ \t]*(?:(?:flat|smooth|centroid|highp|mediump|lowp)\s+)*(?:in|out)\s+(?:(?:highp|mediump|lowp)\s+)?\w+)\s+(\w[^;()]*,[^;()]*);/gm;
const single = (text) => text.replace(ONE, ';\n').replace(MANY, (_, what, names) => names.split(',').map((n) => `${what} ${n.trim()};`).join('\n'));
function number(text, way, at) {
  return text.replace(LINE, (all, space, layout, how, which, exact = '', type, name, list = '') => {
    if (which !== way) return all;
    if (!at.has(name)) {
      if (at.closed) return list ? '' : `${space}${type} ${name} = ${type}(0.0);`; // the other half never writes it: is not used
      at.set(name, at.next ?? 0);
      at.next = (at.next ?? 0) + (SLOTS[type] ?? 1) * (list ? parseInt(list.slice(1), 10) : 1);
    }
    return `${space}layout(location = ${at.get(name)}) ${how}${which} ${exact}${type} ${name}${list};`;
  });
}

const flat = (types, members, prefix, base, out) => {
  for (const m of members) {
    const at = base + m.offset;
    const n = m.array?.[0];
    const inner = types[m.type];
    if (inner) {
      if (n) for (let i = 0; i < n; i++) flat(types, inner.members, `${prefix}${m.name}[${i}].`, at + i * m.array_stride, out);
      else flat(types, inner.members, `${prefix}${m.name}.`, at, out);
    } else out.push([prefix + m.name, at / 4, (m.array_stride ?? 0) / 4, (m.matrix_stride ?? 0) / 4]);
  }
  return out;
};

const MSL = ['--msl', '--msl-version', '20300', '--msl-ios', '--msl-decoration-binding', '--flip-vert-y', '--fixup-clipspace'];
const ESSL = ['--es', '--version', '300'];
async function translate(name, [corners, pixels]) {
  const cwd = join(room, name);
  mkdirSync(cwd);
  const does = (tool, ...a) => run(tool, a, { maxBuffer: 1 << 26, cwd }).then(({ stdout }) => stdout, (e) => { throw new Error(`${name}: ${e.stdout || e.stderr || e.message}`); });
  const pure = async (text, end) => {
    writeFileSync(join(cwd, `a.${end}`), text);
    return (await does('glslangValidator', '-E', `a.${end}`)).replace(/^\s*#version[^\n]*/m, '#version 310 es').replace(/^#extension[^\n]*multi_draw[^\n]*$/gm, '').replace(/^#line[^\n]*$/gm, '').replace(/\b(average|saturate|sample|texture2d|half|kernel|device|constant|thread)\b/g, '$1_of');
  };
  let [v, f] = (await Promise.all([pure(corners, 'vert'), pure(pixels, 'frag')])).map(single);
  const inputs = new Map();
  const between = new Map();
  v = number(number(v, 'in', inputs), 'out', between);
  between.closed = true;
  f = number(f, 'in', between);
  writeFileSync(join(cwd, 'b.vert'), v);
  writeFileSync(join(cwd, 'b.frag'), f);
  await does('glslangValidator', '-V', '-R', '-l', '--aml', '--amb', 'b.vert', 'b.frag');
  // block: bytes of all the values, the same for both halves; maps: { name: [which halves (1, 2 or both), number] }
  const one = { inputs: Object.fromEntries(inputs), block: 0, uses: 0, values: [], maps: {}, metal: [] };
  const { maps } = one;
  const essl = [];
  for (const [stage, end] of ['vert', 'frag'].entries()) {
    const j = JSON.parse(await does('spirv-cross', `${end}.spv`, '--reflect'));
    for (const i of j.inputs ?? []) if (!(stage ? between : inputs).has(i.name)) throw new Error(`${name}: ${i.name} has no number`);
    for (const b of j.ubos ?? []) {
      const values = flat(j.types, j.types[b.type].members, '', 0, []);
      const size = (b.block_size + 15) & ~15;
      if (one.uses & (1 << stage) || b.binding || (one.block && (one.block !== size || JSON.stringify(one.values) !== JSON.stringify(values)))) throw new Error(`${name}: not one block`);
      Object.assign(one, { block: size, uses: one.uses | (1 << stage), values });
    }
    one.metal.push(await does('spirv-cross', `${end}.spv`, ...MSL));
    for (const t of j.textures ?? []) {
      if (!one.metal[stage].includes(`[[texture(${t.binding})]]`)) continue; // asked for, but never looked at
      const m = (maps[t.name] ??= [0, t.binding]);
      if (m[1] !== t.binding) throw new Error(`${name}: ${t.name} is in two places`);
      m[0] |= 1 << stage;
    }
    if (check) essl.push(await does('spirv-cross', `${end}.spv`, ...ESSL));
  }
  library[name] = one;
  if (check) back[name] = essl;
}

const wanted = Object.entries(JSON.parse(readFileSync(from, 'utf8'))).filter(([name]) => !library[name] || (check && !back[name]));
const bad = [];
for (let i = 0; i < wanted.length; i += 4) await Promise.all(wanted.slice(i, i + 4).map((w) => translate(...w).catch((e) => bad.push(e.message))));
const lines = Object.keys(library).sort().map((name) => `${JSON.stringify(name)}:${JSON.stringify(library[name])}`);
writeFileSync(to, `{\n${lines.join(',\n')}\n}\n`);
if (check) writeFileSync(check, JSON.stringify(back));
console.log(`${wanted.length - bad.length} of ${wanted.length} translated, ${Object.keys(library).length} in the library`);
for (const b of bad) console.log(b.slice(0, 900));
process.exit(bad.length ? 1 : 0);
