// Losing the graphics card. A phone takes it away when it runs short of memory,
// and not everything comes back by itself. So the page starts again, the second
// time in a row with a lighter picture; after the third it waits to be asked.
import { choose } from './beat.js';
export const PICTURE = 'zx6r-ride-picture'; // where the chosen picture quality is kept
const LOST = 'zx6r-lost';
let starting = false;
export function startAgain() {
  if (starting) return;
  starting = true;
  let times = 1;
  try {
    const last = JSON.parse(sessionStorage.getItem(LOST));
    if (last && Date.now() - last.at < 300000) times = last.times + 1;
    sessionStorage.setItem(LOST, JSON.stringify({ at: Date.now(), times }));
    if (times > 1) {
      localStorage.setItem(PICTURE, JSON.stringify({ mode: 'smooth', at: 0 }));
      choose(false); // 60 pictures a second will do
    }
  } catch {
    times = 3; // no way to count: do not go round in circles
  }
  const box = document.querySelector('#lost');
  box.hidden = false;
  if (times < 3) {
    const go = () => (document.hidden ? document.addEventListener('visibilitychange', go, { once: true }) : location.reload());
    setTimeout(go, 1200);
  } else {
    box.querySelector('small').textContent = 'เครื่องอาจเหลือหน่วยความจำน้อย ลองปิดแอปอื่นก่อน แล้วกดเปิดใหม่';
    const again = document.querySelector('#lost-again');
    again.addEventListener('click', () => location.reload());
    again.hidden = false;
  }
}
