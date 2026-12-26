// The settings, over the title page or beside the ride, where each choice shows
// at once: picture, controls, sound and game.
import { settings, set, reset, onSet, LOOKS } from './settings.js';
import { figures } from './try-phone.js';

const $ = (sel) => document.querySelector(sel);
const el = (tag, more = {}, ...kids) => {
  const o = Object.assign(document.createElement(tag), more);
  o.append(...kids);
  return o;
};

// Each line: key, name, what it does, and its choices; or slide: a share of all;
// or neither: on or off. A key with a dot belongs to the ride, see `game`.
const car = () => document.documentElement.classList.contains('car'); // a car stands in the garage
const PAGES = [
  {
    id: 'picture', name: 'ภาพ', lines: [
      { key: 'fps', name: 'เฟรมต่อวินาที', note: (w) => (settings.fps === 120 && w.tired() ? `รอบล่าสุดไปไม่ถึง 120 จึงใช้ 60 (${w.tired()}) จะลองใหม่ทุกครั้งที่เข้าสนาม และอีกครั้งระหว่างขี่` : { auto: w.quickScreen ? '120 เมื่อเครื่องวาดไหว ไม่ไหวใช้ 60' : 'เลือกให้ตามจอ เน้นนิ่ง', 30: 'ประหยัดแบตที่สุด', 60: 'นิ่งที่สุด เหมาะกับทุกเครื่อง', 120: 'ลื่นที่สุดบนจอ 120 Hz แต่กินแบตและร้อนกว่า ถ้าเครื่องวาดไม่ทันจะกลับไป 60' })[settings.fps], of: [['auto', 'อัตโนมัติ'], [30, '30'], [60, '60'], [120, '120']] },
      { key: 'sharp', name: 'ความละเอียดภาพ', note: () => (settings.sharp === 'auto' ? 'คมเต็มจอเท่าที่เครื่องวาดได้นิ่ง' : settings.sharp === 1 ? 'ครบทุกจุดของจอ' : `${settings.sharp * 100}% ของจุดบนจอ`), of: [['auto', 'อัตโนมัติ'], [0.6, '60%'], [0.8, '80%'], [1, '100%']] },
      { key: 'hold', name: 'ลดความคมเองเมื่อวาดไม่ทัน', note: () => (settings.hold ? 'เฟรมนิ่งกว่า ภาพอาจนุ่มลงชั่วครู่' : 'คมคงที่ แต่เฟรมอาจตกบางช่วง') },
      { key: 'crisp', name: 'เน้นเส้นคม', of: [[0, 'ปิด'], [0.5, 'กลาง'], [1, 'มาก']] },
      { key: 'edges', name: 'ลบรอยหยักที่ขอบ', of: [[0, 'ปิด'], [2, '2×'], [4, '4×']] },
      { key: 'scene', name: 'ผิวและท้องฟ้าของสนาม', note: (w) => (w.riding() ? 'เห็นผลเมื่อเข้าสนามครั้งหน้า' : settings.scene === 'real' ? 'สแกนและถ่ายจากของจริง' : 'ภาพวาดแบบเดิม เบาเครื่องกว่า'), of: [['real', 'สมจริง'], ['drawn', 'แบบเดิม']] },
      { key: 'detail', name: 'รายละเอียดสนาม', note: (w) => (w.riding() ? 'เห็นผลเมื่อเข้าสนามครั้งหน้า' : 'ผิวถนน เงาไม้ ต้นไม้ และหญ้า'), of: [[0, 'น้อย'], [1, 'กลาง'], [2, 'สูงสุด']] },
      { key: 'shadow', name: 'ความคมของเงารถ', of: [[0, 'น้อย'], [1, 'กลาง'], [2, 'สูงสุด']] },
      { key: 'glow', name: 'แสงฟุ้งรอบไฟและแดด' },
      { key: 'rush', name: 'พื้นเบลอตามความเร็ว', note: () => (settings.rush ? 'ถนนใกล้ตัวลู่เป็นเส้นเหมือนถ่ายจากรถจริง' : 'เห็นเม็ดหินชัดทุกเฟรม') },
    ],
  },
  {
    id: 'hands', name: 'การบังคับ', touch: true, lines: [
      { key: 'steer', name: 'วิธีเลี้ยว', note: () => (settings.steer === 'pad' ? 'วางนิ้วบนแป้นแล้วเลื่อนซ้ายขวา' : 'กดปุ่มซ้ายหรือขวาค้างไว้'), of: [['pad', 'แป้นเลื่อน'], ['keys', 'ปุ่มซ้าย/ขวา']] },
      { key: 'turn', name: 'ความไวของการเลี้ยว', note: () => (settings.steer === 'pad' ? 'ยิ่งนุ่ม ยิ่งเลื่อนนิ้วได้ไกลกว่าจะเอียงสุด' : 'ยิ่งไว ยิ่งเอียงเร็วเมื่อกดค้าง'), of: [[0.7, 'นุ่มมาก'], [0.85, 'นุ่ม'], [1, 'กลาง'], [1.2, 'ไว'], [1.4, 'ไวมาก']] },
      { key: 'fine', name: 'ความละเอียดรอบกลางแป้น', note: () => ['เท่ากันเกือบตลอดทาง', 'เลื่อนน้อยคือเอียงทีละนิด', 'ละเอียดที่สุด แล้วแรงขึ้นช่วงท้าย'][settings.fine], of: [[0, 'น้อย'], [1, 'กลาง'], [2, 'มาก']] },
      { key: 'gas', name: 'คันเร่งและเบรก', note: () => (settings.gas === 'feel' ? 'แตะแล้วเลื่อนนิ้วขึ้นคือแรง เลื่อนลงคือผ่อน' : 'แตะตรงไหนก็สุดเสมอ'), of: [['feel', 'หนักเบาตามนิ้ว'], ['full', 'สุดเสมอ']] },
      { key: 'size', name: 'ขนาดปุ่ม', of: [[0.85, 'เล็ก'], [1, 'กลาง'], [1.15, 'ใหญ่'], [1.3, 'ใหญ่มาก']] },
      { key: 'clear', name: 'ความชัดของปุ่ม', of: [[0.5, 'จาง'], [0.75, 'กลาง'], [1, 'ชัด']] },
      { key: 'swap', name: 'สลับข้าง', note: () => (settings.swap ? 'คันเร่งซ้าย เลี้ยวขวา' : 'เลี้ยวซ้าย คันเร่งขวา') },
    ],
  },
  {
    id: 'sound', name: 'เสียง', lines: [
      { key: 'volume', name: 'เสียงทั้งหมด', slide: true },
      { key: 'engine', name: 'เครื่องยนต์และท่อ', slide: true },
      { key: 'wind', name: 'ลม ยาง และรอบสนาม', slide: true },
      { key: 'others', name: 'รถคันอื่น', slide: true },
    ],
  },
  {
    id: 'game', name: 'เกม', lines: [
      { key: '.mode', name: 'ฟิสิกส์', note: (w) => (w.game.mode.value() === 'real' ? (car() ? 'ยางลื่น หมุนได้ เบรกและคันเร่งมีน้ำหนัก' : 'ยางลื่น ล้มได้ เบรกและคันเร่งมีน้ำหนัก') : car() ? 'ไม่หมุน เลี้ยวง่าย' : 'ไม่ล้ม เลี้ยวง่าย'), of: [['real', 'สมจริง'], ['easy', 'ขี่ง่าย']] },
      { key: '.aids', name: 'กันล้อหมุนฟรีและ ABS', note: () => 'ช่วยกันล้อหมุนฟรีและล้อล็อก' },
      { key: '.light', name: 'แสงของวัน', of: (w) => w.game.light.list() },
      { key: '.rider', name: 'แสดงคนขี่' },
      { key: 'map', name: 'แสดงแผนที่สนาม' },
      { key: 'count', name: 'แสดงเฟรมเรตและความคม' },
    ],
  },
];

