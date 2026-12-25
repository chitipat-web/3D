// Giving memory back at once instead of whenever the browser gets round to it.

// An iPhone counts every canvas until it has swept them up, and hands out no
// more beyond a certain total. An emptied one counts for nothing.
export function empty(canvas) {
  if (typeof HTMLCanvasElement !== 'undefined' && canvas instanceof HTMLCanvasElement) canvas.width = canvas.height = 1;
}

// a picture that was painted in the page and is not needed any more
export function scrap(texture) {
  if (!texture) return;
  texture.dispose();
  empty(texture.image);
}

// The store of depths of a target that is finished, or that three.js keeps
// beside the one with several samples a pixel: nobody ever reads it.
export function dropDepth(renderer, target) {
  renderer.initRenderTarget(target);
  const own = renderer.properties.get(target);
  if (!own.__webglDepthbuffer || own.dropped) return;
  own.dropped = true; // three.js forgets it together with the target
  const gl = renderer.getContext();
  const was = renderer.getRenderTarget();
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, own.__webglFramebuffer);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
  gl.deleteRenderbuffer(own.__webglDepthbuffer);
  renderer.setRenderTarget(was);
}

// A picture made of pixels that goes to the graphics card once and stays there:
// the page need not keep them as well. (A lost graphics card starts it anew.)
// It must not be thrown away with the circuit that shows it: see `kept`.
export function sent(texture) {
  texture.userData.kept = true;
  texture.onUpdate = () => {
    const { width, height } = texture.image;
    texture.image = { data: null, width, height };
    texture.onUpdate = null;
  };
  return texture;
}
