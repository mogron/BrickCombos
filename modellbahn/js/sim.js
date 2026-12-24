// Train movement: every route is a chain of blocks; a train owns the blocks it stands on plus the next free one.
import * as THREE from 'three';
import { Kit, clamp } from './util.js';
import { RAIL } from './layout.js';
import * as V from './vehicles.js';
import * as B from './buildings.js';

const G = [['MC', 'J0', 'J1'], ['M2a', 'J1', 'S1'], ['M2b', 'J1', 'P1'], ['T1', 'P1', 'P2'], ['T2', 'S1', 'N1'], ['T3', 'S1', 'N1'], ['M1a', 'N1', 'A1'], ['M1b', 'P2', 'A1'], ['MA', 'A1', 'D1'], ['F2', 'D1', 'J0'], ['F3', 'D1', 'J0'],
  ['BB', 'VE', 'LE'], ['L1', 'LE', 'LW'], ['L2', 'LE', 'LW'], ['RH', 'LW', 'VW'], ['V1', 'VW', 'VE'], ['V2', 'VW', 'VE'], ['UL', 'UA', 'UE'], ['U1', 'UE', 'UX']];
export const TURNOUTS = { J1: { opts: ['M2a', 'M2b'], names: ['island', 'house'] }, S1: { opts: ['T2', 'T3'], names: ['track 2', 'track 3'] }, D1: { opts: ['F2', 'F3'], names: ['staging 2', 'staging 3'] }, LE: { opts: ['L1', 'L2'], names: ['straight', 'loop'] }, VW: { opts: ['V1', 'V2'], names: ['rear', 'platform'] } };
const KMH = 87 * .036; // cm/s on the layout to km/h at 1:87

