// How things are lit: photo textures, soft occlusion from a height map of the finished scene,
// pools of lamp light, image-based light, and the static-grass fur on the meadows.
import * as THREE from 'three';
import { OPEN } from './open.js';

export const photo = {}; // name -> texture cut from the reference photos, neutralised to a mean of .42 linear
export async function loadPhotos(aniso) {
  const L = new THREE.TextureLoader(), names = ['gravel', 'sand', 'asphalt', 'grass', 'soil', 'rubble', 'stone', 'rock', 'tile', 'slate', 'plank', 'coal', 'cobble', 'pine', 'ply'];
  await Promise.all([...names.map(n => [n, n + '.jpg']), ['leaf', 'leaf.webp'], ['needle', 'needle.webp']].map(async ([n, f]) => {
    const t = await L.loadAsync('img/tex/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = names.includes(n) ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; photo[n] = t;
  }));
}

const stain = () => { const n = 128, d = new Uint8Array(n * n * 4), g = [4, 8, 16, 32, 64].map(c => [c, Float32Array.from({ length: c * c }, (_, i) => { const x = Math.sin(i * 12.9898 + c * 78.233) * 43758.5453; return x - Math.floor(x); })]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = .5; for (const [c, t] of g) { const X = x / n * c, Y = y / n * c, i = X | 0, j = Y | 0, u = X - i, w = Y - j, q = (p, r) => t[(p % c) + (r % c) * c]; v += a * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w); a *= .6; } d.fill(Math.min(255, v / 1.153 * 255), (y * n + x) * 4, (y * n + x) * 4 + 3); d[(y * n + x) * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
export const U = { dirt: { value: stain() }, hTex: { value: null }, hm: { value: 0 }, aoK: { value: 1 }, pool: { value: 1 }, head: { value: 0 }, eve: { value: 0 }, cave: { value: 0 } };
// The same picture for less work: lamps are only added up at dusk, the soft edge of a shadow only where there is an edge, and matt surfaces read the sky once.
const swap = (s, a, b) => { if (!s.includes(a)) console.warn('shader part not found:', a.slice(0, 60)); return s.replace(a, b); };
const LIGHTS = (() => { let s = THREE.ShaderChunk.lights_fragment_begin; const a = s.indexOf('#pragma unroll_loop_start'), end = '#pragma unroll_loop_end', b = s.indexOf(end) + end.length;
  s = s.slice(0, a) + 'if (eve > .001) {\n' + s.slice(a, b).replace('RE_Direct( directLight', 'if (directLight.visible) RE_Direct( directLight') + '\n}' + s.slice(b);
  return swap(s, '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', '( receiveShadow && dot( geometryNormal, directLight.direction ) > 0. ) ? getShadow( directionalShadowMap'); })();
const MAPS = swap(THREE.ShaderChunk.lights_fragment_maps, 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'if (material.roughness > .86) radiance += iblIrradiance * RECIPROCAL_PI; else radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );');
const SHADE = (() => { const s = THREE.ShaderChunk.shadowmap_pars_fragment, a = s.indexOf('shadow = (', s.indexOf('defined( SHADOWMAP_TYPE_PCF_SOFT )')), e = '* ( 1.0 / 9.0 );', b = s.indexOf(e, a) + e.length, tap = (x, y) => `texture2DCompare( shadowMap, uv + texelSize * vec2( ${x}, ${y} ), shadowCoord.z )`;
  return s.slice(0, a) + `float k5 = ${[['-1.', '-1.'], ['2.', '-1.'], ['-1.', '2.'], ['2.', '2.'], ['.5', '.5']].map(q => tap(...q)).join(' + ')};
  if (k5 < .5) shadow = 0.; else if (k5 > 4.5) shadow = 1.;
  #ifdef LEAF
  else shadow = k5 * .2;
  #else
  else if (dot(vViewPosition, vViewPosition) > 48400.) shadow = k5 * .2; else ` + s.slice(a, b) + '\n#endif\n' + s.slice(b); })();
// foliage and bare ground have no gloss worth computing: plain diffuse light with the average of what the gloss added
const FOLIAGE = `#undef RE_Direct\n#undef RE_IndirectSpecular\n#define RE_Direct(l, p, n, v, c, m, r) { vec3 q = saturate(dot(n, l.direction)) * l.color; r.directDiffuse += q * BRDF_Lambert(m.diffuseColor); r.directSpecular += q * .0045; }\n#define RE_IndirectSpecular(a, i, c, p, n, v, d, m, r) { r.indirectDiffuse += i * RECIPROCAL_PI * m.diffuseColor * .98; r.indirectSpecular += i * RECIPROCAL_PI * .018; }\n`;
const BOX = [-222, -262, 464, 524]; // x0, z0, width, depth covered by the height map
const POOLS = [[165, -95], [172, 40], [118, 150], [60, 225], [-70, 228], [0, -205], [118, -200], [-135, -150], [-150, -70]];
const VERT = `
vec4 aoW = vec4(transformed, 1.);
#ifdef USE_INSTANCING
aoW = instanceMatrix * aoW;
#endif
vAO = (modelMatrix * aoW).xyz; vOb = transformed;`;
const FRAG = `
float aoV = 1., aoP = 1.;
{
  vec2 q = (vAO.xz + (vec4(normalize(vNormal), 0.) * viewMatrix).xz * ${OPEN ? '1.7' : '1.9'} - vec2(${BOX[0]}., ${BOX[1]}.)) / vec2(${BOX[2]}., ${BOX[3]}.);
  if (vAO.y > -8. && q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) {
    vec3 h = texture2D(hTex, q).rgb - vAO.y;
    vec3 o = clamp((h - vec3(.12, .3, .9)) / vec3(1.5, 4.2, 13.), 0., 1.);
    aoV = mix(1., (1. - .52 * o.x) * (1. - .55 * o.y) * (1. - .45 * o.z), aoK);
  }
  ${OPEN ? '' : `float l = 0.; ${POOLS.map(p => `l += exp(-dot(vAO.xz - vec2(${p[0]}., ${p[1]}.), vAO.xz - vec2(${p[0]}., ${p[1]}.)) / 5200.);`).join(' ')}
  aoP = mix(1., .66 + .5 * min(l, 1.1), pool);`}
}
reflectedLight.indirectDiffuse *= aoV * mix(1., aoP, .6); reflectedLight.indirectSpecular *= aoV * aoV;
reflectedLight.directDiffuse *= mix(1., aoV, .45) * aoP; reflectedLight.directSpecular *= aoV * aoP;
reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.3, .28, .25) * cave * (.6 + .4 * vNormal.y);
{ vec3 q = -vViewPosition; float d = length(q), c = smoothstep(.72, .98, dot(q / d, vec3(0., -.06, -.998))); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .93, .8) * head * c * 34. / (90. + d * d) * (.3 + .7 * abs(dot(normalize(vNormal), q / d))); }`;
// Adds occlusion and the height-map pass to a lit material. Safe to call twice.
export function patch(m) {
  if (m.userData.look || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return m;
  m.userData.look = true; const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAO, vOb;').replace('#include <project_vertex>', VERT + '\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAO; varying vec3 vOb;' + (m.userData.leaf ? '\n#define LEAF\n' : '\n') + 'uniform sampler2D hTex, dirt; uniform float hm, aoK, pool, head, cave;' + (s.fragmentShader.includes('uniform float eve') ? '' : '\nuniform float eve;'))
      .replace('#include <lights_fragment_begin>', (m.userData.leaf || m.userData.matt ? FOLIAGE : '') + LIGHTS).replace('#include <lights_fragment_maps>', MAPS).replace('#include <shadowmap_pars_fragment>', SHADE)
      .replace('#include <aomap_fragment>', FRAG).replace('#include <color_fragment>', `#include <color_fragment>
${m.userData.clean ? '' : `vec3 oX = dFdx(vOb), oY = dFdy(vOb); bool nigh = dot(vViewPosition, vViewPosition) < 160000.; // grain finer than a pixel is left out
{ float s1 = .5, s2 = .47; if (nigh) { s1 = textureGrad(dirt, vOb.xy * .037 + vOb.z * .023, oX.xy * .037 + oX.z * .023, oY.xy * .037 + oY.z * .023).r; s2 = textureGrad(dirt, vOb.zy * .19 + vOb.x * .11, oX.zy * .19 + oX.x * .11, oY.zy * .19 + oY.x * .11).r; } diffuseColor.rgb *= .74 + .3 * s1 + .22 * s2; diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.34, .29, .23), diffuseColor.rgb * 1.7 + .012), .3 * smoothstep(.45, .75, s2)); }`}`).replace('#include <lights_physical_fragment>', `${m.userData.clean ? '' : `{ float up = smoothstep(.45, .95, (vec4(normal, 0.) * viewMatrix).y), g1 = .5, g2 = .5; if (nigh && up > 0.) { g1 = textureGrad(dirt, vOb.xz * .31, oX.xz * .31, oY.xz * .31).r; g2 = textureGrad(dirt, vOb.xz * .06 + .4, oX.xz * .06, oY.xz * .06).r; } float du = up * (.03 + .24 * g1 * g2) * smoothstep(0., .03, dot(diffuseColor.rgb, vec3(.33))); diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.36, .32, .26), diffuseColor.rgb * 2.6 + .006), du); roughnessFactor = mix(roughnessFactor, .95, min(1., du * 2.2)); } // dust settles on whatever faces up
`}#include <lights_physical_fragment>`).replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (hm > .5) gl_FragColor = vec4(vAO.y, vAO.y, vAO.y, 1.);');
  };
  m.customProgramCacheKey = () => key + '|look' + (m.userData.clean ? 'c' : '') + (m.userData.leaf ? 'l' : '') + (m.userData.matt ? 'm' : ''); m.needsUpdate = true; return m;
}

