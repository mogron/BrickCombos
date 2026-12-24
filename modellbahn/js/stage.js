// Where the picture is made: a buffer of its own, so that a slow computer can get softer edges and fewer pixels step by step while a fast one keeps everything.
import * as THREE from 'three';

const STEPS = [[4, 1], [2, 1], [2, .87], [2, .75], [2, .62], [2, .5]], KEY = 'mb-pace-2'; // edge samples, share of the pixels along each side
export class Stage {
  constructor(renderer, fixed) {
    this.r = renderer; this.gl = renderer.getContext(); this.fixed = fixed; this.level = 0; this.n = this.ms = this.bad = this.good = 0; this.tried = 0; this.wait = 3000; this.fps = 60; this.w = this.h = this.pr = 1; this.changed = null;
    if (!fixed) try { this.level = Math.min(STEPS.length, Math.max(0, +localStorage.getItem(KEY) || 0)); } catch { /* storage blocked */ }
  }
  get lean() { return this.level > this.last; } // the last resort: no single blades of grass
  scaleOf(i) { return Math.max(STEPS[Math.min(i, STEPS.length - 1)][1], Math.min(1, .8 / this.pr)); }
  resize(w, h, pr) {
    this.w = w; this.h = h; this.pr = pr; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.last = STEPS.findIndex((s, i) => i && this.scaleOf(i) <= Math.min(1, .8 / pr)); if (this.last < 1) this.last = STEPS.length - 1; this.level = Math.min(this.level, this.last + 1); this.build();
  }
  build() {
    const c = this.r.domElement, i = Math.min(this.level, this.last), k = this.scale = this.scaleOf(i), w = Math.max(1, Math.round(c.width * k)), h = Math.max(1, Math.round(c.height * k)), samples = this.pr >= 1.75 ? 2 : STEPS[i][0];
    if (!this.rt || this.rt.width !== w || this.rt.height !== h || this.rt.samples !== samples) { this.rt?.dispose(); const t = this.rt = new THREE.WebGLRenderTarget(w, h, { samples, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, resolveDepthBuffer: false }); t.isXRRenderTarget = true; /* colours come out finished, as on the screen */ }
    this.changed?.(k);
  }
  render(scene, cam) {
    const r = this.r, gl = this.gl, t = this.rt, c = r.domElement; r.setRenderTarget(t); r.render(scene, cam); r.setRenderTarget(null);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, r.properties.get(t).__webglFramebuffer); r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, t.width, t.height, 0, 0, c.width, c.height, gl.COLOR_BUFFER_BIT, gl.LINEAR); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  // Called with the true time since the last picture. Steps down when it stays slow, and once in a while tries the better picture again.
  pace(ms) {
    if (this.fixed || ms > 500 || ms <= 0) return; if (this.wait > 0) { this.wait -= ms; return; }
    this.n++; this.ms += ms; if (this.ms < 2000) return; const avg = this.ms / this.n; this.fps = 1000 / avg; this.n = this.ms = 0;
    const limit = !this.level ? 23.5 : this.level < this.last ? 36 : 48; // softer edges are hardly seen, so they go first; pixels only below 28 pictures a second, blades of grass below 21
    if (avg > limit) { this.good = 0; if (++this.bad > 1 && this.level <= this.last) { if (this.up) { this.tried++; this.up = 0; } this.go(this.level + (avg > 60 && this.level + 2 <= this.last ? 2 : 1)); } }
    else { this.bad = 0; if (avg < (this.lean ? 34 : this.level === this.last ? 24 : 18) && this.level && ++this.good > 12 * (1 + this.tried * 3) && this.tried < 3) { this.up = 1; this.go(this.level - 1); } }
  }
  go(l) { this.level = l; this.bad = this.good = 0; this.wait = 700; this.build(); try { localStorage.setItem(KEY, l); } catch { /* storage blocked */ } }
}
