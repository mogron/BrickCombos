// Shared helpers: random numbers, noise, procedural textures and the Kit geometry batcher.
import * as THREE from 'three';
import { reach } from './detail.js';
import { photo } from './look.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export { OPEN } from './open.js';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Tiling value-noise fBm in a 256x256 table; cheap to sample.
const N = 256, table = new Float32Array(N * N);
{
  const r = rng(77);
  let amp = 1, tot = 0;
  for (let c = 8; c <= 128; c *= 2) {
    const g = Float32Array.from({ length: c * c }, r), s = N / c;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = x / s, Y = y / s, xi = X | 0, yi = Y | 0;
      let fx = X - xi, fy = Y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x1 = (xi + 1) % c, y1 = (yi + 1) % c;
      table[y * N + x] += amp * lerp(lerp(g[yi * c + xi], g[yi * c + x1], fx), lerp(g[y1 * c + xi], g[y1 * c + x1], fx), fy);
    }
    tot += amp; amp *= 0.55;
  }
  for (let i = 0; i < table.length; i++) table[i] /= tot;
}
export function noise(x, y) { // period 256, about 0..1 with mean .5
  const xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf;
  const x0 = xf & 255, y0 = (yf & 255) << 8, x1 = (xf + 1) & 255, y1 = ((yf + 1) & 255) << 8;
  return lerp(lerp(table[y0 + x0], table[y0 + x1], fx), lerp(table[y1 + x0], table[y1 + x1], fx), fy);
}

