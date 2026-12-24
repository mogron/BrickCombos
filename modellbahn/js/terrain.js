// The landscape sheet: height field, painted ground colour, fascia, occupancy map for planting.
import * as THREE from 'three';
import { Kit, noise, clamp, lerp, smooth, canvas, rng, OPEN } from './util.js';
import { photo } from './look.js';
import { HILL_ROAD, VILLAGE_ROAD, FILL, POLY, DPOLY, GUIDES, offGround, tunnels, soffit } from './layout.js';

const X0 = -216, Z0 = -256, X1 = 237, Z1 = 256, G = 1.5, NX = Math.round((X1 - X0) / G) + 1, NZ = Math.round((Z1 - Z0) / G) + 1;
const H = new Float32Array(NX * NZ);
// Vineyard terraces: wall r at x (they swing with the slope in the open country), the steps between the plots, and the terrace a point lies on.
const SWING = [.35, .9, 1.35, 1.5, 1.2, .6, .2];
export const vineZ = (x, r) => -209.2 - r * 3.95 + (OPEN ? SWING[r] * Math.sin(x / 12.5 + .7) + (r && r < 6 ? .42 * Math.sin(x / 5.3 + r * 2.3) : -.4) : 0);
export const vineX = (c, r) => 29 + c * 18.4 + (OPEN ? c === 0 ? [1.6, 0, .4, 2.2, 3.4, 5][r] : c === 3 ? [-3.4, -.6, 0, -1.6, -2.6, -2][r] : c === 1 ? 1.5 * Math.sin(r * .9 + .4) : 1.7 * Math.sin(r * .75 + 2.6) : 0);
const vineU = (x, z) => { if (z > vineZ(x, 0)) return (vineZ(x, 0) - z) / 3.95; for (let r = 0; r < 6; r++) { const a = vineZ(x, r), b = vineZ(x, r + 1); if (z > b) return r + (a - z) / (a - b); } return 6 + (vineZ(x, 6) - z) / 3.95; };
export const inside = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [e, f] = poly[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; };
const segNear = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l, 0, 1), x = a[0] + dx * t, z = a[1] + dz * t; return [Math.hypot(px - x, pz - z), t, x, z]; };

// 1 cm occupancy bitmap: 1 track, 2 road/yard, 4 building, 8 water
const OW = 460, OH = 520, occ = new Uint8Array(OW * OH);
const oi = (x, z) => clamp(Math.round(x - X0), 0, OW - 1) + clamp(Math.round(z - Z0), 0, OH - 1) * OW;
export function mark(x, z, r, bit) { const R = Math.ceil(r); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i * i + j * j <= r * r + .3) occ[oi(x + i, z + j)] |= bit; }
export function markRect(x, z, w, d, ry, bit = 4) { const c = Math.cos(ry), s = Math.sin(ry); for (let i = -w / 2; i <= w / 2; i += .7) for (let j = -d / 2; j <= d / 2; j += .7) occ[oi(x + i * c + j * s, z - i * s + j * c)] |= bit; }
export const occupied = (x, z, bits = 255) => occ[oi(x, z)] & bits;

// Track gauge lookup: is anything between y0 and y1 within r of a train's path?
const lane = new Map(), lk = (x, z) => Math.floor(x / 6) * 4096 + Math.floor(z / 6); let bores = [];
export function nearTrack(x, z, r, y0, y1) { const R = r + 2.3, n = Math.ceil(R / 6); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const l = lane.get(lk(x + i * 6, z + j * 6)); if (l) for (const q of l) if (y1 > q[1] + .45 && y0 < q[1] + 5.7 && (q[0] - x) ** 2 + (q[2] - z) ** 2 < R * R) return true; } return false; }

let feats;
function solve(x, z) {
  let sw = 0, sh = 0;
  for (const f of feats) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    let bd = 1e9, bh = 0; const p = f.p;
    if (p.length === 1) { bd = Math.hypot(x - p[0][0], z - p[0][1]); bh = p[0][2]; }
    for (let i = 0; i + 1 < p.length; i++) { const [d, t] = segNear(x, z, p[i], p[i + 1]); if (d < bd) { bd = d; bh = lerp(p[i][2], p[i + 1][2], t); } }
    const d = Math.max(0, bd - f.r), w = 1 / (d * d * d + .12); sw += w; sh += w * bh;
  }
  return [sh / sw, sw];
}
export function height(x, z) {
  const fx = clamp((x - X0) / G, 0, NX - 1.001), fz = clamp((z - Z0) / G, 0, NZ - 1.001), i = fx | 0, j = fz | 0, a = j * NX + i, u = fx - i, v = fz - j;
  return lerp(lerp(H[a], H[a + 1], u), lerp(H[a + NX], H[a + NX + 1], u), v);
}
export const ground = (x, z) => inside(POLY, x, z) ? height(x, z) : 0;
export const slope = (x, z) => Math.hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) / 3;

