// Small synthesised soundscape; starts only from a click.
export class Sound {
  constructor() { this.on = false; }
  toggle() { this.on = !this.on; if (this.on && !this.c) this.init(); if (this.c) this.out.gain.setTargetAtTime(this.on ? .9 : 0, this.c.currentTime, .05); if (this.on) this.c.resume(); return this.on; }
  init() { const C = window.AudioContext || window.webkitAudioContext, c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = 0;
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch {} // otherwise the iPhone's silent switch mutes it
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.out.connect(lim).connect(c.destination);
    const dl = c.createDelay(.5), fb = c.createGain(), lp = c.createBiquadFilter(); dl.delayTime.value = .11; fb.gain.value = .5; lp.type = 'lowpass'; lp.frequency.value = 1500; this.wet = c.createGain(); this.wet.gain.value = 0; this.out.connect(this.wet).connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(lim); // tunnel echo
    const b = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = .4; this.roll = c.createGain(); this.roll.gain.value = 0; s.connect(f).connect(this.roll).connect(this.out); s.start(); this.engine(c); }
  // Diesel: a loop of separate cylinder beats, each a little different, through fixed resonances (block, exhaust, bodywork).
  // Revs change how fast the beats follow each other, not the timbre, so it throbs instead of buzzing.
  engine(c) {
    const R = c.sampleRate, N = Math.round(R * 3), beats = 36, b = c.createBuffer(1, N, R), d = b.getChannelData(0), fire = [1, .62, .8, .7, .92, .58]; let hush = 0;
    for (let k = 0; k < beats; k++) {
      const at = Math.round((k + (Math.random() - .5) * .1) / beats * N), a = fire[k % 6] * (.85 + Math.random() * .3), L = Math.round(R * .07);
      for (let i = 0; i < L; i++) { const t = i / R, q = (at + i + N) % N; hush += (Math.random() * 2 - 1 - hush) * .22; d[q] += a * Math.min(1, t / .003) * (Math.exp(-t / .012) * .9 * Math.cos(t * 500) + Math.exp(-t / .026) * hush * 1.5); }
    }
    const s = this.o = c.createBufferSource(); s.buffer = b; s.loop = true; this.mot = c.createGain(); this.mot.gain.value = 0;
    for (const [f, q, g] of [[100, 2, .2], [195, 2.2, 1.5], [340, 2, 2.1], [560, 1.6, 1.15], [1000, 1, .3]]) { const p = c.createBiquadFilter(), v = c.createGain(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = q; v.gain.value = g; s.connect(p).connect(v).connect(this.mot); }
    this.mot.connect(this.out); s.start();
  }
  burst(t, dur, freq, gain, q = 1) { const c = this.c, s = c.createBufferSource(); s.buffer = this.nb; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * .5, dur + .05); }
  chuff(v) { if (this.on) this.burst(this.c.currentTime, .16, 520 + v * 14, .5); }
  // The two axles of a bogie over a rail joint.
  joint(v) { const n = this.c.currentTime, g = Math.min(.5, .12 + v * .015); for (const d of [0, Math.min(.22, 2 / v)]) { this.burst(n + d, .05, 1500, g, 1.4); this.burst(n + d, .09, 330, g, 1); } }
  update(t, dark = 0) { if (!this.on) return; const v = Math.abs(t.v), n = this.c.currentTime, dt = Math.min(.2, n - (this.last ?? n)); this.last = n; this.run = (this.run || 0) + v * dt; if (this.run > 15) { this.run = 0; if (v > 1) this.joint(v); } this.wet.gain.setTargetAtTime(dark * .6, n, .2); const d = !t.cars[0].v.chim; this.roll.gain.setTargetAtTime(Math.min(.5, v * .02), n, .1); const load = Math.max(0, Math.min(1, v / 22)); this.mot.gain.setTargetAtTime(d ? .55 + load * .1 : 0, n, .25); this.o.playbackRate.setTargetAtTime(.8 + load * .85, n, .7); }
  whistle(t) { if (!this.c || !this.on) return; const c = this.c, n = c.currentTime, st = t.cars[0].v.chim, F = st ? [622, 740, 932] : [370, 466]; for (const f of F) { const o = c.createOscillator(), g = c.createGain(); o.type = st ? 'triangle' : 'square'; o.frequency.setValueAtTime(f * .94, n); o.frequency.linearRampToValueAtTime(f, n + .08); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(st ? .23 : .16, n + .05); g.gain.setValueAtTime(st ? .23 : .16, n + .7); g.gain.linearRampToValueAtTime(0, n + .95); o.connect(g).connect(this.out); o.start(n); o.stop(n + 1); } if (st) this.burst(n, .9, 1800, .12, .6); }
}
