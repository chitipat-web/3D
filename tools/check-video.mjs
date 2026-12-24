// Checks the video files of the replay: every picture and every bit of sound
// must be found again where the list of contents says, at the right time, for
// each kind of sound, with pictures left out and with pictures packed in
// another order than they are shown in.
//   node tools/check-video.mjs
import { Mp4 } from '../src/mp4.js';

let bad = 0;
const ok = (good, m) => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'FAIL', m);
};
let seed = 7;
const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
const data = (n) => Uint8Array.from({ length: n }, () => rnd(256));

// ---- a reader of its own
const HOLDS = { moov: 0, trak: 0, edts: 0, mdia: 0, minf: 0, dinf: 0, stbl: 0, stsd: 8, dref: 8, avc1: 78, vp09: 78, mp4a: 28, Opus: 28, sowt: 28 };
function read(file) {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const type = (at) => String.fromCharCode(...file.subarray(at, at + 4));
  const walk = (from, to, depth = 0) => {
    const list = [];
    let at = from;
    while (at < to) {
      const size = v.getUint32(at);
      if (size < 8 || at + size > to) throw new Error(`box ${type(at + 4)} at ${at} does not fit`);
      const b = { type: type(at + 4), at: at + 8, end: at + size };
      if (b.type in HOLDS) b.list = walk(b.at + HOLDS[b.type], b.end, depth + 1);
      list.push(b);
      at += size;
    }
    return list;
  };
  const top = walk(0, file.length);
  const find = (list, path) => path.split('/').reduce((l, n) => (l?.list ?? l)?.find?.((b) => b.type === n), list);
  const rows = (b, wide) => Array.from({ length: v.getUint32(b.at + 4) }, (_, i) => Array.from({ length: wide }, (_, k) => v.getUint32(b.at + 8 + (i * wide + k) * 4)));
  const tracks = find(top, 'moov').list.filter((b) => b.type === 'trak').map((trak) => {
    const get = (p) => find(trak.list, p);
    const stbl = get('mdia/minf/stbl').list;
    const box = (n) => stbl.find((b) => b.type === n);
    const same = v.getUint32(box('stsz').at + 4);
    const count = v.getUint32(box('stsz').at + 8);
    const sizes = Array.from({ length: count }, (_, i) => same || v.getUint32(box('stsz').at + 12 + i * 4));
    const lasts = rows(box('stts'), 2).flatMap(([n, d]) => new Array(n).fill(d));
    const late = box('ctts') ? rows(box('ctts'), 2).flatMap(([n, d]) => new Array(n).fill(d)) : new Array(count).fill(0);
    const keys = box('stss') && new Set(rows(box('stss'), 1).flat());
    const elst = get('edts/elst');
    const skip = elst ? v.getInt32(elst.at + 12) : 0;
    const rate = v.getUint32(get('mdia/mdhd').at + 12);
    const per = rows(box('stsc'), 3);
    const samples = [];
    let time = 0;
    rows(box('stco'), 1).forEach(([start], chunk) => {
      const n = per.filter(([first]) => first <= chunk + 1).pop()[1];
      let at = start;
      for (let i = 0; i < n; i++) {
        const k = samples.length;
        samples.push({ at, size: sizes[k], time: (time + late[k] - skip) / rate, key: !keys || keys.has(k + 1) });
        at += sizes[k];
        time += lasts[k];
      }
    });
    return { kind: type(get('mdia/hdlr').at + 8), entry: find(trak.list, 'mdia/minf/stbl/stsd').list[0], samples, count, times: lasts.length, long: time / rate, shows: v.getUint32(get('tkhd').at + 20) / 1000, rate };
  });
  return { top, tracks, v, file, name: type(8) };
}
const whole = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.byteLength), 0);
  return out;
};

// ---- as the browser would deliver it
function film({ kind, fps = 60, seconds = 3.4, drop = [], order = null, skip = 0, codec = 'avc1.64002a' }) {
  const n = Math.round(seconds * fps);
  let pictures = Array.from({ length: n }, (_, i) => [data(200 + rnd(900)), Math.round((i * 1e6) / fps), i % (2 * fps) === 0]).filter((_, i) => !drop.includes(i));
  if (order) pictures = order(pictures);
  const audio = kind && { kind, rate: 48000, channels: 2, bitrate: 192000, skip };
  const m = new Mp4({ codec, width: 1080, height: 1920, description: data(41), colorSpace: { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: true } }, audio);
  for (const p of pictures) m.picture(...p);
  const length = { aac: 1024, opus: 960, pcm: 24000 }[kind];
  const sounds = kind ? Array.from({ length: Math.ceil((seconds * 48000 + skip) / length) }, () => (kind === 'pcm' ? data(length * 4) : data(100 + rnd(400)))) : [];
  for (const s of sounds) m.sound(s, length);
  return { file: read(whole(m.finish(seconds))), pictures, sounds, seconds, length, fps, skip };
}
const same = (file, s, d) => s.size === d.length && d.every((x, i) => file[s.at + i] === x);

