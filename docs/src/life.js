// Flora, fauna e rochas: espécies procedurais por planeta, espalhadas em volta do jogador.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/utils/BufferGeometryUtils.js';
import { rng, hash, noise, clamp, lerp } from './noise.js';
import { LAY } from './glsl.js';
import { faceDir, FACES } from './terrain-gen.js';
import { makeName } from './galaxy.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
function attr(g, col, glow = 0, part = [0, 0, 0], fn) { // cor por vértice + brilho + parte animada
  g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const n = g.attributes.position.count, nm = g.attributes.normal, C = new Float32Array(n * 3), A = new Float32Array(n * 4), p = g.attributes.position;
  if (nm) for (let i = 0; i < n; i++) if (!(nm.getX(i) ** 2 + nm.getY(i) ** 2 + nm.getZ(i) ** 2 > .01)) nm.setXYZ(i, 0, 1, 0); // triângulos degenerados
  for (let i = 0; i < n; i++) { let c = col; if (fn) c = fn(p.getX(i), p.getY(i), p.getZ(i), col); C.set(c, i * 3); A.set([glow, ...part], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aX', new THREE.BufferAttribute(A, 4)); return g;
}
let LO = false;
export function tube(pts, rad, seg = 8, sub = 4) { // tubo suave com raio variável
  if (LO) { seg = Math.max(3, seg >> 1); sub = Math.max(1, sub >> 1); }
  const c = new THREE.CatmullRomCurve3(pts), n = (pts.length - 1) * sub, P = [], I = [], up = V(0, 1, .001); let N = V(1, 0, 0);
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), T = c.getTangent(t); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.copy(up).cross(T); N.normalize(); const B = V().crossVectors(T, N), f = t * (rad.length - 1), k = Math.min(rad.length - 2, f | 0), u = f - k, s = u * u * (3 - 2 * u), r = lerp(rad[k], rad[k + 1], s);
    for (let j = 0; j < seg; j++) { const a = j / seg * 2 * PI, x = Math.cos(a) * r, y = Math.sin(a) * r; P.push(p.x + N.x * x + B.x * y, p.y + N.y * x + B.y * y, p.z + N.z * x + B.z * y); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, d = a + seg, e = b + seg; I.push(a, b, d, b, e, d); }
  for (const e of [0, n]) { const q = P.length / 3, p = c.getPoint(e / n); P.push(p.x, p.y, p.z); for (let j = 0; j < seg; j++) { const a = e * seg + j, b = e * seg + (j + 1) % seg; e ? I.push(a, b, q) : I.push(b, a, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const ICO = {}, ico = d => (ICO[d] ||= (() => { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return mergeVertices(g, 1e-4); })()).clone(); // esfera soldada: normais suaves
function blob(r, amp, seed, det = 2, sq = 1, f = 1.4) { det = LO ? Math.max(1, det - 1) : det + 2; const g = ico(det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = 1 + amp * noise(v.x * f + seed, v.y * f, v.z * f - seed); p.setXYZ(i, v.x * k * r, v.y * k * r * sq, v.z * k * r); } g.computeVertexNormals(); return g; }
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); return g; };
const mul = (c, k) => c.map(v => v * k), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hsl = (h, s, l) => { const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l); return [c.r, c.g, c.b]; };
const M = a => mergeGeometries(a);

const PLANTS = {
  tree(r, K) { const h = 6 + r() * 9, b = [], bend = (r() - .5) * 2, tk = V(bend, h * .72, (r() - .5) * 1.5); b.push(attr(tube([V(0, -.6, 0), V(bend * .2, h * .3, 0), tk], [.42, .26, .16].map(x => x * h / 8), 7), K.bark)); const n = 4 + (r() * 4 | 0); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r(), d = h * (.1 + r() * .22), y = h * (.62 + r() * .36), q = V(tk.x + Math.cos(a) * d, y, tk.z + Math.sin(a) * d); b.push(attr(tube([V(tk.x * .6, h * .5, tk.z * .6), q.clone().lerp(tk, .4), q], [.1 * h / 8, .06, .04], 5, 2), K.bark)); const s = h * (.15 + r() * .1); b.push(attr(at(blob(s, .55, r() * 50, 2, .72), q.x, q.y, q.z), mixc(K.a, K.b, r()), 0, [0, 0, 0], (x, y2, z, c) => mul(c, .7 + .5 * clamp((y2 - q.y) / s + .4, 0, 1)))); } return M(b); },
  palm(r, K) { const h = 6 + r() * 7, b = [], t = V(1 + r() * 2, h, r()); b.push(attr(tube([V(0, -.5, 0), V(.3, h * .5, 0), t], [.26, .17, .14], 7), K.bark)); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + r() * .4, L = 2.6 + r() * 1.4, c = Math.cos(a), s = Math.sin(a), g = tube([t, V(t.x + c * L * .5, h + .7, t.z + s * L * .5), V(t.x + c * L, h - .5 - r(), t.z + s * L)], [.05, .32, .02], 4, 4); const p = g.attributes.position; b.push(attr(g, mixc(K.a, K.b, r()))); } return M(b); },
  mush(r, K) { const h = 3 + r() * 11, w = h * (.28 + r() * .4), b = [], bend = (r() - .5) * h * .2; b.push(attr(tube([V(0, -.5, 0), V(bend * .3, h * .5, 0), V(bend, h, 0)], [.07 * h, .045 * h, .06 * h], 9), K.pale)); const pr = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pr.push(new THREE.Vector2(w * Math.sin(t * PI / 2), h + w * .5 * Math.cos(t * PI / 2) - w * .06)); } pr.push(new THREE.Vector2(w * .82, h - w * .12), new THREE.Vector2(.02, h + w * .04)); const g = new THREE.LatheGeometry(pr.reverse(), 22); g.translate(bend, 0, 0); b.push(attr(g, K.a, 0, [0, 0, 0], (x, y, z, c) => y < h - w * .04 ? K.glow.map(v => v * .7) : mixc(c, K.b, clamp(noise(x * 1.7, y * 1.7, z * 1.7) * 2, 0, 1)))); const u = new THREE.TorusGeometry(w * .86, w * .02, 5, 26); at(u, bend, h - w * .13, 0, PI / 2); b.push(attr(u, K.glow, K.lum)); return M(b); },
  coral(r, K) { const b = [], go = (p, d, L, R, k) => { const q = p.clone().addScaledVector(d, L), m = p.clone().lerp(q, .5).add(V((r() - .5) * L * .3, 0, (r() - .5) * L * .3)); if (!(LO && k >= 3)) b.push(attr(tube([p, m, q], [R, R * .8, R * .62], 7, 2), mixc(mixc(K.bark, K.a, .35), K.b, k / 3))); if (LO && k === 2) b.push(attr(at(blob(R * 1.5, .2, 1, 1), q.x, q.y, q.z), K.glow, K.lum)); if (k >= 3) { if (!LO) b.push(attr(at(blob(R * 1.7, .2, 1, 2), q.x, q.y, q.z), K.glow, K.lum)); return; } const n = k ? 2 : 3; for (let i = 0; i < n; i++) { const a = r() * 6.28, e = d.clone().multiplyScalar(1).add(V(Math.cos(a) * .75, .25, Math.sin(a) * .75)).normalize(); go(q, e, L * .72, R * .66, k + 1); } }; const s = .7 + r() * 1.7; go(V(0, -.3, 0), V((r() - .5) * .3, 1, (r() - .5) * .3).normalize(), 1.5 * s, .2 * s, 0); return M(b); },
  spire(r, K) { const b = [], n = 3 + (r() * 5 | 0); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * 1.6, h = 2 + r() * 8 * (1 - d * .3), x = Math.cos(a) * d, z = Math.sin(a) * d, c = (r() - .5) * 1.4; b.push(attr(tube([V(x, -.5, z), V(x + c * .4, h * .5, z), V(x + c, h * .85, z + c * .5), V(x + c * 1.6, h, z + c * .5)], [.3, .22, .13, .02], 7, 3), mixc(K.a, K.b, r()), 0, [0, 0, 0], (X, Y, Z, q) => Y % .9 < .16 && Y > .5 ? K.glow : q)); b.push(attr(at(blob(.17, .1, 2, 1, 1.4), x + c * 1.6, h, z + c * .5), K.glow, K.lum)); } return M(b); },
  fern(r, K) { const b = [], n = 7 + (r() * 5 | 0), s = .5 + r() * .9; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r() * .5, L = s * (.7 + r() * .7), c = Math.cos(a), z = Math.sin(a); b.push(attr(tube([V(0, 0, 0), V(c * L * .45, L * .75, z * L * .45), V(c * L, L * .55, z * L)], [.02, .1 * s, .005], 4, 3), mixc(K.a, K.b, r()), 0, [0, 0, 0], (x, y, q, k) => mul(k, .6 + .7 * clamp(y / s, 0, 1)))); } return M(b); },
  bulb(r, K) { const b = [], n = 2 + (r() * 4 | 0); for (let i = 0; i < n; i++) { const a = r() * 6.28, h = .4 + r() * 1.3, x = Math.cos(a) * .4, z = Math.sin(a) * .4; b.push(attr(tube([V(0, -.1, 0), V(x * .3, h * .6, z * .3), V(x, h, z)], [.035, .025, .02], 5, 2), K.a), attr(at(blob(.1 + r() * .12, .15, 3, 2, 1.2), x, h, z), K.glow, K.lum * 1.2)); } return M(b); },
  crystal(r, K) { const b = [], n = 4 + (r() * 5 | 0), s = .6 + r() * 2.4; for (let i = 0; i < n; i++) { const h = s * (.6 + r() * 1.6), g = new THREE.CylinderGeometry(s * .1, s * .2, h, 6, 1), t = new THREE.ConeGeometry(s * .1, s * .25, 6); t.translate(0, h / 2 + s * .125, 0); const q = M([g.toNonIndexed(), t.toNonIndexed()]); q.translate(0, h / 2, 0); at(q, (r() - .5) * s * .6, -.15, (r() - .5) * s * .6, (r() - .5) * 1.3, r() * 6, (r() - .5) * 1.3); q.computeVertexNormals(); b.push(attr(q, mixc(K.a, K.glow, r() * .5), K.lum * .13)); } return M(b); },
  grass(r, K) { const b = []; for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = r() * .32, h = .22 + r() * .38, x = Math.cos(a) * d, z = Math.sin(a) * d, w = .018 + r() * .014, bx = (r() - .5) * .3, bz = (r() - .5) * .3, c = Math.cos(a + 1), s = Math.sin(a + 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x - w * c, -.05, z - w * s, x + w * c, -.05, z + w * s, x + bx * .4 + w * .7 * c, h * .6, z + bz * .4 + w * .7 * s, x - w * c, -.05, z - w * s, x + bx * .4 + w * .7 * c, h * .6, z + bz * .4 + w * .7 * s, x + bx * .4 - w * .7 * c, h * .6, z + bz * .4 - w * .7 * s, x + bx * .4 - w * .7 * c, h * .6, z + bz * .4 - w * .7 * s, x + bx * .4 + w * .7 * c, h * .6, z + bz * .4 + w * .7 * s, x + bx, h, z + bz], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([.1, .98, .1]).flat(), 3)); b.push(attr(g, mixc(K.a, K.b, r()), 0, [0, 0, 0], (X, Y, Z, q) => mul(q, .55 + 1.1 * clamp(Y / .5, 0, 1)))); } return M(b); },
};
function rock(r, col) { // pedra lascada: planos de corte + ruído, com normal suave; o detalhe miúdo vem do material de rocha
  const sd = r() * 50, g = ico(LO ? 3 : 9), p = g.attributes.position, cut = []; for (let i = 0; i < 9; i++) { const n = V(r() - .5, (r() - .5) * .9, r() - .5).normalize(); cut.push([n, .62 + r() * .3]); }
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); let k = 1 + noise(v.x * 1.1 + sd, v.y * 1.1, v.z * 1.1) * .55; for (const [n, d] of cut) { const q = v.dot(n) * k; if (q > d) k *= lerp(1, d / q, .88); } v.multiplyScalar(k * (1 + noise(v.x * 3.5 + sd, v.y * 3.5, v.z * 3.5) * .09 + noise(v.x * 9, v.y * 9 + sd, v.z * 9) * .03)); p.setXYZ(i, v.x, Math.max(v.y * .72, -.45), v.z); }
  g.computeVertexNormals(); return attr(g, col, 0, [9, 0, 0], (x, y, z, c) => mul(c, .82 + .4 * noise(x * 3 + sd, y * 3, z * 3) + .15 * y)); }

