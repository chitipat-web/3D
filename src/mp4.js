// Puts compressed pictures and sound together into one .mp4 file, with the list
// of contents at the front so that it starts playing while it is still loading.
// Knows nothing about the page: also runs in node (tools/check-video.mjs).
const TICKS = 90000; // a second, for the pictures
const GROUP = 0.5; // seconds of pictures, then the same of sound, and so on

const u8 = (n) => [n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (s) => Array.from(s, (c) => c.charCodeAt(0));
const none = (n) => new Array(n).fill(0);
const box = (type, ...parts) => {
  const body = parts.flat();
  return u32(body.length + 8).concat(text(type), body);
};
const full = (type, version, flags, ...parts) => box(type, u32((version << 24) | flags), ...parts);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);

// 5, 5, 5, 7 -> [[3, 5], [1, 7]]
function runs(list) {
  const out = [];
  for (const v of list) {
    const last = out[out.length - 1];
    if (last && last[1] === v) last[0]++;
    else out.push([1, v]);
  }
  return out;
}
const table = (rows) => u32(rows.length).concat(rows.flat().flatMap(u32));

const COLOUR = {
  primaries: { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 },
  transfer: { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 },
  matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 },
};

// What tells a player how to unpack the pictures.
function pictureEntry({ codec, width, height, description, colorSpace: c }) {
  const colour = [COLOUR.primaries[c?.primaries], COLOUR.transfer[c?.transfer], COLOUR.matrix[c?.matrix]];
  const known = colour.every((n) => n !== undefined);
  const kind = codec.slice(0, 4);
  let how;
  if (kind === 'vp09') {
    const [, profile, level, depth] = codec.split('.').map(Number);
    how = full('vpcC', 1, 0, u8(profile), u8(level), u8((depth << 4) | (1 << 1) | (c?.fullRange ? 1 : 0)), known ? colour : [2, 2, 2], u16(0));
  } else how = box('avcC', Array.from(description));
  return box(
    kind, none(6), u16(1), none(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), none(32), u16(24), u16(0xffff),
    how, known ? box('colr', text('nclx'), colour.flatMap(u16), u8(c.fullRange ? 128 : 0)) : []
  );
}

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000];
// And the sound: 'aac', 'opus', or 'pcm' for no compression at all.
function soundEntry({ kind, rate, channels, bitrate, skip }) {
  const head = [none(6), u16(1), none(8), u16(channels), u16(16), none(4), u32(rate * 65536)];
  if (kind === 'pcm') return box('sowt', ...head);
  if (kind === 'opus') return box('Opus', ...head, box('dOps', u8(0), u8(channels), u16(skip), u32(rate), u16(0), u8(0)));
  // written here, as some browsers describe their own AAC wrongly
  const conf = u16((2 << 11) | (RATES.indexOf(rate) << 7) | (channels << 3));
  const tag = (n, ...body) => {
    const b = body.flat();
    return [n, b.length].concat(b);
  };
  const decoder = tag(4, u8(0x40), u8(0x15), none(3), u32(bitrate), u32(bitrate), tag(5, conf));
  return box('mp4a', ...head, full('esds', 0, 0, tag(3, u16(0), u8(0), decoder, tag(6, u8(2)))));
}

export class Mp4 {
  // video: { codec, width, height, description, colorSpace }
  // audio: { kind, rate, channels, bitrate, skip: samples before the sound begins }, or null
  constructor(video, audio = null) {
    this.video = video;
    this.audio = audio;
    this.pictures = []; // in the order they are unpacked
    this.sounds = [];
  }

  // at: microseconds
  picture(data, at, key) {
    this.pictures.push({ data, show: Math.round((at * TICKS) / 1e6), key });
  }

  // length: how many samples it holds
  sound(data, length) {
    this.sounds.push({ data, length });
  }