const FIX = new Map();
export function computeHeights(paths) {
  for (const p of Object.values(paths)) for (let s = 0; s <= p.len; s += 1) { const q = [...p.at(s)], c = lk(q[0], q[2]); (lane.get(c) || lane.set(c, []).get(c)).push(q); } bores = tunnels(paths);
  feats = GUIDES.map(g => ({ p: g.p, r: g.r }));
  for (const p of Object.values(paths)) {
    let run = [];
    const flush = () => { if (run.length > 1) feats.push({ p: run, r: 2.9 }); run = []; };
    for (let s = 0; s <= p.len; s += 1) {
      const q = p.at(s), off = offGround(p.id, q[0], q[2]);
      if (!off) { mark(q[0], q[2], 3, 1); if (Math.round(s) % 4 === 0 || s + 1 > p.len) run.push([q[0], q[2], q[1]]); } else { flush(); if (p.bare || p.id[0] === 'B' && p.id !== 'BB' || p.id[0] === 'S') mark(q[0], q[2], 2.6, inside(POLY, q[0], q[2]) ? 0 : 1); }
    }
    flush();
  }
  for (const f of feats) { const xs = f.p.map(a => a[0]), zs = f.p.map(a => a[1]), m = 75; f.x0 = Math.min(...xs) - m; f.x1 = Math.max(...xs) + m; f.z0 = Math.min(...zs) - m; f.z1 = Math.max(...zs) + m; }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * G, z = Z0 + j * G; if (x < -84 && z < 196) { H[j * NX + i] = z < -100 ? 25 : 0; continue; }
    const [h, w] = solve(x, z), k = 1 / (1 + w * .8);
    H[j * NX + i] = h + ((noise(x * .9 + 9, z * .9) - .5) * 5 + (noise(x * 3, z * 3 + 60) - .5) * 1.6) * k;
  }
 // Vineyard: six gently sloping terraces behind low walls, and the bare plot at the top right.
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * G, z = Z0 + j * G; if (x < 25 || x > 88 || z > -207 || z < -236) continue; const u = vineU(x, z + .8), r = Math.max(0, Math.min(6, Math.floor(u) + 1)), w = clamp(Math.min(x - 25, 88 - x) / 3.5, 0, 1); H[j * NX + i] = lerp(H[j * NX + i], x > (OPEN ? vineX(2, 5) - .3 : 65.6) && u > 4 ? lerp(28.7, 33.6, clamp((u - 4) / 2, 0, 1)) : 14.4 + r * 3.2 - (r && (OPEN ? u < 6 : r < 6) ? 1.75 * (1 - Math.min(1, (u - Math.floor(u)) * 1.15)) : 0), w); }
  // Round off the steep banks so that the sheet does not break into spikes.
  for (let pass = 0; pass < 3; pass++) { const O = H.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i, x = X0 + i * G, z = Z0 + j * G; if ((x < -80 && z < 199) || (x > 25 && x < 88 && z < -205 && z > -236) || occupied(x, z, 1)) continue; const g = Math.max(Math.abs(O[q + 1] - O[q - 1]), Math.abs(O[q + NX] - O[q - NX])) / (2 * G); if (g > .7) H[q] = lerp(O[q], (O[q + 1] + O[q - 1] + O[q + NX] + O[q - NX] + O[q + NX + 1] + O[q - NX - 1] + O[q + NX - 1] + O[q - NX + 1]) / 8, Math.min(1, g - .4)); } }
  // Enough hill over every bore, and none of it hanging into the clear space in front of a portal.
  for (const t of bores) for (let s = t.s0 + 1.4; s <= t.s1 - 1.4; s += 1) { const q = t.p.at(s); if (q[0] < -80 && q[2] < 200) continue; for (let i = Math.ceil((q[0] - 8 - X0) / G); i <= (q[0] + 8 - X0) / G; i++) for (let j = Math.ceil((q[2] - 8 - Z0) / G); j <= (q[2] + 8 - Z0) / G; j++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const x = X0 + i * G, z = Z0 + j * G, d = Math.hypot(x - q[0], z - q[2]); if (d > 8 || occupied(x, z, 1)) continue; const h = q[1] + t.oh + 1.3 - Math.max(0, d - 3.6) * 2.2; if (H[j * NX + i] < h) H[j * NX + i] = h; } }
  for (const t of bores) for (const [m, s, e] of [[t.m0, t.s0, -1], [t.m1, t.s1, 1]]) if (m && !t.flat && !(e < 0 ? t.flat0 : t.flat1)) for (let u = .2; u < 9; u += .7) { const q = t.p.at(clamp(s + e * u, 0, t.p.len)), d = t.p.dir(s), c = t.p.at(s); for (let i = Math.ceil((q[0] - 5 - X0) / G); i <= (q[0] + 5 - X0) / G; i++) for (let j = Math.ceil((q[2] - 5 - Z0) / G); j <= (q[2] + 5 - Z0) / G; j++) { const x = X0 + i * G, z = Z0 + j * G, l = Math.hypot(x - q[0], z - q[2]); if (l > 5 || i < 0 || j < 0 || i >= NX || j >= NZ || ((x - c[0]) * d[0] + (z - c[2]) * d[1]) * e < (l < 3.3 ? -1.3 : -.2)) continue; const h = q[1] + Math.max(0, l - 3.3) * 1.6; if (H[j * NX + i] > h) H[j * NX + i] = h; } }
  // Ground right up to the retaining walls, so that none of them stands free.
  const at = (x0, x1, z0, z1, fn) => { for (let j = Math.max(0, Math.ceil((z0 - Z0) / G)); j <= Math.min(NZ - 1, (z1 - Z0) / G); j++) for (let i = Math.max(0, Math.ceil((x0 - X0) / G)); i <= Math.min(NX - 1, (x1 - X0) / G); i++) { const x = X0 + i * G, z = Z0 + j * G; if (!occupied(x, z, 1)) fn(j * NX + i, x, z); } };
  for (const [a, b, n, d, h] of FILL) at(Math.min(a[0], b[0]), Math.max(a[0], b[0]) + n[0] * d, Math.min(a[1], b[1]), Math.max(a[1], b[1]) + n[1] * d, q => { H[q] = Math.max(H[q], h); });
  at(184, 197.6, 60, 112, q => { H[q] = Math.min(H[q], .1); }); // level yard behind the warehouse
  // No track may hang over a hole: where a cutting has eaten into its bed, put the bank back.
  for (const p of Object.values(paths)) for (let s = 0; s <= p.len; s += 1) { const q = p.at(s); if (q[0] < -80 || offGround(p.id, q[0], q[2]) || height(q[0], q[2]) > q[1] - .5) continue; for (let i = Math.max(0, Math.ceil((q[0] - 9 - X0) / G)); i <= Math.min(NX - 1, (q[0] + 9 - X0) / G); i++) for (let j = Math.max(0, Math.ceil((q[2] - 9 - Z0) / G)); j <= Math.min(NZ - 1, (q[2] + 9 - Z0) / G); j++) { const x = X0 + i * G, z = Z0 + j * G, d = Math.hypot(x - q[0], z - q[2]), h = q[1] - Math.max(0, d - 3.4) * 1.5, n = j * NX + i; if (d < 9 && H[n] < h && !nearTrack(x, z, 3.5, H[n] - .5, h)) FIX.set(n, Math.max(FIX.get(n) ?? -99, h)); } }
  for (const [n, h] of FIX) H[n] = h;
  // Climbing roads lie level from side to side.
  for (const L of [HILL_ROAD, VILLAGE_ROAD]) at(-216, 237, -256, 256, (q, x, z) => { let m = 1e9, h = 0; for (let i = 0; i + 1 < L.length; i++) { const [d, t] = segNear(x, z, L[i], L[i + 1]); if (d < m) { m = d; h = lerp(L[i][2], L[i + 1][2], t); } } if (m < 4.6) H[q] = lerp(h, H[q], clamp((m - 3) / 1.6, 0, 1)); });
}

