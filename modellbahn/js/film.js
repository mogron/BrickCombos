// A short film: one day on the railway, flown in eight takes. Fixed takes follow a drawn flight path;
// the two train takes look for a train that is running in the open and fly along with it.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ease = t => t * t * (3 - 2 * t), HZ = 30;
// t seconds, h time of day from/to, f lens from/to, k: camera x y z, point looked at x y z
export const TAKES = [
  { id: 'river', t: 21, cap: ['A Day on the Railway', 'Dawn on the river', 1], mist: [.0003, .0001], h: [6.12, 6.8], f: [56, 60], out: 1, k: [[-306, 34, -285, -318, 2, -120], [-311, 17, -215, -321, 1, -70], [-317, 4.5, -140, -326, .4, -20], [-324.5, .3, -85, -329.6, -.2, 20], [-329.5, -.75, -40, -331, .6, 60], [-331, 2.4, 6, -322, 9, 130], [-322, 15, 62, -240, 15, 170], [-292, 34, 118, -170, 8, 130], [-246, 44, 152, -120, 4, 90]] },
  { id: 'train', t: 17, h: [7.9, 8.15], f: [46, 46], cap: ['Morning', 'The first trains are out'], steam: 1 },
  { id: 'village', t: 20, h: [9.6, 10], f: [54, 58], cap: ['Schlechtbach', 'Vines above the line, a viaduct beyond'], k: [[-70, 40, -150, 0, 18, -212], [-38, 30, -156, 18, 17, -205], [0, 24, -158, 50, 18, -212], [38, 25, -156, 96, 18, -206], [74, 29, -152, 134, 11, -176], [108, 32, -149, 160, 6, -138], [138, 29, -138, 162, 3, -90], [154, 21, -112, 160, 3, -50], [157.5, 13, -78, 160, 4, 0], [158, 10, -40, 161, 6, 60]] },
  { id: 'grotto', t: 12, h: [11, 11.2], f: [60, 64], cap: ['Under the hill', 'The dripstone cave'], k: [[-32, 4.6, -237.8, -14, 4, -242], [-28, 4.3, -237.2, -10, 3.8, -241], [-23, 4.2, -236.8, -5, 3.8, -238], [-18.5, 4.5, -236.4, -3, 4, -232]] },
  { id: 'lake', t: 20, h: [15, 15.5], f: [56, 60], cap: ['Afternoon', 'Everybody is at the lake'], k: [[-6, 22, -100, 12, -2, -40], [2, 13, -76, 16, -1, -6], [10, 8, -50, 18, 0, 24], [16, 7, -16, 20, 1, 56], [20, 8, 22, 21, 1, 84], [24, 12, 56, 20, 1, 96], [12, 20, 92, -20, 6, 120], [-22, 30, 112, -70, 4, 76], [-58, 34, 104, -100, 6, 50]] },
  { id: 'train', t: 17, h: [19, 19.25], f: [44, 44], cap: ['Evening', 'Homeward in the low sun'], other: 1 },
  { id: 'castle', t: 17, h: [19.3, 19.75], f: [50, 58], cap: ['Sunset', 'From the castle down into the valley'], k: [[262, 128, -436, 150, 120, -425], [250, 133, -400, 140, 112, -420], [226, 136, -368, 112, 92, -380], [190, 129, -338, 72, 52, -285], [150, 110, -306, 40, 20, -180], [112, 90, -272, 20, 4, -90], [84, 76, -236, 5, 0, -20]] },
  { id: 'night', t: 27, h: [20.75, 21.7], f: [56, 64], cap: ['Night', 'Lamps are lit, the fair is on'], out: 1, k: [[-146, 27, 120, -104, 15, 52], [-124, 20, 94, -98, 13, 40], [-100, 18, 71, -86, 10, 6], [-84, 17, 52, -79, 9, -12], [-68, 13.5, 28, -75, 9, -19], [-52, 10.5, 9, -76, 9.5, -21], [-37, 14, 1, -62, 13, -20], [-24, 25, 9, -22, 34, -14], [-23, 46, 38, 6, 58, -14], [-40, 66, 74, 12, 70, -14], [-62, 84, 112, 14, 84, -14]] },
];

