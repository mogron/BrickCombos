// Version 2: open country around and between the decks, in place of the attic.
// Near map +-420 cm in fine detail, far map to the horizon, both draped over one height function.
import * as THREE from 'three';
import { Kit, noise, clamp, lerp, smooth, canvas, rng, mats } from './util.js';
import { photo } from './look.js';
import { POLY, DPOLY } from './layout.js';
import { inside, height, ground, TRI } from './terrain.js';
import { tree, fir, bush, grass, rock, lowTrees } from './nature.js';
import * as B from './buildings.js';
import * as V from './vehicles.js';

const PI = Math.PI, NEAR = 420, FAR = 1708, R = rng(911), pick = a => a[(R() * a.length) | 0];
const fbm = (x, z, s) => noise(x * s + 41, z * s + 17) * .57 + noise(x * s * 2.3 + 90, z * s * 2.3) * .28 + noise(x * s * 5.1, z * s * 5.1 + 33) * .15;
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t]; };
const lineD = (x, z, L) => { let m = 1e9; for (let i = 0; i + 1 < L.length; i++) { const d = segD(x, z, L[i], L[i + 1])[0]; if (d < m) m = d; } return m; };
const curve = (pts, step = 6) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[2] || 0, p[1])), false, 'centripetal'); return c.getSpacedPoints(Math.max(2, Math.round(c.getLength() / step))).map(v => [v.x, v.z, v.y]); };
export const inLayout = (x, z) => inside(POLY, x, z) || inside(DPOLY, x, z);

// ------------------------------------------------------------------ the map
export const LAKE = { x: 14, z: -14, rx: 54, rz: 66, y: -3.2 }; export const lakeR = (x, z) => { const a = Math.atan2(z - LAKE.z, x - LAKE.x); return Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) / (1 + .11 * Math.sin(a * 3 + 1) + .07 * Math.sin(a * 5 + 2) + .03 * Math.sin(a * 11)); };
export const RIVER = curve([[-520, -1750], [-420, -1150], [-360, -700], [-310, -380], [-318, -120], [-332, 60], [-300, 260], [-370, 480], [-520, 800], [-470, 1200], [-620, 1750]], 22), RY = -3;
export const BROOK = curve([[102.6, -156, -1.5], [96, -140, -1.7], [84, -122, -2], [70, -102, -2.6], [54, -76, -3.3], [43, -61, -3.4]], 3);
export const TOWNS = [ // x, z, radius, base height (undefined: as the land lies), houses, church, detail
  [-104, 62, 44, .7, 15, 1, 1], [20, 322, 72, 26, 20, 0, 1], [-430, -30, 78, 1.2, 26, 1, 1], [372, 70, 58, undefined, 15, 1, 1], [-20, -335, 42, undefined, 9, 0, 1], [-330, 360, 40, 1, 7, 0, 1],
  [-760, 340, 90, 2, 24, 1, 0], [720, -330, 80, undefined, 20, 1, 0], [330, 690, 90, undefined, 24, 1, 0], [-700, -520, 80, undefined, 20, 1, 0], [-160, 780, 80, undefined, 20, 1, 0], [190, -760, 60, undefined, 14, 1, 0]];
export const CASTLE = [150, -425], HILLS = [[420, -640, 330, 120], [150, -425, 95, 62], [-60, -600, 240, 85], [640, -60, 260, 105], [600, 470, 300, 75], [60, 900, 380, 60], [-620, 760, 230, 55], [-1000, -160, 300, 120], [-620, -760, 260, 95], [330, -200, 90, 26], [1150, 300, 360, 120], [-1150, 700, 320, 110], [0, -1250, 420, 160]];
export const ROADS = [ // width, points, kind
  [5, [[-104, 66], [-72, 92], [-20, 104], [52, 112], [92, 96], [102, 50], [92, 8], [84, -36], [86, -84], [99, -104]]], [5, [[-104, 66], [-122, 24], [-100, -24], [-66, -84], [-24, -116], [40, -126], [78, -118], [99, -104]]],
  [4, [[-146, 60], [-104, 66], [-70, 50], [-54, 20], [-43, 9]], 'lane'], [6, [[-470, 252], [-390, 180], [-392, 40], [-400, -40], [-372, -220], [-420, -420], [-560, -640], [-640, -1100]]], [6, [[-430, -30], [-380, -36], [-322, -40], [-270, -46], [-240, -90], [-238, -200], [-262, -300], [-200, -330], [-90, -322], [-20, -335], [70, -330], [180, -340], [290, -300], [330, -150], [352, 0], [372, 70], [350, 190], [300, 290], [180, 312], [90, 304], [20, 322], [-70, 306], [-180, 318], [-262, 330], [-330, 360], [-420, 372], [-600, 330], [-760, 340]]],
  [4, [[-20, -335], [40, -380], [110, -385], [150, -400]], 'lane'], [6, [[372, 70], [470, 120], [560, 60], [660, -120], [720, -330], [880, -480], [1300, -560]]], [6, [[20, 322], [60, 440], [180, 560], [330, 690], [420, 900], [380, 1500]]], [5, [[20, 322], [-60, 480], [-120, 640], [-160, 780], [-90, 1300]]], [5, [[-430, -30], [-560, 60], [-690, 190], [-760, 340], [-1200, 460]]], [5, [[-262, -300], [-230, -480], [-60, -720], [190, -760], [420, -900], [700, -1300]]], [4, [[-240, -90], [-262, 40], [-262, 180], [-262, 330]], 'lane'], [3.4, [[20, 322], [38, 280], [42, 256]], 'lane'], [3.4, [[372, 70], [300, 90], [264, 58], [250, 20], [243, -20], [237, -48], [235, -62]], 'lane'], [4, [[-560, -640], [-700, -520]]], [4, [[-45, 11], [-39.5, 5.5]], 'spur'], [4.4, [[126, 141], [118, 131], [108, 114], [92, 96]], 'lane']].map(([w, p, k]) => ({ w, p: curve(p, 7), kind: k || 'asphalt' }));
const FIELDS = [], FARMS = [[-268, 232, .4], [-262, -236, 1.3], [310, 330, 2.2], [-560, -140, .7], [440, 230, 1.1]];

