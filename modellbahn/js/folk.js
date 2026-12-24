// The villagers: each has a home and a daily plan, walks there on real paths, takes the train and comes back.
// Paths: one cost map of the walkable ground, and per destination a field of directions leading to it from everywhere.
import { clamp, lerp, rng } from './util.js';
import { occupied } from './terrain.js';
import { buildNature } from './nature.js';
import { ROADS, TOWNS, LAKE, FAIR, PITCH, HOMES, POSTS, CHURCH, JETTY, BROOK, lakeR, roadY, inLayout, inField } from './world.js';

const C = 1.5, X0 = -170, Z0 = -386, NX = 290, NZ = 522, N = NX * NZ, hyp = Math.hypot, PI = Math.PI, R = rng(808), pick = a => a[(R() * a.length) | 0];
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1];
const cell = (x, z) => clamp(Math.round((x - X0) / C), 1, NX - 2) + clamp(Math.round((z - Z0) / C), 1, NZ - 2) * NX, cx = i => X0 + (i % NX) * C, cz = i => Z0 + ((i / NX) | 0) * C;
const turn = (a, b, k) => a + (((b - a) % (2 * PI) + 3 * PI) % (2 * PI) - PI) * k;
export const HOUR = 72; // seconds of running time for one hour of the day

const NAMES = [['Jakob', 'Paul', 'Emil', 'Karl', 'Otto', 'Hans', 'Fritz', 'Georg', 'Anton', 'Ludwig', 'Max', 'Rudi', 'Erich', 'Willi'], ['Anna', 'Maria', 'Greta', 'Klara', 'Rosa', 'Elsa', 'Lina', 'Frieda', 'Ida', 'Hanna', 'Luise', 'Berta', 'Emma', 'Lotte']];
const FAMILY = ['Keller', 'Baumann', 'Vogt', 'Sommer', 'Lang', 'Winkler', 'Haas', 'Brandt', 'Schuster', 'Engel', 'Roth', 'Seidel', 'Maier', 'Kraus', 'Busch', 'Hahn', 'Lorenz', 'Pfeiffer', 'Graf', 'Dietrich', 'Ziegler', 'Arnold', 'Horn', 'Sauer', 'Beck', 'Kuhn'];
export const nameOf = (w, n) => { const L = NAMES[w ? 1 : 0]; return L[n % L.length] + ' ' + FAMILY[(n * 7 + 3) % FAMILY.length]; };

export class Folk {
  constructor(life, low) { this.life = life; this.low = low; this.all = []; this.doors = []; this.ground(); this.places(); this.settlers(); this.settle(life.hour); }