// Drawn path to an evenly flown one: a spline by distance, then softened so that turns come on gradually.
export function plot(take) {
  const n = Math.round(take.t * HZ) + 1, c = (o) => new THREE.CatmullRomCurve3(take.k.map(q => V(q[o], q[o + 1], q[o + 2])), false, 'centripetal'), a = c(0), b = c(3); a.arcLengthDivisions = 600;
  let P = [], T = []; for (let i = 0; i < n; i++) { let u = i / (n - 1); if (take.out) u = u < .82 ? u * 1.0989 : 1 - (1 - u) ** 2 / .3276; const w = a.getUtoTmapping(clamp(u, 0, 1)); P.push(a.getPoint(w)); T.push(b.getPoint(w)); }
  const soft = (A, r) => { const o = []; for (let i = 0; i < n; i++) { const s = V(0, 0, 0); let w = 0; const m = Math.min(r, i, n - 1 - i); for (let j = -m; j <= m; j++) { const g = Math.cos(j / (m + 1) * Math.PI / 2) ** 2; s.addScaledVector(A[i + j], g); w += g; } o.push(s.divideScalar(w)); } return o; };
  P = soft(P, 20); T = soft(T, 34); return { P, T };
}

export class Film {
  // o: cam, sim, life, inside(x, y, z), top(x, z) highest thing there, set(hour), end()
  constructor(o) { Object.assign(this, o); this.on = false; this.pos = V(0, 0, 0); this.look = V(0, 0, 0); this.roll = 0; }
  start() {
    this.on = true; this.i = -1; this.time = 0; this.used = this.been = null; this.next(); }
  get length() { return TAKES.reduce((a, s) => a + s.t, 0); }
  get takes() { return TAKES; }
  next() {
    if (this.held) { this.held.stops = this.held.was; this.held = null; } this.i++; this.t = 0; this.bank = 0; this.cut = true; this.piped = false; const s = this.take = TAKES[this.i]; if (!s) { this.on = false; this.end(); return; }
    this.path = null; this.ride = null; this.seek = -1; if (s.k) { s.path ||= plot(s); this.path = s.path; } else this.seek = 0;
    if (s.id === 'river' && this.life.sh) { Object.assign(this.life.sh, { u: 200, d: 1, v: 3.4, x: undefined, z: undefined }); }
  }
  // Which train can be flown along for the whole take, from which side, without a hill or a house in between?
  scout(s, most) {
    let best = null, m = 1e3; const D = s.t;
    for (const t of this.sim.trains) { if (t === this.used || t.wait > 0 || Math.abs(t.v) < 4) continue; const top = t.set * t.max; if (top < 4) continue;
      for (const side of [1, -1]) for (const [lift, wide] of [[1, 1], [1, 1.25], [1.35, 1], [1.7, 1.2]]) { const r = { t, side, lift, wide, s0: t.head }; const way = []; let bad = s.steam && !t.cars[0].v.chim ? 8 : 0; if (t.shuttle) bad += 14;
        const v = Math.max(t.v, top * .6); for (let i = 0; i <= 24; i++) { const f = i / 24, gone = v * D * f * t.dir, q = this.line(t, t.head + gone); if (!q) { bad += 6; continue; } if (this.inside(q[0], q[1] + 3, q[2]) || this.top(q[0], q[2]) > q[1] + 8) { bad += 12; continue; } way.push(q); if (this.been?.some(b => Math.hypot(b[0] - q[0], b[2] - q[2]) < 25)) bad += .27; /* shown before */ if (q[0] < -60) bad += .27; /* the bare yard and its concrete wall: only if nothing better comes */ const e = this.seat(r, f, gone); if (!e) { bad += 6; continue; } if (e.p.y < this.top(e.p.x, e.p.z) + 2) bad += 5; for (let j = 1; j < 12; j++) { const w = j / 12, x = lerp(e.p.x, e.l.x, w), z = lerp(e.p.z, e.l.z, w); if (this.top(x, z) > lerp(e.p.y, e.l.y, w) + (j > 9 ? 3 : 0)) bad += .8; } }
        for (let i = 1; i <= 60; i++) { const e = this.seat(r, i / 60, v * D * i / 60 * t.dir)?.p; if (!e) continue; let hit = 0; for (let a = 0; a < 16; a++) { const d = a % 2 ? 2.5 : 5; if (this.top(e.x + d * Math.cos(a * .393), e.z + d * Math.sin(a * .393)) > e.y - 1) hit = Math.max(hit, a % 2 ? 1.4 : .6); } bad += hit; } // nothing close to the lens
        if (bad < m) { m = bad; best = r; r.way = way; } } }
    this.score = m; if (m > most) return null; if (best) { this.used = best.t; this.been = best.way; const t = best.t; t.was = t.stops; t.stops = false; if (t.wait > 0 && !t.flip) t.wait = 0; this.held = t; } return best;
  }
  // A point on the rails a way ahead, also on blocks the train has not yet entered.
  line(t, s) { let L = this.sim.total(t); if (s >= 0 && s <= L) return this.sim.pos(t, s); let e = s > L ? t.trail[t.trail.length - 1] : t.trail[0]; s = s > L ? s - L : -s; for (let i = 0; i < 6; i++) { const f = t.dir > 0, n = (f ? this.sim.out[e.b] : this.sim.inn[e.a]) || []; e = n.find(q => !q.own || q.own === t) || n[0]; if (!e) return null; if (s <= e.len) return e.p.at(f ? s : e.len - s); s -= e.len; } return null; }
  // Camera for a train take at moment f (0..1): ahead of the engine, low; the train catches up; then up and behind.
  seat(r, f, gone = 0) {
    const t = r.t, d = t.dir, nose = (d > 0 ? t.head : t.head - t.len) + gone, u = lerp(30, -16, ease(f)), off = lerp(12, 24, ease(clamp(f * 1.15, 0, 1))) * r.side * r.wide, h = lerp(5.2, 19, f ** 1.7) * r.lift, a = this.line(t, nose + d * u) || this.line(t, nose); if (!a) return null; const b = this.line(t, nose + d * (u + 14)) || a, c = this.line(t, nose + d * (u - 14)) || a, l = this.line(t, nose - d * lerp(3, 12, f)) || a;
    let x = b[0] - c[0], z = b[2] - c[2]; const n = Math.hypot(x, z) || 1; x /= n; z /= n; return { p: V(a[0] - z * off, a[1] + h, a[2] + x * off), l: V(l[0], l[1] + 2.6, l[2]) };
  }
  step(dt) {
    if (!this.on) return;
    // still black: look for a good train, one try per frame, letting the trains run on for a few seconds in between
    if (this.seek >= 0) { this.veil = 1; this.voice = 0; const r = this.scout(this.take, 1 + this.seek * .4); if (r) { this.ride = r; this.seek = -1; } else if (++this.seek > 26) { this.next(); return; } else { const S = this.sim, p = S.onPuff; S.onPuff = null; for (let i = 0; i < 40; i++) S.step(.08); S.onPuff = p; return; } }
    this.t += dt; this.time += dt; if (this.t >= this.take.t) { this.next(); if (!this.on) return; if (this.seek >= 0) { this.veil = 1; this.voice = 0; return; } }
    const s = this.take, f = this.t / s.t, C = this.cam, fresh = this.cut; this.life.hour = lerp(s.h[0], s.h[1], f); this.mist = s.mist ? lerp(s.mist[0], s.mist[1], ease(f)) : 0; if (fresh) this.life.jump = 2; { const t = this.t, last = this.i === TAKES.length - 1, a = this.i ? .5 : 2, b = last ? 3 : .5; this.veil = Math.max(1 - ease(clamp(t / a, 0, 1)), 1 - ease(clamp((s.t - t) / b, 0, 1))); this.words = s.cap || null; const c0 = this.i ? .9 : 2, c1 = this.i ? 5.4 : 7.5; this.voice = s.cap ? ease(clamp((t - c0) / 1.1, 0, 1)) * ease(clamp((c1 - t) / 1.1, 0, 1)) : 0; if (this.ride && !this.piped && t > 2.2) { this.piped = true; this.whistle(this.ride.t); } }
    if (this.path) { const q = f * (this.path.P.length - 1), i = Math.min(q | 0, this.path.P.length - 2), w = q - i; this.pos.lerpVectors(this.path.P[i], this.path.P[i + 1], w); this.look.lerpVectors(this.path.T[i], this.path.T[i + 1], w); }
    else { const e = this.seat(this.ride, f) || { p: this.pos.clone(), l: this.look.clone() }; let y = e.p.y; for (const [dx, dz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) y = Math.max(y, this.top(e.p.x + dx, e.p.z + dz) + 2.4); e.p.y = y; const k = fresh ? 1 : 1 - Math.exp(-dt * 2.4); this.pos.lerp(e.p, k); this.look.lerp(e.l, fresh ? 1 : 1 - Math.exp(-dt * 5)); this.pos.y = Math.max(this.pos.y, this.top(this.pos.x, this.pos.z) + .7); }
    // the camera leans into its turns and breathes a little
    const dx = this.look.x - this.pos.x, dz = this.look.z - this.pos.z, a = Math.atan2(dx, dz), T = this.time; let r = fresh ? 0 : (a - this.a + 9.4248) % 6.2832 - 3.1416; this.a = a; r = clamp(r / Math.max(dt, .004) * -.32, -.16, .16); this.bank += (r - this.bank) * (1 - Math.exp(-dt * 1.6));
    C.position.copy(this.pos); C.up.set(0, 1, 0); C.lookAt(this.look.x + Math.sin(T * .7) * .05, this.look.y + Math.sin(T * .93 + 1) * .05, this.look.z); if (!this.calm) C.rotateZ(this.bank);
    const fov = lerp(s.f[0], s.f[1], ease(f)), g = C.aspect; C.fov = clamp(fov * Math.pow(1.78 / g, .45), 34, 84); C.updateProjectionMatrix(); this.cut = false; return fresh;
  }
  stop() { if (this.held) { this.held.stops = this.held.was; this.held = null; } this.on = false; }
}

// How high does anything stand here? The whole scene drawn once from above, heights read back into a table.
export function tops(renderer, scene, skip, land) {
  const X = -262, Z = -272, W = 524, D = 544, rt = new THREE.WebGLRenderTarget(W, D), cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 1, 500), was = new Map(), hide = o => { was.set(o, o.visible); o.visible = false; };
  cam.position.set(X + W / 2, 260, Z + D / 2); cam.up.set(0, 0, -1); cam.lookAt(X + W / 2, 0, Z + D / 2); cam.updateMatrixWorld(); skip.filter(Boolean).forEach(hide); scene.traverse(o => { if ((o.isPoints || o.isSprite) && !was.has(o)) hide(o); });
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying float y; void main(){ vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelMatrix * p; y = p.y; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float y; void main(){ float h = clamp((y + 20.) / 256., 0., .9999) * 255.; gl_FragColor = vec4(floor(h) / 255., fract(h), 0., 1.); }' });
  const bg = scene.background, om = scene.overrideMaterial, c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha(), px = new Uint8Array(W * D * 4); scene.background = null; scene.overrideMaterial = mat; renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, D, px);
  renderer.setRenderTarget(null); renderer.setClearColor(c, a); scene.background = bg; scene.overrideMaterial = om; for (const [o, v] of was) o.visible = v; rt.dispose(); mat.dispose();
  const H = new Float32Array(W * D); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const o = ((D - 1 - j) * W + i) * 4; H[j * W + i] = px[o + 3] ? (px[o] + px[o + 1] / 255) / 255 * 256 - 20 : -20; }
  return (x, z) => { const i = Math.round(x - X), j = Math.round(z - Z); return i < 0 || j < 0 || i >= W || j >= D ? land(x, z) : H[j * W + i]; };
}
