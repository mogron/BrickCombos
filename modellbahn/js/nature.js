// Trees, bushes, conifers, tufts, rock outcrops, vines.
import * as THREE from 'three';
import { rng, noise, canvas, clamp, lerp } from './util.js';
import { height, slope, inside, occupied } from './terrain.js';

function leafTex(kind) {
  const s = 256, c = canvas(s), g = c.getContext('2d'), r = rng(kind + 20);
  g.clearRect(0, 0, s, s);
  if (kind === 0) { // fine foam-and-leaf clump: dark gaps first, lit leaflets on top
    const lump = Array.from({ length: 9 }, () => [r() * 6.283, r() * 62, 34 + r() * 26]);
    for (let i = 0; i < 5200; i++) {
      const L = lump[i % 9], a = r() * 6.283, q = Math.pow(r(), .6) * L[2] * 1.15, x = 128 + Math.cos(L[0]) * L[1] + Math.cos(a) * q, y = 128 + Math.sin(L[0]) * L[1] + Math.sin(a) * q, t = i / 5200, v = 70 + t * 120 + r() * 65 - Math.sin(a) * 22;
      g.fillStyle = `rgb(${v | 0},${v | 0},${v * .9 | 0})`; g.beginPath(); g.ellipse(x, y, 1.6 + r() * 2.9, 1.2 + r() * 1.6, r() * 3, 0, 7); g.fill();
    }
  }
  if (kind === 1) for (let i = 0; i < 1500; i++) { // needle fan, stem at the bottom centre
    const t = r(), w = 118 * (1 - t * .15) * Math.pow(t, .7), x = 128 + (r() * 2 - 1) * w, y = t * 250, v = 105 + r() * 110 + t * 40;
    g.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - 128) * .12 + r() * 6 - 3, y + 12 + r() * 14); g.stroke();
  }
  if (kind === 2) for (let i = 0; i < 90; i++) { // grass blades
    const x = 30 + r() * 196, h = 90 + r() * 150, l = (x - 128) * .5 * r() + r() * 40 - 20, v = 130 + r() * 125;
    g.strokeStyle = `rgb(${v | 0},${v | 0},${v * .85 | 0})`; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x, 256 - h * .6, x + l, 256 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, col) { const o = this.p.length / 3; for (const [v, uv, i] of [[a, [0, 0], 0], [b, [1, 0], 1], [c, [1, 1], 2], [d, [0, 1], 3]]) { this.p.push(v.x, v.y, v.z); const m = Array.isArray(n) ? n[i] : n; this.n.push(m.x, m.y, m.z); this.u.push(...uv); this.c.push(col, col, col); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Crown from leafy cards on ellipsoid lobes; unit height 1.
function crown(seed, cards, lobes, size) {
  const g = new Geo(), r = rng(seed);
  for (let i = 0; i < cards; i++) {
    const L = lobes[i % lobes.length], th = r() * 6.283, y = r() * 1.75 - .75, q = Math.sqrt(Math.max(0, 1 - y * y)), dir = V(Math.cos(th) * q, y, Math.sin(th) * q), k = .62 + r() * .38;
    const p = V(L[0] + dir.x * L[3] * k, L[1] + dir.y * L[4] * k, L[2] + dir.z * L[3] * k), s = size * (.75 + r() * .5);
    const face = V(dir.x + r() - .5, dir.y * .7 + r() * .7 - .1, dir.z + r() - .5).normalize(), u = V(0, 1, 0).cross(face).normalize(), v = face.clone().cross(u), a = r() * 6.283;
    const e = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).multiplyScalar(s / 2), f = u.clone().multiplyScalar(-Math.sin(a)).addScaledVector(v, Math.cos(a)).multiplyScalar(s / 2);
    const n = V(dir.x, dir.y + .35, dir.z).normalize(), sh = lerp(.5, 1.12, clamp((dir.y + .8) / 1.7 * .7 + (k - .6) * .8, 0, 1));
    g.quad(p.clone().sub(e).sub(f), p.clone().add(e).sub(f), p.clone().add(e).add(f), p.clone().sub(e).add(f), n, sh);
  }
  return g.build();
}
function conifer(seed, tiers, base) {
  const g = new Geo(), r = rng(seed);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = lerp(base, .93, t), w = lerp(.2, .035, Math.pow(t, .85)) * (.85 + r() * .3), dr = lerp(.1, .05, t), m = t > .75 ? 4 : 6, o = r() * 6;
    for (let k = 0; k < m; k++) {
      const a = o + k / m * 6.283 + (r() - .5) * .4, c = Math.cos(a), s = Math.sin(a), hw = w * Math.tan(3.3 / m) * 1.05, top = V(0, y + dr * .75, 0), bot = V(c * w, y - dr * .55, s * w), px = V(-s * hw, 0, c * hw), n = V(c, .75, s).normalize();
      g.quad(bot.clone().add(px), bot.clone().sub(px), top.clone().addScaledVector(px, -.25), top.clone().addScaledVector(px, .25), n, .5 + .6 * t + r() * .18);
    }
  }
  for (let k = 0; k < 2; k++) { const px = k ? V(.03, 0, 0) : V(0, 0, .03), t = V(0, 1.02, 0), b = V(0, .86, 0); g.quad(b.clone().sub(px), b.clone().add(px), t.clone().add(px), t.clone().sub(px), V(0, 1, 0), 1.1); }
  return g.build();
}
function tuft() { const g = new Geo(); for (let k = 0; k < 2; k++) { const a = k * 1.57 + .4, c = Math.cos(a) * .5, s = Math.sin(a) * .5; g.quad(V(-c, -.05, -s), V(c, -.05, s), V(c * 1.1, .95, s * 1.1), V(-c * 1.1, .95, -s * 1.1), V(0, 1, 0), 1); } return g.build(); }
function rockGeo(seed) { // stack of offset, irregular limestone beds
  const g = new Geo(), r = rng(seed), L = 8;
  for (let l = 0; l < L; l++) {
    const y0 = l * .125 - .12, y1 = y0 + .12 + r() * .05, n = 13, w = lerp(1, .55, l / L) * (.75 + r() * .4), dp = lerp(.6, .28, l / L) * (.8 + r() * .4), ox = (r() - .5) * .55, oz = -l * .06, pr = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = .66 + r() * .5; pr.push([ox + Math.cos(a) * w * k, oz + Math.sin(a) * dp * k]); }
    for (let i = 0; i < n; i++) { const a = pr[i], b = pr[(i + 1) % n], nn = V(b[1] - a[1], .25, -(b[0] - a[0])).normalize(), q = .82 + r() * .3, in_ = .93; g.quad(V(b[0] * in_, y0, b[1] * in_), V(a[0] * in_, y0, a[1] * in_), V(a[0], y1, a[1]), V(b[0], y1, b[1]), nn.negate().setY(.15), q); g.quad(V(a[0], y1, a[1]), V(ox, y1 + .03, oz), V(ox, y1 + .03, oz), V(b[0], y1, b[1]), V(0, 1, 0), 1.12); }
  }
  const b = g.build(), p = b.attributes.position, uv = b.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * .45 + p.getZ(i) * .45, p.getY(i) * .4 + p.getZ(i) * .1); b.computeVertexNormals(); return b;
}