// ------------------------------------------------------------------ ground paint
const TW = 2048, TH = 2304, S = TW / (X1 - X0), SZ = TH / (Z1 - Z0);
const PAINT = [], FILLS = [];
export const road = (type, w, pts, bit = 2) => PAINT.push({ type, w, pts, bit });
export const area = (type, pts, bit = 2) => FILLS.push({ type, pts, bit });
const TYPE = { gravel: '#ff0000', lane: '#a00000', asphalt: '#00ff00', cobble: '#008000', walk: '#008080', soil: '#0000ff', crop: '#000080', water: '#ff00ff', dark: '#ffff00', meadow: '#00ffff', grass: '#000000' };
const SPL = { ff0000: 0, a00000: 0, '00ffff': undefined, '00ff00': 1, ffff00: 1, '008000': 2, '008080': 2, '0000ff': 3, '000080': 3, ff00ff: 3 };
const RGB = { ff0000: [160, 145, 124], a00000: [160, 144, 118], '00ff00': OPEN ? [143, 134, 119] : [146, 149, 154], '008080': [168, 162, 148], '008000': [122, 118, 116], '0000ff': [108, 80, 56], '000080': [104, 78, 42], ff00ff: OPEN ? [92, 90, 72] : [92, 62, 44], ffff00: [66, 60, 55], '00ffff': [140, 150, 74] };