// ------------------------------------------------------------------ height
export const FAIR = [-69, -18, 17], PITCH = [20, 84, 24], FLOCK = [272, -20, 17];
export let BRIDGE2; // brook crossing: x, z, direction, deck height
export const roadY = (x, z) => { let y = worldY(x, z); if (z > -52 && z < -28 && x > -372 && x < -272) y = Math.max(y, 2.42 - Math.max(0, Math.abs(x + 322) - 30) * .2); const [a, b, , h] = BRIDGE2, d = Math.hypot(x - a, z - b); return d < 14 ? Math.max(y, h + .02 - Math.max(0, d - 6.5) * .2) : y; };
const EDGE = [];
function edges() { // height of the rim all the way round, sampled every 5 cm
  const put = (a, b, h) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5); for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); EDGE.push([x, z, h === undefined ? height(x, z) : h]); } };
  for (let i = 1; i < 16; i++) put(POLY[i], POLY[i + 1]); put([-66, 126], [-67.4, 174]); put([-192, 255], [236, 255]); put([236, 255], [236, -255]); put([236, -255], [-78, -255]);
  for (const [a, b] of [[[-78, -172], [-95, -160]], [[-95, -160], [-95, -62]], [[-95, -62], [-165, -20]], [[-165, -20], [-165, 130]], [[-165, 130], [-150, 142]], [[-150, 142], [-69, 175]], [[-192, 255], [-215, 255]], [[-215, 255], [-215, -255]], [[-215, -255], [-78, -255]]]) put(a, b, 0);
}
const inRoom = (x, z) => x > -170 && x < 130 && z > -174 && z < 178;
function land(x, z) {
  const rough = fbm(x, z, .006) - .5, r = Math.hypot(x, z); let h = 26 * smooth(-430, -120, x) + rough * 30;
  for (const [a, b, s, q] of HILLS) { const d = ((x - a) ** 2 + (z - b) ** 2) / (s * s); if (d < 6) h += q * Math.exp(-d * 1.6) * (.75 + fbm(x, z, .012) * .5); }
  h += smooth(1050, 1700, r) * (90 + 190 * fbm(x + 300, z, .0028));
  const rv = lineD(x, z, RIVER); h = lerp(1 + rough * 5, h, smooth(60, 260, rv));
  for (const [a, b, s, y] of TOWNS) { const d = Math.hypot(x - a, z - b); if (d < s * 1.9) h = lerp(y ?? towny(a, b), h, smooth(s * .95, s * 1.9, d)); }
  return h;
}
const ty = {}; function towny(a, b) { const k = a + ',' + b; if (ty[k] === undefined) { ty[k] = 26; ty[k] = clamp(26 * smooth(-430, -120, a) + HILLS.reduce((q, [x, z, s, y]) => q + y * Math.exp(-((a - x) ** 2 + (b - z) ** 2) / (s * s) * 1.6), 0), 2, 80); } return ty[k]; }
function raw(x, z) {
  let sw = 0, sh = 0, d = 1e9; if (Math.abs(x) < 340 && Math.abs(z) < 360) for (const e of EDGE) { const q = (x - e[0]) ** 2 + (z - e[1]) ** 2, w = 1 / (q * q + .5); if (q < d) d = q; sw += w; sh += w * e[2]; } d = Math.sqrt(d);
  const room = inRoom(x, z), nat = room ? .4 + (fbm(x, z, .03) - .5) * 2.4 : land(x, z); let h = sw ? lerp(sh / sw, nat, room ? smooth(1, 30, d) : smooth(2, 85, d)) : nat;
  for (const [a, b, s, y] of [[...FAIR, .5], [...PITCH, .6]]) { const q = Math.hypot(x - a, z - b); if (q < s * 1.35) h = lerp(y, h, smooth(s, s * 1.35, q)); }
  if (d > 4 && !clearing(x, z, 0)) h += (noise(x * .11, z * .11) - .5) * 1.6 * smooth(4, 20, d);
  if (x > -140 && x < -58 && z > 140) h = Math.min(h, -.6 + Math.max(0, 161 - z, z - 215) * 1.4); // clear way for the ramp below Langenburg
  if (room) { h = lerp(-10, h, smooth(.8, 1.14, lakeR(x, z))); for (let i = 0; i + 1 < BROOK.length; i++) { const [q, t] = segD(x, z, BROOK[i], BROOK[i + 1]); if (q < 8) h = Math.min(h, lerp(BROOK[i][2], BROOK[i + 1][2], t) - 1.3 + Math.max(0, q - 1.6) * .8); } }
  else { const q = lineD(x, z, RIVER); if (q < 34) h = Math.min(h, lerp(-8, 2 + (q - 24) * .6, smooth(8, 25, q))); }
  return h;
}
const gN = { s: 3, a: -NEAR, n: 281 }, gF = { s: 14, a: -FAR, n: 245 };
export const clearing = (x, z, m = 0) => [FAIR, PITCH, FLOCK].some(f => Math.hypot(x - f[0], z - f[1]) < f[2] + m);
const samp = (g, x, z) => { const u = clamp((x - g.a) / g.s, 0, g.n - 1.001), v = clamp((z - g.a) / g.s, 0, g.n - 1.001), i = u | 0, j = v | 0, k = j * g.n + i; return lerp(lerp(g.h[k], g.h[k + 1], u - i), lerp(g.h[k + g.n], g.h[k + g.n + 1], u - i), v - j); };
export const worldY = (x, z) => inLayout(x, z) ? ground(x, z) : Math.max(Math.abs(x), Math.abs(z)) < NEAR ? samp(gN, x, z) : samp(gF, x, z);
const slopeW = (x, z, e = 6) => Math.hypot(worldY(x + e, z) - worldY(x - e, z), worldY(x, z + e) - worldY(x, z - e)) / (2 * e);
export function shapeWorld() {
  edges(); for (const g of [gF, gN]) { g.h = new Float32Array(g.n * g.n); for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) g.h[j * g.n + i] = raw(g.a + i * g.s, g.a + j * g.s); }
  // the rim of the near map follows the coarse far map, so no gap opens between them
  for (let i = 0; i < gN.n; i++) for (const [a, b] of [[i, 0], [i, gN.n - 1], [0, i], [gN.n - 1, i]]) gN.h[b * gN.n + a] = samp(gF, gN.a + a * gN.s, gN.a + b * gN.s);
  { let m = 1e9; const L = ROADS[1].p; L.forEach((p, i) => { const d = lineD(p[0], p[1], BROOK); if (d < m && L[i + 1] && i) { m = d; BRIDGE2 = [p[0], p[1], Math.atan2(L[i + 1][1] - L[i - 1][1], L[i + 1][0] - L[i - 1][0]), 0]; } }); const [x, z, a] = BRIDGE2, c = Math.cos(a) * 7, q = Math.sin(a) * 7; BRIDGE2[3] = (worldY(x + c, z + q) + worldY(x - c, z - q)) / 2 + .15; }
  plan();
}

// ------------------------------------------------------------------ land use
const wood = (x, z) => fbm(x + 700, z + 200, .0085) + clamp(worldY(x, z) - 30, -20, 90) * .0032 + (inRoom(x, z) ? .07 : .055 * smooth(620, 330, Math.max(Math.abs(x), Math.abs(z)))) + smooth(.25, .6, slopeW(x, z)) * .12;
export const nearRoad = (x, z, r) => { for (const q of ROADS) { const L = q.p; for (let i = 0; i < L.length; i++) if (Math.abs(L[i][0] - x) < r + 5 && Math.abs(L[i][1] - z) < r + 5 && Math.hypot(L[i][0] - x, L[i][1] - z) < r + 3.6) return true; } return false; };
export const wet = (x, z, m = 0) => inRoom(x, z) ? lakeR(x, z) < 1.12 + m * .02 || lineD(x, z, BROOK) < 4 + m : lineD(x, z, RIVER) < 27 + m;
const inTown = (x, z, m = 0) => TOWNS.some(t => Math.hypot(x - t[0], z - t[1]) < t[2] + m);
const rimD = (x, z) => { let m = 1e9; for (const e of EDGE) { const q = (x - e[0]) ** 2 + (z - e[1]) ** 2; if (q < m) m = q; } return Math.sqrt(m); };
const WOOD = .535;
function plan() {
  const crops = ['#c9b36a', '#b7a75c', '#8f9a4a', '#7d8c42', '#9c7a55', '#8a6a48', '#a9ad5e', '#cdbb7c', '#98a350'];
  for (let bx = -1300; bx < 1300; bx += 210) for (let bz = -1300; bz < 1300; bz += 210) { const a = (noise(bx * .01, bz * .01) - .5) * 2.4, c = Math.cos(a), s = Math.sin(a);
    for (let u = -90; u < 100; u += 62) for (let v = -90; v < 100; v += 44) { const x = bx + 105 + u * c - v * s, z = bz + 105 + u * s + v * c, q = [[-28, -19.5], [28, -19.5], [28, 19.5], [-28, 19.5]].map(([p, r]) => [x + p * c - r * s, z + p * s + r * c]);
      if (q.concat([[x, z]]).some(([p, r]) => inLayout(p, r) || wet(p, r, 6) || wood(p, r) > WOOD - .015 || inTown(p, r, 4) || nearRoad(p, r, 3) || FARMS.some(f => Math.hypot(f[0] - p, f[1] - r) < 26)) || slopeW(x, z, 16) > .3 || clearing(x, z, 34) || rimD(x, z) < 34 || nearRoad(x, z, 14)) continue;
      FIELDS.push({ q, a, x, z, col: pick(crops), kind: R() }); } }
  for (const [x, z, w, d, a, col] of [[-131, -10, 34, 22, .35, '#c9b36a'], [-30, -112, 0, 0, 0, ''], [-20, 122, 46, 15, .14, '#9c7a55'], [92, 126, 34, 14, 0, '#a9ad5e'], [-128, 108, 34, 26, -.3, '#cdbb7c']]) if (w) { const c = Math.cos(a), s = Math.sin(a); FIELDS.push({ x, z, a, col, kind: .3, q: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, r]) => [x + p * w / 2 * c - r * d / 2 * s, z + p * w / 2 * s + r * d / 2 * c]) }); }
}
export const inField = (x, z) => FIELDS.some(f => Math.abs(f.x - x) < 40 && Math.abs(f.z - z) < 40 && inside(f.q, x, z));

