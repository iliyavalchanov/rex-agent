// The team: jointed bodies in their own clothes, each with a Rex terminal window for a head.
import * as THREE from 'three';
import { screenHead } from './screen.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const g2 = (x, y, w, h) => Math.exp(-((x / w) ** 2) - (y / h) ** 2);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const C = new THREE.Color();

// what you can see in each person's own profile photo: hair, beard, glasses, clothes
export const LOOKS = [
  { bl: .6, skin: '#e8b498', hair: '#2a1d17', style: 'buzz', hl: 0.64, recede: .17, beard: 'full', bc: '#38241a', bd: .85, bj: .3, brow: '#33231a', bw: 1.1, eye: '#5a4426', smile: .5, top: '#f1efea', sleeve: 0, pants: '#59636f', cord: 1 },
  { bl: .5, skin: '#e8b698', hair: '#241814', style: 'quiff', hl: 0.6, beard: 'goatee', bc: '#1d1310', bd: 1, brow: '#1f1512', bw: 1.25, eye: '#4a2f1d', smile: .3, top: '#33424e', sleeve: 1, pants: '#23262c', collar: '#2b3843' },
  { lash: 1, skin: '#efc3a6', hair: '#2a1a14', style: 'long', part: .3, len: 2.1, hl: 0.56, brow: '#2f1d16', bw: .75, eye: '#4a3020', smile: 1, lip: '#c25f62', top: '#1d1d21', sleeve: 1, pants: '#54749b', slim: 1, ear: '#e0b45a' },
  { lash: 1, skin: '#efc3a8', hair: '#1a1311', style: 'long', vol: .1, part: 0, len: 2.2, hl: 0.6, brow: '#2a1c17', bw: .7, eye: '#3e2a1e', smile: .25, lip: '#c4736f', top: '#f3f0ea', sleeve: 1, pants: '#2a2c33', slim: 1, turtle: 1 },
  { lash: 1, skin: '#f3ccb2', hair: '#5e4230', tip: '#e6c08a', style: 'long', part: 0, len: 2.1, hl: 0.62, brow: '#5b3c28', bw: .7, eye: '#5d6a52', smile: .25, lip: '#cf7f7b', glasses: 'round', top: '#e9e4da', sleeve: 1, pants: '#8b6f5a', slim: 1 },
  { lash: .5, skin: '#efc4aa', hair: '#1f1714', style: 'shag', part: -.35, len: .95, hl: 0.58, brow: '#2c1f19', bw: .95, eye: '#5a4a35', smile: 1, lip: '#c06a66', top: '#22242b', sleeve: 1, pants: '#3a4660', slim: 1 },
  { sweep: .3, lift: .5, skin: '#eab497', hair: '#3f2f26', style: 'short', h: .08, hl: 0.6, recede: .06, beard: 'stubble', bc: '#a4694a', bd: .3, brow: '#5a3f2e', bw: .85, eye: '#5a7a8c', smile: 1, glasses: 'round', top: '#26324b', sleeve: 1, pants: '#4a5058', hood: '#6d2138' },
  { sweep: .15, skin: '#e6b091', hair: '#231a17', style: 'short', h: .1, hl: 0.52, recede: .04, beard: 'stubble', bc: '#241915', bd: .75, brow: '#231915', bw: 1.25, eye: '#4a3018', smile: .15, top: '#8a9098', sleeve: 0, pants: '#2e3f5c' },
  { skin: '#deac90', hair: '#241c1d', style: 'spiky', h: .13, hl: 0.53, beard: 'stubble', bc: '#33272a', bd: .3, brow: '#2a2022', bw: 1.05, eye: '#3f2a1a', smile: .25, top: '#262935', sleeve: 1, pants: '#3b4250', collar: '#1c1e27' },
  { sweep: .25, skin: '#ebb698', hair: '#2f2520', style: 'fringe', h: .12, hl: 0.44, brow: '#3f2e25', bw: 1.1, eye: '#4a2f18', smile: 1, top: '#25304a', sleeve: 1, pants: '#4d6c96', hood: '#25304a' },
  { skin: '#e4ad8b', hair: '#3a2a22', style: 'buzz', hl: 0.53, beard: 'stubble', bc: '#4a3225', bd: .8, brow: '#4a3428', bw: 1.1, eye: '#4c3019', smile: .8, top: '#e0d0b8', sleeve: 1, pants: '#30343c' },
  { skin: '#e4af92', hair: '#2c2a2c', grey: .34, style: 'short', h: .055, hl: 0.57, beard: 'stubble', bc: '#33241f', bd: .7, brow: '#2c2320', bw: 1.1, eye: '#5e7568', smile: .15, glasses: 'half', top: '#2f3542', sleeve: 1, pants: '#23262d', collar: '#262b36' },
  { skin: '#eebb9e', hair: '#3a2a22', style: 'buzz', hl: 0.57, beard: 'stubble', bc: '#5a3d2b', bd: .28, brow: '#4b362a', bw: .95, eye: '#4c3019', smile: 1, glasses: 'rect', top: '#17181c', sleeve: 0, pants: '#3c4148' },
];