const ORE = { ferro: [.42, .17, .08], cobre: [.75, .3, .08], silicio: [.5, .6, .72], gelo: [.5, .8, 1], enxofre: [.85, .7, .06], titanio: [.75, .78, .85], ouro: [1, .66, .12], cristal: [.6, .3, 1] };
const ORES = { rock: ['ferro', 'silicio', 'titanio', 'ouro'], desert: ['ferro', 'cobre', 'silicio', 'ouro'], temperate: ['ferro', 'cobre', 'silicio', 'titanio'], ocean: ['cobre', 'ferro', 'silicio', 'ouro'], ice: ['gelo', 'silicio', 'cristal', 'titanio'], lava: ['enxofre', 'ferro', 'titanio', 'cristal'], toxic: ['enxofre', 'cobre', 'ouro', 'cristal'], exotic: ['cobre', 'silicio', 'cristal', 'titanio'] };
function vein(r, rc, m) { // rocha com pepitas do minério à mostra
  const c = ORE[m], ice = m === 'gelo', b = [rock(r, ice ? [.45, .62, .75] : mul(rc, .75))]; b[0].scale(1, .85, 1); const n = LO ? 6 : 13; for (let i = 0; i < n; i++) { const a = r() * 6.283, e = r() * 1.25 + .05, d = .72 + r() * .1, q = .13 + r() * .17, g = blob(q, .5, r() * 40, 1, 1, 2.2); at(g, Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d * .62 + .03, Math.sin(a) * Math.cos(e) * d); b.push(attr(g, c, ['ouro', 'cristal', 'enxofre'].includes(m) ? .3 : .12, [9, 0, 0])); } return M(b);
}
function mound(r, rc) { // monte de terra mexida com pontas de metal antigo
  const g = blob(1, .35, r() * 40, 3, .34, 1.6), b = [attr(g, mul(rc, .62), 0, [9, 0, 0])]; for (let i = 0; i < 4; i++) { const a = r() * 6.283, d = r() * .5, q = new THREE.BoxGeometry(.05 + r() * .05, .5 + r() * .5, .16 + r() * .12); at(q, Math.cos(a) * d, .3, Math.sin(a) * d, (r() - .5) * 1.1, r() * 3, (r() - .5) * 1.1); b.push(attr(q, [.05, .05, .06], .2, [9, 0, 0]), attr(at(new THREE.BoxGeometry(.03, .03, .03), Math.cos(a) * d, .5 + r() * .1, Math.sin(a) * d), [1, .6, .25], 2)); } return M(b);
}

