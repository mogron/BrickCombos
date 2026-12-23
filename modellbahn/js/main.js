import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { initMaterials, mats, Kit, clamp, OPEN } from './util.js';
import { makePaths, offGround } from './layout.js';
import { buildTrack } from './track.js';
import { computeHeights, buildTerrain, setOuter, height } from './terrain.js';
import { buildScenery, setKit } from './scenery.js';
import { buildNature } from './nature.js';
import { buildRoom, ceil } from './room.js';
import { lampPts } from './buildings.js';
import { Sim, buildFleet, TURNOUTS } from './sim.js';
import { loadPhotos, patch, bakeHeights, roomEnv, U } from './look.js';
import { Sound } from './sound.js';
import { buildUnderground } from './underground.js';
import { Life } from './life.js';
import { shapeWorld, buildWorld, worldY, sky, skyEnv } from './world.js';

const $ = id => document.getElementById(id), tick = () => new Promise(r => setTimeout(r, 0)), q = new URLSearchParams(location.search);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } } };
const step = async (p, m) => { $('msg').textContent = m; $('bar').firstChild.style.width = p + '%'; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };

async function start() {
  const canvas = $('view'), coarse = matchMedia('(pointer:coarse)').matches; let hq = (store.get('mb-hq') ?? (coarse ? '0' : '1')) === '1'; $('hq').checked = hq;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b1410);
  const cam = new THREE.PerspectiveCamera(50, 1, 1, OPEN ? 5000 : 1600), ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = 8; ctl.maxDistance = 900; ctl.zoomSpeed = .8; ctl.maxPolarAngle = Math.PI * .62;
  await step(8, 'Laying track…'); await loadPhotos(Math.min(hq ? 8 : 4, renderer.capabilities.getMaxAnisotropy())); initMaterials(hq); const P = makePaths(); await tick();
  await step(18, 'Shaping the hills…'); computeHeights(P); await tick();
  await step(34, 'Building the towns…'); const k = new Kit(11), dyn = { sem: [], barrier: [] }; setKit(k); buildScenery(k, P, dyn); await tick();
  await step(52, 'Painting roads and meadows…'); if (OPEN) { shapeWorld(); setOuter(worldY); } scene.add(buildTerrain(P, hq)); await tick();
  let world; if (OPEN) { await step(60, 'Laying out the countryside…'); await tick(); world = buildWorld(hq); scene.add(world); }
  await step(68, 'Planting trees…'); scene.add(buildNature(mats.rock, hq ? 1 : .55)); if (world) scene.add(world.userData.trees()); await tick();
  await step(80, OPEN ? 'Hanging up the sky…' : 'Furnishing the attic…'); scene.add(k.build(), buildTrack(P)); const room = OPEN ? { grp: new THREE.Group(), up: new THREE.Group() } : buildRoom(new THREE.TextureLoader()); const dome = OPEN ? sky() : null; if (dome) { scene.add(dome); scene.fog = new THREE.FogExp2(0xc3d3e0, .00052); } scene.add(room.grp, room.up); await tick();
  await step(86, 'Digging the tunnels…'); const deep = buildUnderground(P); scene.add(deep); await tick();
  await step(90, 'Putting trains on the rails…'); const sim = new Sim(P, scene, dyn); buildFleet(sim); const life = OPEN ? new Life(scene, sim, hq) : null;

  // light: warm room spots by default, dim room with lit windows in the evening
  const hemi = new THREE.HemisphereLight(0xfff5e8, 0xb8a288, .5), sun = new THREE.DirectionalLight(0xffecd2, 2.6); sun.position.set(-70, 330, 40); sun.target.position.set(10, 0, 0); sun.castShadow = true; const S = sun.shadow; S.mapSize.set(4096, 4096); const m = Math.min(4096, renderer.capabilities.maxTextureSize); S.mapSize.set(m, m); S.camera.left = -262; S.camera.right = 262; S.camera.top = 235; S.camera.bottom = -235; S.camera.near = 60; S.camera.far = 480; S.bias = -.0006; S.normalBias = .16; S.radius = 2; sun.up.set(1, 0, 0);
  if (OPEN) { sun.position.set(-440, 500, 400); sun.up.set(0, 1, 0); S.camera.left = S.camera.bottom = -400; S.camera.right = S.camera.top = 400; S.camera.near = 150; S.camera.far = 1500; S.bias = -.0005; S.normalBias = .3; hemi.groundColor.setHex(0x7c7a52); }
  scene.add(hemi, sun, sun.target);
  const pts = [[114, 17, -98, 95], [157, 14, -10, 110], [30, 24, -196, 90], [40, 42, 222, 120], [-135, 20, -110, 110], [170, 20, 90, 100]].map(([x, y, z, d]) => { const l = new THREE.PointLight(0xffb566, 0, d, 1.1); l.position.set(x, y, z); scene.add(l); return l; });
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(lampPts.flatMap(p => p.slice(0, 3)), 3)); const gc = document.createElement('canvas'); gc.width = gc.height = 64; { const g = gc.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,226,170,1)'); r.addColorStop(.2, 'rgba(255,190,110,.5)'); r.addColorStop(1, 'rgba(255,160,70,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const gm = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(gc), size: 9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), glow = new THREE.Points(gg, gm); scene.add(glow);
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60), 3)); const hm = gm.clone(); hm.size = 5; const heads = new THREE.Points(hg, hm); heads.frustumCulled = false; scene.add(heads);
  const skies = room.grp.children.filter(o => o.name === 'sky'); let night = 0, nightT = 0;
  const setLight = n => { hemi.intensity = .55 - .45 * n; scene.environmentIntensity = 1.25 - 1.17 * n; U.pool.value = 1 - n; hemi.color.setHex(0xf6f6ff).lerp(new THREE.Color(0x7f93c8), n); sun.intensity = 2.9 - 2.7 * n; sun.color.setHex(0xfff6ea).lerp(new THREE.Color(0x93a8dc), n); mats.win.emissiveIntensity = n * 1.5; mats.lamp.emissiveIntensity = .35 + n * 2; glow.visible = n > .02; gm.opacity = n * .85; hm.opacity = .25 + n * .75; pts.forEach(p => p.intensity = n * 130); renderer.toneMappingExposure = .82 + n * .43; for (const s of skies) { s.material.emissiveIntensity = s.material.userData.day * (1 - n * .92); } sim.smoke.mat.uniforms.c.value.setScalar(.86 - n * .6); if (OPEN) { U.pool.value = 0; hemi.intensity = .5 - .3 * n; hemi.color.setHex(0xcfe0f4).lerp(new THREE.Color(0x5a70b0), n); scene.environmentIntensity = 1 - .93 * n; sun.intensity = 3.5 - 3.1 * n; sun.color.setHex(0xfff0d6).lerp(new THREE.Color(0x8aa0e0), n); dome.material.uniforms.n.value = n; scene.fog.color.setHex(0xc3d3e0).lerp(new THREE.Color(0x191a26), n); } };
  setLight(0);
  scene.environment = OPEN ? skyEnv(renderer) : roomEnv(renderer); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(patch); });

  let lean = 0; const furs = []; scene.traverse(o => { if (o.name === 'fur') { o.geometry.computeBoundingSphere(); furs.push(o); } }); const size = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, hq ? 2 : 1.25); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = clamp(46 * Math.pow(1.5 / cam.aspect, .55), 40, 74); // On a phone the open panel covers the lower part: centre the picture in what stays free.
    const pn = $(document.body.dataset.tab), top = pn && w <= 760 && h > 560 ? pn.getBoundingClientRect().top : 0, dy = top > 0 ? Math.max(0, (h - top) / 2 - 50) : 0; if (dy) cam.setViewOffset(w, h, 0, Math.round(dy), w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); sim.smoke.mat.uniforms.px.value = h * pr / (2 * Math.tan(cam.fov * Math.PI / 360)); };
  addEventListener('resize', size); size();

  // ---- viewpoints
  const VIEWS = { Overview: OPEN ? [[-250, 210, 300], [30, 0, -30]] : [[-20, 96, 40], [150, 0, -110]], ...(OPEN ? { Lake: [[-88, 22, -70], [30, 0, 30]], Castle: [[60, 96, -330], [150, 70, -425]], 'River town': [[-290, 40, 60], [-430, 4, -40]], Fair: [[-41, 13, 8], [-71, 5.5, -21]], Football: [[20, 13, 111], [20, 0, 82]], 'Bus tour': [[0, 0, 0], [0, 0, 0]] } : {}), Station: [[66, 36, -111], [138, 5, -111]], Viaduct: [[92, 30, -140], [152, 10, -218]], Warehouse: [[108, 32, 60], [196, 6, 92]], Langenburg: [[34, 60, 104], [36, 24, 232]], Schlechtbach: [[8, 46, -128], [2, 15, -214]], Vineyard: [[58, 48, -150], [56, 22, -228]], Depot: [[-84, 34, -72], [-146, 2, -148]], Staging: [[-100, 40, 96], [-206, 0, 30]], 'Hidden halt': [[-25.6, 4.7, 241.6], [-9, 3, 244.6]], Grotto: [[-34, 5, -243.4], [-18, 3.2, -237.4]], 'Spiral shaft': [[8.6, 9.4, 200], [-14, 6.5, 176]], 'Hidden yard': [[-182, 11, 222], [-140, 4, 238]], 'From above': [[10, 620, 260], [10, 0, 10]] };
  let tween = null, mode = '', sel = sim.trains[0]; const vb = {};
  const goTo = (p, t, ms = 1400) => { setMode(''); if (matchMedia('(prefers-reduced-motion:reduce)').matches) ms = 1; tween = { a: cam.position.clone(), b: new THREE.Vector3(...p), c: ctl.target.clone(), d: new THREE.Vector3(...t), t: 0, ms }; };
  for (const [n, [p, t]] of Object.entries(VIEWS)) { const b = vb[n] = document.createElement('button'); b.className = 'pl'; b.textContent = n; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { if (n === 'Bus tour') setMode('bus'); else goTo(p, t); mark(n); }; $('views').append(b); }
  const mark = n => { for (const [k2, b] of Object.entries(vb)) b.setAttribute('aria-pressed', k2 === n); };
  function setMode(m2) { mode = m2; $('fol').setAttribute('aria-pressed', m2 === 'follow'); $('rid').setAttribute('aria-pressed', m2 === 'cab'); ctl.enabled = m2 !== 'cab'; ctl.minDistance = m2 === 'follow' ? 14 : 8; if (m2) { tween = null; mark(''); fresh = true; } cam.near = m2 === 'cab' ? .5 : 1; cam.updateProjectionMatrix(); }
  let fresh = false; { const v = VIEWS[q.get('view')] || VIEWS.Overview; cam.position.set(...v[0]); ctl.target.set(...v[1]); mark(q.get('view') || 'Overview'); }
  ctl.addEventListener('start', () => { tween = null; if (mode === 'bus') setMode(''); mark(''); });

  // ---- throttle
  const who = $('who'); sim.trains.forEach((t, i) => who.add(new Option(t.name, i)));
  const pick = t => { sel = t; who.value = t.id; $('thr').value = Math.round(t.set * 100); $('sta').setAttribute('aria-pressed', t.stops); $('dir').textContent = t.dir > 0 ? 'Reverse' : 'Forward'; fresh = true; };
  who.onchange = () => pick(sim.trains[+who.value]); $('thr').oninput = e => { sel.set = e.target.value / 100; }; const halt = () => { sel.set = 0; $('thr').value = 0; };
  $('stop').onclick = halt; $('dir').onclick = () => { if (Math.abs(sel.v) > 2) { halt(); sel.turn = true; } else flip(sel); }; const flip = t => { t.dir *= -1; t.done = null; t.wait = 0; t.flip = false; if (t === sel) $('dir').textContent = t.dir > 0 ? 'Reverse' : 'Forward'; };
  $('sta').onclick = () => { sel.stops = !sel.stops; if (!sel.stops) sel.wait = Math.min(sel.wait, .1); $('sta').setAttribute('aria-pressed', sel.stops); }; $('fol').onclick = () => setMode(mode === 'follow' ? '' : 'follow'); $('rid').onclick = () => { if (mode === 'cab') { setMode(''); goTo(...VIEWS.Overview); mark('Overview'); } else setMode('cab'); };
  const snd = new Sound(); $('snd').onclick = () => $('snd').setAttribute('aria-pressed', snd.toggle()); $('whi').onclick = () => { if (!snd.on) $('snd').click(); snd.whistle(sel); if (sel.cars[0].v.chim) for (let i = 0; i < 6; i++) sim.smoke.emit(new THREE.Vector3(sel.cars[0].v.chim[0] - 4, sel.cars[0].v.chim[1], 0).applyMatrix4(sel.cars[0].g.matrixWorld), 10); };
  sim.onPuff = t => { if (t === sel) snd.chuff(t.v); };
  $('night').onclick = () => { nightT = nightT ? 0 : 1; $('night').setAttribute('aria-pressed', !!nightT); }; $('help').onclick = () => $('info').showModal(); $('close').onclick = () => $('info').close(); $('hq').onchange = e => { hq = e.target.checked; store.set('mb-hq', hq ? 1 : 0); size(); }; $('attic').checked = !OPEN; $('attic').onchange = e => { store.set('mb-attic', e.target.checked ? 1 : 0); location.reload(); };
  for (const b of $('tabs').children) b.onclick = () => { document.body.dataset.tab = b.dataset.t; for (const c of $('tabs').children) c.setAttribute('aria-pressed', c === b); size(); };
  addEventListener('keydown', e => { if (e.target.matches('input,select') || $('info').open) return; const d = { ArrowUp: .05, ArrowDown: -.05 }[e.key]; if (d) { sel.set = clamp(sel.set + d, 0, 1); $('thr').value = sel.set * 100; e.preventDefault(); } else if (e.key === ' ' && !e.target.matches('button')) { halt(); e.preventDefault(); } else if (e.key === 'h' || e.key === 'H') $('whi').click(); });

  // ---- track plan
  const NS = 'http://www.w3.org/2000/svg', el = (n, a, par = $('map')) => { const e = document.createElementNS(NS, n); for (const [k2, v] of Object.entries(a)) e.setAttribute(k2, v); par.append(e); return e; }, lines = {};
  for (const [id, e] of Object.entries(sim.E)) { const p = e.p; let vis = '', hid = '', last = null; for (let s = 0; s <= p.len; s += 4) { const a = p.at(Math.min(s, p.len)), h = id === 'MC' || (offGround(id, a[0], a[2]) && !(id === 'BB' || (id === 'UL' && a[0] > 103) || id[0] === 'F' || (id === 'RH' && a[0] < -44) || (id === 'MA' && a[0] < -80))), c = `${a[0].toFixed(1)} ${a[2].toFixed(1)}`; if (h) hid += (last === true ? 'L' : 'M') + c; else vis += (last === false ? 'L' : 'M') + c; last = h; } lines[id] = []; if (hid) lines[id].push(el('path', { class: 't h', d: hid })); if (vis) lines[id].push(el('path', { class: 't', d: vis })); }
  for (const [t, x, y, a] of [['Schlechtbach', 30, -140, 'middle'], ['Langenburg', 20, 200, 'middle'], ['Bahnhof', 140, -60, 'end'], ['Depot', -130, -120, 'middle'], ['Staging', -178, 60, 'start']]) el('text', { x, y, 'text-anchor': a }).textContent = t;
  const swi = {}, SP = { J1: [40, 232], S1: [186, 104], D1: [-190, -62], LE: [112, 152], VW: [-18, -168] };
  for (const [n, T] of Object.entries(TURNOUTS)) { const [x, y] = SP[n], g = el('g', { class: 'sw', tabindex: 0, role: 'button', transform: `translate(${x} ${y})` }); el('circle', { r: 28, fill: '#0000' }, g); const kn = el('circle', { class: 'k', r: 13, fill: '#1d1d21', stroke: '#20140a', 'stroke-width': 2 }, g), ar = el('path', { d: 'M-5 5L0-6L5 5', fill: 'none', stroke: '#fff', 'stroke-width': 3 }, g); const show = () => { const p = sim.pin[n], i = T.opts.indexOf(p); kn.setAttribute('fill', p ? '#c4211b' : '#1d1d21'); ar.setAttribute('d', p ? (i ? 'M-4 -6L5 0L-4 6' : 'M4 -6L-5 0L4 6') : 'M-5 0H5'); g.setAttribute('aria-label', `Turnout to ${T.names.join(' or ')}: ${p ? T.names[i] : 'automatic'}`); }; const go = () => { const i = T.opts.indexOf(sim.pin[n]); sim.pin[n] = i === T.opts.length - 1 ? undefined : T.opts[i + 1]; show(); $('hint').textContent = sim.pin[n] ? `Turnout set to ${T.names[T.opts.indexOf(sim.pin[n])]}.` : 'Turnout back on automatic.'; }; g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { go(); e.preventDefault(); e.stopPropagation(); } }; show(); swi[n] = g; }
  const dots = sim.trains.map(t => { const g = el('g', { class: 'sw' }); el('circle', { r: 22, fill: '#0000' }, g); const c = el('circle', { r: 9, fill: t.color, stroke: '#fff', 'stroke-width': 3 }, g); g.onclick = () => { pick(t); $('hint').textContent = `Driving ${t.name}.`; }; return { g, c }; });

  // ---- loop
  const tmp = new THREE.Vector3(), pv = new THREE.Vector3(); let dark = 0, last = performance.now(), ui = 0, acc = 0, fps = 60, slow = 0;
  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (document.hidden) return; sim.step(dt); if (sel.turn && Math.abs(sel.v) < .3) { sel.turn = false; flip(sel); }
    if (night !== nightT) { night = clamp(night + Math.sign(nightT - night) * dt * 1.2, 0, 1); setLight(night); }
    if (tween) { tween.t += dt * 1000 / tween.ms; const e = tween.t >= 1 ? 1 : tween.t * tween.t * (3 - 2 * tween.t); cam.position.lerpVectors(tween.a, tween.b, e); ctl.target.lerpVectors(tween.c, tween.d, e); if (tween.t >= 1) tween = null; }
    if (mode === 'follow') { const mid = sim.pos(sel, sel.head - Math.min(sel.len * .3, 30)); tmp.set(mid[0], mid[1] + 3, mid[2]); if (fresh) { const c = sel.cars[0].g, d = new THREE.Vector3(sel.cars[0].rev * 16, 0, 0).applyQuaternion(c.quaternion), toC = new THREE.Vector3(10 - tmp.x, 0, -tmp.z).normalize(); cam.position.copy(tmp).addScaledVector(toC, 46).addScaledVector(d, 1.6).setY(tmp.y + 20); ctl.target.copy(tmp); pv.copy(tmp); fresh = false; } cam.position.add(tmp).sub(pv); ctl.target.add(tmp).sub(pv); pv.copy(tmp); }
    if (mode === 'bus') { const b = life.tour, ca = Math.cos(b.a), sa = -Math.sin(b.a); tmp.set(b.x - ca * 17, b.y + 7.5, b.z - sa * 17); tmp.y = Math.max(tmp.y, worldY(tmp.x, tmp.z) + 3); const k = fresh ? 1 : 1 - Math.exp(-dt * 2.6); cam.position.lerp(tmp, k); tmp.set(b.x + ca * 9, b.y + 2.6, b.z + sa * 9); pv.lerp(tmp, fresh ? 1 : 1 - Math.exp(-dt * 4)); fresh = false; ctl.target.copy(pv); cam.lookAt(pv); }
    if (mode === 'cab') { const fwd = sel.dir > 0, c = fwd ? sel.cars[0] : sel.cars[sel.cars.length - 1], x = (fwd ? 1 : -1) * c.rev * (c.v.len / 2 + .6); c.g.updateMatrixWorld(); cam.position.set(x, 4.4, 0).applyMatrix4(c.g.matrixWorld); tmp.set(x + (fwd ? 1 : -1) * c.rev * 17, 3, 0).applyMatrix4(c.g.matrixWorld);
      const ah = fwd ? sel.head + 17 : sel.head - sel.len - 17; if (ah > 0 && ah < sim.total(sel)) { const a = sim.pos(sel, ah); tmp.set(a[0], a[1] + 3.3, a[2]); } if (fresh || pv.distanceTo(tmp) > 14) { pv.copy(tmp); fresh = false; } pv.lerp(tmp, 1 - Math.exp(-dt * 9)); cam.lookAt(pv); ctl.target.copy(pv); } else if (mode !== 'bus') ctl.update();
    { const c = cam.position, un = deep.userData.inside(c.x, c.y, c.z); dark += ((un ? 1 : 0) - dark) * Math.min(1, dt * 3); deep.userData.cull(c, un); U.cave.value = dark * 1.1; U.head.value = mode === 'cab' ? Math.max(dark, night * .55) : 0; }
    if (OPEN) { if (mode !== 'cab' && dark < .5) { const c = cam.position, y = worldY(c.x, c.z) + 1.6; if (c.y < y && !tween && !deep.userData.inside(ctl.target.x, ctl.target.y, ctl.target.z)) c.y = y; } dome.position.copy(cam.position); dome.material.uniforms.t.value = now / 1000; world.userData.tick(now, dt); life.step(dt, cam.position, night, sim.smoke.mat.uniforms.px.value); snd.world(cam.position, dark, night, life, dt); }
    room.up.visible = cam.position.y < ceil(cam.position.x) + 4 && Math.abs(cam.position.z) < 262;
    let n = 0; const hp = hg.attributes.position; for (const t of sim.trains) { const c = t.dir > 0 ? t.cars[0] : t.cars[t.cars.length - 1]; for (const l of c.v.lamps) if (n < 20) { tmp.set(l[0] * (c.v.kind === 'railbus' && t.dir < 0 ? 1 : 1), l[1], l[2]).applyMatrix4(c.g.matrixWorld); hp.setXYZ(n++, tmp.x, tmp.y, tmp.z); } } hg.setDrawRange(0, n); hp.needsUpdate = true;
    if ((ui += dt) > .12) { ui = 0; $('kmh').firstChild.nodeValue = sim.kmh(sel) + ' '; $('stat').textContent = sel.status; if (sel.shuttle || sel.turn === false) $('dir').textContent = sel.dir > 0 ? 'Reverse' : 'Forward'; for (const [id, L] of Object.entries(lines)) { const o = sim.E[id].own; for (const l of L) { l.style.stroke = o ? o.color : ''; l.classList.toggle('own', !!o); } } dots.forEach((d, i) => { const p = sim.pos(sim.trains[i], sim.trains[i].head - 6); d.g.setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[2].toFixed(1)})`); d.c.setAttribute('r', sim.trains[i] === sel ? 13 : 9); }); snd.update(sel, dark); }
    // drop resolution once if the device cannot keep up
    acc += dt; slow++; if (acc > 4) { fps = slow / acc; if ($('fps')) $('fps').textContent = Math.round(fps) + ' frames per second'; acc = slow = 0; if (fps < 25 && !q.has('shot') && !lean) { lean = 1; } else if (fps < 22 && !q.has('shot') && renderer.getPixelRatio() > 1) renderer.setPixelRatio(Math.max(.9, renderer.getPixelRatio() * .75)), size2(); }
    for (const f of furs) f.visible = !lean && cam.position.distanceTo(f.geometry.boundingSphere.center) - f.geometry.boundingSphere.radius < 190; renderer.render(scene, cam);
  };
  const size2 = () => renderer.setSize(innerWidth, innerHeight, false);
  pick(sim.trains[0]); await step(96, 'Switching on the lights…'); bakeHeights(renderer, scene, [deep, room.grp, room.up, sim.smoke.p, glow, heads, ...(dome ? [dome, life.g] : []), ...sim.trains.flatMap(t => t.cars.map(c => c.g))]); renderer.shadowMap.needsUpdate = true; frame(performance.now()); room.up.visible = true;
  $('bar').firstChild.style.width = '100%'; $('load').classList.add('off'); setTimeout(() => $('load').hidden = true, 600); if (innerWidth > 760) document.body.dataset.tab = 'cab'; [...$('tabs').children][0].setAttribute('aria-pressed', 'true'); size();
  window.__mats = mats; window.__sim = { deep, sim, cam, ctl, renderer, scene, goTo, life, worldY, setLight, night: n => { night = nightT = n; setLight(n); }, setMode, pick, height, P, frame }; if (!q.has('shot')) renderer.setAnimationLoop(frame);
}
start().catch(e => { console.error(e); $('msg').textContent = 'The model could not start: ' + e.message + '. It needs a browser with WebGL 2.'; });
