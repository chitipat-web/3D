// What the place itself sounds like: walls and stands that throw the engine's
// sound back, bridges one rides under, and the people. No page or audio here;
// engine-sound.js plays what hear() finds.
import { pitsOf } from './ride-ground.js';
import { ovalLine } from './ride-oval.js';

const { abs, cos, hypot, max, min, round, sign, sin, sqrt } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const RAIL = 0.16; // how much a steel rail and the trees behind it give back

export class Surroundings {
  constructor(track) {
    this.track = track;
    const { course = {}, step, length } = track;
    const pit = pitsOf(track);
    const S = pit.side;
    // stretches of wall: middle along the lap and half its length, side, metres
    // from the middle of the road, and how much of the sound comes back
    this.walls = [{ at: (pit.from + pit.to) / 2, half: (pit.to - pit.from) / 2, side: S, d: 10.2, k: course.over ? 0.85 : 0.7 }];
    this.people = [];
    const seats = (s, side, d, long, rows) => {
      const [x, z] = track.point(track.at(round(s / step)), side * d);
      this.people.push({ x, z, far: long / 2, many: sqrt((long * rows) / 900) });
    };
    if (course.over) seats(8, S, 34, 200, 20);
    else {
      this.walls.push({ at: 5, half: 75, side: -S, d: 21, k: 0.6 });
      seats(5, -S, 26, 150, 15);
    }
    for (const { corner, on = 0, at = 0, side = -1, away = 0, long, rows } of course.stands || []) {
      const c = track.corners?.[corner];
      const s = c ? ((c.a + c.b) / 2) * step + on : at;
      const by = c ? c.out : side;
      const d = max(track.wall(track.at(round(s / step)), by) + 5.5, away);
      this.walls.push({ at: s, half: long / 2, side: by, d: d + 2, k: 0.45 });
      seats(s, by, d + rows * 0.45, long, rows);
    }
    // what crosses overhead: along the lap, half as long as one is under it
    this.roofs = course.bridge ? [{ at: course.bridge, half: 2 }] : [];
    const oval = course.oval && ovalLine(track);
    if (oval) this.roofs.push({ at: oval.over.i * step, half: oval.half + 2 });
    this.length = length;
    this.now = { left: { wait: 0.06, k: 0 }, right: { wait: 0.06, k: 0 }, roof: 0, crowd: 0, pan: 0 };
  }

  // metres along the lap from b to a, the short way round
  #gap(a, b) {
    const d = (((a - b) % this.length) + this.length) % this.length;
    return d > this.length / 2 ? d - this.length : d;
  }

  // pos: where the bike is (track.locate); ear: where one listens, with the
  // direction to its right; near: metres from the ear to the engine; apart:
  // the ear is a microphone by the road
  hear(pos, ear, right, near, apart = false) {
    const { track, now } = this;
    const s = pos.i * track.step;
    // the right side of the road is to the ear's right when it looks along the lap
    const yaw = track.yaw[pos.i];
    const turned = right.x * sin(yaw) + right.z * cos(yaw) < 0 ? -1 : 1;
    for (const side of [-1, 1]) {
      let d = track.wall(pos.i, side);
      let k = RAIL;
      for (const w of this.walls) {
        if (w.side !== side) continue;
        const inside = clamp((w.half + 6 - abs(this.#gap(s, w.at))) / 12, 0, 1);
        if (inside * w.k > k) [d, k] = [w.d, inside * w.k];
      }
      const way = max(1.5, d - side * pos.off) * 2;
      const out = side * turned < 0 ? now.left : now.right;
      out.wait = clamp(way / 343, 0.005, 0.38);
      out.k = apart ? 0 : k * min(0.75, (1.6 * clamp(near, 2, 9)) / way);
    }
    now.roof = apart ? 0 : this.roofs.reduce((a, r) => max(a, clamp((r.half + 9 - abs(this.#gap(s, r.at))) / 9, 0, 1)), 0);
    let sum = 0;
    let pan = 0;
    for (const p of this.people) {
      const [x, z] = [p.x - ear.x, p.z - ear.z];
      const d = hypot(x, z);
      const k = p.many * min(1, (16 + p.far * 0.3) / max(1, d - p.far * 0.5)) ** 1.3;
      sum += k * k;
      pan += (k * k * (x * right.x + z * right.z)) / max(d, 1);
    }
    now.crowd = min(1.3, sqrt(sum));
    now.pan = sum > 1e-6 ? clamp(pan / sum, -1, 1) : 0;
    return now;
  }
}
