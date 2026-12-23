const w = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (q) => document.querySelector(q);
while (!$('html.ready')) await w(300);
await w(4000);
const V = window.__viewer; const r = V.renderer; const gl = r.getContext(); const scene = V.composer.passes[0].scene; const cam = V.composer.passes[0].camera;
const L = (...a) => console.log(a.join(' '));
const e = gl.getExtension('WEBGL_debug_renderer_info');
L('gpu', e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL), 'attrs', JSON.stringify(gl.getContextAttributes()));
L('stage', getComputedStyle(document.documentElement).getPropertyValue('--stage'), 'dark', matchMedia('(prefers-color-scheme: dark)').matches, 'bg', scene.background?.getHexString?.(), 'fog', scene.fog?.color.getHexString(), 'tone', r.toneMapping, r.toneMappingExposure, 'bloom', V.bloom.enabled, 'gtao', V.gtao.enabled);
L('pointer', ['(pointer: coarse)', '(pointer: fine)', '(any-pointer: coarse)', '(hover: hover)'].map((q) => q + matchMedia(q).matches).join(' '), 'touch points', navigator.maxTouchPoints);
const top = (what) => { const px = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(gl.drawingBufferWidth - 40, gl.drawingBufferHeight - 40, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); L(what, 'top right', px.join(), 'clearColor', [...gl.getParameter(gl.COLOR_CLEAR_VALUE)].map((v) => v.toFixed(3)).join(), 'err', gl.getError()); };
V.setQuality(0); await w(1500); r.setRenderTarget(null); r.render(scene, cam); top('plain'); L('STEP plain'); await w(6000);
V.setQuality(1); await w(1500); V.composer.render(); top('bloom'); L('STEP bloom'); await w(6000);
// plain clears, away from the page
for (const [name, f, t, ifmt] of [['rgba8', gl.RGBA, gl.UNSIGNED_BYTE, gl.RGBA8], ['rgba16f', gl.RGBA, gl.FLOAT, gl.RGBA16F]]) for (const samples of [0, 4]) {
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, ifmt, 64, 64) : gl.renderbufferStorage(gl.RENDERBUFFER, ifmt, 64, 64);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0.7, 0.72, 0.76, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  let from = fb; if (samples) { const f2 = gl.createFramebuffer(), r2 = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r2); gl.renderbufferStorage(gl.RENDERBUFFER, ifmt, 64, 64); gl.bindFramebuffer(gl.FRAMEBUFFER, f2); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r2); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f2); gl.blitFramebuffer(0, 0, 64, 64, 0, 0, 64, 64, gl.COLOR_BUFFER_BIT, gl.NEAREST); from = f2; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, from); const px = t === gl.FLOAT ? new Float32Array(4) : new Uint8Array(4); gl.readPixels(5, 5, 1, 1, f, t, px); L('clear', name, samples, 'status', gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE, [...px].map((v) => +v.toFixed(3)).join(), 'err', gl.getError());
}
r.resetState();
// what is drawn there?
const T = scene.children.map((o) => `${o.name || o.type}${o.visible ? '' : '(off)'}`).join(' '); L('scene', T);
const bg = scene.background; scene.background = null; r.setClearColor(0xdde0e4, 1); V.setQuality(0); await w(1500); r.setRenderTarget(null); r.render(scene, cam); top('no background, clear colour'); L('STEP clearcolor'); await w(6000);
scene.background = bg; const fog = scene.fog; scene.fog = null; await w(1500); r.setRenderTarget(null); r.render(scene, cam); top('no fog'); L('STEP nofog'); await w(6000); scene.fog = fog;
L('END');
