// The attic: sloping pine ceiling, skylights, painted sky, benches, control desks, clutter.
import * as THREE from 'three';
import { Kit, canvas, rng, lerp } from './util.js';
import { lampAt } from './buildings.js';
const RX = 10, RY = 166, BX = 237, BY = 42, DX = -216, DY = 17, FL = -100, ZA = -255.4, ZC = 255.4, PI = Math.PI;
export const ceil = x => x > RX ? lerp(RY, BY, (x - RX) / (BX - RX)) : lerp(RY, DY, (RX - x) / (RX - DX));

function sunsetPicture() {
  const c = canvas(512, 384), g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 384);
  s.addColorStop(0, '#3a2a3c'); s.addColorStop(.45, '#a8502c'); s.addColorStop(.72, '#e88a3a'); s.addColorStop(1, '#3c1c12'); g.fillStyle = s; g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#ffd890'; g.beginPath(); g.arc(360, 235, 20, 0, 7); g.fill(); g.fillStyle = '#0d0808'; g.fillRect(0, 292, 512, 92);
  g.fillRect(150, 240, 130, 34); g.fillRect(118, 222, 40, 52); g.fillRect(256, 222, 12, 20); g.fillRect(206, 230, 14, 12); g.fillRect(40, 238, 74, 36); for (let i = 0; i < 5; i++) g.fillRect(-60 - i * 90 + 90, 230, 84, 44); for (const x of [60, 96, 170, 200, 230, 262]) { g.beginPath(); g.arc(x, 280, 13, 0, 7); g.fill(); }
  const r = rng(3); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(40,24,30,${.2 * (1 - i / 60)})`; g.beginPath(); g.arc(262 - i * 3.6, 212 - i * 1.7 + r() * 10, 10 + i * .6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildRoom(texLoader) {
  const grp = new THREE.Group(), k = new Kit(21), kc = new Kit(22), ks = new Kit(23); k.j = kc.j = ks.j = 0;
  // ceiling with skylight openings
  const slope = (x0, x1, y0, y1, holes, flip) => {
    const L = Math.hypot(x1 - x0, y1 - y0), P = (t, z) => [lerp(x0, x1, t), lerp(y0, y1, t), z], q = (t0, t1, z0, z1) => { const p = [P(t0, z0), P(t1, z0), P(t1, z1), P(t0, z1)], uv = [[t0 * L / 90, z0 / 90], [t1 * L / 90, z0 / 90], [t1 * L / 90, z1 / 90], [t0 * L / 90, z1 / 90]]; ks.m('pine', 0xd99a5c); flip ? ks.poly(p, uv) : ks.poly(p.reverse(), uv.reverse()); };
    let z = ZA; for (const [a, b, t0, t1] of holes) {
      q(0, 1, z, a); q(0, t0, a, b); q(t1, 1, a, b); z = b;
      const n = new THREE.Vector3(y1 - y0, -(x1 - x0), 0).normalize().multiplyScalar(flip ? -1 : 1); if (n.y < 0) n.negate(); const up = p => [p[0] + n.x * 22, p[1] + n.y * 22, p[2]], c = [P(t0, a), P(t1, a), P(t1, b), P(t0, b)];
      for (let i = 0; i < 4; i++) { const A = c[i], B = c[(i + 1) % 4]; kc.m('plaster', 0xf6f5f1).poly([A, B, up(B), up(A)], null, true); kc.m('gloss', 0xf4f3ef).bar(A, B, 3, 2); }
      kc.m('plain', 0x9fb4c8).poly(c.map(up), null, true); const m = i => c[i].map((v, j) => (v + c[(i + 1) % 4][j]) / 2); void m; for (let i = 0; i < 4; i++) kc.m('gloss', 0xf4f3ef).bar(up(c[i]), up(c[(i + 1) % 4]), 6, 6);
    } q(0, 1, z, ZC);
  };
  slope(RX, BX, RY, BY, [[-108, -14, .3, .68]], true); slope(RX, DX, RY, DY, [[-60, 30, .3, .62]], false);
  kc.m('plain', 0x5a3a22).box(7, 5, ZC - ZA, RX, RY - 5.6, 0); k.m('ply', 0x8a5230).box(9, 82, 8, RX, FL, ZA + 4.5).box(9, 240, 8, RX, 24, ZA + 4.5);
  // walls
  const gable = (z, s) => { ks.m('rough', 0xefe8d8); const n = 24; for (let i = 0; i < n; i++) { const a = lerp(DX, BX, i / n), b = lerp(DX, BX, (i + 1) / n), p = [[a, FL, z], [b, FL, z], [b, ceil(b), z], [a, ceil(a), z]]; if ((a - RX) * (b - RX) < 0) p.splice(3, 0, [RX, RY, z]); ks.poly(s > 0 ? p : p.reverse()); } };
  gable(ZA, 1); gable(ZC, -1); ks.poly([[BX, FL, ZA], [BX, FL, ZC], [BX, BY, ZC], [BX, BY, ZA]]); ks.poly([[DX, FL, ZC], [DX, FL, ZA], [DX, DY, ZA], [DX, DY, ZC]]);
  ks.m('carpet', 0xb8a88e); for (const [a, b, c, d] of [[DX, BX, -44, ZC], [DX, BX, ZA, -118], [DX, -66, -118, -44], [-30, BX, -118, -44]]) ks.poly([[a, FL, d], [b, FL, d], [b, FL, c], [a, FL, c]]);
  k.m('ply', 0x8f5a30).box(1.2, 11, ZC - ZA, DX + .8, .4, 0); // old beam behind the staging yard
  // painted skies on hardboard
  const sky = (url, pts, uvf, nz, day = 1.05, wash = .3) => {
    const t = texLoader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 4; const P = [], U = [], I = [], N = [];
    pts.forEach(([a, b], i) => { for (const p of [a, b]) { P.push(...p); U.push(...uvf(p)); N.push(...nz); } if (i) { const o = i * 2; I.push(o - 2, o, o - 1, o - 1, o, o + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .7, color: 0x777777 })); m.name = 'sky'; m.material.userData.day = day; m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 e = totalEmissiveRadiance, w = vec3(.42, .56, .72) * emissive; totalEmissiveRadiance = mix(e, w * (.35 + dot(e, vec3(.35))), ${wash.toFixed(2)}); }`); }; m.material.customProgramCacheKey = () => 'sky' + wash; grp.add(m); return m;
  };
  const fold = u => { const a = .15, w = .82, t = ((u - a) / w % 2 + 2) % 2; return a + w * (t > 1 ? 2 - t : t); }, xs = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), c1 = x => ceil(x) - .3;
  sky('img/backdrop_a.jpg', xs(-78, 236, 40).map(x => [[x, 2, ZA + .5], [x, Math.min(63, c1(x)), ZA + .5]]), p => [(p[0] + 78) / 314 * 1.05, (p[1] + 16) / 80], [0, 0, 1]);
  sky('img/backdrop_c.jpg', xs(236, -192, 214).map(x => [[x, 4, ZC - .5], [x, Math.min(72, c1(x)), ZC - .5]]), p => [fold((160 - p[0]) / 240), (p[1] - 21) / 53], [0, 0, -1], .95, .06);
  sky('img/backdrop_b.jpg', xs(-255, 255, 2).map(z => [[BX - .7, 14, z], [BX - .7, BY - .2, z]]), p => [(p[2] + 255) / 510 * 1.4, (p[1] - 18) / 25], [-1, 0, 0]);
  { // painted valley seen through the viaduct arches
    const c = canvas(512, 96), g = c.getContext('2d'); for (let l = 0; l < 5; l++) { g.fillStyle = ['#9db4bb', '#87a19c', '#7c9480', '#76875f', '#6b7a4c'][l]; g.beginPath(); g.moveTo(0, 96); for (let x = 0; x <= 512; x += 4) g.lineTo(x, 14 + l * 15 + Math.sin(x * (.011 + l * .006) + l * 2) * 8 + Math.sin(x * .05 + l) * 2.5); g.lineTo(512, 96); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(128, 21), new THREE.MeshLambertMaterial({ map: t, transparent: true, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .5 })); m.position.set(150, 14, ZA + .8); m.name = 'sky'; m.material.userData.day = .75; grp.add(m);
  }
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(56, 42), new THREE.MeshLambertMaterial({ map: sunsetPicture() })); m.position.set(48, 100, ZA + 2.2); grp.add(m); k.m('gloss', 0x2e1c12); for (const [w, h, x, y] of [[64, 4, 48, 121], [64, 4, 48, 75], [4, 46, 18, 77.5], [4, 46, 78, 77.5]]) k.box(w, h, 2.4, x, y, ZA + 1.4); }
  // spotlight rails
  const spot = (x, y, z, dx, dz) => { kc.m('chrome', 0x9a968e).cyl(1, 1, 5, x, y - 5, z, 8); kc.push(x, y - 9, z, Math.atan2(dx, dz)); kc.tilt(-.5); kc.m('chrome', 0xb4b0a6).lathe([[1.4, 7], [2.2, 5], [2.4, 0], [5.4, -6]], 14); kc.m('lamp', 0xfff1d0).lathe([[0, -5.2], [4.4, -5.4]], 14); kc.pop(); };
  for (const [x, z, n, ax] of [[92, -150, 3, 0], [92, 30, 3, 0], [92, 96, 3, 0], [60, 190, 2, 0], [-10, -190, 2, 0]]) { const y = ceil(x) - 2; kc.m('chrome', 0x8f8b84).box(3, 1.4, n * 24, x, y - 1, z); for (let i = 0; i < n; i++) spot(x, y, z + (i - (n - 1) / 2) * 22, 1 - ax, (i - 1) * .3); }
  k.m('gloss', 0xf2f1ec).lathe([[3, 8], [4, 6], [8, -4]], 16, -78, 62, -196); k.m('plain', 0x222222).bar([-78, 70, -196], [-78, 50, -200], 1); k.m('lamp', 0xfff1d0).lathe([[0, -2], [6.4, -2.6]], 14, -78, 62, -196);
  // timber frame, legs, underside storage
  k.m('ply', 0xd9a066); for (const [x, z] of [[-100, -66], [-170, -20], [-170, 126], [-61, 178], [-60, 250], [60, -152], [103, -60], [133, 40], [132, 157], [52, 155], [-57, 131], [103, -153], [-71, -177], [-26, -152]]) k.box(7, 93, 7, x, FL, z); k.box(4, 9, 150, -170, -10, 54);
  // control desk at the main station and its counterpart below Langenburg
  desk(k);
  // workbench with cork mat
  k.m('ply', 0xc98f52).box(78, 3, 32, 58, -14, -128); k.m('cork', 0xc79a62).box(70, .8, 28, 58, -11, -128); k.m('ply', 0xb98046).box(4, 86, 28, 22, FL, -128); for (let i = 0; i < 4; i++) { k.m('ply', 0xb5763c).box(34, 18, 28, 76, FL + 4 + i * 20, -128); k.m('plain', 0x3a2a1c).box(9, 2, .6, 76, FL + 14 + i * 20, -113.6); }
  const by = -10.2, bot = (x, z, r, h, c, c2, t) => { k.m('gloss', c).lathe([[r, 0], [r, h * .7], [r * .4, h * .82], [r * .4, h * .86]], 12, x, by, z); k.m('plain', c2).cyl(r * .5, r * .5, h * .16, x, by + h * .84, z, 10); if (t) { k.push(x, by, z); k.m('plain', t).lathe([[r * 1.01, h * .2], [r * 1.01, h * .55]], 12); k.pop(); } };
  bot(30, -136, 2.4, 13, 0xeceae2, 0x2a4a8a, 0x2f5fa8); bot(37, -138, 2, 10, 0x2a2a2a, 0xd8d8d8, 0xc03a2a); bot(43, -136, 2.6, 9, 0xb8b4aa, 0x9a2a20, 0xa02a20); bot(49, -139, 1.6, 8, 0xe8dcc0, 0x333333, 0xe0b030); bot(27, -128, 2, 7, 0x6a4a2a, 0x222222, 0xe8e2d0); k.m('gloss', 0x2a3f7a).box(7, 13, 4, 33, by, -142); k.m('plain', 0xf0efe8).cyl(3.6, 4, 7, 60, by, -136, 16); k.m('gloss', 0xe8c62a).cyl(4.4, 4.4, 2, 72, by, -126, 16); k.m('gloss', 0x24508a).bar([80, by + .8, -130], [90, by + .8, -120], 1.6, 1).bar([82, by + .8, -132], [93, by + .8, -124], 1.6, 1); k.m('plain', 0x9a9a98).bar([80, by + .8, -130], [75, by + .8, -135], 1.2, .8); k.m('ply', 0xd9b98a).box(16, 4, 6, 88, by, -138); k.m('plain', 0xe6e6e2).box(12, .4, 9, 56, by, -122); k.m('plain', 0xc84a30).bar([44, by + .5, -120], [58, by + .5, -116], .7);
  // second table with drawings and a cloth
  k.m('ply', 0xc98f52).box(44, 3, 62, 0, -26, -76); for (const x of [-18, 18]) for (const z of [-103, -49]) k.m('ply', 0xd9a066).box(6, 74, 6, x, FL, z); k.m('cork', 0xc79a62).box(40, .6, 58, 0, -23, -76); k.m('plain', 0xe9e4d8).box(24, .3, 18, -4, -22.3, -88); k.m('plain', 0xcfd2d4); for (let i = 0; i < 7; i++) k.lathe([[7 - i * .4, 0], [5, 2.4], [1.5, 3.4], [0, 3.2]], 9, 2 + (i % 3) * 5, -22.4, -62 + (i % 4) * 4);
  // stair railing
  k.m('ply', 0xdba870); for (const [x, z] of [[-70, -120], [-70, -40], [-28, -40]]) k.box(7, 74, 7, x, FL, z); k.box(5, 11, 80, -70, -42, -80).box(5, 11, 80, -70, -64, -80).box(42, 11, 5, -49, -42, -40).box(42, 11, 5, -49, -64, -40); // the stairs going down
  k.m('plaster', 0xcfc4ae); { const D = FL - 90, [a, b, c, d] = [-66, -30, -118, -44]; k.poly([[a, D, d], [a, D, c], [a, FL, c], [a, FL, d]], null, true).poly([[b, D, c], [b, D, d], [b, FL, d], [b, FL, c]], null, true).poly([[a, D, c], [b, D, c], [b, FL, c], [a, FL, c]], null, true).poly([[a, D, d], [b, D, d], [b, FL, d], [a, FL, d]], null, true).m('ply', 0x6a4526).poly([[a, D, d], [b, D, d], [b, D, c], [a, D, c]]); }
  for (let i = 0; i < 7; i++) { const z = -113.5 + i * 10, y = FL - 9 - i * 11; k.m('ply', 0xb98046).box(35.6, 2, 11, -48, y - 2, z); k.m('ply', 0x9a6838).box(35.6, 9, 1, -48, y + 0, z - 4.6); } k.m('ply', 0xc98f52).box(38, 1.2, 2, -48, FL - .2, -118.4).box(38, 1.2, 2, -48, FL - .2, -43.6).box(2, 1.2, 76, -66.4, FL - .2, -81).box(2, 1.2, 76, -29.6, FL - .2, -81);
  // stools
  for (const [x, z] of [[62, 66], [58, 112]]) { k.m('ply', 0xd99a50).cyl(16, 16, 3, x, -50, z, 24); for (const a of [0, 1, 2]) k.bar([x + Math.cos(a * 2.1) * 12, -50, z + Math.sin(a * 2.1) * 12], [x + Math.cos(a * 2.1) * 18, FL, z + Math.sin(a * 2.1) * 18], 3.4); }
  // shelves above and below the depot
  k.m('ply', 0xc98f52).box(58, 2.4, 20, -108, 66, -244).box(58, 2.4, 20, -108, 86, -244).box(2.4, 44, 20, -138, 52, -244); const bc = [0x1a1a1a, 0xd8b52a, 0x8a2a22, 0x2a3a5a, 0xe4dfd2, 0x3a5a3a, 0xb8542a]; const R = rng(5); for (let i = 0; i < 9; i++) k.m('gloss', bc[i % 7]).box(26 + R() * 4, 1.9, 17, -118 + R() * 2, 68.6 + i * 1.95, -243); for (let i = 0; i < 14; i++) k.m('gloss', bc[(i * 3) % 7]).box(1.8, 14 + R() * 4, 15, -98 + i * 2, 68.4, -243); for (let i = 0; i < 6; i++) k.m('plain', bc[(i * 2 + 4) % 7]).box(24, 1.2, 18, -100, 88.6 + i * 1.3, -243);
  for (const x of [-190, -140, -92]) for (const [y, h] of [[FL + 2, 24], [FL + 32, 22], [FL + 60, 20]]) { k.m('ply', 0xa87440).box(48, 2, 34, x, y - 2, -236); k.m('plain', [0xc79f6a, 0xb98a55, 0xd8d2c4][(x + y & 3) % 3]).box(36, h * .8, 28, x, y, -234); k.m('plain', 0xf0ede4).box(9, 5, .3, x, y + 6, -219.8); }
  k.m('gloss', 0xe9e4d4).box(62, 38, 8, -120, FL + 2, -208); k.m('plain', 0x2a2a2a).zcyl(3, .6, -106, FL + 18, -203.8, 12); // convector heater
  k.m('plain', 0xf0eee8).box(26, 34, 15, -148, FL, -70); k.text('', 20, 10, -148, FL + 12, -62.4, { bg: '#c8322a' }); k.m('plain', 0xc79f6a).box(34, 24, 28, -140, FL, -104).box(30, 18, 24, -138, FL + 24, -104); k.m('carpet', 0x2a63a8).box(34, 20, 100, -193, FL, -10); k.m('carpet', 0xd8cfb8).hcyl(7, 34, -193, FL + 27, 24, 12); k.hcyl(7, 34, -193, FL + 27, 8, 12); for (const [x, z, c] of [[-186, 66, 0x1f5a66], [-180, 92, 0x25262a], [-196, 112, 0x1f2f4a]]) { k.m('gloss', c).box(34, 54, 20, x, FL, z); k.m('plain', 0x9acd3a).box(4, 2, 4, x, FL + 54, z); }
  k.m('plain', 0x1f7a3f); for (const [x, z, r] of [[-138, -40, .3], [-122, -30, .8], [-134, -22, 1.4]]) { k.push(x, FL, z, r); k.box(25, .5, 25); k.pop(); } for (let i = 0; i < 24; i++) k.m('gloss', [0xc82a20, 0xe8c62a, 0x2a5ac8, 0xf2f2ee][i % 4]).box(3.2, 2, 1.6, -146 + R() * 20, FL + .6, -34 + R() * 18);
  for (let i = 0; i < 5; i++) { k.m('ply', 0xb87434).box(44, 15, 34, -92, FL + 2 + i * 17, 224); k.m('plain', 0x2e1c10).box(10, 2.4, .6, -92, FL + 10 + i * 17, 206.6); } k.m('plain', 0xdfe5ea).box(48, 24, 30, -150, FL, 226); k.m('gloss', 0x2a4a9a).box(30, 8, 12, -150, FL + 24, 222); k.m('ply', 0xa87a48).box(50, 30, 32, 90, FL, 120); for (let i = 0; i < 70; i++) k.m('plain', i % 2 ? 0x8a6238 : 0x74502c).lathe([[0, -1.6], [1.8, 0], [0, 1.8]], 6, 70 + R() * 40, FL + 31, 108 + R() * 24);
  // walkaround controller hanging on the fascia
  k.push(-60, 6, -161.6, .52 - .0); controller(k, 0xc8201c, 1); k.pop();
  grp.add(k.build(), ks.build({ cast: false })); const up = kc.build({ cast: false }); return { grp, up };
}
export function controller(k, col = 0xc8201c, up = 0) { // hand-held cab, about 10 x 18 cm
  k.push(); if (up) k.tilt(PI / 2); k.m('gloss', col).box(8.6, 2.2, 17, 0, 0, 0).box(9.6, 2, 7, 0, .1, -4.6); k.m('plain', 0x9fb09a).box(6, .2, 3.6, 0, 2.2, -5.6); k.m('gloss', 0x17171a).cyl(2.4, 2.1, 1.4, 0, 2.2, 0, 18); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) k.m('gloss', r === 3 && c === 1 ? 0xd8d8d2 : 0x24252a).box(1.7, .5, 1, (c - 1) * 2.3, 2.2, 3.4 + r * 1.35); k.pop();
}
function desk(k) {
  const y = -5, W = 0xf2f0ea, G = 0x6d6c66, R = rng(12);
  // main desk: trapezoid along the front edge of the station module
  const top = [[72, y, 152], [126.4, y, 152], [126.4, y, -1.6], [97, y, -33], [72, y, -33]]; k.m('ply', 0xd29a60).poly(top, top.map(p => [p[2] / 70, p[0] / 70])); k.m('ply', 0x9a6a3a).poly(top.map(p => [p[0], y - 6.9, p[2]]).reverse()); for (let i = 0; i < 5; i++) { const a = top[i], b = top[(i + 1) % 5]; k.m('ply', 0xc8925a).poly([[a[0], y - 7, a[2]], [b[0], y - 7, b[2]], b, a]); }
  const strip = (x, z, L, a, w = .9) => { k.push(x, y + .02, z, a); k.m('plain', W).box(L, .12, w); k.pop(); };
  const lever = (x, z, a, on) => { k.push(x, y, z, a); k.m('plain', 0xd9d8d2).box(3.4, .5, 1.5); k.m('plain', G).box(2.6, .5, .8, 0, .5, 0); k.m('gloss', 0x3a3a38).bar([0, .8, 0], [on ? 1 : -1, 2.1, 0], .5); k.pop(); };
  const knob = (x, z, c) => { k.m('gloss', 0x26262a).cyl(.8, .8, .4, x, y, z, 10); k.m('gloss', c).cyl(.55, .5, .6, x, y + .4, z, 10); }, lab = (x, z, t) => { k.push(x, y + .05, z, PI / 2); k.tilt(-PI / 2); k.text(t, 2.4, .9, 0, 0, 0, { bg: '#f6f4ec', fg: '#222' }); k.pop(); };
  for (let i = 0; i < 5; i++) strip(94 + i * 5.4, 52 + i * 3, 62 - i * 6, PI / 2); for (const [z, n] of [[-14, 5], [4, 4], [92, 6], [108, 6], [124, 5]]) for (let i = 0; i < n; i++) { const x = 80 + i * 4.6 + R() * 1.5; strip(x, z + i * 1.4, 9, PI / 2 + (R() < .5 ? .4 : -.4)); lever(x, z + i * 1.4, PI / 2 + (R() < .5 ? .4 : -.4), R() < .5); }
  for (let i = 0; i < 9; i++) { lever(94 + (i % 5) * 5.4, 28 + i * 6, PI / 2, i % 2); } const labs = ['BR 01', 'BR 23', 'BR 38', 'BR 50', 'BR 57', 'BR 64', 'BR 66', 'BR 74', 'BR 78', 'BR 86', 'BR 91', 'BR 95', 'V 100', 'V 212', 'VT 75', 'VT 98'];
  for (let i = 0; i < 16; i++) { const x = 75, z = -24 + i * 8; lab(x - 2.6, z, labs[i]); knob(x, z, i % 5 === 2 ? 0xc8281e : 0x3a3a3e); } for (let i = 0; i < 14; i++) knob(80 + R() * 24, 78 + R() * 30, i % 3 ? 0x2c2c30 : 0xc8281e);
  k.m('gloss', 0xe9b91c).box(4, 1.6, 27, 122, y, 26); k.m('plain', 0x222222); for (let i = 0; i < 26; i++) k.box(i % 5 ? 1 : 2, .1, .12, 123.2, y + 1.6, 13.6 + i); k.m('ply', 0x7a4424).bar([121, y + .6, 48], [120, y + .6, 64], 2, .8); k.m('plain', 0xd8c49a).bar([120, y + .6, 64], [119.6, y + .6, 70], 2.6, 1); for (let i = 0; i < 5; i++) k.m('plain', 0xa8341f).box(.7, .7, 7, 114 + i, y, 40 + i * .6);
  // transformer, controllers, black box
  k.push(114, y, 84, PI / 2); k.m('gloss', 0xe4e0d4).box(17, 7, 13); k.m('plain', 0xb9b5a8).box(14, .2, 10, 0, 7, 0); k.m('gloss', 0x1c1c1e).cyl(3, 2.6, 2.4, 1, 7.2, 1, 18); k.m('plain', 0xc8281e).box(3, .3, 1.4, -5, 7.1, -3.4); k.pop();
  for (const [x, z, c, a] of [[116, 97, 0xc8201c, 0], [116, 106.5, 0xc8201c, 0], [116, 116, 0x6c6e72, 0]]) { k.push(x, y, z, a - PI / 2); controller(k, c); k.m('gloss', 0xd8281e).cyl(1.5, 1.3, .8, 0, 2.4, -2.2, 14); k.pop(); } k.m('gloss', 0x1e1f22).box(13, 5, 11, 100, y, 115);
  k.m('plain', 0x1d1d20); for (let i = 0; i < 5; i++) { let p = [106 - i * 5, y + 1, 90]; for (let s = 1; s < 9; s++) { const q = [p[0] - 2 - R() * 3, Math.max(FL + 1, y - s * s * 1.6), 146 + Math.sin(s + i) * 4]; k.bar(p, q, .5); p = q; } }
  // tray below Langenburg
  k.m('ply', 0xd29a60).box(74, 2, 27, 87, -1, 136.6); k.m('ply', 0x9a6a3a).poly([[50, -1.1, 123], [124, -1.1, 123], [124, -1.1, 150], [50, -1.1, 150]]); k.m('ply', 0xc8925a).box(76, 7, 1.6, 87, -2, 122.6).box(1.6, 7, 28, 49.6, -2, 136.6).box(76, 13, 1.4, 87, -2, 149.6); const y2 = 1; const str2 = (x, z, L, a) => { k.push(x, y2, z, a); k.m('plain', W).box(L, .12, .9); k.m('plain', G).box(2.4, .7, 1, 0, .1, 0); k.m('gloss', 0x35352f).bar([0, .8, 0], [.9, 2, 0], .45); k.pop(); };
  for (let i = 0; i < 9; i++) str2(56 + i * 5.6 + R() * 2, 130 + R() * 13, 7, (R() - .5) * .9); k.m('gloss', 0xc8b088); for (const o of [-.8, .8]) k.box(30, .3, .12, 104, y2 + .4, 144 + o); k.m('plain', 0x2a221c); for (let i = 0; i < 38; i++) k.box(.4, .3, 2.9, 90 + i * .78, y2 + .1, 144); for (let i = 0; i < 8; i++) { k.m('gloss', i % 3 ? 0x2c2c30 : 0xc8281e).cyl(.7, .6, .9, 58 + i * 5, y2, 126, 10); }
}
export { lampAt };