let cls, MW, MH;
export function paintClasses() {
  // Class map drawn with antialiasing off by thresholding, then softened by noise jitter.
  const mc = canvas(TW / 2, TH / 2), g = mc.getContext('2d', { willReadFrequently: true }), sx = S / 2, sz = SZ / 2;
  g.fillStyle = '#000'; g.fillRect(0, 0, mc.width, mc.height);
  const tr = p => [(p[0] - X0) * sx, (p[1] - Z0) * sz];
  for (const f of FILLS) { g.fillStyle = TYPE[f.type]; g.beginPath(); f.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...tr(p))); g.fill(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const p of PAINT) { g.strokeStyle = TYPE[p.type]; g.lineWidth = p.w * sx; g.beginPath(); p.pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...tr(q))); g.stroke(); }
  cls = g.getImageData(0, 0, mc.width, mc.height).data; MW = mc.width; MH = mc.height;
  for (let j = 2; j < MH - 2; j++) for (let i = 2; i < MW - 2; i++) { // the soft rim of asphalt is not cobble: make it one or the other
    const k = (i + j * MW) * 4, v = cls[k + 1]; if (v < 30 || v > 225 || cls[k] > 60 || cls[k + 2] > 60) continue; let same = 0, tar = 0; for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) { const q = k + (c + b * MW) * 4; if (cls[q] < 60 && cls[q + 2] < 60) { if (cls[q + 1] > 225) tar++; else if (cls[q + 1] === 128) same++; } }
    if (tar && same < 7) cls[k + 1] = v > 110 ? 255 : 0; }
  for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) { const k = (clamp(i * sx | 0, 0, MW - 1) + clamp(j * sz | 0, 0, MH - 1) * MW) * 4, v = cls[k] + cls[k + 1] + cls[k + 2]; if (v > 90) { const sf = cls[k + 1] > 120 && cls[k + 2] > 120 || cls[k + 2] > 90 && cls[k] < 60; occ[i + j * OW] |= sf ? 16 : cls[k] > 120 && cls[k + 2] > 120 ? 8 : 2; } }

}
// Ground textures are laid on from above and from the sides, so that steep banks do not smear.
export const TRI = `
vec3 triW(vec3 n){ vec3 a = pow(abs(n), vec3(5.)); a.y *= 1.6; a = max(a / (a.x + a.y + a.z) - .03, 0.); return a / (a.x + a.y + a.z); }
vec3 tX, tY; // how the place changes from pixel to pixel; with it a texture can be left out where it does not count
vec3 tri(sampler2D t, vec3 p, vec3 a, float k, vec3 X, vec3 Y){ vec3 r = vec3(0.); X *= k; Y *= k; if (a.y > 0.) r += textureGrad(t, p.xz * k, X.xz, Y.xz).rgb * a.y; if (a.x > 0.) r += textureGrad(t, p.zy * k + .37, X.zy, Y.zy).rgb * a.x; if (a.z > 0.) r += textureGrad(t, p.xy * k + .71, X.xy, Y.xy).rgb * a.z; return r; }
vec3 tri(sampler2D t, vec3 p, vec3 a, float k){ return tri(t, p, a, k, tX, tY); }
vec3 flat2(sampler2D t, float k){ return textureGrad(t, wp.xz * k, tX.xz * k, tY.xz * k).rgb; }
vec3 side(sampler2D t, vec3 n, float k){ return abs(n.x) > abs(n.z) ? textureGrad(t, wp.zy * k, tX.zy * k, tY.zy * k).rgb : textureGrad(t, wp.xy * k, tX.xy * k, tY.xy * k).rgb; }`;
export const blades = { value: 1 }; let outer = null; export const setOuter = f => (outer = f);
export function buildTerrain(paths, hq) {
  const SL = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) SL[j * NX + i] = slope(X0 + i * G, Z0 + j * G);
  const c = canvas(TW, TH), cg = c.getContext('2d'), im = cg.createImageData(TW, TH), d = im.data, WT = TW / 2, sp = new Uint8Array(WT * TH / 2 * 4);
  for (let y = 0, o = 0; y < TH; y++) for (let x = 0; x < TW; x++, o += 4) {
    const wx = X0 + (x + .5) / S, wz = Z0 + (y + .5) / SZ, n1 = noise(wx * .8, wz * .8), n2 = noise(wx * 3.1 + 50, wz * 3.1), n3 = noise(wx * 14, wz * 14), n4 = noise(x * .9, y * .9);
    const jx = clamp((x / 2 + (n3 - .5) * 5 + (n4 - .5) * 2) | 0, 0, MW - 1), jz = clamp((y / 2 + (noise(wx * 14 + 99, wz * 14) - .5) * 5) | 0, 0, MH - 1); let k = (jx + jz * MW) * 4; { const k1 = ((x >> 1) + (y >> 1) * MW) * 4, hard = q => cls[q] < 60 && cls[q + 1] > 90; if (hard(k) || hard(k1)) k = k1; } // paved edges stay crisp
   
    let r, gg, b, kind = ''; const v = cls[k] + cls[k + 1] + cls[k + 2], sl = SL[clamp(Math.round((wx - X0) / G), 0, NX - 1) + clamp(Math.round((wz - Z0) / G), 0, NZ - 1) * NX];
    // foam-and-static-grass greens: olive, straw and fresh patches
    const t = smooth(.3, .7, n1), q = smooth(.35, .68, n2);
    r = lerp(lerp(112, 150, t), lerp(136, 172, t), q); gg = lerp(lerp(114, 140, t), lerp(126, 152, t), q); b = lerp(lerp(62, 76, t), lerp(76, 104, t), q);
    r *= .86; gg *= .88; b *= .82;
    if (n3 > .6) { const a = (n3 - .6) * 2; r = lerp(r, 82, a); gg = lerp(gg, 90, a); b = lerp(b, 46, a); }
    const bare = smooth(.8, 2.2, sl + (n2 - .5) * .9); if (bare > 0) { r = lerp(r, 158, bare * .7); gg = lerp(gg, 142, bare * .7); b = lerp(b, 112, bare * .7); }
    if (OPEN) { const e = smooth(20, 2, Math.min(236 - wx, 255 - wz, wx > -78 ? wz + 255 : 99) + (n2 - .5) * 9) * (1 - bare); r = lerp(r, 113 + n3 * 6, e); gg = lerp(gg, 118 + n3 * 6, e); b = lerp(b, 58 + n3 * 4, e); } // the meadow outside comes in over the edge
    if (v <= 90 && occupied(wx + (n3 - .5) * .8, wz + (n4 - .5) * .8, 1)) { kind = 'ff0000'; const w = .85 + n2 * .2; r = 150 * w; gg = 134 * w; b = 114 * w; }
    if (v > 90) {
      const h = ((cls[k] > 200 ? 'ff' : cls[k] > 100 ? 'a0' : '00') + (cls[k + 1] > 200 ? 'ff' : cls[k + 1] > 90 ? '80' : '00') + (cls[k + 2] > 200 ? 'ff' : cls[k + 2] > 90 ? '80' : '00')), m = RGB[h] || RGB.ff0000;
      kind = h; const a = h === '00ffff' ? .6 : h === '0000ff' ? .92 : .97, w = .92 + n2 * .16; r = lerp(r, m[0] * w, a); gg = lerp(gg, m[1] * w, a); b = lerp(b, m[2] * w, a);
      if ((h === 'ff0000' || h === 'a00000') && n1 * .5 + n2 * .5 + (n4 - .5) * .5 > .66) { r = lerp(r, 128, .5); gg = lerp(gg, 128, .5); b = lerp(b, 66, .5); }
      if (h === '000080') { const f = .8 + .3 * Math.sin(wx * 5); r *= f; gg *= f; b *= f; }
    }
    if (!(x & 1) && !(y & 1)) { const q4 = (y / 2 * WT + x / 2) * 4, i4 = SPL[kind]; if (i4 !== undefined) sp[q4 + i4] = 255; }
    const e = 1; d[o] = r * e; d[o + 1] = gg * e; d[o + 2] = b * e; d[o + 3] = 255;
  }
  cg.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.flipY = false;
  const st = new THREE.DataTexture(sp, WT, TH / 2); st.magFilter = THREE.LinearFilter; st.minFilter = THREE.LinearMipmapLinearFilter; st.generateMipmaps = true; st.needsUpdate = true;
  const fd = new Uint8Array(256 * 256 * 4), R = rng(4); for (let i = 0; i < fd.length; i += 4) { fd[i] = R() * 255; fd[i + 1] = R() * 255; fd[i + 3] = 255; }
  const ft = new THREE.DataTexture(fd, 256, 256); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.magFilter = THREE.LinearFilter; ft.minFilter = THREE.LinearMipmapLinearFilter; ft.generateMipmaps = true; ft.needsUpdate = true;
  // Where the sheet has to open for a bore: lowest and highest cut level per texel.
  const cq = new Float32Array(WT * TH / 2), cd = new Uint8Array(WT * TH / 2 * 4), enc = v => clamp(Math.round((v + 3) / 48 * 255), 0, 255);
  for (const t of bores) for (let s = t.s0 - 2.2 * t.m0; s <= t.s1 + 2.2 * t.m1; s += .2) for (let a = -t.hw - .25; a < t.hw + .26; a += .2) { const q = t.p.off(clamp(s, 0, t.p.len), a, 0), i = Math.round((q[0] - X0) * S / 2 - .5), j = Math.round((q[2] - Z0) * SZ / 2 - .5); if (i < 0 || j < 0 || i >= WT || j >= TH / 2) continue; const o = (j * WT + i) * 4, gh = height(q[0], q[2]); if (cd[o + 3] && (gh < q[1] - 1 || gh > q[1] + (t.m0 && s < t.s0 + 5 || t.m1 && s > t.s1 - 5 ? 99 : 9))) continue; if (cd[o + 3] && Math.abs(gh - cq[o / 4] - 2) < Math.abs(gh - q[1] - 2)) continue; cq[o / 4] = q[1]; cd[o] = enc(q[1] + (s < t.s0 || s > t.s1 ? .75 : .15)); cd[o + 1] = enc(q[1] + soffit(t, clamp(a, -t.hw, t.hw)) + .6); cd[o + 2] = clamp(q[1] * 4, 0, 255); cd[o + 3] = 255; }
  const ctx2 = new THREE.DataTexture(cd, WT, TH / 2); ctx2.needsUpdate = true;
  const uni = { cut: { value: ctx2 }, sp: { value: st }, fib: { value: ft }, tG: { value: photo.grass }, tV: { value: photo.gravel }, tA: { value: photo.asphalt }, tC: { value: photo.cobble }, tS: { value: photo.soil }, tR: { value: photo.rock } };
  // The static grass stands in the same pass as the ground: the line of sight is followed down through five heights until it meets a blade.
  const ground = () => {
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.FrontSide, name: 'terrain' }), sh = hq; mat.userData.clean = mat.userData.matt = 1; mat.customProgramCacheKey = () => 'ground' + (sh ? 'fur' : '');
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni, { blades });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; wn = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D cut, sp, fib, tG, tV, tA, tC, tS, tR; uniform float blades; varying vec3 wp, wn;' + TRI).replace('#include <map_fragment>', `#include <map_fragment>
        { vec4 ct = texture2D(cut, vMapUv) * 48.; if (ct.a > 1. && wp.y > ct.r - 3. && wp.y < ct.g - 3.) discard; }
        vec4 w = texture2D(sp, vMapUv); float g = clamp(1. - w.r - w.g - w.b - w.a, 0., 1.); vec3 n = normalize(wn); float stp = smoothstep(.62, .42, n.y); vec2 q = wp.xz; vec3 tw = triW(n); tX = dFdx(wp); tY = dFdy(wp);
        vec3 base = diffuseColor.rgb; float tip = 0., hue = 0.;
        ${sh ? `float dist = length(vViewPosition); if (blades > .5 && g >= .55 && stp <= .5 && dist < 190.) {
          vec3 vd = normalize(cameraPosition - wp); vec3 lean = (vd / max(dot(vd, n), .14) - n) * .42; vec2 a = wp.xz, sl = lean.xz, gx = tX.xz, gy = tY.xz; float jt = texture2D(tG, (wp.xz + wp.y) * .11).g * .5 - .1;
          if (max(tw.x, tw.z) > tw.y + jt) { if (tw.x > tw.z) { a = wp.zy; sl = lean.zy; gx = tX.zy; gy = tY.zy; } else { a = wp.xy; sl = lean.xy; gx = tX.xy; gy = tY.xy; } }
          float len = (.45 + .75 * textureGrad(tG, a * .021, gx * .021, gy * .021).g) * smoothstep(190., 120., dist)${OPEN ? ' * smoothstep(0., 16., min(236. - wp.x, 255. - abs(wp.z)))' : ''};
          for (float h = 1.; h > .1; h -= .2) { if (len < h * .62) continue; vec2 f = textureGrad(fib, (a + sl * h) * .085 + h * .006, gx * .085, gy * .085).rg; if (f.r * len >= h * .62) { tip = h; hue = f.g; break; } } }
        if (tip > 0.) { vec3 dt = tri(tG, wp, tw, .09) / .42; diffuseColor.rgb = base * mix(vec3(1.), dt, .7) * (.62 + .75 * tip) * (.85 + .3 * hue); } else {` : '{'}
        vec3 dt = vec3(0.); if (g > .004) dt += tri(tG, wp, tw, .09) * g; if (w.r > .004) dt += tri(tV, wp, tw, .125) * w.r; if (w.g > .004) dt += ${OPEN ? 'vec3(dot(flat2(tA, .1), vec3(.333))) * vec3(1.06, 1., .92)' : 'flat2(tA, .1)'} * w.g; if (w.b > .004) dt += textureGrad(tC, q.yx * .18, tX.zx * .18, tY.zx * .18).rgb * w.b; if (w.a > .004) { vec3 so = flat2(tS, .13); dt += mix(vec3(dot(so, vec3(.6, .3, .1))), so, .25) * w.a; }
        dt /= max(g + w.r + w.g + w.b + w.a, .2) * .42; vec3 big = textureGrad(tG, wp.xz * .017, tX.xz * .017, tY.xz * .017).rgb / .42; diffuseColor.rgb *= dt * mix(vec3(1.), big, .45 * g + .12);
        if (stp > 0.) { vec3 rk = side(tR, n, .077) / .42 * vec3(.50, .45, .36); diffuseColor.rgb = mix(diffuseColor.rgb, rk, stp * max(step(w.r + w.g + w.b, .5), smoothstep(.55, .38, n.y))); } }`);
    };
    return mat;
  };
  const mat = ground();

  const grp = new THREE.Group(), CH = 5;
  const nearEdge = (x, z) => { let m = 1e9, r = [x, z]; for (let i = 0; i < POLY.length; i++) { const q = segNear(x, z, POLY[i], POLY[(i + 1) % POLY.length]); if (q[0] < m) { m = q[0]; r = [q[2], q[3]]; } } return r; };
  const ins = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) ins[j * NX + i] = inside(POLY, X0 + i * G, Z0 + j * G) ? 1 : 0;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const i0 = Math.floor(ci * (NX - 1) / CH), i1 = Math.floor((ci + 1) * (NX - 1) / CH), j0 = Math.floor(cj * (NZ - 1) / CH), j1 = Math.floor((cj + 1) * (NZ - 1) / CH);
    const map2 = new Map(), P = [], Nn = [], U = [], I = [];
    const vid = (i, j) => {
      const k = j * NX + i; if (map2.has(k)) return map2.get(k);
      let x = X0 + i * G, z = Z0 + j * G, h = H[k]; if (!ins[k]) { const [a, b] = nearEdge(x, z), y = height(a, b), w = outer && !(x < -60 && z > 126 && z < 200) ? outer(x, z) : 1e9; if (Math.abs(w - y) < 2.6) h = w - .12; else { x = a; z = b; h = y; } } // the turf runs out into the open country instead of ending in a step
      const n = new THREE.Vector3(height(x - 1.2, z) - height(x + 1.2, z), 2.4, height(x, z - 1.2) - height(x, z + 1.2)).normalize();
      P.push(x, h, z); Nn.push(n.x, n.y, n.z); U.push((x - X0) / (X1 - X0), (z - Z0) / (Z1 - Z0)); const id = P.length / 3 - 1; map2.set(k, id); return id;
    };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const s = ins[j * NX + i] + ins[j * NX + i + 1] + ins[(j + 1) * NX + i] + ins[(j + 1) * NX + i + 1]; if (!s) continue;
      const a = vid(i, j), b = vid(i + 1, j), e = vid(i, j + 1), f = vid(i + 1, j + 1);
      if (Math.abs(H[j * NX + i] - H[(j + 1) * NX + i + 1]) < Math.abs(H[j * NX + i + 1] - H[(j + 1) * NX + i])) I.push(a, e, f, a, f, b); else I.push(a, e, b, b, e, f);
    }
    if (!I.length) continue;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.renderOrder = 3; grp.add(m); // costly ground comes after all that stands on it
  }

  // Board under the engine depot and staging yard: bare MDF, painted gravel towards the depot.
  const dmask = canvas(512, 1024), dc = dmask.getContext('2d'), dd = dc.createImageData(512, 1024);
  for (let y = 0, o = 0; y < 1024; y++) for (let x = 0; x < 512; x++, o += 4) {
    const wx = -216 + x / 512 * 160, wz = -256 + y / 1024 * 512, n = noise(wx * 3, wz * 3), n4 = noise(x * 1.7, y * 1.7), t = OPEN ? 0 : smooth(20, 32, wz + (n - .5) * 14 + (wx < -195 ? 40 : 0)), e = .95 + n * .1;
    const gr = .75 * smooth(.56, .66, n * .7 + noise(wx * 9, wz * 9) * .3), soot = 1 - .66 * smooth(46, 16, Math.hypot(Math.max(0, Math.abs(wx + 140) - 20), Math.max(0, Math.abs(wz + 112) - 50) * .8)) * (.7 + n * .5), a = [lerp(138, 112, gr) * soot, lerp(126, 108, gr) * soot, lerp(108, 72, gr) * soot], m = [176 + n * 14, 138 + n * 10, 92 + n * 6];
    for (let q = 0; q < 3; q++) d2(o + q, lerp(a[q] * e, m[q], t)); dd.data[o + 3] = 255;
  }
  function d2(i, v) { dd.data[i] = v; }
  dc.putImageData(dd, 0, 0); const dtex = new THREE.CanvasTexture(dmask); dtex.colorSpace = THREE.SRGBColorSpace; dtex.flipY = false; dtex.anisotropy = 4;
  const sh = new THREE.Shape(DPOLY.map(p => new THREE.Vector2(p[0], -p[1]))), dg2 = new THREE.ShapeGeometry(sh); dg2.rotateX(-Math.PI / 2);
  const q = dg2.attributes.position, uv = dg2.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, (q.getX(i) + 216) / 160, (q.getZ(i) + 256) / 512);
  const dm = new THREE.Mesh(dg2, depotMat(dtex)); dm.position.y = -.03; dm.receiveShadow = true; grp.add(dm);

  // Front fascias.
  const k = new Kit(5), strip = (pts, hf, bot, white) => {
    const sn = pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), mitre = pts.map((_, i) => { const a = sn[Math.max(0, i - 1)], b = sn[Math.min(sn.length - 1, i)], x = a[0] + b[0], z = a[1] + b[1], q = 2.8 / Math.max(.8, x * x + z * z); return [x * q, z * q]; }); // boards meet at the corners
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      k.j = 0; let u = 0; const bf = typeof bot === 'function' ? bot : () => bot;
      for (let s = 0; s < n; s++) {
        const o = t => [lerp(mitre[i][0], mitre[i + 1][0], t), lerp(mitre[i][1], mitre[i + 1][1], t)], [ox0, oz0] = o(s / n), [ox1, oz1] = o((s + 1) / n), p = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], p0 = p(s / n), p1 = p((s + 1) / n), h0 = hf(...p0) + .5, h1 = hf(...p1) + .5, w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), bot = bf((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
        k.m(OPEN ? 'stone' : 'ply', OPEN ? 0xa99d86 : 0xcf955c).poly([[p0[0] + ox0, bot, p0[1] + oz0], [p1[0] + ox1, bot, p1[1] + oz1], [p1[0] + ox1, h1, p1[1] + oz1], [p0[0] + ox0, h0, p0[1] + oz0]], [[bot / 70, u / 70], [bot / 70, (u + w) / 70], [h1 / 70, (u + w) / 70], [h0 / 70, u / 70]].map(q => OPEN ? [q[1] * 7, q[0] * 7] : q)); u += w;
        k.m(OPEN ? 'stone' : 'plaster', OPEN ? 0xc8bca2 : white ? 0xf2eee4 : 0xb08a58).poly([[p0[0] + ox0, h0, p0[1] + oz0], [p1[0] + ox1, h1, p1[1] + oz1], [p1[0] - ox1 * .15, h1 - .1, p1[1] - oz1 * .15], [p0[0] - ox0 * .15, h0 - .1, p0[1] - oz0 * .15]]);
        if (white && !OPEN) k.poly([[p0[0] + ox0 * 1.02, h0 - .7, p0[1] + oz0 * 1.02], [p1[0] + ox1 * 1.02, h1 - .7 - noise(s * 9, 3) * .35, p1[1] + oz1 * 1.02], [p1[0] + ox1 * 1.02, h1, p1[1] + oz1 * 1.02], [p0[0] + ox0 * 1.02, h0, p0[1] + oz0 * 1.02]]);
      }
    }
  };
  const E = POLY.slice(1, 20); // from the divider round to the C deck end
  const gap = (x, z) => x < -178 && z > 200 ? 12 : x < -64 && z > 164.8 && z < 171.2 ? 10.2 : -22; { const i = E.findIndex(p => p[0] === -192 && p[1] === 208); E.splice(i, 0, [-178, 206.65]); const j = E.findIndex(p => p[0] === -66 && p[1] === 126), f = z => [-66 - 2 * (z - 126) / 70, z]; E.splice(j + 1, 0, f(164.8), f(171.2)); if (OPEN) strip([[-66, 126], f(164.8), f(171.2), [-68, 196], [-178, 206.65], [-192, 208]], height, gap, true); else strip(E, height, gap, true); strip([[-192, 208], [-192, 255]], height, 16, true); }
  if (!OPEN) strip([[-78, -172], [-95, -160], [-95, -62], [-165, -20], [-165, 130], [-150, 142], [-60, 178]], () => .2, -9, false);
  // Undersides so that nobody looks through the sheet from below.
  k.m('ply', 0x9a6c3a); const under = (poly, y) => { const s = new THREE.ShapeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])))), a = s.attributes.position, ix = s.index.array; for (let i = 0; i < ix.length; i += 3) k.poly([0, 1, 2].map(j => [a.getX(ix[i + j]), y, a.getY(ix[i + j])])); };
  under(POLY.slice(0, 16).concat([[-60, 178], [-60, 255], [236, 255], [236, -255]]), -6); under(DPOLY, -3); under([[-60, 190], [-68, 196], [-192, 208], [-192, 255], [-60, 255]], 18);
  // Divider between depot and village: tall stained panel following the hill.
  k.m(OPEN ? 'stone' : 'ply', OPEN ? 0xa99d86 : 0xcf955c); const zs = [-255, -238, -222, -205, -190, -172], hs = OPEN ? [-255, -238, -222, -205, -190, -172].map(z => height(-77, z) + 1.4) : [47, 47, 46, 43, 38, 26];
  const top = z => { for (let i = 0; i < 5; i++) if (z <= zs[i + 1]) return lerp(hs[i], hs[i + 1], (z - zs[i]) / (zs[i + 1] - zs[i])); return 26; }, HOLE = [[-250.2, -243.8, 0, 7.4], [-240.2, -233.8, 12.1, 19.4]], cut = [...new Set([...zs, ...HOLE.flatMap(h => h.slice(0, 2))])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cut.length; i++) { const z0 = cut[i], z1 = cut[i + 1], h = HOLE.find(q => z0 >= q[0] - .01 && z1 <= q[1] + .01), parts = h ? [[-9, h[2], -9, h[2]], [h[3], top(z0), h[3], top(z1)]] : [[-9, top(z0), -9, top(z1)]]; for (const s of [0, 1]) for (const [a0, b0, a1, b1] of parts) { const x = -78 + (s ? .1 : -1.3), pt = [[x, a0, z0], [x, a1, z1], [x, b1, z1], [x, b0, z0]], uv = pt.map(q => OPEN ? [q[2] / 10, q[1] / 10] : [q[1] / 70, q[2] / 70]); if (s) k.poly([pt[1], pt[0], pt[3], pt[2]], [uv[1], uv[0], uv[3], uv[2]]); else k.poly(pt, uv); } }
  k.m(OPEN ? 'stone' : 'ply', OPEN ? 0xc8bca2 : 0xb08a58); for (let i = 0; i < 5; i++) k.poly([[-79.3, hs[i], zs[i]], [-79.3, hs[i + 1], zs[i + 1]], [-77.9, hs[i + 1], zs[i + 1]], [-77.9, hs[i], zs[i]]]);
  if (OPEN) { // gravel bed under the seam to the open country, and piers where the big wall turns
    k.m('gravel', 0x8a7f6c); for (const [a, b] of [[[-218, -258], [-72, -252]], [[-218, -258], [-212, 258]], [[-218, 252], [-186, 258]]]) k.poly([[a[0], -.44, b[1]], [b[0], -.44, b[1]], [b[0], -.44, a[1]], [a[0], -.44, a[1]]]);
    for (let i = 1; i < 8; i++) { const [a, b] = [DPOLY[i], DPOLY[i + 1]], n = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / n * 3, uz = (b[1] - a[1]) / n * 3; k.poly([[a[0] - ux - uz, -.44, a[1] - uz + ux], [b[0] + ux - uz, -.44, b[1] + uz + ux], [b[0] + ux + uz, -.44, b[1] + uz - ux], [a[0] - ux + uz, -.44, a[1] - uz - ux]], null, true); }
    k.m('stone', 0xa99d86).box(2.6, hs[5] + 6.7, 2.6, -78.5, -6, -172); k.m('ashlar', 0xc8bca2).box(3, .5, 3, -78.5, hs[5] + .7, -172); // corner pier of the divider
    for (const [x, z, y0, w, d] of [[-192.3, 208, 11.6, 3.6, 3.6], [-190.8, 254.6, -6, 6.6, 6.4]]) { const t = height(Math.max(x, -191), clamp(z, 209, 254)) + .7; k.m('stone', 0xa99d86).box(w, t - y0, d, x, y0, z); k.m('ashlar', 0xc8bca2).box(w + .4, .5, d + .4, x, t, z); } }
  if (OPEN && outer) { // a dark strip behind the seam to the open country closes every pinhole in it
    k.m('plain', 0x66702f); const y = (x, z) => Math.max(height(x, z), outer(x, z)) - .06, seam = (a, b, n) => { const b0 = k.buf().n.length; for (let i = 0; i < n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], q = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n], u = y(...p), v = y(...q); k.poly([[p[0], u - 6, p[1]], [q[0], v - 6, q[1]], [q[0], v, q[1]], [p[0], u, p[1]]], null, true); } const B = k.buf().n; for (let i = b0; i < B.length; i += 3) { B[i] = B[i + 2] = 0; B[i + 1] = 1; } /* lit like the turf beside it */ };
    seam([-70, -255], [92, -255], 100); seam([124, -255], [236, -255], 70); seam([236, -255], [236, 255], 300); seam([236, 255], [-60, 255], 180); }
  if (OPEN && outer) for (let x = -216; x < -190; x += 2) { const y = q => Math.max(-.6, outer(q, 255.4)) - .15; k.m('stone', 0xa99d86).poly([[x + 2, -2, 254.6], [x, -2, 254.6], [x, y(x), 254.6], [x + 2, y(x + 2), 254.6]], null, true); } // closes the slope beside the pier
  // the wall returns round the corner and dies into the slope
  if (OPEN) { const A = [-79.3, -172.2], C = [-50, -157], n = 20, L = Math.hypot(C[0] - A[0], C[1] - A[1]), nx = -(C[1] - A[1]) / L, nz = (C[0] - A[0]) / L, V = i => { const t = i / n, x = lerp(A[0], C[0], t), z = lerp(A[1], C[1], t), [ex, ez] = nearEdge(x, z); return [x, z, Math.max(height(ex - nx * 1.5, ez - nz * 1.5), height(ex, ez)) + .9, t * L / 10]; };
    for (let i = 0; i < n; i++) { const a = V(i), b = V(i + 1), o = .5, w = -1.4, P = (q, d, y) => [q[0] + nx * d, y, q[1] + nz * d]; k.m('stone', 0xa99d86); for (const [d, f] of [[o, 0], [w, 1]]) { const q = [P(a, d, -9), P(b, d, -9), P(b, d, b[2]), P(a, d, a[2])], uv = [[a[3], -.9], [b[3], -.9], [b[3], b[2] / 10], [a[3], a[2] / 10]]; f ? k.poly(q.reverse(), uv.reverse()) : k.poly(q, uv); } k.m('stone', 0xc8bca2).poly([P(a, o + .15, a[2]), P(b, o + .15, b[2]), P(b, w, b[2]), P(a, w, a[2])]); } }
  grp.add(k.build());
  return grp;
}

function depotMat(map) { // painted sand near the depot, bare board under the staging yard
  const m = new THREE.MeshStandardMaterial({ map, roughness: .95 }); m.customProgramCacheKey = () => 'depot';
  m.onBeforeCompile = s => { s.uniforms.tV = { value: photo.gravel }; s.uniforms.tS = { value: photo.soil }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 dp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndp = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tV, tS; varying vec2 dp;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), texture2D(tV, dp * .125).rgb * texture2D(tS, dp * .05).rgb / .1764, ' + (OPEN ? '1.' : 'smoothstep(34., 14., dp.y)') + ');'); };
  return m;
}
