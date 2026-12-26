// What a lap has to look like to get onto the board. The phones ride the laps
// themselves, so this only keeps out what cannot be true.
import { cleanLook, cleanName } from './room.js';

const MOST = 360; // points along a lap at most
export const PLACE = /^[a-z0-9-]{1,24}$/;

const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v));

// -> { lap } or { no: why }
export function judge(o) {
  const { course, real, ms, len, s, o: line, lead } = o || {};
  if (typeof course !== 'string' || !PLACE.test(course) || typeof real !== 'boolean') return { no: 'place' };
  // racing cars have a board of their own, 'monza-f1' beside 'monza'
  const car = course.endsWith('-f1');
  if ((cleanLook(o.look).bike === 'f1') !== car) return { no: 'place' };
  if (!Number.isInteger(ms) || ms < 20e3 || ms > 15 * 60e3) return { no: 'time' };
  if (!(len > 500 && len < 30e3) || len / (ms / 1000) > (car ? 80 : 62)) return { no: 'speed' }; // no lap is ridden at 223 km/h on average, or driven at 288
  if (!Array.isArray(s) || s.length < 20 || s.length > MOST || !numbers(s, s.length) || !numbers(line, s.length)) return { no: 'lap' };
  // the points are equally far apart, except that the last piece is what is left
  const step = len / (s.length - 1);
  for (let i = 1; i < s.length; i++) if (!(s[i] > s[i - 1]) || (i < s.length - 1 && step / (s[i] - s[i - 1]) > (car ? 115 : 95))) return { no: 'lap' };
  if (Math.abs(s[s.length - 1] - ms / 1000) > 0.25 || line.some((v) => Math.abs(v) > 40)) return { no: 'lap' };
  return { lap: { course, mode: real ? 'real' : 'easy', ms, name: cleanName(o.name), look: cleanLook(o.look), path: { t: ms / 1000, s: s.map((v) => +v.toFixed(3)), o: line.map((v) => +v.toFixed(2)), lead: Math.min(20, Math.max(0, +lead || 0)) } } };
}
