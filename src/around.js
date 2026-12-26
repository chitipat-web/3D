// What is round the bike while it is ridden, in its paint, chrome and visor:
// trees, barriers, boards, the road and the grass as they go by. The ride draws
// it into the six sides of a small cube (src/ride-around.js), the sky left out;
// where the cube is empty the light from all round shows as before.
import * as THREE from 'three';

export const nothing = new THREE.WebGLCubeRenderTarget(1);
export const around = {
  uAround: { value: nothing.texture },
  uAroundIs: { value: new THREE.Vector3(0, 1, 5) }, // how much of it shows, what undoes the picture's exposure, how many sizes it has
};

const LOOK_UP = `
uniform samplerCube uAround;
uniform vec3 uAroundIs;
vec3 aroundBike( vec3 sky, vec3 way, float rough ) {
  // what is dull (the chain, the discs, cast parts) sees all round at once, not the road just below it
  float shows = uAroundIs.x * ( 1.0 - smoothstep( 0.24, 0.5, rough ) );
  if ( shows <= 0.0 ) return sky;
  vec4 k = textureLod( uAround, way, uAroundIs.z * min( 1.0, rough * 1.7 ) );
  if ( k.a < 0.004 ) return sky;
  // the picture has been through the curve for the screen (ride-air.js): back again
  vec3 c = min( pow( k.rgb / k.a, vec3( 2.2 ) ), vec3( 0.96 ) );
  vec3 a = 2.43 * c - 2.5, b = 0.62 * c - 0.03, d = 0.13 * c;
  c = ( - b - sqrt( max( b * b - 4.0 * a * d, 0.0 ) ) ) / ( 2.0 * a ) * uAroundIs.y;
  // the bike stands in its own light from below
  c *= 1.0 - 0.6 * smoothstep( 0.55, 1.0, - way.y );
  return mix( sky, c, k.a * shows );
}
`;
// puts it into three.js's own text; a piece that is not there any more must not go unnoticed
const swap = (text, was, is) => {
  if (!text.includes(was)) throw new Error(`three.js has changed: ${was}`);
  return text.replace(was, is);
};
const chunk = () => swap(swap(THREE.ShaderChunk.envmap_physical_pars_fragment,
  'vec3 getIBLRadiance(', `${LOOK_UP}\nvec3 getIBLRadiance(`),
  'return envMapColor.rgb * envMapIntensity;', 'return aroundBike( envMapColor.rgb * envMapIntensity, reflectVec, roughness );');

// adds it to the program of a material that is being made
export function withAround(sh) {
  Object.assign(sh.uniforms, around);
  sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', chunk);
}

// the same for a material with no program of its own
export function shiny(m) {
  m.onBeforeCompile = withAround;
  m.customProgramCacheKey = () => 'around';
  return m;
}
