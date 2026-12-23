// A Rex terminal window worn as a head: the person's own photo, shown exactly as it is.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const W = .4, H = .45, D = .075, BAR = .05, NAMES = ['iliya', 'atanas', 'katya', 'kremena', 'margarita', 'simona', 'mario', 'ivo', 'ventsi', 'yavor', 'antonio', 'ilko', 'biser'];
let atlas, shellMat, backMat; const shell = new RoundedBoxGeometry(W, H, D, 5, .03);
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function rounded(w, h, top, bottom) { // plane with rounded corners and 0..1 uvs
  const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + bottom, -y); s.lineTo(x - bottom, -y); s.quadraticCurveTo(x, -y, x, -y + bottom); s.lineTo(x, y - top); s.quadraticCurveTo(x, y, x - top, y); s.lineTo(-x + top, y); s.quadraticCurveTo(-x, y, -x, y - top); s.lineTo(-x, -y + bottom); s.quadraticCurveTo(-x, -y, -x + bottom, -y);
  const g = new THREE.ShapeGeometry(s, 6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g;
}
export function screenHead(i) {
  atlas ||= Object.assign(new THREE.TextureLoader().load('heads.jpg'), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  shellMat ||= new THREE.MeshPhysicalMaterial({ color: '#16171a', roughness: .32, metalness: .55, clearcoat: .7, clearcoatRoughness: .2 });
  backMat ||= new THREE.MeshStandardMaterial({ roughness: .4, map: canvas(256, 288, (g) => { const q = g.createLinearGradient(256, 0, 0, 288); [['#ffd34d', 0], ['#ff8a3c', .28], ['#f9529b', .52], ['#8e5bff', .76], ['#41d6ff', 1]].forEach(([c, a]) => q.addColorStop(a, c)); g.fillStyle = q; g.fillRect(0, 0, 256, 288); g.fillStyle = '#fff'; g.font = '700 72px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.fillText('>_', 128, 168); }) });
  const G = new THREE.Group(), add = (g, m, z, y = 0) => { const o = new THREE.Mesh(g, m); o.position.set(0, y, z); G.add(o); return o; }; add(shell, shellMat, 0).castShadow = true;
  const pw = W - .024, ph = H - BAR - .02, g = rounded(pw, ph, .004, .02), u = g.attributes.uv, crop = pw / ph; // square photo, sides trimmed to the window
  for (let k = 0; k < u.count; k++) { const x = crop < 1 ? .5 + (u.getX(k) - .5) * crop : u.getX(k), y = crop < 1 ? u.getY(k) : 1 - (1 - u.getY(k)) / crop; u.setXY(k, (i % 4 + .004 + x * .992) / 4, 1 - ((i >> 2) + 1 - (.004 + y * .992)) / 4); }
  add(g, new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false }), D / 2 + .0015, -BAR / 2 + .001);
  const bar = canvas(512, 64, (c) => { c.fillStyle = '#1f2125'; c.fillRect(0, 0, 512, 64); ['#ff5f57', '#febc2e', '#28c840'].forEach((k, n) => { c.fillStyle = k; c.beginPath(); c.arc(40 + n * 34, 34, 11, 0, 7); c.fill(); }); c.fillStyle = '#e9e9ec'; c.font = '600 32px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.fillText(`${NAMES[i]} ~`, 290, 45); });
  add(rounded(pw, BAR - .006, .02, .002), new THREE.MeshBasicMaterial({ map: bar, toneMapped: false }), D / 2 + .0015, H / 2 - BAR / 2 - .007);
  add(rounded(W - .03, H - .03, .022, .022), backMat, -D / 2 - .0015).rotation.y = Math.PI; const clamp = add(new THREE.CylinderGeometry(.058, .066, .035, 24), shellMat, -.03, -H / 2 - .008); clamp.castShadow = true; return G;
}
