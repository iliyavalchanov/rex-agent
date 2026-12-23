// Rex: Rexie from the app icon, in the colours of the artwork, with a spine that bends, a neck that swallows and a jaw that opens far too wide.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pickOne = (a) => a[(Math.random() * a.length) | 0];
const SP = (r = 1, a = 18, b = 14) => new THREE.SphereGeometry(r, a, b), CO = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n), CY = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), _c = new THREE.Color(), _d = new THREE.Color();
const REST = [[0, 1.42, -3.55], [0, 1.2, -2.45], [0, 1.3, -1.4], [0, 1.52, -.35], [0, 1.6, .42], [0, 1.95, .98], [0, 2.36, 1.16]], RAD = [.012, .13, .31, .58, .6, .43, .4];
const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// cool at the chin and the tail, warm at the top of the snout
const STOP = [[0, '#6fe0ff'], [.13, '#6f9bff'], [.28, '#b25cff'], [.42, '#dd6cea'], [.54, '#f2648f'], [.68, '#ff6426'], [.82, '#ff9a2e'], [1, '#ffe94a']];
const tone = (t, o = _c) => { t = clamp(t); for (let i = 1; i < STOP.length; i++) if (t <= STOP[i][0]) return o.set(STOP[i - 1][1]).lerp(_d.set(STOP[i][1]), (t - STOP[i - 1][0]) / (STOP[i][0] - STOP[i - 1][0])); return o.set(STOP[STOP.length - 1][1]); };
function paint(g, fn) { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); (typeof v === 'number' ? tone(v) : _c.set(v)).toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
let scales; function scaleMap() { if (scales) return scales; const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, S, S); const n = 14, q = S / n; for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) { const x = (i + (j & 1) * .5 + .5) * q, y = (j + .5) * q, k = g.createRadialGradient(x, y, q * .1, x, y, q * .56); k.addColorStop(0, '#c4c4c4'); k.addColorStop(.7, '#9a9a9a'); k.addColorStop(1, '#4a4a4a'); g.fillStyle = k; g.beginPath(); g.arc(x, y, q * .55, 0, 7); g.fill(); } scales = new THREE.CanvasTexture(cv); scales.wrapS = scales.wrapT = THREE.RepeatWrapping; scales.repeat.set(6, 6); scales.anisotropy = 4; return scales; }
export const INK = '#22124f';

// the head: one smooth skin over the snout, the skull and five crest bumps, as in the artwork
const shade = (x, y, z) => .33 + y * .55 + z * .36;
const egg = (x, y, z, a, b, c) => { const k = Math.hypot(x / a, y / b, z / c); return k < 1e-4 ? -Math.min(a, b, c) : k * (k - 1) / Math.hypot(x / a / a, y / b / b, z / c / c); };
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const CREST = Array.from({ length: 5 }, (_, i) => { const a = .06 + i * .5; return [.1 + Math.cos(a) * .6, -.1 - Math.sin(a) * .57, Math.cos(a), Math.sin(a)]; });
function headAt(x, y, z) {
  const Y = y - .11 + (z - .3) * .13; let d = blend(egg(x, Y, z - .47, .575, Y > 0 ? .61 : .36, .84), egg(x, y - .08, z + .1, .54, .59, .55), .22);
  for (const [cy, cz, c, s] of CREST) { const p = y - cy, q = z - cz; d = blend(d, egg(x, p * c - q * s, p * s + q * c, .16, .19, .145), .07); } return d;
}
const surface = (f, t) => { while (t > 0 && f(t) > 0) t -= .03; let a = t, b = t + .03; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; } return a; };
const eyeX = surface((x) => headAt(x, .1, .3), 1); let headG;
function headGeo() {
  if (headG) return headG; const g = SP(1, 104, 72), p = g.attributes.position, n = g.attributes.normal, e = .004;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = surface((k) => headAt(x * k, .1 + y * k, .05 + z * k), 1.6), X = x * t, Y = .1 + y * t, Z = .05 + z * t; p.setXYZ(i, X, Y, Z); const a = headAt(X + e, Y, Z) - headAt(X - e, Y, Z), b = headAt(X, Y + e, Z) - headAt(X, Y - e, Z), c = headAt(X, Y, Z + e) - headAt(X, Y, Z - e), l = Math.hypot(a, b, c) || 1; n.setXYZ(i, a / l, b / l, c / l); }
  return headG = paint(g, shade);
}