// ─── criaturas ───────────────────────────────────────────────────────
function walker(r, K) {
  const L = 1.2 + r() * 1.6, legs = pick(r, [2, 2, 2, 3, 3, 4]), hip = .8 + r() * 1.7, neck = r() * r() * 2.4 + .25, fat = .28 + r() * .32, head = .16 + r() * .2, tail = .4 + r() * 1.8, b = [], h = hip;
  const pat = (x, y, z, c) => { const n = noise(x * 2.3 + 4, y * 2.3, z * (K.st ? 6 : 2.3)); let q = n > .08 ? K.b : c; q = mixc(q, K.pale, clamp((h - y) / fat * .8, 0, .8)); return mul(q, .9); };
  const hd = V(0, h + neck * .85 + .1, L * .62 + neck * .55); // frente = +z aqui
  b.push(attr(tube([V(0, h - .1 + tail * .1, -L * .55 - tail), V(0, h, -L * .55 - tail * .35), V(0, h + .02, -L * .42), V(0, h + fat * .12, 0), V(0, h + .04, L * .42), V(0, h + neck * .5, L * .55 + neck * .3), hd, V(0, hd.y - .03, hd.z + head * 2.1)], [.015, fat * .3, fat * .85, fat * (1 + r() * .3), fat * .92, fat * .42, head, head * .42], 14, 5), K.a, 0, [0, 0, 0], pat));
  for (let i = 0; i < legs; i++) for (const s of [1, -1]) { const z = lerp(-L * .42, L * .42, legs === 1 ? .5 : i / (legs - 1)), x = s * fat * .75, sp = s * (.1 + r() * .05), ph = (i + (s > 0 ? 0 : 1)) % 2 ? PI : 0; b.push(attr(tube([V(x * .6, h + .02, z), V(x + sp, h * .56, z + .12), V(x + sp * 1.3, h * .2, z - .08), V(x + sp * 1.3, .02, z + .05)], [fat * .42, fat * .24, fat * .13, fat * .2], 8, 3), K.a, 0, [1, ph, h], pat)); }
  const ey = pick(r, [1, 1, 2, 3]); for (let i = 0; i < ey; i++) for (const s of [1, -1]) b.push(attr(at(new THREE.IcosahedronGeometry(head * .24, 1), s * head * .82, hd.y + head * (.25 + i * .32), hd.z + head * (.5 - i * .5)), K.lum > .9 ? K.glow : [.01, .01, .012], K.lum > .9 ? 2 : 0));
  const o = r(); if (o < .35) for (const s of [1, -1]) b.push(attr(tube([V(s * head * .5, hd.y + head * .7, hd.z), V(s * head * 1.7, hd.y + head * 3, hd.z - head), V(s * head * 1.2, hd.y + head * 5, hd.z + head * .5)], [head * .22, head * .14, .008], 6, 3), K.pale));
  else if (o < .7) for (let i = 0; i < 8; i++) { const t = i / 7, z = lerp(L * .45, -L * .6, t), s = fat * (.5 + .9 * Math.sin(t * PI)); const g = new THREE.ConeGeometry(s * .28, s * 1.3, 5); at(g, 0, h + fat * .95 + s * .3, z, -.45); g.scale(.6, 1, 1); b.push(attr(g, K.glow, K.lum * .5)); }
  else for (const s of [1, -1]) { b.push(attr(tube([V(s * head * .4, hd.y + head * .8, hd.z), V(s * head * 1.2, hd.y + head * 3.2, hd.z + head), V(s * head * 1.8, hd.y + head * 3.6, hd.z + head * 3)], [.022, .014, .01], 5, 3), K.a), attr(at(new THREE.IcosahedronGeometry(head * .26, 1), s * head * 1.8, hd.y + head * 3.6, hd.z + head * 3), K.glow, 2.5)); }
  return { g: M(b), h: hd.y, legs: legs * 2 };
}
function crawler(r, K) { // rastejante de carapaça
  const L = .8 + r() * .7, W = .42 + r() * .25, h = .42 + r() * .3, n = 3 + (r() * 3 | 0), b = [], pat = (x, y, z, c) => mul(mixc(c, K.b, clamp(noise(x * 3, y * 3, z * 4) * 2, 0, 1)), y < h ? .55 : 1);
  const sg = 4 + (r() * 3 | 0); for (let i = 0; i < sg; i++) { const t = i / (sg - 1), z = lerp(L * .7, -L * .9, t), w = W * (.55 + .6 * Math.sin((t * .8 + .15) * PI)), g = blob(1, .12, r() * 20, 2, 1, 1.4); g.scale(w, w * .5, L / sg * 1.35); b.push(attr(at(g, 0, h + w * .12, z, -.12), K.a, 0, [0, 0, 0], pat)); if (r() < .7) b.push(attr(at(new THREE.ConeGeometry(w * .1, w * .8, 6), 0, h + w * .7, z, -.6), K.pale)); }
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { const z = lerp(L * .5, -L * .6, i / (n - 1)), ph = (i + (s > 0 ? 0 : 1)) % 2 ? PI : 0, sp = W + .5 + r() * .15; b.push(attr(tube([V(s * W * .6, h, z), V(s * (W + .22), h + .32, z + .05), V(s * sp, h * .5, z + .02), V(s * (sp + .12), .01, z)], [.075, .06, .045, .012], 6, 3), K.a, 0, [1, ph, h], pat)); }
  for (const s of [1, -1]) b.push(attr(tube([V(s * W * .35, h, L * .85), V(s * W * .7, h - .02, L * 1.15), V(s * W * .18, h - .05, L * 1.42)], [.06, .05, .008], 6, 3), K.pale)); for (let i = 0; i < 4; i++) for (const s of [1, -1]) b.push(attr(at(new THREE.IcosahedronGeometry(.045 - i * .006, 1), s * (.07 + i * .06), h + .17 - i * .015, L * .98 - i * .05), K.glow, 2.6));
  return { g: M(b), h: h + W * .6, legs: n * 2, shell: 1 };
}
function serpent(r, K) { // serpente de solo
  const L = 2.6 + r() * 2.4, R = .13 + r() * .1, b = [], pat = (x, y, z, c) => mul(Math.sin(z * 7 + noise(x * 4, y * 4, z * 2) * 2) > .35 ? K.b : c, y < R * .7 ? .6 : 1); const p = [], q = []; for (let i = 0; i <= 7; i++) { const t = i / 7; p.push(V(0, R + (t > .8 ? (t - .8) * 2.6 * R * 5 : 0), lerp(-L * .6, L * .4, t))); q.push(R * [.08, .45, .8, 1, 1.05, .95, .75, .9][i]); } const hd = p[7]; p.push(V(0, hd.y + .02, hd.z + R * 2.6)); q.push(R * .35);
  b.push(attr(tube(p, q, 12, 5), K.a, 0, [5, 0, 0], pat)); for (const s of [1, -1]) { b.push(attr(at(new THREE.IcosahedronGeometry(R * .24, 1), s * R * .62, hd.y + R * .45, hd.z + R * .6), K.glow, 2.6, [5, 0, 0])); b.push(attr(tube([V(s * R * .5, hd.y, hd.z - R), V(s * R * 2.6, hd.y + R * 1.2, hd.z - R * 1.6), V(s * R * 2.2, hd.y - R * .4, hd.z - R * 3)], [R * .5, R * .22, .006], 5, 3), K.glow, K.lum * .5, [5, 0, 0])); } for (let i = 0; i < 7; i++) { const z = lerp(L * .2, -L * .42, i / 6); b.push(attr(at(new THREE.ConeGeometry(R * .22, R * 1.3, 5), 0, R * 2.1, z, -.7), K.pale, 0, [5, 0, 0])); }
  return { g: M(b), h: hd.y + R, legs: 0, shell: 1 };
}
function strider(r, K) { // tripé gigante e manso
  const H = 2.6 + r() * 1.6, R = .5 + r() * .3, n = 3 + (r() * 3 | 0), b = [], g = blob(R, .25, r() * 30, 3, .72, 1.2); b.push(attr(at(g, 0, H, 0), K.a, 0, [0, 0, 0], (x, y, z, c) => y < H - R * .2 ? mixc(c, K.pale, .6) : mixc(c, K.b, clamp(noise(x * 2, y * 2, z * 2) * 2, 0, 1))));
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .5, c = Math.cos(a), s = Math.sin(a); b.push(attr(tube([V(c * R * .6, H, s * R * .6), V(c * R * 2, H + R * .9, s * R * 2), V(c * R * 2.5, H * .45, s * R * 2.5), V(c * R * 3, 0, s * R * 3)], [R * .2, R * .15, R * .09, R * .13], 7, 4), K.a, 0, [1, i * 6.283 / n, H])); } for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; b.push(attr(at(new THREE.IcosahedronGeometry(R * .09, 1), Math.cos(a) * R * .97, H + R * .1, Math.sin(a) * R * .97), K.glow, 2.4)); } for (let i = 0; i < 6; i++) { const a = r() * 6.283, d = r() * R * .5, l = .5 + r() * .9; b.push(attr(tube([V(Math.cos(a) * d, H - R * .4, Math.sin(a) * d), V(Math.cos(a) * d * 1.3, H - R * .5 - l * .5, Math.sin(a) * d * 1.3), V(Math.cos(a) * d, H - R * .5 - l, Math.sin(a) * d)], [.04, .025, .006], 5, 3), K.glow, .8)); }
  return { g: M(b), h: H, legs: n };
}
function floater(r, K) {
  const b = [], R = .7 + r() * .8, pr = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pr.push(new THREE.Vector2(Math.max(.001, R * Math.sin(t * PI * .56) * (1 + .06 * Math.sin(t * 20))), R * .75 * Math.cos(t * PI * .56))); }
  b.push(attr(new THREE.LatheGeometry(pr.reverse(), 24), K.a, .55, [3, 0, 0], (x, y, z, c) => mixc(c, K.glow, clamp(.5 + .5 * Math.sin(Math.atan2(z, x) * 8) - y / R * .4, 0, 1)))); b.push(attr(at(blob(R * .32, .3, 5, 2), 0, R * .15, 0), K.glow, 3, [3, 0, 0]));
  const n = 7 + (r() * 6 | 0); for (let i = 0; i < n; i++) { const a = i / n * 6.28, d = R * (i % 2 ? .75 : .3), L = R * (1.6 + r() * 3.4), x = Math.cos(a) * d, z = Math.sin(a) * d; b.push(attr(tube([V(x, -.05, z), V(x * 1.15, -L * .35, z * 1.15), V(x * .9, -L * .7, z * .9), V(x, -L, z)], [.045 * R, .03 * R, .02 * R, .004], 5, 4), mixc(K.a, K.glow, .5), .9, [4, a, 0])); }
  return { g: M(b), h: R * 4 };
}
function flyer(r, K) {
  const b = [], w = .9 + r() * 1.3; b.push(attr(tube([V(0, 0, -.9), V(0, .02, -.3), V(0, .04, .15), V(0, .06, .55), V(0, .04, .85)], [.01, .09, .15, .08, .015], 8, 3), K.a));
  for (const s of [1, -1]) { const g = new THREE.BufferGeometry(), q = [[0, .35], [0, -.3], [w * .5, .42], [w * .5, -.15], [w, .05]]; const t = [0, 2, 1, 1, 2, 3, 2, 4, 3], P = []; for (const i of t) P.push(q[i][0] * s, .05, q[i][1]); for (let k = 0; k < t.length; k += 3) for (const i of [t[k], t[k + 2], t[k + 1]]) P.push(q[i][0] * s, .045, q[i][1]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); b.push(attr(g, K.b, 0, [2, 0, 0], (x, y, z, c) => mixc(c, K.glow, clamp(Math.abs(x) / w - .4, 0, 1)))); }
  return { g: M(b), h: 1 };
}
const pick = (r, a) => a[(r() * a.length) | 0];
const DIET = ['pasta o dia inteiro', 'filtra esporos do ar', 'lambe minerais das rochas', 'come só o que brilha', 'digere luz pela pele', 'cava atrás de raízes'], HAB = ['anda em pequenos bandos', 'é solitária e curiosa', 'nunca dorme', 'canta em frequências que você sente no peito', 'segue a linha do amanhecer', 'parece reconhecer o som do seu traje'], PHAB = ['Vira-se devagar para a estrela.', 'Só cresce sobre rocha antiga.', 'Libera esporos quando venta.', 'As raízes trocam sinais elétricos com as vizinhas.', 'Leva séculos para atingir esse tamanho.', 'Fecha-se inteira ao anoitecer.'];

