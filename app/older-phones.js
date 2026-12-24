// What engines from before 2022 lack: a phone whose WebView was never updated,
// and iOS 15. Goes into the page of the phone apps, ahead of everything else.
const add = (on, name, value) => { if (!(name in on)) Object.defineProperty(on, name, { value, writable: true, configurable: true }); };

function at(i) {
  const n = Math.trunc(i) || 0;
  return this[n < 0 ? n + this.length : n];
}
for (const C of [Array, String, Object.getPrototypeOf(Uint8Array)]) add(C.prototype, 'at', at);
add(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k));
for (const C of [Element, Document, DocumentFragment]) add(C.prototype, 'replaceChildren', function (...nodes) {
  while (this.lastChild) this.removeChild(this.lastChild);
  this.append(...nodes);
});
add(CanvasRenderingContext2D.prototype, 'roundRect', function (x, y, w, h, radius) {
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  this.moveTo(x + r, y);
  this.arcTo(x + w, y, x + w, y + h, r);
  this.arcTo(x + w, y + h, x, y + h, r);
  this.arcTo(x, y + h, x, y, r);
  this.arcTo(x, y, x + w, y, r);
  this.closePath();
});