// ------------------------------------------------------------------ paint
function paint(E, S) { // colour and surface maps for the square +-E
  const c = canvas(S), g = c.getContext('2d'), m = canvas(S / 2), w = m.getContext('2d'), k = S / (2 * E), r = rng(5), T = p => [(p[0] + E) * k, (p[1] + E) * k];
  const both = (fn, col, sp) => { g.fillStyle = g.strokeStyle = col; g.beginPath(); fn(g); if (sp) { w.save(); w.scale(.5, .5); w.fillStyle = w.strokeStyle = sp; w.lineCap = w.lineJoin = 'round'; w.beginPath(); fn(w); w.restore(); } };
  g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#74783f'; g.fillRect(0, 0, S, S); w.fillStyle = '#000'; w.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i++) { const x = r() * S, y = r() * S, q = (4 + r() * r() * 60) * Math.max(1, k * .9); g.fillStyle = ['rgba(150,142,80,.13)', 'rgba(86,98,44,.15)', 'rgba(128,136,66,.14)', 'rgba(108,96,58,.09)'][i & 3]; g.beginPath(); g.ellipse(x, y, q, q * (.4 + r() * .6), r() * 3, 0, 7); g.fill(); }
  // forest floor: soft patches, none under a lone tree
  const duff = ['50,48,26', '62,60,30'].map(o => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), f = q.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, `rgba(${o},.72)`); f.addColorStop(.45, `rgba(${o},.55)`); f.addColorStop(1, `rgba(${o},0)`); q.fillStyle = f; q.fillRect(0, 0, 64, 64); return c; });
  const st = Math.max(5, 2.4 / k); for (let x = -E; x < E; x += st) for (let z = -E; z < E; z += st) { const a = x + (r() - .5) * st, b = z + (r() - .5) * st; if (!inLayout(a, b) && woodland(a, b)) { const [p, q] = T([a, b]), w = st * k * 1.45, n = [[7, 0], [-7, 0], [0, 7], [0, -7]].filter(o => woodland(a + o[0], b + o[1])).length; if (n > 1) g.drawImage(duff[r() < .5 ? 0 : 1], p - w, q - w, w * 2, w * 2); } }
  for (const f of FIELDS) { const P = f.q.map(T); if (P.every(([x, y]) => x < -60 || y < -60 || x > S + 60 || y > S + 60)) continue; const ploughed = f.col === '#9c7a55' || f.col === '#8a6a48'; both(q => { P.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.fill(); }, f.col, ploughed ? '#0000ff' : ''); g.save(); g.clip();
    const step = k > 1 ? 1.5 : 5; g.lineWidth = Math.max(.6, k * step * .4); g.strokeStyle = ploughed ? 'rgba(60,38,22,.45)' : 'rgba(70,64,24,.28)'; const co = Math.cos(f.a), s = Math.sin(f.a); for (let v = -24; v < 24; v += step) { g.beginPath(); g.moveTo(...T([f.x - 40 * co - v * s, f.z - 40 * s + v * co])); g.lineTo(...T([f.x + 40 * co - v * s, f.z + 40 * s + v * co])); g.stroke(); } g.restore(); }
  for (const t of TOWNS) { const [x, y] = T(t); const q = g.createRadialGradient(x, y, 0, x, y, t[2] * k); q.addColorStop(0, 'rgba(140,130,98,.6)'); q.addColorStop(.6, 'rgba(136,134,84,.4)'); q.addColorStop(1, 'rgba(120,124,66,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, t[2] * k, 0, 7); g.fill(); }
  const stroke = (L, wd, col, sp) => { g.lineWidth = wd * k; w.lineWidth = wd * k; both(q => { L.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...T(p))); q.stroke(); }, col, sp); };
  stroke(RIVER, 54, 'rgba(120,112,76,.7)'); stroke(RIVER, 44, '#6a5f46', '#0000ff'); stroke(BROOK, 6, '#6a5f46', '#0000ff');
  if (E < 500) { both(q => { for (let a = 0; a < 6.3; a += .05) { let u = 60; for (let i = 0; i < 6; i++) { const t = lakeR(LAKE.x + Math.cos(a) * u, LAKE.z + Math.sin(a) * u); u *= 1.09 / t; } q[a ? 'lineTo' : 'moveTo'](...T([LAKE.x + Math.cos(a) * u, LAKE.z + Math.sin(a) * u])); } q.fill(); }, '#a39574', '#ff0000'); }
  for (const q of ROADS) { const a = q.kind === 'asphalt'; if (q.kind !== 'spur') stroke(q.p, q.w + 2.4, a ? '#8d8464' : '#837f50', a ? '#ff0000' : ''); stroke(q.p, q.w, a ? '#807d76' : '#a08f6c', a ? '#00ff00' : '#ff0000'); if (a && k > 1) { g.setLineDash([3 * k, 4 * k]); stroke(q.p, .3, '#e8e4d6'); g.setLineDash([]); } }
  if (E < 500) for (let i = 0; i < DPOLY.length; i++) { if (i === 1 || i === 8) continue; const [a, b] = [DPOLY[i], DPOLY[(i + 1) % DPOLY.length]], n = Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6; for (let j = 0; j < n; j++) { const t = j / n, x = lerp(a[0], b[0], t) + (r() - .5) * 3, z = lerp(a[1], b[1], t) + (r() - .5) * 3, [p, q] = T([x, z]), u = (1.5 + r() * r() * 6) * k; if (Math.abs(x) < 72 || z > 262 || z > 250 && x > -186) continue; both(c2 => { c2.arc(p, q, u, 0, 7); c2.fill(); }, '#8b8066', '#ff0000'); } }
  if (E < 500) for (const f of FARMS) { const [x, y] = T(f); both(q => { q.arc(x, y, 15 * k, 0, 7); q.fill(); }, '#a08f6c', '#ff0000'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.CanvasTexture(m); for (const q of [t, s]) { q.flipY = false; q.anisotropy = 8; } return [t, s];
}
// the lakeside forest: north and west shore, up to the ring road, with the footpath and a boathouse left free
const shoreAt = (a, q) => { let u = 60; for (let i = 0; i < 8; i++) u *= q / lakeR(LAKE.x + Math.cos(a) * u, LAKE.z + Math.sin(a) * u); return [LAKE.x + Math.cos(a) * u, LAKE.z + Math.sin(a) * u]; }, HUT = shoreAt(-1.95, 1.17);
export const lakeWood = (x, z) => { if (Math.abs(x) > 130 || z > -8 || z < -170) return false; const q = lakeR(x, z), a = Math.atan2(z - LAKE.z, x - LAKE.x); if (q < 1.14 || a > -.34) return false; const e = smooth(-.34, -.8, a) * smooth(-3.1, -2.7, a); return q < 1.2 + e * (.2 + noise(x * .05 + 3, z * .05) * .36) && !nearRoad(x, z, 4.5) && !clearing(x, z, 4) && lineD(x, z, BROOK) > 6 && Math.hypot(x - HUT[0], z - HUT[1]) > 8; };
const woodCache = new Map(); function woodland(x, z) { const key = Math.round(x / 5) * 4096 + Math.round(z / 5); let v = woodCache.get(key); if (v === undefined) { v = lakeWood(x, z) || wood(x, z) > WOOD && !wet(x, z, 7) && !inTown(x, z, 5) && !nearRoad(x, z, 4) && !inField(x, z) && !clearing(x, z, 5) && !FARMS.some(f => Math.hypot(f[0] - x, f[1] - z) < 30) && Math.hypot(x - CASTLE[0], z - CASTLE[1]) > 24; woodCache.set(key, v); } return v; }
function groundMat([map, sp], E) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, name: 'world' }); m.userData.clean = 1; m.customProgramCacheKey = () => 'world';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { sp: { value: sp }, tG: { value: photo.grass }, tV: { value: photo.gravel }, tA: { value: photo.asphalt }, tS: { value: photo.soil }, tR: { value: photo.rock } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; wn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sp, tG, tV, tA, tS, tR; varying vec3 wp, wn;' + TRI).replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 w = texture2D(sp, vMapUv).rgb; float g = clamp(1. - w.r - w.g - w.b, 0., 1.); vec3 n = normalize(wn); vec2 q = wp.xz; vec3 tw = triW(n);
        vec3 dt = (tri(tG, wp, tw, .09) * g + tri(tV, wp, tw, .125) * w.r + texture2D(tA, q * .1).rgb * w.g + mix(vec3(dot(texture2D(tS, q * .13).rgb, vec3(.6, .3, .1))), texture2D(tS, q * .13).rgb, .25) * w.b) / (max(g + w.r + w.g + w.b, .2) * .42);
        vec3 big = tri(tG, wp, tw, .017) / .42, huge = tri(tG, wp.zyx, tw.zyx, .0031) / .42; diffuseColor.rgb *= dt * mix(vec3(1.), big, .4 * g + .1) * mix(vec3(1.), huge, .35 * g);
        vec3 rk = (abs(n.x) > abs(n.z) ? texture2D(tR, wp.zy * .077).rgb : texture2D(tR, wp.xy * .077).rgb) / .42 * vec3(.33, .30, .235); diffuseColor.rgb = mix(diffuseColor.rgb, rk, smoothstep(.66, .46, n.y) * max(step(w.r + w.g, .5), smoothstep(.6, .42, n.y))); }`); };
  return m;
}
function sheet(g, mat, hole, chunks) {
  const grp = new THREE.Group(), E = -g.a, N = new Float32Array(g.n * g.n * 3), v = new THREE.Vector3(), at = (i, j) => g.h[clamp(j, 0, g.n - 1) * g.n + clamp(i, 0, g.n - 1)];
  for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) { v.set(at(i - 1, j) - at(i + 1, j), 2 * g.s, at(i, j - 1) - at(i, j + 1)).normalize().toArray(N, (j * g.n + i) * 3); }
  const c = Math.ceil((g.n - 1) / chunks); for (let cj = 0; cj < g.n - 1; cj += c) for (let ci = 0; ci < g.n - 1; ci += c) { const P = [], Q = [], U = [], I = [], map = new Map(), id = (i, j) => { const k = j * g.n + i; let q = map.get(k); if (q === undefined) { const x = g.a + i * g.s, z = g.a + j * g.s, l = !hole && inLayout(x, z); q = P.length / 3; map.set(k, q); P.push(x, l ? Math.min(height(x, z), g.h[k]) - .45 : g.h[k], z); Q.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); U.push((x + E) / (2 * E), (z + E) / (2 * E)); } return q; };
    for (let j = cj; j < Math.min(cj + c, g.n - 1); j++) for (let i = ci; i < Math.min(ci + c, g.n - 1); i++) { const x = g.a + i * g.s, z = g.a + j * g.s, s = g.s; if (hole ? x >= -NEAR && x + s <= NEAR && z >= -NEAR && z + s <= NEAR : inLayout(x, z) && inLayout(x + s, z) && inLayout(x, z + s) && inLayout(x + s, z + s)) continue; const a = id(i, j), b = id(i + 1, j), e = id(i, j + 1), f = id(i + 1, j + 1); I.push(a, e, b, b, e, f); }
    if (!I.length) continue; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.castShadow = !hole; grp.add(m); }
  return grp;
}
const T0 = { value: 0 };
function water(mesh) {
  const m = new THREE.MeshStandardMaterial({ color: 0x24382f, roughness: .09, metalness: .1, envMapIntensity: 1.5 }); m.userData.clean = 1; m.customProgramCacheKey = () => 'lake';
  m.onBeforeCompile = s => { s.uniforms.tm = T0; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 lp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nlp = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 lp; uniform float tm;\nvec2 rip(vec2 p){ vec2 g = vec2(0.); float a = 1.; for (int i = 0; i < 8; i++) { vec2 d = vec2(cos(float(i) * 2.4 + .6), sin(float(i) * 2.4 + .6)); float w = cos(dot(p, d) + tm * (.7 + float(i) * .23)) * a; g += d * w; p = p * 1.43 + d.yx * 1.7 + g * .12; a *= .84; } return g; }').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 g = rip(lp.xz * .55) * .017 / (1. + length(vViewPosition) * .006); normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); }').replace('#include <opaque_fragment>', `{ // the wood on the far shore mirrored in the lake: follow the reflected ray to the bank and see whether it ends in the trees
    vec2 S = vec2(${LAKE.rx * 1.2}, ${LAKE.rz * 1.2}), o = (lp.xz - vec2(${LAKE.x}., ${LAKE.z}.)) / S; vec3 rv = (vec4(reflect(-normalize(vViewPosition), normal), 0.) * viewMatrix).xyz; vec2 d = rv.xz / S; float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.;
    if (c < 0. && rv.y > 0. && a > 1e-9) { float t = (-b + sqrt(b * b - a * c)) / a; vec2 p = (o + d * t) * S; float an = atan(p.y, p.x), y = rv.y * t, w = smoothstep(-3.0, -2.75, an) * smoothstep(-.34, -.6, an);
      float top = 13. + 2.6 * sin(an * 41.) + 1.9 * sin(an * 97. + 1.) + 1.2 * sin(an * 173.); outgoingLight *= mix(vec3(1.), vec3(.30, .36, .27), w * smoothstep(top + 2.5, top - 2.5, y)); } }
  #include <opaque_fragment>`); };
  mesh.material = m; mesh.receiveShadow = true; return mesh;
}
function ribbon(L, w, y) { const P = [], I = [], N = []; L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), h = y ?? p[2]; P.push(p[0] + dz / l * w, h, p[1] - dx / l * w, p[0] - dz / l * w, h, p[1] + dx / l * w); N.push(0, 1, 0, 0, 1, 0); if (i) { const o = i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return new THREE.Mesh(g); }

