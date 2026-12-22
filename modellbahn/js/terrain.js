// The landscape sheet: height field, painted ground colour, fascia, occupancy map for planting.
import * as THREE from 'three';
import { Kit, noise, clamp, lerp, smooth, canvas, rng } from './util.js';
import { photo } from './look.js';
import { POLY, DPOLY, GUIDES, offGround } from './layout.js';

const X0 = -216, Z0 = -256, X1 = 237, Z1 = 256, G = 1.5, NX = Math.round((X1 - X0) / G) + 1, NZ = Math.round((Z1 - Z0) / G) + 1;
const H = new Float32Array(NX * NZ);
export const inside = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [e, f] = poly[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; };
const segNear = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l, 0, 1), x = a[0] + dx * t, z = a[1] + dz * t; return [Math.hypot(px - x, pz - z), t, x, z]; };

// 1 cm occupancy bitmap: 1 track, 2 road/yard, 4 building, 8 water
const OW = 460, OH = 520, occ = new Uint8Array(OW * OH);
const oi = (x, z) => clamp(Math.round(x - X0), 0, OW - 1) + clamp(Math.round(z - Z0), 0, OH - 1) * OW;
export function mark(x, z, r, bit) { const R = Math.ceil(r); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i * i + j * j <= r * r + .3) occ[oi(x + i, z + j)] |= bit; }
export function markRect(x, z, w, d, ry, bit = 4) { const c = Math.cos(ry), s = Math.sin(ry); for (let i = -w / 2; i <= w / 2; i += .7) for (let j = -d / 2; j <= d / 2; j += .7) occ[oi(x + i * c + j * s, z - i * s + j * c)] |= bit; }
export const occupied = (x, z, bits = 255) => occ[oi(x, z)] & bits;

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

export function computeHeights(paths) {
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
 // Vineyard: six level terraces behind their walls.
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * G, z = Z0 + j * G; if (x < 25 || x > 88 || z > -207 || z < -236) continue; const r = Math.max(0, Math.min(6, Math.floor((-210 - z) / 3.95) + 1)), w = clamp(Math.min(x - 25, 88 - x) / 3.5, 0, 1); H[j * NX + i] = lerp(H[j * NX + i], 14.4 + r * 3.2, w); }
  // Round off the steep banks so that the sheet does not break into spikes.
  for (let pass = 0; pass < 3; pass++) { const O = H.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i, x = X0 + i * G, z = Z0 + j * G; if ((x < -80 && z < 199) || (x > 25 && x < 88 && z < -205 && z > -236) || occupied(x, z, 1)) continue; const g = Math.max(Math.abs(O[q + 1] - O[q - 1]), Math.abs(O[q + NX] - O[q - NX])) / (2 * G); if (g > .7) H[q] = lerp(O[q], (O[q + 1] + O[q - 1] + O[q + NX] + O[q - NX] + O[q + NX + 1] + O[q - NX - 1] + O[q + NX - 1] + O[q - NX + 1]) / 8, Math.min(1, g - .4)); } }
}

