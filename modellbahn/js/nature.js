// Trees, bushes, conifers, tufts, rock outcrops, vines.
import * as THREE from 'three';
import { rng, noise, canvas, clamp, lerp, OPEN, inHouse } from './util.js';
import { photo } from './look.js';
import { height, slope, inside, occupied, nearTrack } from './terrain.js';
import { lakeR } from './world.js';
import { thin } from './detail.js';

function grassTex() { // a tuft of blades
  const s = 256, c = canvas(s), g = c.getContext('2d'), r = rng(22); g.fillStyle = 'rgb(150,150,130)';
  for (let i = 0; i < 150; i++) { const x = 40 + r() * 176, h = 70 + r() * 175, l = (x - 128) * .7 * r() + r() * 50 - 25, v = 120 + r() * 135; g.strokeStyle = `rgb(${v | 0},${v | 0},${v * .85 | 0})`; g.lineWidth = 1.6 + r() * 2.6; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x, 256 - h * .6, x + l, 256 - h); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, col, uv = [0, 0, 1, 1]) { const o = this.p.length / 3; for (const [v, t, i] of [[a, [uv[0], uv[1]], 0], [b, [uv[2], uv[1]], 1], [c, [uv[2], uv[3]], 2], [d, [uv[0], uv[3]], 3]]) { this.p.push(v.x, v.y, v.z); const m = Array.isArray(n) ? n[i] : n; this.n.push(m.x, m.y, m.z); this.u.push(...t); this.c.push(col, col, col); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Crumbled-foam clumps, four variants: thousands of grains, dark inside and below, lit on top.
function foamTex() {
  const S = 1024, H = S / 2, c = canvas(S), g = c.getContext('2d'), r = rng(77); g.clearRect(0, 0, S, S);
  for (let q = 0; q < 4; q++) {
    const X = (q & 1) * H + H / 2, Y = (q >> 1) * H + H / 2, arm = Array.from({ length: 7 }, (_, i) => [i * .9 + r() * .7, .62 + r() * .5]), L = Array.from({ length: 90 }, (_, i) => { const f = Math.sqrt((i + .5) / 90), m = arm[i % 7], a = m[0] + (r() - .5) * (1.5 - f), d = f * 212 * m[1]; return [Math.cos(a) * d, Math.sin(a) * d * .9, 24 - f * 13 + r() * 9, r()]; }), G = [];
    for (let i = 0; i < 9000; i++) { const l = L[(r() * 90) | 0], a = r() * 6.283, d = Math.pow(r(), .6) * 1.15, x = l[0] + Math.cos(a) * d * l[2] * 1.15, y = l[1] + Math.sin(a) * d * l[2] * .85; if (Math.hypot(x, y) > H / 2 - 12) continue; const z = Math.sqrt(Math.max(0, 1 - d * d)), lit = clamp(.46 - Math.sin(a) * d * .26 - y / H * .5 + z * .1 + (l[3] - .5) * .42, 0, 1); G.push([x, y, l[3] * 1.6 + z + r() * .8, lit]); }
    G.sort((a, b) => a[2] - b[2]);
    for (const [x, y, z, lit] of G) { const v = lerp(58, 246, clamp(lit * .72 + z * .1 - .04 + (r() - .5) * .6, 0, 1)), R = 1.7 + r() * 2.9; g.fillStyle = `rgb(${v * (1 + (r() - .5) * .1) | 0},${v | 0},${v * .82 | 0})`; g.beginPath(); g.ellipse(X + x, Y + y, R, R * (.5 + r() * .5), r() * 3.14, 0, 6.3); g.fill(); }
  }
  const d = g.getImageData(0, 0, S, S), p = d.data; for (let k = 0; k < p.length; k += 4) if (!p[k + 3]) { p[k] = 118; p[k + 1] = 120; p[k + 2] = 92; p[k + 3] = 1; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Crown of foam puffs on ellipsoid lobes, unit height 1. Puffs turn to the viewer in the vertex shader (ctr, off); the stored quads cast the shadow.
function crown(seed, cards, lobes, size) {
  const g = new Geo(), r = rng(seed), ctr = [], off = [];
  for (let i = 0; i < cards; i++) {
    const L = lobes[i % lobes.length], th = r() * 6.283, y = r() * 1.8 - .85, q = Math.sqrt(Math.max(0, 1 - y * y)), dir = V(Math.cos(th) * q, y, Math.sin(th) * q), k = .55 + r() * .4;
    const p = V(L[0] + dir.x * L[3] * k, L[1] + dir.y * L[4] * k, L[2] + dir.z * L[3] * k), s = size * (.7 + r() * .6) * .58, a = (r() - .5) * .9, f = r() < .5 ? 1 : -1;
    const face = V(dir.x + r() - .5, dir.y * .7 + r() * .7 - .1, dir.z + r() - .5).normalize(), u = V(0, 1, 0).cross(face).normalize(), v = face.clone().cross(u), out = V(p.x, (p.y - .5) * .8 + .12, p.z).multiplyScalar(2.2).add(dir).normalize();
    const n = V(out.x, out.y + .25, out.z).normalize(), sh = lerp(.6, 1.3, clamp((dir.y + .8) / 1.7 * .55 + (k - .55) * .9, 0, 1)) * (.85 + r() * .3), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [(x * Math.cos(a) - y * Math.sin(a)) * s, (x * Math.sin(a) + y * Math.cos(a)) * s]);
    const w = (r() * 4) | 0, U = (w & 1) * .5, W = (w >> 1) * .5; g.quad(...P.map(([x, y]) => p.clone().addScaledVector(u, x).addScaledVector(v, y)), n, sh, f > 0 ? [U, W, U + .5, W + .5] : [U + .5, W, U, W + .5]);
    for (const o of P) { ctr.push(p.x, p.y, p.z); off.push(...o); }
  }
  const b = g.build(); b.setAttribute('ctr', new THREE.Float32BufferAttribute(ctr, 3)); b.setAttribute('off', new THREE.Float32BufferAttribute(off, 2)); return b;
}
// From afar a crown needs fewer, larger puffs: the first part of the same list, spread evenly over the limbs.
function sparse(g, part) { const q = new THREE.BufferGeometry(), n = Math.ceil(g.index.count / 6 * part), o = g.attributes.off.clone(), k = Math.pow(1 / part, .42); for (let i = 0; i < o.array.length; i++) o.array[i] *= k; for (const a in g.attributes) q.setAttribute(a, a === 'off' ? o : g.attributes[a]); q.setIndex(g.index); q.setDrawRange(0, n * 6); q.boundingSphere = g.boundingSphere; return q; }
// Growth habit of the hand-made trees: a slightly crooked stem, bare limbs, a separate clump of foam at every limb end with air between.
function habit(seed, n, y0, reach, rad, flat = .7) {
  const r = rng(seed), lobes = [], p = [], I = [], sway = [(r() - .5) * .07, r() * 6, (r() - .5) * .07], stem = y => V(Math.sin(y * 4 + sway[1]) * sway[0] * y * 1.6, y, Math.cos(y * 3 + sway[1]) * sway[2] * y * 1.6);
  const limb = (a, b, q0, q1) => { const o = p.length / 3, d = b.clone().sub(a).normalize(), u = V(d.z + .01, 0, -d.x).normalize(), v = d.clone().cross(u); for (const [c, q] of [[a, q0], [b, q1]]) for (let k = 0; k < 4; k++) { const t = k * 1.571; p.push(c.x + (u.x * Math.cos(t) + v.x * Math.sin(t)) * q, c.y + (u.y * Math.cos(t) + v.y * Math.sin(t)) * q, c.z + (u.z * Math.cos(t) + v.z * Math.sin(t)) * q); } for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; I.push(o + k, o + m, o + 4 + k, o + m, o + 4 + m, o + 4 + k); } };
  for (let i = 0; i < 6; i++) limb(stem(i * .155), stem((i + 1) * .155), .021 * (1 - i * .15), .021 * (.85 - i * .15));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = lerp(y0, .93, t), a = i * 2.4 + r() * 1.1, prof = Math.sqrt(Math.sin(Math.PI * clamp(.2 + t * .72, 0, 1))), q = i === n - 1 ? 0 : reach * prof * (.55 + r() * .55), s = rad * (.72 + .4 * prof) * (.75 + r() * .5), c = stem(y).add(V(Math.cos(a) * q, 0, Math.sin(a) * q));
    lobes.push([c.x, c.y, c.z, s, s * flat * (.8 + r() * .4)]); if (q) limb(stem(Math.max(.1, y - .09 - q * .5)), c, .009, .003);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals(); return { lobes, wood: g };
}
function conifer(seed, tiers, base, few = 1, plain = 0) { // whorls of drooping needle branches, each a bent strip
  const g = new Geo(), r = rng(seed);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = lerp(base, .95, Math.pow(t, .92)), w = lerp(.27, .05, Math.pow(t, .95)), m = Math.max(4, Math.round((t > .8 ? 7 : t > .5 ? 10 : 14) * few)), o = i * 2.4;
    for (let k = 0; k < m; k++) {
      const a = o + (k + (r() - .5) * .5) / m * 6.283, c = Math.cos(a), s = Math.sin(a), L = w * (.74 + r() * .42), hw = (L * (.2 + r() * .1) + .014) * Math.pow(few, -.75), tw = (r() - .5) * .5;
      const yj = (r() - .5) * .05 * (1 - t), P = (f, dy, q) => V(c * L * f - s * hw * q, y + yj + dy * L + tw * hw * q, s * L * f + c * hw * q), n = V(c * .6, 1, s * .6).normalize(), sh = .85 + .35 * t + r() * .4;
      if (plain) { g.quad(P(0, .2, 1), P(0, .2, -1), P(1.03, -.36, -1), P(1.03, -.36, 1), n, sh * 1.7, [0, 0, 1, 1]); continue; }
      g.quad(P(0, .2, 1), P(0, .2, -1), P(.55, -.2, -1), P(.55, -.2, 1), n, sh, [0, 0, 1, .55]); g.quad(P(.55, -.2, 1), P(.55, -.2, -1), P(1.03, -.36, -1), P(1.03, -.36, 1), n, sh * 2.5, [0, .55, 1, 1]);
    }
  }
  for (let k = 0; k < 2; k++) { const px = k ? V(.022, 0, 0) : V(0, 0, .022), t = V(0, 1.04, 0), b = V(0, .88, 0); g.quad(b.clone().sub(px), b.clone().add(px), t.clone().add(px), t.clone().sub(px), V(0, 1, 0), 1, [0, .4, 1, 1]); }
  return g.build();
}
function tuft() { const g = new Geo(); for (let k = 0; k < 2; k++) { const a = k * 1.57 + .4, c = Math.cos(a) * .5, s = Math.sin(a) * .5; g.quad(V(-c, -.05, -s), V(c, -.05, s), V(c * 1.1, .95, s * 1.1), V(-c * 1.1, .95, -s * 1.1), V(0, 1, 0), 1); } return g.build(); }
function rockGeo(seed) { // a weathered limestone face: bulging slab cut into ledges, back buried in the slope
  const X = 34, Y = 26, P = [], T = [], C = [], I = [], sx = seed * 37, bed = (x, y) => { const v = y * 6.5 + noise(sx + x * 9, 3) * 1.6, f = v - Math.floor(v), k = Math.floor(v); return [noise(k * 31 + sx, k * 17) * .8 + (noise(sx + x * 26 + k * 40, k * 9) - .5) * .7, f]; };
  for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
    const x = i / X * 2 - 1, y = j / Y, [b, f] = bed(x, y), edge = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 3.2 + noise(sx, y * 60) * 2)), .5), top = clamp((1 - y) * 7, 0, 1), n = noise(sx + x * 40, y * 60 + sx) - .5;
    const cr = Math.pow(clamp(1 - Math.min(f, 1 - f) * 7, 0, 1), 2) * .13, z = (.34 + b * .3 + n * .1 - cr - y * .34) * edge * (.35 + .65 * top) - .12;
    P.push(x * (1 - y * .16) + n * .03, y * (.82 + noise(sx + x * 20, 77) * .36) - .06, z); T.push(x * .42 + sx, y * .4); const q = .72 + .45 * (1 - cr * 6) * (.6 + f * .5); C.push(q, q, q);
  }
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i; I.push(a, a + 1, a + X + 2, a, a + X + 2, a + X + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

export const PAL = {
  leaf: [0x64703e, 0x747c42, 0x4f6440, 0x7e8048, 0x48583a, 0x66703e, 0x425238], olive: [0x857b48, 0x8f8049, 0x747040], yellow: [0xb3a24a, 0xc2a83e, 0x9c9446], chestnut: [0x7d7a30, 0x858034],
  autumn: [0x97773f, 0x8a663c, 0xa38649], fir: [0x5c6654, 0x545e48, 0x666c58, 0x505a4a], pine: [0x4c5a3c, 0x44523a, 0x566040, 0x46523c], vine: [0x6f8a34, 0x7c933a, 0x5f7a2e], ivy: [0x5f7230, 0x73803a, 0x8a8a40],
};
const items = { tree: [], tree2: [], tree3: [], bush2: [], big: [], bush: [], tall: [], fir: [], fir2: [], tuft: [], rock: [], rock2: [], trunk: [] };
const R = rng(31), pick = a => a[(R() * a.length) | 0];
let skip = false; // set while the next plant would reach into the space a train needs
const put = (kind, x, y, z, sx, sy, col, ry = R() * 6.283) => { if (!skip) items[kind].push([x, y, z, sx, sy, col, ry]); };
const tone = (hex, v = .3) => new THREE.Color(hex).multiplyScalar((1 - v / 2 + R() * v) * 1.5);

export function tree(x, z, h = 11, pal = 'leaf', w = 1, y = height(x, z)) { skip = nearTrack(x, z, h * w * .47, y + h * .18, y + h) || nearTrack(x, z, .5, y, y + h);
  const kind = h > 13 ? 'big' : w < .8 ? 'tall' : ['tree', 'tree2', 'tree3'][(R() * 3) | 0]; put(kind, x, y, z, h * w, h, tone(pick(PAL[pal]))); put('trunk', x, y - .6, z, h * .021 * w, h * .16 + .6, new THREE.Color(0x5e4a38));
}
export function fir(x, z, h = 10, y = height(x, z)) { skip = nearTrack(x, z, h * .4, y, y + h); put(R() < .5 ? 'fir' : 'fir2', x, y, z, h * (.9 + R() * .3), h, tone(pick(PAL.fir), .3)); put('trunk', x, y - .5, z, h * .022, h * .7, new THREE.Color(0x54402e)); }
export function pine(x, z, h = 12, y = height(x, z)) { skip = nearTrack(x, z, h * .24, y, y + h); // shaggy dark columnar trees of the skyline
  put('tall', x, y + h * .02, z, h * (.62 + R() * .2), h, tone(pick(PAL.pine), .4)); 
}
export function vine(x, z, h, pal, y) { skip = false; put(R() < .5 ? 'bush' : 'bush2', x, y + h * .22, z, 1.45, h * .85, tone(pick(PAL[pal]), .4)); }
export function bush(x, z, s = 3, pal = 'leaf', y = height(x, z)) { skip = nearTrack(x, z, s * .76, y - s * .1, y + s); put(R() < .5 ? 'bush' : 'bush2', x, y - s * .12, z, s, s * (.7 + R() * .3), tone(pick(PAL[pal]))); }
export function rock(x, z, w = 9, h = 5, ry = 0, y = height(x, z)) { const dx = Math.sin(ry) * 3, dz = Math.cos(ry) * 3; if (height(x + dx, z + dz) > height(x - dx, z - dz) + .5) ry += Math.PI; /* the modelled face looks downhill */ if (OPEN) { const q = (Math.max(height(x + dx, z + dz), height(x - dx, z - dz)) - y + .7) / .93; if (q < Math.min(h, 2.2)) return; h = Math.min(h, q); } /* no slab stands clear of the slope behind it */ skip = nearTrack(x, z, w * .56, y - h * .3, y + h); put(R() < .5 ? 'rock' : 'rock2', x, y - h * .22, z, w / 2, h * 1.15, tone(0xc9c0ab, .2), ry + (R() - .5) * .3); }
export function grass(x, z, s, col, y = height(x, z)) { skip = nearTrack(x, z, s * .3 - .5, y, y + s); put('tuft', x, y, z, s * 1.2, s, tone(col).multiplyScalar(.62)); }

const free = (x, z, r, bits = 255) => { for (let a = 0; a < 6.28; a += 1.05) if (occupied(x + Math.cos(a) * r, z + Math.sin(a) * r, bits)) return false; return !occupied(x, z, bits); };
// Random planting inside a polygon.
export function scatter(poly, n, r, fn, bits = 255) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
  for (let i = 0; i < n; i++) { const x = a + R() * (b - a), z = c + R() * (d - c); if (inside(poly, x, z) && free(x, z, r, bits)) fn(x, z, R); }
}
export function along(pts, step, jit, fn) { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) { const t = (k + R() * .6) / n; fn(a[0] + (b[0] - a[0]) * t + (R() - .5) * jit, a[1] + (b[1] - a[1]) * t + (R() - .5) * jit, R); } } }

