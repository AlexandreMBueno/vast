// Plantas prontas no estilo ilustrado, geradas por tools/flora.mjs com a AstrobotanyJS (MIT, © 2026 Adam Sturrock).
import * as THREE from 'three';
export const OLD = /[?&]antigo/.test(location.search); // ?antigo mostra o visual anterior, para comparar
const F = {}, KIND = { sfsporetower: 'mush', sftelvanni: 'mush', parasol: 'mush', oneleaf: 'palm', fanwood: 'tree', callalily: 'bulb', crownfire: 'bulb', flutedanemone: 'coral', leafhand: 'fern', fanleaf: 'fern', spiretower: 'spire' };
export const flora = () => OLD ? null : F.aurora;
// veste as mesmas plantas com as cores de cada mundo: escuro vira casca, frio vira folha, quente vira destaque
export function dress(g, P) {
  const c = g.attributes.color, mx = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t)); for (let i = 0; i < c.count; i++) { const r = c.getX(i), q = c.getY(i), b = c.getZ(i), l = r * .3 + q * .55 + b * .15, w = Math.min(1, Math.max(0, (r - q * .9) / (r + q + .02) * 2.6)), k = Math.sqrt(l), o = []; for (let j = 0; j < 3; j++) { const leaf = k < .3 ? mx(P.bark[j], P.a[j], (k - .12) / .18) : mx(P.a[j], P.b[j], (k - .3) / .4), hot = mx(P.hot[j] * .35, mx(P.hot[j], P.tip[j], (k - .55) / .35), k / .5); o.push(mx(leaf, hot, w)); } c.setXYZ(i, ...o); } return g; }
export async function loadFlora(w) {
  const r = await fetch(new URL(`../flora/${w}.bin`, import.meta.url)); if (!r.ok) throw Error('flora ' + w); const B = await r.arrayBuffer(), L = new DataView(B).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, L))), p4 = n => n + 3 & ~3;
  const geo = e => {
    const n = e.n, o = 4 + L + e.at, q = new Uint16Array(B, o, n * 3), o2 = o + p4(n * 6), c = new Uint8Array(B, o2, n * 8), s = new Int8Array(B, o2, n * 8), I = new Uint16Array(B.slice(o2 + n * 8, o2 + n * 8 + e.i * 2)), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) { P[i * 3 + a] = e.mn[a] + q[i * 3 + a] / 65535 * (e.mx[a] - e.mn[a]); C[i * 3 + a] = (c[i * 8 + 2 + a] / 255) ** 2; } let x = s[i * 8] / 127, z = s[i * 8 + 1] / 127; const y = 1 - Math.abs(x) - Math.abs(z), t = Math.max(-y, 0); x += x >= 0 ? -t : t; z += z >= 0 ? -t : t; const l = 1 / Math.hypot(x, y, z); N[i * 3] = x * l; N[i * 3 + 1] = y * l; N[i * 3 + 2] = z * l; A[i * 4] = c[i * 8 + 5] / 255 * .9; A[i * 4 + 1] = 10; A[i * 4 + 2] = c[i * 8 + 6] / 255; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aX', new THREE.BufferAttribute(A, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; };
  F[w] = H.map(e => ({ layer: e.layer, fam: e.fam, type: KIND[e.fam] || 'fern', w: e.w, h: e.h, make: () => [geo(e.near), geo(e.far)] }));
}
// touceira de lâminas largas: a base tem a cor do chão, então a grama parece brotar dele
export function tuft(r, ground, tip) {
  const P = [], N = [], C = [], A = [], I = []; for (let k = 0; k < 13; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * .62, x = Math.cos(a) * d, z = Math.sin(a) * d, h = (.2 + r() * .34) * (1.15 - d * .6), f = r() * 6.283, w = .02 + r() * .02, bx = Math.cos(f + 1.57) * h * (.25 + r() * .4), bz = Math.sin(f + 1.57) * h * (.25 + r() * .4), wx = Math.cos(f) * w, wz = Math.sin(f) * w, o = P.length / 3, m = .8 + r() * .4; for (const [t, q] of [[0, 1], [.55, .8], [1, 0]]) { const y = h * t - .03, u = t * t; for (const e of q ? [-1, 1] : [0]) { P.push(x + bx * u + wx * q * e, y, z + bz * u + wz * q * e); N.push(0, 1, 0); for (let i = 0; i < 3; i++) C.push(ground[i] + (tip[i] * m - ground[i]) * t * .85); A.push(-1, 0, 0, 0); } } I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aX', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); return g;
}