const mats = {};
function material(env, id = 1) {
  if (mats[id]) return mats[id]; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0, side: THREE.DoubleSide }); 
  m.onBeforeCompile = s => { s.uniforms.uTime = env.time; s.uniforms.uFar = env.far; s.uniforms.uDay = env.day; s.uniforms.uGnd = env.gnd;
    s.vertexShader = 'attribute vec4 aX; attribute vec2 aPh; uniform float uTime,uFar; varying float vGl; varying vec4 vLp; varying vec3 vOn,vTx,vTz; varying vec2 vKs;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vGl=aX.x; float k0=aX.y; vOn=normal; vKs=vec2(aX.y,1.); vLp=vec4(position,aPh.y<0.?1.:0.);
      #ifdef USE_INSTANCING
      vKs.y=length(instanceMatrix[0].xyz); vTx=normalMatrix*(instanceMatrix[0].xyz/max(vKs.y,1e-6)); vTz=normalMatrix*(instanceMatrix[2].xyz/max(vKs.y,1e-6)); vec3 iw=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz; float fd=length(iw); float seed=dot(instanceMatrix[0].xyz,vec3(3.1,7.7,1.3));
      if(aPh.y<0.){ float lim=-aPh.y; transformed*=smoothstep(lim,lim*.82,fd); float sw=max(position.y,0.); transformed.xz+=vec2(sin(uTime*1.3+seed*9.+sw*.3),cos(uTime*1.1+seed*7.))*sw*.018*uFar*step(k0,8.); }
      else { float ph=aPh.x,am=aPh.y;
        if(k0==1.){ float t=clamp(1.-position.y/aX.w,0.,1.2); float s1=sin(ph+aX.z); transformed.z+=s1*t*am*aX.w*.42; transformed.y+=max(0.,cos(ph+aX.z))*t*am*aX.w*.2; }
        else if(k0==0.){ transformed.y+=sin(ph*2.)*.03*am; transformed.x+=sin(ph+position.z*1.4)*.05*am*smoothstep(0.,-2.,position.z); transformed.y+=sin(uTime*.7+seed*8.)*.03*max(position.z,0.); }
        else if(k0==2.) transformed.y+=sin(ph)*abs(position.x)*.75*am;
        else if(k0==3.){ float p=sin(ph)*.5+.5; transformed.xz*=1.-.16*p*smoothstep(.4,-.3,position.y); transformed.y*=1.+.12*p; }
        else if(k0==5.) transformed.x+=sin(ph*1.6-position.z*2.1)*.24*(.25+am)*smoothstep(2.2,-.4,position.z);
        else if(k0==4.){ float l=-position.y; transformed.xz+=vec2(sin(ph*.7+l*1.4+aX.z),cos(ph*.6+l*1.2+aX.z*2.))*l*.13; } }
      #endif`);
    s.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uGnd; uniform float uDay; varying float vGl; varying vec4 vLp; varying vec3 vOn,vTx,vTz; varying vec2 vKs; vec3 gDn; float gCav;
// detalhe PBR projetado por três lados: rocha nas pedras, fibra nas plantas, escamas nos bichos
vec4 tri(float l, float sc){ vec3 q=vLp.xyz*vKs.y*sc, w=pow(abs(vOn)+1e-3,vec3(4.)); w/=w.x+w.y+w.z; vec4 a=texture(uGnd,vec3(q.zy,l)),b=texture(uGnd,vec3(q.xz,l)),c=texture(uGnd,vec3(q.xy,l)); vec3 n=vec3(0.,a.y-.5,a.x-.5)*w.x+vec3(b.x-.5,0.,b.y-.5)*w.y+vec3(c.x-.5,c.y-.5,0.)*w.z; return vec4(n,a.w*w.x+b.w*w.y+c.w*w.z); } float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 gDn=vec3(0.); gCav=.5; if(vGl>-.5&&vGl<.5){ bool rk=vKs.x>8.5; vec4 d=rk?tri(${LAY.rocha}.,.3):vLp.w>.5?tri(${LAY.solo}.,.35):tri(${LAY.placas}.,1.1); if(rk){ vec4 e=tri(${LAY.po}.,1.7); d.xyz=d.xyz*1.5+e.xyz*.7; d.w=mix(d.w,e.w,.4); } gDn=d.xyz*(rk?1.5:.9); gCav=d.w; diffuseColor.rgb*=mix(1.,.4+1.2*gCav,rk?.9:.6); }
 { vec3 lp=vLp.xyz; float a=vn(lp*vec3(9.,2.6,9.)),b=vn(lp*vec3(31.,14.,31.)),c=vn(lp*1.3+7.); float q=(.5+.5*a)*(.74+.52*b)*(.72+.56*c); diffuseColor.rgb*=mix(1.2*q,1.,clamp(vGl,0.,1.)); if(vKs.x>8.5) q=.72+.56*c; else diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.25,.95,.7),c*.5*vLp.w); diffuseColor.rgb*=mix(1.,.45+.55*smoothstep(-.2,1.3,lp.y),vLp.w); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(.5-gCav)*.5,.25,1.);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if(vGl<-.5) normal=normalize(vNormal); else normal=normalize(normal-(vTx*gDn.x+cross(vTz,vTx)*gDn.y+vTz*gDn.z)*faceDirection);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float fr=1.-abs(dot(normalize(vNormal),normalize(vViewPosition))); totalEmissiveRadiance+=pow(max(vColor.rgb,vec3(0.)),vec3(1.7))*max(vGl,0.)*(.35+1.2*fr*fr+.35*vn(vLp.xyz*14.))*mix(1.5,.2,uDay);'); };
  m.defines.OBJ_ID = id.toFixed(1); return mats[id] = m;
}

