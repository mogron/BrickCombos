// Sampled centrelines and the meshes for ballast, sleepers and rails.
import * as THREE from 'three';
import { Kit, scaleOf, rng, quarter } from './util.js';
import { thin } from './detail.js';

export class Path {
  constructor(id, pts, o) {
    this.id = id; Object.assign(this, o); this.o = o;
    const p = pts.map(([x, z, h]) => new THREE.Vector3(x, h ?? o.h, z));
    const c = new THREE.CatmullRomCurve3(p, false, 'centripetal'); c.arcLengthDivisions = p.length * 24;
    this.len = c.getLength(); this.n = Math.max(2, Math.round(this.len)); this.d = this.len / this.n;
    this.a = new Float32Array((this.n + 1) * 3);
    for (let i = 0; i <= this.n; i++) { const q = c.getPointAt(i / this.n); this.a[i * 3] = q.x; this.a[i * 3 + 1] = q.y; this.a[i * 3 + 2] = q.z; }
  }
  at(s, out = [0, 0, 0]) {
    let f = s / this.d, i = Math.floor(f); if (i < 0) i = 0; if (i >= this.n) i = this.n - 1; f -= i; const a = this.a, k = i * 3;
    out[0] = a[k] + (a[k + 3] - a[k]) * f; out[1] = a[k + 1] + (a[k + 4] - a[k + 1]) * f; out[2] = a[k + 2] + (a[k + 5] - a[k + 2]) * f; return out;
  }
  dir(s) { const a = this.at(Math.max(0, s - .6)), b = this.at(Math.min(this.len, s + .6)), l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; }
  nearest(x, z) { let m = 1e9, k = 0; for (let i = 0; i <= this.n; i++) { const d = (this.a[i * 3] - x) ** 2 + (this.a[i * 3 + 2] - z) ** 2; if (d < m) { m = d; k = i; } } return { s: k * this.d, d: Math.sqrt(m) }; }
  // Offset sample: point at s moved sideways (right of travel) and up.
  off(s, side, up = 0) { const p = this.at(s), t = this.dir(s); return [p[0] - t[1] * side, p[1] + up, p[2] + t[0] * side]; }
}