export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const grey = v => { v = clamp(v, 0, 255) | 0; return `rgb(${v},${v},${v})`; };
function grain(c, amt, scale = 1) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), p = d.data, r = rng(5);
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    const v = (noise(x * scale * 256 / c.width, y * scale * 256 / c.height) - 0.5) * amt * 2.2 + (r() - 0.5) * amt * 0.7;
    p[i] += v; p[i + 1] += v; p[i + 2] += v;
  }
  g.putImageData(d, 0, 0); return c;
}
// Courses of blocks with bevel shading. warm = random hue shift between blocks.
function blocks(size, rows, cols, { mortar = 90, base = 205, vary = 45, gap = 2, stagger = false, warm = 0, seed = 1 } = {}) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = grey(mortar); g.fillRect(0, 0, size, size);
  const rh = size / rows;
  for (let y = 0; y < rows; y++) {
    const cuts = [];
    if (stagger) for (let i = 0; i < cols; i++) cuts.push((i + (y % 2) / 2) * size / cols);
    else { let x = r() * size / cols; while (x < size) { cuts.push(x); x += size / cols * (0.6 + r() * 0.9); } if (size - cuts[cuts.length - 1] + cuts[0] < size / cols * .4) cuts.pop(); }
    cuts.forEach((x, i) => {
      const x1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + size, v = base + (r() - 0.6) * vary, w = (r() - 0.5) * warm;
      for (const o of [0, -size]) {
        const X = x + gap / 2 + o, Y = y * rh + gap / 2, W = x1 - x - gap, H = rh - gap;
        g.fillStyle = `rgb(${v + w | 0},${v | 0},${v - w | 0})`; g.fillRect(X, Y, W, H);
        g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(X, Y, W, Math.max(1, H * .14));
        g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(X, Y + H - Math.max(1, H * .16), W, Math.max(1, H * .16));
      }
    });
  }
  return grain(c, 18, 2);
}
function speckle(size, seed, { base = 200, n = 5000, lo = 110, hi = 245, r0 = 1, r1 = 3 } = {}) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = grey(base); g.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, q = r0 + r() * (r1 - r0), v = lerp(lo, hi, r());
    for (const [ox, oy] of [[0, 0], [size, 0], [0, size]]) { g.fillStyle = grey(v); g.fillRect(x - ox, y - oy, q, q * (.6 + r() * .6)); }
  }
  return c;
}
// Track ballast: individual broken stones with a lit and a shaded side, seamless.
function stones() {
  const S = 1024, c = canvas(S), g = c.getContext('2d'), r = rng(501); g.fillStyle = 'rgb(74,64,54)'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, R = 11 + r() * 15, n = 5 + (r() * 3 | 0), a0 = r() * 6.28, v = 118 + r() * 112, h = r(), P = Array.from({ length: n }, (_, k) => { const a = a0 + k / n * 6.283, q = R * (.75 + r() * .4); return [Math.cos(a) * q, Math.sin(a) * q * .82]; }), T = [r() * 5 - 2.5, r() * 5 - 3.5];
    const C = m => `rgb(${v * m * (h < .3 ? 1.06 : 1) | 0},${v * m * (h < .3 ? .93 : .97) | 0},${v * m * (h < .3 ? .82 : h > .8 ? .96 : .86) | 0})`;
    for (const ox of x < 30 ? [0, S] : x > S - 30 ? [0, -S] : [0]) for (const oy of y < 30 ? [0, S] : y > S - 30 ? [0, -S] : [0]) {
      const X = x + ox, Y = y + oy, poly = (m, dx, dy, s) => { g.fillStyle = m; g.beginPath(); P.forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](X + a * s + dx, Y + b * s + dy)); g.fill(); };
      poly('rgba(20,14,8,.55)', 2.5, 4, 1.06); poly(C(.66), 0, 0, 1); poly(C(1), T[0] * .5 - 1, T[1] * .5 - 2, .74); poly(C(1.13), T[0] - 1.5, T[1] - 2.5, .4);
    }
  }
  return c;
}
function boards(horizontal) { // fine matchboarding, 16 boards per repeat, each with its own tone and grain
  const s = 512, c = canvas(s), g = c.getContext('2d'), r = rng(77), n = 16, w = s / n; if (horizontal) { g.translate(s, 0); g.rotate(Math.PI / 2); }
  for (let i = 0; i < n; i++) { const v = 178 + r() * 46; g.fillStyle = grey(v); g.fillRect(i * w, 0, w, s); for (let q = 0; q < 7; q++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${.03 + r() * .07})`; g.fillRect(i * w + r() * w, r() * s * .6, 1 + r() * 2, s * (.2 + r() * .6)); } g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(i * w, 0, 3, s); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(i * w + 3, 0, 2, s); }
  return grain(c, 14, 2);
}
function railing() { // hand rail, foot rail and balusters on a transparent ground
  const c = canvas(256), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 6, 256, 20); g.fillRect(0, 214, 256, 16); for (let i = 0; i < 6; i++) g.fillRect(12 + i * 42.67, 10, 15, 230); return c;
}
const flat = v => { const c = canvas(64), g = c.getContext('2d'); g.fillStyle = grey(v); g.fillRect(0, 0, 64, 64); return c; };

// Text plates share one atlas.
const atlas = canvas(2048, 1024), ag = atlas.getContext('2d');
ag.fillStyle = '#fff'; ag.fillRect(0, 0, 2048, 1024);
let ax = 4, ay = 4, ah = 0; const plates = new Map();
export function plate(text, w, h, { bg = '#f4f1e6', fg = '#1a1a1a', font = 'bold', border = '', face = 'sans-serif', scale = .72, draw = null } = {}) {
  const key = [text, w, h, bg, fg].join('|'); if (plates.has(key)) return plates.get(key);
  const H = clamp(Math.round(h * 44), 20, 150), W = clamp(Math.round(H * w / h), 20, 1000);
  if (ax + W + 4 > 2048) { ax = 4; ay += ah + 4; ah = 0; }
  if (ay + H > 1020) return plates.values().next().value;
  ag.save(); ag.translate(ax, ay); ag.fillStyle = bg; ag.fillRect(-2, -2, W + 4, H + 4); ag.beginPath(); ag.rect(0, 0, W, H); ag.clip();
  ag.fillStyle = bg; ag.fillRect(0, 0, W, H);
  if (draw) draw(ag, W, H);
  if (border) { ag.strokeStyle = border; ag.lineWidth = Math.max(2, H * .09); ag.strokeRect(0, 0, W, H); }
  if (text) {
    const lines = text.split('\n'); ag.fillStyle = fg; ag.textAlign = 'center'; ag.textBaseline = 'middle';
    lines.forEach((t, i) => { let q = H * scale / lines.length; ag.font = `${font} ${q}px ${face}`; const m = ag.measureText(t).width; if (m > W * .92) { q *= W * .92 / m; ag.font = `${font} ${q}px ${face}`; } ag.fillText(t, W / 2, H * (i + .54) / lines.length); });
  }
  ag.restore();
  const u = [ax / 2048, 1 - (ay + H) / 1024, (ax + W) / 2048, 1 - ay / 1024];
  ax += W + 4; ah = Math.max(ah, H); plates.set(key, u); atlasTex.needsUpdate = true; return u;
}
const atlasTex = tex(atlas, false);

// Smooth seamless swell used to disturb reflections on still water.
function soft() { const n = 128, c = canvas(n), g = c.getContext('2d'), im = g.createImageData(n, n), t = Math.PI * 2 / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 128 + 30 * Math.sin(x * t * 2 + 2 * Math.sin(y * t)) + 26 * Math.sin(y * t * 3 + 1.6 * Math.sin(x * t * 2)) + 20 * Math.sin((x + y) * t * 5 + Math.sin(x * t * 3)), o = (y * n + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); return c; }
// name: [photo name or canvas maker, cm per repeat, roughness, bump, extra]
const defs = {
  plain: [null, 1, .82, 0], gloss: [null, 1, .3, 0], chrome: [null, 1, .34, 0, { metalness: .75 }],
  stone: ['stone', 7, .95, 1.6], ashlar: ['stone', 6, .95, .8], rubble: ['rubble', 6, .95, 1.5],
  brick: [() => blocks(512, 48, 16, { stagger: true, vary: 50, mortar: 185, gap: 1.6, base: 190, warm: 10, seed: 4 }), 5, .92, .6],
  cobble: ['cobble', 5.5, .85, 1], board: [() => boards(), 4.6, .8, .9], boardh: [() => boards(1), 4.6, .8, .9], tile: ['tile', 3.6, .8, 1.2], slate: ['slate', 4.2, .72, .8], shingle: ['tile', 3, .9, 1.3], plank: ['plank', 3.2, .82, 1.1],
  plaster: [() => grain(flat(236), 9, 1), 14, .95, .4], gravel: ['gravel', 8, 1, 1.4], sand: ['sand', 7, 1, .8], asphalt: ['asphalt', 10, .95, .5], coal: ['coal', 4, .42, 2], rock: ['rock', 13, 1, 2],
  pine: ['pine', 90, .42, .5], ply: ['ply', 60, .4, 0],
  ballast: [() => stones(), 3.7, 1, 1.2],
  carpet: [() => grain(speckle(256, 8, { base: 200, n: 9000, lo: 150, hi: 240 }), 12), 30, 1, .6], rough: [() => grain(speckle(512, 9, { base: 236, n: 1600, lo: 222, hi: 250, r0: 2, r1: 7 }), 8), 40, 1, .8], cork: [() => speckle(256, 10, { base: 190, n: 5000, lo: 90, hi: 240, r0: 1, r1: 4 }), 12, 1, .4],
  sign: [() => atlas, 1, .6, 0, { map: atlasTex }], win: [null, 1, .12, 0, { emissive: 0xffb45a }], glass: [null, 1, .12, 0], lamp: [null, 1, .5, 0, { emissive: 0xffd9a0 }], black: [null, 1, 1, 0, { basic: true }],
  water: [() => soft(), 9, .2, 0], glowwall: ['stone', 7, 1, 0],
  rail: [railing, 1.4, .8, 0, { alphaTest: .4, side: THREE.DoubleSide }],
};
// Vertex tints mean "average colour of the surface", so each texture is divided by its own mean.
const mean = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += Math.pow(d[i + 1] / 255, 2.2); return s / (d.length / 16); };
export const GAIN = { plain: 1.05, gloss: 1, coal: 1 / .3 };
const BOOST = { brick: 1.35 };
const DUST = new THREE.Color(0x86604e);
export const mats = {}, scaleOf = {};
// Matt, glossy and metal paint, glass and lamps in one material, so that a model is one drawing command instead of three: roughness and metalness come with every corner, in place of the texture position.
const PAINT = { plain: [.82, 0], gloss: [.3, 0], chrome: [.34, .75], glass: [.12, 0], lamp: [.5, 2] }; // 2: shines
function paint() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, name: 'paint' }); m.userData.lamp = { value: 0 };
  m.onBeforeCompile = s => { s.uniforms.lampE = m.userData.lamp; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; uniform float lampE;').replace('#include <emissivemap_fragment>', 'if (vRM.y > 1.5) totalEmissiveRadiance += vec3(1., .694, .352) * lampE;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y > 1.5 ? 0. : vRM.y;'); };
  m.customProgramCacheKey = () => 'paint'; return m;
}
export function initMaterials(hq) {
  mats.paint = paint();
  for (const [n, [src, s, rough, bump, o = {}]] of Object.entries(defs)) {
    scaleOf[n] = s; const p = { vertexColors: true, name: n };
    if (typeof src === 'string') { p.map = photo[src]; GAIN[n] ??= 1 / .42; } else if (o.map) p.map = o.map; else if (src) { const c = src(); p.map = tex(c); GAIN[n] = (BOOST[n] || 1) / mean(c); }
    if (o.basic) { mats[n] = new THREE.MeshBasicMaterial(p); continue; }
    if (bump && hq) { p.bumpMap = p.map; p.bumpScale = bump; }
    if (o.alphaTest) { p.alphaTest = o.alphaTest; p.side = o.side; GAIN[n] = 1; }
    if (o.emissive !== undefined) { p.emissive = o.emissive; p.emissiveIntensity = 0; }
    mats[n] = new THREE.MeshStandardMaterial({ ...p, roughness: rough, metalness: o.metalness || 0 });
  }
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Matrix4();
// Collects primitives into one mesh per material. Units: cm. y is up; box() takes the bottom centre.
export class Kit {
  constructor(seed = 1) { this.b = {}; this.M = new THREE.Matrix4(); this.st = []; this.mt = 'plain'; this.c = new THREE.Color(); this.r = rng(seed); this.j = .05; }
  m(mat, col) { this.mt = mat; if (col !== undefined) { this.hex = col; this.c.set(col); if (mat === 'tile') { this.c.lerp(DUST, .62); this.c.r *= .9; this.c.b *= 1.22; /* weathered tiles lean to pink-grey */ } this.c.multiplyScalar(GAIN[mat] || 1); } return this; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.st.push(this.M.clone()); T.makeRotationY(ry); if (s !== 1) T.scale(A.set(s, s, s)); T.setPosition(x, y, z); this.M.multiply(T); return this; }
  tilt(rx = 0, rz = 0) { T.makeRotationFromEuler(new THREE.Euler(rx, 0, rz)); this.M.multiply(T); return this; }
  pop() { this.M = this.st.pop(); return this; }
  buf(n = this.mt) { return this.b[n] || (this.b[n] = { p: [], n: [], u: [], c: [], i: [] }); }
  // Convex polygon, counter-clockwise seen from outside.
  poly(pts, uv, both) {
    const b = this.buf(), o = b.p.length / 3, s = scaleOf[this.mt] || 1, jit = 1 + (this.r() - .5) * 2 * this.j;
    A.set(...pts[0]); B.set(...pts[1]).sub(A); C.set(...pts[pts.length - 1]).sub(A);
    const nx = new THREE.Vector3().crossVectors(B, C).normalize();
    // u runs horizontally, v up the face, so courses stay level.
    const U = Math.abs(nx.y) > .98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(nx).normalize(), V = new THREE.Vector3().crossVectors(nx, U);
    if (!uv && (this.mt === 'ply')) { const e = d => { let a = 1e9, z = -1e9; for (const q of pts) { const t = q[0] * d.x + q[1] * d.y + q[2] * d.z; a = Math.min(a, t); z = Math.max(z, t); } return z - a; }; if (e(U) > e(V)) { const t = U.clone(); U.copy(V); V.copy(t); } }
    const nn = nx.clone().transformDirection(this.M);
    pts.forEach((q, i) => {
      A.set(q[0], q[1], q[2]);
      if (uv) b.u.push(uv[i][0], uv[i][1]); else b.u.push(A.dot(U) / s, A.dot(V) / s);
      A.applyMatrix4(this.M); b.p.push(A.x, A.y, A.z); b.n.push(nn.x, nn.y, nn.z); b.c.push(this.c.r * jit, this.c.g * jit, this.c.b * jit);
    });
    for (let i = 2; i < pts.length; i++) { b.i.push(o, o + i - 1, o + i); if (both) b.i.push(o, o + i, o + i - 1); }
    return this;
  }
  box(w, h, d, x = 0, y = 0, z = 0, skip = '') {
    const a = x - w / 2, b = x + w / 2, e = y, f = y + h, g = z - d / 2, k = z + d / 2;
    if (!skip.includes('f')) this.poly([[a, e, k], [b, e, k], [b, f, k], [a, f, k]]);
    if (!skip.includes('k')) this.poly([[b, e, g], [a, e, g], [a, f, g], [b, f, g]]);
    if (!skip.includes('r')) this.poly([[b, e, k], [b, e, g], [b, f, g], [b, f, k]]);
    if (!skip.includes('l')) this.poly([[a, e, g], [a, e, k], [a, f, k], [a, f, g]]);
    if (!skip.includes('t')) this.poly([[a, f, k], [b, f, k], [b, f, g], [a, f, g]]);
    if (!skip.includes('b') && y > .01) this.poly([[a, e, g], [b, e, g], [b, e, k], [a, e, k]]);
    return this;
  }
  // Straight bar of square section between two points.
  bar(p, q, t = .1, t2 = t) {
    const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), L = d.length(); if (L < 1e-4) return this;
    d.normalize(); const up = Math.abs(d.y) > .99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, d).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    this.st.push(this.M.clone()); this.M.multiply(new THREE.Matrix4().makeBasis(x, y, d).setPosition(a));
    const s = 'b'; this.box(t, t2, L, 0, -t2 / 2, L / 2, s); this.poly([[-t / 2, -t2 / 2, 0], [t / 2, -t2 / 2, 0], [t / 2, -t2 / 2, L], [-t / 2, -t2 / 2, L]]);
    this.M = this.st.pop(); return this;
  }
  // Lathe-like tube along y; profile [[r,y],...], caps closed when r=0 ends are given.
  lathe(prof, n = 12, x = 0, y = 0, z = 0) {
    const b = this.buf(), s = scaleOf[this.mt] || 1, jit = 1 + (this.r() - .5) * 2 * this.j;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], o = b.p.length / 3, dl = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / dl, nr = (y1 - y0) / dl;
      for (let i = 0; i <= n; i++) {
        const t = i / n * Math.PI * 2, c = Math.cos(t), q = Math.sin(t);
        for (const [r, yy] of [[r0, y0], [r1, y1]]) {
          A.set(x + c * r, y + yy, z + q * r).applyMatrix4(this.M); B.set(c * nr, ny, q * nr).transformDirection(this.M);
          b.p.push(A.x, A.y, A.z); b.n.push(B.x, B.y, B.z); b.u.push(-t * Math.max(r0, r1) / s, yy / s); b.c.push(this.c.r * jit, this.c.g * jit, this.c.b * jit);
        }
        if (i < n) { const a = o + i * 2; b.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    return this;
  }
  cyl(r0, r1, h, x = 0, y = 0, z = 0, n = 10) { return this.lathe([[r0, 0], [r1, h], [0, h]], n, x, y, z); }
  // Painted look for small models: const s = k.snap(); …; k.wash(s) darkens folds and undersides, dusts what is near the ground.
  snap() { const o = {}; for (const n in this.b) o[n] = this.b[n].p.length; return o; }
  wash(s, { amt = .3, dust = .25, dy = .6, scale = 5 } = {}) {
    const y0 = this.M.elements[13];
    for (const n of ['plain', 'gloss', 'plank', 'board', 'boardh']) { const b = this.b[n]; if (!b) continue; for (let i = s[n] || 0; i < b.p.length; i += 3) {
      const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2], v = Math.sin(x * scale + 1.7 * Math.sin(z * scale * .8 + y * 3)) * Math.sin(y * scale * 1.3 + z * scale), f = 1 + amt * (b.n[i + 1] * .75 - .12 + v * .3), d = dust * Math.max(0, 1 - (y - y0) / dy);
      b.c[i] = b.c[i] * f * (1 - d) + .30 * d; b.c[i + 1] = b.c[i + 1] * f * (1 - d) + .235 * d; b.c[i + 2] = b.c[i + 2] * f * (1 - d) + .16 * d; } }
    return this;
  }
  // Horizontal cylinder along local x, centred.
  hcyl(r, L, x = 0, y = 0, z = 0, n = 12, r1 = r) {
    this.st.push(this.M.clone()); T.makeRotationZ(-Math.PI / 2); T.setPosition(x - L / 2, y, z); this.M.multiply(T);
    this.lathe([[0, 0], [r, 0], [r1, L], [0, L]], n); this.M = this.st.pop(); return this;
  }
  // Cylinder across the track (axis z), centred.
  zcyl(r, L, x = 0, y = 0, z = 0, n = 12) {
    this.st.push(this.M.clone()); T.makeRotationX(Math.PI / 2); T.setPosition(x, y, z - L / 2); this.M.multiply(T);
    this.lathe([[0, 0], [r, 0], [r, L], [0, L]], n); this.M = this.st.pop(); return this;
  }
  // Smooth skin over rings of equal point count; rings run back to front, points anticlockwise seen from the front.
  loft(rings, caps = 3) {
    const b = this.buf(), o = b.p.length / 3, n = rings[0].length, N = rings.map(r => r.map(() => new THREE.Vector3())), jit = 1 + (this.r() - .5) * 2 * this.j, s = scaleOf[this.mt] || 1;
    const add = (i, j, k, l, m, q) => { A.set(...rings[i][j]); B.set(...rings[k][l]).sub(A); C.set(...rings[m][q]).sub(A); B.cross(C); N[i][j].add(B); N[k][l].add(B); N[m][q].add(B); };
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < n; j++) { add(i, j, i + 1, j + 1, i + 1, j); add(i, j, i, j + 1, i + 1, j + 1); }
    if (Math.hypot(...rings[0][0].map((v, q) => v - rings[0][n - 1][q])) < 1e-4) for (const r of N) { r[0].add(r[n - 1]); r[n - 1].copy(r[0]); }
    rings.forEach((r, i) => r.forEach((p, j) => { A.set(...p).applyMatrix4(this.M); B.copy(N[i][j]).normalize().transformDirection(this.M); b.p.push(A.x, A.y, A.z); b.n.push(B.x, B.y, B.z); b.u.push(p[0] / s, (j / n) * 3 / s); b.c.push(this.c.r * jit, this.c.g * jit, this.c.b * jit); }));
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < n; j++) { const a = o + i * n + j, c = a + n; b.i.push(a, c + 1, c, a, a + 1, c + 1); }
    if (caps & 1) this.poly(rings[0].slice().reverse()); if (caps & 2) this.poly(rings[rings.length - 1]); return this;
  }
  text(t, w, h, x, y, z, o = {}) { // upright plate facing +z, centre x, bottom y
    const u = plate(t, w, h, o), mt = this.mt, c = this.hex, j = this.j; this.m('sign', 0xffffff); this.j = 0;
    this.poly([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]);
    this.j = j; return this.m(mt, c);
  }
  build(o = {}) {
    const g = new THREE.Group(), P = { p: [], n: [], u: [], c: [], i: [] }, all = { paint: P }, add = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); };
    for (const [n, b] of Object.entries(this.b)) { const f = PAINT[n]; if (!f || o.apart && (n === 'lamp' || n === 'glass')) { all[n] = b; continue; } const at = P.p.length / 3; add(P.p, b.p); add(P.n, b.n); add(P.c, b.c); for (let i = 0; i < b.p.length / 3; i++) P.u.push(f[0], f[1]); for (let i = 0; i < b.i.length; i++) P.i.push(b.i[i] + at); }
    for (const [n, b] of Object.entries(all)) {
      if (!b.i.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      geo.setIndex(b.i); const m = new THREE.Mesh(geo, mats[n]);
      m.castShadow = o.cast ?? (n !== 'black'); m.receiveShadow = o.receive ?? true; if (o.fixed) { m.matrixAutoUpdate = false; } g.add(m);
    }
    this.b = {}; return g;
  }
}

// Cuts big static meshes into squares, so that what lies outside the view is not drawn; parts smaller than a pixel from afar are kept apart and left out there.
export function quarter(root, size = 160, tiers = [[.3, 200], [.55, 340], [1.1, 700]]) {
  const L = []; root.updateMatrixWorld(true); root.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.geometry.index?.count > 36000 && !Array.isArray(m.material)) L.push(m); }); const small = [];
  for (const m of L) {
    const g = m.geometry, p = g.attributes.position.array, ix = g.index.array, cells = new Map();
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, e = (u, v) => (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2, k = Math.floor(p[a] / size) + '|' + Math.floor(p[a + 2] / size), w = Math.sqrt(Math.max(e(a, b), e(b, c), e(c, a))), tier = tiers.findIndex(q => w < q[0]); const ky = k + '|' + tier; let l = cells.get(ky); if (!l) cells.set(ky, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
    for (const [k, l] of cells) { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(l); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of l) for (let d = 0; d < 3; d++) { const v = p[i * 3 + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; } q.boundingSphere = new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
      const o = new THREE.Mesh(q, m.material); o.name = m.name; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.renderOrder = m.renderOrder; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); m.parent.add(o); const tier = +k.split('|')[2]; if (tier >= 0) small.push([o, tiers[tier][1]]); }
    m.parent.remove(m);
  }
  const c = new THREE.Vector3(); return eye => { for (const [o, far] of small) { const b = o.geometry.boundingSphere; o.visible = eye.distanceTo(c.copy(b.center).applyMatrix4(o.matrixWorld)) - b.radius < far * reach.k; } };
}

// Footprints of all houses, so that no tree crown grows through a wall or a roof.
const HOUSES = [];
export function claim(k, w, d) { const e = k.M.elements; HOUSES.push([e[12], e[14], e[0], e[2], w / 2, d / 2]); } // e[0], e[2]: cosine and minus sine of the turn
export function inHouse(x, z, r) { for (const [hx, hz, c, s, w, d] of HOUSES) { const a = x - hx, b = z - hz; if (a * a + b * b > 1600) continue; const u = Math.max(0, Math.abs(a * c + b * s) - w), v = Math.max(0, Math.abs(-a * s + b * c) - d); if (u * u + v * v < r * r) return true; } return false; }
