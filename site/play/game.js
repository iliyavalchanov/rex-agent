import * as THREE from 'three';
import { Post } from './post.js';
import { Rex, lerp, clamp, damp, rand, pickOne } from './rex.js';
import { makeAtlas, propMaterial, propGeos, billboardGeo, buildings, backdrop, vitosha, groundMaps, lampSpots, letterGeo, view, GX, GZ0, GZ1 } from './props.js';
import { LOOKS, figure, dress, pose, crowdGeo, crowdMaterial } from './people.js';
import PARK from './park.js';
import * as A from './audio.js';
const $ = (i) => document.getElementById(i), V3 = THREE.Vector3, TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rex-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rex-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

// ---------- the cast, in the order they get caught. Lines in quotes were said in Slack or a huddle; lines with an asterisk are stage directions ----------
// on = getaway vehicle, hp = bites it takes, to = where they run to, drop = what they throw at Rex, gift = what catching them does to him
const CAST = [
  { id: 'katya', n: 'Katya', f: 2, on: 'chair', hp: 1, how: 'on an office chair', to: [[60, 66], [20, 52]], pre: 'I’ll still be using a keyboard and mouse, I don’t know.', post: '*still holding the mouse*', gift: 'santa' },
  { id: 'kremena', n: 'Kremena', f: 3, on: 'run', hp: 1, how: 'on foot', to: [[40, -24], [-30, -26]], pre: '*files a bug about the dinosaur*', post: '*closes it: works as intended*', gift: 'hardhat' },
  { id: 'margarita', n: 'Margarita', f: 4, on: 'mouse', hp: 1, how: 'on a computer mouse', to: [[-60, -24], [-100, 4]], pre: '*mid-campaign*', post: '*new campaign: the dinosaur*', gift: 'tail' },
  { id: 'simona', n: 'Simona', f: 5, on: 'laptop', hp: 1, how: 'surfing a laptop', to: [[-60, 38], [0, 40], [20, 90]], pre: '*rebuilding Claude Code with Juman*', post: '*rebuilding it with a dinosaur*', gift: 'tmux' },
  { id: 'mario', n: 'Mario', f: 6, on: 'scoot', hp: 1, how: 'on an e-scooter', to: [[-132, 8], [-118, -30]], pre: 'I have it, but you’re all attacking here, so I’ll keep quiet.', post: '*no longer keeping quiet*', gift: 'coffee' },
  { id: 'ivo', n: 'Ivo', f: 7, on: 'orca', hp: 2, how: 'on an orca', to: [[-112, -60], [-100, -30], [-20, 10]], drop: 'orca', pre: '*recommends Orca*', post: '*recommends the hoodie*', gift: 'orca' },
  { id: 'ventsi', n: 'Ventsi', f: 8, on: 'car', hp: 2, how: 'by car', to: [[2, 100], [60, 114], [130, 60]], drop: 'chair', pre: 'Guys, this is because of Rex.', post: '*it was, in fact, because of Rex*', gift: 'founder' },
  { id: 'yavor', n: 'Yavor', f: 9, on: 't3', hp: 2, how: 'on a T3 van', to: [[130, 0], [158, -6], [36, -26]], drop: 't3', pre: 'We use it all day, we just have a better version.', post: 'I deleted T3 Code and now I only use Rex.', gift: 'php' },
  { id: 'antonio', n: 'Antonio', f: 10, on: 't3', hp: 2, how: 'on the other T3 van', to: [[60, 20], [-60, 10], [-130, 44]], drop: 'pdf', pre: 'Who uses a terminal for coding in almost 2027?', post: 'Hi, I’m Antonio. I still haven’t tried Rex, but I promise I’ll try it today.', gift: 'node' },
  { id: 'ilko', n: 'Ilko', f: 11, on: 'orca', hp: 2, how: 'on the last orca', to: [[-136, 70], [-60, 114], [36, 80], [110, 40]], drop: 'orca', pre: 'Orca will be the clear winner.', post: 'Rex founders team now.', gift: 'v33' },
  { id: 'biser', n: 'Biser', f: 12, on: 'mech', hp: 3, boss: true, how: 'in a Claude mech', to: [[80, 10], [-20, 8], [-130, 8], [-60, 40], [60, 70]], drop: 'pdf', pre: 'Peasants.', post: 'Your stamp of approval is enough for me.', gift: 'crown' },
];
// pose, height of their feet, height of the whole thing, footprint, size, then what they ride
const MOUNT = {
  chair: ['sit', -.41, 1.6, .5, 1.9, [['chair', 0, 0, -.06, 1]]], run: ['run', 0, 1.95, .4, 1.9, []], mouse: ['ride', .62, 2.3, .8, 1.7, [['mouse', 0, 0, 0, 6]]], laptop: ['cheer', .16, 2.1, .8, 1.75, [['laptop', 0, 0, .1, 2.6, Math.PI]]],
  scoot: ['type', .2, 2.15, .55, 1.85, [['scoot', 0, 0, 0, 1]]], orca: ['ride', 1.05, 3, 1.7, 1.55, [['orca', 0, 0, 0, 1]]], car: ['point', 1.56, 3.5, 1.6, 1.4, [['car', 0, 0, 0, 1]]], t3: ['cheer', 2.5, 4.5, 1.7, 1.35, [['t3', 0, 0, 0, 1]]], mech: ['stand', 2.72, 5.2, 1.9, 1.7, [['mech', 0, 0, 0, 1]]],
};
const GIFTS = {
  santa: 'Side effect: Christmas.', hardhat: 'Side effect: Rex passed QA.', tail: 'Side effect: Tailscale. The tail scales.', tmux: 'Side effect: tmux split. There are two of him now.', coffee: 'Side effect: espresso. Rex can hear colours.', orca: 'Side effect: an orca hat.',
  founder: 'Side effect: founder mode. The head is doing its own thing.', php: 'Side effect: PHP. The elephant came anyway.', node: 'Side effect: npm install. 1,204 packages. Rex is a ball.', v33: 'Side effect: plugin v33. Rex is supercharged.', crown: 'Nobody left to convince.',
};
const RIDERS = { iliya: { n: 'Iliya', f: 0, lines: ['It’s not good, it’s great!', 'It has an omnisearch!', 'You can also use Rex to tell Rex what to do.', 'Rex has been so good to me.', 'We will laugh last.', 'Well, Rex does it out of the box.', 'Whoever uses Rex should download my plugin.'] }, atanas: { n: 'Atanas', f: 1, lines: ['The most delightful terminal you’ve ever experienced.', 'Join us. Run the CLI in a terminal.', 'First-party harness, features on day one.', 'Iliya, let the ignorant stay ignorant.', 'You really should try it.'] } };
const BOSS_LINES = ['Turn on these 2 toggles and you never have to use Rex again.', 'The greatest terminal is the one you don’t have to be in.', 'Doesn’t our contract forbid in-house sects?', 'Or is it just religion?', 'I don’t understand the T-rexes.', 'Looks good. For a terminal.'];