// ------------------------------------------------------------------ things on the land
const WALLS = [0xefe6d0, 0xe8d6ae, 0xf3eee0, 0xdcc6a0, 0xd9cdb8, 0xe6d3c0], ROOFS = [0x9a4a3c, 0x8a4438, 0xa8553f, 0x7a4038, 0xb06048], SHUT = [0x3d6a4a, 0x6b4a2c, 0x7a3a30, 0x3a4f6a, undefined];
export const CHIM = [], HOMES = [], POSTS = []; // front doors of the detailed houses: where people live
function home(k) {
  const w = 8.5 + R() * 4.5, d = 7 + R() * 2, cx = (R() - .5) * w * .5, two = R() < .6, tim = R() < .38, c = pick(WALLS), shut = pick(SHUT), wall = R() < .14 ? ['brick', 0x93594a] : ['plaster', c];
  const f0 = { h: 3, wall, shut, f: [[-w * .3, 'w'], [0, 'd', [1.3, 2.5, 0x5a4028]], [w * .3, 'w']], sp: 3.6 }, f1 = { h: 2.6, wall: ['plaster', c], shut: tim ? undefined : shut, timber: tim ? 1 : 0, bay: 2.1, sp: 3.6 };
  B.house(k, { w, d, rh: d * (.52 + R() * .22), floors: two ? [f0, f1] : [f0], roof: [R() < .85 ? 'tile' : 'slate', R() < .85 ? pick(ROOFS) : 0x6d6a68], gt: tim ? 1 : 0, ...(R() < .22 ? { half: .5, hip: 2.4 } : {}), chim: [[cx, .8, 1.8]], dorm: R() < .3 ? [[0, d * .28, 1.7, 1, ['plaster', c]]] : [] }); CHIM.push(new THREE.Vector3(cx, (two ? 6.3 : 3.7) + d * .5 + 2.2, .8).applyMatrix4(k.M)); return [w, d];
}
function farHome(k) { const w = 9 + R() * 4, d = 7.5; k.m('plaster', pick(WALLS)).box(w, 5.4, d, 0, -.6, 0, 'tb'); for (const s of 'rl') B.face(k, s, w, d, () => { k.m('plaster', 0xe8dcc0); B.gableTri(k, d, 4.8, 4.6); }); B.roof(k, w, d, 5, 4.6, .8, 'tile', pick(ROOFS)); k.m('win', 0x5a626a); for (const z of [-1, 1]) for (let i = -1; i < 2; i++) k.box(1.2, 1.5, .1, i * w * .3, 1.8, z * d / 2); }
function town(t, lamps) {
  const [cx, cz, r, , n, ch, near] = t, k = new Kit(cx | 0), used = [], cars = [0xb23a2c, 0x3a5a7a, 0xe4dcc4, 0x4a6a4a, 0x26282c]; const ok = (x, z, q) => !wet(x, z, 3) && !inLayout(x, z) && rimD(x, z) > q && used.every(u => Math.hypot(u[0] - x, u[1] - z) > q + u[2]);
  if (ch) { let best; for (let i = 0; i < 60 && !best; i++) { const a = R() * 6.3, d = 8 + i * .6, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (ok(x, z, 13) && !nearRoad(x, z, 9)) best = [x, z]; } if (best) { used.push([...best, 13]); if (near) CHURCH.push(best); k.push(best[0], worldY(...best) + .4, best[1], R() < .5 ? 0 : .4); if (near) B.church(k); else { k.m('plaster', 0xf3efe3).box(13, 8, 8, 2, -1, 0); B.roof(k, 13, 8, 7, 5.4, .7, 'tile', 0x9c4a40); k.m('plaster', 0xefe9d8).box(5.4, 20, 5.4, -6, -1, 0); k.m('tile', 0xa23c30).lathe([[4.2, 19], [1.6, 25], [0, 34]], 8, -6, 0, 0); } k.pop(); } }
  const spots = []; for (const q of ROADS) q.p.forEach((p, i) => { const b = q.p[i + 1]; if (!b || Math.hypot(p[0] - cx, p[1] - cz) > r) return; const a = Math.atan2(b[1] - p[1], b[0] - p[0]); for (const s of [-1, 1]) for (const o of [q.w / 2 + 8, q.w / 2 + 24, q.w / 2 + 41]) spots.push([p[0] - Math.sin(a) * s * o, p[1] + Math.cos(a) * s * o, -a + (s > 0 ? PI : 0), o]); });
  spots.sort((a, b) => a[3] + (Math.hypot(a[0] - cx, a[1] - cz)) * .5 + R() * 9 - b[3] - Math.hypot(b[0] - cx, b[1] - cz) * .5); let c = 0;
  for (const [x, z, ry] of spots) { if (c >= n) break; if (Math.hypot(x - cx, z - cz) > r || !ok(x, z, 7.6) || nearRoad(x, z, 3.6)) continue; used.push([x, z, 7.6]); c++; k.push(x, Math.max(worldY(x - 4, z), worldY(x + 4, z), worldY(x, z)) - .1, z, ry + (R() - .5) * .2); if (near) { const f = k.M.elements, [w, d] = home(k); HOMES.push({ x, y: f[13], z, a: Math.atan2(f[8], f[10]), w, d, t }); } else farHome(k); k.pop();
    if (near) { const s = Math.sin(ry), q = Math.cos(ry); if (R() < .6 && !nearRoad(x + q * 9, z - s * 9, 4)) tree(x + q * 9, z - s * 9, 6 + R() * 4, 'leaf', 1, worldY(x + q * 9, z - s * 9)); for (let i = 0; i < 3; i++) { const a = R() * 6.3, X = x + Math.cos(a) * 7.6, Z = z + Math.sin(a) * 7.6; if (!nearRoad(X, Z, 3.4) && !inLayout(X, Z)) bush(X, Z, 2 + R(), 'leaf', worldY(X, Z)); } } }
  if (near) { let l = 0; for (const q of ROADS) q.p.forEach((p, i) => { const b = q.p[i + 1]; if (!b || Math.hypot(p[0] - cx, p[1] - cz) > r) return; const a = Math.atan2(b[1] - p[1], b[0] - p[0]), nx = -Math.sin(a), nz = Math.cos(a); if (l++ % 5 === 2) POSTS.push([p[0] + nx * (q.w / 2 + 1), p[1] + nz * (q.w / 2 + 1)]), B.lamp(k, p[0] + nx * (q.w / 2 + 1), worldY(p[0], p[1]), p[1] + nz * (q.w / 2 + 1), 5.6); if (l % 7 === 3) { const X = p[0] - nx * (q.w / 2 + 1.7), Z = p[1] - nz * (q.w / 2 + 1.7); if (R() < .5) return; pick(cars); } if (l % 4 === 1) POSTS.push([p[0] + nx * (q.w / 2 + 1.1) + nz * 2.2, p[1] + nz * (q.w / 2 + 1.1) - nx * 2.2]), B.person(k, p[0] + nx * (q.w / 2 + 1.1) + nz * 2.2, worldY(p[0], p[1]), p[1] + nz * (q.w / 2 + 1.1) - nx * 2.2, R() * 6, pick([0x3a4a6a, 0x7a2f2a, 0x4c5b3a, 0xb8a888])); }); }
  return k.build({ cast: !!near });
}
function castle(k, x, z) {
  const y = worldY(x, z) + 1, S = 0xb9ad94; k.push(x, y, z, .4); const tw = (a, b, r, h, cap) => { k.m('stone', S).lathe([[r * 1.12, -9], [r, 2], [r, h]], 14, a, 0, b); k.lathe([[r * 1.2, h - .4], [r * 1.2, h + 1.6], [0, h + 1.6]], 14, a, 0, b); if (cap) k.m('slate', 0x6a6460).lathe([[r * 1.4, h + 1.5], [r * .6, h + r * 1.8], [0, h + r * 3.1]], 14, a, 0, b); else for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283; k.box(.9, 1.1, .9, a + Math.cos(t) * r * 1.05, h + 1.6, b + Math.sin(t) * r * 1.05); } k.m('black', 0x1c1814); for (let i = 0; i < 4; i++) { const t = i * 1.57 + .5; k.box(.35, 1.5, .35, a + Math.cos(t) * r * .95, h * .62, b + Math.sin(t) * r * .95); } };
  const c = [[-13, -10], [13, -10], [15, 9], [-12, 11]]; c.forEach((p, i) => { const q = c[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]); k.push((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0])); k.m('stone', S).box(L, 15, 1.4, 0, -8, 0); for (let u = -L / 2 + 1; u < L / 2; u += 2) k.box(1, 1, 1.4, u, 7, 0); k.pop(); tw(...p, 2.6, i & 1 ? 11 : 9, i & 1); }); tw(-3, -3, 4, 23, 0);
  k.push(6, 1, 0, 0); k.m('stone', S).box(9, 9, 13, 0, -4, 0); k.push(0, 0, 0, PI / 2); for (const s of 'rl') B.face(k, s, 13, 9, () => { k.m('stone', S); B.gableTri(k, 9, 5, 6); }); B.roof(k, 13, 9, 5, 6, .6, 'tile', 0x8a4438); for (const s of 'fb') B.face(k, s, 13, 9, () => { for (const q of [-4, 0, 4]) B.win(k, q, 2, 1, 1.8); }); k.pop(); k.pop(); k.pop();
}
export const CHURCH = [], JETTY = [[-46, 6, .1, 15], [-41, 24, -.2, 12], [60, 26, PI + .3, 12]];
export const MILLS = [[-236, 292], [-520, 200]];
function mill(k, x, z) { k.push(x, worldY(x, z), z, .9); k.m('plaster', 0xf0e9d8).lathe([[4.6, -2], [4.2, 3], [3, 12]], 12); k.m('shingle', 0x6a5a48).lathe([[3.4, 11.8], [2.6, 13.8], [0, 15.4]], 12); k.m('board', 0x5a4028).box(1.6, 2.8, .4, 0, 0, 4.2); k.m('plain', 0x4a3828).zcyl(.4, 2.4, 0, 12.6, 3.2, 8); k.pop(); }
function pylons(k, L) { const tops = []; for (const [x, z] of L) { const y = worldY(x, z), i = tops.length, a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], ry = Math.atan2(b[0] - a[0], b[1] - a[1]); B.lattice(k, x, y, z, 36, 0x7c8688, 5); k.push(x, y, z, ry); k.m('plain', 0x7c8688); const t = []; for (const [h, w] of [[24, 8.5], [30, 6]]) for (const s of [-1, 1]) { k.bar([0, h + 1.4, 0], [s * w, h, 0], .22).bar([0, h - .8, 0], [s * w, h, 0], .22); t.push([x + s * w * Math.cos(ry), y + h - 1.4, z - s * w * Math.sin(ry)]); k.m('plain', 0x5a4034).box(.3, 1.4, .3, s * w, h - 1.4, 0).m('plain', 0x7c8688); } k.pop(); tops.push(t); } k.m('plain', 0x2e3234); for (let i = 0; i + 1 < tops.length; i++) for (let c = 0; c < 4; c++) { const a = tops[i][c], b = tops[i + 1][c]; let p = a; for (let s = 1; s <= 10; s++) { const t = s / 10, q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 28 * t * (1 - t), lerp(a[2], b[2], t)]; k.bar(p, q, .11); p = q; } } }
function bridge(k, L, w, y, spans) { // stone arches along a straight line
  const [a, b] = L, len = Math.hypot(b[0] - a[0], b[1] - a[1]); k.push((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0])); const S = 0xb8a98c, s = len / spans; k.m('asphalt', 0x92959a).box(len, .5, w, 0, y - .5, 0); for (const q of [-1, 1]) k.m('stone', S).box(len, 1.6, .7, 0, y - .2, q * (w / 2 + .3));
  for (let i = 0; i < spans; i++) { const x = (i + .5) * s - len / 2, r = s / 2 - 1; for (const q of [-1, 1]) for (let j = 0; j < 10; j++) { const t0 = PI * j / 10, t1 = PI * (j + 1) / 10, f = Math.min(1, (y - 1 + 3) / r), P = [[x + Math.cos(t0) * r, -3 + Math.sin(t0) * r * f], [x + Math.cos(t1) * r, -3 + Math.sin(t1) * r * f]], z = q * (w / 2 + .6), quad = [[P[0][0], P[0][1], z], [P[0][0], y, z], [P[1][0], y, z], [P[1][0], P[1][1], z]]; k.m('stone', S).poly(q > 0 ? quad : quad.reverse()); if (q > 0) k.poly([[P[0][0], P[0][1], z], [P[1][0], P[1][1], z], [P[1][0], P[1][1], -z], [P[0][0], P[0][1], -z]], null, true); } }
  for (let i = 0; i <= spans; i++) k.m('stone', S).box(2, y + 9, w + 1.6, i * s - len / 2, -9, 0).box(1.4, 6, w + 4, i * s - len / 2, -9, 0); k.pop();
}
export function boatAt(k, x, z, a, c, sail) { k.push(x, LAKE.y + .12, z, a); k.m('plank', 0x8a6e48).poly([[-2.75, .18, -.25], [-1.6, .18, .6], [1.4, .18, .6], [2.6, .18, .15], [2.6, .18, -.15], [1.4, .18, -.6], [-1.6, .18, -.6]], null, true); k.m('gloss', c); const rib = u => { const w = Math.sin(clamp((u + 1.05) / 2.05, 0, 1) * PI * .93) * 1; return [[u * 3, 1, -w], [u * 3, .05, -w * .6], [u * 3, .05, w * .6], [u * 3, 1, w]]; }; for (let i = -5; i < 5; i++) { const p = rib(i / 5), q = rib((i + 1) / 5); for (let j = 0; j < 3; j++) k.poly([p[j], q[j], q[j + 1], p[j + 1]], null, true); } k.m('plank', 0xa98a5c).box(.6, .1, 1.7, -.8, .65, 0).box(.6, .1, 1.7, .9, .65, 0); if (sail) { k.m('plain', 0x8a6a42).cyl(.09, .06, 9, .4, .3, 0, 6); k.m('plain', 0xf4f0e4).poly([[.2, 1.6, .05], [-2.8, 1.7, .5], [.3, 9, .05]], null, true).poly([[.6, 1.6, .05], [2.8, 1.3, .3], [.5, 8, .05]], null, true); } k.pop(); }
function details() {
  const boat = (...a) => boatAt(k, ...a);
  const k = new Kit(77), Y = worldY; bridge(k, [[-352, -37.6], [-292, -43.4]], 6.4, 2.4, 4); 
  castle(k, ...CASTLE); for (const [x, z] of MILLS) mill(k, x, z); pylons(k, [[-980, 60], [-840, 150], [-700, 236], [-560, 310], [-430, 420], [-280, 470], [-120, 500], [40, 520], [200, 470], [360, 410], [520, 350], [690, 330], [860, 300]]);
  for (const [x, z, a] of FARMS) { k.push(x, Y(x, z), z, a); k.push(-9, 0, -6); home(k); k.pop(); k.push(9, 0, -7); B.shed(k, 18, 10, 6, 5, 0x7a5638, ['tile', 0x8a4a3c], { doors: [-4, 4], dw: 3.4 }); k.pop(); k.push(-3, 0, 10, .1); B.shed(k, 13, 7, 4, 2, 0x8a6a45, ['slate', 0x6d6a68], { mono: 1, open: 1, back: 1 }); k.pop(); k.push(6, .1, 5, .8); V.tractor(k, 0x3e6b46); k.pop(); k.pop(); }
  k.m('stone', 0x8f8672).box(9.5, 2.7, 8, -63.6, -.5, 168).box(9.5, 11, .6, -63.6, -.4, 171.7).box(9.5, 11, .6, -63.6, -.4, 164.3).box(9.5, .5, 8, -63.6, 10.5, 168); // lining between the wall and the bore behind it
  // the gap between sheet and country closed from below, and the big walls run on into the hillside
  for (let i = 0; i + 1 < EDGE.length; i++) { const [a, b] = [EDGE[i], EDGE[i + 1]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 7 || b[1] < -254 && b[0] < -74 || a[1] < -254 && a[0] < -74) continue; k.m('rough', 0x6b6640).poly([[a[0], a[2] - 6, a[1]], [b[0], b[2] - 6, b[1]], [b[0], b[2] - .5, b[1]], [a[0], a[2] - .5, a[1]]], null, true); }
  for (const [x, z, w, h, a] of [[112.4, -255.4, 6, 3.4, .1], [115, -252.6, 4, 2.4, -1.2], [109.4, -253, 3.6, 2, 1.3]]) rock(x, z, w, h, a, height(x, Math.max(z, -254)) + .2); for (const [x, z, s] of [[116.6, -254, 3], [108, -255.4, 3.4], [114.6, -249.4, 2.2], [108.4, -249.6, 2.4], [112, -257.6, 3.6], [117, -250.6, 2.6], [115.6, -257, 3], [112.2, -254.6, 2.6], [110.9, -252.6, 2]]) bush(x, z, s, 'leaf', height(clamp(x, -200, 230), Math.max(z, -254))); // the spring of the brook
  k.m('stone', 0xb0a48c).box(1.7, 5.2, 21, 98.3, -4.9, -141.2).box(2.1, .3, 21.4, 98.3, .3, -141.2); // quay where the brook comes out from under the yard
  for (const [x, z, d, h] of [[-78.65, -259.5, 9.4, height(-77, -254) + 1.4], [-192.6, 259, 8.4, height(-190, 254) + .5]]) k.m('stone', 0xa99d86).box(1.5, h + 9, d, x, -9, z);
  { const [x, z, a, y] = BRIDGE2; k.push(x, 0, z, -a); k.m('asphalt', 0x807d76).box(13, .7, 5.4, 0, y - .7, 0); for (const s of [-1, 1]) { k.m('stone', 0xb8a98c).box(13, 2.6, .7, 0, y - 1.4, s * 3); k.m('ashlar', 0xc8bca2).box(13.4, .25, 1, 0, y + 1.2, s * 3); } for (const s of [-1, 1]) k.m('stone', 0xa89a7e).box(1.4, 6, 6.6, s * 5.8, y - 6.4, 0); k.pop(); }
  // lake: jetties, rowing and sailing boats, bathing beach, tents
  const jet = (x, z, a, L) => { k.push(x, LAKE.y, z, a); k.m('plank', 0x9a7a52).box(L, .25, 2.2, L / 2, 1, 0); k.m('plain', 0x5a4632); for (let u = 1; u < L; u += 3) for (const s of [-1, 1]) k.cyl(.22, .22, 5, u, -3.4, s * 1.1, 6); k.pop(); };
  for (const j of JETTY) jet(...j); boat(-34, 11, .3, 0xb23a2c); boat(-33.4, .4, .1, 0x3a5a7a); boat(-33.5, 29.2, -.2, 0xe8e2d0); boat(46, 24, 2.8, 0x4a6a4a);
  { const [x, z] = HUT, y = Y(x, z), [u, v] = shoreAt(-1.95, 1.08), a = Math.atan2(-(LAKE.z - v), LAKE.x - u); k.push(x, y, z, a + PI / 2); k.m('stone', 0xa89c86).box(6, 1.4, 5, 0, -1, 0); k.m('plank', 0x7a5230).box(5.6, 2.8, 4.6, 0, .4, 0); k.m('plank', 0x3e2a1a).box(2.4, 2.2, .1, 0, .5, 2.32); for (const s of [-1, 1]) k.m('win', 0xffe0a0).box(.7, .8, .1, s * 2.1, 1.6, 2.32); B.roof(k, 5.6, 4.6, 3.2, 2.2, .7, 'slate', 0x5c5650); k.pop(); jet(u, v, a, 14); boat(u + 6, v + 9, a + .2, 0x2f6a4a); B.person(k, x + 4.4, Y(x + 4.4, z + 1), z + 1, 1, 0x8a3a2a); }
  for (const [x, z, c] of [[66, 58, 0xd8a83a], [75, 66, 0xb8542a], [60, 72, 0x5a7a5a], [80, 54, 0xe4dcc4], [70, 80, 0x4a6a8a]]) { const y = Y(x, z); k.push(x, y, z, R() * 3); k.m('plain', c).poly([[-2, 0, -1.6], [2, 0, -1.6], [2, 2.3, 0], [-2, 2.3, 0]], null, true).poly([[-2, 0, 1.6], [2, 0, 1.6], [2, 2.3, 0], [-2, 2.3, 0]], null, true).poly([[-2, 0, -1.6], [-2, 0, 1.6], [-2, 2.3, 0]], null, true); k.pop(); B.person(k, x + 3, y, z + 1, R() * 6, c); }
  for (const [x, z, a] of [[70, 46, 0], [67, 50, 1], [64, 40, 2]]) B.parasol(k, x, Y(x, z), z, pick([0xc8442e, 0x2f5a8a, 0xd8a83a]));
  // pastures: cattle, sheep, hay; hedges and trees between fields
  for (const f of FIELDS) { if (Math.hypot(f.x, f.z) > 560 || Math.hypot(f.x + 20, f.z - 122) < 14) continue; const rnd = () => { const u = R(), v = R(), l = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; return l(l(f.q[0], f.q[1], u), l(f.q[3], f.q[2], u), v); };
    if (f.kind < .16) for (let i = 0; i < 7; i++) { const [x, z] = rnd(); B.animal(k, x, Y(x, z), z, R() * 6, pick([0x8a5a34, 0x2a2622, 0xe4dccb, 0x9a6a40])); } else if (f.kind < .34) for (let i = 0; i < 9; i++) { const [x, z] = rnd(); if (nearRoad(x, z, 4.5)) continue; k.m('plain', 0xc8b060).lathe([[1, -.1], [1.1, .8], [.7, 1.7], [0, 2.3]], 7, x, Y(x, z), z); }
    for (let e = 0; e < 4; e++) { if (R() < .45) continue; const a = f.q[e], b = f.q[(e + 1) % 4], n = Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.4; for (let i = 0; i < n; i++) { const t = (i + R() * .6) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); if (R() < .85) shrubs.push([x, z, 3 + R() * 1.6]); if (R() < .07) shrubs.push([x, z, 9 + R() * 4]); } } }
  return k.build();
}
const shrubs = [];
function balloon() { const g = new THREE.Group(), k = new Kit(3); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283, pr = [[1.3, -10], [4.5, -5.6], [7.4, 0], [8, 4], [6.4, 8.6], [3.4, 11], [0, 11.8]]; k.m('plain', [0xc23a2c, 0xf0e6d0, 0xd8a030, 0xf0e6d0][i % 4]); for (let j = 0; j < 6; j++) { const P = (t, q) => [Math.cos(t) * pr[q][0], pr[q][1], Math.sin(t) * pr[q][0]]; k.poly([P(b, j), P(a, j), P(a, j + 1), P(b, j + 1)], null, true); } } k.m('plank', 0x7a5636).box(2, 1.7, 2, 0, -15, 0); k.m('plain', 0x3a3028); for (const x of [-1, 1]) for (const z of [-1, 1]) k.bar([x * .9, -13.4, z * .9], [x * .9, -10, z * .9], .07); g.add(k.build({ cast: false })); return g; }