export const PAL = {
  leaf: [0x6b703c, 0x767a40, 0x5c6638, 0x807d46, 0x545f38, 0x6c6c3c], olive: [0x857b48, 0x8f8049, 0x747040], yellow: [0xb3a24a, 0xc2a83e, 0x9c9446], chestnut: [0x747a38, 0x7c7e3c],
  autumn: [0x97773f, 0x8a663c, 0xa38649], pine: [0x465a40, 0x3c5040, 0x4f6446, 0x3a4c3c], vine: [0x6f8a34, 0x7c933a, 0x5f7a2e], ivy: [0x5f7230, 0x73803a, 0x8a8a40],
};
const items = { tree: [], big: [], bush: [], tall: [], fir: [], fir2: [], tuft: [], rock: [], rock2: [], trunk: [] };
const R = rng(31), pick = a => a[(R() * a.length) | 0];
const put = (kind, x, y, z, sx, sy, col, ry = R() * 6.283) => items[kind].push([x, y, z, sx, sy, col, ry]);
const tone = (hex, v = .3) => new THREE.Color(hex).multiplyScalar((1 - v / 2 + R() * v) * 1.9);

export function tree(x, z, h = 11, pal = 'leaf', w = 1, y = height(x, z)) {
  const kind = h > 13 ? 'big' : w < .8 ? 'tall' : 'tree'; put(kind, x, y, z, h * w, h, tone(pick(PAL[pal]))); put('trunk', x, y - .5, z, h * .035 * w, h * .55, new THREE.Color(0x5a4632));
}
export function fir(x, z, h = 10, y = height(x, z)) { put(R() < .5 ? 'fir' : 'fir2', x, y, z, h * (.95 + R() * .3), h, tone(pick(PAL.pine), .4)); put('trunk', x, y - .5, z, h * .022, h * .7, new THREE.Color(0x54402e)); }
export function pine(x, z, h = 14, y = height(x, z)) { put('fir2', x, y + h * .3, z, h * .8, h * .72, tone(0x4f6a40)); put('trunk', x, y - .5, z, h * .022, h * .8, new THREE.Color(0x7a5236)); }
export function bush(x, z, s = 3, pal = 'leaf', y = height(x, z)) { put('bush', x, y - s * .12, z, s, s * (.7 + R() * .3), tone(pick(PAL[pal]))); }
export function rock(x, z, w = 9, h = 5, ry = 0, y = height(x, z)) { put(R() < .5 ? 'rock' : 'rock2', x, y - h * .22, z, w / 2, h * 1.15, tone(0xc9c0ab, .2), ry + (R() - .5) * .3); }
export function grass(x, z, s, col, y = height(x, z)) { put('tuft', x, y, z, s * 1.2, s, tone(col)); }