const LAYERS = [
  { k: 'big', cell: 260, rad: 1500, n: 4, h: 0 }, { k: 'small', cell: 34, rad: 150, n: 12, h: 0 }, { k: 'tree', cell: 150, rad: 950, n: 15, h: 1 }, { k: 'plant', cell: 34, rad: 200, n: 13, h: 1 }, { k: 'grass', cell: 13, rad: 72, n: 80, h: 1 }, { k: 'ore', cell: 58, rad: 260, n: 2, h: 0 }, { k: 'dig', cell: 105, rad: 230, n: 1, h: 0 },
];
export class Life {
  constructor(b, terr, env) {
    this.b = b; this.t = terr; this.env = env; this.group = new THREE.Group(); this.cells = new Map(); this.anchor = V(); this.dirty = true; this.q = b.q; this.qi = b.q.clone().invert(); this.tick = 0;
    const s = b.surf, r = this.r = rng(s.seed ^ 0xabc), alive = !!b.life, earth = s.map === 'earth';
    const h0 = r(), glow = earth ? [.9, .8, .5] : hsl(h0 + .4 + r() * .2, .9, .6), lum = earth ? 0 : .55 + r() * .8;
    const veg = s.pal.veg || (earth ? hsl(.27, .5, .16) : hsl(h0, .5, .3)), veg2 = s.pal.veg2 || (earth ? hsl(.23, .5, .2) : hsl(h0 + .08, .5, .35));
    const rc = s.tex ? { moon: [.24, .235, .23], mars: [.33, .15, .08], mercury: [.24, .22, .2], venus: [.3, .19, .1], earth: [.25, .23, .2] }[s.tex] || [.3, .3, .3] : mixc(s.pal.rock, s.pal.mid, .35);
    const K = () => ({ a: mul(mixc(veg, veg2, r()), .8 + r() * .7), b: earth ? mul(veg2, 1.2) : mixc(veg2, hsl(h0 + r() * .3, .6, .45), r() * .5), bark: earth ? [.13, .09, .06] : mixc(rc, [.15, .1, .08], .6), pale: mixc([.75, .7, .62], veg2, .2), glow, lum });
    this.species = []; const add = (layer, type, w = 1, sc = [.7, 1.4]) => { const k = K(); if (type === 'crystal') { k.a = mixc(rc, glow, .3); if (!alive) k.lum = .6; } const [g, gl] = this.two(r, q => PLANTS[type](q, k)); if (type === 'grass') for (const q of [g, gl]) { const N = q.attributes.normal, X = q.attributes.aX; for (let i = 0; i < N.count; i++) { N.setXYZ(i, 0, 1, 0); X.setX(i, -1); } } this.species.push({ layer, g, gl, w, sc, type, fert: true, ...this.lore(r, type, b) }); };
    for (let i = 0; i < 2; i++) { for (const [layer, sc] of [['big', [1.5, 9]], ['small', [.12, .9]]]) { const [g, gl] = this.two(r, q => rock(q, rc)); this.species.push({ layer, g, gl, sc, pow: 3 }); } }
    if (earth) { add('tree', 'tree'); add('tree', 'tree'); add('tree', 'palm'); add('plant', 'fern'); add('plant', 'fern'); add('grass', 'grass'); }
    else if (alive) { const big = ['tree', 'mush', 'coral', 'spire', 'palm', 'mush', 'tree'], sm = ['fern', 'bulb', 'coral', 'fern', 'spire']; add('tree', pick(r, big)); add('tree', pick(r, big)); add('tree', pick(r, big), .5); add('plant', pick(r, sm), 1, [.5, 1.2]); add('plant', 'bulb', .6); add('grass', 'grass', 1, [.8, 1.7]); if (r() < .4) add('plant', 'crystal', .25); }
    else if (['ice', 'toxic', 'lava', 'rock'].includes(b.kind) && !s.tex && r() < .6) { add('plant', 'crystal', 1, [.4, 1.6]); this.species.at(-1).fert = false; this.species.at(-1).rare = .82; }
    { const r2 = this.r2 = rng(s.seed ^ 0x04e5), l = b.key === 'mars' ? ['ferro', 'cobre', 'silicio', 'gelo'] : b.key === 'earth' ? ['ferro', 'cobre', 'silicio'] : ORES[b.kind] || ORES.rock, W = [1, .8, .55, .4]; if (b.temp < 215 && !l.includes('gelo')) l.push('gelo'); l.forEach((m, i) => { const [g, gl] = this.two(r2, q => vein(q, rc, m)); this.species.push({ layer: 'ore', g, gl, w: W[i] || .5, sc: [.55, 1.25], mat: m }); }); const [g, gl] = this.two(r2, q => mound(q, rc)); this.species.push({ layer: 'dig', g, gl, sc: [.8, 1.3], rare: .35 }); }
    for (const L of LAYERS) for (const sp of this.species.filter(q => q.layer === L.k)) {
      const mk = (g, max, sh) => { g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(max * 2).map((_, i) => i & 1 ? -L.rad : 0), 2)); const m = new THREE.InstancedMesh(g, material(env), max); m.count = 0; m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; m.max = max; this.group.add(m); return m; };
      sp.near = L.k === 'big' ? 200 : L.k === 'tree' ? 62 : L.k === 'grass' ? 1e9 : L.k === 'ore' ? 60 : 26; sp.mesh = mk(sp.g, L.k === 'grass' ? Math.round(7000 * (env.lifeK ?? 1)) : L.k === 'tree' || L.k === 'big' ? 220 : L.h || L.k === 'small' ? 500 : 90, L.k !== 'grass'); sp.far = L.k === 'grass' ? null : mk(sp.gl, L.cell > 50 && L.cell < 140 ? 200 : Math.round(850 * (env.lifeK ?? 1)), false);
    }
    this.sp = {}; for (const L of LAYERS) this.sp[L.k] = this.species.filter(q => q.layer === L.k);
    this.work = []; this.R = b.R; this.vegOn = alive;
    // fauna
    this.fauna = []; if (alive && !earth) { const hs = h0 + .5, mk = (fn, n, kind, sc) => { const k = { a: hsl(hs + r() * .35, .25 + r() * .5, .2 + r() * .25), b: hsl(hs + r() * .5, .3 + r() * .5, .25 + r() * .3), pale: hsl(hs + .1, .3, .6), glow: hsl(h0 + r(), .95, .6), lum, st: r() < .5 }, o = fn(r, k), size = sc[0] + r() * (sc[1] - sc[0]); this.addFauna(o, n, kind, size, r); };
      mk(walker, 9, 'walk', [.7, 1.5]); if (r() < .7) mk(walker, 4, 'walk', [2.4, 6]); if (r() < .6) mk(walker, 8, 'walk', [.25, .5]); if (r() < .75) mk(floater, 10, 'float', [.7, 2.4]); mk(flyer, 16, 'fly', [.6, 2]);
      const r4 = rng(s.seed ^ 0x7e4a), tp = [[0, 1, 1, 2], [0, 0, 2, 2], [1, 1, 0]]; this.fauna.forEach(F => { F.tmp = F.kind !== 'walk' ? 0 : pick(r4, tp[F.size > 2.2 ? 1 : F.size < .55 ? 2 : 0]); }); const nw = (fn, n, sc, tm) => { const k = { a: hsl(hs + .2 + r4() * .4, .2 + r4() * .5, .14 + r4() * .2), b: hsl(hs + r4() * .5, .4 + r4() * .5, .25 + r4() * .3), pale: hsl(hs + .1, .25, .62), glow: hsl(h0 + r4(), .95, .6), lum }, o = fn(r4, k); this.addFauna(o, n, 'walk', sc[0] + r4() * (sc[1] - sc[0]), r4); Object.assign(this.fauna.at(-1), { tmp: tm, shell: o.shell }); };
      if (r4() < .8) nw(crawler, 6, [.8, 2.2], r4() < .75 ? 3 : 2); if (r4() < .6) nw(serpent, 5, [.8, 1.9], r4() < .7 ? 3 : 1); if (r4() < .5) nw(strider, 4, [1.2, 3.6], 0); this.fauna.forEach(F => this.temper(F)); }
    else if (earth) this.addFauna(flyer(r, { a: [.05, .05, .055], b: [.07, .07, .075], glow: [.2, .2, .2], pale: [.6, .6, .6], lum: 0 }), 14, 'fly', .55, r, { name: 'Urubu', desc: 'Coragyps atratus. Plana nas correntes quentes de Alcântara desde antes dos foguetes.' }); for (const F of this.fauna) if (!F.hp) { F.tmp = 0; const d = F.desc; this.temper(F); F.desc = d; }
  }
  temper(F) { F.hp = Math.round(10 + 16 * F.size * Math.sqrt(F.h)); F.dmg = Math.min(34, 6 + F.size * 6); F.run = F.tmp === 3 ? 5.4 + (F.name.length % 4) * .5 : 4.6; F.blood = [.35, .6, .5]; F.desc += [' Dócil.', ' Arisca: foge de quem chega perto.', ' Territorial: encara, avisa e ataca quem insiste.', ' Predadora: caça o que se mexe.'][F.tmp]; }
  two(r, f) { const s = r() * 4e9; LO = false; const a = f(rng(s)); LO = true; const b = f(rng(s)); LO = false; return [a, b]; }
  lore(r, type, b) { const n = { tree: 'Árvore', palm: 'Palma', mush: 'Fungo gigante', coral: 'Coral terrestre', spire: 'Agulha viva', fern: 'Samambaia', bulb: 'Lanterna', crystal: 'Cristal', grass: 'Relva' }[type]; return { name: `${n} ${b.surf.map === 'earth' ? '' : makeName(r)}`.trim(), desc: type === 'crystal' ? 'Formação mineral que cresce alguns milímetros por século.' : pick(r, PHAB), sci: true }; }
  addFauna(o, n, kind, size, r, lore) {
    const g = o.g; g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); const m = new THREE.InstancedMesh(g, material(this.env, 4), n); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; this.group.add(m);
    const hm = o.h * size, kg = Math.max(.1, 38 * Math.pow(hm, 2.6)), nm = lore?.name || makeName(r);
    const desc = lore?.desc || (kind === 'walk' ? `${o.legs} patas, ${hm.toFixed(1).replace('.', ',')} m de altura, cerca de ${kg > 1000 ? (kg / 1000).toFixed(1).replace('.', ',') + ' t' : Math.round(kg) + ' kg'}. ${cap(pick(r, DIET))} e ${pick(r, HAB)}.` : kind === 'float' ? `Medusa aérea cheia de gás leve, ${hm.toFixed(1).replace('.', ',')} m. ${cap(pick(r, DIET))}. ${cap(pick(r, HAB))}.` : `Voa em bando, ${(size * 2).toFixed(1).replace('.', ',')} m de envergadura. ${cap(pick(r, HAB))}.`);
    this.fauna.push({ mesh: m, n, kind, size, h: hm, name: nm, desc, A: [], sci: true, animal: true });
  }
  height(d) { return this.t.height(d, .5); }
  build(L, f, i, j, S) {
    const r = rng(hash(this.b.surf.seed, f, i, j, L.cell)), out = [], clr = L.k === 'grass' ? 0 : L.k === 'small' ? 8 : 24, sp = this.sp[L.k], d = [0, 0, 0], e = [0, 0, 0], liq = this.b.surf.liquid, tot = sp.reduce((a, q) => a + (q.w || 1), 0), rare = r();
    for (let n = 0; n < L.n; n++) {
      const u = -1 + 2 * (i + r()) / S, v = -1 + 2 * (j + r()) / S; let w = r() * tot, q = sp[0]; for (const x of sp) { q = x; if ((w -= x.w || 1) < 0) break; } const r1 = r(), r2 = r(), r3 = r(), key = L.k + f + ',' + i + ',' + j + ',' + n; if (this.gone?.has(key)) continue; if (q.rare && rare < q.rare) continue;
      faceDir(f, u, v, d); const h = this.t.T.height(d[0], d[1], d[2], .5); if (liq && h < (L.h ? 1.2 : .1)) continue; if (clr && this.clear?.some(c => Math.hypot(c.x - d[0], c.y - d[1], c.z - d[2]) * this.R < clr)) continue;
      const dl = 2.5 / this.R * 1.27; faceDir(f, u + dl, v, e); const hx = this.t.T.height(e[0], e[1], e[2], .5); faceDir(f, u, v + dl, e); const hy = this.t.T.height(e[0], e[1], e[2], .5), sl = Math.hypot(hx - h, hy - h) / 2.5;
      if (q.fert) { const c = this.t.T.color(d[0], d[1], d[2], h, Math.min(1, sl), 1); let fe = c[3]; if (L.k === 'tree') fe = fe * (.35 + .9 * clamp(noise(d[0] * this.R / 420, d[1] * this.R / 420, d[2] * this.R / 420) * 1.6 + .4, 0, 1)); if (r1 > fe || sl > .75) continue; if (this.b.key === 'earth' && this.pad && this.pad(d) < 420) continue; } else if (this.pad && this.pad(d) < 300) continue;
      const s = q.pow ? q.sc[0] + (q.sc[1] - q.sc[0]) * Math.pow(r2, q.pow) : lerp(q.sc[0], q.sc[1], r2); out.push({ q, x: d[0] * (this.R + h), y: d[1] * (this.R + h), z: d[2] * (this.R + h), s, a: r3 * 6.283, rk: !L.h, key });
    } return out;
  }
  update(camL, camW, t, dt, player) { // camL: câmera em coords do planeta; camW: câmera relativa ao centro (mundo)
    const R = this.R, d = camL.clone().normalize(), alt = camL.length() - R; this.tick++;
    let f = 0, b = -9; FACES.forEach((F, i) => { const k = F[0][0] * d.x + F[0][1] * d.y + F[0][2] * d.z; if (k > b) { b = k; f = i; } }); const F = FACES[f], dt3 = a => (a[0] * d.x + a[1] * d.y + a[2] * d.z) / b, u = Math.atan(dt3(F[1])) * 4 / PI, v = Math.atan(dt3(F[2])) * 4 / PI;
    if (this.tick % 12 === 1) for (const L of LAYERS) { if (!this.sp[L.k].length) continue; const S = 2 ** Math.max(0, Math.round(Math.log2(R * PI / 2 / L.cell))), sz = R * PI / 2 / S * .85, ci = Math.floor((u + 1) / 2 * S), cj = Math.floor((v + 1) / 2 * S), q = Math.ceil(L.rad / sz); if (S < 16) continue;
      for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (Math.hypot(i, j) * sz > L.rad + sz * .7) continue; const x = ci + i, y = cj + j; if (x < 0 || y < 0 || x >= S || y >= S) continue; const key = L.k + f + ',' + x + ',' + y; let c = this.cells.get(key); if (!c) { c = { L, o: null }; this.cells.set(key, c); this.work.push([Math.hypot(i, j) * sz / L.rad, c, L, f, x, y, S]); } c.t = this.tick; } }
    if (this.work.length) { this.work.sort((a, b) => b[0] - a[0]); const t0 = performance.now(); while (this.work.length && performance.now() - t0 < 3) { const [, c, L, f2, x, y, S] = this.work.pop(); c.o = this.build(L, f2, x, y, S); this.dirty = true; } }
    if (this.tick % 60 === 0) for (const [k, c] of this.cells) if (this.tick - c.t > 120 && c.o) { this.cells.delete(k); this.dirty = true; }
    if (this.dirty && this.tick % 10 === 0) { this.dirty = false; this.rebuild(camL); }
    const off = this.anchor.clone().applyQuaternion(this.q).sub(camW); for (const s of this.species) { s.mesh.position.copy(off); s.far?.position.copy(off); }
    if (camL.distanceToSquared(this.anchor) > 1600) this.dirty = true;
    if (this.fauna.length) this.animals(camL, camW, t, dt, player, d);
  }
  rebuild(camL) {
    this.anchor.copy(camL); const cnt = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), Y = V(0, 1, 0), n = V(), p = V(), s = V(); this.near = []; this.touch = [];
    for (const c of this.cells.values()) if (c.o) for (const o of c.o) { const D2 = (o.x - camL.x) ** 2 + (o.y - camL.y) ** 2 + (o.z - camL.z) ** 2; if (this.shipL && o.q.layer !== 'grass' && (o.x - this.shipL.x) ** 2 + (o.y - this.shipL.y) ** 2 + (o.z - this.shipL.z) ** 2 < 110) continue; if (D2 < 90000 && o.q.layer !== 'grass') this.touch.push(o); const me = !o.q.far || (D2 < o.q.near ** 2 && (cnt.get(o.q.mesh) || 0) < o.q.mesh.max) ? o.q.mesh : o.q.far, k = cnt.get(me) || 0; if (k >= me.max) continue; cnt.set(me, k + 1); n.set(o.x, o.y, o.z).normalize(); q.setFromUnitVectors(Y, n).multiply(qa.setFromAxisAngle(Y, o.a)); p.set(o.x - camL.x, o.y - camL.y, o.z - camL.z).applyQuaternion(this.q); m.compose(p, qa.copy(this.q).multiply(q), s.setScalar(o.s)); me.setMatrixAt(k, m); if (o.q.sci && o.q.type !== 'grass' && p.lengthSq() < 9e4) this.near.push(o); }
    for (const s of this.species) for (const k of [s.mesh, s.far]) if (k) { k.count = cnt.get(k) || 0; k.instanceMatrix.needsUpdate = true; }
  }
  // ─── contato: o que a mira alcança ───
  hitObject(c, f, reach) { let b = null, bd = 1e9; const p = V(), v = V(); for (const o of this.touch || []) { if ((o.x - c.x) ** 2 + (o.y - c.y) ** 2 + (o.z - c.z) ** 2 > 400) continue; const L = o.q.layer, tr = L === 'tree', R = L === 'big' || L === 'small' || L === 'ore' ? o.s * .95 + .06 : L === 'dig' ? o.s * .8 : tr ? .5 + o.s * .25 : .35 + o.s * .35, l = Math.hypot(o.x, o.y, o.z); for (let k = 0; k < (tr ? 4 : 1); k++) { const h = tr ? .4 + k * .8 : L === 'plant' ? .35 * o.s : o.s * .2; p.set(o.x, o.y, o.z).multiplyScalar(1 + h / l); v.copy(p).sub(c); const t = Math.max(0, v.dot(f)), d2 = v.lengthSq() - t * t; if (d2 > R * R) continue; const d = Math.max(0, t - Math.sqrt(R * R - d2)); if (d < reach && d < bd) { bd = d; b = { o, d, p: c.clone().addScaledVector(f, d) }; } } } return b; }
  hitAnimal(c, f, reach) { let b = null, bd = 1e9; for (const F of this.fauna) if (F.mesh.visible) for (const a of F.A) { if (!a || a.dead) continue; const v = a.p.clone().addScaledVector(a.dir, F.kind === 'walk' ? F.h * .5 : 0).sub(c), R = Math.max(.55, F.h * .55), t = Math.max(0, v.dot(f)), d2 = v.lengthSq() - t * t; if (d2 > R * R) continue; const d = Math.max(0, t - Math.sqrt(R * R - d2)); if (d < reach && d < bd) { bd = d; b = { F, a, d, p: c.clone().addScaledVector(f, d) }; } } return b; }
  remove(o) { (this.gone ||= new Set()).add(o.key); for (const c of this.cells.values()) if (c.o) { const i = c.o.indexOf(o); if (i >= 0) { c.o.splice(i, 1); break; } } this.rebuild(this.anchor.clone()); }
  find(c, R, f) { return (this.touch || []).filter(o => f(o) && (o._d = Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z)) < R).sort((a, b) => a._d - b._d); }
  scare(c, R) { for (const F of this.fauna) if (F.tmp < 2) for (const a of F.A) if (a && a.p.distanceTo(c) < R) a.flee = 5; }
  animals(camL, camW, t, dt, player, up) {
    const R = this.R, m = new THREE.Matrix4(), q = new THREE.Quaternion(), X = V(), Z = V(), n = V(), p = V(), s = V(), r = Math.random, alt = camL.length() - R - this.height(up); const vis = alt < 900;
    for (const F of this.fauna) {
      F.mesh.visible = vis; if (!vis) { F.mesh.count = 0; continue; } const ph = F.mesh.geometry.attributes.aPh, far = F.kind === 'fly' ? 420 : 180 + F.size * 70;
      for (let i = 0; i < F.n; i++) {
        let a = F.A[i]; const D = a ? a.p.distanceTo(camL) : 1e9;
        if (!a || D > far * 1.5) { const g = r() * 6.28, dd = far * (.18 + .8 * r()), t1 = V(up.y, -up.x, .01).normalize(), t2 = V().crossVectors(up, t1), dir = up.clone().addScaledVector(t1, Math.cos(g) * dd / R).addScaledVector(t2, Math.sin(g) * dd / R).normalize(); const h = this.height(dir); if (this.b.surf.liquid && h < 1 && F.kind === 'walk') { F.A[i] = null; continue; }
          a = F.A[i] = { dir, h: Math.max(h, 0), hd: t1.clone().multiplyScalar(Math.cos(g)).addScaledVector(t2, Math.sin(g)), ph: r() * 6, v: 0, tv: 0, nx: 0, s: F.size * (.75 + r() * .5), alt: F.kind === 'fly' ? 25 + r() * 60 : F.kind === 'float' ? 3 + r() * 14 : 0, p: V(), k: r(), am: 0, hp: F.hp, ang: 0, wr: 0, cd: 0, flee: 0, lg: 0 }; }
        a.nx -= dt; const fly = F.kind === 'fly', fl = F.kind === 'float'; if (a.nx < 0) { a.nx = 2 + r() * 7; a.tv = fly ? 9 + r() * 6 : fl ? .4 + r() * .8 : r() < .4 ? 0 : (.6 + r() * .9) * Math.sqrt(F.size); a.turn = (r() - .5) * (fly ? .5 : .7); }
        if (a.dead) { a.dead += dt; a.tv = 0; a.v *= .9; if (a.alt > 0) a.alt = Math.max(0, a.alt - dt * a.dead * 9); if (a.dead > 9) { F.A[i] = null; F.mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; } }
        else if (F.kind === 'walk') { // temperamento
          const tm = F.tmp || 0; if (a.hurt) { a.hurt = 0; if (tm > 1) a.ang = 16; else a.flee = 8; } if (!player) a.ang = 0; a.cd -= dt; a.flee -= dt; a.lg = Math.max(0, a.lg - dt * 3); const to = camL.clone().sub(a.p), vz = to.dot(a.dir), rch = 1.7 + F.size * .7;
          if (player) { if (tm === 1 && D < 9 + F.h) a.flee = Math.max(a.flee, 2.5); if (tm === 3 && D < 36) { if (a.ang <= 0) this.env.growl?.(F); a.ang = 9; } if (tm === 2 && a.ang <= 0) { if (D < 9 + F.h * 1.5) { if (!a.wr) this.env.growl?.(F); a.wr += dt; a.tv = 0; a.nx = .5; a.hd.lerp(to, dt * .6 / Math.max(1, D) * 4); if (a.wr > 2.6 || D < 2.5 + F.h * .8) { a.ang = 11; a.wr = 0; } } else a.wr = Math.max(0, a.wr - dt); } }
          if (a.ang > 0) { a.ang -= dt; a.nx = .3; a.turn = 0; a.hd.lerp(to.clone().normalize(), Math.min(1, dt * 5)); const flat = Math.sqrt(Math.max(0, to.lengthSq() - vz * vz)); a.tv = flat < rch * .75 ? 0 : F.run; if (flat < rch && vz < 2.6 + F.h && a.cd <= 0) { a.cd = 1.35; a.lg = 1; this.env.bite?.(F, a, F.dmg); } if (D > 70) a.ang = 0; }
          else if (a.flee > 0) { a.tv = Math.max(4.4, 3.5 * Math.sqrt(F.size)); a.nx = .5; a.turn = 0; a.hd.lerp(to.negate().normalize(), Math.min(1, dt * 3)); } }
        else if (a.hurt) { a.hurt = 0; a.alt += 4; }
        a.v += (a.tv - a.v) * Math.min(1, dt * 2); a.hd.applyAxisAngle(a.dir, (a.turn || 0) * dt); a.hd.addScaledVector(a.dir, -a.hd.dot(a.dir)).normalize(); const nd = a.dir.clone().addScaledVector(a.hd, a.v * dt / R).normalize(); const h = this.height(nd);
        if (F.kind === 'walk' && ((this.b.surf.liquid && h < .6) || Math.abs(h - a.h) > a.v * dt * 1.6 + .25)) { a.hd.applyAxisAngle(a.dir, 1.2 * dt * 3); if (this.b.surf.liquid && h < .6) a.hd.negate(); } else { a.dir.copy(nd); a.h += (Math.max(h, this.b.surf.liquid ? 0 : -1e5) - a.h) * Math.min(1, dt * (F.kind === 'walk' ? 14 : 1)); }
        a.ph += dt * (fly ? 7 + a.k * 3 : fl ? 1.6 : a.v * 3.4 / Math.max(.3, F.size * 1.1)); const bob = fl ? Math.sin(t * .5 + i) * 1.2 : fly ? Math.sin(t * .3 + i * 2) * 6 : 0; a.p.copy(a.dir).multiplyScalar(R + a.h + a.alt + bob);
        Z.copy(a.hd); X.crossVectors(a.dir, Z).normalize(); m.makeBasis(X, a.dir, Z); q.setFromRotationMatrix(m); if (a.dead) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.min(1.45, a.dead * 3))); else if (a.lg) { a.p.addScaledVector(Z, Math.sin(a.lg * PI) * .5 * F.size); } if (fly) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -(a.turn || 0) * 1.4)); q.premultiply(this.q); p.copy(a.p).applyQuaternion(this.q).sub(camW); m.compose(p, q, s.setScalar(a.s * (a.fl > 0 ? 1.06 : 1) * (a.dead > 7 ? Math.max(.01, 1 - (a.dead - 7) / 2) : 1))); a.fl -= dt; F.mesh.setMatrixAt(i, m); ph.setXY(i, a.ph, fly ? 1 : fl ? 1 : Math.min(1, a.v * 1.2 / Math.sqrt(F.size)));
      }
      let c = 0; for (let i = 0; i < F.n; i++) if (!F.A[i]) F.mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); F.mesh.count = F.n; F.mesh.instanceMatrix.needsUpdate = true; ph.needsUpdate = true;
    }
  }
  candidates(camL) { // o que dá para escanear
    const out = []; for (const F of this.fauna) if (F.mesh.visible) for (const a of F.A) if (a && !a.dead && a.p.distanceToSquared(camL) < 160 ** 2) out.push({ s: F, p: a.p.clone().addScaledVector(a.dir, F.kind === 'walk' ? F.h * .5 : 0), r: Math.max(1, F.h * .6), bonus: 3 });
    for (const o of this.near || []) { const p = V(o.x, o.y, o.z), d = p.distanceTo(camL); if (d < 60) { const tall = o.q.layer === 'tree'; p.multiplyScalar(1 + (tall ? 3 * o.s : .4) / p.length()); out.push({ s: o.q, p, r: tall ? 2.5 : .6, bonus: 0 }); } } return out;
  }
  dispose() { this.group.traverse(o => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); }
}
const cap = s => s[0].toUpperCase() + s.slice(1);