export class Sim {
  constructor(paths, scene, dyn) {
    this.P = paths; this.scene = scene; this.E = {}; this.out = {}; this.inn = {}; this.pin = {}; this.trains = []; this.t = 0; this.dyn = dyn; this.ahead = 55;
    for (const [id, a, b] of G) { const e = this.E[id] = { id, a, b, p: paths[id], len: paths[id].len, own: null, used: 0 }; (this.out[a] ||= []).push(e); (this.inn[b] ||= []).push(e); }
    const S = (id, x, z, halt) => { this.E[id].halt = { s: paths[id].nearest(x, z).s, halt }; };
    S('T1', 150, -96); S('T2', 163.5, -14); S('T3', 169.5, -14); S('V1', 34, -188); S('V2', 34, -181); S('L1', 62, 168); S('L2', 62, 175); S('U1', 30, 226);
    this.smoke = new Smoke(scene); this.semArms = [];
    for (const [x, y, z, ry, id] of dyn.sem) { const k = new Kit(); B.semArm(k); const g = new THREE.Group(), a = k.build(); g.position.set(x, y, z); g.rotation.y = ry; a.position.z = .3; g.add(a); scene.add(g); this.semArms.push({ a, id, v: 0 }); }
    const cr = [[['RH', -35, -194.4]], [['M2a', 168, 138], ['M2b', 150, 138]], [['M1b', 150, -142]], [['BB', 207, 52.5]], [['UL', 224, -18]]];
    this.cross = cr.map((c, i) => ({ pts: c.map(([id, x, z]) => [id, paths[id].nearest(x, z).s]), v: 0, arms: dyn.barrier.slice(i * 2, i * 2 + 2).map(([x, y, z, ry, L]) => { const k = new Kit(); const g = new THREE.Group(); for (let j = 0; j < 8; j++) k.m('plain', j % 2 ? 0xf4f1ea : 0xc02a20).box(L / 8, .22, .16, L * (j + .5) / 8, 0, 0); k.m('plain', 0x55554f).box(1, .7, .5, -.6, -.2, 0); const a = k.build(); a.position.y = 1.3; const k2 = new Kit(); k2.m('plain', 0xb8b4a8).box(.4, 1.6, .6, 0, 0, 0).box(.4, 1.6, .3, L, -.4, 0); g.add(k2.build(), a); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); return a; }) }));
    if (dyn.table) { const k = new Kit(); k.m('plank', 0x6a5238).box(30, .4, 4.6, 0, -.2, 0); k.m('plain', 0x4a4a48).box(30, .9, .4, 0, -.2, 2.2).box(30, .9, .4, 0, -.2, -2.2); k.m('chrome', 0xa09890).box(30, .25, .18, 0, .45, .86).box(30, .25, .18, 0, .45, -.86); k.m('plank', 0x8a6a45).box(3.4, 3.4, 3, 8, .2, 3.9); k.m('slate', 0x55534f).box(4, .3, 3.6, 8, 3.6, 3.9); k.m('win', 0x39424a).box(3.5, 1, 2.4, 8, 1.9, 3.9); k.push(-1, .7, 0); V.drawAll(k, V.LOCO.br86()); k.pop(); this.table = k.build(); this.table.position.set(...dyn.table); scene.add(this.table); this.tableA = this.tableT = -Math.PI / 2 + 4.5 * Math.PI / 180; this.table.rotation.y = -this.tableA; }
  }
  add(name, cars, edge, s, o = {}) {
    const t = { name, cars: [], len: 0, trail: [this.E[edge]], v: 0, target: 0, dir: 1, max: o.max || 24, set: o.set ?? .7, stops: o.stops !== false, wait: 0, done: null, shuttle: !!o.shuttle, lights: true, dist: 0, id: this.trains.length, color: o.color || '#c8201c', note: o.note || '', status: '' };
    let off = 0;
    for (const { v, rev } of cars) {
      const g = new THREE.Group(), k = new Kit(t.id * 9 + t.cars.length); v.draw(k); const body = k.build(); g.add(body); const c = { v, rev: rev ? -1 : 1, g, off: off + v.len / 2, wheels: [] };
      if (v.drivers) { v.drivers.forEach((x, i) => { const w = new Kit(); v.axle(w, i); const m = w.build(), h = new THREE.Group(); m.children.forEach(q => q.position.y = -v.r); h.add(m); h.position.set(x, v.r, 0); g.add(h); c.wheels.push(h); }); let q = new Kit(); v.rods(q); c.rods = q.build(); g.add(c.rods); q = new Kit(); c.mlen = v.cyl - 1.6 - v.main; v.mainRod(q, c.mlen); c.main = q.build(); g.add(c.main); }
      const sh = new THREE.Mesh(SHG, shMat()); sh.scale.set(v.len * 1.02, 1, 4.6); sh.position.y = -.34; sh.renderOrder = 1; g.add(sh); g.traverse(m => { if (m.isMesh) m.castShadow = false; }); this.scene.add(g); t.cars.push(c); off += v.len + .22;
    }
    t.len = off; t.head = Math.max(s, off + 1); t.trail[0].own = t; this.trains.push(t); this.place(t); return t;
  }
  total(t) { let s = 0; for (const e of t.trail) s += e.len; return s; }
  locate(t, s, out) { let i = 0; while (i < t.trail.length - 1 && s > t.trail[i].len) { s -= t.trail[i].len; i++; } return t.trail[i].p.at(clamp(s, 0, t.trail[i].len), out); }
  edgeAt(t, s) { let i = 0; while (i < t.trail.length - 1 && s > t.trail[i].len) { s -= t.trail[i].len; i++; } return [t.trail[i], s]; }
  choose(list, node, t) { const pin = this.pin[node]; const free = list.filter(e => (!e.own || e.own === t) && !t.trail.includes(e) && (!pin || !TURNOUTS[node]?.opts.includes(e.id) || e.id === pin)); if (!free.length) return null; const w = e => t.prefer?.includes(e.id) ? 0 : 1; free.sort((a, b) => w(a) - w(b) || a.used - b.used); return free[0]; }
  step(dt) {
    this.t += dt;
    for (const t of this.trains) this.move(t, dt);
    for (const c of this.cross) { let on = false; for (const t of this.trains) { let base = 0; for (const e of t.trail) { for (const [id, s] of c.pts) if (e.id === id) { const d = base + s; if (d > t.head - t.len - 6 && d < t.head + this.ahead || (t.dir < 0 && d > t.head - t.len - this.ahead && d < t.head)) on = true; } base += e.len; } } c.on = on; c.v += this.crossSet ? clamp((on ? 1 : 0) - c.v, -dt * .5, dt * .5) : on ? 1 : 0; c.arms.forEach(a => a.rotation.z = (1 - c.v) * 1.35); } this.crossSet = true;
    for (const s of this.semArms) { const id = s.id === 'T2b' ? 'M2a' : s.id === 'x' ? 'M1b' : s.id, e = this.E[id], go = e?.own && (e.own.trail[e.own.trail.length - 1] !== e) && Math.abs(e.own.v) > .2; s.v += clamp((go ? 1 : 0) - s.v, -dt * 1.6, dt * 1.6); s.a.rotation.z = s.v * .78; }
    if (this.table) { if (this.t > (this.nextTurn || 25)) { this.nextTurn = this.t + 40; this.tableT = -Math.PI / 2 + (-35 + 13 * (Math.random() * 6 | 0)) * Math.PI / 180 + (Math.random() < .3 ? Math.PI : 0); } const d = this.tableT - this.tableA; this.tableA += clamp(d, -dt * .12, dt * .12); this.table.rotation.y = -this.tableA; }
    this.smoke.step(dt);
  }
  move(t, dt) {
    let vmax = t.set * t.max; const brake = 9, acc = 5; t.status = '';
    if (t.wait > 0) { t.wait -= dt; vmax = 0; t.status = 'Station stop'; if (t.wait <= 0 && t.flip) { t.dir *= -1; t.flip = false; } }
    const d = t.dir, tail = t.head - t.len; let room = 1e9;
    if (vmax > 0 || Math.abs(t.v) > 0) {
      const look = t.v * t.v / (2 * brake) + 70;
      if (d > 0) { let rem = this.total(t) - t.head; if (rem < look) { const last = t.trail[t.trail.length - 1], n = this.choose(this.out[last.b] || [], last.b, t); if (n && vmax > 0) { n.own = t; n.used = this.t + 1; t.trail.push(n); rem += n.len; } else { room = rem - (this.out[last.b] ? 14 : 5); if (this.out[last.b] && room < 25) t.status = 'Waiting for a clear block'; } } }
      else { let rem = tail; if (rem < look) { const first = t.trail[0], n = this.choose(this.inn[first.a] || [], first.a, t); if (n && vmax > 0) { n.own = t; n.used = this.t + 1; t.trail.unshift(n); t.head += n.len; rem += n.len; } else { room = rem - (this.inn[first.a] ? 14 : 5); if (this.inn[first.a] && room < 25) t.status = 'Waiting for a clear block'; } } }
      if (t.stops && !(t.wait > 0)) { let base = 0; for (const e of t.trail) { if (e.halt && t.done !== e) { const c = clamp(e.halt.s + t.len / 2, t.len + 2, e.len - 14.5), g = d > 0 ? base + c - t.head : t.head - (base + c); if (g > -1.5) { if (g < room) room = g; if (g < .35 && Math.abs(t.v) < 1.2) { t.wait = t.shuttle ? 9 : 7 + t.id; t.done = e; t.v = 0; if (t.shuttle) t.flip = true; } } } base += e.len; } }
      if (t.shuttle && !(t.wait > 0) && room < .5 && Math.abs(t.v) < 1.2) { t.wait = 8; t.flip = true; t.v = 0; }
    }
    const allow = Math.min(vmax, room <= 0.05 ? 0 : Math.sqrt(2 * brake * Math.max(0, room)) + .15); t.v = allow > t.v ? Math.min(allow, t.v + acc * dt) : Math.max(allow, t.v - Math.max(brake * 1.6, 0) * dt); if (room <= .05) t.v = 0;
    const ds = t.v * dt * d; t.head += ds; t.dist += ds;
    while (t.trail.length > 1 && t.head - t.len > t.trail[0].len + 2 && d > 0) { const e = t.trail.shift(); e.own = null; t.head -= e.len; if (t.done === e) t.done = null; }
    while (t.trail.length > 1 && d < 0 && t.head < this.total(t) - t.trail[t.trail.length - 1].len - 2) { const e = t.trail.pop(); e.own = null; if (t.done === e) t.done = null; }
    if (!t.status) t.status = t.v > .3 ? 'Running' : 'Stopped'; if (ds || !t.placed) this.place(t);
    for (const c of t.cars) if (c.v.chim && t.v > .5) { t.puff = (t.puff || 0) + t.v * dt; if (t.puff > 1.5 + t.v * .03) { t.puff = 0; const p = new THREE.Vector3(...c.v.chim).applyMatrix4(c.g.matrixWorld); this.smoke.emit(p, t.v); if (this.onPuff) this.onPuff(t); } } else if (c.v.chim && Math.random() < dt * 1.4) { const p = new THREE.Vector3(...c.v.chim).applyMatrix4(c.g.matrixWorld); this.smoke.emit(p, 0); }
  }
  place(t) {
    t.placed = true; const a = [0, 0, 0], b = [0, 0, 0];
    for (const c of t.cars) {
      const f = c.rev > 0 ? c.v.piv : [-c.v.piv[1], -c.v.piv[0]], m = t.head - c.off; this.locate(t, m + f[0], a); this.locate(t, m + f[1], b);
      const L = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1, w = f[0] / (f[0] - f[1]), g = c.g; g.position.set(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w + RAIL, a[2] + (b[2] - a[2]) * w);
      g.rotation.set(0, Math.atan2(-(a[2] - b[2]), a[0] - b[0]) + (c.rev < 0 ? Math.PI : 0), Math.atan2(a[1] - b[1], L) * c.rev, 'YZX');
      if (c.v.drivers) { const an = -(t.dist * c.rev) / c.v.r; for (const h of c.wheels) h.rotation.z = an; const ox = Math.cos(an + Math.PI / 2) * c.v.r * .42, oy = Math.sin(an + Math.PI / 2) * c.v.r * .42; c.rods.position.set(ox, c.v.r + oy, 0); c.main.position.set(c.v.main + ox, c.v.r + oy, 0); c.main.rotation.z = Math.asin(clamp((.14 - oy) / c.mlen, -.5, .5)); }
      g.updateMatrixWorld();
    }
  }
  kmh(t) { return Math.round(Math.abs(t.v) * KMH); }
  pos(t, s = t.head) { return this.locate(t, s, [0, 0, 0]); }
}
const SHG = new THREE.PlaneGeometry(1, 1); SHG.rotateX(-Math.PI / 2); let shm;
function shMat() { if (shm) return shm; const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.filter = 'blur(7px)'; g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(9, 13, 110, 38); const t = new THREE.CanvasTexture(c); return shm = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }

class Smoke {
  constructor(scene) {
    const n = this.n = 220; this.i = 0; this.life = new Float32Array(n); this.vel = new Float32Array(n * 3); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('s', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 }, c: { value: new THREE.Color(.86, .85, .84) } }, vertexShader: 'attribute float a,s; varying float va; uniform float px; void main(){ va=a; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=s*px/-p.z; }', fragmentShader: 'varying float va; uniform vec3 c; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; gl_FragColor=vec4(c*(1.-.18*q.y),va*(1.-d)*(1.-d)); }' });
    this.p = new THREE.Points(g, this.mat); this.p.frustumCulled = false; this.p.renderOrder = 5; scene.add(this.p);
  }
  emit(p, v) { const i = this.i = (this.i + 1) % this.n, a = this.g.attributes; a.position.setXYZ(i, p.x, p.y, p.z); this.life[i] = 1; this.vel.set([(Math.random() - .5) * 1.4, 4.5 + v * .12, (Math.random() - .5) * 1.4], i * 3); }
  step(dt) { const a = this.g.attributes, p = a.position.array; for (let i = 0; i < this.n; i++) if (this.life[i] > 0) { const l = this.life[i] = Math.max(0, this.life[i] - dt / 2.4); for (let k = 0; k < 3; k++) p[i * 3 + k] += this.vel[i * 3 + k] * dt; this.vel[i * 3 + 1] *= 1 - dt * .8; a.a.array[i] = .5 * l * l; a.s.array[i] = 1.1 + (1 - l) * 7; } else a.a.array[i] = 0; a.position.needsUpdate = a.a.needsUpdate = a.s.needsUpdate = true; }
}

