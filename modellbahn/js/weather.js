// Showers: falling streaks in a box that travels with the camera. And the windows, which light up one by one.
import * as THREE from 'three';
import { rng } from './util.js';
export function rain(n) {
  const r = rng(17), p = [], e = []; for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; p.push(...a, ...a); e.push(0, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, on: { value: 0 }, eye: { value: new THREE.Vector3() }, n: { value: 0 } },
    vertexShader: 'attribute float e; uniform float t, on; uniform vec3 eye; varying float a; void main(){ vec3 B = vec3(64., 44., 64.), v = vec3(5., -58., 3.); vec3 q = fract(position + v * t / B - eye / B) - .5; vec3 p = q * B + eye + v * .017 * e; vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z; a = step(fract(position.x * 37.7), on) * smoothstep(1.5, 5., d) * (1. - smoothstep(20., 32., length(q * B))) * mix(.34, .05, e); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying float a; uniform float n; void main(){ gl_FragColor = vec4(mix(vec3(.74, .79, .85), vec3(.34, .38, .48), n), a); }' });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 7; o.visible = false; return o;
}
// Every window gets a number of its own; it is lit once the share of lit windows has passed that number. Vehicles are always lit.
export function windows(scene, mat, lit, fixed) {
  scene.traverse(o => { if (!o.isMesh || o.material !== mat) return; const p = o.geometry.attributes.position, w = new Float32Array(p.count); let x = 1e9, y = 0, z = 0, id = 0; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i); if ((a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2 > 5) { x = a; y = b; z = c; const s = Math.sin(a * 12.99 + b * 78.2 + c * 37.7) * 43758.5; id = s - Math.floor(s); } w[i] = id; } let q = o; while (q && !fixed.has(q)) q = q.parent; if (!q) w.fill(0); o.geometry.setAttribute('aw', new THREE.BufferAttribute(w, 1)); });
  mat.customProgramCacheKey = () => 'win'; mat.onBeforeCompile = s => { s.uniforms.lit = lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aw; flat varying float vw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvw = aw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vw; uniform float lit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= step(vw, lit) * (.7 + .5 * fract(vw * 7.3)) * mix(vec3(1.), vec3(1., 1.12, 1.3), fract(vw * 3.1) * .7);'); };
}
