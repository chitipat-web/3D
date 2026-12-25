// How quick is this phone with this game? Draws the same moment over and over,
// whole and with things left out, and waits each time until the graphics card is
// through with it; then several in a row, as in the ride, where the page, the
// process that hands on its commands and the card itself work at the same time.
// From that: how sharp the picture can be at 60 and at 120.
const TURNS = [10, 3, 12]; // pictures for each; the first ones do not count: a phone gears up; and in a row
const FEW = [5, 2, 3]; // where a picture takes this long, ms:
const LONG = 60;
const READY = { 60: 14.2, 120: 7.1 }; // ms for a picture, with something to spare for corners and heat
const KEY = 'zx6r-ride-test';

// An iPhone tells the time in whole ms: the mean of several is finer than that.
// Without the slowest ones, where something else came between.
const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const mean = (a) => a.sort((x, y) => x - y).slice(0, Math.ceil(a.length * 0.75)).reduce((s, x, i, l) => s + x / l.length, 0);

// how sharp (0–1) for this rate, from { share, page, all, row } of some pictures:
// ms the page takes, until the card is through, and each of several in a row.
// alone: each goes to the screen by itself, and the next one waits for that (beat.js)
export function sharpness(list, rate, alone = false) {
  // what does not depend on the pixels, and what each of them takes
  const n = list.length;
  const [x, y] = [list.map((q) => q.share ** 2), list.map((q) => (alone ? q.all - q.page * 0.8 : q.row))];
  const [mx, my] = [x, y].map((a) => a.reduce((s, v) => s + v) / n);
  const slope = Math.max(0.05, x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0));
  const fixed = Math.max(0, my - slope * mx);
  // the page gets the next picture ready while the card is at this one
  if (middle(list.map((q) => q.page)) > READY[rate]) return 0;
  const left = READY[rate] - fixed;
  return left > 0 ? Math.min(1, Math.sqrt(left / slope)) : 0;
}

// stage: { over(), draw(), share(k), shadows(on), edges(n), shiny(on), show(what, on), size(), gl, alone }
// Gives { list, more: { name: ms }, best: { 60, 120 }, when, size }, or nothing
// when it was over before the end
export async function tryPhone(stage, tell = () => {}) {
  const { gl } = stage;
  const pixel = new Uint8Array(4);
  const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  let turns = TURNS;
  const time = async () => {
    const [page, all] = [[], []];
    for (let i = 0; i < turns[0] && !stage.over(); i++) {
      const t = performance.now();
      stage.draw();
      const own = performance.now() - t;
      wait();
      if (i >= turns[1]) {
        page.push(own);
        all.push(performance.now() - t);
      }
      // what is on the screen besides the picture wants its turn too
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
    if (stage.over()) return { page: 0, all: 0, row: 0 };
    const t = performance.now();
    for (let i = 0; i < turns[2]; i++) stage.draw();
    wait();
    return { page: mean(page), all: mean(all), row: (performance.now() - t) / turns[2] };
  };
  const steps = [
    ...[1, 0.75, 0.5, 0.2].map((share) => [String(Math.round(share * 100)), () => stage.share(share), () => {}, share]),
    ['ไม่ลบหยัก', () => stage.edges(0), () => stage.edges()],
    ['ไม่มีเงา', () => stage.shadows(false), () => stage.shadows(true)],
    ['ไม่สะท้อน', () => stage.shiny(false), () => stage.shiny(true)],
    ['ไม่มีรถเรา', () => stage.show('mine', false), () => stage.show('mine', true)],
    ['ไม่มีคู่แข่ง', () => stage.show('others', false), () => stage.show('others', true)],
    ['ไม่มีสนาม', () => stage.show('world', false), () => stage.show('world', true)],
    ['ไม่มีพื้น', () => stage.show('ground', false), () => stage.show('ground', true)],
    ['ไม่มีต้นไม้', () => stage.show('green', false), () => stage.show('green', true)],
    ['ไม่มีของข้างทาง', () => stage.show('things', false), () => stage.show('things', true)],
  ];
  const list = [];
  const more = {};
  stage.share(1);
  if ((await time()).all > LONG) turns = FEW;
  for (const [i, [name, on, off, share]] of steps.entries()) {
    tell((i + 1) / steps.length);
    if (!share) stage.share(1);
    on();
    try {
      const t = await time();
      if (share) list.push({ share, ...t });
      else more[name] = t.row;
    } finally {
      off();
    }
    if (stage.over()) return null;
  }
  const best = { 60: sharpness(list, 60, stage.alone), 120: sharpness(list, 120, stage.alone) };
  return { list, more, best, size: stage.size(), alone: stage.alone, when: Date.now() };
}

export function lastTry(by) {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    return r?.by === by && r.list?.length ? r : null;
  } catch {
    return null;
  }
}
export function keepTry(r, by) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...r, by }));
  } catch {} // storage can be blocked
}

// all figures in one line or two, to be read off a picture of the screen
export const figures = (r, by) => {
  const n = (v) => v.toFixed(1);
  return `v${by} · ${r.size.join('×')}${r.alone ? ' · ทีละภาพ' : ''} · หน้าเกม ${n(middle(r.list.map((q) => q.page)))} · รอทีละภาพ ${r.list.map((q) => n(q.all)).join('/')} · ต่อเนื่อง ${r.list.map((q) => `${Math.round(q.share * 100)}% ${n(q.row)}`).join(' · ')} · ${Object.entries(r.more).map(([k, v]) => `${k} ${n(v)}`).join(' · ')} ms`;
};