// ------------------------------------------------------------------ ground paint
const TW = 2048, TH = 2304, S = TW / (X1 - X0), SZ = TH / (Z1 - Z0);
const PAINT = [], FILLS = [];
export const road = (type, w, pts, bit = 2) => PAINT.push({ type, w, pts, bit });
export const area = (type, pts, bit = 2) => FILLS.push({ type, pts, bit });
const TYPE = { gravel: '#ff0000', lane: '#a00000', asphalt: '#00ff00', cobble: '#008000', walk: '#008080', soil: '#0000ff', crop: '#000080', water: '#ff00ff', dark: '#ffff00', meadow: '#00ffff', grass: '#000000' };
const SPL = { ff0000: 0, a00000: 0, '00ffff': undefined, '00ff00': 1, ffff00: 1, '008000': 2, '008080': 2, '0000ff': 3, '000080': 3, ff00ff: 3 };
const RGB = { ff0000: [160, 145, 124], a00000: [160, 144, 118], '00ff00': [146, 149, 154], '008080': [168, 162, 148], '008000': [122, 118, 116], '0000ff': [118, 70, 44], '000080': [104, 78, 42], ff00ff: [92, 62, 44], ffff00: [66, 60, 55], '00ffff': [140, 150, 74] };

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
  for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) { const k = (clamp(i * sx | 0, 0, MW - 1) + clamp(j * sz | 0, 0, MH - 1) * MW) * 4, v = cls[k] + cls[k + 1] + cls[k + 2]; if (v > 90) { const sf = cls[k + 1] > 120 && cls[k + 2] > 120 || cls[k + 2] > 90 && cls[k] < 60; occ[i + j * OW] |= sf ? 16 : cls[k] > 120 && cls[k + 2] > 120 ? 8 : 2; } }

}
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
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
  const st = new THREE.DataTexture(sp, WT, TH / 2); st.magFilter = THREE.LinearFilter; st.minFilter = THREE.LinearMipmapLinearFilter; st.generateMipmaps = true; st.needsUpdate = true;
  const fd = new Uint8Array(256 * 256 * 4), R = rng(4); for (let i = 0; i < fd.length; i += 4) { fd[i] = R() * 255; fd[i + 1] = R() * 255; fd[i + 3] = 255; }
  const ft = new THREE.DataTexture(fd, 256, 256); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.magFilter = THREE.LinearFilter; ft.minFilter = THREE.LinearMipmapLinearFilter; ft.generateMipmaps = true; ft.needsUpdate = true;
  const uni = { sp: { value: st }, fib: { value: ft }, tG: { value: photo.grass }, tV: { value: photo.gravel }, tA: { value: photo.asphalt }, tC: { value: photo.cobble }, tS: { value: photo.soil }, tR: { value: photo.rock } };
  // One material for the sheet (h = 0) and one per shell of static grass above it.
  const ground = h => {
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.FrontSide }), sh = h > 0; mat.userData.clean = 1; mat.customProgramCacheKey = () => 'ground' + (sh ? 'fur' : '');
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni, { fh: { value: h } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn; uniform float fh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; wn = normal; transformed += normal * fh * .42;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sp, fib, tG, tV, tA, tC, tS, tR; uniform float fh; varying vec3 wp, wn;').replace('#include <map_fragment>', `#include <map_fragment>
        vec4 w = texture2D(sp, vMapUv); float g = clamp(1. - w.r - w.g - w.b - w.a, 0., 1.); vec3 n = normalize(wn); float stp = smoothstep(.62, .42, n.y); vec2 q = wp.xz + wp.y * vec2(.55, .45);
        ${sh ? `float dist = length(vViewPosition); if (g < .55 || stp > .5 || dist > 190.) discard; vec2 f = texture2D(fib, q * .085 + fh * .006).rg; float len = .45 + .75 * texture2D(tG, q * .021).g; if (f.r * len * smoothstep(190., 120., dist) < fh * .62) discard;
        vec3 dt = texture2D(tG, q * .09).rgb / .42; diffuseColor.rgb *= mix(vec3(1.), dt, .7) * (.62 + .75 * fh) * (.85 + .3 * f.g);` : `
        vec3 dt = texture2D(tG, q * .09).rgb * g + texture2D(tV, q * .125).rgb * w.r + texture2D(tA, q * .1).rgb * w.g + texture2D(tC, q.yx * .18).rgb * w.b + texture2D(tS, q * .13).rgb * w.a;
        dt /= max(g + w.r + w.g + w.b + w.a, .2) * .42; vec3 big = texture2D(tG, q * .017).rgb / .42; diffuseColor.rgb *= dt * mix(vec3(1.), big, .45 * g + .12);
        vec3 rk = (abs(n.x) > abs(n.z) ? texture2D(tR, vec2(wp.z, wp.y) * .077).rgb : texture2D(tR, vec2(wp.x, wp.y) * .077).rgb) / .42 * vec3(.50, .45, .36); diffuseColor.rgb = mix(diffuseColor.rgb, rk, stp * step(w.r + w.g + w.b, .5));`}`);
    };
    return mat;
  };
  const mat = ground(0), fur = hq ? [.2, .4, .6, .8, 1].map(ground) : [];

  const grp = new THREE.Group(), CH = 5;
  const nearEdge = (x, z) => { let m = 1e9, r = [x, z]; for (let i = 0; i < POLY.length; i++) { const q = segNear(x, z, POLY[i], POLY[(i + 1) % POLY.length]); if (q[0] < m) { m = q[0]; r = [q[2], q[3]]; } } return r; };
  const ins = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) ins[j * NX + i] = inside(POLY, X0 + i * G, Z0 + j * G) ? 1 : 0;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const i0 = Math.floor(ci * (NX - 1) / CH), i1 = Math.floor((ci + 1) * (NX - 1) / CH), j0 = Math.floor(cj * (NZ - 1) / CH), j1 = Math.floor((cj + 1) * (NZ - 1) / CH);
    const map2 = new Map(), P = [], Nn = [], U = [], I = [];
    const vid = (i, j) => {
      const k = j * NX + i; if (map2.has(k)) return map2.get(k);
      let x = X0 + i * G, z = Z0 + j * G, h = H[k]; if (!ins[k]) { [x, z] = nearEdge(x, z); h = height(x, z); }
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
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; grp.add(m); fur.forEach(f => { const s = new THREE.Mesh(geo, f); s.receiveShadow = true; s.name = 'fur'; grp.add(s); });
  }

  // Board under the engine depot and staging yard: bare MDF, painted gravel towards the depot.
  const dmask = canvas(512, 1024), dc = dmask.getContext('2d'), dd = dc.createImageData(512, 1024);
  for (let y = 0, o = 0; y < 1024; y++) for (let x = 0; x < 512; x++, o += 4) {
    const wx = -216 + x / 512 * 160, wz = -256 + y / 1024 * 512, n = noise(wx * 3, wz * 3), n4 = noise(x * 1.7, y * 1.7), t = smooth(20, 32, wz + (n - .5) * 14 + (wx < -195 ? 40 : 0)), e = .95 + n * .1;
    const gr = .75 * smooth(.56, .66, n * .7 + noise(wx * 9, wz * 9) * .3), a = [lerp(138, 112, gr), lerp(126, 108, gr), lerp(108, 66, gr)], m = [176 + n * 14, 138 + n * 10, 92 + n * 6];
    for (let q = 0; q < 3; q++) d2(o + q, lerp(a[q] * e, m[q], t)); dd.data[o + 3] = 255;
  }
  function d2(i, v) { dd.data[i] = v; }
  dc.putImageData(dd, 0, 0); const dtex = new THREE.CanvasTexture(dmask); dtex.colorSpace = THREE.SRGBColorSpace; dtex.flipY = false; dtex.anisotropy = 4;
  const sh = new THREE.Shape(DPOLY.map(p => new THREE.Vector2(p[0], -p[1]))), dg2 = new THREE.ShapeGeometry(sh); dg2.rotateX(-Math.PI / 2);
  const q = dg2.attributes.position, uv = dg2.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, (q.getX(i) + 216) / 160, (q.getZ(i) + 256) / 512);
  const dm = new THREE.Mesh(dg2, depotMat(dtex)); dm.position.y = -.03; dm.receiveShadow = true; grp.add(dm);

  // Front fascias.
  const k = new Kit(5), strip = (pts, hf, bot, white) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)), nx = -(b[1] - a[1]), nz = b[0] - a[0], l = Math.hypot(nx, nz), ox = nx / l * 1.4, oz = nz / l * 1.4;
      k.j = 0; let u = 0;
      for (let s = 0; s < n; s++) {
        const p = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], p0 = p(s / n), p1 = p((s + 1) / n), h0 = hf(...p0) + .5, h1 = hf(...p1) + .5, w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        k.m('ply', 0xcf955c).poly([[p0[0] + ox, bot, p0[1] + oz], [p1[0] + ox, bot, p1[1] + oz], [p1[0] + ox, h1, p1[1] + oz], [p0[0] + ox, h0, p0[1] + oz]], [[bot / 70, u / 70], [bot / 70, (u + w) / 70], [h1 / 70, (u + w) / 70], [h0 / 70, u / 70]]); u += w;
        k.m('plaster', white ? 0xf2eee4 : 0xb08a58).poly([[p0[0] + ox, h0, p0[1] + oz], [p1[0] + ox, h1, p1[1] + oz], [p1[0] - ox * .15, h1 - .1, p1[1] - oz * .15], [p0[0] - ox * .15, h0 - .1, p0[1] - oz * .15]]);
        if (white) k.poly([[p0[0] + ox * 1.02, h0 - .7, p0[1] + oz * 1.02], [p1[0] + ox * 1.02, h1 - .7 - noise(s * 9, 3) * .35, p1[1] + oz * 1.02], [p1[0] + ox * 1.02, h1, p1[1] + oz * 1.02], [p0[0] + ox * 1.02, h0, p0[1] + oz * 1.02]]);
      }
    }
  };
  const E = POLY.slice(1, 20); // from the divider round to the C deck end
  strip(E, height, -22, true); strip([[-192, 208], [-192, 255]], height, 16, true);
  strip([[-78, -172], [-95, -160], [-95, -62], [-165, -20], [-165, 130], [-150, 142], [-60, 178]], () => .2, -9, false);
  // Undersides so that nobody looks through the sheet from below.
  k.m('ply', 0x9a6c3a); const under = (poly, y) => { const s = new THREE.ShapeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])))), a = s.attributes.position, ix = s.index.array; for (let i = 0; i < ix.length; i += 3) k.poly([0, 1, 2].map(j => [a.getX(ix[i + j]), y, a.getY(ix[i + j])])); };
  under(POLY.slice(0, 16).concat([[-60, 178], [-60, 255], [236, 255], [236, -255]]), -6); under(DPOLY, -3); under([[-60, 190], [-68, 196], [-192, 208], [-192, 255], [-60, 255]], 18);
  // Divider between depot and village: tall stained panel following the hill.
  k.m('ply', 0xcf955c); const zs = [-255, -238, -222, -205, -190, -172], hs = [47, 47, 46, 43, 38, 26];
  for (let i = 0; i < 5; i++) for (const s of [0, 1]) { const x = -78 + (s ? .1 : -1.3), a = [x, -9, zs[i]], b = [x, -9, zs[i + 1]], e = [x, hs[i + 1], zs[i + 1]], f = [x, hs[i], zs[i]], uv2 = [[-.1, i / 4], [-.1, (i + 1) / 4], [hs[i + 1] / 70, (i + 1) / 4], [hs[i] / 70, i / 4]]; if (s) k.poly([b, a, f, e], [uv2[1], uv2[0], uv2[3], uv2[2]]); else k.poly([a, b, e, f], uv2); }
  k.m('ply', 0xb08a58); for (let i = 0; i < 5; i++) k.poly([[-79.3, hs[i], zs[i]], [-79.3, hs[i + 1], zs[i + 1]], [-77.9, hs[i + 1], zs[i + 1]], [-77.9, hs[i], zs[i]]]);
  grp.add(k.build());
  return grp;
}

function depotMat(map) { // painted sand near the depot, bare board under the staging yard
  const m = new THREE.MeshStandardMaterial({ map, roughness: .95 }); m.customProgramCacheKey = () => 'depot';
  m.onBeforeCompile = s => { s.uniforms.tV = { value: photo.gravel }; s.uniforms.tS = { value: photo.soil }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 dp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndp = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tV, tS; varying vec2 dp;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), texture2D(tV, dp * .125).rgb * texture2D(tS, dp * .05).rgb / .1764, smoothstep(34., 14., dp.y));'); };
  return m;
}