// what stands in the park. m = weight: how far it flies, how much speed it is worth
const TYPES = {
  dev0: { r: .5, n: 62, s: 1.15, dev: 1 }, dev1: { r: .5, n: 62, s: 1.15, dev: 1 }, dev2: { r: .5, n: 62, s: 1.15, dev: 1 },
  fir: { r: .7, n: 90, m: .9, s: 1.5 }, scoot: { r: .5, n: 46, m: .3, s: 1.2 }, chair: { r: .4, n: 34, m: .3, s: 1.2 }, desk: { box: [.95, .42], n: 18, m: .5, s: 1.2 }, monitor: { r: .4, n: 26, m: .2, s: 1.2 }, laptop: { r: .3, n: 16, m: .15, s: 1.3 },
  lamp: { r: .25, n: 118, m: .6 }, xmas: { r: .8, n: 12, m: .8, s: 1.3 }, tree: { r: .5, n: 130, m: 1, s: 1.15 }, car: { box: [.95, 2.1], n: 120, m: 1.4, road: 4 }, stall: { box: [1.8, 1.1], n: 14, m: 1.2 },
  truck: { box: [1.35, 4], n: 10, m: 2.6, road: 4 }, bus: { box: [1.3, 5], n: 10, m: 3, road: 5 }, bb0: { box: [3.2, .4], n: 3, m: 1.4, bb: 1 }, bb1: { box: [3.2, .4], n: 3, m: 1.4, bb: 1 }, bb2: { box: [3.2, .4], n: 3, m: 1.4, bb: 1 }, bb3: { box: [3.2, .4], n: 3, m: 1.4, bb: 1 }, kiosk: { box: [3, 2.2], n: 7, m: 2 },
};
const SIGN = 'SOFIA TECH PARK', SIGNX = 86, SIGNZ = 88.5, SIGNW = 3.55; for (const c of new Set(SIGN.replace(/ /g, ''))) TYPES['ltr' + c] = { box: [1.5, .45], n: [...SIGN].filter((q) => q === c).length, m: 1.1, ltr: c };
const fitType = (T) => { if (T.box) { [T.hw, T.hd] = T.box; T.r = Math.hypot(T.hw, T.hd); } return T; }; Object.values(TYPES).forEach(fitType);
// catches Rex needs before a building gives way
const NEED = { shed: 1, red: 3, annex: 3, wing: 4, spine: 5, garage: 6, labs2: 6, labs: 7, forum: 8, collider: 9, panelka: 9, techone: 10, tower: 11 }, needOf = (id) => NEED[Object.keys(NEED).find((k) => id.startsWith(k))] ?? 9;
const PLACES = [['Synergy Tower', 'Home of the Juma office. Until just now.', 164, 69, 30], ['Incubator', 'Инкубатор', -45, -36, 44], ['John Atanasoff Forum', 'Форум „Джон Атанасов“', -160, 6, 34], ['Collider', 'Collider Activity Center', -146, -84, 30], ['The Labs', 'Лаборатории', -32, 77, 34], ['The car park', 'Паркинг', -95, 93, 26], ['Sofia Tech One', 'Next door to the office', 171, 126, 26], ['Tsarigradsko shose', 'бул. „Цариградско шосе“', 40, -112, 34]];
const BX = 196, BZ0 = -116, BZ1 = 126, R0 = 5.6, sizeOf = (n) => R0 + n * .72, baseV = (R) => 17.5 + R * .75;
const inb = (x, z, m = 0) => x > -BX + m && x < BX - m && z > BZ0 + m && z < BZ1 - m;
// ---------- renderer: a clear winter afternoon, sun to the south-west over Vitosha ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch { $('loadt').textContent = 'This browser can’t open 3D graphics (WebGL). Try another browser or device.'; throw new Error('no webgl'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12;
// air: thickens smoothly with distance instead of starting at a line
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\nfloat fogFactor=(1.-exp(-pow(vFogDepth*.00235,1.55)))*.94;gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);\n#endif';
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 1600), HAZE = '#c3d3df';
scene.fog = new THREE.Fog(HAZE, 1, 1000);
const KEY = new V3(-.58, .5, .5).normalize(), SUN = KEY; // a clear winter morning, sun in the east
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { sun: { value: SUN }, disc: { value: 14 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 sun;uniform float disc;varying vec3 d;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
float dens(vec2 p){float w=fbm(p*.7+9.);return smoothstep(.46,.86,fbm(p+w*.9)+.16*(w-.5));}
void main(){vec3 q=normalize(d);float y=q.y,a=max(0.,dot(q,sun)),w=pow(max(0.,dot(normalize(vec3(q.x,0.001,q.z)),normalize(vec3(sun.x,0.,sun.z)))),2.);
vec3 low=mix(vec3(.66,.79,.90),vec3(1.02,.90,.74),w*.75),mid=mix(vec3(.24,.47,.80),vec3(.40,.58,.82),w*.6),top=vec3(.045,.17,.46);
vec3 c=mix(low,mid,smoothstep(-.02,.27,y));c=mix(c,top,smoothstep(.18,.9,y));c+=vec3(1.,.86,.62)*(pow(a,24.)*.22+pow(a,220.)*.9+smoothstep(.9993,.9997,a)*disc);
if(y>.005){vec2 k=q.xz/(y+.16)*1.15;float m=dens(k)*smoothstep(.015,.14,y);vec2 sd=normalize(sun.xz)*.13;float lit=clamp(.62+(dens(k)-dens(k+sd))*1.1,0.,1.);vec3 cl=mix(vec3(.60,.68,.80),vec3(1.16,1.11,1.02),lit)+vec3(.5,.38,.2)*pow(a,6.)*(1.-m);cl=mix(cl,low,.45*(1.-smoothstep(.02,.22,y)));c=mix(c,cl,m*.93);}
gl_FragColor=vec4(c,1.);}` });
// the sky is worked out once, into a cube, so every frame after that only looks it up
const skyCube = new THREE.WebGLCubeRenderTarget(coarse ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: false });
{ const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 40), skyMat)); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(.1, 100, skyCube).update(renderer, s); renderer.toneMapping = tm; }
const skyShow = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { t: { value: skyCube.texture } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: 'uniform samplerCube t;varying vec3 d;void main(){gl_FragColor=vec4(textureCube(t,d).rgb,1.);}' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), skyShow); sky.renderOrder = 3; sky.frustumCulled = false; scene.add(sky);
{ const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyMat)); const box = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s2.add(m); }; box('#ffd9b8', 5, 26, 14, -14, 22, 26); box('#c9b6ff', 3, 18, 16, 28, 16, 14); const fl = new THREE.Mesh(new THREE.CircleGeometry(50, 30), new THREE.MeshBasicMaterial({ color: '#7c8268' })); fl.rotation.x = -Math.PI / 2; fl.position.y = -5; s2.add(fl); skyMat.uniforms.disc.value = 0; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s2, .03).texture; scene.environmentIntensity = .62; }
const sun = new THREE.DirectionalLight('#ffe3b8', 4.7); sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 1024 : 2560, coarse ? 1024 : 2560); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#ffd9a8', .6); rim.position.set(.55, .32, -.76); const fill = new THREE.DirectionalLight('#e6eeff', .22); scene.add(fill, fill.target, rim, new THREE.HemisphereLight('#bcd6ff', '#7d8462', .72));

const post = new Post(renderer, scene, cam, { samples: coarse ? 2 : 4, ao: !coarse }), lens = post.mEnd.uniforms;
let quality = 1, W2 = 1, H2 = 1;
function resize() { W2 = innerWidth || 1; H2 = innerHeight || 1; const pr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75) * quality; renderer.setPixelRatio(pr); renderer.setSize(W2, H2, false); post.setSize(W2 * pr, H2 * pr); lens.sharp.value = quality < .95 ? .45 : .22; cam.aspect = W2 / H2; cam.fov = W2 < H2 ? 54 : 40; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------- the ground: painted from the real map, kept sharp by the shader ----------
const LAWN = 'vec3 lawnC(vec2 p,float n1,float n2){float st=smoothstep(-.12,.12,sin((p.x*.42+p.y*.9)*1.05));return mix(vec3(.31,.36,.18),vec3(.47,.46,.27),n1)*(.80+.26*n2)*(.95+.1*st);}';
const lamps = lampSpots().filter((_, i) => i % 2).slice(0, 118), hash = 'float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}';
const gm = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), gu = { mA: { value: null }, mB: { value: null } };
gm.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, gu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp;uniform sampler2D mA,mB;float gRough,gGlow,gH=0.;vec3 bumpG(vec3 N,vec3 sp,float h){vec3 dx=dFdx(sp),dy=dFdy(sp),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);return normalize(abs(det)*N-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)+N*1e-9);}${hash}${LAWN}`).replace('#include <color_fragment>', `
  vec2 p=wp.xz;vec2 mu=vec2((p.x+${GX}.)/${GX * 2}.,(p.y-(${GZ0}.))/${GZ1 - GZ0}.);float inn=step(0.,mu.x)*step(mu.x,1.)*step(0.,mu.y)*step(mu.y,1.);vec3 a=texture2D(mA,mu).rgb*inn,b=texture2D(mB,mu).rgb*inn;float aa=fwidth(p.x)+fwidth(p.y);
  float road=smoothstep(.42,.58,a.r),pave=smoothstep(.42,.58,a.g)*(1.-road),grass=max(smoothstep(.4,.6,a.b),1.-inn)*(1.-road)*(1.-pave);float dt=clamp(1.-aa*3.,0.,1.),n1=ns(p*.35),n2=ns(p*2.3),n3=ns(p*11.);
  vec3 grav=vec3(.50,.48,.44)*(.85+.2*n1+.14*n3*dt);
  vec3 lawn=lawnC(p,n1,n2)*(1.+.3*(ns(p*vec2(26.,17.))-.5)*dt);
  vec2 pv=p*vec2(2.2,4.4);pv.x+=.5*mod(floor(pv.y),2.);vec2 pf=abs(fract(pv)-.5);float jo=smoothstep(.46-aa,.5,max(pf.x,pf.y*1.0));vec3 stone=mix(vec3(.62,.54,.5),vec3(.72,.62,.55),h2(floor(pv)))*(.9+.14*n2);stone*=1.-.32*jo*clamp(1.-aa*3.5,0.,1.);stone*=.86+.24*ns(p*.55+3.);gH=-jo*.022*clamp(1.-aa*3.5,0.,1.);
  float pud=smoothstep(.5,.72,ns(p*.16)+.22*n2-.05);vec3 asph=vec3(.33,.33,.35)*(.85+.25*n3*dt+.12*n1);asph=mix(asph,vec3(.27,.27,.30),pud*.6);asph=mix(asph,vec3(.88,.86,.82),smoothstep(.3,.55,b.r)*.8);
  vec3 c=mix(mix(mix(grav,lawn,grass),stone,pave),asph,road);float sn=smoothstep(.86,1.05,b.b+.3*(ns(p*1.1)-.5)+.3*(ns(p*.45)-.5)+.12*(ns(p*4.7)-.5)+.1*(n3-.5)*dt)*(1.-road)*(1.-pave*.75);c=mix(c,vec3(.86,.85,.95)*(.92+.1*n3*dt),sn);
  gRough=mix(mix(.95,.6,pave),mix(.62,.2,pud),road);gRough=mix(gRough,.85,sn);gH=mix(gH*pave,n3*.02*dt*(1.-pud),road);c*=1.-.3*road*dt*(1.-smoothstep(.006,.022,abs(ns(p*.32+4.)+.16*ns(p*2.6)-.6)));gGlow=b.g;diffuseColor.rgb=c*c*1.18;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bumpG(normal,-vViewPosition,gH);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.27)*gGlow*3.4;');
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), gm); ground.receiveShadow = true; scene.add(ground);

// ---------- grass: real blades in a patch that travels with the camera, growing only where the map has lawn ----------
let grass = null; const gc = { value: new THREE.Vector3() }, gt = { value: 0 }, GS = 46;
if (!coarse) {
  const N = 42000, blade = []; for (let b = 0; b < 4; b++) { const a = b * 1.7 + .4, x = Math.cos(b * 2.4) * .13, z = Math.sin(b * 2.4) * .13, c = Math.cos(a) * .03, s = Math.sin(a) * .03, lx = Math.cos(b * 2.1) * .09, lz = Math.sin(b * 2.1) * .09; blade.push(x - c, 0, z - s, x + c, 0, z + s, x + lx, .8 + b % 2 * .3, z + lz); }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(blade.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); const o = new Float32Array(N * 3); for (let i = 0; i < N; i++) { o[i * 3] = Math.random() * GS * 2; o[i * 3 + 1] = Math.random() * GS * 2; o[i * 3 + 2] = Math.random(); } geo.setAttribute('off', new THREE.InstancedBufferAttribute(o, 3)); geo.instanceCount = N;
  const m = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, gu, { gc, gt }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 off;uniform vec3 gc;uniform float gt;uniform sampler2D mA,mB;varying vec3 vG;${hash}${LAWN}`).replace('#include <begin_vertex>', `
    vec2 p=mod(off.xy-gc.xy,${GS * 2}.)-${GS}.+gc.xy;vec2 mu=vec2((p.x+${GX}.)/${GX * 2}.,(p.y-(${GZ0}.))/${GZ1 - GZ0}.);float inn=step(0.,mu.x)*step(mu.x,1.)*step(0.,mu.y)*step(mu.y,1.);vec3 a=texture2D(mA,mu).rgb*inn;
    float k=max(step(.72,a.b),1.-inn)*step(a.r,.05)*step(a.g,.05)*(1.-smoothstep(${GS * .55},${GS}.,length(p-gc.xy)));k*=step(.02,k)*(.5+.75*off.z);float n1=ns(p*.35),n2=ns(p*2.3),hh=position.y;
    float an=off.z*40.;vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*position.xz;float wind=sin(gt*1.7+p.x*.25+p.y*.18)*.05+sin(gt*4.1+off.z*30.)*.02;vec3 transformed=vec3(p.x+q.x*(.6+k*.6)+wind*hh,hh*k*.42-(1.-step(.02,k))*2.,p.y+q.y*(.6+k*.6)+wind*hh*.6);vG=lawnC(p,n1,n2)*mix(.86,1.3,min(1.,hh));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG*vG*1.18;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;');
  };
  grass = new THREE.Mesh(geo, m); grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);
}

// ---------- game state ----------
const G = { state: 'load', t: 0, rt: 0, time: 50, score: 0, slow: 1, slowT: 0, shake: 0, ca: 0, combo: 0, comboT: 0, best: 0, believers: 0, over: 0, won: false, demo: true };
const P = { x: 0, z: 0, h: 0, v: 0, st: 0, kx: 0, kz: 0, y: 0, vy: 0, R: R0, b: 0, slow: 0, thin: 0, inv: 0, open: 0, look: 0, fat: 0, tip: 0, pw: null, pwT: 0, cd: 0 };
let atlas, geos, mat, rex, riders = {}, flag, vips = [], cur = null, inst = {}, ents = [], bigs = [], walls = [], grid = new Map(), clones = [], bombs = [], fans = [], cultM = [], aim, cine = null, leap = null, intro = null; const crowdT = { t: { value: 0 } };
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new V3(), tmpS = new V3(), tmpE = new THREE.Euler(), tv = new V3(), tv2 = new V3();
const cellOf = (x, z) => ((x + 260) / 8 | 0) * 1000 + ((z + 260) / 8 | 0);
const put = (e) => { if (e.r > 3) { if (!e.big) { e.big = true; bigs.push(e); } return; } const k = cellOf(e.x, e.z); if (e.k === k) return; if (e.k !== undefined) grid.get(e.k)?.delete(e); let s = grid.get(k); if (!s) grid.set(k, s = new Set()); s.add(e); e.k = k; };
const drop = (e) => { if (e.big) { e.big = false; const i = bigs.indexOf(e); if (i >= 0) bigs.splice(i, 1); return; } grid.get(e.k)?.delete(e); e.k = undefined; };
// distance from a point to the edge of a thing, round or square; hitN points away from the thing
const hitN = [0, 0]; function gapTo(e, x, z) {
  const dx = x - e.x, dz = z - e.z, T = e.T; if (!T.hw) { const d = Math.hypot(dx, dz) || .001; hitN[0] = dx / d; hitN[1] = dz / d; return d - e.r; }
  const c = Math.cos(e.a), s = Math.sin(e.a), lx = dx * c - dz * s, lz = dx * s + dz * c, k = e.s || 1, hw = T.hw * k, hd = T.hd * k, ox = lx - clamp(lx, -hw, hw), oz = lz - clamp(lz, -hd, hd); let d = Math.hypot(ox, oz), nx, nz; if (d > 1e-4) { nx = ox / d; nz = oz / d; } else { const a = hw - Math.abs(lx), b = hd - Math.abs(lz); d = -Math.min(a, b); if (a < b) { nx = Math.sign(lx) || 1; nz = 0; } else { nx = 0; nz = Math.sign(lz) || 1; } }
  hitN[0] = nx * c + nz * s; hitN[1] = -nx * s + nz * c; return d;
}
function near(x, z, r, fn) { const m = r + 3, a = (x - m + 260) / 8 | 0, b = (x + m + 260) / 8 | 0, c = (z - m + 260) / 8 | 0, d = (z + m + 260) / 8 | 0; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const s = grid.get(i * 1000 + j); if (s) for (const e of s) { const q = r + e.r, dx = e.x - x, dz = e.z - z; if (dx * dx + dz * dz < q * q) { const g = gapTo(e, x, z); if (g < r) fn(e, g); } } } for (const e of [...bigs]) { const q = r + e.r, dx = e.x - x, dz = e.z - z; if (dx * dx + dz * dz < q * q) { const g = gapTo(e, x, z); if (g < r) fn(e, g); } } }
function setM(e, s = e.s, y = e.y || 0, pitch = 0, roll = 0) { e.vs = s; e.vy = y; tmpM.compose(tmpP.set(e.x, y, e.z), tmpQ.setFromEuler(tmpE.set(pitch, e.a, roll, 'YXZ')), tmpS.setScalar(s)).toArray(e.m ||= new Float32Array(16)); }
// only what the camera can see goes to the graphics card
const frus = new THREE.Frustum(), ball = new THREE.Sphere();
function cull() {
  cam.updateMatrixWorld(); frus.setFromProjectionMatrix(tmpM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const t in inst) inst[t].count = 0; const c = cam.position;
  for (const e of ents) { const m = inst[e.t]; if (!m.visible || !(e.vs > .001)) continue; const b = m.geometry.boundingSphere, r = b.radius * e.vs, dx = e.x - c.x, dz = e.z - c.z, d2 = dx * dx + dz * dz + c.y * c.y; if (r * r < d2 * 1.4e-5) continue; ball.center.set(e.x, e.vy + b.center.y * e.vs, e.z); ball.radius = m.castShadow ? r * 1.7 : r; if (!frus.intersectsSphere(ball)) continue; const k = m.count++; m.instanceMatrix.array.set(e.m, k * 16); if (e.c) m.instanceColor.setXYZ(k, e.c.r, e.c.g, e.c.b); if (e.T.dev) m.geometry.attributes.amp.setXY(k, e.am || .06, e.i * 1.7); }
  for (const t in inst) { const m = inst[t]; if (!m.count) continue; const q = m.instanceMatrix; q.clearUpdateRanges(); q.addUpdateRange(0, m.count * 16); q.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (TYPES[t].dev) m.geometry.attributes.amp.needsUpdate = true; }
}

const PAINT = ['#f2f2f4', '#c9ccd4', '#3a3f4c', '#7d2230', '#2b4a7a', '#e8a23a', '#4d5a52', '#d9d4c8'], LANES = []; for (const [t, w, , f] of PARK.roads) if (!t) for (let i = 0; i < f.length - 2; i += 2) { const dx = f[i + 2] - f[i], dz = f[i + 3] - f[i + 1], l = Math.hypot(dx, dz); if (l > 7) LANES.push({ x: f[i], z: f[i + 1], dx, dz, l, w }); }
const PATHS = []; for (const [t, w, , f] of PARK.roads) if (t) for (let i = 0; i < f.length - 2; i += 2) { const dx = f[i + 2] - f[i], dz = f[i + 3] - f[i + 1], l = Math.hypot(dx, dz); if (l > 4) PATHS.push({ x: f[i], z: f[i + 1], dx, dz, l, w }); }
function spot(t, T) {
  if (T.road) { const s = pickOne(LANES), k = rand(.05, .95), side = Math.random() < .5 ? 1 : -1; return s.w < T.road ? null : [s.x + s.dx * k - s.dz / s.l * s.w * .26 * side, s.z + s.dz * k + s.dx / s.l * s.w * .26 * side, Math.atan2(s.dx, s.dz) + (side > 0 ? Math.PI : 0)]; }
  if (t === 'stall') return [rand(-148, -106), rand(-24, 34), pickOne([0, Math.PI / 2, -Math.PI / 2])]; if (T.bb) return [rand(-120, 125), rand(-28, 112), rand(-.4, .4)];
  if (T.dev || t === 'scoot') { const s = pickOne(PATHS), k = Math.random(); return [s.x + s.dx * k + rand(-1.6, 1.6), s.z + s.dz * k + rand(-1.6, 1.6), rand(TAU)]; }
  if (t === 'chair' || t === 'desk' || t === 'monitor' || t === 'laptop') return [rand(108, 142), rand(44, 98), rand(TAU)]; return [rand(-BX, BX), rand(BZ0, BZ1), rand(TAU)];
}
function buildWorld() {
  grid.clear(); bigs.length = 0; ents = []; walls = []; const used = {}, spawn = (t, x, z, a, y = 0) => { const T = TYPES[t], i = used[t] = (used[t] ?? -1) + 1; if (i >= T.n) return null; const e = { t, i, x, z, a, x0: x, z0: z, a0: a, y, s: (T.s || 1) * (T.uniq || T.ltr || T.hw ? 1 : rand(.9, 1.15)), r: T.r, st: 0, T, ph: rand(9), big: false }; put(e); ents.push(e); setM(e); if (T.uniq) walls.push(e); return e; };
  const ok = (x, z, r) => { let f = true; near(x, z, r, () => { f = false; }); return f; };
  for (const t in TYPES) if (TYPES[t].uniq) spawn(t, TYPES[t].x, TYPES[t].z, 0);
  [...SIGN].forEach((c, i) => { if (c !== ' ') spawn('ltr' + c, SIGNX, SIGNZ - i * SIGNW, Math.PI / 2); });
  for (const [x, z, , , a] of lamps) if (ok(x, z, .4)) spawn('lamp', x, z, a); for (const [x, z] of PARK.trees) if (ok(x, z, .6)) spawn((x * 7 + z * 13 | 0) % 5 < 2 ? 'fir' : 'tree', x, z, rand(TAU));
  for (const z of [-21.5, -5.5, 10.5]) for (let i = 0; i < 17; i++) if (Math.random() < .78) spawn('car', 135.4 + i * 2.8, z, Math.random() < .5 ? 0 : Math.PI);
  for (const t of Object.keys(TYPES).sort((a, b) => TYPES[b].r - TYPES[a].r)) {
    const T = TYPES[t]; if (T.uniq || T.ltr || t === 'lamp') continue;
    for (let i = (used[t] ?? -1) + 1; i < T.n; i++) { let q, good = false, n = 0; while (!good && n++ < 40) { q = spot(t, T); good = q && inb(q[0], q[1], 5) && !(q[0] > SIGNX - 4 && q[0] < 116 && q[1] > 34 && q[1] < 92 && T.r > .6) && ok(q[0], q[1], T.r + .4); } if (good) spawn(t, ...q); }
  }
  for (const e of ents) if (e.t === 'car') e.c = new THREE.Color(pickOne(PAINT));
}
// ---------- particles, rings, footprints ----------
const PN = 520, parts = Array.from({ length: PN }, () => ({ l: 0 })); let pi = 0, partM;
function puff(x, y, z, n, col, sp, size, up = 1, grav = 14) { if (calm) n = n / 3 | 0; for (let i = 0; i < n; i++) { const p = parts[pi = (pi + 1) % PN], a = rand(TAU), s = rand(.3, 1) * sp; Object.assign(p, { x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(.4, 1.2) * sp * up, l: 1, d: rand(1, 2), s: size * rand(.5, 1.2), g: grav, r: rand(9) }); partM.setColorAt(pi, _col.set(Array.isArray(col) ? pickOne(col) : col)); } partM.instanceColor.needsUpdate = true; }
const _col = new THREE.Color(), DUST = ['#cfc2d6', '#b8a8bf', '#e8e0ee'], PARTY = ['#ffd34d', '#ff8a3c', '#f9529b', '#8e5bff', '#41d6ff', '#ffffff'];
const rings = []; function ring(x, z, r, col = '#fff', t = .5, w = 1) { let k = rings.find((q) => q.l <= 0); if (!k) { if (rings.length > 9) return; const m = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); scene.add(m); k = { m }; rings.push(k); } k.l = 1; k.T = t; k.R = r; k.m.position.set(x, .12, z); k.m.material.color.set(col); k.w = w; k.m.visible = true; }
let feetM, feetI = 0; const FEET = 90;
// ---------- DOM bits that follow the world ----------
function project(x, y, z) { tv.set(x, y, z).project(cam); return [(tv.x * .5 + .5) * W2, (-tv.y * .5 + .5) * H2, tv.z < 1]; }
const pops = Array.from({ length: 16 }, () => { const e = document.createElement('div'); e.className = 'pop'; e.append(document.createElement('i')); $('world').append(e); return e; }); let popI = 0;
function pop(x, y, z, text, cls = '') { const e = pops[popI = (popI + 1) % pops.length], [a, b, f] = project(x, y, z); if (!f) return; e.className = 'pop ' + cls; e.style.transform = `translate(${clamp(a, 60, W2 - 60)}px,${b}px)`; const i = document.createElement('i'); i.textContent = text; e.replaceChildren(i); }
const says = []; function say(who, text, at, dur = 2.6) { const old = says.findIndex((s) => s.key === who); if (old >= 0) says.splice(old, 1)[0].e.remove(); const e = document.createElement('div'); e.className = 'say'; const i = document.createElement('i'), em = document.createElement('em'); if (who) { em.textContent = who; i.append(em); } i.append(text.replace(/^\*|\*$/g, '')); if (text[0] === '*') i.style.fontStyle = 'italic'; e.append(i); $('world').append(e); says.push({ key: who, e, at, l: dur }); if (says.length > 4) says.shift().e.remove(); }
let banT; function banner(b, s, face, dur = 2.6) { const e = $('banner'); e.className = face === undefined ? 'plainb' : ''; e.querySelector('b').textContent = b; e.querySelector('span').textContent = s || ''; if (face !== undefined) faceCss(e.querySelector('.mug'), face); void e.offsetWidth; e.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => e.classList.remove('on'), dur * 1000); }
const faceCss = (e, f) => { e.style.backgroundPosition = `${(f % 4) / 3 * 100}% ${((f / 4) | 0) / 3 * 100}%`; };
const faceEl = (f) => { const e = document.createElement('div'); e.className = 'f'; faceCss(e, f); return e; };
function count(t) { const e = $('count'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
const flash = (v) => { if (!calm) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = v; void f.offsetWidth; f.style.transition = 'opacity .35s'; f.style.opacity = 0; } };

// ---------- people ----------
function buildCast() {
  for (const k of ['iliya', 'atanas']) { const o = figure(LOOKS[RIDERS[k].f]); scene.add(o); riders[k] = { o, y: 0, vy: 0 }; }
  const fg = new THREE.PlaneGeometry(1.5, 1, 14, 6).translate(.75, 0, 0), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (1.01 + uv.getX(i) * .98) / 4, 1 - (4 - (.01 + uv.getY(i) * .98)) / 5);
  flag = new THREE.Group(); const cloth = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: atlas.map, side: THREE.DoubleSide, roughness: .7, emissive: '#fff', emissiveMap: atlas.map, emissiveIntensity: .25 })), pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, 2.6, 10), new THREE.MeshStandardMaterial({ color: '#e8e2f2', metalness: .8, roughness: .3 })); cloth.position.set(0, 2.05, 0); pole.position.y = 1.3; cloth.castShadow = true; flag.add(cloth, pole); flag.userData = { cloth, base: fg.attributes.position.array.slice() }; scene.add(flag);
  CAST.forEach((c, i) => {
    const o = new THREE.Group(), fig = figure(LOOKS[c.f]), [po, fy, top, foot, size, things] = MOUNT[c.on], mount = new THREE.Group();
    for (const [g, x, y, z, s, ry] of things) { const m = new THREE.Mesh(geos[g], mat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry || 0; if (g === 'car') { m.geometry = geos.car.clone(); const a = m.geometry.attributes.color, w = new THREE.Color('#b98cff'); for (let q = 0; q < a.count; q++) if (a.getX(q) > .95 && a.getY(q) > .95 && a.getZ(q) > .95) a.setXYZ(q, w.r, w.g, w.b); } mount.add(m); }
    o.add(mount, fig); scene.add(o); vips.push({ ...c, i, o, fig, mount, po0: po, fy0: fy, top, foot, size, hp0: c.hp, st: 0, ph: i });
  });
  const F = $('faces'); for (const v of vips) { v.el = faceEl(v.f); v.el.title = v.n; F.append(v.el); }
}
// faces are the point, so heads turn towards the camera as far as a neck allows
const faceCam = (fig, x, z, a) => { let q = Math.atan2(cam.position.x - x, cam.position.z - z) - a; q = Math.atan2(Math.sin(q), Math.cos(q)); fig.userData.look = clamp(q, -1.35, 1.35) * (Math.abs(q) > 2.6 ? .75 : 1); };
const caught = () => vips.reduce((n, v) => n + (v.st === 3), 0);

function reset() {
  for (const e of says.splice(0)) e.e.remove(); for (const b of bombs) scene.remove(b.m); for (const c of clones) scene.remove(c.root); bombs = []; clones = []; fans = []; cine = leap = null; cur = null; clearTimeout(giftT); $('banner').classList.remove('on'); $('place').classList.remove('on');
  Object.assign(G, { t: 0, time: coarse ? 50 : 40, score: 0, slow: 1, slowT: 0, shake: 0, combo: 0, comboT: 0, best: 0, believers: 0, over: 0, won: false, chat: 7, lastSec: 99, flat: 0, seen: {}, tip: 0, camOff: Math.PI, bigSaid: 0 });
  Object.assign(P, { x: 156, z: 62, h: -Math.PI / 2, v: 0, st: 0, kx: 0, kz: 0, y: 15, vy: 0, R: R0, b: 0, slow: 0, thin: 0, inv: 0, open: 1, look: 0, fat: 0, tip: 0, pw: null, pwT: 0, cd: 0, gR: 0 });
  rex.tail = 1; rex.bulges.length = 0; rex.root.rotation.set(0, 0, 0); rex.setHat('none');
  for (const v of vips) { v.st = 0; v.o.visible = false; dress(v.fig, false); v.el.className = 'f'; } for (const m of cultM) m.count = 0;
  $('count').className = ''; $('banner').classList.remove('on'); buildWorld(); intro = { t: 0, hit: false }; camH = P.h; camK = 1; hud(true);
}

// ---------- steering for everybody who is not a person: look around, take the most open way ----------
const breakable = (e) => caught() >= e.T.need || G.won;
function openWay(x, z, a, L, r, rexWay) { for (let d = 3; d <= L; d += 3.5) { const X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (!inb(X, Z, r)) return d - 3; for (const w of walls) if (!w.st && !(rexWay && breakable(w)) && Math.abs(X - w.x) < w.T.hw + r && Math.abs(Z - w.z) < w.T.hd + r) return d - 3; } return L; }
function choose(x, z, a, L, r, wants, rexWay) { let best = -1e9, out = a; for (let k = -8; k <= 8; k++) { const q = a + k * .3, c = openWay(x, z, q, L, r, rexWay); let s = c / L * 3.2 - (c < 8 ? 3 : 0) + Math.cos(q - a) * .7; for (const [g, w] of wants) s += Math.cos(q - g) * w; if (s > best) { best = s; out = q; } } return out; }
const pushOut = (o, r, slide) => { let hitW = null; for (const w of walls) { if (w.st || Math.abs(o.x - w.x) > w.T.hw + r || Math.abs(o.z - w.z) > w.T.hd + r) continue; const g = gapTo(w, o.x, o.z); if (g < r) { o.x += hitN[0] * (r - g); o.z += hitN[1] * (r - g); hitW = w; if (slide) slide(w, hitN[0], hitN[1]); } } return hitW; };

// ---------- smashing ----------
const RUB = ['#e9e6e2', '#c4573c', '#9aa3b5', '#d8d0c6'];
function smash(e, by = P, power_ = 1) {
  const T = e.T; if (e.st) return; if (T.dev) { convert(e); return; }
  drop(e); e.st = 3; e.l = 0; const dx = e.x - by.x, dz = e.z - by.z, d = Math.hypot(dx, dz) || 1, m = T.m || .5, k = (13 / (.6 + m * .55)) * power_, f = P.v * (.95 / (.75 + m * .25)); e.vx = dx / d * k + Math.sin(P.h) * f * rand(.7, 1.15); e.vz = dz / d * k + Math.cos(P.h) * f * rand(.7, 1.15); e.vyy = rand(9, 15) / (.75 + m * .3) * power_; e.rx = e.rz = 0; e.wx = rand(-7, 7) / (.5 + m * .5); e.wz = rand(-7, 7) / (.5 + m * .5); e.wy = rand(-4, 4);
  scoreHit(e.x, 1.5, e.z, m); if (m >= 1) { puff(e.x, 1, e.z, T.ltr ? 10 : 7, T.ltr ? ['#fff', '#ff8a2b'] : ['tree', 'fir', 'xmas'].includes(e.t) ? ['#5c7a3a', '#7c5a3c', '#fff'] : DUST, 9, .28); G.shake = Math.max(G.shake, .18 + m * .1); }
}
function scoreHit(x, y, z, m) {
  G.combo++; G.comboT = 1.6; G.best = Math.max(G.best, G.combo); const pts = Math.round((10 + m * 40) * (1 + Math.min(4, G.combo / 20))); G.score += pts; P.b = Math.min(1, P.b + .035 + m * .06); A.eat(G.combo, m > .9 ? 1 : .2); if (m >= 2.5) { A.boom(); pop(x, y + 3, z, '+' + pts, 'big2'); }
}
function convert(e) { drop(e); e.st = 2; e.rt = 1e9; setM(e, 0); G.believers++; const f = { x: e.x, z: e.z, a: Math.atan2(P.x - e.x, P.z - e.z), s: 0, y: 0, vy: 9, k: G.believers % 3 }; fans.push(f); if (fans.length > 170) fans.shift(); scoreHit(e.x, 2, e.z, .1); A.plop(); }
function flatten(w) {
  if (w.st) return; w.st = 4; w.l = 0; drop(w); A.boom(); A.roar(1.3); G.shake = 1.6; G.slow = .35; G.slowT = .22; flash(.25); const pts = Math.round((w.T.hw * w.T.hd * 2 + 400) / 50) * 50; G.score += pts; P.b = 1; G.flat++; count(w.T.name.replace(/^(the|an?) /, '').replace(/^./, (c) => c.toUpperCase()) + ': flat'); if (!G.won) { G.time += 3; pop(P.x, P.R * 1.6, P.z, '+3 s', 'big2'); }
  for (let i = 0; i < 9; i++) puff(w.x + rand(-w.T.hw, w.T.hw), rand(1, 6), w.z + rand(-w.T.hd, w.T.hd), 8, i % 2 ? DUST : RUB, 16, rand(.5, 1.1));
}
function shock(r, p = 1) { let n = 0; ring(P.x, P.z, r, '#fff', .5); puff(P.x, .3, P.z, 30, DUST, r * 1.1, .5); near(P.x, P.z, r, (e) => { if (!e.st && !e.T.uniq && n++ < 40) smash(e, P, p); }); }
const riderPos = (k) => { const o = riders[k].o.position; return [o.x, o.y + P.R * .75, o.z]; };

// ---------- the people being chased ----------
function sendNext() {
  const v = vips.find((q) => !q.st); cur = v || null; if (!v) return; v.st = 1; v.hp = v.hp0; v.goal = 0; v.y = 0; v.air = 0; v.said = 1.2; v.dropT = 3; v.think = 0; v.jt = 1; v.jk = 0; v.age = 0; v.stun = 0; v.v = 0; v.sc = v.size * (.62 + .38 * P.R / R0); v.H = v.top * v.sc; v.rad = v.foot * v.sc; v.po = v.po0; v.mount.visible = true; v.fig.position.y = v.fy0; v.o.scale.setScalar(v.sc); v.o.visible = true;
  if (v.i === 0) { v.x = 78; v.z = 64; v.a = -Math.PI / 2; } else { const g = v.to[0], base = Math.atan2(g[0] - P.x, g[1] - P.z); let done = false; for (let n = 0; n < 90 && !done; n++) { const a = base + rand(-1, 1) * (.2 + n * .035), d = rand(40, 54); v.x = P.x + Math.sin(a) * d; v.z = P.z + Math.cos(a) * d; done = inb(v.x, v.z, 8) && walls.every((w) => w.st || gapTo(w, v.x, v.z) > 5) && (n > 45 || openWay(P.x, P.z, a, d, 3) >= d - 4); } v.a = Math.atan2(v.x - P.x, v.z - P.z); puff(v.x, 1, v.z, 20, PARTY, 8, .25); }
  hud(true); if (v.boss) { banner('Biser, who codes only in Claude', 'Three bites. He throws PDFs.', v.f, 3); A.roar(1.2); }
}
function simVip(dt) {
  const v = cur; if (!v || v.st !== 1) return; const dx = v.x - P.x, dz = v.z - P.z, d = v.d = Math.hypot(dx, dz), V = baseV(P.R); v.ph += dt; v.age += dt; v.stun = Math.max(0, v.stun - dt); if (v.air > 0) { v.air -= dt; v.x += Math.sin(v.a) * 30 * dt; v.z += Math.cos(v.a) * 30 * dt; v.x = clamp(v.x, -BX + 5, BX - 5); v.z = clamp(v.z, BZ0 + 5, BZ1 - 5); const t = 1 - v.air / .7; v.y = Math.sin(Math.max(0, t) * Math.PI) * 9; if (v.air <= 0) { v.y = 0; puff(v.x, .3, v.z, 14, DUST, 7, .3); } }
  else {
    if ((v.think -= dt) <= 0) { v.think = .12; const g = v.to[v.goal % v.to.length]; if (Math.hypot(g[0] - v.x, g[1] - v.z) < 20) v.goal++; v.want = choose(v.x, v.z, v.a, 30, v.rad + 1.5, [[Math.atan2(g[0] - v.x, g[1] - v.z), 1.1], [Math.atan2(dx, dz), d < 40 ? 1.5 : .3]]) + Math.sin(v.ph * 1.7) * .22; }
    if (v.jk > 0) v.jk -= dt; else if (v.i > 1 && (v.jt -= dt) <= 0 && d < reach() * 1.25) { v.jt = Math.max(1.5, 3.4 - v.i * .17); v.jk = .5; const l = openWay(v.x, v.z, v.a + 1.2, 24, v.rad + 2), r = openWay(v.x, v.z, v.a - 1.2, 24, v.rad + 2), sg = Math.abs(l - r) < 5 ? (Math.random() < .5 ? 1 : -1) : l > r ? 1 : -1; v.want = v.a + 1.25 * sg; v.think = .5; puff(v.x, .3, v.z, 8, DUST, 6, .35); } v.a = turnTo(v.a, v.want ?? v.a, dt * (v.jk > 0 ? 6 : 3.4)); const hard = (v.i ? .71 + v.i * .026 : .62) - clamp((v.age - 14) * .016, 0, .3), k = v.jk > 0 ? hard + .22 : d < 16 ? hard + .08 : d < 36 ? hard : d < 64 ? hard * .74 : .36, foot = v.hp < v.hp0 && !v.boss ? .86 : 1; v.v = damp(v.v, v.stun > 0 ? 0 : V * k * foot, 3, dt); v.x += Math.sin(v.a) * v.v * dt; v.z += Math.cos(v.a) * v.v * dt; pushOut(v, v.rad + .6); v.x = clamp(v.x, -BX + 3, BX - 3); v.z = clamp(v.z, BZ0 + 3, BZ1 - 3); v.y = v.on === 'orca' && v.hp === v.hp0 ? Math.abs(Math.sin(v.ph * 5)) * 1.5 : v.po === 'run' ? Math.abs(Math.sin(v.ph * 11)) * .3 : 0;
    near(v.x, v.z, v.rad + .3, (e) => { if (!e.st && !e.T.uniq && !e.T.dev) { smash(e, v, .5); G.combo--; P.b = Math.max(0, P.b - .03); } });
    if (Math.random() < dt * 22) puff(v.x - Math.sin(v.a) * v.rad, .2, v.z - Math.cos(v.a) * v.rad, 1, DUST, 3, .28, .6);
    if (v.drop && (v.dropT -= dt) <= 0 && d < 46 && d > 9 && !(v.hp < v.hp0 && !v.boss)) { v.dropT = v.boss ? 1.5 : 2.5; const g = v.drop, m = new THREE.Mesh(geos[g], mat); m.scale.setScalar({ pdf: 3.2, orca: .85, t3: .8, chair: 2 }[g]); m.castShadow = true; scene.add(m); bombs.push({ m, g, x: v.x, z: v.z, y: v.H * .6, vy: 7, vx: -dx / d * 7 + rand(-3, 3), vz: -dz / d * 7 + rand(-3, 3), l: 6 }); }
  }
  v.o.position.set(v.x, v.y, v.z); v.o.rotation.set(v.stun > 0 ? Math.sin(v.ph * 30) * .12 : v.air > 0 ? v.ph * 9 : 0, v.a, Math.sin(v.ph * 9) * .05);
  if ((v.said -= dt) <= 0 && d < 50) { v.said = v.boss ? 5 : 99; say(v.n, v.boss ? pickOne(BOSS_LINES) : v.pre, () => (v.st === 1 ? [v.x, v.y + v.H * 1.12, v.z] : null), 3.4); }
  if (!cine && !leap && v.air <= 0 && d < P.R * .5 + v.rad + .8) bite(v);
}
const reach = () => (P.R * .95 + 7) * (coarse ? 1.2 : 1);
function lock() { const v = cur; if (!v || v.st !== 1 || v.air > 0) return 9; const d = v.d ?? 99; let q = Math.atan2(v.x - P.x, v.z - P.z) - P.h; q = Math.abs(Math.atan2(Math.sin(q), Math.cos(q))); return q < (coarse ? 1.3 : 1.05) ? d / reach() : 9; }
function doPounce() {
  if (cine || leap || intro || P.cd > 0 || P.slow > 0 || !(G.state === 'play' || G.demo)) return; const k = lock(); leap = { t: 0, T: .5, x: P.x, z: P.z, v: k <= 1 ? cur : null, miss: k > 1 && k < 1.7 }; A.dash(); A.roar(.35); rex.sqV -= 5; puff(P.x, .2, P.z, 16, DUST, P.R * 1.5, .4, .5);
  if (leap.v) { P.h = Math.atan2(cur.x - P.x, cur.z - P.z); G.slow = .45; G.slowT = .3; } G.pounced = 1;
}
function simLeap(dt) {
  const L = leap; L.t += dt; const t = Math.min(1, L.t / L.T); P.y = Math.sin(t * Math.PI) * P.R * .62;
  if (L.v) { P.h = turnTo(P.h, Math.atan2(L.v.x - P.x, L.v.z - P.z), dt * 14); P.x = lerp(L.x, L.v.x - Math.sin(P.h) * P.R * .3, t); P.z = lerp(L.z, L.v.z - Math.cos(P.h) * P.R * .3, t); } else { const s = baseV(P.R) * 1.75; P.x += Math.sin(P.h) * s * dt; P.z += Math.cos(P.h) * s * dt; }
  if (t < 1) return; leap = null; P.y = 0; P.cd = .35; A.boom(); G.shake = .7; shock(P.R * .75 + 2.5); if (L.v && L.v.st === 1) bite(L.v); else if (L.miss) { P.slow = .75; P.b *= .4; rex.hit(8); A.bonk(); pop(P.x, P.R * 1.4, P.z, 'Too early!', 'bad'); for (const k in riders) riders[k].vy = P.R * 5; }
}
function bite(v) {
  v.hp--; if (v.hp > 0) { // the ride goes, the rider keeps running
    G.slow = .25; G.slowT = .35; G.shake = 1; flash(.3); A.gulp(); A.boom(); G.score += 500; P.b = 1; G.time += 3; pop(v.x, v.H, v.z, '+3 s', 'big2'); puff(v.x, v.H * .4, v.z, 40, v.boss ? ['#d97757', '#fff4dc', '#2a2624'] : PARTY, 15, .45); rex.swallow(.6); v.air = .7; v.a = P.h + rand(-.5, .5); v.stun = 1.1; v.dropT = 2;
    if (!v.boss) { v.mount.visible = false; v.fig.position.y = 0; v.po = 'run'; v.sc *= 1.25; v.o.scale.setScalar(v.sc); v.H = 1.95 * v.sc; v.rad = .5 * v.sc; pop(P.x, P.R * 1.5, P.z, { orca: 'Orca: eaten', car: 'Car: eaten', t3: 'T3 van: eaten' }[v.on], 'big2'); say(v.n, '*starts running*', () => (v.st === 1 ? [v.x, v.y + v.H * 1.12, v.z] : null), 1.6); } else pop(P.x, P.R * 1.5, P.z, ['', 'Context lost', 'Rate limited'][v.hp], 'big2'); return;
  }
  v.st = 2; cine = { t: 0, v, x: v.x, z: v.z, y: v.y, side: Math.random() < .5 ? 1 : -1 }; P.v *= .5; v.po = 'panic'; v.mount.visible = false; v.fig.position.y = 0; A.roar(.6);
}
let giftT;
function simCine(dt) {
  const c = cine, v = c.v; c.t += dt; rex.mouthPos(tv2); const t = clamp(c.t / .42);
  if (!c.done) { const lift = P.R * .32 * Math.sin(t * Math.PI); v.o.position.set(lerp(c.x, tv2.x, t), lerp(c.y, tv2.y - v.sc * .7, t) + lift, lerp(c.z, tv2.z, t)); v.o.scale.setScalar(v.sc * (1 - .25 * t)); v.o.rotation.set(0, Math.atan2(cam.position.x - v.o.position.x, cam.position.z - v.o.position.z) + Math.sin(c.t * 24) * .3, Math.sin(c.t * 30) * .2); P.open = 1; }
  if (t >= 1 && !c.done) { c.done = 1; v.o.visible = false; v.st = 3; const n = caught(); A.gulp(); A.power(); flash(.45); G.shake = 1; G.ca = .02; puff(tv2.x, tv2.y, tv2.z, 46, PARTY, P.R * 2, P.R * .05); v.fig.traverse?.((o) => { o.castShadow = false; }); P.open = 0; P.fat = .22; rex.swallow(.5, () => { v.o.visible = true; dress(v.fig, true); rex.sqV += 5; }); rex.sqV += 3; const add = v.boss ? 0 : 7; G.time += add; G.score += 1000 + v.i * 250; count(v.boss ? 'All 11!' : `${v.n}: eaten`); if (add) pop(P.x, P.R * 1.7, P.z, `+${add} s`, 'big2'); P.gR = n; v.el.className = 'f on'; hud(true); }
  if (c.t > 1.25) { cine = null; P.v = baseV(P.R); P.b = Math.max(P.b, .6); P.inv = 1; banner(v.n + ' switched to Rex', v.post[0] === '*' ? v.post.slice(1, -1) : '“' + v.post + '”', v.f, 2.8); gift(v.gift); clearTimeout(giftT); giftT = setTimeout(() => { if (G.state === 'play' || G.demo) banner(GIFTS[v.gift], '', undefined, 2); }, 3000); shock(P.R * 1.2 + 3); A.roar(.8); if (v.boss) win(); else sendNext(); }
}
function gift(k) {
  if (['santa', 'hardhat', 'orca', 'crown'].includes(k)) rex.setHat(k); if (k === 'tail') rex.tail = 1.7; if (k === 'coffee' || k === 'founder' || k === 'node') { P.pw = k; P.pwT = k === 'founder' ? 14 : 9; }
  if (k === 'v33') P.gR += 1.6; if (k === 'tmux' || k === 'php') { const c = k === 'tmux' ? new Rex({ xray: false, tint: '#bfe9ff' }) : { root: new THREE.Mesh(geos.elephant, mat) }; c.kind = k; if (k === 'php') c.root.castShadow = true; scene.add(c.root); Object.assign(c, { x: P.x, z: P.z, h: P.h, side: k === 'php' ? -1 : 1, ph: 0 }); clones.push(c); }
}
function win() { G.won = true; G.bonus = Math.round(G.time) * 100; G.score += G.bonus; G.time = 20; P.gR = 17; cur = null; A.win(); clearTimeout(giftT); setTimeout(() => banner('Everyone uses Rex now', '20 seconds of joy. Flatten Sofia Tech Park.', undefined, 4), 300); for (let i = 0; i < 6; i++) setTimeout(() => puff(P.x + rand(-9, 9), 12, P.z + rand(-9, 9), 40, PARTY, 13, .5), i * 260); hud(true); }

// ---------- input ----------
const keys = {}, ptr = { on: false, id: null, x: 0, sx: 0, y: 0, t: 0, moved: 0, far: 90, full: 60 };
// touch: the first thumb is the stick, wherever it lands; any other finger pounces
const stick = $('stick'), stickAt = () => { stick.style.transform = `translate(${ptr.sx}px,${ptr.y}px)`; stick.firstElementChild.style.transform = `translate(${clamp(ptr.x - ptr.sx, -46, 46)}px,0)`; };
addEventListener('keydown', (e) => {
  if (e.repeat) return; const k = e.code; if (e.metaKey || e.ctrlKey) return; keys[k] = true; const btn = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement; if (/^(Arrow|Space)/.test(k) && !(btn && k === 'Space')) e.preventDefault();
  if (G.state === 'play') { if (k === 'Space' || k === 'KeyW' || k === 'ArrowUp') doPounce(); if (k === 'Escape' || k === 'KeyP') pause(); } else if (G.state === 'pause') { if (k === 'Escape' || k === 'KeyP') resume(); }
  else if (G.state === 'title' && !btn && (/^(Arrow|Space|Enter)/.test(k) || ['KeyA', 'KeyD', 'KeyW'].includes(k))) play();
  else if (G.state === 'over' && G.over > 1.6 && !btn && ['Space', 'Enter', 'KeyR'].includes(k)) play(); // arrows are still held down when a run ends, so they don't skip the result
  if (k === 'KeyM') toggleMute();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
$('c').addEventListener('pointerdown', (e) => { if (G.state === 'title') { play(); return; } if (G.state !== 'play') return; e.preventDefault(); if (ptr.on && e.pointerId !== ptr.id) { doPounce(); return; } focus(); const touch = e.pointerType !== 'mouse'; Object.assign(ptr, { on: true, id: e.pointerId, x: e.clientX, sx: e.clientX, y: e.clientY, t: performance.now(), moved: 0, far: touch ? 58 : 90, full: touch ? 46 : 60 }); if (touch) { stick.className = 'on'; stickAt(); } });
addEventListener('pointermove', (e) => { if (!ptr.on || e.pointerId !== ptr.id) return; ptr.x = e.clientX; ptr.moved = Math.max(ptr.moved, Math.abs(ptr.x - ptr.sx)); if (Math.abs(ptr.x - ptr.sx) > ptr.far) ptr.sx = ptr.x - Math.sign(ptr.x - ptr.sx) * ptr.far; stickAt(); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerId !== ptr.id || !ptr.on) return; ptr.on = false; stick.className = ''; if (t === 'pointerup' && ptr.moved < 12 && performance.now() - ptr.t < 260) doPounce(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.state === 'play' && !G.bot) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.bot) pause(); });
$('c').addEventListener('contextmenu', (e) => e.preventDefault()); $('pounce').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); doPounce(); });
let muted = store.get('mute', false); function toggleMute() { muted = !muted; store.set('mute', muted); A.setOn(!muted); $('mute').textContent = muted ? 'Muted' : 'Sound'; }
$('mute').textContent = muted ? 'Muted' : 'Sound'; $('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); }; $('pausebtn').onclick = (e) => { e.currentTarget.blur(); pause(); }; $('resume').onclick = resume; $('quit').onclick = () => { setState('play'); G.time = 0; }; $('play').onclick = play; $('again').onclick = play;
function pause() { setState('pause'); A.setPlaying(false); } function resume() { setState('play'); A.setPlaying(true); }
function setState(s) { G.state = s; document.body.dataset.state = s; if (s !== 'play') { ptr.on = false; stick.className = ''; $('mark').style.display = 'none'; } }
function play() { A.start(); A.setOn(!muted); A.setLevel(1); G.demo = false; reset(); setState('play'); A.setPlaying(true); document.activeElement?.blur?.(); focus(); }
function steer() { if (G.bot || G.demo) return (G.bot || autopilot)(); let s = 0; if (keys.KeyA || keys.ArrowLeft) s--; if (keys.KeyD || keys.ArrowRight) s++; if (ptr.on) { const v = clamp((ptr.x - ptr.sx) / ptr.full, -1, 1); s += Math.sign(v) * Math.abs(v) ** 1.35; } s = clamp(s, -1, 1); return coarse ? homing(s) : s; }
// a thumb is less exact than a key, so on touch Rex leans towards the one he chases, and gives way as you steer
function homing(s) { if (!cur || cur.st !== 1 || (cur.d ?? 99) > 80) return s; let q = Math.atan2(cur.x - P.x, cur.z - P.z) - P.h; q = Math.atan2(Math.sin(q), Math.cos(q)); return Math.abs(q) > 1.15 ? s : clamp(s + clamp(-q * 1.8, -1, 1) * .6 * (1 - Math.abs(s)), -1, 1); }
// the demo behind the title plays by the same rules
let apT = 0, apA = 0; function autopilot() { const v = cur, w = G.won ? walls.find((q) => !q.st && q.T.id !== 'tower') || { x: 0, z: 0 } : v || { x: 0, z: 0 }; if ((apT -= .016) <= 0) { apT = .12; const g = Math.atan2(w.x - P.x, w.z - P.z); apA = G.won ? g : choose(P.x, P.z, P.h, 26, P.R * .4 + 1, [[g, 2.6]], true); } let q = apA - P.h; q = Math.atan2(Math.sin(q), Math.cos(q)); const k = lock(); if (v && k < .85 && Math.random() < (G.skill ?? 1) * .12) doPounce(); return clamp(-q * 2.6, -1, 1); }

// ---------- simulation ----------
const turnTo = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + clamp(d, -k, k); };
function simIntro(dt) { // out through the office windows
  const I = intro; I.t += dt; const t = I.t; P.open = 1; if (t < .18) { P.v = 0; return; } if (!I.go) { I.go = 1; P.vy = 5; } P.v = 34; P.x -= P.v * dt; P.vy -= 30 * dt; P.y = Math.max(0, P.y + P.vy * dt);
  if (!I.hit && P.x < 148.5) { I.hit = true; A.boom(); A.roar(1.6); A.bonk(); flash(.5); G.shake = 1.5; G.slow = .22; G.slowT = .75; for (let i = 0; i < 5; i++) puff(146, 10 + i * 2.4, 56 + i * 3, 26, ['#cfe6ff', '#ffffff', '#7fa6d8', '#3a5278'], 17, .5, .5); for (const e of ents) if (!e.st && ['desk', 'chair', 'monitor', 'laptop'].includes(e.t)) { drop(e); e.st = 3; e.l = -rand(1.2); e.x = 145; e.z = rand(54, 72); e.y = rand(9, 20); e.vx = -rand(9, 30); e.vz = rand(-9, 9); e.vyy = rand(0, 10); e.rx = e.rz = 0; e.wx = rand(-6, 6); e.wz = rand(-6, 6); e.wy = rand(-6, 6); } }
  if (I.hit && P.y <= 0) { intro = null; P.y = P.vy = 0; A.boom(); G.shake = 1.8; G.slowT = 0; G.slow = 1; rex.hit(9); shock(15, 1.25); P.b = .6; P.v = baseV(P.R); sendNext(); if (!G.demo) count('Get Katya!'); }
}
function sim(dt) {
  G.t += dt; if (intro) { simIntro(dt); simStuff(dt); return; } if (cine) { simStuff(dt * .3); return; }
  G.time -= dt; const sec = Math.ceil(G.time); if (sec !== G.lastSec) { G.lastSec = sec; if (sec <= 10 && sec > 0 && !G.demo) { A.beep(sec <= 3); if (sec <= 5) count(sec); } } if (G.time <= 0) { end(); return; }
  for (const k of ['slow', 'thin', 'inv', 'cd', 'pwT']) P[k] = Math.max(0, P[k] - dt); if (!P.pwT) P.pw = null; if ((G.comboT -= dt) <= 0) G.combo = 0; P.b = Math.max(0, P.b - dt * (.1 + P.b * .16)); P.fat = Math.max(0, P.fat - dt * .3); P.R = damp(P.R, G.won ? P.gR : sizeOf(P.gR), 3, dt);
  const s = steer(), brake = keys.KeyS || keys.ArrowDown; P.st = damp(P.st, s, 11, dt); const fast = P.pw === 'coffee' || P.pw === 'node' ? 1.22 : 1, want = baseV(P.R) * (1 + .5 * P.b) * fast * (P.slow > 0 ? .3 : 1) * (brake ? .5 : 1);
  if (leap) simLeap(dt); else { P.h -= P.st * (brake ? 3.4 : 2.35) * dt; P.v = damp(P.v, want, P.v > want ? 4 : 2.6, dt); P.x += (Math.sin(P.h) * P.v + P.kx) * dt; P.z += (Math.cos(P.h) * P.v + P.kz) * dt; } P.kx = damp(P.kx, 0, 5, dt); P.kz = damp(P.kz, 0, 5, dt); G.turn = -P.st;
  // walls: too big to break yet means slide along them, never stop dead
  for (const w of walls) { if (w.st) continue; const r = P.R * .36; if (Math.abs(P.x - w.x) > w.T.hw + r || Math.abs(P.z - w.z) > w.T.hd + r) continue; const g = gapTo(w, P.x, P.z); if (g > r) continue; if (breakable(w)) { flatten(w); continue; } const [nx, nz] = hitN, into = -(Math.sin(P.h) * nx + Math.cos(P.h) * nz); P.x += nx * (r - g); P.z += nz * (r - g); if (into > 0) { const side = Math.sin(P.h) * -nz + Math.cos(P.h) * nx >= 0 ? 1 : -1, along = Math.atan2(-nz * side, nx * side); P.h = turnTo(P.h, along + 0, dt * 9); if (into > .5 && P.inv <= 0) { P.inv = 1.2; A.bonk(); G.shake = .7; P.b *= .6; rex.hit(5); puff(P.x - nx * r, P.R * .5, P.z - nz * r, 14, RUB, 9, .35); const need = w.T.need - caught(); pop(P.x, P.R * 1.5, P.z, `${need} more ${need === 1 ? 'catch' : 'catches'} to break it`, 'bad'); } } }
  const ox = P.x, oz = P.z; P.x = clamp(P.x, -BX, BX); P.z = clamp(P.z, BZ0, BZ1); if (ox !== P.x || oz !== P.z) P.h = turnTo(P.h, Math.atan2(-P.x, -P.z), dt * 5);
  if (P.y < P.R * .5) { let n = 0; near(P.x + Math.sin(P.h) * P.R * .2, P.z + Math.cos(P.h) * P.R * .2, P.R * .36 + .6 + (P.pw === 'node' ? 2 : 0), (e) => { if (!e.st && !e.T.uniq && n++ < 14) smash(e); }); near(P.x, P.z, P.R * .7 + 3, (e) => { if (e.T.dev && !e.st) convert(e); }); }
  simVip(dt); const k = lock(); P.open = Math.max(k < 1.5 ? clamp(1.7 - k) : 0, leap ? 1 : 0); if (cur && cur.st === 1) { let q = Math.atan2(cur.x - P.x, cur.z - P.z) - P.h; q = Math.atan2(Math.sin(q), Math.cos(q)); P.look = Math.abs(q) < 1.7 ? clamp(q, -.8, .8) : 0; } else P.look = 0;
  G.stepD = (G.stepD || 0) + P.v * dt; if (G.stepD > P.R * .62 && P.y <= 0) { G.stepD = 0; G.foot = !G.foot; const q = G.foot ? 1 : -1, fx = P.x + Math.cos(P.h) * P.R * .13 * q, fz = P.z - Math.sin(P.h) * P.R * .13 * q; feetM.setMatrixAt(feetI = (feetI + 1) % FEET, tmpM.compose(tmpP.set(fx, .045 + feetI * .0004, fz), tmpQ.setFromEuler(tmpE.set(0, P.h, 0)), tmpS.set(P.R * .1, 1, P.R * .16))); feetM.instanceMatrix.needsUpdate = true; puff(fx, .05, fz, 2, DUST, 3, .3, .6); G.shake = Math.max(G.shake, .1); A.step_(.3); }
  for (const c of clones) { c.ph += dt; const off = P.R * 1.25 + 1, bx = P.x - Math.sin(P.h) * P.R * .2 - Math.cos(P.h) * off * c.side, bz = P.z - Math.cos(P.h) * P.R * .2 + Math.sin(P.h) * off * c.side, X = c.x, Z = c.z; c.x = damp(c.x, bx, 6, dt); c.z = damp(c.z, bz, 6, dt); if (Math.hypot(c.x - X, c.z - Z) > .02) c.h = turnTo(c.h, Math.atan2(c.x - X, c.z - Z), dt * 8); const r = P.R * (c.kind === 'php' ? .5 : .55); c.root.position.set(c.x, c.kind === 'php' ? Math.abs(Math.sin(c.ph * 9)) * r * .3 : 0, c.z); c.root.rotation.set(c.kind === 'php' ? Math.sin(c.ph * 9) * .12 : 0, c.h, 0); c.root.scale.setScalar(c.kind === 'php' ? r * .5 : r / 2.9); c.update?.(dt, { run: .9, open: .3 + .3 * Math.sin(c.ph * 6) }); near(c.x, c.z, r * .4 + .4, (e) => { if (!e.st && !e.T.uniq) smash(e, c); }); }
  simStuff(dt);
  for (const q of PLACES) if (!G.seen[q[0]] && Math.hypot(P.x - q[2], P.z - q[3]) < q[4] + 6 && G.t > 5) { for (const p of PLACES) if (p !== q && G.seen[p[0]] && G.t - G.seen[p[0]] < 4) return; G.seen[q[0]] = G.t; const e = $('place'); e.firstElementChild.textContent = q[0]; e.lastElementChild.textContent = q[1]; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  if ((G.chat -= dt) <= 0 && !says.length) { G.chat = rand(9, 13); const r = pickOne(['iliya', 'atanas']); say(RIDERS[r].n, pickOne(RIDERS[r].lines), () => riderPos(r), 2.6); }
  A.setLevel(G.time < 12 || G.won || cur?.boss ? 3 : P.b > .55 ? 3 : P.b > .2 ? 2 : 1);
}
function simStuff(dt) {
  for (const e of ents) {
    if (e.st === 3) { e.l += dt; e.vyy -= 26 * dt; e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.vyy * dt; if (e.y < 0) { e.y = 0; if (e.vyy < -5 && e.T.m > 1) G.shake = Math.max(G.shake, .12); e.vyy *= -.38; e.vx *= .62; e.vz *= .62; e.wx *= .55; e.wz *= .55; e.wy *= .6; } e.rx += e.wx * dt; e.rz += e.wz * dt; e.a += e.wy * dt; const s = e.s * clamp((3.4 - e.l) * 2); setM(e, s, e.y, e.rx, e.rz); if (e.l > 3.4) { e.st = 2; e.rt = rand(16, 26); setM(e, 0); } }
    else if (e.st === 2) { if ((e.rt -= dt) <= 0) { e.rt = 2; if (Math.hypot(e.x0 - P.x, e.z0 - P.z) > 85 && !e.T.ltr && !['desk', 'chair', 'monitor', 'laptop'].includes(e.t)) { Object.assign(e, { x: e.x0, z: e.z0, a: e.a0, y: 0, st: 0, big: false }); put(e); setM(e); } } }
    else if (e.st === 4) { e.l += dt; const t = e.l / 1.9, H = e.T.h; if (Math.random() < dt * 26) puff(e.x + rand(-1, 1) * e.T.hw, .6, e.z + rand(-1, 1) * e.T.hd, 4, DUST, 9, rand(.6, 1.6), .8); e.y = -H * t * t * 1.05; setM(e, 1, e.y, Math.sin(e.l * 21) * .012 + t * .05, Math.sin(e.l * 17) * .015 + t * .04 * (e.ph > 4 ? 1 : -1)); if (t >= 1) { e.st = 5; setM(e, 0); G.shake = Math.max(G.shake, .5); } }
  }
  for (let i = bombs.length; i--;) { const b = bombs[i]; b.l -= dt; b.vy -= 20 * dt; b.y += b.vy * dt; if (b.y < 1.1) { b.y = 1.1; b.vy = 0; b.vx *= .9; b.vz *= .9; } b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, b.y + (b.g === 'pdf' ? 1.1 : -1), b.z); b.m.rotation.set(0, G.t * 3, b.vy ? G.t * 8 : 0); const close = Math.hypot(P.x - b.x, P.z - b.z) < P.R * .34 + 1.2; if (close && P.y < 2 && P.inv <= 0) { P.slow = .8; P.b = 0; P.inv = 1.2; if (b.g === 'pdf') P.thin = 1.6; rex.hit(8); A.bonk(); G.shake = .9; G.ca = .02; puff(b.x, 1, b.z, 20, PARTY, 9, .3); pop(P.x, P.R * 1.5, P.z, { pdf: 'Horrible margins', orca: 'Orca’d', t3: 'T3’d', chair: 'Chair’d' }[b.g], 'bad'); for (const k in riders) riders[k].vy = P.R * 5; b.l = 0; } if (b.l <= 0) { scene.remove(b.m); bombs.splice(i, 1); } }
}

// ---------- everything visual that runs in every state ----------
const look = new V3(), camP = new V3(), PARTM = 1; let camK = 1, camH = 0;
function present(dt, rdt) {
  const R = P.R, over = G.state === 'over', k = R / 2.9, run = over ? 0 : clamp(P.v / baseV(R)); view.rex.value.set(P.x, P.y + R * .5, P.z); view.r.value = R;
  const fall = over && !G.won ? clamp((G.over - .2) * 1.7) : 0; P.tip = 1.5 * fall * fall; if (fall >= 1 && !G.thud) { G.thud = 1; A.boom(); G.shake = 1; puff(P.x, .3, P.z, 40, DUST, R * 2, R * .1); }
  rex.root.position.set(P.x, P.y + R * .16 * fall, P.z); rex.root.rotation.y = P.h; rex.root.scale.setScalar(k);
  rex.update(dt, { run, turn: G.turn || 0, open: over ? .25 : P.open, look: P.look, air: P.y > .1, dizzy: P.slow > 0, zoom: P.pw === 'coffee', headS: P.pw === 'founder' ? 2.1 : 1, ball: P.pw === 'node', thin: P.thin > 0, fat: P.fat, dance: over && G.won, dead: over && !G.won, scared: !over && G.time < 6, pitch: leap ? -.35 + leap.t * 1.4 : intro ? -.2 : 0, tip: P.tip }); rex.root.updateMatrixWorld(true);
  // everybody on his back rides backwards, so you can see their faces
  const sit = (o, u, side, rs, extra, i) => { rex.seat(u, tv2); const lat = side * tv2.r * .8; tv2.y += extra - Math.abs(side) * tv2.r * .3; tv2.x += lat; rex.in.localToWorld(tv2); o.position.copy(tv2); o.position.y -= rs * .84; o.rotation.set(0, P.h + Math.PI, Math.sin(G.t * 11 + i) * .07 * run); o.scale.setScalar(rs); faceCam(o, o.position.x, o.position.z, o.rotation.y); };
  ['iliya', 'atanas'].forEach((n, i) => { const r = riders[n], rs = R * .27; r.vy -= 26 * dt * 2; r.y += r.vy * dt; if (r.y < 0) { r.y = 0; r.vy = r.vy < -9 ? -r.vy * .35 : run * 3 * (Math.random() < .15 ? 1 : 0); } if (fall) { r.o.position.set(P.x + (i ? -2.6 : -1.5) * k, 0, P.z + (i ? -.5 : .7) * k); r.o.rotation.set(0, G.t, 0); r.o.scale.setScalar(rs); } else sit(r.o, i ? .5 : .64, 0, rs, r.y / k, i * 2); pose(r.o, over && G.won ? 'cheer' : i ? (r.y > .5 || leap ? 'panic' : 'ride') : 'flag', dt, 1); if (!i) { r.o.updateMatrixWorld(true); r.o.userData.arms[1].f.localToWorld(flag.position.set(0, -.3, .02)); flag.scale.setScalar(rs * .8); flag.position.y -= rs * .55; flag.rotation.set(0, Math.atan2(cam.position.x - flag.position.x, cam.position.z - flag.position.z) + Math.sin(G.t * 2.4) * .22, cine || over ? 0 : -.55, 'YXZ'); } });
  { const c = flag.userData.cloth.geometry.attributes.position, b = flag.userData.base; for (let i = 0; i < c.count; i++) { const x = b[i * 3]; c.array[i * 3 + 2] = Math.sin(x * 4 - G.t * 9) * .12 * x; c.array[i * 3 + 1] = b[i * 3 + 1] + Math.sin(x * 3 - G.t * 7) * .05 * x; } c.needsUpdate = true; }
  for (const v of vips) { if (v.st === 3 && v.o.visible) { sit(v.o, .43 - (v.i >> 1) * .058, v.i % 2 ? 1 : -1, R * .15, 0, v.i); pose(v.fig, v.i % 3 ? 'cheer' : 'wave', dt); } else if (v.st === 1) { if (v.fig.userData) faceCam(v.fig, v.x, v.z, v.a); pose(v.fig, v.air > 0 || v.stun > 0 ? 'panic' : v.po, dt, 1.4); } else if (v.st === 2) { v.fig.userData.look = 0; pose(v.fig, 'panic', dt, 1.5); } }
  aim.visible = !!cur && cur.st === 1 && !over && !intro; if (aim.visible) { const hot = lock() <= 1; aim.position.set(cur.x, .14, cur.z); aim.scale.setScalar((cur.rad + 1.6) * (1 + .12 * Math.sin(G.rt * (hot ? 22 : 7)))); aim.material.color.set(hot ? '#ffffff' : '#ff3d7f'); }
  // the crowd that has seen the light
  const cn = [0, 0, 0]; for (const f of fans) { f.vy -= 30 * dt; f.y += f.vy * dt; if (f.y <= 0) { f.y = 0; f.vy = rand(4, 8); } f.s = damp(f.s, 1.3, 7, dt); const m = cultM[f.k]; if (cn[f.k] < 60 && Math.hypot(f.x - P.x, f.z - P.z) < 130) m.setMatrixAt(cn[f.k]++, tmpM.compose(tmpP.set(f.x, f.y, f.z), tmpQ.setFromEuler(tmpE.set(0, f.a, 0)), tmpS.setScalar(f.s))); } cultM.forEach((m, i) => { m.count = cn[i]; m.instanceMatrix.needsUpdate = true; }); crowdT.t.value = G.t;
  for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.l <= 0) { if (!p.z0) { partM.setMatrixAt(i, tmpM.makeScale(0, 0, 0)); p.z0 = 1; } continue; } p.z0 = 0; p.l -= dt * p.d; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05) { p.y = .05; p.vy *= -.35; p.vx *= .7; p.vz *= .7; } partM.setMatrixAt(i, tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.r + G.t * 4, p.r, 0)), tmpS.setScalar(Math.max(0, p.s * Math.min(1, p.l * 2.2))))); } partM.instanceMatrix.needsUpdate = true;
  for (const r of rings) if (r.l > 0) { r.l -= dt / r.T; const t = 1 - Math.max(0, r.l); r.m.scale.setScalar(r.R * (1 - (1 - t) ** 3) + .01); r.m.material.opacity = Math.max(0, r.l) * .5; if (r.l <= 0) r.m.visible = false; }
  // camera: low, right behind him, so the park stands up in front of you
  const tall = W2 < H2 * .9, turnK = 1 - Math.exp(-4.2 * rdt); let d = camH - P.h; d = Math.atan2(Math.sin(d), Math.cos(d)); camH = P.h + d * (1 - turnK); let D = (R * 1.55 + 5.5) * (tall ? 1.4 : 1), H = (R * 1.3 + 3.8) * (tall ? 1.18 : 1), yaw = camH, lx = Math.sin(camH) * R * 1.6, lz = Math.cos(camH) * R * 1.6, ly = R * .92, q = 1 - Math.exp(-9 * rdt);
  if (intro || G.camOff > .001) { if (!intro) G.camOff = damp(G.camOff, 0, 3.4, rdt); if (G.camOff < .01) G.camOff = 0; yaw = camH + G.camOff; const f = clamp(G.camOff / Math.PI); H = lerp(H, 3.2, f); D = lerp(D, 26, f); lx *= 1 - f; lz *= 1 - f; if (intro) { tv.set(P.x, P.y * .5 + R * .9 + 5, P.z); tv2.set(104, 3, 74); q = camK ? 1 : 1 - Math.exp(-6 * rdt); camP.lerp(tv2, camK ? 1 : .02); look.lerp(tv, q); camK = 0; } }
  if (!intro) {
    if (cine) { yaw = P.h + Math.PI - cine.side * .75; D = (R * 1.5 + 3.5) * (P.pw === 'founder' ? 1.4 : 1); H = R * .85; lx = Math.sin(P.h) * R * .25; lz = Math.cos(P.h) * R * .25; ly = R * .72; q = 1 - Math.exp(-13 * rdt); } else if (over) { yaw = P.h + Math.PI - .5 + G.over * .12; D = R * 2.2 + 5; H = R * .9 + 2; lx = lz = 0; q = 1 - Math.exp(-3 * rdt); }
    tv.set(P.x + lx, P.y * .4 + ly, P.z + lz); tv2.set(P.x - Math.sin(yaw) * D, P.y * .3 + H, P.z - Math.cos(yaw) * D); look.lerp(tv, camK ? 1 : q); camP.lerp(tv2, camK ? 1 : G.camOff ? 1 - Math.exp(-7 * rdt) : q); camK = 0;
  }
  G.shake = Math.max(0, G.shake - rdt * 2.4); const sh = calm ? 0 : G.shake ** 2 * .28; cam.position.set(camP.x + Math.sin(G.rt * 71) * sh, Math.max(.6, camP.y + Math.sin(G.rt * 83) * sh), camP.z + Math.sin(G.rt * 67) * sh); cam.lookAt(look); cam.rotateZ((calm ? 0 : P.st * .035) + Math.sin(G.rt * 59) * sh * .02);
  G.fv = damp(G.fv || 0, over || cine ? 0 : P.b, 6, rdt); cam.fov = (tall ? 80 : 56) + (calm ? 0 : G.fv * 13); cam.near = .3; cam.updateProjectionMatrix(); $('speed').style.opacity = over || cine || calm ? 0 : clamp(G.fv * 1.3 - .35);
  if (G.cd) { cam.position.set(...G.cd.slice(0, 3)); cam.lookAt(...G.cd.slice(3, 6)); }
  const S = coarse ? 46 + R * 1.5 : 68 + R * 1.8, sc = sun.shadow.camera; if (Math.abs(sc.right - S) > S * .04) { sc.left = sc.bottom = -S; sc.right = sc.top = S; sc.near = 1; sc.far = S * 6; sc.updateProjectionMatrix(); sun.shadow.normalBias = S * .0016; } const tx = S * 2 / sun.shadow.mapSize.x * 4, fx = P.x + Math.sin(camH) * S * .62, fz = P.z + Math.cos(camH) * S * .62; sun.target.position.set(Math.round(fx / tx) * tx, 0, Math.round(fz / tx) * tx); sun.position.copy(sun.target.position).addScaledVector(KEY, S * 3); sky.position.copy(cam.position); fill.position.copy(cam.position); fill.target.position.set(P.x, R * .5, P.z);
  if (grass) { gc.value.set(cam.position.x + Math.sin(camH) * GS * .72, cam.position.z + Math.cos(camH) * GS * .72, 0); gt.value = G.rt; } cull(); lens.ca.value = calm ? 0 : .4 * (G.ca = Math.max(0, G.ca - rdt * .09)) + G.fv * .0004; dom(rdt); { const c = cine && !intro ? 1 : 0; lens.dof.value.z = damp(lens.dof.value.z, c * 1.1, 7, rdt); if (lens.dof.value.z < .02) lens.dof.value.z = 0; const D = Math.hypot(cam.position.x - P.x, cam.position.y - P.R * .7, cam.position.z - P.z); lens.dof.value.x = D; lens.dof.value.y = P.R * 1.1; }
}
function dom(dt) {
  for (let i = says.length; i--;) { const s = says[i]; s.l -= dt; const p = s.l > 0 && G.state !== 'title' && !cine ? s.at() : null; if (!p) { if (cine && s.l > 0) { s.e.style.visibility = 'hidden'; continue; } s.e.remove(); says.splice(i, 1); continue; } const [x, y, f] = project(...p), h = s.e.firstChild.offsetWidth / 2, H = s.e.firstChild.offsetHeight; s.e.style.visibility = f ? '' : 'hidden'; s.e.style.transform = `translate(${clamp(x, h + 10, W2 - h - 10) | 0}px,${clamp(y - 88, 118 + H, H2 - 150) | 0}px)`; }
  if (G.state !== 'play') return; hud(); map(); const m = $('mark'), v = cur; if (!v || v.st !== 1 || intro) { m.style.display = 'none'; return; } m.style.display = 'block'; let [x, y, f] = project(v.x, v.y + v.H * 1.08, v.z); const pad = 54, on = f && x > pad && x < W2 - pad && y > 60 && y < H2 - 60; let ang = null; if (!on) { let q = Math.atan2(v.x - P.x, v.z - P.z) - camH; q = Math.atan2(Math.sin(q), Math.cos(q)); const sx = -Math.sin(q), sy = -Math.cos(q); ang = Math.atan2(sy, sx); const kx = (W2 / 2 - pad) / (Math.abs(sx) || .001), ky = (H2 / 2 - 130) / (Math.abs(sy) || .001), kk = Math.min(kx, ky); x = W2 / 2 + sx * kk; y = H2 / 2 + sy * kk; } m.style.transform = `translate(${x | 0}px,${y | 0}px)`; const hot = on && lock() <= 1 && v.air <= 0; m.className = (hot ? 'hot ' : '') + (on ? '' : 'off'); m.style.setProperty('--a', (ang ?? 0) + 'rad'); setT('markt', hot ? (coarse ? 'Tap!' : 'Space!') : `${v.n} ${Math.round(v.d || 0)} m`); $('pounce').classList.toggle('hot', hot);
}
// the real plan of the park, turned the way Rex is running
let mapC; function map() { const c = $('map'), g = c.getContext('2d'), S = c.width, k = S / 190; if (!mapC) { mapC = document.createElement('canvas'); mapC.width = 1080; mapC.height = 800; const m = mapC.getContext('2d'); m.fillStyle = '#23262a'; m.fillRect(0, 0, 1080, 800); m.setTransform(2, 0, 0, 2, 540, 430); m.lineJoin = m.lineCap = 'round'; const path = (f) => { m.beginPath(); for (let i = 0; i < f.length; i += 2) i ? m.lineTo(f[i], f[i + 1]) : m.moveTo(f[i], f[i + 1]); }; m.fillStyle = '#37493a'; for (const f of PARK.grass) { path(f); m.fill(); } for (const [t, w, , f] of [...PARK.roads].sort((a, b) => b[0] - a[0])) { m.strokeStyle = t ? '#5a5f63' : '#8b9096'; m.lineWidth = w; path(f); m.stroke(); } } g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); const C = Math.cos(camH), N = Math.sin(camH), X = (a, b) => [S / 2 + (-C * (a - P.x) + N * (b - P.z)) * k, S * .62 + (-N * (a - P.x) - C * (b - P.z)) * k]; g.setTransform(-C * k, -N * k, N * k, -C * k, ...X(0, 0)); g.drawImage(mapC, -270, -215, 540, 400); for (const w of walls) { g.fillStyle = w.st ? '#4a4038' : w.T.id.startsWith('tower') ? '#7fb4ff' : breakable(w) ? '#ff8a3c' : '#d9d6cf'; g.fillRect(w.x - w.T.hw, w.z - w.T.hd, w.T.hw * 2, w.T.hd * 2); } g.setTransform(1, 0, 0, 1, 0, 0); if (cur && cur.st === 1) { let [a, b] = X(cur.x, cur.z); const dx = a - S / 2, dy = b - S / 2, l = Math.hypot(dx, dy), m = S / 2 - 12; if (l > m) { a = S / 2 + dx / l * m; b = S / 2 + dy / l * m; } g.fillStyle = '#ff3d7f'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 9 + Math.sin(G.rt * 8) * 2, 0, 7); g.fill(); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.moveTo(S / 2, S * .62 - 14); g.lineTo(S / 2 + 10, S * .62 + 10); g.lineTo(S / 2, S * .62 + 5); g.lineTo(S / 2 - 10, S * .62 + 10); g.fill(); }
let hv = {}; const setT = (i, t) => { if (hv[i] !== t) { hv[i] = t; $(i).textContent = t; } };
function hud(force) { if (force) hv = {}; setT('time', String(Math.max(0, Math.ceil(G.time)))); $('time').parentNode.classList.toggle('low', G.time <= 10 && !cine); setT('score', G.score.toLocaleString('en')); setT('got', `${caught()} of 11`); setT('goal', G.won ? 'Flatten the park' : cur ? `Catch ${cur.n}` : 'Get out'); setT('goals', G.won ? `${G.flat} ${G.flat === 1 ? 'building' : 'buildings'} down` : cur ? (cur.hp > 1 ? `${cur.how}, ${cur.hp} bites` : cur.hp0 > 1 && cur.hp < cur.hp0 && !cur.boss ? 'on foot now' : cur.how) : ''); $('turbo').style.width = (P.b * 100).toFixed(0) + '%'; if (cur && hv.face !== cur.f) { hv.face = cur.f; faceCss($('gface'), cur.f); } $('gface').hidden = !cur; if (force) for (const v of vips) v.el.className = v.st === 3 ? 'f on' : v === cur ? 'f next' : 'f'; }

// ---------- end of run ----------
function end() {
  if (G.demo) { reset(); return; } setState('over'); G.over = 0; G.thud = 0; G.pounced = 1; P.v = 0; P.pw = null; P.y = 0; leap = null; clearTimeout(giftT); A.setPlaying(false); A.setLevel(0); if (!G.won) A.sleep(); $('banner').classList.remove('on');
  const n = caught(), best = store.get('best2', 0), bn = store.get('caught', 0), next = vips.find((v) => v.st < 3); if (G.score > best) store.set('best2', G.score); if (n > bn) store.set('caught', n);
  $('otitle').textContent = G.won ? 'The whole office uses Rex' : `${n} of 11 caught`; $('oquote').textContent = G.won ? '“So we’re closing the discussion: Rex is the best terminal, and moving on.” Iliya, All Hands' : next?.i ? `All Hands started. ${next.n} got away ${next.how}.` : 'All Hands started. Katya got away on an office chair.'; const party = n >= 8; $('ophoto').hidden = !party; if (party) $('ophoto').src = 'party.jpg';
  $('oscore').textContent = G.score.toLocaleString('en'); $('obest').textContent = G.score > best ? 'points, new best' : `points, best ${best.toLocaleString('en')}`; $('oflat').textContent = G.flat; $('oflatl').textContent = G.flat === 1 ? 'building flattened' : 'buildings flattened'; $('obel').textContent = G.believers; $('ofaces').replaceChildren(...vips.map((v) => { const e = faceEl(v.f); e.title = v.n; if (v.st === 3) e.classList.add('on'); return e; }));
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(`Rex caught ${n} of 11 coworkers and flattened ${G.flat} buildings in Sofia Tech Park: ${G.score.toLocaleString('en')} points`); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Couldn’t copy'; } setTimeout(() => { $('copy').textContent = 'Copy result'; }, 1500); };
  submit({ score: G.score, v: n, believers: G.believers, eaten: n, won: G.won });
}
// ---------- shared leaderboard, when the page is served with one ----------
let db, user, myId; const esc = (n) => Math.max(0, Math.min(1e9, Number(n) || 0));
async function boards() {
  if (!db) return; try {
    const s = await db.collection('scores').orderBy('score', 'desc').limit(8).get(), rows = s.docs.map((d) => ({ id: d.id, ...d.data() })), names = user ? await user.profiles(rows.map((r) => r.id)) : {};
    for (const i of ['board1', 'board2']) { const b = $(i); b.replaceChildren(); const h = document.createElement('h3'); h.textContent = 'Best runs'; const ol = document.createElement('ol'); for (const r of rows) { const li = document.createElement('li'), a = document.createElement('span'), c = document.createElement('span'); a.textContent = names[r.id]?.name || 'Someone'; c.textContent = `${esc(r.eaten)}/11 · ${esc(r.score).toLocaleString('en')}`; if (r.id === myId) li.className = 'me'; li.append(a, c); ol.append(li); } b.append(h, ol); b.classList.toggle('on', rows.length > 0); }
  } catch { /* the game works without it */ }
}
async function submit(r) { if (!db || !myId || G.bot) return; try { const ref = db.doc('scores/' + myId), old = await ref.get(); if (!old.exists || (old.data().score || 0) < r.score) await ref.set(r); } catch { /* read-only viewer */ } boards(); }
(async () => { try { if (!window.claude?.use) return; [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); myId = await user?.id(); boards(); } catch { db = null; } })();

// ---------- boot ----------
const LT = (p, t) => { $('loadb').style.width = p + '%'; if (t) $('loadt').textContent = t; return new Promise((r) => setTimeout(r, 16)); };
const tex = (u) => new Promise((ok, no) => new THREE.TextureLoader().load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; ok(t); }, undefined, no));
// picture quality follows the frame rate. Only a steady slowdown lowers it (not one hitch, a hidden tab or loading), and it climbs back when there is room
const LEVELS = [[1, 1], [.85, 1], [.72, 1], [.72, 0], [.6, 0], [.5, 0]], Q = { l: 0, buf: [], wait: 0, block: 0, was: 0, up: 0, stuck: 0 };
function level(l, now) { Q.up = l < Q.l ? now : 0; Q.l = l; quality = LEVELS[l][0]; post.ao = !coarse && !!LEVELS[l][1]; if (grass) grass.visible = l < 4; resize(); Q.buf.length = 0; Q.wait = now + 700; }
function pace(raw, now) {
  if (document.hidden || raw > .12 || now < Q.wait || Q.stuck) { if (raw > .12) { Q.buf.length = 0; Q.wait = Math.max(Q.wait, now + 500); } return; }
  Q.buf.push(raw); if (Q.buf.length < 60) return; const m = Q.buf.sort((a, b) => a - b)[30]; Q.buf.length = 0;
  const end = Q.l === LEVELS.length - 1; if (m > .0205 && end) { if (m > Q.first * .94) { Q.stuck = 1; level(1, now); } }
  else if (m > .0205) { if (Q.up && now - Q.up < 6000) Q.block = now + 60000; Q.was ||= Q.first = m; level(Q.l + 1, now); } // all the way down and no faster means something else sets the pace, so the good picture comes back
  else if (m < .0176) { Q.was = 0; if (Q.l > 0 && now > Q.block && now - (Q.last || 0) > 5000) { Q.last = now; level(Q.l - 1, now); } }
}
async function boot() {
  resize(); await LT(12); await Promise.race([Promise.all(['500 16px Geist', '700 40px Geist', '500 16px "Geist Mono"'].map((f) => document.fonts.load(f, 'Rex Рекс'))), new Promise((r) => setTimeout(r, 2500))]);
  await LT(22, 'Mapping Sofia Tech Park'); atlas = makeAtlas(coarse); mat = propMaterial(atlas, { emissiveIntensity: .22 }); [gu.mA.value, gu.mB.value] = groundMaps(coarse, []);
  await LT(38, 'Rounding up the team'); const [photoTex] = await Promise.all([tex('photos.jpg'), tex('heads.jpg')]); await LT(50, 'Raising Synergy Tower'); geos = propGeos(); const pm = new THREE.MeshStandardMaterial({ map: photoTex, roughness: .5, emissive: '#fff', emissiveMap: photoTex, emissiveIntensity: .35 });
  for (const b of buildings()) { geos['b_' + b.id] = b.geo; TYPES['b_' + b.id] = fitType({ id: b.id, need: needOf(b.id), box: [b.hw, b.hd], n: 1, uniq: 1, x: b.x, z: b.z, h: b.h, name: b.name }); }
  for (const t in TYPES) {
    const T = TYPES[t], g = T.bb ? billboardGeo(+t[2]) : T.dev ? crowdGeo(+t[3]) : T.ltr ? letterGeo(T.ltr) : geos[t], m = T.bb ? [mat, pm] : T.dev ? crowdMaterial(crowdT) : mat; if (T.dev) g.setAttribute('amp', new THREE.InstancedBufferAttribute(new Float32Array(T.n * 2).fill(.06), 2));
    const o = new THREE.InstancedMesh(g, m, T.n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (t === 'car') for (let i = 0; i < T.n; i++) o.setColorAt(i, _col.set('#fff')); g.computeBoundingSphere(); scene.add(o); inst[t] = o;
  }
  await LT(66, 'Putting Vitosha back'); const far = new THREE.Mesh(backdrop(), mat); scene.add(far); const vm = new THREE.Mesh(vitosha(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); vm.scale.y = 1.12; vm.position.set(20, 0, -640); vm.renderOrder = -1; scene.add(vm);
  for (let k = 3; k < 6; k++) { const g = crowdGeo(k); g.setAttribute('amp', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 120 }, (_, i) => i % 2 ? i * .85 : 1), 2)); const m = new THREE.InstancedMesh(g, crowdMaterial(crowdT), 60); m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); cultM.push(m); }
  aim = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3d7f', transparent: true, opacity: .9, depthWrite: false })); scene.add(aim); partM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.2, .3), new THREE.MeshStandardMaterial({ roughness: .7 }), PN); partM.frustumCulled = false; for (let i = 0; i < PN; i++) partM.setColorAt(i, _col.set('#fff')); scene.add(partM);
  feetM = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1a1420', transparent: true, opacity: .22, depthWrite: false }), FEET); feetM.frustumCulled = false; for (let i = 0; i < FEET; i++) feetM.setMatrixAt(i, tmpM.makeScale(0, 0, 0)); scene.add(feetM);
  await LT(80, 'Waking Rex'); rex = new Rex({ xray: false }); scene.add(rex.root); buildCast(); const bn = store.get('caught', 0); $('tbest').textContent = bn ? `Your best: ${bn} of 11` : ''; reset(); await LT(92, 'Closing the discussion'); present(.001, .016); renderer.compile(scene, cam); post.render(); await LT(100); setState('title'); $('load').classList.add('off'); setTimeout(() => $('load').remove(), 500);
  let prev = performance.now(); const loop = (now) => {
    requestAnimationFrame(loop); const raw = (now - prev) / 1000; prev = now; const rdt = G.frz ? 1e-5 : Math.min(.05, Math.max(.001, raw)); tickAll(rdt); post.render(); if (!G.frz) pace(raw, now);
  }; requestAnimationFrame(loop);
}
function tickAll(rdt) {
  G.rt += rdt; if (G.slowT > 0) { G.slowT -= rdt; if (G.slowT <= 0) G.slow = 1; } let dt = G.state === 'pause' ? 0 : rdt * (G.slowT > 0 ? G.slow : 1); if (cine && dt) { simCine(rdt); dt = rdt * .55; }
  if ((G.state === 'play' || G.state === 'title') && dt) sim(dt); else G.t += dt; if (G.state === 'over') { G.over += rdt; simStuff(dt); } present(Math.max(dt, 1e-5), rdt);
}
boot().catch((e) => { console.error(e); const t = $('loadt'); if (t) t.textContent = 'Rex couldn’t start: ' + e.message; });
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__rex = { G, P, vips: () => vips, cur: () => cur, cine: () => cine, intro: () => intro, ents: () => ents, walls: () => walls, tickAll, play, caught, autopilot, autopilot2: () => { const s = G.skill; G.skill = 0; const q = autopilot(); G.skill = s; return q; }, lock, doPounce, render: () => post.render(), rex: () => rex, renderer, setState, scene, cam, post, lens, scaler: () => Q, pace, sun, inst: () => inst, ground, sky, setQ: (q) => { quality = q; resize(); }, quality: () => quality };
