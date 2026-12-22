// Parametric H0 buildings. Local origin at ground level, front faces +z, ridge runs along x.
const PI = Math.PI;
export function face(k, side, w, d, fn) {
  const [x, z, r] = { f: [0, d / 2, 0], b: [0, -d / 2, PI], r: [w / 2, 0, PI / 2], l: [-w / 2, 0, -PI / 2] }[side];
  k.push(x, 0, z, r); fn(k); k.pop();
}
export function win(k, x, y, w = 1.1, h = 1.5, o = {}) {
  const fr = o.frame ?? 0xf0ece0, j = k.j; k.j = .02;
  k.m('plain', fr).box(w + .28, h + .28, .1, x, y - .14, .05);
  k.m('win', o.glass ?? 0x39424a); k.poly([[x - w / 2, y, .115], [x + w / 2, y, .115], [x + w / 2, y + h, .115], [x - w / 2, y + h, .115]]);
  k.m('plain', fr); k.box(.09, h, .05, x, y, .125); k.box(w, .08, .05, x, y + h * .62, .125);
  if (o.sill !== 0) k.m('plain', o.sillc ?? 0xb8ae9c).box(w + .4, .14, .3, x, y - .24, .12);
  if (o.shut) { k.m('plank', o.shut); for (const s of [-1, 1]) k.box(w * .5, h + .1, .1, x + s * (w * .75 + .18), y - .05, .08); }
  if (o.lintel) k.m('plain', o.lintel).box(w + .5, .35, .14, x, y + h + .1, .06);
  k.j = j;
}
export function door(k, x, w = 1.2, h = 2.4, col = 0x5a3c26, o = {}) {
  k.m('plain', o.frame ?? 0xd9d2c0).box(w + .35, h + .2, .1, x, 0, .05); k.m('plank', col).box(w, h, .1, x, 0, .09);
  if (o.glass) { k.m('win', 0x39424a); k.poly([[x - w * .36, h * .55, .15], [x + w * .36, h * .55, .15], [x + w * .36, h * .92, .15], [x - w * .36, h * .92, .15]]); }
}
export function timber(k, w, y0, y1, n, col = 0x4a3020, o = {}) {
  const t = o.t ?? .28, z = .07; k.m('plain', col);
  k.box(w, t, .16, 0, y0, z); k.box(w, t, .16, 0, y1 - t, z); if (o.mid) k.box(w, t * .8, .16, 0, (y0 + y1) / 2, z);
  for (let i = 0; i <= n; i++) k.box(t, y1 - y0, .17, -w / 2 + t / 2 + (w - t) * i / n, y0, z);
  const b = w / n; for (const [i, s] of o.diag ?? [[0, 1], [n - 1, -1]]) { const x = -w / 2 + b * i; k.bar([x + (s > 0 ? .1 : b - .1), y0 + .1, z], [x + (s > 0 ? b - .1 : .1), y1 - .1, z], t * .85, .16); }
}
// Gable triangle on the current face plane.
export function gableTri(k, w, y, rh) { k.poly([[-w / 2, y, 0], [w / 2, y, 0], [0, y + rh, 0]]); }
export function roof(k, w, d, y, rh, ov = .8, mat = 'tile', col = 0x8a4636, o = {}) {
  const hw = w / 2 + (o.ox ?? ov), hd = d / 2, sl = rh / hd, e = hd + ov, ye = y - ov * sl, yt = y + rh, t = .35, hip = o.hip || 0, hh = o.half ? rh * o.half : rh; // hip: ridge shortening
  k.m(mat, col); const rx = hw - hip;
  if (!hip) {
    k.poly([[-hw, ye, e], [hw, ye, e], [hw, yt, 0], [-hw, yt, 0]]); k.poly([[hw, ye, -e], [-hw, ye, -e], [-hw, yt, 0], [hw, yt, 0]]);
  } else {
    const yh = yt - hh, zh = hd * hh / rh; // height where the hip starts
    if (o.half) { k.poly([[-hw, ye, e], [hw, ye, e], [hw, yh, zh], [rx, yt, 0], [-rx, yt, 0], [-hw, yh, zh]]); k.poly([[hw, ye, -e], [-hw, ye, -e], [-hw, yh, -zh], [-rx, yt, 0], [rx, yt, 0], [hw, yh, -zh]]); k.poly([[hw, yh, zh], [hw, yh, -zh], [rx, yt, 0]]); k.poly([[-hw, yh, -zh], [-hw, yh, zh], [-rx, yt, 0]]); }
    else { k.poly([[-hw, ye, e], [hw, ye, e], [rx, yt, 0], [-rx, yt, 0]]); k.poly([[hw, ye, -e], [-hw, ye, -e], [-rx, yt, 0], [rx, yt, 0]]); k.poly([[hw, ye, e], [hw, ye, -e], [rx, yt, 0]]); k.poly([[-hw, ye, -e], [-hw, ye, e], [-rx, yt, 0]]); }
  }
  // underside and verge boards
  k.m('plain', o.trim ?? 0x6b4c36); if (hip) k.poly([[-hw, ye - .05, -e], [hw, ye - .05, -e], [hw, ye - .05, e], [-hw, ye - .05, e]]); else k.poly([[hw, ye - .05, e], [-hw, ye - .05, e], [-hw, yt - .3, 0], [hw, yt - .3, 0]]).poly([[-hw, ye - .05, -e], [hw, ye - .05, -e], [hw, yt - .3, 0], [-hw, yt - .3, 0]]);
  if (!hip) for (const x of [-hw, hw]) for (const s of [1, -1]) k.bar([x, ye - .1, s * e], [x, yt - .15, 0], .14, t);
  k.box(hw * 2, .28, .12, 0, ye - .2, e); k.box(hw * 2, .28, .12, 0, ye - .2, -e);
  if (!o.noridge) k.m('plain', o.ridge ?? col).box(rx * 2, .22, .5, 0, yt - .1, 0);
}
export function chimney(k, x, z, y, h = 2.4, col = 0x8a4b38) { k.m('brick', col).box(1, h, 1, x, y, z); k.m('plain', 0x8f8a80).box(1.25, .22, 1.25, x, y + h, z); k.m('plain', 0x4a3a30).cyl(.22, .2, .5, x - .22, y + h + .2, z, 6).cyl(.22, .2, .5, x + .22, y + h + .2, z, 6); }
export function dormer(k, x, z, y, w = 1.6, h = 1.2, mat = 'slate', col = 0x6a6e74) { k.push(x, y, z); k.m('plaster', 0xcfc6b4).box(w, h, 2.4, 0, 0, -1.2); win(k, 0, .25, w * .55, h * .6, { sill: 0 }); const e = w / 2 + .2; k.m(mat, col); k.poly([[e, h - .1, .3], [e, h - .1, -2.8], [0, h + w * .5, -2.8], [0, h + w * .5, .3]]); k.poly([[-e, h - .1, -2.8], [-e, h - .1, .3], [0, h + w * .5, .3], [0, h + w * .5, -2.8]]); k.m('plaster', 0xcfc6b4).poly([[-w / 2, h, .01], [w / 2, h, .01], [0, h + w * .5, .01]]); k.pop(); }
// General house. floors: [{h, wall:[mat,col], timber:n}]; openings per side per floor.
export function house(k, o) {
  const { w, d, rh } = o, rf = o.roof || ['tile', 0x9a4a3c]; let y = 0;
  k.m('stone', o.plinth ?? 0xb5a88e).box(w + .3, 4.9, d + .3, 0, -4.2, 0);
  y = .7; const base = y;
  for (const f of o.floors) {
    const ex = f.out || 0, W = w + ex, D = d + ex; k.m(...f.wall).box(W, f.h, D, 0, y, 0, 'tb');
    if (ex) k.m('plain', 0x4a3020).box(W, .3, D, 0, y - .05, 0);
    for (const s of 'fbrl') face(k, s, W, D, () => {
      const L = s === 'f' || s === 'b' ? W : D;
      if (f.timber) timber(k, L, y, y + f.h, Math.max(2, Math.round(L / (f.bay || 2.6))), f.tcol, f.topt);
      const list = f[s]; if (list) for (const [x, kind, a] of list) { if (kind === 'd') { k.push(0, y - (y > 1 ? 0 : .5), 0); door(k, x, ...(a || [])); k.pop(); } else win(k, x, y + (f.sy ?? f.h * .32), f.ww ?? 1.1, f.wh ?? f.h * .44, { shut: f.shut, frame: f.frame, lintel: f.lintel }); }
      else if (list === undefined && f.auto !== 0) { const n = Math.max(1, Math.floor(L / (f.sp || 3.4))); for (let i = 0; i < n; i++) win(k, (i - (n - 1) / 2) * L / n, y + (f.sy ?? f.h * .32), f.ww ?? 1.1, f.wh ?? f.h * .44, { shut: f.shut, frame: f.frame, lintel: f.lintel }); }
    });
    y += f.h;
  }
  const ex = o.floors[o.floors.length - 1].out || 0, W = w + ex, D = d + ex, g = o.gable || o.floors[o.floors.length - 1].wall, cut = o.half ? 1 - o.half : 1;
  if (!o.hip || o.half) for (const s of 'rl') face(k, s, W, D, () => {
    k.m(...g); if (o.half) k.poly([[-D / 2, y, 0], [D / 2, y, 0], [D / 2 * (1 - cut), y + rh * cut, 0], [-D / 2 * (1 - cut), y + rh * cut, 0]]); else gableTri(k, D, y, rh);
    if (o.gt) { k.m('plain', 0x4a3020); k.box(D * .52, .26, .16, 0, y + rh * .45, .07); for (const x of [-.2, 0, .2]) k.box(.26, rh * (x ? .45 : .9), .16, x * D, y, .07); for (const q of [-1, 1]) k.bar([q * D * .42, y + .1, .07], [q * D * .22, y + rh * .5, .07], .24, .16); }
    if (rh > 3) win(k, 0, y + rh * .2, 1, Math.min(1.3, rh * .24));
  });
  roof(k, W, D, y, rh, o.ov ?? .9, rf[0], rf[1], { hip: o.hip, half: o.half, ox: o.ox, trim: o.trim, ridge: o.ridge });
  for (const c of o.chim || []) chimney(k, c[0], c[1], y + rh * (1 - Math.abs(c[1]) / (D / 2)) - .6, c[2] ?? 2.2, c[3]);
  for (const c of o.dorm || []) { const z = c[1]; k.push(0, 0, 0, z < 0 ? PI : 0); dormer(k, c[0], Math.abs(z), y + rh * (1 - Math.abs(z) / (D / 2)) - .1, c[2], c[3], rf[0], rf[1]); k.pop(); }
  return y;
}
export function shed(k, w, d, h, rh, wall = 0x8a6a45, rf = ['slate', 0x6d6a68], o = {}) { // open or closed timber shed
  k.m('stone', 0xa9a092).box(w, 3.2, d, 0, -3, 0);
  if (o.open) { k.m('plain', wall); for (let i = 0; i <= (o.posts || 3); i++) for (const z of [-1, 1]) k.box(.35, h, .35, (i / (o.posts || 3) - .5) * (w - .4), .2, z * (d / 2 - .2)); if (o.back) k.m('plank', wall).box(w, h, .2, 0, .2, -d / 2 + .1); }
  else { k.m('plank', wall).box(w, h, d, 0, .2, 0, 'tb'); if (o.doors) face(k, 'f', w, d, () => { for (const x of o.doors) door(k, x, o.dw || 2, h * .85, o.dc || 0x5d4228, { frame: 0x5d4a35 }); }); if (o.win) face(k, o.wside || 'f', w, d, () => { for (const x of o.win) win(k, x, h * .4, .9, h * .3); }); for (const s of 'rl') face(k, s, w, d, () => { k.m('plank', wall); if (!o.mono) gableTri(k, d, h + .2, rh); }); }
  if (o.mono) { const e = .6; k.m(...rf); k.poly([[-w / 2 - e, h + .2, d / 2 + e], [w / 2 + e, h + .2, d / 2 + e], [w / 2 + e, h + .2 + rh, -d / 2 - e], [-w / 2 - e, h + .2 + rh, -d / 2 - e]]); k.m('plain', 0x5b4838); k.poly([[w / 2 + e, h, d / 2 + e], [-w / 2 - e, h, d / 2 + e], [-w / 2 - e, h + rh, -d / 2 - e], [w / 2 + e, h + rh, -d / 2 - e]]); k.box(w + e * 2, .25, .1, 0, h, d / 2 + e); if (!o.open) { for (const x of [-1, 1]) k.m('plank', wall).poly(x > 0 ? [[w / 2, h, d / 2], [w / 2, h, -d / 2], [w / 2, h + rh, -d / 2]] : [[-w / 2, h, -d / 2], [-w / 2, h, d / 2], [-w / 2, h + rh, -d / 2]]); k.poly([[w / 2, h, -d / 2], [-w / 2, h, -d / 2], [-w / 2, h + rh, -d / 2], [w / 2, h + rh, -d / 2]]); } }
  else roof(k, w, d, h + .2, rh, .6, rf[0], rf[1]);
}
export function church(k) {
  k.m('stone', 0xc9bda2).box(17.5, 6, 11, 0, -5.4, 0);
  const W = ['plaster', 0xf3efe3], q = 0xa5684a;
  k.m(...W).box(12, 6.5, 8, 1.5, .5, 0, 'tb'); roof(k, 12, 8, 7, 5.4, .7, 'tile', 0x9c4a40);
  for (const s of 'fb') { k.push(1.5, 0, 0); face(k, s, 12, 8, () => { for (const x of [-3.6, 0, 3.6]) { win(k, x, 2.4, 1, 2.8, { frame: q }); k.m('plaster', 0xe5dfce).box(.7, 5.6, .7, x + 1.8, .5, .2); } }); k.pop(); }
  k.push(7.5, 0, 0); face(k, 'r', 0, 8, () => { k.m(...W); gableTri(k, 8, 7, 5.4); }); k.pop();
  // apse
  k.m(...W).lathe([[3, .5], [3, 5.6]], 8, 8.3, 0, 0); k.m('tile', 0xa04a3e).lathe([[3.5, 5.5], [0, 9.4]], 8, 8.3, 0, 0); k.push(8.3, 0, 0); for (const a of [.4, 1.57, 2.74]) { k.push(0, 0, 0, a); k.push(0, 0, 2.9); win(k, 0, 2, .7, 2.2, { frame: q }); k.pop(); k.pop(); } k.pop();
  // tower
  k.push(-6, 0, 0); k.m(...W).box(5.4, 14, 5.4, 0, .3, 0);
  k.m('plain', q); for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = .4; y < 14; y += 1.5) k.box(y % 3 < 1.5 ? .95 : .65, .75, y % 3 < 1.5 ? .65 : .95, x * 2.42, y, z * 2.42);
  for (const s of 'fbrl') face(k, s, 5.4, 5.4, () => { win(k, 0, 6.2, .7, 1.8, { frame: q }); if (s !== 'r') win(k, 0, 10.4, .7, 1.4, { frame: q }); });
  k.m('plaster', 0xe9dcc0).box(6, 4.6, 6, 0, 14.2, 0); for (const s of 'fbrl') face(k, s, 6, 6, () => { timber(k, 6, 14.2, 18.8, 4, 0x6b4630, { diag: [[0, -1], [3, 1]] }); k.m('black', 0x241a14); for (const x of [-.75, .75]) k.poly([[x - .5, 16, .17], [x + .5, 16, .17], [x + .5, 17.8, .17], [x - .5, 17.8, .17]]); });
  face(k, 'l', 6, 6, () => clock(k)); face(k, 'f', 6, 6, () => clock(k)); face(k, 'b', 6, 6, () => clock(k));
  k.m('tile', 0xb23c30).lathe([[4.4, 18.6], [2.7, 20.6], [1.4, 26], [0, 34]], 8); k.m('plain', 0xd9b24a).box(.12, 2, .12, 0, 33.6, 0).box(.9, .12, .12, 0, 34.8, 0);
  face(k, 'l', 5.4, 5.4, () => door(k, 0, 1.5, 3, 0x6b4028)); k.pop();
}
function clock(k) { k.m('plain', 0x2f5fa0); const p = []; for (let i = 0; i < 12; i++) p.push([Math.cos(i * PI / 6) * .95, 14.9 + Math.sin(i * PI / 6) * .95, .2]); k.poly(p); k.m('plain', 0xf5e9c0); k.bar([0, 14.9, .24], [0, 15.6, .24], .1); k.bar([0, 14.9, .24], [.45, 14.7, .24], .12); }