  // The file in pieces, for a Blob. seconds: how long the pictures last.
  finish(seconds) {
    const { pictures: P, sounds: S, video, audio } = this;
    const end = Math.round(seconds * TICKS);
    // Pictures can be packed in another order than they are shown in: then
    // unpacking runs ahead by as much as that needs.
    const order = P.map((p) => p.show).sort((a, b) => a - b);
    const ahead = Math.max(0, ...P.map((p, i) => order[i] - p.show));
    const lasts = order.map((t, i) => Math.max(1, (order[i + 1] ?? Math.max(end, t + 1)) - t));
    const late = P.map((p, i) => p.show - order[i] + ahead);

    // groups of both, in turn
    const groups = [];
    let [p, s, heard] = [0, 0, 0];
    for (let t = GROUP; p < P.length || s < S.length; t += GROUP) {
      const a = [];
      while (p < P.length && order[p] < t * TICKS) a.push(P[p++]);
      if (a.length) groups.push({ of: 'video', list: a, count: a.length });
      const b = [];
      let count = 0;
      while (s < S.length && heard < t * audio.rate) {
        heard += S[s].length;
        count += audio.kind === 'pcm' ? S[s].length : 1;
        b.push(S[s++]);
      }
      if (b.length) groups.push({ of: 'audio', list: b, count });
    }

    const raw = audio?.kind === 'pcm'; // only in QuickTime's own kind of file
    const type = raw ? box('ftyp', text('qt  '), u32(0x200), text('qt  ')) : box('ftyp', text('isom'), u32(512), text('isomiso2mp41'), text(video.codec.startsWith('avc1') ? 'avc1' : 'iso6'));
    const born = Math.floor(Date.now() / 1000) + 2082844800; // counted from 1904
    const ms = (n, rate) => Math.round((n / rate) * 1000);
    const long = ms(end, TICKS);
    const all = Math.max(long, audio ? ms(heard - (audio.skip || 0), audio.rate) : 0);

    const track = (id, name, rate, length, shows, entry, times, sizes, offsets, start) => {
      const sound = name === 'soun';
      const mine = groups.filter((g) => (g.of === 'audio') === sound);
      const perGroup = [];
      mine.forEach((g, i) => {
        if (perGroup[perGroup.length - 1]?.[1] !== g.count) perGroup.push([i + 1, g.count, 1]);
      });
      return box(
        'trak',
        full('tkhd', 0, 3, u32(born), u32(born), u32(id), u32(0), u32(shows), none(8), u16(0), u16(0), u16(sound ? 256 : 0), u16(0), MATRIX, u32(sound ? 0 : video.width * 65536), u32(sound ? 0 : video.height * 65536)),
        start ? box('edts', full('elst', 0, 0, u32(1), u32(shows), u32(start), u32(0x10000))) : [],
        box(
          'mdia',
          full('mdhd', 0, 0, u32(born), u32(born), u32(rate), u32(length), u16(0x55c4), u16(0)),
          full('hdlr', 0, 0, raw ? text('mhlr') : u32(0), text(name), none(12), text(sound ? 'Sound' : 'Pictures'), u8(0)),
          box(
            'minf',
            sound ? full('smhd', 0, 0, u32(0)) : full('vmhd', 0, 1, none(8)),
            box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
            box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, table(runs(times))), ...sizes, full('stsc', 0, 0, table(perGroup)), full('stco', 0, 0, table(offsets.filter((o) => (o.of === 'audio') === sound).map((o) => [o.at]))))
          )
        )
      );
    };
    const contents = (from) => {
      let at = from;
      const offsets = groups.map((g) => {
        const o = { of: g.of, at };
        for (const q of g.list) at += q.data.byteLength;
        return o;
      });
      this.bytes = at;
      const keys = P.map((q, i) => (q.key ? i + 1 : 0)).filter(Boolean);
      const parts = [
        full('mvhd', 0, 0, u32(born), u32(born), u32(1000), u32(all), u32(0x10000), u16(0x100), none(10), MATRIX, none(24), u32(3)),
        track(1, 'vide', TICKS, end, long, pictureEntry(video), lasts, [
          ahead ? full('ctts', 0, 0, table(runs(late))) : [],
          full('stss', 0, 0, table(keys.map((k) => [k]))),
          full('stsz', 0, 0, u32(0), table(P.map((q) => [q.data.byteLength]))),
        ], offsets, ahead),
      ];
      if (audio && S.length) {
        const list = raw ? new Array(heard).fill(1) : S.map((q) => q.length);
        const size = raw ? full('stsz', 0, 0, u32(2 * audio.channels), u32(heard)) : full('stsz', 0, 0, u32(0), table(S.map((q) => [q.data.byteLength])));
        parts.push(track(2, 'soun', audio.rate, heard, ms(heard - (audio.skip || 0), audio.rate), soundEntry(audio), list, [size], offsets, audio.skip || 0));
      }
      return box('moov', ...parts);
    };
    const { length } = contents(0); // the same size wherever the pictures start
    const start = type.length + length + 8;
    const moov = contents(start);
    return [new Uint8Array(type.concat(moov, u32(this.bytes - start + 8), text('mdat'))), ...groups.flatMap((g) => g.list.map((q) => q.data))];
  }
}
