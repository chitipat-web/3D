// A room of one's own, for a race against computer riders: the same rules as
// on the server (server/src/room.js), but in here and without a network.
import { Room } from '../server/src/room.js';

export class Solo {
  // me: { name, look, race }; on: { room(view) }
  constructor(me, on) {
    this.on = on;
    this.open = true;
    this.away = 0; // ms the page was out of sight: the race waits
    this.gone = null;
    this.look = () => this.hold(document.hidden);
    document.addEventListener('visibilitychange', this.look);
    this.room = new Room({
      send: (id, m) => Promise.resolve().then(() => this.over || (m.t === 'room' && this.on.room(m))),
      drop() {},
    });
    this.room.join({ key: 'me', make: true, can: 1, ...me }, this.now());
  }

  // the race waits
  hold(on) {
    if (on) this.gone ??= performance.now();
    else if (this.gone !== null) {
      this.away += performance.now() - this.gone;
      this.gone = null;
      this.#check();
    }
  }

  now() {
    return (this.gone ?? performance.now()) - this.away;
  }

  send(m) {
    if (this.over || typeof m === 'string') return true; // nobody to tell where the bikes are
    this.room.hear(0, m, this.now());
    this.#check();
    return true;
  }

  #check() {
    clearTimeout(this.soon);
    const now = this.now();
    const next = this.over ? 0 : this.room.next(now);
    if (next) this.soon = setTimeout(() => {
      const { phase } = this.room.state;
      this.room.check(this.now());
      if (this.room.state.phase !== phase) this.room.tell();
      this.#check();
    }, next - now);
  }

  wake() {}
  close() {
    this.over = true;
    clearTimeout(this.soon);
    document.removeEventListener('visibilitychange', this.look);
  }
}
