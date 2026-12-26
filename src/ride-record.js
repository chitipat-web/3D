// What the last ride was like, second by second: how many pictures, how sharp, how
// much the graphics card and the page had to do, and why the picture got softer.
// Read off one picture of the settings page, it says where a phone has to wait.
const KEY = 'zx6r-ride-record';
const MOST = 6; // moments that are told

const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
const high = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const percent = (v) => `${Math.round(v * 100)}%`;

export class RideRecord {
  constructor(by) {
    this.by = by;
    this.start('');
  }

  start(where) {
    this.where = where;
    this.list = [];
    this.falls = [];
    this.last = null;
  }

  // q: { fps, fast, share, work, own, busy, late, uneven, heat, why }; those after work only
  // where the app says so. heat: 0–3; why: 120 was given up
  add(q) {
    this.list.push(q);
    if (this.list.length > 1800) this.list.shift();
    const { last } = this;
    this.last = q;
    if (!last || !(q.share < last.share - 0.01 || (last.fast && !q.fast))) return;
    this.falls.push({ t: this.list.length, from: last.share, to: q.share, slow: last.fast && !q.fast, busy: last.busy, work: last.work, late: last.late, why: q.why });
  }

  // the ride so far, if it is long enough to say anything; size: of the picture
  sum(size) {
    const { list, falls, by, where } = this;
    if (list.length < 15) return null;
    const of = (k) => list.map((q) => q[k]).filter((v) => v !== undefined && v !== null);
    const some = (k) => (of(k).length ? [mean(of(k)), high(of(k))] : null);
    return {
      by, where, size, seconds: list.length, quick: mean(list.map((q) => +q.fast)), fps: mean(of('fps')), least: Math.min(...of('fps')),
      share: [Math.min(...of('share')), mean(of('share')), Math.max(...of('share'))], work: some('work'), own: some('own'), busy: some('busy'),
      late: of('late').length ? mean(of('late')) : null, uneven: of('uneven').length ? mean(of('uneven')) : null, heat: of('heat').length ? Math.max(...of('heat')) : null,
      many: falls.length, falls: falls.slice(-MOST),
    };
  }

  // kept once it is over
  end(size) {
    const r = this.sum(size);
    this.start('');
    if (!r) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(r));
    } catch {} // storage can be blocked
  }
}

export function lastRide(by) {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    return r?.by === by && r.seconds > 0 ? r : null;
  } catch {
    return null;
  }
}

// in words and figures, a line for each
export function rideLines(r, card = 'การ์ดจอ') {
  const ms = ([a, b]) => `${a.toFixed(1)} (ช่วงหนัก ${b.toFixed(1)}) ms`;
  const lines = [
    `v${r.by} · ${r.where} · ${clock(r.seconds)} · ${r.size.join('×')}`,
    `เฉลี่ย ${r.fps.toFixed(0)} fps (ต่ำสุด ${r.least.toFixed(0)}) · โหมด 120 อยู่ ${percent(r.quick)} ของเวลา · คม ${percent(r.share[1])} (${percent(r.share[0])}–${percent(r.share[2])})`,
    [
      r.busy && `${card} ทำงาน ${percent(r.busy[0])} ของเวลา (ช่วงหนัก ${percent(r.busy[1])})`,
      `หน้าเกม ${ms(r.work)}`,
      r.own && `แอป ${ms(r.own)}`,
      r.late !== null && `ขาด ${r.late.toFixed(1)} ภาพ/วินาที`,
      r.uneven !== null && `ไม่ตรงจังหวะ ${r.uneven.toFixed(1)}`,
      r.heat !== null && `ความร้อน ${r.heat}/3`,
    ].filter(Boolean).join(' · '),
  ];
  if (r.many) lines.push(`ลดงานลง ${r.many} ครั้ง: ${r.falls.map((f) => `${clock(f.t)} ${f.slow ? '120→60' : `${percent(f.from)}→${percent(f.to)}`} (${[f.busy !== undefined && f.busy !== null && `การ์ดจอ ${percent(f.busy)}`, `หน้าเกม ${f.work.toFixed(1)} ms`, f.late > 0 && `ขาด ${Math.round(f.late)}`, f.slow && f.why].filter(Boolean).join(', ')})`).join(' · ')}`);
  return lines;
}
