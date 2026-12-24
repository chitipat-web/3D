// Sanity-check every mesh of the bikes: NaN/Inf positions or normals and
// zero-length normals. The light on one of those is no number, and the glow
// spreads that over the whole picture.  node tools/check-geometry.mjs [bike]
import { BIKES } from '../src/bikes.js';
import { useLayout } from '../src/layout.js';
import { buildBike } from '../src/models.js';

let bad = 0;
const check = (id) => (o) => {
  if (!o.isMesh) return;
  const g = o.geometry;
  const p = g.attributes.position;
  const n = g.attributes.normal;
  let nanP = 0;
  let nanN = 0;
  let zeroN = 0;
  for (let i = 0; i < p.count; i++) {
    if (!Number.isFinite(p.getX(i)) || !Number.isFinite(p.getY(i)) || !Number.isFinite(p.getZ(i))) nanP++;
    if (n) {
      const x = n.getX(i);
      const y = n.getY(i);
      const z = n.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) nanN++;
      else if (x * x + y * y + z * z < 1e-8) zeroN++;
    }
  }
  if (nanP || nanN || zeroN) {
    bad++;
    console.log(`${id} ${o.name.padEnd(22)} verts ${p.count}  NaN pos ${nanP}  NaN normal ${nanN}  zero normal ${zeroN}`);
  }
};
for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(BIKES)) {
  useLayout(id);
  buildBike(id).traverse(check(id));
}
console.log(bad ? `${bad} meshes with problems` : 'all meshes OK');
process.exit(bad ? 1 : 0);