  // ---------------------------------------------------------------- where one can walk, and how gladly
  ground() {
    const c = this.c = new Float32Array(N), y = this.y = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = cx(i), z = cz(i); y[i] = roadY(x, z); if (inLayout(x, z)) { const o = occupied(x, z); c[i] = o & 13 ? 0 : o & 2 ? 1.1 : 2.6; } else c[i] = Math.abs(x - LAKE.x) < 80 && Math.abs(z - LAKE.z) < 95 && lakeR(x, z) < 1.07 ? 0 : inField(x, z) ? 5 : 2.4; }
    const disc = (x, z, r, f) => { const n = Math.ceil(r / C) + 1, i0 = Math.round((x - X0) / C), j0 = Math.round((z - Z0) / C); for (let j = j0 - n; j <= j0 + n; j++) for (let i = i0 - n; i <= i0 + n; i++) if (i >= 0 && j >= 0 && i < NX && j < NZ && hyp(X0 + i * C - x, Z0 + j * C - z) <= r) { const k = i + j * NX; c[k] = f(c[k]); } };
    const line = (L, r, f) => { for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]], n = Math.ceil(hyp(b[0] - a[0], b[1] - a[1])); if (Math.abs(a[0]) > 420 || Math.abs(a[1]) > 420) continue; for (let k = 0; k <= n; k++) disc(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), r, f); } };
    for (const n of buildNature.bushes) disc(n[0], n[1], n[2], v => v ? Math.max(v, 6) : 0);
    line(BROOK, 3.2, () => 0);
    const P = ROADS.filter(q => q.p.some(p => p[0] > X0 && p[0] < X0 + NX * C && p[1] > Z0 && p[1] < Z0 + NZ * C)), out = L => L.filter(p => !inLayout(p[0], p[1]));
    for (const q of P) line(out(q.p), q.w / 2 + 3.4, v => v ? 1 : 0); for (const q of P) line(out(q.p), q.kind === 'asphalt' ? q.w / 2 + .5 : q.w / 2, () => q.kind === 'asphalt' ? 3.6 : 1.05);
    const box = (x, z, a, w, d, f) => { const s = Math.sin(a), q = Math.cos(a), r = hyp(w, d) / 2 + C; for (let j = -r; j <= r; j += C * .5) for (let i = -r; i <= r; i += C * .5) if (Math.abs(i * q - j * s) <= w / 2 && Math.abs(i * s + j * q) <= d / 2) { const k = cell(x + i, z + j); c[k] = f(c[k]); } };
    for (const h of HOMES) box(h.x, h.z, h.a, h.w + 1.6, h.d + 1.6, () => 0); for (const [x, z] of CHURCH) disc(x, z, 9.4, () => 0);
    for (const [x, z, r] of [...buildNature.trunks, ...this.low.filter(t => t[4] === 'tree' || t[4] === 'fir').map(t => [t[0], t[2], t[3] * .05 + .4])]) disc(x, z, Math.max(.8, r + .5), () => 0);
    const [fx, fz] = FAIR; disc(fx - 10, fz - 5, 6.4, () => 0); disc(fx + 5.5, fz - 10.5, 6.4, () => 0); disc(fx + 11, fz - 4.2, 4.6, () => 0); for (const [a, b] of [[-13.4, 5], [-12, 11], [-5, 15.4], [2, 15.6], [12.6, 9]]) disc(fx + a, fz + b, 2.9, () => 0); box(PITCH[0], PITCH[1], 0, 38, 21.4, () => 0);
    for (const [x, z] of POSTS) disc(x, z, 1.2, () => 0);
    line([[113, -150], [111, -160], [112, -174], [121, -178]], .9, () => 0); line([[113, -150], [123, -148.4]], .9, () => 0); for (const [x, z] of TABLES) disc(x, z, .9, () => 0);
    for (const h of HOMES) for (let u = h.d / 2 + .6; u < h.d / 2 + 3.4; u += .7) c[cell(h.x + Math.sin(h.a) * u, h.z + Math.cos(h.a) * u)] = 1.3;
  }
  field(x, z) { // Dijkstra outwards from the goal; every cell keeps the direction of its next step
    const { c, y } = this, D = new Float32Array(N).fill(1e9), dir = new Int8Array(N).fill(-1), H = new Int32Array(N * 3), K = new Float32Array(N * 3); let n = 0;
    const push = (i, k) => { let q = n++; while (q) { const p = (q - 1) >> 1; if (K[p] <= k) break; H[q] = H[p]; K[q] = K[p]; q = p; } H[q] = i; K[q] = k; };
    const s = this.free(x, z); D[s] = 0; dir[s] = 8; push(s, 0);
    while (n) { const i = H[0], d = K[0], li = H[--n], lk = K[n]; if (n) { let q = 0; for (;;) { let m = 2 * q + 1; if (m >= n) break; if (m + 1 < n && K[m + 1] < K[m]) m++; if (K[m] >= lk) break; H[q] = H[m]; K[q] = K[m]; q = m; } H[q] = li; K[q] = lk; } if (d > D[i]) continue; const gx = i % NX, gz = (i / NX) | 0;
      for (let e = 0; e < 8; e++) { const a = gx + DX[e], b = gz + DZ[e]; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; const j = a + b * NX; if (!c[j] || (e & 1) && (!c[gx + b * NX] || !c[a + gz * NX])) continue; const l = e & 1 ? 2.121 : C, g = Math.abs(y[j] - y[i]) / l; if (g > .95) continue; const k = d + l * (c[i] + c[j]) * .5 * (1 + g * g * 9 + g); if (k < D[j]) { D[j] = k; dir[j] = (e + 4) % 8; if (n < N * 3 - 1) push(j, k); } } }
    return { dir, D };
  }
  cell(x, z) { return cell(x, z); }
  free(x, z, ok = i => this.c[i]) { const o = cell(x, z); if (ok(o)) return o; let b = o, m = 1e9; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const k = o + i + j * NX; if (k < 0 || k >= N || !ok(k)) continue; const d = i * i + j * j; if (d < m) { m = d; b = k; } } return b; }
  trace(F, x, z) { const L = []; let i = this.free(x, z, k => F.dir[k] >= 0); for (let n = 0; n < 1500; n++) { L.push(i); const e = F.dir[i]; if (e < 0) return null; if (e === 8) return L; i += DX[e] + DZ[e] * NX; } return null; }

  // ---------------------------------------------------------------- where there is to go
  places() {
    const P = this.P = {}, add = (id, x, z, o = {}) => { P[id] = { id, x, z, slots: [], ...o }; for (const s of P[id].slots) s.used = null; return P[id]; }, near = HOMES.filter(h => h.t === TOWNS[0]);
    const [fx, fz] = FAIR, [px, pz] = PITCH, face = (x, z, a, b) => Math.atan2(a - x, b - z);
    add('fair', fx + 7.6, fz + 14.6, { label: 'the fair', slots: this.life.lanes.flatMap(([x, z]) => [0, 1].map(() => ({ x, z, a: R() * 6, roam: 1 }))) });
    add('pitch', px, pz - 14.5, { label: 'the football match', slots: Array.from({ length: 12 }, (_, i) => ({ x: px - 13.2 + i * 2.4, z: pz - 12.4, a: (R() - .5) * .3 })) });
    add('beach', 66, 52, { label: 'the bathing beach', slots: [[68.4, 47.4], [71.6, 44.6], [68.6, 51.6], [65, 52], [65.6, 41.6], [62.4, 38.6]].map(([x, z]) => ({ x, z, a: face(x, z, LAKE.x, LAKE.z), low: 1 })) });
    JETTY.slice(0, 2).forEach(([x, z, a, L], n) => { const c = Math.cos(a), s = -Math.sin(a), y = LAKE.y + 1.25, at = (u, v) => [x + c * u - s * v, z + s * u + c * v]; add('jetty' + n, x - c * 1.6, z - s * 1.6, { label: 'the jetty', slots: [[L - .25, .3, Math.atan2(c, s)], [L - 3.5, 1, Math.atan2(-s, c)], [L - 6, -1, Math.atan2(s, -c)]].map(([u, v, h]) => { const q = at(u, v), k = v > .5 ? .55 : v < -.5 ? -.55 : 0; return { x: q[0], z: q[1], y: y - .42, a: h, sit: 1, rod: 1, post: [[...at(.4, 0), y], [...at(u - (k ? 0 : .8), k), y]] }; }) }); });
    add('garden', 121, -156, { label: 'the beer garden', slots: TABLES.flatMap(([x, z], t) => [0, 1, 2, 3].map(i => { const h = i * PI / 2 + .5 + t; return { x: x + Math.sin(h) * 1.45, z: z + Math.cos(h) * 1.45, a: h + PI, sit: 1, drink: 1 }; })) });
    add('saw', -14, 163, { label: 'the sawmill', slots: [[-47, 157], [-33, 171], [-24, 176], [-44, 180], [-18, 157], [-36, 185]].map(([x, z]) => { const i = this.free(x, z); return { x: cx(i), z: cz(i), a: R() * 6, work: 1 }; }) });
    near.sort((a, b) => hyp(a.x + 104, a.z - 62) - hyp(b.x + 104, b.z - 62)); this.school = near[2]; this.bakery = near[0]; this.lake = near;
    for (const [id, h, label] of [['school', this.school, 'the school'], ['bakery', this.bakery, 'the bakery']]) add(id, h.x + Math.sin(h.a) * (h.d / 2 + 1.6), h.z + Math.cos(h.a) * (h.d / 2 + 1.6), { label, home: h });
    add('T1', 121.6, -114, { label: 'the main station', st: 1, post: [[124, -111.1, .02], [128.3, -111.1, 1.22], [129.6, -111.1, 1.22]] }); add('U1', 33, 247.8, { label: 'Langenburg station', st: 1, post: [[33, 246.2], [33, 244]] }); add('V1', 13, -194.8, { label: 'Schlechtbach station', st: 1, open: 1 }); add('L1', 31, 162.2, { label: 'the sawmill halt', st: 1, open: 1 });
    for (const p of Object.values(P)) p.F = this.field(p.x, p.z);
  }

  // ---------------------------------------------------------------- who lives here
  settlers() {
    const S = HOMES.filter(h => h.t === TOWNS[1]), north = HOMES.filter(h => h.t === TOWNS[4]), L = this.lake.slice(1).filter(h => h !== this.school); let fam = 0; for (const h of HOMES) h.name = FAMILY[fam++ % FAMILY.length];
    const mk = (homes, role, plan, o = {}) => { const h = homes[(this.all.length * 5 + 1) % homes.length], w = o.w ?? (R() < .5 ? 1 : 0), first = pick(NAMES[w]), j = (R() - .5) * (o.spread ?? .7); const a = { ...this.life.who(), ag: 1, w, s: .95 + R() * .1, v: 2.2 + R() * .5, side: (R() - .5) * 1.1, umb: R() < .75, home: h, role, name: first + ' ' + h.name, plan: plan.map(([t, ...legs]) => ({ t: (t + j + 24) % 24, legs })).sort((x, y) => x.t - y.t), loc: { id: 'home' }, st: 'in', queue: [], x: h.x, z: h.z, y: h.y, ...o }; if (this.trace(this.P[plan.flat().find(q => this.P[q]) || 'T1'].F, ...this.step(h))) this.all.push(a); };
    for (let i = 0; i < 6; i++) mk(L, 'pupil', [[7.15, 'school'], [12.7, 'home'], [14.3, i % 3 === 0 ? 'jetty0' : i % 3 === 1 ? 'pitch' : 'beach'], [17.6, i % 2 ? 'fair' : 'home'], [19.8, 'home']], { s: .66 + R() * .08, kid: 1, v: 2.5, spread: .35 });
    for (let i = 0; i < 5; i++) mk(L, 'works in the city', [[6.6 + i * .3, 'T1>T1@' + (15.6 + i * .5), i % 2 ? 'garden' : 'home'], [19.6, i % 2 ? 'home' : 'fair'], [22.4, 'home']]);
    for (let i = 0; i < 3; i++) mk(L, 'angler', [[5.4, 'jetty' + (i & 1)], [11.6, 'garden'], [14.4, 'home'], [16.6, 'jetty' + (i & 1)], [20.6, 'home']], { w: 0 });
    for (let i = 0; i < 4; i++) mk(L, 'pensioner', [[9.3 + i * .3, i % 2 ? 'garden' : 'bakery'], [10.6 + i * .3, i % 2 ? 'garden' : 'fair'], [14.5, 'home'], [16, i % 2 ? 'pitch' : 'garden'], [19.7, 'home']], { v: 1.7, h: 0 });
    for (let i = 0; i < 6; i++) mk(L, ['carpenter', 'nurse', 'postal clerk', 'tailor', 'gardener', 'painter'][i], [[8 + i * .35, 'bakery', 'home'], [11 + i * .2, i % 2 ? 'garden' : 'pitch'], [14, 'home'], [17.2 + i * .2, ['fair', 'garden', 'pitch'][i % 3]], [20.4 + i * .3, i % 3 ? 'fair' : 'home'], [22.6, 'home']]);
    for (let i = 0; i < 3; i++) mk(L, 'student', [[10, 'beach'], [14.4, 'pitch'], [18, 'garden'], [20.2, 'fair'], [23.1, 'home']]);
    for (let i = 0; i < 5; i++) mk(north, 'sawmill hand', [[5.9 + i * .25, 'V1>L1', 'saw'], [15.6 + i * .2, 'L1>V1', 'home']], { w: 0, spread: .2 }); for (let i = 0; i < 3; i++) mk(north, ['teacher', 'cook', 'trader'][i], [[8.6 + i * 2, 'V1>L1', 'L1>V1', 'home'], [16 + i, 'V1>L1', 'L1>V1', 'home']]);
    const hall = { x: 135, z: -111.1, y: .8, a: -PI / 2, w: 3, d: 12.6, name: '', plain: 1, pts: [[129.8, -111.1, 1.22], [128.3, -111.1, 1.22], [124, -111.1, .02]], at: [122.2, -111.1] }; // travellers with time on their hands before the next train
    for (let i = 0; i < 14; i++) { hall.name = FAMILY[(i * 5 + 2) % FAMILY.length]; mk([hall], 'traveller', [0, 1, 2, 3].flatMap(n => { const t = 9.6 + (i % 7) * .42 + n * 3.1; return t > 21.6 ? [] : [[t, 'garden'], [t + 1.9 + (i % 3) * .25, 'home']]; }), { spread: .3 }); }
    for (let i = 0; i < 6; i++) mk(S, ['forester', 'clerk', 'baker', 'seamstress', 'roofer', 'nurse'][i], [[6.9 + i * .9, 'U1>U1@' + (12 + i * .7), 'home'], [16.5 + i * .3, 'U1>U1@' + (18.4 + i * .4), 'home']]);
  }
  step(h) { if (h.at) return h.at; const u = h.d / 2 + 1.7; return [h.x + Math.sin(h.a) * u, h.z + Math.cos(h.a) * u]; }
  door(h) { if (h.pts) return h.pts; const at = (u, y) => [h.x + Math.sin(h.a) * u, h.z + Math.cos(h.a) * u, y], o = this.step(h), g = roadY(...o); return [at(h.d / 2 - .9, h.y + .5), at(h.d / 2 + .3, h.y + .42), [...o, g]]; }

  // ---------------------------------------------------------------- one trip: out of the door, along the way, to the place itself
  way(from, to) {
    if (to.home && !to.id) { const L = from.home && !from.id ? null : this.way(to, from); return L && L.reverse(); }
    const p = to.p, F = p.F, start = from.home && !from.id ? this.step(from.home) : from.slot ? [from.slot.x, from.slot.z] : [from.p.x, from.p.z], q = from.slot?.post ? [from.p.x, from.p.z] : start; let mid = this.trace(F, ...q); if (!mid) return null;
    let tail = []; if (to.slot && !to.slot.post) { tail = this.trace(F, to.slot.x, to.slot.z) || []; const at = new Map(tail.map((k, i) => [k, i])), i = mid.findIndex(k => at.has(k)); if (i >= 0) { tail = tail.slice(0, at.get(mid[i])).reverse(); mid = mid.slice(0, i + 1); } else tail.reverse(); }
    let L = [...mid, ...tail].map(k => [cx(k), cz(k)]); const S = L.map((_, i) => { const w = Math.min(4, i, L.length - 1 - i); let x = 0, z = 0; for (let k = -w; k <= w; k++) { x += L[i + k][0]; z += L[i + k][1]; } return [x / (2 * w + 1), z / (2 * w + 1)]; });
    const inn = o => o.home && !o.id ? this.door(o.home) : o.p.home ? this.door(o.p.home) : [...(o.p.post ? o.p.post.slice().reverse() : []), ...(o.slot ? [[o.slot.x, o.slot.z, o.slot.y], ...(o.slot.post ? o.slot.post.slice().reverse() : [])] : [])];
    return [...inn(from), ...S, ...inn(to).reverse()].map(a => [a[0], a[1], a[2] ?? roadY(a[0], a[1])]).filter((a, i, A) => !i || hyp(a[0] - A[i - 1][0], a[1] - A[i - 1][1]) > .05);
  }
  spotAt(a) { return a.loc.id === 'home' ? { home: a.home } : { id: a.loc.id, p: this.P[a.loc.id], slot: a.loc.slot }; }
  goal(a, id) { if (id === 'home') return { home: a.home }; const p = this.P[id]; let slot; if (p.slots.length) { const f = p.slots.filter(s => !s.used && !(s.rod && !p.id.startsWith('jetty'))); if (!f.length) return null; slot = f[(R() * f.length) | 0]; } return { id, p, slot }; }
  leave(a) { if (a.loc.slot) a.loc.slot.used = null; }

  next(a) {
    a.idle = 0; while (a.queue.length) { const leg = a.queue.shift(), m = /^(\w+)>(\w+)(?:@([\d.]+))?$/.exec(leg), id = m ? m[1] : leg; a.ride = m ? { from: m[1], to: m[2], back: m[3] ? +m[3] : null } : null; if (a.loc.id === id && !m) continue; if (a.loc.id === id && m) { this.arrive(a); return; }
      const g = this.goal(a, id); if (!g) continue; const w = this.way(this.spotAt(a), g); if (!w || w.length < 2) continue; this.leave(a); if (g.slot) g.slot.used = a; a.to = g; a.path = this.life.mkPath(w); a.u = 0; a.st = 'walk'; a.pause = 0; return; }
    a.st = a.loc.id === 'home' || this.P[a.loc.id].home ? 'in' : 'stay';
  }
  arrive(a) { if (a.to) { a.loc = a.to.id ? { id: a.to.id, slot: a.to.slot } : { id: 'home' }; a.to = null; } if (a.ride) { const p = this.P[a.ride.from]; a.st = 'inside'; a.t = p.open ? 0 : 4 + R() * 3; return; } if (a.queue.length) { if (this.P[a.loc.id]?.home) { a.st = 'inside'; a.t = 9 + R() * 8; return; } this.next(a); return; } a.st = a.loc.id === 'home' || this.P[a.loc.id].home ? 'in' : 'stay'; a.rx = a.x; a.rz = a.z; a.hold = 2 + R() * 6; }
  due(a, h) { let e = a.plan[a.plan.length - 1]; for (const q of a.plan) if (q.t <= h) e = q; return e; }
  // called by the station when the passenger has stepped on, or has left the platform again
  boarded(a, tr) { a.st = 'aboard'; a.train = tr; a.on = 0; } alighted(a) { const id = a.ride.to; a.train = null; a.ride = null; a.loc = { id }; a.st = 'inside'; a.t = this.P[id].open ? 0 : 3 + R() * 3; }
  wantsOff(a, id) { return a.st === 'aboard' && a.ride.to === id && a.on > 5 && (a.ride.back === null || this.life.hour >= a.ride.back || this.life.hour < 4); }

  // put everybody where the hour wants them, after a jump in time
  settle(h) {
    for (const p of Object.values(this.P)) for (const s of p.slots) s.used = null; for (const s of this.life.st || []) s.men = s.men.filter(m => !m.ag);
    for (const a of this.all) {
      const e = this.due(a, h), i = a.plan.indexOf(e), prev = a.plan[(i + a.plan.length - 1) % a.plan.length], last = prev.legs[prev.legs.length - 1]; let left = ((h - e.t + 24) % 24) * HOUR; a.cur = e; a.train = null; a.to = null; a.ride = null; a.queue = [...e.legs]; a.loc = { id: 'home' }; a.st = 'in'; { const g = this.goal(a, last); if (g?.id) { a.loc = { id: g.id, slot: g.slot }; if (g.slot) g.slot.used = a; } }
      for (let n = 0; n < 9; n++) { if (n && !a.queue.length && !a.ride) break; if (!a.ride || a.st !== 'inside') this.next(a); if (a.st === 'walk') { const T = a.path.len / a.v; if (left < T) { a.u = left * a.v; break; } left -= T; this.arrive(a); }
        if (a.st === 'inside' && a.ride) { const T = a.ride.back === null ? 150 : ((a.ride.back - e.t + 24) % 24) * HOUR - (((h - e.t + 24) % 24) * HOUR - left); if (left < T) { if (a.ride.back !== null || left > 60) { this.boarded(a, this.life.lineOf(a.ride.from)); a.on = 9; } break; } left -= Math.max(0, T); const id = a.ride.to; a.ride = null; a.loc = { id }; a.st = 'inside'; if (!a.queue.length) break; }
        else if (a.st !== 'inside') break; }
      if (a.st === 'stay' || a.st === 'in') { const s = a.loc.slot; if (s) { const w = s.roam ? 3.4 : 0; a.x = s.x + (R() - .5) * w; a.z = s.z + (R() - .5) * w; a.y = s.y ?? roadY(s.x, s.z); a.a = s.a; } a.rx = a.x; a.rz = a.z; a.hold = R() * 6; }
    }
  }

  step1(dt, hour) {
    const L = this.life, o = this.o ||= {}, wet = L.rain > .3;
    for (const a of this.all) {
      if (a === L.follow && (a.st === 'in' && !a.loc.slot || a.st === 'inside')) { const h = a.loc.id === 'home' ? a.home : this.P[a.loc.id]?.home, p = h ? h.at || L.stoop(h) : this.P[a.loc.id] && [this.P[a.loc.id].x, this.P[a.loc.id].z]; if (p) { const x = p[0], z = p[p.length - 1]; if (a.X === undefined || hyp(a.X - x, a.Z - z) > 14) { a.X = x; a.Z = z; a.Y = roadY(x, z); } } } // the camera waits outside
      if (a.st === 'inside') { a.t -= dt; if (a.t > 0) continue; if (a.ride && a.loc.id === a.ride.from) { L.queue(a, a.ride.from); a.st = 'plat'; } else this.next(a); continue; }
      if (a.st === 'plat') continue; if (a.st === 'aboard') { a.on += dt; continue; }
      if (a.st === 'in' || a.st === 'stay') { const e = this.due(a, hour); if (e !== a.cur) { a.cur = e; a.queue = [...e.legs]; a.w0 = 0; this.next(a); continue; } if (a.st === 'in') continue; this.linger(a, dt); continue; }
      // on the way
      if (a.wave > 0) { a.wave -= dt; } else { a.u += a.v * (wet && !a.umb ? 1.55 : 1) * dt; a.ph += a.v * dt * (a.kid ? 4.4 : 3.4); }
      const p = a.path; if (a.u >= p.len) { a.x = p.p[p.p.length - 1][0]; a.z = p.p[p.p.length - 1][1]; a.y = p.p[p.p.length - 1][2]; this.arrive(a); continue; }
      L.spot(p, a.u, o); const e = Math.min(1, Math.min(a.u, p.len - a.u) / 5), i = this.seg(p, a.u), y = lerp(p.p[i][2], p.p[i + 1][2], (a.u - p.cum[i]) / (p.cum[i + 1] - p.cum[i])), s = a.side * e; a.x = o.x - o.dz * s; a.z = o.z + o.dx * s; a.y = y;
      for (const [g, d] of [[a.u, 0], [p.len - a.u, 1]]) if (g < 3.4) { const h = d ? a.to.id ? a.to.p.home : a.to.home : a.loc.id === 'home' ? a.home : this.P[a.loc.id].home; if (h) this.open(h); }
      a.X = a.x; a.Y = a.y; a.Z = a.z; if (!L.near(a.x, a.z, 260)) continue; if (a.wave > 0) a.a = turn(a.a, a.wa, 1 - Math.exp(-dt * 8)); else { a.a = turn(a.a, Math.atan2(o.dx, o.dz), 1 - Math.exp(-dt * 7)); L.greet(a, dt); } L.man(a.x, a.y, a.z, a.a, a.ph, a, a.wave > 0 ? 0 : .55);
    }
    for (const d of this.doors) { d.t -= dt; d.o += ((d.t > 0 ? 1 : 0) - d.o) * (1 - Math.exp(-dt * 7)); L.drawDoor(d.h, d.o); } this.doors = this.doors.filter(d => d.t > 0 || d.o > .02);
  }
  seg(p, u) { let lo = 0, hi = p.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] <= u) lo = m; else hi = m; } return lo; }
  open(h) { let d = this.doors.find(q => q.h === h); if (!d) this.doors.push(d = { h, o: 0 }); d.t = .5; }
  linger(a, dt) { // at the place: sit, fish, work, or stroll about
    const s = a.loc.slot, L = this.life; if (!s) return; a.X = a.x; a.Y = a.y; a.Z = a.z; if (!L.near(a.x, a.z, 260)) { if (!s.roam) return; }
    if (s.roam) { L.apart(a, dt); a.hold -= dt; const dx = a.rx - a.x, dz = a.rz - a.z, d = hyp(dx, dz), k = 1.4 * dt; if (d > .3) { a.x += dx / d * k; a.z += dz / d * k; a.ph += k * 3.4; a.a = turn(a.a, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7)); } else if (a.hold < 0) { a.hold = 4 + R() * 9; [a.rx, a.rz] = L.aisle(); } a.y = roadY(a.x, a.z); L.man(a.x, a.y, a.z, a.a, a.ph, a, d > .3 ? .55 : 0); return; }
    a.x += (s.x - a.x) * Math.min(1, dt * 4); a.z += (s.z - a.z) * Math.min(1, dt * 4); a.y = s.y ?? roadY(s.x, s.z); if (a.wave > 0) a.wave -= dt; else if (!s.rod) L.greet(a, dt); a.a = turn(a.a, a.wave > 0 && !s.sit && !s.low ? a.wa : s.a, 1 - Math.exp(-dt * 5)); L.pose(a, s);
  }
  status(a) {
    const n = id => id === 'home' ? 'home' : this.P[id].label, line = { T1: 'the local train', V1: 'the branch train', L1: 'the branch train', U1: 'the railbus' };
    if (a.st === 'walk') return a.ride ? 'Walking to ' + n(a.ride.from) : a.to.id ? 'On the way to ' + n(a.to.id) : a.home.plain ? 'Back to the station' : 'Walking home'; if (a.st === 'plat') return a.off ? 'Getting off at ' + n(a.ride.to) : 'Waiting for ' + line[a.ride.from]; if (a.st === 'aboard') return 'Riding on ' + line[a.ride.from]; if (a.st === 'inside') return 'Inside ' + (a.loc.id === 'home' ? 'at home' : n(a.loc.id));
    if (a.st === 'in') return a.loc.id === 'home' ? a.home.plain ? 'In the station hall' : 'At home' : a.loc.id === 'school' ? 'In class' : 'Inside ' + n(a.loc.id); return { fair: 'Strolling round the fair', pitch: 'Watching the football', beach: 'Sunning at the lake', jetty0: 'Fishing from the jetty', jetty1: 'Fishing from the jetty', garden: 'Sitting in the beer garden', saw: 'At work in the sawmill' }[a.loc.id] || 'At ' + n(a.loc.id);
  }
}
export const TABLES = [[115.5, -155], [117, -160.5], [115, -166], [118.6, -170]];
