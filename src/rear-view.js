// The glass of the mirrors. Seen by the rider on the circuit it shows what is
// behind, from a picture drawn for it (src/ride-rear.js); everywhere else it is
// chrome like any other.
import * as THREE from 'three';

// What a glass shows, as slopes seen from the bike looking back: outward from
// its inner to its outer edge, and from its lower edge to its upper one.
export const OUT = [-0.05, 0.37];
export const HIGH = [-0.115, 0.105];

export const rear = {
  uRear: { value: null },
  uRearIs: { value: 0 }, // 1 while there is a picture
};

export function rearGlass(m) {
  m.userData.uv = true; // see wants() in ride-light.js
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, rear);
    sh.vertexShader = `varying vec2 vGlass;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlass = uv;')}`;
    sh.fragmentShader = `varying vec2 vGlass;\nuniform sampler2D uRear;\nuniform float uRearIs;\n${sh.fragmentShader.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
      if ( uRearIs > 0.0 && vGlass.x != 0.0 ) {
        // the glass bends a little more towards its outer edge
        float o = abs( vGlass.x ) - 2.0;
        float out1 = mix( ${OUT[0].toFixed(3)}, ${OUT[1].toFixed(3)}, 0.5 + 0.5 * o );
        float up = mix( ${HIGH[0].toFixed(3)}, ${HIGH[1].toFixed(3)}, 0.5 + 0.5 * vGlass.y );
        // looking back, the bike's right is on the left
        vec2 at = vec2( 0.5 - 0.5 * sign( vGlass.x ) * out1 / ${Math.max(...OUT).toFixed(3)}, ( up - ${HIGH[0].toFixed(3)} ) / ${(HIGH[1] - HIGH[0]).toFixed(3)} );
        gl_FragColor.rgb = texture2D( uRear, at ).rgb * vec3( 0.86, 0.9, 0.93 );
      }`)}`;
  };
  m.customProgramCacheKey = () => 'rearGlass';
  return m;
}

// Writes into the corners of a pair of glasses where on its glass each lies:
// x: 2 + outward (-1 to 1), negative on the left; y: up (-1 to 1)
export function markGlass(g) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (const side of [-1, 1]) {
    const box = [1e9, -1e9, 1e9, -1e9];
    const mine = [];
    for (let i = 0; i < p.count; i++) {
      const [y, z] = [p.getY(i), p.getZ(i) * side];
      if (z <= 0) continue;
      mine.push(i);
      box[0] = Math.min(box[0], z);
      box[1] = Math.max(box[1], z);
      box[2] = Math.min(box[2], y);
      box[3] = Math.max(box[3], y);
    }
    for (const i of mine) {
      uv[i * 2] = side * (2 + ((p.getZ(i) * side - box[0]) / (box[1] - box[0])) * 2 - 1);
      uv[i * 2 + 1] = ((p.getY(i) - box[2]) / (box[3] - box[2])) * 2 - 1;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