// three pictures in turn wait for the one after them
const mixed = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 4) out.push(...[list[i + 3], list[i], list[i + 1], list[i + 2]].filter(Boolean));
  return [list[0], ...out.filter((p) => p !== list[0])];
};
for (const [what, how] of [
  ['H.264 and AAC', { kind: 'aac' }],
  ['H.264 and Opus', { kind: 'opus', skip: 312 }],
  ['plain sound, for older iPhones', { kind: 'pcm', fps: 30 }],
  ['VP9 without sound', { kind: null, codec: 'vp09.00.41.08' }],
  ['pictures left out', { kind: 'aac', drop: [5, 6, 90, 203] }],
  ['packed in another order', { kind: 'aac', order: mixed }],
  ['a minute', { kind: 'aac', seconds: 60 }],
]) {
  const { file: f, pictures, sounds, seconds, length, fps, skip } = film(how);
  const [video, audio] = f.tracks;
  ok(f.top.map((b) => b.type).join() === 'ftyp,moov,mdat' && f.name === (how.kind === 'pcm' ? 'qt  ' : 'isom'), `${what}: ${f.top.map((b) => b.type).join(', ')}, ${(f.file.length / 1024).toFixed(0)} KB`);
  const found = pictures.every(([d], i) => same(f.file, video.samples[i], d));
  const timed = pictures.every(([, t, key], i) => Math.abs(video.samples[i].time - t / 1e6) < 2e-5 && video.samples[i].key === key);
  ok(video.count === pictures.length && video.times === video.count && found && timed, `  ${video.count} pictures found, each at its time`);
  ok(Math.abs(video.shows - seconds) < 2e-3 && (how.order || Math.abs(video.long - seconds) < 1e-3), `  lasts ${video.shows} s`);
  if (!how.kind) {
    ok(f.tracks.length === 1, '  silent');
    continue;
  }
  let good = audio.kind === 'soun' && audio.rate === 48000;
  if (how.kind === 'pcm') {
    const size = 4;
    sounds.forEach((d, i) => (good &&= [0, 1, length - 1].every((k) => same(f.file, audio.samples[i * length + k], d.subarray(k * size, k * size + size)) && Math.abs(audio.samples[i * length + k].time - (i * length + k) / 48000) < 1e-6)));
  } else sounds.forEach((d, i) => (good &&= same(f.file, audio.samples[i], d) && Math.abs(audio.samples[i].time - (i * length - skip) / 48000) < 1e-6));
  ok(good && Math.abs(audio.shows - (sounds.length * length - skip) / 48000) < 2e-3, `  ${audio.count} pieces of sound found, each at its time`);
  // nothing in the file twice, nothing left over
  const parts = [...video.samples, ...audio.samples].sort((a, b) => a.at - b.at);
  const mdat = f.top[2];
  let at = mdat.at;
  ok(parts.every((p) => (p.at === at) && (at += p.size)) && at === mdat.end, '  one after the other to the end');
  // sound and pictures of the same moment are close together
  const apart = Math.max(...video.samples.map((p) => { const a = audio.samples.find((s) => s.time >= p.time - 1e-6); return a ? Math.abs(a.at - p.at) : 0; }));
  ok(apart < 1.3e6, `  sound at most ${(apart / 1024).toFixed(0)} KB from its picture`);
}
{ // what tells a player that this is AAC, 48 kHz, stereo
  const { file: f } = film({ kind: 'aac', seconds: 1 });
  const e = f.tracks[1].entry;
  const b = f.file.subarray(e.at, e.end);
  const at = b.findIndex((x, i) => x === 5 && b[i + 1] === 2 && b[i - 13] === 0x40);
  ok(at > 0 && b[at + 2] === 0x11 && b[at + 3] === 0x90, `AAC described as ${[b[at + 2], b[at + 3]].map((x) => x?.toString(16))}`);
  let p = 28 + 12; // the descriptions fit into each other
  ok(b[p] === 3 && p + 2 + b[p + 1] === b.length, 'and to the last byte');
}
console.log(bad ? `${bad} FAILED` : 'all good');
process.exit(bad ? 1 : 0);