// ------------------------------------------------------------------ sky and light
export function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: 0 }, g: { value: 0 }, w: { value: 0 }, t: { value: 0 }, sun: { value: new THREE.Vector3(-.55, .62, .5).normalize() } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform float n, g, w, t; uniform vec3 sun; float h(vec2 p){ p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.3); return fract((p.x + p.y) * p.x * 7.3); } float v(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); } float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * v(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
    void main(){ vec3 q = normalize(d); float y = max(q.y, 0.); vec3 c = mix(vec3(.62, .73, .82), vec3(.12, .30, .62), pow(y, .5)); c += vec3(1., .85, .6) * (pow(max(dot(q, sun), 0.), 900.) * 6. + pow(max(dot(q, sun), 0.), 9.) * .13);
      vec2 p = q.xz / (y + .09) * 1.15 + t * .004; float k = fb(p), k2 = fb(p + sun.xz * .22), a = smoothstep(.49, .7, k) * smoothstep(.02, .16, q.y); vec3 cl = mix(vec3(.98, .97, .95), vec3(.52, .58, .66), clamp((k2 - k) * 3.2 + (k - .5) * 1.5, 0., 1.)); c = mix(c, cl, a * .92);
      { float hz = exp(-y * 5.5), s = .5 + .5 * dot(normalize(q.xz + 1e-5), normalize(sun.xz)); c = mix(c, mix(vec3(.95, .62, .50), vec3(1.25, .62, .26), s), g * hz * (.35 + .6 * s)); c = mix(c, c * vec3(1.08, .84, .74), g * .7); vec3 gr = mix(vec3(.60, .64, .68), vec3(.40, .44, .49), clamp(k * 1.5 - .2 + y * .3, 0., 1.)); c = mix(c, gr, w * .95); }
      vec3 e = mix(vec3(.13, .12, .16), vec3(.012, .02, .055), pow(y, .4)) + vec3(.5, .2, .06) * pow(1. - y, 9.) * max(0., -q.x * .5 + .5) * .5; e = mix(e, vec3(.05, .055, .085), a * .6); vec2 gr2 = floor(q.xz / (y + .3) * 260.); e += (1. - w) * step(.9965, h(gr2)) * (1. - a) * .5 * y; gl_FragColor = vec4(mix(c, e, n), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(3600, 32, 24), m); s.frustumCulled = false; s.renderOrder = -5; return s;
}
export function skyEnv(renderer) {
  const s = new THREE.Scene(), d = sky(); d.scale.setScalar(.01); s.add(d); const g = new THREE.Mesh(new THREE.CircleGeometry(35, 24), new THREE.MeshBasicMaterial({ color: 0x4c5230 })); g.rotation.x = -PI / 2; g.position.y = -1.5; s.add(g);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .02).texture; p.dispose(); return t;
}