export function buildFleet(sim) {
  const L = V.LOCO, w = V.wagon, c = V.coach, car = (v, rev) => ({ v, rev });
  sim.add('V 100 with local train', [car(V.v100()), car(c({ L: 17, ax: 4, col: 0x32442f })), car(c({ L: 17, ax: 4, col: 0x32442f, cls: '1' })), car(c({ L: 14, ax: 3, col: 0x35482f })), car(w('box', { L: 11, col: 0x35482f, roof: 0x55565a }))], 'T1', 150, { color: '#a5222c', set: .72 });
  sim.add('BR 50 with goods train', [car(L.br50()), car(V.tender({ L: 8.8 })), car(w('box', { col: 0x6b3428 })), car(w('open', { col: 0x7a3a2c, load: 'coal' })), car(w('open', { col: 0x7a3a2c, load: 'coal' })), car(w('tank', { col: 0x4a5a66, L: 11 })), car(w('flat', { L: 13, load: 'logs' })), car(w('silo', { pot: 0x3a78b0 })), car(w('box', { col: 0xd9d4c4, text: 'Kühlwagen', L: 11 })), car(w('box', { col: 0x5a3c2c, L: 10 }))], 'F2', 330, { max: 21, color: '#3f5f86', stops: false, set: .7 });
  sim.add('BR 01 with express', [car(L.br01()), car(V.tender({ L: 9.6 })), car(c({ L: 22, ax: 4, col: 0x24344e, cls: '1' })), car(c({ L: 22, ax: 4, col: 0x32442f })), car(c({ L: 22, ax: 4, col: 0x32442f })), car(c({ L: 22, ax: 4, col: 0x5a2028, cls: 'R' }))], 'M2a', 130, { max: 32, color: '#2f7a4a', set: .75 });
  sim.add('BR 86 with branch train', [car(L.br86()), car(c({ L: 13.5, ax: 3 })), car(c({ L: 13.5, ax: 3 }))], 'V1', 60, { max: 19, color: '#d08a1e', set: .75 });
  sim.add('BR 64 with short goods', [car(L.br64()), car(w('box', { L: 10, col: 0x6b3428 })), car(w('open', { L: 10, col: 0x6b3a2c, load: 'beet' })), car(w('flat', { L: 11, load: 'planks' }))], 'BB', 330, { max: 18, color: '#7a5aa8', stops: false, set: .75 });
  sim.add('VT 98 railbus', [car(V.railbus({ col: 0xb8282a })), car(V.railbus({ L: 14.5, col: 0xb8282a }), 1)], 'UL', 210, { max: 22, color: '#e0562e', shuttle: true, set: .75 });
}