// ---------- body ----------
let Q = 1; // detail: the crowd is built at about half
export function loft(rings, seg = 16, sq = 2.3) { seg = Math.max(7, Math.round(seg * Q)); // rings: [y, halfW, halfD, zOff, colour]
  const pos = [], col = [], idx = [], uv = []; rings.forEach((r, j) => { C.set(r[4]); for (let i = 0; i <= seg; i++) { const t = i / seg * 2 * PI, c = Math.cos(t), s = Math.sin(t); pos.push(Math.sign(s) * Math.abs(s) ** (2 / sq) * r[1], r[0], Math.sign(c) * Math.abs(c) ** (2 / sq) * r[2] + (r[3] || 0)); col.push(C.r, C.g, C.b); uv.push(i / seg, j / rings.length); if (j < rings.length - 1 && i < seg) { const A = j * (seg + 1) + i, B = A + seg + 1; rings[0][0] < rings[rings.length - 1][0] ? idx.push(A, A + 1, B, B, A + 1, B + 1) : idx.push(A, B, A + 1, B, B + 1, A + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; for (let j = 0; j < rings.length; j++) { const A = j * (seg + 1), B = A + seg, x = n.getX(A) + n.getX(B), y = n.getY(A) + n.getY(B), z = n.getZ(A) + n.getZ(B), l = Math.hypot(x, y, z) || 1; n.setXYZ(A, x / l, y / l, z / l); n.setXYZ(B, x / l, y / l, z / l); } return g;
}
const tint = (g, c) => { C.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const ball = (r, sx, sy, sz, x, y, z, c) => tint(new THREE.SphereGeometry(r, Q < 1 ? 7 : 12, Q < 1 ? 5 : 9).scale(sx, sy, sz).translate(x, y, z), c);
const M = (...a) => mergeGeometries(a.flat(3).map((g) => g.index ? g.toNonIndexed() : g));
export const PEARL = '#f4ecff', LILAC = '#b98cff', INK = '#2a1a5e';
function crest(y, z, n = 5, r = .05) { return Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = -.35 + t * 2.1; return ball(r * (1 - .25 * Math.abs(t - .4)), .55, 1, 1, 0, y + Math.cos(a) * .17, z - Math.sin(a) * .17, i % 2 ? '#e9d3ff' : '#ffffff'); }); }
export function bodyParts(L, rex) {
  const sl = L.slim ? .9 : 1, top = rex ? PEARL : L.top, sleeve = rex || L.sleeve, skin = L.skin, pants = L.pants, hood = rex ? '#d9bcff' : L.hood, P = {};
  const t = [loft([[.86, .1, .08, 0, pants], [.9, .158, .112, 0, pants], [.965, .158 * (L.slim ? 1.02 : 1), .112, 0, pants], [.97, .163, .117, 0, top], [1.08, .15 * sl, .108, .002, top], [1.16, .156 * sl, .115, .004, top], [1.24, .172 * sl, .121, .005, top], [1.31, .189 * sl, .12, .003, top], [1.37, .198 * sl, .108, -.001, top], [1.41, .188 * sl, .093, -.005, top], [1.44, .158 * sl, .081, -.008, top], [1.466, .114 * sl, .072, -.009, top], [1.488, .085, .066, -.008, top], [1.5, .062, .058, -.005, rex ? '#d9bcff' : L.turtle ? top : L.collar || top]], 32), loft([[1.46, .062 * sl, .06, -.006, skin], [1.52, .05 * sl, .052, 0, skin], [1.62, .05 * sl, .053, .006, skin]], 16, 2)];
  if (L.turtle && !rex) t.push(loft([[1.47, .07, .07, 0, top], [1.565, .064, .066, .002, top]], 14, 2)); if (L.collar && !rex) t.push(tint(new THREE.TorusGeometry(.068, .017, 6, 18).rotateX(PI / 2 + .25).translate(0, 1.505, 0), L.collar));
  if (hood) t.push(ball(1, .125, .085, .1, 0, 1.475, -.085, hood), tint(new THREE.TorusGeometry(.083, .024, 7, 20).rotateX(PI / 2 + .3).translate(0, 1.495, -.004), hood)); if (rex) { t.push(...crest(1.44, -.13, 5, .036)); /* the logo on the chest */ t.push(ball(1, .05, .034, .012, .012, 1.315, .121, '#ff9a6b'), ball(1, .033, .03, .012, -.022, 1.288, .122, LILAC), ball(1, .008, .011, .008, -.012, 1.3, .134, INK)); }
  P.torso = M(t);
  P.arm = M(tint(new THREE.SphereGeometry(1, Q < 1 ? 9 : 20, Q < 1 ? 6 : 14).scale(.06, .062, .068).translate(0, -.012, 0), top), loft([[-.012, .0595, .0675, 0, top], [-.06, .057, .061, 0, top], [-.12, .052, .054, 0, top], [sleeve ? -.28 : -.17, sleeve ? .044 : .056, sleeve ? .044 : .055, 0, top]], 20, 2), sleeve ? [] : [loft([[-.165, .042, .042, 0, skin], [-.285, .036, .037, 0, skin]], 10, 2)], ball(1, .042, .042, .042, 0, -.28, 0, sleeve ? top : skin));
  P.fore = M(loft([[0, sleeve ? .044 : .037, sleeve ? .044 : .037, 0, sleeve ? top : skin], [-.12, sleeve ? .042 : .036, sleeve ? .042 : .035, 0, sleeve ? top : skin], [-.22, sleeve ? .036 : .025, sleeve ? .034 : .023, 0, sleeve ? top : skin]], 10, 2), ball(1, .0165, .046, .038, 0, -.272, .002, skin), Q < 1 ? ball(1, .014, .045, .034, -.004, -.335, .001, skin) : [-1.5, -.5, .5, 1.5].map((k) => [tint(new THREE.CapsuleGeometry(.0088, .03, 3, 7).rotateZ(.1).translate(-.003, -.326 + Math.abs(k + .3) * .005, k * .0185 + .001), skin), tint(new THREE.CapsuleGeometry(.0078, .022, 3, 7).rotateZ(.35).translate(-.012, -.358 + Math.abs(k + .3) * .008, k * .0175 + .001), skin)]), tint(new THREE.CapsuleGeometry(.0098, .038, 3, 7).rotateX(-.55).translate(-.006, -.282, .044), skin));
  P.thigh = M(loft([[.05, .06, .07, 0, pants], [0, .09, .098, 0, pants], [-.15, .086, .09, 0, pants], [-.43, .06, .063, .004, pants]], 12, 2), ball(1, .06, .06, .062, 0, -.43, .003, pants));
  P.shin = M(loft([[0, .06, .063, .003, pants], [-.12, .06, .066, -.008, pants], [-.38, .05, .056, 0, pants], [-.41, .052, .058, 0, pants]], 12, 2), loft([[-.485, .046, .125, .055, '#f4f4f2'], [-.46, .05, .132, .055, '#f4f4f2'], [-.455, .047, .125, .053, rex ? '#c9a4ff' : '#33353c'], [-.42, .043, .085, .022, rex ? '#c9a4ff' : '#33353c'], [-.375, .036, .042, -.002, rex ? '#c9a4ff' : '#33353c']], 14, 2.4));
  return P;
}
// folds and weave, worked out from the position on the garment
export function weave(m) { const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', 'vOb = position;\n#include <begin_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOb; float hs(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);} float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fold(vec3 p){float a=ns(p*vec3(9.,5.,9.)+3.),b=1.-abs(ns(p*vec3(6.,12.,6.)+a*1.6)*2.-1.);b=b*b*(3.-2.*b);return b*.0036+a*.004;}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); float h0=fold(vOb), isCloth=1.-smoothstep(.02,.1,vColor.r-vColor.b*1.18)*step(.3,vColor.r)*step(vColor.g,vColor.r*.86); vec2 dh=vec2(dFdx(h0),dFdy(h0))*isCloth*length(sx)/max(1e-5,length(dFdx(vOb))); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float d=dot(sx,r1); normal=normalize(abs(d)*normal-sign(d)*(dh.x*r1+dh.y*r2)); }`); }; return m; }
export const cloth = weave(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 }));
export function figure(L) {
  const root = new THREE.Group(), hips = new THREE.Group(), u = root.userData, mesh = (g, p) => { const m = new THREE.Mesh(g, cloth); m.castShadow = m.receiveShadow = true; p.add(m); return m; }, B = bodyParts(L, false); root.add(hips); hips.position.y = .93;
  const chest = new THREE.Group(); hips.add(chest); u.torso = mesh(B.torso, chest); u.torso.position.y = -.93; const neck = new THREE.Group(); neck.position.set(0, .625, 0); chest.add(neck); const head = screenHead(LOOKS.indexOf(L)); head.position.set(0, .235, .03); neck.add(head); u.head = head; u.neck = neck; u.chest = chest; u.hips = hips; u.arms = []; u.legs = [];
  for (const s of [-1, 1]) { const a = new THREE.Group(), f = new THREE.Group(); a.position.set(s * .16 * (L.slim ? .9 : 1), .447, -.003); chest.add(a); const am = mesh(B.arm, a); f.position.y = -.28; a.add(f); const fm = mesh(B.fore, f); u.arms.push({ s, a, f, am, fm }); const l = new THREE.Group(), k = new THREE.Group(); l.position.set(s * .088, -.03, 0); hips.add(l); mesh(B.thigh, l); k.position.y = -.43; l.add(k); const sm = mesh(B.shin, k); u.legs.push({ s, l, k, sm }); }
  u.L = L; u.t = rnd() * 9; return root;
}
export function dress(fig, rex) { const u = fig.userData, key = rex ? 'rexB' : 'ownB', B = u[key] ||= bodyParts(u.L, rex); u.torso.geometry = B.torso; for (const a of u.arms) { a.am.geometry = B.arm; a.fm.geometry = B.fore; } for (const l of u.legs) l.sm.geometry = B.shin; }
// poses: stand, wave, run, ride, sit, type, hero, cheer
export function pose(fig, mode, dt, sp = 1) {
  const u = fig.userData; u.t += dt * sp; const t = u.t, S = Math.sin(t * 9), C2 = Math.cos(t * 9), br = Math.sin(t * 2) * .012, k = Math.min(1, dt * 12 || 1), R = (o, x, y = 0, z = 0) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
  let hy = .93, cx = br, nx = -br, nz = 0, ny = 0; const A = [[.05, 0, .1, -.18], [.05, 0, -.1, -.18]], G = [[0, 0, -.04, .02], [0, 0, .04, .02]];
  if (mode === 'wave') { A[1] = [-.1, 0, 2.5 + S * .1, -.5 + S * .45]; nz = .08; ny = Math.sin(t) * .1; }
  if (mode === 'run' || mode === 'panic') { hy = .9 + Math.abs(C2) * .05; cx = .16; A[0] = [S * .95, 0, .12, -1.45]; A[1] = [-S * .95, 0, -.12, -1.45]; G[0] = [-S * .85, 0, 0, .35 + Math.max(0, C2) * 1.1]; G[1] = [S * .85, 0, 0, .35 + Math.max(0, -C2) * 1.1]; if (mode === 'panic') { A[0] = [-2.7 + S * .2, 0, -.35, -.5 + C2 * .4]; A[1] = [-2.7 - S * .2, 0, .35, -.5 - C2 * .4]; } }
  if (mode === 'ride') { cx = .14 + S * .02; A[0] = [-.75, 0, .1, -.55]; A[1] = [-.75, 0, -.1, -.55]; G[0] = [-1.05, 0, -.62, 1.35]; G[1] = [-1.05, 0, .62, 1.35]; }
  if (mode === 'flag') { cx = .02; A[0] = [-.75, 0, .1, -.55]; A[1] = [-2.5 + Math.sin(t * 5) * .14, 0, .2, -.35]; G[0] = [-1.05, 0, -.62, 1.35]; G[1] = [-1.05, 0, .62, 1.35]; }
  if (mode === 'sit') { G[0] = [-1.5, 0, -.1, 1.5]; G[1] = [-1.5, 0, .1, 1.5]; A[0] = [-.7, 0, .1, -.95 + S * .05]; A[1] = [-.7, 0, -.1, -.95 - S * .05]; }
  if (mode === 'type') { A[0] = [-.6, .1, .05, -1 + S * .07]; A[1] = [-.6, -.1, -.05, -1 - C2 * .07]; nx = .22; }
  if (mode === 'cross') { A[0] = [-.72, .5, .1, -1.75]; A[1] = [-.78, -.5, -.1, -1.75]; nz = .05; }
  if (mode === 'point') { A[1] = [-1.45, 0, -.05, -.06]; A[0] = [.1, 0, .35, -1.5]; cx = -.03; }
  if (mode === 'cheer') { hy = .93 + Math.abs(S) * .06; A[0] = [-2.75 + C2 * .15, 0, -.25, -.3]; A[1] = [-2.75 - C2 * .15, 0, .25, -.3]; G[0][3] = G[1][3] = .15 * (1 - Math.abs(S)); }
  u.hips.position.y += (hy - u.hips.position.y) * k; R(u.chest, cx); R(u.neck, nx, ny + (u.look || 0), nz); u.arms.forEach((a, i) => { R(a.a, A[i][0], A[i][1], A[i][2]); R(a.f, A[i][3]); }); u.legs.forEach((l, i) => { R(l.l, G[i][0], 0, G[i][2]); R(l.k, G[i][3]); });
}

// ---------- passers-by and believers: one mesh each, limbs swung in the shader ----------
export function crowdGeo(kind) {
  const L = { ...LOOKS[[6, 2, 7][kind % 3]], glasses: 0, beard: 0, jaw: .27, wide: .98, smile: .3, ...[{ top: '#a33b3b', hair: '#4a3224', skin: '#e6b294', pants: '#39424f', style: 'short', h: .13, hl: .6 }, { top: '#d7a548', hair: '#2b1d18', pants: '#2f3440', skin: '#e9b999' }, { top: '#3d6a8a', hair: '#8a5f3a', pants: '#4a4038', skin: '#dba283', sleeve: 1 }][kind % 3] }, rex = kind > 2, out = []; Q = .5; const B = bodyParts(L, rex); Q = 1;
  const tag = (g, l, x, y) => { g = g.index ? g.toNonIndexed() : g.clone(); g.deleteAttribute('uv'); g.translate(x, y, 0); const n = g.attributes.position.count; g.setAttribute('limb', new THREE.Float32BufferAttribute(new Float32Array(n).fill(l), 1)); out.push(g); };
  tag(B.torso, 0, 0, 0); for (const s of [-1, 1]) { const ax = s * .2; tag(B.arm, s * 2, ax, 1.42); const f = B.fore.clone().rotateX(-.5); tag(f, s * 2, ax, 1.14); tag(B.thigh, -s, s * .088, .9); tag(B.shin, -s, s * .088, .47); }
  // a plain terminal window for a head; believers get the gradient one
  const bx = (w, h, d, x, y, z, c) => tag(tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c), 0, 0, 1.79), skin = [['#1b1c22', '#e9e9ee'], ['#f1ede4', '#d97757'], ['#1d2a44', '#7fd9ff']][kind % 3], code = ['#ff9a6b', '#b98cff', '#7fd9ff', '#ffd76b', '#8dff9f'];
  bx(.38, .42, .07, 0, 0, .03, rex ? '#1a1c19' : skin[0]); if (rex) [['#ffd34d', .14], ['#ff8a3c', .08], ['#f9529b', .01], ['#8e5bff', -.06], ['#41d6ff', -.13]].forEach(([c, y]) => bx(.34, .07, .01, 0, y - .015, .068, c)); else for (let i = 0; i < 7; i++) bx(.08 + ((i * 37 + kind * 11) % 17) / 100, .02, .008, -.1 + ((i * 53 + kind * 7) % 13) / 100, .1 - i * .043, .068, i % 3 ? code[(i + kind) % 5] : skin[1]);
  for (let i = 0; i < 3; i++) bx(.022, .022, .01, -.15 + i * .035, .182, .068, ['#ff5f57', '#febc2e', '#28c840'][i]); if (rex) { bx(.05, .025, .012, -.05, .02, .076, '#ffffff'); bx(.09, .02, .012, .04, -.03, .076, '#ffffff'); }
  const g = mergeGeometries(out); return g;
}
export function crowdMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uT = U.t; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float limb;attribute vec2 amp;uniform float uT;\nvec3 lim(vec3 p,float py,float a){float c=cos(a),s=sin(a);p.y-=py;return vec3(p.x,p.y*c-p.z*s+py,p.y*s+p.z*c);}')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n{float w=sin(uT*(7.+4.*step(1.,amp.x))+amp.y),al=abs(limb);if(al>1.5){transformed=lim(transformed,1.42,-w*sign(limb)*amp.x*.8-step(1.5,amp.x)*2.5);}else if(al>.5){transformed=lim(transformed,.9,w*sign(limb)*-amp.x*.7);}}'); }; return weave(m);
}
