// Draws what is round the bike for its reflections (src/around.js): a small
// cube, one side of it before each picture, so that all six are never older
// than a tenth of a second.
import * as THREE from 'three';
import { around, nothing } from './around.js';
import { air } from './ride-air.js';

const SIZE = 128;
// too small, too thin or too far to be told apart in paint
const SMALL = /^(Rubber|Repairs|SkidMarks|RunOffPaint|GridBoxes|StartLine|PitMarks|TreeShadows|LongGrass|Verge|Garage(?:Inside|Bikes|Screens|Numbers)|Pit(?:Rooms|Things|Front)|PitGlass|PitNet|Fence.*|Wire.*|KerbStrips|Hills|TyreStacks|Cones|Marshal.*|Board(?:Frames|Legs)|RailPosts|CameraTowers|Ambulances|Trucks|Poles|Crowd|CatchFence|Distance\d+|PlasticBarriers|Light(?:Panels)|StartLights|GarageLights|TowerSign|PitRails|PitWallBoards)$/;

export class Around {
  constructor() {
    this.eyes = new THREE.CubeCamera(0.3, 700, { texture: {} });
    for (const c of this.eyes.children) c.userData.apart = true;
    this.side = 0;
    this.drawn = 0;
    this.at = new THREE.Vector3();
    this.kept = 0; // sides drawn from this very place
  }

  leave(world) {
    this.small = [];
    world.traverse((o) => o.isMesh && SMALL.test(o.name) && this.small.push(o));
  }

  // One more side, seen from here. hide: what else not to show; exposure: of the picture
  draw(renderer, scene, at, hide, exposure) {
    // twice round from the same place is enough: nothing else moves much
    if (this.at.distanceTo(at) > 0.2) {
      this.at.copy(at);
      this.kept = 0;
    }
    if (this.target && ++this.kept > 12) return;
    if (!this.target) {
      this.target = new THREE.WebGLCubeRenderTarget(SIZE, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, resolveDepthBuffer: false });
      this.target.texture.internalFormat = 'RGBA8'; // as the picture itself, see picture.js
      this.target.isXRRenderTarget = true;
      this.drawn = 0;
    }
    const { eyes, target } = this;
    if (eyes.coordinateSystem !== renderer.coordinateSystem) {
      eyes.coordinateSystem = renderer.coordinateSystem;
      eyes.updateCoordinateSystem();
    }
    eyes.position.copy(at);
    eyes.updateMatrixWorld();
    const { shadowMap } = renderer;
    const was = { shadows: shadowMap.autoUpdate, due: shadowMap.needsUpdate, target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), bg: scene.background };
    const gone = [...this.small, ...hide].filter((o) => o?.visible);
    for (const o of gone) o.visible = false;
    shadowMap.autoUpdate = shadowMap.needsUpdate = false;
    air.airMirror.value.w = 0; // the wet road is another one from here
    around.uAround.value = nothing.texture; // the other bikes shine too, and a picture cannot be read while it is drawn
    around.uAroundIs.value.x = 0;
    scene.background = null;
    renderer.setClearAlpha(0);
    // all of them the first time
    for (let n = this.drawn ? 1 : 6; n > 0; n--) {
      target.texture.generateMipmaps = n === 1;
      renderer.setRenderTarget(target, this.side);
      renderer.clear();
      renderer.render(scene, eyes.children[this.side]);
      this.side = (this.side + 1) % 6;
      this.drawn++;
    }
    renderer.setRenderTarget(was.target);
    renderer.setClearAlpha(was.alpha);
    scene.background = was.bg;
    shadowMap.autoUpdate = was.shadows;
    shadowMap.needsUpdate = was.due;
    for (const o of gone) o.visible = true;
    around.uAround.value = target.texture;
    around.uAroundIs.value.set(1, 1 / exposure, Math.log2(SIZE) - 1.5);
  }

  rest() {
    around.uAroundIs.value.x = 0;
    around.uAround.value = nothing.texture;
    this.target?.dispose();
    this.target = null;
    this.drawn = this.kept = 0;
  }
}