export function buildWorld(hq) {
  const grp = new THREE.Group(), near = paint(NEAR, hq ? 4096 : 2048), far = paint(FAR, 2048);
  grp.add(sheet(gN, groundMat(near, NEAR), false, 4), sheet(gF, groundMat(far, FAR), true, 5));
  { const s = new THREE.Shape(); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; s[i ? 'lineTo' : 'moveTo'](LAKE.x + Math.cos(a) * LAKE.rx * 1.35, -(LAKE.z + Math.sin(a) * LAKE.rz * 1.35)); } const g = new THREE.ShapeGeometry(s); g.rotateX(-PI / 2); g.translate(0, LAKE.y, 0); grp.add(water(new THREE.Mesh(g)), water(ribbon(RIVER, 25, RY)), water(ribbon(BROOK, 2.6)));
    for (const L of [[[112, -254.5], [110, -235], [109, -215], [108, -195], [106, -172], [102.6, -155.4]], [[210.5, -45], [198.4, -45]]]) { // the painted streams of the layout carry water out here
      const c = new THREE.CatmullRomCurve3(L.map(p => new THREE.Vector3(p[0], 0, p[1]))), n = Math.round(c.getLength() / .7), w = L.length > 2 ? 2 : 1.3, P = [], N = [], I = [];
      const C = [], Y = [], W = [[], []]; for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n); C.push([p.x, p.z, t.x, t.z]); Y.push(height(p.x, p.z)); if (i) Y[i] = Math.min(Y[i], Y[i - 1] + .04); }
      for (let i = 0; i <= n; i++) for (const e of [0, 1]) { let q = .5; while (q < w && height(C[i][0] - C[i][3] * q * (e ? 1 : -1), C[i][1] + C[i][2] * q * (e ? 1 : -1)) < Y[i] + .5) q += .1; W[e].push(Math.max(w * .55, q)); } // the banks: as far as the bed is low enough
      const soft = (a, r) => a.map((_, i) => { let s = 0, m = 0; for (let k = -r; k <= r; k++) if (a[i + k] !== undefined) { const f = r + 1 - Math.abs(k); s += a[i + k] * f; m += f; } return s / m; }), W2 = W.map(a => soft(a, 4));
      if (L.length > 2) buildWorld.brook = C.map((q, i) => [q[0], q[1], Y[i], height(q[0], q[1]), W2[0][i], W2[1][i]].map(v => +v.toFixed(2)));
      for (let i = 0; i <= n; i++) { const [cx, cz, tx, tz] = C[i], f = L.length > 2 ? .12 + .88 * smooth(.03, .3, i / n) : 1; for (let j = 0; j < 9; j++) { const u = j / 4 - 1, q = u * W2[u < 0 ? 0 : 1][i] * f, x = cx - tz * q, z = cz + tx * q; P.push(x, Math.max(Y[i] + .1, Math.min(height(x, z), Y[i] + .75) + .07), z); N.push(0, 1, 0); if (i && j) { const o = i * 9 + j; I.push(o - 10, o - 1, o - 9, o - 9, o - 1, o); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = water(new THREE.Mesh(g)); m.material.side = THREE.DoubleSide; m.material.envMapIntensity = .22; m.material.roughness = .3; m.material.color.set(0x2f463c); const lake = m.material.onBeforeCompile; m.material.customProgramCacheKey = () => 'brook'; m.material.onBeforeCompile = s => { lake(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ // shallow running water: dark, no sheet of glare, light streaks where it breaks over stones
    vec2 p = lp.xz * vec2(2.6, .9), v = p + vec2(sin(p.y * 1.7 + tm * .8), tm * 1.6); float f = sin(v.x * 2.3 + sin(v.y * 1.3) * 1.6) * sin(v.y * 1.9 + sin(v.x * 1.7) * 1.4) + .5 * sin(v.x * 5.1 + v.y * 3.7) * sin(v.y * 4.3 - v.x * 2.9); float day = clamp(dot(outgoingLight, vec3(.33)) * 5., .06, 1.);
    outgoingLight = min(outgoingLight * .55, vec3(.075, .095, .085)) + vec3(.20, .23, .22) * smoothstep(.55, 1.15, f) * day; }
  #include <opaque_fragment>`); }; grp.add(m); }
    const k = new Kit(5); k.push(102.5, height(102.6, -156) - 1.1, -154.9, .2); k.m('stone', 0xb0a48c).box(1.5, 2.6, 1, -2.35, 0, 0).box(1.5, 2.6, 1, 2.35, 0, 0).box(3.2, .8, 1, 0, 1.8, 0).box(6.6, .35, 1.4, 0, 2.6, 0); k.m('plain', 0x0b0d0c).box(3.2, 1.8, .2, 0, 0, -.1); k.m('stone', 0xb0a48c).box(6.2, 2.6, .5, 0, 0, .3); k.pop(); grp.add(k.build()); } // the brook goes under the yard
  for (const t of TOWNS) grp.add(town(t)); grp.add(details());
  // trees: detailed ones round the rim and the lake, simple ones beyond, whole clumps in the distance
  const L = []; let count = 0; const free = (x, z) => !FARMS.some(f => Math.hypot(f[0] - x, f[1] - z) < 27) && !inLayout(x, z) && !wet(x, z, 0) && !nearRoad(x, z, 1.5) && !inTown(x, z, -12) && !inField(x, z) && !clearing(x, z, 2);
  const sow = (lo, hi, st, size, clump) => { for (let x = -hi; x < hi; x += st) for (let z = -hi; z < hi; z += st) { const a = x + (R() - .5) * st * .95, b = z + (R() - .5) * st * .95, m = Math.max(Math.abs(a), Math.abs(b)); if (m < lo || m >= hi || inLayout(a, b) || !woodland(a, b) || lakeWood(a, b)) continue; const d = m < 330 ? rimD(a, b) : 999, con = fbm(a + 50, b, .014) + clamp(worldY(a, b), 0, 90) * .0016 > .56; if (d < 4.5) continue; const h = (con ? 1.12 : 1) * size * (.75 + R() * .5) * (d < 9 ? .6 : 1); if (d < 24 && !clump && R() < .8 && count++ < (hq ? 420 : 240)) { con ? fir(a, b, h, worldY(a, b)) : tree(a, b, h, R() < .1 ? 'olive' : 'leaf', 1, worldY(a, b)); } else L.push([a, worldY(a, b) - .4, b, h, clump ? (con ? 'firs' : 'grove') : con ? 'fir' : 'tree', d]); } };
  sow(0, NEAR, hq ? 6.6 : 8, 11.5); sow(NEAR, 820, hq ? 12.5 : 16, hq ? 14.5 : 16, 1); sow(820, 1640, hq ? 23 : 31, hq ? 20 : 24, 1);
  { const Q = rng(77), st = hq ? 5 : 6.4; // tall mixed forest on the lake, lower and denser at its edge
    for (let x = -120; x < 80; x += st) for (let z = -150; z < -6; z += st) { const a = x + (Q() - .5) * st * .9, b = z + (Q() - .5) * st * .9; if (!lakeWood(a, b) || inLayout(a, b)) continue; const q = lakeR(a, b); if (Math.abs(q - 1.29) < .035) continue; const y = worldY(a, b), edge = q < 1.24 || !lakeWood(a + 5, b) || !lakeWood(a - 5, b) || !lakeWood(a, b + 5) || !lakeWood(a, b - 5), con = noise(a * .06 + 60, b * .06) + (Q() - .5) * .3 > .6;
      const h = edge ? 8 + Q() * 5 : 12 + Q() * 5; con ? fir(a, b, h * 1.08, y) : tree(a, b, h, Q() < .12 ? 'yellow' : Q() < .15 ? 'olive' : 'leaf', edge ? 1 : .8, y); if (edge && Q() < .7) { const c = a + (Q() - .5) * 5, d = b + (Q() - .5) * 5, u = lakeR(c, d); if (u > 1.12 && Math.abs(u - 1.29) > .05) bush(c, d, 1.6 + Q() * 2, 'leaf', worldY(c, d)); } } }
  // hide the seam: bushes and small trees all along the rim, reeds of the lake shore
  for (let i = 0; i < EDGE.length; i++) { const [x, z] = EDGE[i]; for (let q = 0; q < 3; q++) { const a = x + (R() - .5) * 12, b = z + (R() - .5) * 12; if (free(a, b) && rimD(a, b) < 7 && noise(a * .06, b * .06) > .4) R() < .1 ? tree(a, b, 5 + R() * 4, 'leaf', 1, worldY(a, b)) : bush(a, b, 1.8 + R() * 2.2, R() < .2 ? 'olive' : 'leaf', worldY(a, b)); } }
  for (let i = 0; i < 620; i++) { const a = R() * 6.283, u = 1.09 + R() * .13, x = LAKE.x + Math.cos(a) * LAKE.rx * u, z = LAKE.z + Math.sin(a) * LAKE.rz * u; const q = lakeR(x, z); if (q > 1.03 && q < 1.2 && noise(x * .07, z * .07) > .44 && (x < 50 || z < 10) && !nearRoad(x, z, 3.4)) R() < .12 ? tree(x, z, 7 + R() * 5, 'leaf', 1, worldY(x, z)) : bush(x, z, 1.6 + R() * 1.6, R() < .5 ? 'olive' : 'leaf', worldY(x, z)); }
  for (let i = 0; i < (hq ? 5200 : 2600); i++) { const x = -330 + R() * 680, z = -350 + R() * 700; if (noise(x * .05 + 7, z * .05) < .46 || !free(x, z)) continue; const d = rimD(x, z); if (d > 75 && !inRoom(x, z) || d < 2) continue; grass(x, z, 1.1 + R() * 1.5, pick([0x8a8a4c, 0x7a8444, 0xa49a5e, 0x98944e]), worldY(x, z)); }
  for (let i = 0; i < 900; i++) { const x = -NEAR + R() * 840, z = -NEAR + R() * 840; if (noise(x * .02 + 30, z * .02) < .5 || !free(x, z)) continue; const d = rimD(x, z); if (d < 9) continue; L.push([x, worldY(x, z) - .3, z, R() < .5 ? 3 + R() * 2 : 8 + R() * 4, 'tree', 99]); }
  for (const [x, z, s] of shrubs) if (!FARMS.some(f => Math.hypot(f[0] - x, f[1] - z) < 24) && !inLayout(x, z) && !wet(x, z) && !nearRoad(x, z, 0) && !clearing(x, z, 2)) L.push([x, worldY(x, z) - .3, z, s, 'tree', 99]);
  for (const q of ROADS) q.p.forEach((p, i) => { const b = q.p[i + 1]; if (!b || Math.hypot(...p) > 900 || noise(p[0] * .03, p[1] * .03) < .5 || R() < .55) return; const l = Math.hypot(b[0] - p[0], b[1] - p[1]); for (const s of [-1, 1]) { if (R() < .4) continue; const x = p[0] - (b[1] - p[1]) / l * s * (q.w / 2 + 6.4), z = p[1] + (b[0] - p[0]) / l * s * (q.w / 2 + 6.4); if (free(x, z) && rimD(x, z) > 5) L.push([x, worldY(x, z) - .3, z, 8 + R() * 3, 'tree', 99]); } });
  const bl = balloon(); bl.position.set(-150, 150, -330); grp.add(bl); grp.userData.low = L; grp.userData.trees = () => lowTrees(L.filter(t => !nearRoad(t[0], t[2], t[3] * (t[4] === 'grove' ? .95 : t[4][0] === 'f' ? .4 : .56))), R);
  grp.userData.tick = (now, dt) => { T0.value += dt * 1.6; const a = now / 90000; bl.position.set(-150 + Math.sin(a) * 160, 150 + Math.sin(a * 5) * 5, -330 + Math.cos(a) * 60); }; void mats; return grp;
}
