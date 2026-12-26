// What can be changed on the racing car: its tyres and how steep its wings
// stand. For the pages it is what src/accessories.js is for the bikes.
import { bikeOf } from './bikes.js';
import { Kit } from './accessories.js';
import { paintF1 } from './f1.js';

const TRIM = { f1low: 0.1, f1high: -0.09 }; // rad that the flaps lie flatter
export const CAR_ITEMS = [
  { id: 'f1soft', group: 'wheels', one: 'tyre', name: 'ยางเนื้อนิ่ม (แดง)', note: 'เกาะถนนที่สุด วอร์มไว เหมาะกับการทำเวลา', see: 'side', ring: '#e8232a' },
  { id: 'f1hard', group: 'wheels', one: 'tyre', name: 'ยางเนื้อแข็ง (ขาว)', note: 'ทนที่สุดแต่เกาะน้อยลง ท้ายปัดง่ายขึ้นในโหมดสมจริง', see: 'side', ring: '#f2f3f4' },
  { id: 'f1low', group: 'body', one: 'wing', name: 'ปีกแบบแรงกดต่ำ', note: 'แฟลปปีกหน้าหลังเอนราบลง วิ่งทางตรงเร็วขึ้น แต่เข้าโค้งเร็วได้น้อยลง', see: 'rear34', wing: 0.25 },
  { id: 'f1high', group: 'body', one: 'wing', name: 'ปีกแบบแรงกดสูง', note: 'แฟลปปีกหน้าหลังตั้งชันขึ้น เกาะโค้งความเร็วสูงดีขึ้น แต่ทางตรงช้าลง', see: 'rear34', wing: 0.85 },
].map((q) => ({ hide: [], ...q }));

export class CarKit {
  constructor(car) {
    this.bike = car;
    this.items = CAR_ITEMS;
    this.on = new Set();
    this.parts = new Map(CAR_ITEMS.map((q) => [q.id, []])); // nothing has to be made
    this.color = 'gold';
    this.wheel = 'stock';
    this.number = car.userData.number;
    this.flaps = ['FrontFlap', 'RearFlap'].map((n) => car.getObjectByName(n)).map((o) => [o, o.rotation.z]);
  }

  make() {
    return [];
  }
  ready() {
    return true;
  }
  coloured() {
    return true;
  }
  // number: the race number to wear, 1 to 99
  set(ids, { number } = {}) {
    const want = String(number ?? '').replace(/[^0-9]/g, '').slice(0, 2);
    if (want && want !== this.number) {
      this.number = this.bike.userData.number = want;
      paintF1(this.bike, this.bike.userData.livery.id);
    }
    this.on = new Set();
    for (const id of ids) {
      const item = CAR_ITEMS.find((q) => q.id === id);
      if (!item) continue;
      for (const q of CAR_ITEMS) if (q.one === item.one) this.on.delete(q.id);
      this.on.add(id);
    }
    const by = [...this.on].reduce((s, id) => s + (TRIM[id] || 0), 0);
    for (const [o, at] of this.flaps) o.rotation.z = at + by;
    this.repaint();
  }

  // the tyres' ring tells which they are
  repaint() {
    this.bike.userData.tyres(this.on.has('f1soft') ? 'soft' : this.on.has('f1hard') ? 'hard' : 'medium');
  }
  lights() {}
  park() {}
  steer() {}
  spokes() {
    return [];
  }
}

export const kitFor = (bike, how) => (bikeOf(bike.userData.bike).car ? new CarKit(bike) : new Kit(bike, how));

// a picture of each for its button: a tyre, or a wing from the side
export function carPiece(id) {
  const q = CAR_ITEMS.find((o) => o.id === id);
  const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 224">${body}</svg>`)}`;
  const tyre = (c) => `<circle cx="180" cy="112" r="94" fill="#17181a"/><circle cx="180" cy="112" r="78" fill="none" stroke="${c}" stroke-width="9"/><circle cx="180" cy="112" r="56" fill="#2a2c30"/><circle cx="180" cy="112" r="55" fill="none" stroke="#55585e" stroke-width="3"/>${[0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => `<path d="M180 112L${(180 + 52 * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(112 + 52 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" stroke="#4a4d53" stroke-width="7"/>`).join('')}<circle cx="180" cy="112" r="13" fill="#d8a546"/>`;
  const wing = (k) => {
    const foil = (x, y, l, t, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0C${l * 0.2} ${t} ${l * 0.6} ${t * 0.9} ${l} 0C${l * 0.6} ${-t * 0.1} ${l * 0.2} ${-t * 0.35} 0 0" fill="#1fa39a" stroke="#d8a546" stroke-width="3"/></g>`;
    return `<path d="M64 40h224l14 132H92z" fill="#22252a" stroke="#4a4d53" stroke-width="3"/>${foil(96, 134, 118, 22, -8 - 14 * k)}${foil(206, 104 - 12 * k, 82, 15, -16 - 38 * k)}<path d="M20 70h34m-12-9l14 9-14 9M20 150h34m-12-9l14 9-14 9" fill="none" stroke="#8fd3ff" stroke-width="5"/>`;
  };
  if (q) return svg(q.ring ? tyre(q.ring) : wing(q.wing));
  return svg(tyre('#f6c81e'));
}