// Sweep an open cross-section [[side,up],...] along a path.
export function sweep(k, path, s0, s1, sec, step = 2, upFn = null) {
  const b = k.buf(), n = Math.max(1, Math.round((s1 - s0) / step)), sc = scaleOf[k.mt] || 6;
  for (let q = 0; q + 1 < sec.length; q++) {
    const [a0, b0] = sec[q], [a1, b1] = sec[q + 1], w = Math.hypot(a1 - a0, b1 - b0), o = b.p.length / 3, nn = [-(b1 - b0) / w, (a1 - a0) / w];
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n, p = path.at(s), t = path.dir(s), rx = -t[1], rz = t[0], e = upFn ? upFn(s) : 0;
      for (const [sd, up, v] of [[a0, b0, 0], [a1, b1, w]]) {
        b.p.push(p[0] + rx * sd, p[1] + (up < -50 ? 0 : up) + e, p[2] + rz * sd); b.n.push(rx * nn[0], nn[1], rz * nn[0]); b.u.push(s / sc, v / sc); b.c.push(k.c.r, k.c.g, k.c.b);
      }
      if (i < n) { const a = o + i * 2; b.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
}

export function buildTrack(paths, onBridge) {
  const k = new Kit(3), kn = new Kit(3), kf = new Kit(3), sl = [], r = rng(9), M = new THREE.Matrix4(), col = new THREE.Color(); let id = 0;
  const tint = p => p.dark ? 0x7d6f66 : /^(S|B\d)/.test(p.id) ? 0x5c524a : 0xa8947c;
  // Where a track leaves another one its ballast takes on the other's colour, or narrows to nothing if that one has none.
  const blend = (p, b, o) => {
    for (const s of [0, p.len]) {
      const [x, , z] = p.at(s); let host = null, at = 0;
      for (const q of Object.values(paths)) { if (q === p) continue; const n = q.nearest(x, z); if (n.d < .7 && Math.abs(q.at(n.s)[1] - p.at(s)[1]) < 1) { host = q; at = n.s; if (at > 2 && at < q.len - 2) break; } }
      if (!host) continue; const mid = at > 2 && at < host.len - 2, own = k.m('ballast', tint(p)).c.clone(), c = k.m('ballast', tint(host)).c.clone(); if (!mid) c.lerp(own, .5);
      for (let i = o; i < b.p.length / 3; i++) {
        const px = b.p[i * 3], pz = b.p[i * 3 + 2]; if (Math.hypot(px - x, pz - z) > 26) continue; const n = p.nearest(px, pz), u = Math.abs(n.s - s);
        if (host.bare) { if (!mid || u > 14) continue; const m = p.at(n.s), w = Math.hypot(px - m[0], pz - m[2]); if (w < 1.3) continue; const f = (1.2 + (w - 1.2) * Math.min(1, u / 14)) / w; b.p[i * 3] = m[0] + (px - m[0]) * f; b.p[i * 3 + 2] = m[2] + (pz - m[2]) * f; }
        else if (u < 20) { const t = u / 20, f = t * t * (3 - 2 * t); b.c[i * 3] = c.r + (own.r - c.r) * f; b.c[i * 3 + 1] = c.g + (own.g - c.g) * f; b.c[i * 3 + 2] = c.b + (own.b - c.b) * f; }
      }
    }
  };
  for (const p of Object.values(paths)) {
    const e = (id++ % 9) * .004, L = p.len;
    if (!p.bare) { k.m('ballast', tint(p)); const b0 = k.buf(), o0 = b0.p.length / 3; sweep(k, p, 0, L, [[-3, .02 + e], [-1.95, .385 + e], [-1.1, .4 + e], [1.1, .4 + e], [1.95, .385 + e], [3, .02 + e]], 2); blend(p, b0, o0); }
    const rust = p.bare ? 0xa8875a : 0x8a5130; kn.m('plain', rust); kf.m('plain', rust);
    for (const c of [-.86, .86]) {
      const w = .065; sweep(kf, p, 0, L, [[c - w * 2, .6], [c + w * 2, .6]], 5); sweep(kn, p, 0, L, [[c - w * 1.7, .44], [c - w, .52], [c - w, .7]], 2); sweep(kn, p, 0, L, [[c + w, .7], [c + w, .52], [c + w * 1.7, .44]], 2);
      k.m('chrome', p.bare ? 0xc8a96c : 0xb8966a); sweep(k, p, 0, L, [[c - w * .8, .701 + e * .3], [c + w * .8, .701 + e * .3]], 2);
    }
    const n = Math.round(L / .6);
    for (let i = 0; i < n; i++) { const s = (i + .5) / n * L, q = p.at(s), t = p.dir(s); sl.push(q[0], q[1] + (p.bare ? .02 : .24) + e, q[2], Math.atan2(-t[1], t[0]), p.bare ? 1 : 0, p.dark ? 1 : 0); }
  }
  const g = k.build({ cast: false }), near = kn.build({ cast: false }), far = kf.build({ cast: false }); quarter(near, 110); g.add(near, far); // the sides of the rails up close, one rusty strip under the railhead from afar
  for (const m of near.children) { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); thin(m, null, m.geometry, [[170, null]]); }
  const bx = new THREE.BoxGeometry(.28, .2, 2.75); bx.translate(0, .11, 0);
  const ix = []; for (let f = 0; f < 6; f++) if (f !== 3) for (let i = 0; i < 6; i++) ix.push(bx.index.array[f * 6 + i]); bx.setIndex(ix);
  // Sleepers in a few spatial buckets so that off-screen walls are culled.
  const cells = {}; for (let i = 0; i < sl.length; i += 6) { const c = Math.floor(sl[i] / 180) + '|' + Math.floor(sl[i + 2] / 180) + (sl[i + 4] ? 'b' : ''); (cells[c] ||= []).push(i); }
  const mt = new THREE.MeshStandardMaterial({ roughness: .95 }), top = new THREE.BoxGeometry(.28, .2, 2.75); top.translate(0, .11, 0); const long = top.clone(); long.setIndex([...top.index.array].slice(0, 18)); top.setIndex([...top.index.array].slice(12, 18)); // without gravel the long sides show too
  for (const [ky, list] of Object.entries(cells)) {
    const im = new THREE.InstancedMesh(bx, mt, list.length); im.receiveShadow = true;
    list.forEach((i, j) => { M.makeRotationY(sl[i + 3]); if (sl[i + 4]) M.scale(new THREE.Vector3(1, 1.8, 1)); M.setPosition(sl[i], sl[i + 1], sl[i + 2]); im.setMatrixAt(j, M); const v = .75 + r() * .5; col.setHex(sl[i + 4] ? 0x3a2f26 : sl[i + 5] ? 0x38332e : 0x443c36).multiplyScalar(v); im.setColorAt(j, col); });
    im.computeBoundingSphere(); g.add(im); thin(im, null, bx, [[150, ky.endsWith('b') ? long : top]]);
  }
  return g;
}
