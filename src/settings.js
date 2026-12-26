// What the player has set: the picture, the controls, the sound and the game.
// Kept on this device; whoever needs a value asks here, or listens for changes.
const KEY = 'zx6r-settings';

// small: a phone or tablet
let small = false;
export const useSmall = (on) => (small = on);

// The picture. sharp: share of the screen's own pixels, or 'auto'; hold: may go
// lower when the phone cannot keep up; edges: samples a pixel; detail: of the
// circuit and its surfaces, 0–2; shadow: 0–2.
export const LOOKS = {
  auto: { name: 'อัตโนมัติ', note: 'คมเท่าที่เครื่องวาดได้นิ่ง', sharp: 'auto', hold: true, edges: 4, glow: true, shadow: 1, detail: 1 },
  smooth: { name: 'ลื่นสุด', note: 'เบาเครื่อง แบตอยู่นาน', sharp: 0.6, hold: true, edges: 2, glow: false, shadow: 0, detail: 0 },
  even: { name: 'สมดุล', note: 'คมพอดี เครื่องไม่ร้อนมาก', sharp: 0.8, hold: true, edges: 4, glow: false, shadow: 1, detail: 1 },
  best: { name: 'สวยสุด', note: 'คมเต็มจอ ฉากละเอียดสุด', sharp: 1, hold: true, edges: 4, glow: true, shadow: 2, detail: 2 },
};
const PICTURE = ['sharp', 'hold', 'edges', 'glow', 'shadow', 'detail'];

const OWN = {
  // picture
  look: 'auto', // one of LOOKS, or 'own' for a mix of one's own
  fps: 'auto', // 30, 60, 120, or 'auto'
  crisp: 0.5,
  rush: true, // the ground close by drawn out by the speed
  scene: 'real', // the circuit from scans and photographs, or 'drawn' as it was before them
  // controls on the screen
  steer: 'pad', // 'pad': slide a finger, 'keys': two buttons
  turn: 1, // how much the steering gives for the same movement
  fine: 1, // how much finer it is round the middle, 0–2
  gas: 'feel', // 'feel': the higher the finger, the more; 'full': all or nothing
  size: 1,
  clear: 1, // how plainly the buttons are seen
  swap: false, // pedals on the left
  // sound, 0–1
  volume: 1,
  engine: 1,
  wind: 1,
  others: 1,
  // game
  map: true,
  count: false, // frames a second on the screen
};
const ALLOWED = {
  scene: ['real', 'drawn'],
  look: ['own', ...Object.keys(LOOKS)], fps: ['auto', 30, 60, 120], sharp: ['auto', 0.6, 0.8, 1], edges: [0, 2, 4], shadow: [0, 1, 2], detail: [0, 1, 2],
  steer: ['pad', 'keys'], gas: ['feel', 'full'], size: [0.85, 1, 1.15, 1.3], turn: [0.7, 0.85, 1, 1.2, 1.4], fine: [0, 1, 2], clear: [0.5, 0.75, 1], crisp: [0, 0.5, 1],
};
const fits = (key, v, like) => (ALLOWED[key] ? ALLOWED[key].includes(v) : typeof v === typeof like && (typeof v !== 'number' || (v >= 0 && v <= 1)));

const now = { ...OWN };
for (const k of PICTURE) now[k] = LOOKS.auto[k];
let kept = null;
try {
  kept = JSON.parse(localStorage.getItem(KEY));
} catch {} // storage can be blocked
if (kept && typeof kept === 'object') for (const k of Object.keys(now)) if (k in kept && fits(k, kept[k], now[k])) now[k] = kept[k];
if (LOOKS[now.look]) for (const k of PICTURE) now[k] = LOOKS[now.look][k];

const ears = new Set();
// f(names of what has changed)
export const onSet = (f) => ears.add(f);
export const settings = new Proxy(now, { set() { throw new Error('use set()'); } });

function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {}
}

export function set(more) {
  const next = { ...more };
  if (LOOKS[next.look]) for (const k of PICTURE) next[k] = LOOKS[next.look][k];
  else if (PICTURE.some((k) => k in next)) {
    // a mix that is one of the ready ones goes by its name
    const all = { ...now, ...next };
    next.look = Object.keys(LOOKS).find((id) => PICTURE.every((k) => LOOKS[id][k] === all[k])) ?? 'own';
  }
  const names = Object.keys(next).filter((k) => k in now && fits(k, next[k], now[k]) && now[k] !== next[k]);
  if (!names.length) return;
  for (const k of names) now[k] = next[k];
  keep();
  for (const f of ears) f(new Set(names));
}
export const reset = (keys = Object.keys(OWN)) => set(Object.fromEntries(keys.map((k) => [k, OWN[k]])));

// what a computer has room for, a phone does without unless asked
export const detail = () => (now.look === 'auto' && !small ? 2 : now.detail);
export const shadows = () => [1024, small ? 1536 : 2048, small ? 2048 : 3072][now.shadow];