// Light versions of the same trees for the wide country: few large puffs, plain needle skirts; clumps far away.
let mL0, mN0;
export function lowTrees(list, r) {
  list = list.filter(t => t[4] === 'grove' || !inHouse(t[0], t[2], t[3] * .3));
  const g = new THREE.Group(), blob = (seed, n, w, y0, y1, rad) => { const q = rng(seed); return Array.from({ length: n }, (_, i) => { const a = i * 2.4 + q(), t = (i + .5) / n; return [Math.cos(a) * w * Math.sin(PI * (.2 + t * .7)), lerp(y0, y1, t), Math.sin(a) * w * Math.sin(PI * (.2 + t * .7)), rad, rad * .8]; }); }, PI = Math.PI;
  const skirts = (S, T = 5, n = 5) => { const o = new Geo(); for (const [x, z, h] of S) for (let i = 0; i < T; i++) { const y = i * .85 / T * h, w = (.27 - i * .23 / T) * (h + .15); for (let k = 0; k < n; k++) { const a = (k + i * .5) / n * 6.283, b = a + 6.283 / n, P = (t, s, dy) => V(x + Math.cos(t) * s, y + dy, z + Math.sin(t) * s), N = t => V(Math.cos(t), .75, Math.sin(t)).normalize(), c = .7 + i * .65 / T + [0, .36, .13][T % 3 && T < 3 ? T : 0], H = [0, 1.13, .72][T % 3 && T < 3 ? T : 0] * h || 1.7 / T * h; o.quad(P(a, w, .02), P(b, w, .02), P(b, w * .12, H), P(a, w * .12, H), [N(a), N(b), N(b), N(a)], c, [0, 1, 1, 0]); } } return o.build(); };
  const defs = { tree: [crown(71, 15, blob(3, 6, .2, .22, .82, .2), .5), mL0], tree2: [crown(72, 15, blob(4, 7, .24, .2, .8, .19), .47), mL0], grove: [crown(73, 11, [[0, .5, 0, .3, .3], [.6, .4, .1, .3, .3], [-.5, .42, .35, .3, .3], [-.2, .45, -.6, .3, .3], [.45, .38, -.5, .28, .28], [.3, .4, .6, .28, .28]], .82), mL0], fir: [skirts([[0, 0, 1]]), mN0], firs: [skirts([[0, 0, 1], [.5, .2, .85], [-.4, .4, .92], [-.15, -.5, .8]], 3, 4), mN0] };
  const half = { tree: sparse(defs.tree[0], .6), tree2: sparse(defs.tree2[0], .6), grove: sparse(defs.grove[0], .64), fir: skirts([[0, 0, 1]], 3, 4), firs: skirts([[0, 0, 1], [.5, .2, .85], [-.4, .4, .92], [-.15, -.5, .8]], 2, 3), far: skirts([[0, 0, 1], [.5, .2, .85], [-.4, .4, .92], [-.15, -.5, .8]], 1, 3) };
  const cells = {}; for (const t of list) { const c = Math.hypot(t[0], t[2]) > 820 ? 700 : 340, k = t[4] === 'tree' && r() < .5 && c < 700 ? 'tree2' : t[4]; (cells[k + '|' + c + '|' + Math.floor(t[0] / c) + '|' + Math.floor(t[2] / c)] ||= []).push(t); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0);
  for (const [k, L] of Object.entries(cells)) { const n = k.split('|')[0], im = new THREE.InstancedMesh(defs[n][0], defs[n][1], L.length); L.forEach((t, i) => { M.compose(V(t[0], t[1], t[2]), Q.setFromAxisAngle(Y, r() * 6.283), V(t[3] * (.9 + r() * .25), t[3], t[3] * (.9 + r() * .25))); im.setMatrixAt(i, M); im.setColorAt(i, new THREE.Color(PAL[n[0] === 'f' ? 'pine' : r() < .08 ? 'olive' : 'leaf'][(r() * 3) | 0]).multiplyScalar(1.15 + r() * .5)); }); thin(im, null, defs[n][0], n === 'grove' ? [[420, half.grove], [850, sparse(defs.grove[0], .4)]] : n === 'firs' ? [[230, half.firs], [620, half.far]] : n === 'fir' ? [[260, half.fir]] : [[330, half[n]], [560, sparse(defs[n][0], .36)]]); im.name = 'low'; im.castShadow = Math.max(Math.abs(L[0][0]), Math.abs(L[0][2])) < 700; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
  return g;
}
export function buildNature(mRock, density = 1) {
  { const slabs = [...items.rock, ...items.rock2], inSlab = t => slabs.some(q => { const dx = t[0] - q[0], dz = t[2] - q[2], c = Math.cos(q[6]), n = Math.sin(q[6]); return Math.abs(dx * c - dz * n) < q[3] && Math.abs(dx * n + dz * c) < 2 && t[1] < q[1] + q[4] && t[1] + t[4] > q[1]; }); /* a trunk inside a rock slab */ const gone = new Set(), id = t => t[0].toFixed(3) + '|' + t[2].toFixed(3); for (const n of ['tree', 'tree2', 'tree3', 'big', 'tall', 'fir', 'fir2']) items[n] = items[n].filter(t => { const hit = inHouse(t[0], t[2], t[3] * .24) || (OPEN && inSlab(t)); if (hit) gone.add(id(t)); return !hit; }); items.trunk = items.trunk.filter(t => !gone.has(id(t))); for (const n of ['bush', 'bush2', 'tuft']) if (OPEN) items[n] = items[n].filter(t => !(t[1] < -3.6 && lakeR(t[0], t[2]) < 1.7)); /* drowned in the lake or its outflow */ buildNature.gone = [...gone]; }
  buildNature.trunks = ['tree', 'tree2', 'tree3', 'big', 'tall', 'fir', 'fir2'].flatMap(n => items[n].map(t => [t[0], t[2], t[4] * .025])); buildNature.bushes = ['bush', 'bush2'].flatMap(n => items[n].map(t => [t[0], t[2], t[3] * .5]));
  const grp = new THREE.Group(), leaf = foamTex(), ndl = photo.needle, gr = grassTex();
  const mk = (map, side = THREE.DoubleSide, at = .42) => { const m = new THREE.MeshStandardMaterial({ roughness: .9, map, alphaTest: at, side, vertexColors: true }); m.userData.clean = m.userData.leaf = 1; m.customProgramCacheKey = () => 'leaf'; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .22) discard;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); }; return m; };
  const puff = m => { const f = m.onBeforeCompile; m.customProgramCacheKey = () => 'puff'; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace(/\nif \(abs\(dot[^\n]*discard;/, ''); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ctr; attribute vec2 off;').replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(ctr, 1.);
    { vec2 w = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); mvPosition.xy += off * mix(w.xx, w, .5); mvPosition.z += length(off) * w.y * .25; } gl_Position = projectionMatrix * mvPosition;`); }; return m; };
  mRock.side = THREE.DoubleSide; const mL = puff(mk(leaf)), mN = mk(ndl, THREE.DoubleSide, .35), mG = mk(gr, THREE.DoubleSide, .4), mR = mRock, mT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }); mL0 = mL; mN0 = mk(ndl, THREE.DoubleSide, .3);
  const H = { tree: habit(41, 11, .3, .25, .125), tree2: habit(52, 9, .36, .27, .14), tree3: habit(67, 12, .24, .2, .115), big: habit(9, 23, .24, .285, .108), tall: habit(33, 12, .2, .13, .12, .9) };
  const trunk = new THREE.CylinderGeometry(.5, 1, 1, 5, 1, true); trunk.translate(0, .5, 0);
  const defs = {
    tree: [crown(1, 154, H.tree.lobes, .15), mL, H.tree.wood], tree2: [crown(11, 135, H.tree2.lobes, .16), mL, H.tree2.wood], tree3: [crown(12, 156, H.tree3.lobes, .14), mL, H.tree3.wood], big: [crown(2, 414, H.big.lobes, .122), mL, H.big.wood], tall: [crown(3, 132, H.tall.lobes, .15), mL, H.tall.wood],
    bush: [crown(4, 26, [[0, .4, 0, .34, .36], [.2, .28, .1, .24, .24], [-.18, .3, -.12, .25, .28]], .46), mL], bush2: [crown(14, 26, [[0, .34, 0, .3, .3], [.24, .3, -.08, .26, .26], [-.2, .42, .1, .22, .3]], .44), mL], fir: [conifer(5, 30, .06), mN], fir2: [conifer(6, 25, .1), mN], tuft: [tuft(), mG], rock: [rockGeo(7), mR], rock2: [rockGeo(8), mR], trunk: [trunk, mT],
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0);
  for (const [k, list0] of Object.entries(items)) {
    const far = k === 'fir' ? [[110, conifer(5, 24, .06, .6)], [240, conifer(5, 15, .06, .5, 1)]] : k === 'fir2' ? [[110, conifer(6, 20, .1, .6)], [240, conifer(6, 13, .1, .5, 1)]] : k[0] === 'b' && k !== 'big' ? [[130, sparse(defs[k][0], .5)], [280, sparse(defs[k][0], .27)]] : defs[k][0].attributes.off ? [[150, sparse(defs[k][0], .5)], [320, sparse(defs[k][0], .24)]] : k === 'tuft' ? [[330, null]] : null;
    const list = k === 'tuft' && density < 1 ? list0.filter((_, i) => i % 10 < density * 10) : list0, cells = {};
    for (const it of list) (cells[(it[0] > 90 ? 1 : it[0] > -50 ? 2 : 0) + (it[2] > 90 ? 3 : it[2] > -80 ? 6 : 0)] ||= []).push(it);
    for (const c of Object.values(cells)) {
      const im = new THREE.InstancedMesh(defs[k][0], defs[k][1], c.length);
      c.forEach((t, i) => { const s = k[0] === 't' && k[1] === 'r' && k.length === 5 ? [t[3], t[4], t[3]] : [t[3], t[4], t[3]]; M.compose(V(t[0], t[1], t[2]), Q.setFromAxisAngle(Y, t[6]), V(...s)); im.setMatrixAt(i, M); im.setColorAt(i, t[5]); });
      im.name = k; im.castShadow = k !== 'tuft'; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); if (far && !defs[k][2]) thin(im, null, defs[k][0], far);
      if (defs[k][2]) { const w = new THREE.InstancedMesh(defs[k][2], mT, c.length), br = new THREE.Color(0x5e4a38); c.forEach((_, i) => { im.getMatrixAt(i, M); w.setMatrixAt(i, M); w.setColorAt(i, br); }); w.name = k + ' wood'; w.receiveShadow = true; w.computeBoundingSphere(); grp.add(w); if (far) thin(im, null, defs[k][0], far); thin(w, null, defs[k][2], [[260, null]]); }
    }
  }
  return grp;
}