// Render world height from above, then blur it at three radii into r, g, b.
export function bakeHeights(renderer, scene, hide) {
  const W = 1024, H = 1152, o = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }, a = new THREE.WebGLRenderTarget(W, H, o), t = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false }), b = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-BOX[2] / 2, BOX[2] / 2, BOX[3] / 2, -BOX[3] / 2, 1, 400), cx = BOX[0] + BOX[2] / 2, cz = BOX[1] + BOX[3] / 2;
  cam.position.set(cx, 260, cz); cam.up.set(0, 0, 1); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
  const vis = hide.map(h => h.visible); hide.forEach(h => { h.visible = false; }); const bg = scene.background; scene.background = null; const su = renderer.shadowMap.enabled;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; U.hTex.value = black; U.hm.value = 1;
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(new THREE.Color(-9, -9, -9), 1); renderer.shadowMap.enabled = su;
  renderer.setRenderTarget(a); renderer.clear(); renderer.render(scene, cam); U.hm.value = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, last: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -12; i <= 12; i++) { float f = float(i) / 12., g = exp(-f * f * 3.); vec2 q = d * f; s += g * vec3(texture2D(t, v + q * 1.5).r, texture2D(t, v + q * 5.).g, texture2D(t, v + q * 17.).b); w += g; } gl_FragColor = vec4(s / w, 1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
  // the camera looks down with +z up on screen, which mirrors x; undo that while copying
  mat.uniforms.t.value = a.texture; mat.uniforms.d.value.set(1 / BOX[2], 0); renderer.setRenderTarget(t); renderer.render(qs, cam);
  mat.uniforms.t.value = t.texture; mat.uniforms.d.value.set(0, 1 / BOX[3]); renderer.setRenderTarget(b); renderer.render(qs, cam);
  const flip = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false }); const fm = new THREE.ShaderMaterial({ uniforms: { t: { value: b.texture } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: mat.vertexShader, fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, vec2(1. - v.x, v.y)).rgb, 1.); }' });
  quad.material = fm; renderer.setRenderTarget(flip); renderer.render(qs, cam);
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); scene.background = bg; hide.forEach((h, i) => { h.visible = vis[i]; }); a.dispose(); t.dispose(); b.dispose(); mat.dispose(); fm.dispose();
  U.hTex.value = flip.texture;
}

// Image-based light: a warm timber attic with bright spots along the ridge.
export function roomEnv(renderer) {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box(46, .2, 52, 0, -6, 0, 0x8a7a62, .6); for (const q of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(27, 52), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb79470).multiplyScalar(1.0), side: THREE.DoubleSide })); m.rotation.set(-Math.PI / 2, 0, 0); const g = new THREE.Group(); g.add(m); g.rotation.z = -q * .5; g.position.set(q * 11, 9, 0); s.add(g); }
  for (const z of [-26, 26]) box(46, 24, .2, 0, 3, z, 0xe2d8c4, .85); box(.2, 16, 52, -23, 0, 0, 0xcdb898, .6); box(.2, 16, 52, 23, 0, 0, 0xa8c0d8, .75);
  box(7, .2, 9, 9, 9.6, -6, 0xf2f6ff, 5); box(7, .2, 9, -9, 9.6, 1, 0xf2f6ff, 3);
  for (const [x, z] of [[8, -15], [8, -12], [8, 1], [8, 4], [8, 9], [6, 18], [-1, -18]]) box(.9, .5, .9, x, 8.4, z, 0xfff0dc, 70);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .03).texture; p.dispose(); return t;
}
