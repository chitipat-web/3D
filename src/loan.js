// A bike of another kind than the one that is ridden, for as long as it takes to
// make the other riders' bikes from it (src/race.js).
import { withLayout } from './layout.js';
import { buildBike, paintBike, paintFor, scrapPaint } from './models.js';
import { Kit } from './accessories.js';

export class Loan {
  // rider: takes a seat on it in the other rider's leathers
  constructor(id, rider) {
    Object.assign(this, { id, rider, seat: rider.group.parent });
  }

  // look: see hooks.look in src/viewer.js; -> what make(bike) gives
  with({ paint, kit, color, wheel, number }, make) {
    const { id, rider } = this;
    return withLayout(id, () => {
      const its = paintFor(id, paint);
      if (this.bike) paintBike(this.bike, its);
      else {
        this.bike = buildBike(id, its);
        this.kit = new Kit(this.bike);
        this.kit.park(false);
      }
      this.kit.set(kit, { color, wheel, number });
      this.kit.repaint();
      rider.setLivery(its);
      this.bike.add(rider.group);
      try {
        return make(this.bike);
      } finally {
        this.seat.add(rider.group);
      }
    });
  }

  end() {
    if (this.bike) scrapPaint(this.bike, this.kit); // its shapes never got to the graphics card
  }
}