export class SettingsPage {
  // game: { mode, aids, light, rider: { value(), set(v), list?() } }; riding();
  // now(): a line on what is drawn at the moment; opened(on)
  constructor(ways) {
    this.ways = ways;
    this.box = $('#settings');
    this.at = 'picture';
    const tabs = $('#set-tabs');
    for (const p of PAGES) {
      if (p.touch && !ways.touch) continue;
      const b = el('button', { type: 'button', id: 'set-tab-' + p.id, textContent: p.name, onclick: () => this.#go(p.id) });
      b.setAttribute('role', 'tab');
      tabs.append(b);
    }
    $('#set-close').addEventListener('click', () => this.close());
    this.box.addEventListener('click', (e) => e.target === this.box && this.close());
    this.box.addEventListener('keydown', (e) => {
      e.stopPropagation(); // not to the bike
      if (e.key === 'Escape') this.close();
    });
    onSet(() => this.on && this.#show());
  }

  get on() {
    return !this.box.hidden;
  }

  open(at = this.at) {
    if (this.on) return this.#go(at);
    this.from = document.activeElement;
    this.box.hidden = false;
    this.#go(at);
    this.ways.opened?.(true);
    this.clock = setInterval(() => this.#tell(), 500);
    $('#set-close').focus({ preventScroll: true });
  }

  close() {
    if (!this.on) return false;
    this.box.hidden = true;
    clearInterval(this.clock);
    this.ways.opened?.(false);
    this.from?.focus?.({ preventScroll: true });
    return true;
  }

  #go(id) {
    this.at = id;
    this.page = PAGES.find((p) => p.id === id);
    for (const b of $('#set-tabs').children) b.setAttribute('aria-selected', String(b.id === 'set-tab-' + id));
    const list = $('#set-list');
    list.replaceChildren(...(id === 'picture' ? [this.#looks(), this.#trial(), ...this.#ride(), ...(this.ways.app ? [this.#metal()] : [])] : id === 'hands' ? [this.#hands()] : []), ...this.page.lines.map((q) => this.#line(q)), this.#foot());
    list.scrollTop = 0;
    this.#show();
  }

  #value(q) {
    return q.key[0] === '.' ? this.ways.game[q.key.slice(1)].value() : settings[q.key];
  }

  #choose(q, v) {
    if (q.key[0] === '.') {
      this.ways.game[q.key.slice(1)].set(v);
      this.#show();
    } else set({ [q.key]: v });
  }

  #line(q) {
    const words = el('span', {}, el('b', { textContent: q.name }), el('small'));
    const row = el('div', { className: 'set-line' }, words);
    row.dataset.key = q.key;
    if (q.slide) {
      const input = el('input', { type: 'range', min: 0, max: 100, step: 5, ariaLabel: q.name });
      input.addEventListener('input', () => this.#choose(q, input.value / 100));
      row.append(input, el('output'));
    } else if (q.of) {
      const set1 = el('span', { className: 'set-of' });
      set1.setAttribute('role', 'group');
      set1.setAttribute('aria-label', q.name);
      for (const [v, name] of typeof q.of === 'function' ? q.of(this.ways) : q.of) {
        const b = el('button', { type: 'button', textContent: name, onclick: () => this.#choose(q, v) });
        b.dataset.v = v;
        set1.append(b);
      }
      row.append(set1);
    } else {
      const b = el('button', { type: 'button', className: 'set-switch', onclick: () => this.#choose(q, !this.#value(q)) }, el('i'));
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-label', q.name);
      row.append(b);
      row.addEventListener('click', (e) => e.target.closest('button') || b.click());
    }
    return row;
  }

  // four ready mixes, the first thing one sees
  #looks() {
    return el('div', { className: 'set-looks' }, ...Object.entries(LOOKS).map(([id, look]) => {
      const b = el('button', { type: 'button', onclick: () => set({ look: id }) }, el('b', { textContent: look.name }), el('small', { textContent: look.note }));
      b.dataset.look = id;
      return b;
    }));
  }

  // measures this phone, and then offers what it can do
  #trial() {
    const { trial } = this.ways;
    const box = el('div', { className: 'set-trial' });
    const show = (busy = null) => {
      const r = trial.last();
      const go = el('button', { type: 'button', id: 'set-try', textContent: busy !== null ? `กำลังวัด ${Math.round(busy * 100)}%` : r ? 'วัดใหม่' : 'เริ่มวัด', disabled: busy !== null || !trial.can(), onclick: () => trial.run((k) => this.trial(k)).finally(() => this.trial()) });
      const words = el('span', {}, el('b', { textContent: 'วัดความแรงของเครื่องนี้' }), el('small', { textContent: !trial.can() ? 'วัดได้เมื่อไม่ได้แข่งกับเพื่อนหรือดูรีเพลย์' : r ? 'เลือกแบบที่ชอบ เกมจะตั้งค่าให้' : 'ลองวาดฉากจริงราว 5 วินาที แล้วบอกว่าภาพคมได้แค่ไหนที่ 60 และ 120 เฟรม ระหว่างนั้นรถจะหยุดนิ่ง' }));
      box.replaceChildren(words, go);
      if (!r || busy !== null) return;
      const offer = (rate) => {
        const sharp = Math.floor(r.best[rate] * 20) * 5;
        const b = el('button', { type: 'button', disabled: sharp < 50, onclick: () => trial.choose(rate, r.best[rate]) }, el('b', { textContent: `${rate} เฟรม` }), el('small', { textContent: sharp < 50 ? 'เครื่องวาดไม่ทัน' : sharp >= 100 ? 'คมเต็มจอ' : `คมราว ${sharp}%` }));
        b.dataset.rate = rate;
        b.setAttribute('aria-pressed', String(settings.fps === rate));
        return b;
      };
      box.append(el('div', { className: 'set-offers' }, ...trial.rates().map(offer)), el('p', { textContent: figures(r, trial.by) }));
    };
    this.trial = show; // the one that is on the page now
    show();
    return box;
  }

  // what the last ride was like, to be read off a picture of the screen (ride-record.js)
  #ride() {
    const lines = this.ways.lastRide?.();
    return lines ? [el('div', { className: 'set-trial', id: 'set-ride' }, el('span', {}, el('b', { textContent: 'การขี่ครั้งล่าสุดลื่นแค่ไหน' }), el('small', { textContent: 'เฟรมเรต ความคม และสิ่งที่เกมต้องรอ' })), ...lines.map((t) => el('p', { textContent: t })))] : [];
  }

  // who draws: the phone app itself (far.js), or the page
  #metal() {
    const { own, by, why, change } = this.ways.app;
    const go = el('button', { type: 'button', id: 'set-metal', textContent: own ? 'วาดแบบเดิม' : `ใช้ ${by}`, onclick: () => { go.disabled = true; change(); } });
    const now = own ? `แอปวาดเองด้วย ${by} ลื่นที่สุด ถ้าภาพผิดปกติให้กลับไปวาดแบบเดิม` : why ? `ตอนนี้วาดแบบเดิม เพราะ ${by} มีปัญหา: ${why}` : 'ตอนนี้วาดแบบเดิมผ่านหน้าเว็บ';
    return el('div', { className: 'set-trial' }, el('span', {}, el('b', { textContent: 'ตัววาดภาพ' }), el('small', { textContent: `${now} · เปลี่ยนแล้วเกมจะเปิดใหม่` })), go);
  }

  // the buttons as they will be, where the real ones cannot be seen
  #hands() {
    const v = el('div', { className: 'set-hands', ariaHidden: 'true' }, el('i', { className: 'pad' }, el('s')), el('i', { className: 'two' }, el('s'), el('s')));
    return v;
  }

  #foot() {
    const { id, lines } = this.page;
    return el('div', { className: 'set-foot' }, ...(id === 'picture' ? [el('p', { id: 'set-now' }), el('p', { textContent: 'ท้องฟ้า ผิวสนาม และหญ้า: ภาพถ่ายและสแกนจาก Poly Haven (CC0) · ผังสนามบุรีรัมย์และมอนซา: © OpenStreetMap contributors (ODbL) · ความสูงมอนซา: EU-DEM (Copernicus)' })] : []), el('button', {
      type: 'button', textContent: 'คืนค่าเริ่มต้นของหน้านี้',
      onclick: () => {
        const own = lines.map((q) => q.key).filter((k) => k[0] !== '.' && k in settings);
        if (id === 'picture') set({ look: 'auto', fps: 'auto', crisp: 0.5, rush: true, scene: 'real' });
        else reset(own);
      },
    }));
  }

  #show() {
    for (const row of $('#set-list').querySelectorAll('.set-line')) {
      const q = this.page.lines.find((x) => x.key === row.dataset.key);
      const v = this.#value(q);
      row.querySelector('small').textContent = q.note?.(this.ways) ?? '';
      for (const b of row.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === String(v)));
      row.querySelector('.set-switch')?.setAttribute('aria-checked', String(!!v));
      const input = row.querySelector('input');
      if (input) {
        if (+input.value !== Math.round(v * 100)) input.value = Math.round(v * 100);
        input.style.setProperty('--at', v);
        row.querySelector('output').textContent = v ? Math.round(v * 100) + '%' : 'ปิด';
      }
    }
    for (const b of $('#set-list').querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(b.dataset.look === settings.look));
    for (const b of $('#set-list').querySelectorAll('[data-rate]')) b.setAttribute('aria-pressed', String(+b.dataset.rate === settings.fps));
    const hands = $('#set-list .set-hands');
    if (hands) {
      hands.style.setProperty('--hand', settings.size);
      hands.style.opacity = 0.35 + 0.65 * settings.clear;
      hands.classList.toggle('swap', settings.swap);
      hands.classList.toggle('keys', settings.steer === 'keys');
    }
    this.#tell();
  }

  #tell() {
    const p = $('#set-now');
    if (p) p.textContent = this.ways.now();
  }
}