export class Rex {
  constructor({ xray = true, tint } = {}) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.in = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(this.in);
    this.skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .3, clearcoatRoughness: .45, bumpMap: scaleMap(), bumpScale: .35, color: tint || '#d6d2d6' });
    this.skin.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fr=pow(1.-saturate(dot(normalize(vViewPosition),normal)),2.6);outgoingLight += mix(vec3(.55,.8,1.),vec3(1.,.8,.6),saturate(normal.y*.5+.5))*fr*.3+diffuseColor.rgb*.2;\n#include <opaque_fragment>'); };
    this.xm = new THREE.MeshBasicMaterial({ color: '#b98cff', depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: true, opacity: .5 }); this.xray = xray;
    this.solid = (c, r = .35, m = 0) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, clearcoat: .4 });
    this.p = REST.map((a) => [...a]); this.bulges = []; this.t = rand(9); this.phase = 0; this.sway = 0; this.swayV = 0; this.jaw = 0; this.sq = 0; this.sqV = 0; this.blink = 2; this.fat = 0; this.fatV = 0; this.look = 0; this.tail = 1;
    const N = this.N = 56, K = this.K = 30, V = K + 1, g = this.bg = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * V * 2);
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * V * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const col = g.attributes.color.array; for (let i = 0; i < N; i++) for (let k = 0; k <= K; k++) { const u = i / (N - 1), s = Math.sin(k / K * Math.PI * 2), q = (i * V + k); uv[q * 2] = k / K * 2; uv[q * 2 + 1] = u * 5; const band = s > .15 ? .09 * Math.max(0, Math.sin(u * 44)) ** 3 * (s - .15) : 0; tone(.17 + u * .24 + s * (.13 + u * .16) - band).toArray(col, q * 3); if (i < N - 1 && k < K) { const A = q, B = q + 1; idx.push(A, B, A + V, B, B + V, A + V); } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 9); this.add(this.in, g, this.skin);
    // the scalloped crest runs from the crown to the tail
    this.spikes = []; for (let i = 0; i < 15; i++) { const m = this.add(this.in, paint(SP(1, 14, 10).scale(.36, 1, .92), (x, y) => .3 + i * .026 + y * .14), this.skin); m.userData.u = .1 + i * .061; this.spikes.push(m); }
    const H = this.head = new THREE.Group(); this.in.add(H); this.hs = 1;
    this.add(H, headGeo(), this.skin);
    const roof = new THREE.Mesh(SP(1, 20, 12).scale(.36, .05, .62).translate(0, -.1, .5), this.solid('#2a0b78', .5)); H.add(roof);
    const J = this.jawG = new THREE.Group(); J.position.set(0, -.12, -.06); H.add(J); const jaw = SP(1, 30, 20), jp = jaw.attributes.position; for (let i = 0; i < jp.count; i++) { let x = jp.getX(i), y = jp.getY(i), z = jp.getZ(i); jp.setXYZ(i, x * (.46 - .05 * z), y > 0 ? y * .05 : y * (.42 - .08 * z), z * .56 + .4); } jaw.computeVertexNormals(); this.add(J, paint(jaw, (x, y, z) => (y > .012 ? '#2a0b78' : shade(x, y - .12, z - .06))), this.skin);
    this.tongue = new THREE.Mesh(SP(1, 16, 10).scale(.25, .07, .42), this.solid('#6a2bd0', .45)); this.tongue.position.set(0, .07, .44); J.add(this.tongue);
    this.eyes = []; for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * (eyeX - .012), .1, .3); e.rotation.set(0, s * 1.12, s * -.1); H.add(e); const ball = new THREE.Mesh(SP(1, 24, 18).scale(.1, .15, .07), new THREE.MeshPhysicalMaterial({ color: INK, roughness: .08, clearcoat: 1, clearcoatRoughness: .05 })), hi = new THREE.Mesh(SP(.03, 12, 8).scale(1.3, 1, .4), new THREE.MeshBasicMaterial({ color: '#6a4be8' })), lid = this.add(e, paint(SP(1, 20, 10).scale(.125, .18, .072), () => .47), this.skin); lid.position.z = -.034; hi.position.set(s * -.03, .05, .062); e.add(ball, hi); e.userData = { ball, hi }; this.eyes.push(e); }
    this.hat = new THREE.Group(); this.hat.position.set(0, .64, .06); this.hat.rotation.x = .12; H.add(this.hat);
    // legs: thigh, shin, ankle and three toes
    const lg = paint(SP(.5, 20, 16), (x, y) => .22 + y * .16), claw = this.solid('#5b3f9a', .25); this.legs = []; for (const s of [-1, 1]) { const thigh = this.add(this.in, lg, this.skin), shin = this.add(this.in, lg, this.skin), meta = this.add(this.in, lg, this.skin), foot = new THREE.Group(); this.in.add(foot); for (const k of [-1, 0, 1]) { const toe = this.add(foot, lg, this.skin); toe.scale.set(.17, .15, .5 - Math.abs(k) * .08); toe.position.set(k * .13, .075, .13); toe.rotation.y = k * .38; const c = new THREE.Mesh(CO(.05, .17, 7), claw); c.rotation.set(1.62, 0, -k * .38); c.position.set(k * .235, .06, .4 - Math.abs(k) * .06); foot.add(c); } this.legs.push({ s, thigh, shin, meta, foot, ph: s > 0 ? 0 : Math.PI }); }
    this.arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.userData.s = s; const u = this.add(a, lg, this.skin); u.scale.set(.14, .14, .36); u.position.z = .13; for (const k of [-1, 1]) { const c = new THREE.Mesh(CO(.024, .11, 6), claw); c.rotation.x = 1.8; c.position.set(k * .035, -.01, .34); a.add(c); } this.in.add(a); return a; });
    this.stars = new THREE.Group(); const st = new THREE.MeshStandardMaterial({ color: '#d97757', emissive: '#d97757', emissiveIntensity: .7 }), ray = new THREE.BoxGeometry(.04, .3, .04).toNonIndexed(), burst = mergeGeometries([0, 1, 2, 3, 4].map((i) => ray.clone().rotateZ(i * Math.PI / 5))); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(burst, st); m.position.set(Math.cos(i * 1.571) * .85, 0, Math.sin(i * 1.571) * .85); this.stars.add(m); } this.stars.position.set(0, 1, .1); this.stars.visible = false; H.add(this.stars);
    this.flame = new THREE.Mesh(CO(.45, 2.6, 16).rotateX(-Math.PI / 2).translate(0, 0, -1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, .5) })); this.flame.visible = false; this.in.add(this.flame);
  }
  add(parent, geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.renderOrder = 2; m.frustumCulled = false; parent.add(m); if (this.xray) { const x = new THREE.Mesh(geo, this.xm); x.renderOrder = 1; x.frustumCulled = false; m.add(x); } return m; }
  setHat(k) {
    this.hat.clear(); const A = (g, c, x = 0, y = 0, z = 0, r = .6, m = 0) => { const o = new THREE.Mesh(g, this.solid(c, r, m)); o.position.set(x, y, z); o.castShadow = true; this.hat.add(o); return o; };
    if (k === 'santa') { A(new THREE.TorusGeometry(.34, .1, 12, 28).rotateX(Math.PI / 2), '#f6f2ec', 0, .02, 0, 1); A(CO(.33, .62, 24), '#a81f2b', 0, .33, -.03, .85).rotation.x = -.2; const b = A(CO(.17, .42, 18), '#a81f2b', .1, .6, -.18, .85); b.rotation.set(-.9, 0, -.9); A(SP(.11), '#f6f2ec', .26, .6, -.3, 1); }
    if (k === 'hardhat') { const c = A(SP(.42, 26, 18), '#ffb52e', 0, 0, 0, .3); c.scale.set(.95, .72, 1.05); A(CY(.5, .52, .035, 30), '#ffb52e', 0, .02, .04, .3).scale.z = 1.12; const r = A(SP(.42, 20, 14), '#ff9d12', 0, .03, 0, .3); r.scale.set(.16, .74, 1.05); }
    if (k === 'cap') { const c = A(SP(.5, 24, 16), '#5d5346', 0, .01, .02, .95); c.scale.set(.92, .36, 1); const b = A(SP(.42, 20, 12), '#4c4338', 0, -.02, .42, .95); b.scale.set(.95, .1, .62); }
    if (k === 'crown') { A(new THREE.CylinderGeometry(.36, .33, .24, 28, 1, true), '#ffcf5e', 0, .1, 0, .2, 1).material.side = THREE.DoubleSide; for (let i = 0; i < 8; i++) { const a = i * .785; A(CO(.09, .24, 8), '#ffcf5e', Math.cos(a) * .33, .32, Math.sin(a) * .33, .2, 1); A(SP(.04, 10, 8), i % 2 ? '#ff5d7d' : '#7ea6ff', Math.cos(a) * .36, .1, Math.sin(a) * .36, .05); } }
    if (k === 'orca') { const b = A(SP(.4, 24, 16), '#14161b', 0, .3, -.05, .25); b.scale.set(.85, .72, 1.6); const w = A(SP(.36, 20, 14), '#f4f6f8', 0, .22, .03, .25); w.scale.set(.86, .7, 1.6); A(CO(.12, .42, 8), '#14161b', 0, .7, -.12, .25).scale.x = .3; for (const s of [-1, 1]) A(SP(.07, 10, 8), '#f4f6f8', s * .27, .42, .3, .25).scale.set(.4, .7, 1.3); }
  }
  swallow(size = .5, done) { this.bulges.push({ u: .98, a: size, done }); this.sqV += 2.2; }
  hit(v = 5) { this.sqV -= v; }
  spine(u, o) {
    const s = clamp(u, 0, 1) * 6, i = Math.min(5, s | 0), t = s - i, p = this.p, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(6, i + 2)]; o.x = cat(a[0], b[0], c[0], d[0], t); o.y = cat(a[1], b[1], c[1], d[1], t); o.z = cat(a[2], b[2], c[2], d[2], t);
    let r = Math.max(.012, cat(RAD[Math.max(0, i - 1)], RAD[i], RAD[i + 1], RAD[Math.min(6, i + 2)], t)); r *= 1 + this.fat * Math.exp(-(((u - .6) / .17) ** 2)) + (this.ball || 0) * Math.exp(-(((u - .58) / .2) ** 2)) * 1.35; for (const q of this.bulges) r += q.a * Math.exp(-(((u - q.u) / .065) ** 2)) * clamp((1 - q.u) * 9 + .5); o.r = r; return o;
  }
  // s: run 0..1, turn, open 0..1, look, fat, air, dizzy, zoom, headS, ball, thin, dance, dead, scared, flame, pitch, tip
  update(dt, s) {
    this.t += dt; const t = this.t, run = s.run || 0; this.phase += dt * (s.dance ? 5.6 : (4 + run * 8) * (s.zoom ? 1.9 : 1)) * (run > .04 || s.dance || s.air ? 1 : 0); const ph = this.phase; this.ball = damp(this.ball || 0, s.ball ? 1 : 0, 7, dt);
    this.sqV += (-this.sq * 190 - this.sqV * 11) * dt; this.sq = clamp(this.sq + this.sqV * dt, -.5, .5); this.fatV += (((s.fat || 0) - this.fat) * 120 - this.fatV * 7) * dt; this.fat += this.fatV * dt; this.swayV += ((-(s.turn || 0) * 1.1 - this.sway) * 60 - this.swayV * 7) * dt; this.sway += this.swayV * dt;
    const bob = Math.abs(Math.sin(ph)) * .11 * run + (s.dance ? Math.abs(Math.sin(ph)) * .12 : Math.sin(t * 2.2) * .015), dz = s.dizzy ? Math.sin(t * 9) * .12 : 0;
    for (let i = 0; i < 7; i++) { const R = REST[i], w = Math.max(0, (3.2 - i) / 3.2), p = this.p[i]; p[0] = i < 3 ? this.sway * w * w * 1.6 + Math.sin(ph - w * 2.4) * .26 * w * (run + .15) + Math.sin(t * 1.4 - w * 2) * .2 * w + (s.dance ? Math.sin(ph * .5 - w) * .6 * w : 0) : i > 4 ? dz * (i - 4) + (s.dance ? Math.sin(ph * .5) * .15 * (i - 4) : 0) : s.dance ? -Math.sin(ph * .5) * .1 : 0; p[1] = R[1] + bob + (i < 3 ? Math.sin(ph * 2 - w * 2) * .08 * w * run + (s.scared ? w * .5 : 0) : 0) - (i > 4 ? run * .17 * (i - 4) : 0); p[2] = i < 3 ? R[2] * (1 + (this.tail - 1) * w) : R[2] + (i > 4 ? run * .17 * (i - 4) : 0); }
    for (let i = this.bulges.length; i--;) { const b = this.bulges[i]; b.u -= dt * (b.u > .8 ? 1.5 : .95); if (b.u < .33) { this.bulges.splice(i, 1); this.sqV += 2.5; b.done?.(); } }
    const N = this.N, K = this.K, P0 = this.bg.attributes.position.array, N0 = this.bg.attributes.normal.array, a = this._a ||= {}, b = this._b ||= {}, c = this._d ||= {};
    for (let i = 0, n = 0; i < N; i++) { const u = i / (N - 1); this.spine(u, a); this.spine(u + .012, b); this.spine(u - .012, c); let tx = b.x - c.x, ty = b.y - c.y, tz = b.z - c.z; const L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L; let sx = tz, sz = -tx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl; const nx = ty * sz, ny = tz * sx - tx * sz, nz = -ty * sx, dr = clamp((b.r - c.r) / L, -1.4, 1.4);
      for (let k = 0; k <= K; k++, n += 3) { const an = k / K * Math.PI * 2, co = Math.cos(an), si = Math.sin(an), dx = sx * co + nx * si, dy = ny * si, dzz = sz * co + nz * si, w = .93; P0[n] = a.x + dx * a.r * w; P0[n + 1] = a.y + dy * a.r * 1.06; P0[n + 2] = a.z + dzz * a.r; const ax = dx - tx * dr, ay = dy - ty * dr, az = dzz - tz * dr, l = Math.hypot(ax, ay, az) || 1; N0[n] = ax / l; N0[n + 1] = ay / l; N0[n + 2] = az / l; } }
    this.bg.attributes.position.needsUpdate = this.bg.attributes.normal.needsUpdate = true;
    for (const m of this.spikes) { const u = m.userData.u; this.spine(u, a); this.spine(u + .02, b); const pitch = Math.atan2(b.y - a.y, b.z - a.z), sc = .055 + .115 * Math.sin(clamp(u * 1.05) * Math.PI * .62); m.position.set(a.x, a.y + Math.cos(pitch) * a.r * 1.04, a.z - Math.sin(pitch) * a.r * 1.04); m.rotation.set(-pitch, 0, 0); m.scale.setScalar(sc); }
    const h = this.p[6], H = this.head; this.hs = damp(this.hs, s.headS || 1, 9, dt); this.look = damp(this.look, clamp(s.look || 0, -1.1, 1.1), 10, dt); H.position.set(h[0], h[1] + .16, h[2] + .02); H.scale.setScalar(this.hs * .98); this.jaw = damp(this.jaw, s.open || 0, s.open > this.jaw ? 26 : 34, dt);
    H.rotation.set(-this.jaw * .42 + (s.dance ? Math.sin(ph) * .1 : Math.sin(ph * 2) * .05 * run) + (s.dead ? .3 : 0), this.look + dz, (s.dance ? Math.sin(ph * .5) * .2 : 0) + dz + (this.hs > 1.5 ? Math.sin(t * 5) * .16 : 0));
    this.jawG.rotation.x = .17 + this.jaw * .95 + (s.dead ? .25 : 0); this.tongue.rotation.x = -this.jaw * .35; this.tongue.position.x = s.zoom ? Math.sin(t * 20) * .2 : 0;
    this.blink -= dt; if (this.blink < -.12) this.blink = rand(1, 4); const shut = s.dead || this.blink < 0 ? .1 : 1; this.eyes.forEach((e, i) => { const big = s.zoom ? 1.5 + Math.sin(t * 40 + i) * .1 : s.scared ? 1.3 : 1 + this.jaw * .12, U = e.userData; U.ball.scale.set(big, big * shut * (s.dizzy ? .5 + .4 * Math.sin(t * 15 + i * 3) : 1), big); U.hi.visible = shut > .5; U.hi.scale.setScalar(big); U.ball.rotation.z = s.dizzy ? t * 6 : 0; });
    this.stars.visible = !!s.dizzy; this.stars.rotation.y = t * 5; for (const m of this.stars.children) m.rotation.z = t * 3;
    for (const L of this.legs) { const p2 = ph + L.ph, on = run > .04 || s.dance ? 1 : 0, st = (.15 + run * .68) * (s.dance ? .3 : 1), hip = this.p[3], hx = L.s * (.34 + this.ball * .5), hy = hip[1] - .1, hz = hip[2] + .22; let fz = Math.cos(p2) * st * on + .06, fy = Math.max(0, Math.sin(p2)) * (.12 + run * .5) * on; const fx = L.s * (.36 + this.ball * .5); if (s.air || s.ball || s.dead) { fz = Math.cos(p2 * 2) * .5 * (s.dead ? .1 : 1); fy = .32 + Math.sin(p2 * 2) * .3 * (s.dead ? .1 : 1); }
      const lift = Math.min(1, fy * 2), kx = fx, ky = fy + .46 + lift * .04, kz = fz - .3 - lift * .1, dy = ky - hy, dz2 = kz - hz, d = Math.hypot(dy, dz2) || .1, bend = Math.sqrt(Math.max(.03, .36 - d * d / 4)), nx = -dy / d, nzz = dz2 / d, gx = (hx + kx) / 2, gy = hy + dy / 2 + nzz * bend * -.5, gz = hz + dz2 / 2 + nx * bend; this.limb(L.thigh, hx, hy + .06, hz - .1, gx, gy, gz, .31, .5); this.limb(L.shin, gx, gy + .02, gz - .02, kx, ky, kz, .165, .3); this.limb(L.meta, kx, ky + .03, kz, fx, fy + .07, fz + .02, .105, .16); L.foot.position.set(fx, fy, fz); L.foot.rotation.x = fy * 1.1; }
    const n5 = this.p[5]; for (const A of this.arms) { const k = A.userData.s, fl = s.dance ? Math.sin(ph + (k > 0 ? 0 : 1.5)) * .9 : Math.sin(t * (run > .3 || s.zoom ? 26 : 4) + k) * (run > .3 ? .7 : .18); A.position.set(n5[0] + k * .33, n5[1] - .4, n5[2] + .16); A.rotation.set(.5 + fl - (this.jaw > .4 ? .7 : 0), k * .12, 0); }
    const thin = s.thin ? .28 : 1; this.w = damp(this.w ?? 1, thin, 12, dt); const q = this.sq; this.in.scale.set((1 - q * .55) * this.w, 1 + q + (1 - this.w) * .22, 1 - q * .55); this.tilt.position.y = 1.4 * this.ball; this.in.position.y = -1.4 * this.ball; this.roll = s.ball ? (this.roll || 0) + dt * (3 + run * 9) : damp((this.roll || 0) % (Math.PI * 2), 0, 9, dt); this.tilt.rotation.set(this.roll + (s.pitch || 0), 0, (s.tip || 0) - clamp(s.turn || 0, -1, 1) * .16 * run);
    this.flame.visible = !!s.flame; if (s.flame) { this.spine(.3, a); this.flame.position.set(a.x, a.y - .1, a.z - .4); this.flame.scale.set(1 + Math.sin(t * 60) * .2, 1 + Math.sin(t * 50) * .2, 1 + Math.sin(t * 43) * .35); }
  }
  limb(m, ax, ay, az, bx, by, bz, r, over = .3) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || .01; m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.quaternion.setFromUnitVectors(UP, _v.set(dx / l, dy / l, dz / l)); m.scale.set(r * 2, l + over * .8, r * 2.2); }
  seat(u, o) { this.spine(u, o); o.y += o.r * .98; return o; }
  mouthPos(v) { return v.set(0, -.05, .85).applyMatrix4(this.head.matrixWorld); }
}
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();