export function roundhouse(k, cx, cz, a0, n, step, r0 = 44, r1 = 74) {
  const P = (r, a, y) => [cx + Math.sin(a) * r, y, cz - Math.cos(a) * r], hi = 11.5, hr = 17, ho = 9.5, rr = r0 + 10, W = ['brick', 0x9a3f2c], S = ['slate', 0x4a4a4c];
  for (let i = 0; i < n; i++) {
    const a = a0 + i * step, b = a + step, m = (a + b) / 2, g = .035;
    // portal piers, lintel, dark stall
    k.m(...W); k.poly([P(r0, b, 8.6), P(r0, a, 8.6), P(r0, a, hi), P(r0, b, hi)]); k.poly([P(r0, a + g, 0), P(r0, a, 0), P(r0, a, 8.6), P(r0, a + g, 8.6)]); k.poly([P(r0, b, 0), P(r0, b - g, 0), P(r0, b - g, 8.6), P(r0, b, 8.6)]);
    k.m('black', 0x0b0a09).poly([P(r0 + 9, b, 0), P(r0 + 9, a, 0), P(r0 + 9, a, 9), P(r0 + 9, b, 9)]);
    k.m('plank', 0x4c3626); for (const [q, s] of [[a + g, -1], [b - g, 1]]) { const p = P(r0, q, 0), t = P(r0 - 5, q + s * .035, 0); k.poly([p, t, [t[0], 8.4, t[2]], [p[0], 8.4, p[2]]], null, true); }
    k.m(...W).poly([P(r1, a, 0), P(r1, b, 0), P(r1, b, ho), P(r1, a, ho)]);
    k.m(...S).poly([P(r0 - 1.4, b, hi - .5), P(r0 - 1.4, a, hi - .5), P(rr, a, hr), P(rr, b, hr)]); k.poly([P(r1 + 1, a, ho - .4), P(r1 + 1, b, ho - .4), P(rr, b, hr), P(rr, a, hr)]);
    k.m('plain', 0x55504a).poly([P(r0 - 1.4, a, hi - .6), P(r0 - 1.4, b, hi - .6), P(rr, b, hr - .3), P(rr, a, hr - .3)]);
    for (const [r, y] of [[r0 + 5, 14.4], [rr + 8, 13.8]]) { const p = P(r, m, y); k.push(p[0], y, p[2], -m); k.m('plain', 0x3c3c3e).box(2, 2.2, 2, 0, -1, 0); k.m('slate', 0x505052).box(3.4, .3, 3, 0, 1.6, 0); k.pop(); }
    k.push(...P(r1, m, 0), PI - m); for (const x of [-3, 3]) win(k, x, 3, 2, 3.6, { frame: 0xd8cfc0 }); k.pop();
  }
  for (const [a, s] of [[a0, 0], [a0 + n * step, 1]]) {
    k.m(...W); const q = [P(r0, a, 0), P(r1, a, 0), P(r1, a, ho), P(rr, a, hr - .1), P(r0, a, hi)]; k.poly(s ? q : q.slice().reverse());
    k.push(...P((r0 + r1) / 2, a, 0), s ? PI / 2 - a : -PI / 2 - a); for (const x of [-9, -3, 3, 9]) win(k, x, 3.2, 2, 4, { frame: 0xe0d6c4 }); k.m('plain', 0xd8c9a8).text('Bw', 3.4, 1.5, 0, 9.4, .06, { bg: '#efe7d2' }); k.pop();
  }
}
export function lattice(k, x, y, z, h, col = 0x33513f, w = .7) { k.push(x, y, z); k.m('plain', col); for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar([a * w / 2, 0, b * w / 2], [a * w * .16, h, b * w * .16], .09); const n = Math.round(h / 1.5); for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, p = w / 2 * (1 - t * .68), q = w / 2 * (1 - u * .68); k.bar([-p, t * h, p], [q, u * h, q], .06); k.bar([p, t * h, -p], [-q, u * h, -q], .06); k.bar([p, t * h, p], [q, u * h, -q], .06); k.bar([-p, t * h, -p], [-q, u * h, q], .06); } k.pop(); }
export const lampPts = [];
export function lampAt(k, x, y, z, r = 1) { k.m('lamp', 0xfff2d8).lathe([[0, -.35], [.35, -.1], [.3, .15], [0, .2]], 6, x, y, z); lampPts.push([x, y, z, r]); }
export function yardLamp(k, x, y, z, h = 14) { lattice(k, x, y, z, h, 0x33513f, .8); k.m('plain', 0x33513f).bar([x, y + h, z], [x + 1.6, y + h + .5, z], .1); k.lathe([[.12, .5], [.6, 0]], 8, x + 1.7, y + h, z); lampAt(k, x + 1.7, y + h - .1, z, 1.6); }
export function lamp(k, x, y, z, h = 6, col = 0x2f3a34) { k.m('plain', col).cyl(.2, .08, h, x, y, z, 6).cyl(.3, .25, .8, x, y, z, 6).lathe([[.55, h + .1], [.1, h + .55]], 7, x, y, z); lampAt(k, x, y + h, z); }
export function woodLamp(k, x, y, z, h = 9, ry = 0) { k.push(x, y, z, ry); k.m('plain', 0x5a4128).cyl(.22, .15, h, 0, 0, 0, 6); k.m('plain', 0x333333).bar([0, h * .93, 0], [1.6, h * .98, 0], .08).lathe([[.5, h * .93], [.1, h * .99]], 7, 1.6, 0, 0); k.pop(); const c = Math.cos(ry), s = Math.sin(ry); lampAt(k, x + 1.6 * c, y + h * .92, z - 1.6 * s); }
export function pole(k, x, y, z, h = 11, ry = 0) { k.push(x, y - .5, z, ry); k.m('plain', 0x5b432c).cyl(.24, .15, h, 0, 0, 0, 6); for (const q of [.86, .94]) { k.m('plain', 0x4d3925).box(2.4, .16, .16, 0, h * q, 0); k.m('plain', 0xe9ece6); for (const a of [-1.05, -.4, .4, 1.05]) k.box(.13, .28, .13, a, h * q + .16, 0); } k.pop(); }
export function semaphore(k, x, y, z, ry, h = 9) { k.push(x, y, z, ry); k.m('plain', 0xd8d4c8); k.bar([0, 0, 0], [0, h, 0], .3); k.m('plain', 0x5c5c58).box(1, .5, 1); lattice(k, 0, 0, 0, h, 0x74746e, .5); k.pop(); lampAt(k, x, y + h - 1.4, z, .5); }
export function semArm(k) { k.m('plain', 0xf4f1ea).box(2.7, .5, .08, 1.5, -.25, 0); k.m('plain', 0xc02a20).box(2.7, .13, .1, 1.5, .14, 0).box(2.7, .13, .1, 1.5, -.27, 0).box(.13, .5, .1, .15, -.25, 0); k.zcyl(.5, .12, 3, 0, 0, 12); k.m('plain', 0xf4f1ea).zcyl(.34, .16, 3, 0, 0, 12); }
export function fence(k, pts, hf, { h = 1.2, col = 0xf2eee2, step = 1.6, rails = [.4, .9], picket = 0 } = {}) {
  k.m('plain', col); for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (let s = 0; s < n; s++) { const p = t => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; return [x, hf(x, z), z]; }, q = p(s / n), e = p((s + 1) / n); k.box(.14, h, .14, q[0], q[1], q[2]); for (const r of rails) k.bar([q[0], q[1] + h * r, q[2]], [e[0], e[1] + h * r, e[2]], .07, .1); if (picket) for (let c = 1; c < picket; c++) { const t = c / picket; k.box(.1, h * .95, .05, q[0] + (e[0] - q[0]) * t, q[1] + (e[1] - q[1]) * t, q[2] + (e[2] - q[2]) * t); } } }
}
// Upright wall following pts [[x,z],...] with bottom/top height functions; faces to the right of travel.
export function wall(k, pts, bot, top, { mat = 'stone', col = 0xcfc3a6, th = .8, cap = 0xe0d7c0, both = 0 } = {}) {
  let u = 0; const sc = { stone: 13, ashlar: 9, plaster: 14, brick: 5, rock: 16, plank: 6 }[mat];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 3)), nx = -(b[1] - a[1]) / L * th, nz = (b[0] - a[0]) / L * th;
    for (let s = 0; s < n; s++) {
      const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = P(s / n), q = P((s + 1) / n), b0 = bot(...p), b1 = bot(...q), t0 = top(...p), t1 = top(...q), w = L / n;
      k.m(mat, col).poly([[p[0], b0, p[1]], [q[0], b1, q[1]], [q[0], t1, q[1]], [p[0], t0, p[1]]], [[u / sc, b0 / sc], [(u + w) / sc, b1 / sc], [(u + w) / sc, t1 / sc], [u / sc, t0 / sc]]);
      if (both) k.poly([[q[0] - nx, b1, q[1] - nz], [p[0] - nx, b0, p[1] - nz], [p[0] - nx, t0, p[1] - nz], [q[0] - nx, t1, q[1] - nz]], [[u / sc, b1 / sc], [(u + w) / sc, b0 / sc], [(u + w) / sc, t0 / sc], [u / sc, t1 / sc]]);
      k.m('ashlar', cap).poly([[p[0] + nx * .2, t0, p[1] + nz * .2], [q[0] + nx * .2, t1, q[1] + nz * .2], [q[0] - nx * 1.2, t1, q[1] - nz * 1.2], [p[0] - nx * 1.2, t0, p[1] - nz * 1.2]]); k.poly([[p[0] + nx * .2, t0 - .4, p[1] + nz * .2], [q[0] + nx * .2, t1 - .4, q[1] + nz * .2], [q[0] + nx * .2, t1, q[1] + nz * .2], [p[0] + nx * .2, t0, p[1] + nz * .2]]); u += w;
    }
  }
}
// Portal plate facing +z with an arched (or square) dark opening of half width hw.
export function portal(k, { w = 14, h = 14, hw = 3, oh = 7.6, mat = 'stone', col = 0xb8ab92, sq = 0, dark = 1, th = 1.5, cap = 1, ring = 0xd8cfba }) {
  const N = 14, arc = []; const spring = sq ? oh : oh - hw;
  if (sq) arc.push([hw, 0], [hw, oh], [-hw, oh], [-hw, 0]); else { arc.push([hw, 0]); for (let i = 0; i <= N; i++) { const t = PI * i / N; arc.push([Math.cos(t) * hw, spring + Math.sin(t) * hw]); } arc.push([-hw, 0]); }
  k.m(mat, col); k.poly([[hw, -1, 0], [w / 2, -1, 0], [w / 2, h, 0], [hw, h, 0]]); k.poly([[-w / 2, -1, 0], [-hw, -1, 0], [-hw, h, 0], [-w / 2, h, 0]]);
  for (let i = 0; i + 1 < arc.length; i++) { const [a, b] = [arc[i], arc[i + 1]]; if (Math.abs(a[0] - b[0]) > 1e-4) k.m(mat, col).poly([[b[0], b[1], 0], [a[0], a[1], 0], [a[0], h, 0], [b[0], h, 0]]); k.m(mat, 0x6d655a).poly([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -th * 2.2], [a[0], a[1], -th * 2.2]].reverse()); if (!sq && ring) { const e = 1.16, f = p => [p[0] * e, spring + (p[1] - spring) * (p[1] > spring + .01 ? e : 1)]; const c = f(a), d = f(b); k.m('ashlar', ring).poly([[a[0], a[1], .15], [c[0], c[1], .15], [d[0], d[1], .15], [b[0], b[1], .15]]); } }
  if (dark) k.m('black', 0x060505).poly([[-hw, -.5, -th * 2.1], [hw, -.5, -th * 2.1], [hw, oh, -th * 2.1], [-hw, oh, -th * 2.1]]);
  if (cap) k.m('ashlar', ring || col).box(w + .8, 1, th * 1.4, 0, h, -.3);
}
export function person(k, x, y, z, ry = 0, top = 0x3a4a6a, leg = 0x2f2c2a, o = {}) { k.push(x, y, z, ry); k.m('plain', leg).box(.24, .95, .2, 0, 0, 0); k.m('plain', top).box(.42, .7, .24, 0, .9, 0); k.box(.12, .62, .16, -.27, .95, .04).box(.12, .62, .16, .27, .95, .04); k.m('plain', 0xd9a988).box(.2, .26, .2, 0, 1.62, 0); k.m('plain', o.hat ?? 0x3a2a20).box(.24, .1, .24, 0, 1.85, 0); k.pop(); }
export function animal(k, x, y, z, ry, col = 0x8a5a34, s = 1, o = {}) { k.push(x, y, z, ry, s); k.m('plain', col).box(.62, .7, 1.7, 0, .75, 0); k.box(.34, .5, .6, 0, 1.15 + (o.neck || 0), 1.05); if (o.neck) k.box(.26, o.neck + .4, .3, 0, 1.2, .85); if (o.patch) k.m('plain', o.patch).box(.64, .4, .7, 0, 1.06, -.2); k.m('plain', o.leg ?? col); for (const a of [-.2, .2]) for (const b of [-.65, .65]) k.box(.15, .8, .15, a, 0, b); k.pop(); }
export function parasol(k, x, y, z, c = 0xc8442e, c2 = 0xf0e6d0) { k.m('plain', 0xe8e4da).cyl(.06, .06, 2.4, x, y, z, 5); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI, b = (i + 1) / 8 * 2 * PI; k.m('plain', i % 2 ? c : c2).poly([[x + Math.cos(b) * 1.5, y + 2, z + Math.sin(b) * 1.5], [x + Math.cos(a) * 1.5, y + 2, z + Math.sin(a) * 1.5], [x, y + 2.7, z]], null, true); } k.m('plain', 0xe9e5d8).cyl(.6, .6, .1, x, y + .85, z, 8); }