const free = (x, z, r, bits = 255) => { for (let a = 0; a < 6.28; a += 1.05) if (occupied(x + Math.cos(a) * r, z + Math.sin(a) * r, bits)) return false; return !occupied(x, z, bits); };
// Random planting inside a polygon.
export function scatter(poly, n, r, fn, bits = 255) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
  for (let i = 0; i < n; i++) { const x = a + R() * (b - a), z = c + R() * (d - c); if (inside(poly, x, z) && free(x, z, r, bits)) fn(x, z, R); }
}
export function along(pts, step, jit, fn) { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) { const t = (k + R() * .6) / n; fn(a[0] + (b[0] - a[0]) * t + (R() - .5) * jit, a[1] + (b[1] - a[1]) * t + (R() - .5) * jit, R); } } }

export function buildNature(rockMap, density = 1) {
  const grp = new THREE.Group(), leaf = leafTex(0), ndl = leafTex(1), gr = leafTex(2);
  const mk = (map, side = THREE.DoubleSide, at = .42) => { const m = new THREE.MeshLambertMaterial({ map, alphaTest: at, side, vertexColors: true }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); }; return m; };
  const mL = mk(leaf), mN = mk(ndl, THREE.DoubleSide, .35), mG = mk(gr, THREE.DoubleSide, .4), mR = new THREE.MeshLambertMaterial({ map: rockMap, vertexColors: true, side: THREE.DoubleSide }), mT = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const lobes = [[0, .66, 0, .3, .3], [.16, .5, .08, .22, .2], [-.15, .53, .1, .22, .2], [.02, .48, -.17, .22, .2]], bl = [[0, .62, 0, .3, .33], [.17, .45, .1, .24, .24], [-.18, .46, .08, .24, .24], [.03, .43, -.19, .24, .24], [.02, .4, .19, .23, .22]];
  const trunk = new THREE.CylinderGeometry(.5, 1, 1, 5, 1, true); trunk.translate(0, .5, 0);
  const defs = {
    tree: [crown(1, 74, lobes, .27), mL], big: [crown(2, 230, bl, .19), mL], tall: [crown(3, 60, [[0, .72, 0, .2, .24], [.08, .48, .05, .22, .2], [-.09, .5, 0, .2, .2], [0, .3, .05, .17, .14]], .28), mL],
    bush: [crown(4, 20, [[0, .4, 0, .36, .38]], .56), mL], fir: [conifer(5, 11, .1), mN], fir2: [conifer(6, 9, .16), mN], tuft: [tuft(), mG], rock: [rockGeo(7), mR], rock2: [rockGeo(8), mR], trunk: [trunk, mT],
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0);
  for (const [k, list0] of Object.entries(items)) {
    const list = k === 'tuft' && density < 1 ? list0.filter((_, i) => i % 10 < density * 10) : list0, cells = {};
    for (const it of list) (cells[(it[0] > 60 ? 1 : 0) + (it[2] > 90 ? 2 : it[2] > -110 ? 4 : 0)] ||= []).push(it);
    for (const c of Object.values(cells)) {
      const im = new THREE.InstancedMesh(defs[k][0], defs[k][1], c.length);
      c.forEach((t, i) => { const s = k[0] === 't' && k[1] === 'r' && k.length === 5 ? [t[3], t[4], t[3]] : [t[3], t[4], t[3]]; M.compose(V(t[0], t[1], t[2]), Q.setFromAxisAngle(Y, t[6]), V(...s)); im.setMatrixAt(i, M); im.setColorAt(i, t[5]); });
      im.castShadow = k !== 'tuft'; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im);
    }
  }
  return grp;
}
