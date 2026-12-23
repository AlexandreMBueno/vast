// Via Láctea procedural (determinística) + catálogo real HYG + Sistema Solar real.
import { OLD } from './flora.js';
import * as THREE from 'three';
import { rng, hash, clamp, lerp, sstep } from './noise.js';

export const LY = 9.4607e15, AU = 1.495978707e11, C = 299792458, RSUN = 6.957e8, REARTH = 6.371e6;
export const SUN = new THREE.Vector3(-26670, 68, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z), D2R = Math.PI / 180;
const EQ = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]];
// equatorial J2000 → eixos do jogo (y = polo norte galáctico, +x = centro da galáxia visto do Sol)
export function eq2w(x, y, z) {
  const g = EQ.map(r => r[0] * x + r[1] * y + r[2] * z);
  return V(g[0], g[2], -g[1]);
}
export const radec = (ra, dec, d = 1) => eq2w(Math.cos(dec * D2R) * Math.cos(ra * D2R) * d, Math.cos(dec * D2R) * Math.sin(ra * D2R) * d, Math.sin(dec * D2R) * d);
const OB = 23.4393 * D2R;
const ecl2w = (x, y, z) => eq2w(x, y * Math.cos(OB) - z * Math.sin(OB), y * Math.sin(OB) + z * Math.cos(OB));

export function tempColor(T) { // corpo negro → rgb linear, luminância normalizada
  const t = clamp(T, 1200, 40000) / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.1; b = t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305; }
  else { r = 329.7 * Math.pow(t - 60, -.1332); g = 288.1 * Math.pow(t - 60, -.0755); b = 255; }
  const c = [r, g, b].map(v => Math.pow(clamp(v, 0, 255) / 255, 2.2)), l = Math.max(.25, c[0] * .3 + c[1] * .59 + c[2] * .11);
  return c.map(v => v / l);
}

const S1 = 'Ae Ar Bel Ca Cor Dra El Er Ga Hel I Ka Ky Lu Ma Mi Na Ni O Or Pha Quel Ra Sa Sy Ta Te Thu U Va Ve Xa Ye Za Zi Bra Jaci Tu Ita Ubi Ara'.split(' ');
const S2 = 'la ra ri do na lo ve mi ta re thi lia ne ro sa ku va du xi mo ny ba ca go ju pe'.split(' ');
const S3 = 'ris nis dor th ra lis nor us on ar ia el ix os un mara tan eia rá um is'.split(' ');
export function makeName(r) {
  const p = a => a[(r() * a.length) | 0]; let n = p(S1); const k = r() < .45 ? 0 : r() < .8 ? 1 : 2;
  for (let i = 0; i < k; i++) n += p(S2); return n + p(S3);
}
const ROM = ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];

// ─── classes estelares ───────────────────────────────────────────────
const CLS = [ // peso, T, R(sol), L(sol)
  ['M', 60, 2600, 3700, .12, .55, .0008, .06], ['K', 17, 3800, 5200, .65, .88, .09, .55], ['G', 9, 5250, 5950, .88, 1.12, .6, 1.5],
  ['F', 5, 6000, 7400, 1.15, 1.5, 1.6, 6], ['A', 2.2, 7500, 9900, 1.5, 2.2, 7, 40], ['B', .7, 11000, 26000, 2.5, 7, 90, 14000],
  ['O', .1, 31000, 42000, 8, 14, 5e4, 4e5], ['WD', 4, 6000, 22000, .009, .014, .0005, .02], ['NS', .5, 6e5, 9e5, 1.7e-5, 1.8e-5, .001, .01], ['BH', .35, 0, 0, 1e-5, 5e-5, .0001, .001]];
export const CLSNAME = { M: 'Anã vermelha', K: 'Anã laranja', G: 'Anã amarela', F: 'Estrela branco-amarela', A: 'Estrela branca', B: 'Gigante azul', O: 'Supergigante azul', WD: 'Anã branca', NS: 'Pulsar', BH: 'Buraco negro', GK: 'Gigante laranja', GM: 'Gigante vermelha', SM: 'Supergigante vermelha' };

export function density(p) { // relativa à vizinhança solar
  const r = Math.hypot(p.x, p.z), h = Math.abs(p.y), a = Math.atan2(p.z, p.x);
  const disc = Math.exp(-(r - 26670) / 9500) * Math.exp(-h / 900) * (r > 52000 ? Math.exp(-(r - 52000) / 2500) : 1);
  const arm = .55 + .9 * Math.pow(.5 + .5 * Math.cos(2 * (a + Math.log(Math.max(r, 900) / 26670) * 4.4 - .35)), 2.2);
  return disc * arm + 14 * Math.exp(-Math.hypot(r, h * 1.7) / 1700) + .004 * Math.exp(-Math.hypot(r, h) / 60000);
}
function pickStar(r, id, pos, name) {
  let w = r() * 98.85, c = CLS[0]; for (const k of CLS) { if ((w -= k[1]) < 0) { c = k; break; } }
  const t = r(), s = { id, pos, cls: c[0], T: lerp(c[2], c[3], t), R: lerp(c[4], c[5], t) * RSUN, L: c[6] * Math.pow(c[7] / c[6], t), seed: hash(...[...id].map(q => q.charCodeAt(0))), name };
  return s;
}
const SEC = 12, GSEC = 130;
const cache = new Map();
export function sectorStars(x, y, z) {
  const key = x + ',' + y + ',' + z; let a = cache.get(key); if (a) return a;
  if (cache.size > 12000) cache.clear();
  a = []; const r = rng(hash(x, y, z, 71)), c = V((x + .5) * SEC, (y + .5) * SEC, (z + .5) * SEC);
  const m = Math.min(26, density(c) * 6.4), n = Math.floor(m + r());
  for (let i = 0; i < n; i++) {
    const p = V((x + r()) * SEC, (y + r()) * SEC, (z + r()) * SEC), s = pickStar(r, `s:${key},${i}`, p, null);
    s.name = r() < .35 ? makeName(r) : `VS-${(hash(x, y, z, i) % 1e6).toString().padStart(6, '0')}`;
    if (p.distanceToSquared(SUN) > 3600) a.push(s);
  }
  cache.set(key, a); return a;
}
export function giantStars(x, y, z) {
  const key = 'g' + x + ',' + y + ',' + z; let a = cache.get(key); if (a) return a;
  a = []; const r = rng(hash(x, y, z, 72)), c = V((x + .5) * GSEC, (y + .5) * GSEC, (z + .5) * GSEC), n = Math.min(14, Math.floor(density(c) * 5 + r()));
  for (let i = 0; i < n; i++) {
    const p = V((x + r()) * GSEC, (y + r()) * GSEC, (z + r()) * GSEC), k = r(), id = `g:${x},${y},${z},${i}`;
    const s = { id, pos: p, seed: hash(x, y, z, i, 5), name: makeName(r) };
    if (k < .45) Object.assign(s, { cls: 'GK', T: 4200 + r() * 700, R: (10 + r() * 18) * RSUN, L: 60 + r() * 200 });
    else if (k < .72) Object.assign(s, { cls: 'GM', T: 3200 + r() * 500, R: (40 + r() * 90) * RSUN, L: 400 + r() * 1500 });
    else if (k < .78) Object.assign(s, { cls: 'SM', T: 3300 + r() * 300, R: (350 + r() * 500) * RSUN, L: 4e4 + r() * 1e5 });
    else if (k < .95) Object.assign(s, { cls: 'B', T: 12000 + r() * 14000, R: (4 + r() * 6) * RSUN, L: 800 + r() * 15000 });
    else Object.assign(s, { cls: 'O', T: 30000 + r() * 10000, R: (9 + r() * 6) * RSUN, L: 1e5 + r() * 2e5 });
    if (p.distanceToSquared(SUN) > 250 * 250) a.push(s);
  }
  cache.set(key, a); return a;
}

export const NEBULAE = [
  { name: 'Nebulosa de Órion', pos: radec(83.82, -5.39, 1344).add(SUN), r: 26, col: [1, .32, .42], col2: [.25, .75, .95], seed: 3, k: 1.25 },
  { name: 'Nebulosa da Águia', pos: radec(274.7, -13.8, 5700).add(SUN), r: 60, col: [.95, .45, .2], col2: [.2, .8, .62], seed: 9, k: 1.2 },
  { name: 'Nebulosa de Carina', pos: radec(161.3, -59.7, 8500).add(SUN), r: 190, col: [1, .4, .28], col2: [.45, .5, 1], seed: 14, k: 1 },
  { name: 'Nebulosa do Caranguejo', pos: radec(83.63, 22.01, 6500).add(SUN), r: 7, col: [1, .35, .16], col2: [.25, .55, 1], seed: 21, k: 1.6 },
  { name: 'Nebulosa Roseta', pos: radec(97.98, 4.94, 5200).add(SUN), r: 65, col: [1, .2, .35], col2: [.9, .5, .6], seed: 25, k: 1 },
];
export function nebulaeNear(p, max = 4) {
  const out = NEBULAE.map(n => ({ n, a: n.r / Math.max(1, n.pos.distanceTo(p)) }));
  const S = 420, X = Math.floor(p.x / S), Y = Math.floor(p.y / S), Z = Math.floor(p.z / S);
  for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) for (let k = -3; k <= 3; k++) {
    const r = rng(hash(X + i, Y + j, Z + k, 99)), pos = V((X + i + r()) * S, (Y + j + r()) * S, (Z + k + r()) * S);
    if (r() > .3 * Math.min(1.6, density(pos)) || pos.distanceTo(SUN) < 700) continue;
    const h = r(), c = new THREE.Color().setHSL(h, .75, .55), c2 = new THREE.Color().setHSL((h + .3 + r() * .35) % 1, .7, .55);
    const n = { name: 'Nebulosa ' + makeName(r), pos, r: 25 + r() * 75, col: [c.r, c.g, c.b], col2: [c2.r, c2.g, c2.b], seed: r() * 50, k: .6 + r() * .7 };
    out.push({ n, a: n.r / Math.max(1, pos.distanceTo(p)) });
  }
  return out.filter(o => o.a > .02).sort((a, b) => b.a - a.a).slice(0, max).map(o => o.n);
}

// ─── catálogo e lugares especiais ────────────────────────────────────
export const cat = [];
export const SPECIAL = {};
const sp = (key, o) => { SPECIAL[key] = { id: 'x:' + key, seed: hash(key.length, key.charCodeAt(0), key.charCodeAt(1)), special: key, ...o }; };
sp('sol', { name: 'Sol', pos: SUN.clone(), cls: 'G', T: 5772, R: RSUN, L: 1, desc: 'Casa.' });
sp('trappist', { name: 'TRAPPIST-1', pos: radec(346.62, -5.04, 40.7).add(SUN), cls: 'M', T: 2566, R: .119 * RSUN, L: .00055, desc: 'Sete mundos rochosos apertados em volta de uma estrela minúscula.' });
sp('orion', { name: 'Theta-1 Orionis C', pos: NEBULAE[0].pos.clone().add(V(3, 1, -2)), cls: 'O', T: 39000, R: 10.6 * RSUN, L: 2e5, desc: 'O coração do berçário estelar mais famoso do céu.' });
sp('eagle', { name: 'Pilares da Criação', pos: NEBULAE[1].pos.clone().add(V(-14, 4, 9)), cls: 'B', T: 24000, R: 6 * RSUN, L: 9000, desc: 'Torres de gás de anos-luz de altura, onde nascem sóis.' });
sp('carina', { name: 'Eta Carinae', pos: NEBULAE[2].pos.clone().add(V(20, 8, -30)), cls: 'O', T: 35000, R: 60 * RSUN, L: 4e6, desc: 'Uma das estrelas mais luminosas conhecidas. Vai explodir. Talvez já tenha.' });
sp('crab', { name: 'Pulsar do Caranguejo', pos: NEBULAE[3].pos.clone(), cls: 'NS', T: 8e5, R: 12000, L: .01, desc: 'O cadáver de uma estrela que os chineses viram explodir em 1054. Gira 30 vezes por segundo.' });
sp('cygnus', { name: 'Cygnus X-1', pos: radec(299.59, 35.2, 7200).add(SUN), cls: 'BH', T: 0, R: 62e3, L: .0001, desc: 'O primeiro buraco negro que a humanidade reconheceu.' });
sp('sgra', { name: 'Sagitário A*', pos: V(0, 0, 0), cls: 'BH', T: 0, R: 1.27e10, L: .0001, desc: 'O centro de tudo. Quatro milhões de sóis em silêncio.' });
const bh = (key, name, ra, de, ly, M, desc) => sp(key, { name, pos: radec(ra, de, ly).add(SUN), cls: 'BH', T: 0, R: 2950 * M, L: .0001, desc }); // buracos negros reais; raio = massa
bh('gaia1', 'Gaia BH1', 262.171, -.581, 1560, 9.62, 'O buraco negro mais próximo que conhecemos. Silencioso: foi achado pelo balanço da estrela ao lado.');
bh('bh2gaia', 'Gaia BH2', 207.57, -59.239, 3800, 8.9, 'Uma gigante vermelha gira em volta dele a cada três anos e meio.');
bh('m33gaia3', 'Gaia BH3', 294.828, 14.931, 1926, 32.7, 'Trinta e três sóis de massa, quase ao lado de casa. Descoberto só em 2024.');
bh('v404', 'V404 Cygni', 306.016, 33.867, 7800, 9, 'Em 2015 acordou e, por duas semanas, foi a fonte de raios X mais forte do céu.');
bh('a0620', 'A0620-00', 95.686, -.346, 3460, 6.6, 'Dorme quase o tempo todo. A última erupção foi em 1975.');
bh('groj1655', 'GRO J1655-40', 253.5, -39.846, 11000, 5.4, 'Atravessa a galáxia a 112 km/s, chutado pela explosão que o criou.');
bh('grs19', 'GRS 1915+105', 288.798, 10.946, 28000, 12.4, 'Gira mais de mil vezes por segundo. Pulsa em um ritmo que lembra um coração.');
bh('xtej1118', 'XTE J1118+480', 169.545, 48.037, 5500, 7, 'Fugitivo do halo: passa rasante pelo disco da galáxia.');
bh('kv4641', 'V4641 Sagittarii', 274.84, -25.407, 20000, 6.4, 'Lança jatos que parecem mais rápidos que a luz. Só parecem.');
bh('maxij', 'MAXI J1820+070', 275.091, 7.185, 9600, 8.5, 'Descoberto em 2018, tão brilhante que amadores o viram.');
sp('beira', { name: 'A Sentinela', pos: V(-31000, 58000, 21000), cls: 'K', T: 4600, R: .75 * RSUN, L: .3, desc: 'Uma estrela expulsa da galáxia, vagando sozinha no vazio.' });

export async function loadCatalog() {
  const [b, n] = await Promise.all([fetch('assets/data/stars.bin').then(r => r.arrayBuffer()), fetch('assets/data/stars.json').then(r => r.json())]);
  const f = new Float32Array(b);
  for (let i = 0; i < n.length; i++) {
    const ci = f[i * 5 + 4], M = f[i * 5 + 3], T = 4600 * (1 / (.92 * ci + 1.7) + 1 / (.92 * ci + .62)), L = Math.pow(10, .4 * (4.83 - M));
    const sg = n[i][1], R = clamp(Math.sqrt(L) * (5772 / T) ** 2, .01, 900), t = sg[0] || 'G';
    let cls = 'OBAFGKM'.includes(t) ? t : 'K';
    if (/^D|WD|wd/.test(sg)) cls = 'WD'; else if (R > 200) cls = T < 4600 ? 'SM' : cls; else if (R > 7 && T < 5200) cls = T < 4000 ? 'GM' : 'GK';
    cat.push({ id: 'c:' + i, name: n[i][0], pos: V(f[i * 5] + SUN.x, f[i * 5 + 1] + SUN.y, f[i * 5 + 2] + SUN.z), cls, T, R: (cls === 'WD' ? .012 : R) * RSUN, L, seed: hash(i, 777), spect: sg });
  }
  const find = q => cat.find(s => s.name === q);
  const a = find('Rigil Kentaurus'); if (a) { a.special = 'alfa'; a.name = 'Alfa Centauri A'; a.desc = 'O vizinho mais próximo do Sol. A luz leva quatro anos até aqui.'; SPECIAL.alfa = a; }
  for (const [k, q, d] of [['betelgeuse', 'Betelgeuse', 'Tão grande que engoliria Júpiter se estivesse no lugar do Sol.'], ['sirius', 'Sirius', 'A estrela mais brilhante do céu da Terra.'], ['vega', 'Vega', 'Já foi a estrela polar. Será de novo em 12 mil anos.'], ['antares', 'Antares', 'O coração vermelho do Escorpião.'], ['polaris', 'Polaris', 'Por séculos, o norte de todos os navegantes.']]) { const s = find(q); if (s) { SPECIAL[k] = s; s.special = k; s.desc = d; } }
}
export function starById(id) {
  const [t, k] = [id[0], id.slice(2)];
  if (t === 'x') return SPECIAL[k];
  if (t === 'c') return cat[+k];
  const [x, y, z] = k.split(',').map(Number);
  return (t === 's' ? sectorStars(x, y, z) : giantStars(x, y, z)).find(s => s.id === id);
}
export function starsAround(p, rad, cap = 9999) {
  const out = [], q = Math.ceil(rad / SEC), X = Math.floor(p.x / SEC), Y = Math.floor(p.y / SEC), Z = Math.floor(p.z / SEC), r2 = rad * rad;
  for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) for (const s of sectorStars(X + i, Y + j, Z + k)) if (s.pos.distanceToSquared(p) < r2) out.push(s);
  if (p.distanceTo(SUN) < rad + 3000) for (const s of cat) if (s.pos.distanceToSquared(p) < r2) out.push(s);
  for (const k in SPECIAL) { const s = SPECIAL[k]; if (s.id[0] === 'x' && s.pos.distanceToSquared(p) < r2) out.push(s); }
  return out.length > cap ? out.slice(0, cap) : out;
}
export function skyStars(p) { // tudo que se enxerga daqui
  const out = starsAround(p, 85);
  const X = Math.floor(p.x / GSEC), Y = Math.floor(p.y / GSEC), Z = Math.floor(p.z / GSEC);
  for (let i = -6; i <= 6; i++) for (let j = -3; j <= 3; j++) for (let k = -6; k <= 6; k++) out.push(...giantStars(X + i, Y + j, Z + k));
  if (p.distanceTo(SUN) < 6000) for (const s of cat) if (s.pos.distanceToSquared(p) >= 85 * 85) out.push(s);
  for (const k in SPECIAL) { const s = SPECIAL[k]; if (s.id[0] === 'x' && s.L > 100 && s.pos.distanceTo(p) > 85) out.push(s); }
  return out;
}

// ─── planetas ────────────────────────────────────────────────────────
export const KIND = { rock: 'Mundo rochoso', desert: 'Mundo desértico', temperate: 'Mundo vivo', ocean: 'Mundo oceânico', ice: 'Mundo de gelo', lava: 'Mundo de lava', toxic: 'Mundo tóxico', exotic: 'Mundo exótico', gas: 'Gigante gasoso', icegiant: 'Gigante de gelo' };
const c = (h) => { const k = new THREE.Color(h); return [k.r, k.g, k.b]; };
const PAL = {
  rock: [['#4c5058', '#7d7468', '#b3a48c', '#4a3f45'], ['#4a4257', '#6d6176', '#a292a0', '#38304a'], ['#5f4a44', '#8f6d55', '#c0a07c', '#54363a'], ['#33485a', '#557084', '#92a9b4', '#2b3a52']],
  desert: [['#b0662f', '#d6924c', '#efc283', '#7a2f35'], ['#93402a', '#c4653c', '#e8a86f', '#5a2140'], ['#c0964e', '#dfc07c', '#f3e2b2', '#8a5648'], ['#7d5272', '#b07e8c', '#dfb6aa', '#4a2f55']],
  ice: [['#94b8d6', '#c6dcec', '#f0f6fa', '#6a6fae'], ['#a9acd8', '#d3d4ef', '#f4f5fb', '#75609c'], ['#86c6cc', '#bfe5e2', '#eef9f6', '#3f7f96']],
  lava: [['#1f1618', '#3a2326', '#6a3a35', '#1c1420'], ['#271a22', '#45293a', '#76474c', '#1b1224']],
  toxic: [['#86832b', '#b3ab3f', '#dcd67c', '#5a3a6a'], ['#80602a', '#b58f3a', '#e0c566', '#4d2f5c'], ['#48744c', '#7fa85c', '#c2d985', '#42325e']],
};
const VEG = [['#2f5a22', '#55702c'], ['#1d5a4c', '#2f7a5c'], ['#8c2f33', '#b0523a'], ['#6a3a86', '#8c5aa8'], ['#a8812a', '#c4a040'], ['#25506e', '#3a7a94'], ['#b04a78', '#7a3a6a'], ['#3c6a2a', '#7a8a34']];
const pick = (r, a) => a[(r() * a.length) | 0];
function palette(r, kind) { const p = pick(r, PAL[kind] || PAL.rock), j = new THREE.Color(), hs = (r() - .5) * .05; const [low, mid, high, rock] = p.map(h => { j.set(h).offsetHSL(hs, (r() - .5) * .08, (r() - .5) * .04); return [j.r, j.g, j.b]; }); return { low, mid, high, rock }; }

function atmo(rgb, dens, H, mie = [1, 1, 1], md = .12) { // dens 1 ≈ Terra
  const k = 33e-6 * dens;
  return { bR: rgb.map(v => v * k), bM: mie.map(v => v * k * md), H, top: H * 9, dens };
}
// Nova Aurora no estilo ilustrado: chão verde-azulado, céu pêssego, destaque coral
function aurora(b) { if (!b || OLD) return; const s = b.surf; s.sty = 'aurora'; Object.assign(s.pal, { low: c('#a8604e'), mid: c('#d08a66'), high: c('#f0c49a'), rock: c('#80505a'), veg: c('#43857d'), veg2: c('#6a9c84'), beach: c('#f2cfa6'), snow: c('#fff0e2') }); b.liquidCol = [.004, .085, .1]; b.atmo = { ...b.atmo, ...atmo([.96, .62, .5], .95, b.atmo.H, [1, .76, .58], .2), sty: [1.75, 1.06, .72, .85] }; if (b.clouds) Object.assign(b.clouds, { cover: .26, col: [1, .88, .78] }); s.wet = (s.wet || 0) + .3; }
export const ATM = {
  earth: atmo([.175, .41, 1], 1, 8000),
  mars: atmo([.35, .22, .16], .16, 11000, [1, .68, .45], 1.25),
};

export function makeSurface(r, kind, R, T, o = {}) {
  const s = { R, sty: OLD ? 0 : 'mundo', seed: (r() * 4e9) >>> 0, kind, contF: 1.1 + r() * 1.5, bias: (r() - .5) * .3, amp: 2500 + r() * 3500, pal: palette(r, kind), craters: 0, mount: .5 + r() * .7, hills: .6 + r() * .9 };
  const small = R < 1.6e6 ? .6 : 1; s.amp *= small;
  let at = null, cl = null, temp = T, life = null, liquidCol = null;
  const H = 5500 + r() * 6000;
  if (kind === 'rock') { s.craters = .55 + r() * .4; s.craterMax = R * .09; s.mount *= .5; s.hills *= .6; if (r() < .25 && R > 2e6) at = atmo(pick(r, [[.3, .4, .6], [.5, .4, .35]]), .06, H); }
  if (kind === 'desert') {
    s.craters = r() < .5 ? .2 : 0; s.atmoErode = 1; s.dunes = 40 + r() * 130; if (r() < .6) s.canyon = 700 + r() * 2200; if (r() < .5) s.terrace = 180 + r() * 420;
    at = atmo(pick(r, [[.2, .42, .9], [.45, .3, .2], [.6, .5, .42], [.3, .55, .6]]), .25 + r() * .6, H, pick(r, [[1, .7, .45], [1, .85, .65]]), .5 + r());
    if (r() < .35) cl = { cover: .15 + r() * .2, col: [1, .95, .88] };
  }
  if (kind === 'temperate' || kind === 'ocean' || kind === 'exotic') {
    s.liquid = 1; s.bias = kind === 'ocean' ? -.42 - r() * .2 : -.08 + r() * .22; s.snowLat = .72 + r() * .2; s.snowAlt = .95 + r() * .5; s.veg = .85 + r() * .15; s.wet = (r() - .35) * .4;
    const v = kind === 'exotic' ? pick(r, VEG.slice(2, 7)) : pick(r, r() < .55 ? VEG.slice(0, 2) : VEG);
    Object.assign(s.pal, palette(r, 'desert'), { veg: c(v[0]), veg2: c(v[1]), beach: c(pick(r, ['#d9c79a', '#c8b2a0', '#e6dccb', '#8c8078', '#d8a8a0'])), snow: [.86, .9, .95] });
    if (r() < .4) s.terrace = 150 + r() * 300; if (r() < .35) s.canyon = 500 + r() * 900;
    at = atmo(kind === 'exotic' ? pick(r, [[.75, .35, .9], [.95, .5, .35], [.3, .9, .7], [1, .45, .6], [.35, .5, 1]]) : pick(r, [[.175, .41, 1], [.2, .48, .95], [.16, .5, .8], [.24, .38, 1]]), .7 + r() * .7, H);
    cl = { cover: .32 + r() * .3, col: kind === 'exotic' ? pick(r, [[1, .85, .95], [1, .9, .8], [.85, 1, .95]]) : [1, 1, 1] };
    liquidCol = kind === 'exotic' ? pick(r, [[.25, .02, .22], [.02, .2, .16], [.3, .08, .04], [.05, .05, .3]]) : pick(r, [[.01, .06, .13], [.01, .09, .13], [.015, .08, .1]]);
    temp = clamp(T, 262, 315); life = true;
  }
  if (kind === 'ice') { s.craters = r() < .5 ? .25 : .05; s.cracks = 120 + r() * 300; s.mount *= .7; if (r() < .5) s.pal.stain = c(pick(r, ['#9c6a4a', '#6f8fb0', '#8a5a5a'])); if (R > 2.5e6) at = atmo([.3, .55, 1], .1 + r() * .4, H); if (at && r() < .5) cl = { cover: .25, col: [1, 1, 1] }; }
  if (kind === 'lava') { s.liquid = 2; s.bias = .02 + r() * .15; s.mount *= 1.2; at = atmo([.5, .3, .22], .3 + r() * .4, H, [1, .5, .25], 1.2); liquidCol = pick(r, [[1, .2, .02], [1, .32, .05], [1, .12, .04]]); if (r() < .4) cl = { cover: .3, col: [.35, .3, .3] }; }
  if (kind === 'toxic') { s.craters = .1; s.atmoErode = 1; s.cracks = 80 + r() * 200; if (r() < .5) { s.liquid = 3; s.bias = -.05; s.pal.beach = s.pal.high; liquidCol = pick(r, [[.12, .16, .01], [.16, .1, .01], [.03, .13, .07]]); } at = atmo(pick(r, [[.75, .8, .3], [.9, .65, .25], [.4, .8, .45]]), 1.1 + r(), H, [1, .9, .5], .9); cl = { cover: .5 + r() * .2, col: pick(r, [[1, .95, .6], [.95, .85, .55], [.8, 1, .7]]) }; }
  return { surf: { ...s, ...o }, atmo: at, clouds: cl, temp, life, liquidCol };
}

const spinQ = (axis, a) => { const y = axis.clone().normalize(), t = Math.abs(y.x) < .9 ? V(1, 0, 0) : V(0, 0, 1), x = t.addScaledVector(y, -t.dot(y)).normalize(); return basisQ(x, y).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a)); };
const basisQ = (x, y) => { x = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))); };

function gasLook(r, ice) {
  const sets = ice ? [['#8fc7d8', '#c4e6ea', '#5a9cc0'], ['#3f62c8', '#7f9cf0', '#2c3f94'], ['#6fd0b8', '#c5f0e0', '#3d9484']]
    : [['#c9a27a', '#efe0c4', '#8c5a3c'], ['#a8543c', '#e8b48c', '#5c2a28'], ['#5a6ab0', '#c0c8ec', '#332f6c'], ['#c07f9c', '#f2d2d2', '#6c3a5c'], ['#a09a50', '#e8e4b4', '#5a5a2c'], ['#46807c', '#bfe0cf', '#1f4448']];
  const p = pick(r, sets).map(c);
  return { a: p[0], b: p[1], c: p[2], bands: ice ? 3 + r() * 4 : 7 + r() * 12, turb: ice ? .15 : .5 + r() * .7, storm: r(), seed: r() * 100 };
}
function ringLook(r, R) { const c1 = new THREE.Color().setHSL(r() * .15 + (r() < .2 ? .5 : 0), .15 + r() * .35, .6); return { r0: R * (1.25 + r() * .35), r1: R * (1.9 + r() * .9), seed: r() * 100, col: [c1.r, c1.g, c1.b], dens: .5 + r() * .5 }; }

function finish(b) {
  const dens = b.dens || (b.kind === 'gas' ? 1300 : b.kind === 'icegiant' ? 1500 : b.kind === 'ice' ? 2400 : 5200);
  b.g = b.g || 6.674e-11 * 4 / 3 * Math.PI * dens * b.R; b.q = b.q || new THREE.Quaternion(); b.solid = b.kind !== 'gas' && b.kind !== 'icegiant';
  return b;
}

export function genSystem(star) {
  let bodies;
  if (star.special === 'sol') bodies = solarSystem();
  else bodies = procSystem(star);
  bodies.forEach((b, i) => { b.id = star.id + '/' + i; b.i = i; finish(b); });
  return { star, bodies };
}
function procSystem(star) {
  const r = rng(star.seed ^ 0x5bd1e995), out = [], S = star.special;
  const pole = V((r() - .5) * .9, 1, (r() - .5) * .9).normalize(), u = V(1, 0, 0).addScaledVector(pole, -pole.x).normalize(), w = V().crossVectors(pole, u);
  const at = (d, a, inc = 0) => u.clone().multiplyScalar(Math.cos(a) * d).addScaledVector(w, Math.sin(a) * d).addScaledVector(pole, inc * d);
  const L = Math.max(star.L, star.cls === 'NS' || star.cls === 'BH' ? .02 : .0004);
  const teq = d => 278 * Math.pow(L, .25) / Math.sqrt(d / AU) * 1.08;
  const add = (kind, R, d, name, o = {}) => {
    const T = teq(d), a = o.ang ?? r() * 6.283, b = { name, kind, R, dist: d, pos: at(d, a, (r() - .5) * .03), temp: T, T };
    if (kind === 'gas' || kind === 'icegiant') { b.gas = gasLook(r, kind === 'icegiant'); if (r() < (kind === 'gas' ? .5 : .35) || o.ring) b.rings = ringLook(r, R); }
    else { Object.assign(b, makeSurface(r, kind, R, T, o.surf)); if (r() < .06) b.rings = ringLook(r, R); }
    b.q = spinQ(pole.clone().add(V((r() - .5) * .8, 0, (r() - .5) * .8)), r() * 6.283); out.push(b);
    const nm = o.moons ?? (b.gas ? 2 + (r() * 4 | 0) : r() < .45 ? 1 + (r() * 1.6 | 0) : 0);
    let md = (b.rings ? b.rings.r1 : R) * (1.5 + r() * .8) + R;
    for (let m = 0; m < nm; m++) {
      const mr = b.gas ? 3e5 + r() * r() * 3.5e6 : 2e5 + r() * Math.min(1.6e6, R * .35), tb = clamp(T, 40, 900);
      let mk = tb < 170 ? pick(r, ['ice', 'ice', 'rock']) : tb < 250 ? pick(r, ['rock', 'ice', 'desert']) : tb < 330 ? pick(r, ['rock', 'desert', 'temperate']) : tb < 700 ? pick(r, ['rock', 'desert', 'rock']) : 'lava';
      if (m === 0 && b.gas && r() < .3) mk = 'lava'; if (mk === 'temperate' && mr < 1.4e6) mk = 'rock';
      const ma = r() * 6.283, mb = { name: `${name} ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][m]}`, kind: mk, R: mr, parent: b, dist: md, T: tb, temp: tb, moon: true };
      Object.assign(mb, makeSurface(r, mk, mr, tb)); if (mr < 1.2e6) { mb.atmo = mk === 'lava' ? null : null; mb.clouds = null; }
      mb.pos = b.pos.clone().add(at(md, ma, (r() - .5) * .08)); mb.q = spinQ(pole, r() * 6.283); out.push(mb); md *= 1.45 + r() * .6;
    }
    return b;
  };
  if (S === 'trappist') {
    const P = [['b', .01154, 1.116, 'lava'], ['c', .0158, 1.097, 'desert'], ['d', .02227, .788, 'toxic'], ['e', .02925, .92, 'temperate'], ['f', .03849, 1.045, 'ocean'], ['g', .04683, 1.129, 'ice'], ['h', .06189, .755, 'ice']];
    P.forEach(([n, a, R, k], i) => add(k, R * REARTH, a * AU, 'TRAPPIST-1 ' + n, { moons: 0, ang: .4 + i * .42 })); return out;
  }
  if (S === 'sgra') { add('rock', 3.1e6, 6.2 * AU, 'Limiar', { moons: 0 }); add('ice', 4.2e6, 11 * AU, 'Vigília', { moons: 1 }); return out; }
  if (star.cls === 'BH' || star.cls === 'NS') { const n = 1 + (r() * 3 | 0); for (let i = 0; i < n; i++) add(pick(r, ['rock', 'ice', 'lava']), (.4 + r()) * REARTH, (.6 + i * .8 + r() * .5) * AU, `${star.name} ${ROM[i]}`, { moons: 0 }); return out; }
  if (S === 'alfa') {
    add('lava', 5.1e6, .21 * AU, 'Alfa Centauri b', { moons: 0 }); add('temperate', 6.7e6, 1.22 * AU, 'Nova Aurora', { moons: 1 }); aurora(out.find(b => b.name === 'Nova Aurora')); add('desert', 4.4e6, 1.9 * AU, 'Alfa Centauri d'); add('gas', 6.4e7, 4.2 * AU, 'Colosso', { ring: 1, moons: 4 }); return out;
  }
  let n = star.cls === 'WD' ? r() * 3 | 0 : 2 + (r() * 6.5 | 0), d = Math.max(star.R * 6 / AU, .045 * Math.pow(Math.max(L, .002), .42)) * (1 + r()); if (n < 1) n = 1;
  if (star.R > 200 * RSUN) n = Math.min(n, 4);
  for (let i = 0; i < n; i++) {
    const T = teq(d * AU); let k;
    if (T > 900) k = r() < .25 ? 'gas' : 'lava'; else if (T > 420) k = pick(r, ['rock', 'desert', 'toxic', 'lava', 'rock', 'gas']);
    else if (T > 315) k = pick(r, ['desert', 'toxic', 'rock', 'exotic', 'desert']); else if (T > 238) k = pick(r, ['temperate', 'temperate', 'ocean', 'exotic', 'desert', 'temperate']);
    else if (T > 165) k = pick(r, ['ice', 'desert', 'rock', 'gas', 'exotic']); else k = pick(r, ['gas', 'gas', 'icegiant', 'icegiant', 'ice']);
    const R = k === 'gas' ? (4 + r() * 8) * REARTH : k === 'icegiant' ? (2.8 + r() * 1.7) * REARTH : (.42 + r() * .95) * REARTH;
    add(k, R, d * AU, `${star.name} ${ROM[i]}`); d *= 1.45 + r() * .75;
  }

  if (S === 'orion') { const b = add('exotic', 5.8e6, 455 * AU, 'Berço', { moons: 1 }); b.special = 'berco'; }
  return out;
}

// ─── Sistema Solar real ──────────────────────────────────────────────
const EL = { // a, e, i, L, ϖ, Ω (J2000) + taxas por século
  mercury: [.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 149472.67411175], venus: [.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 58517.81538729],
  earth: [1.00000261, .01671123, 0, 100.46457166, 102.93768193, 0, 35999.37244981], mars: [1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499],
  jupiter: [5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775], saturn: [9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201],
  uranus: [19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503, 428.48202785], neptune: [30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 218.45945325],
  ceres: [2.7658, .078, 10.59, 95.99, 153.9, 80.3, 7830], pluto: [39.48211675, .2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684, 145.20780515],
};
export function solarSystem(date = new Date()) {
  const d = date / 864e5 + 2440587.5 - 2451545, cy = d / 36525, out = [];
  const pos = k => { const [a, e, i, L, w, O, n] = EL[k], M = ((L + n * cy - w) % 360) * D2R; let E = M; for (let q = 0; q < 8; q++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), o = (w - O) * D2R, I = i * D2R, W = O * D2R;
    const X = Math.cos(o) * x - Math.sin(o) * y, Y = Math.sin(o) * x + Math.cos(o) * y;
    return ecl2w(Math.cos(W) * X - Math.sin(W) * Y * Math.cos(I), Math.sin(W) * X + Math.cos(W) * Y * Math.cos(I), Y * Math.sin(I)).multiplyScalar(AU); };
  const north = ecl2w(0, 0, 1), GREY = { low: [.5, .5, .5], mid: [.5, .5, .5], high: [.5, .5, .5], rock: [.5, .5, .5] };
  const put = (key, name, kind, R, o) => { const b = { name, kind, R, pos: pos(key), temp: o.temp, key, ...o }; b.dist = b.pos.length(); b.q = spinQ(o.pole || north, o.spin ?? 1); out.push(b); return b; };
  const mr = rng(2026);
  const moon = (p, name, kind, R, a, ang, o = {}) => {
    const ax = o.pole || p.pole || north, t = basisQ(V(1, .2, .1), ax.clone().normalize()), rel = o.rel || V(Math.cos(ang), 0, Math.sin(ang)).applyQuaternion(t);
    const m = { name, kind, R, parent: p, dist: a, temp: o.temp ?? p.temp, moon: true, ...makeSurface(mr, kind, R, 100, o.surf), ...o }; if (o.surf && !o.surf.R) m.surf = { ...makeSurface(mr, kind, R, 100).surf, ...o.surf }; if (o.surf0) m.surf = o.surf0; if (m.surf?.tex) delete m.surf.sty; m.atmo = o.atmo || null; m.clouds = o.clouds || null; m.life = null;
    m.temp = o.temp ?? p.temp; m.pos = p.pos.clone().addScaledVector(rel, a); m.q = basisQ(rel.clone().negate(), ax.clone().normalize()); out.push(m); return m;
  };
  put('mercury', 'Mercúrio', 'rock', 2.4397e6, { temp: 440, g: 3.7, surf: { R: 2.4397e6, seed: 11, tex: 'mercury', amp: 1500, contF: 2, mount: .15, hills: .7, craters: .8, craterMax: 90e3, pal: GREY }, desc: 'O dia mais longo que o ano. Ferro nu, queimado de um lado e congelado do outro.' });
  put('venus', 'Vênus', 'toxic', 6.0518e6, { temp: 737, g: 8.87, surf: { R: 6.0518e6, seed: 12, tex: 'venus', amp: 2200, contF: 1.4, mount: .5, hills: 1, craters: .06, craterMax: 60e3, atmoErode: 1, pal: GREY }, atmo: atmo([.95, .72, .34], .8, 14000, [1, .82, .5], 1.1), clouds: { cover: 1, col: [1, .9, .68], tex: 'venus_clouds', alt: 48000, thick: 1.6 }, desc: 'Chove ácido sulfúrico que nunca chega ao chão. O irmão gêmeo da Terra, que deu errado.' });
  // Terra: polo real; rotação escolhida para amanhecer em Alcântara
  const epos = pos('earth'), epole = eq2w(0, 0, 1), sunD = epos.clone().negate().normalize(), eq = basisQ(sunD, epole).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -(-44.6 + 77) * D2R));
  const earth = put('earth', 'Terra', 'temperate', REARTH, { temp: 288, g: 9.81, surf: { R: REARTH, seed: 13, map: 'earth', tex: 'earth', sty: OLD ? 0 : 'terra', night: 'earth_night', liquid: 1, amp: 4000, pal: GREY, veg: 1, pads: [{ lat: -2.35, lon: -44.6, h: 110, r0: 700, r1: 4500 }] }, liquidCol: [.008, .05, .12], atmo: ATM.earth, clouds: { cover: .5, col: [1, 1, 1], tex: 'earth_clouds' }, life: true, desc: 'Tudo o que você conhece aconteceu aqui.' });
  earth.q = eq; earth.pole = epole;
  const T = d, Lm = (218.316 + 13.176396 * T) * D2R + 6.289 * D2R * Math.sin((134.963 + 13.064993 * T) * D2R), Bm = 5.128 * D2R * Math.sin((93.272 + 13.22935 * T) * D2R);
  moon(earth, 'Lua', 'rock', 1.7374e6, 3.844e8, 0, { key: 'moon', rel: ecl2w(Math.cos(Bm) * Math.cos(Lm), Math.cos(Bm) * Math.sin(Lm), Math.sin(Bm)), pole: north, temp: 250, g: 1.62, surf0: { R: 1.7374e6, seed: 14, map: 'moon', tex: 'moon', detail: 160, amp: 4000, craters: .75, craterMax: 22e3, pal: GREY }, desc: 'Doze pessoas caminharam aqui. As pegadas ainda estão lá.' });
  const mars = put('mars', 'Marte', 'desert', 3.3895e6, { temp: 210, g: 3.72, pole: radec(317.68, 52.89), surf: { R: 3.3895e6, seed: 15, map: 'mars', tex: 'mars', detail: 420, amp: 6000, craters: .35, craterMax: 20e3, atmoErode: 1, pal: GREY }, atmo: ATM.mars, clouds: { cover: .12, col: [1, .95, .92] }, desc: 'O próximo passo. O pôr do sol aqui é azul.' });
  moon(mars, 'Fobos', 'rock', 11267, 9.376e6, 1.2, { temp: 233, surf: { amp: 900, craters: .9, craterMax: 9000, hills: .4, mount: 0, R: 11267 } });
  moon(mars, 'Deimos', 'rock', 6200, 2.346e7, 4.1, { temp: 233, surf: { amp: 500, craters: .7, craterMax: 4000, hills: .3, mount: 0, R: 6200 } });
  put('ceres', 'Ceres', 'rock', 4.73e5, { temp: 168, g: .28, surf: { ...makeSurface(mr, 'rock', 4.73e5, 160).surf, amp: 2000 }, desc: 'O maior morador do cinturão de asteroides.' });
  const ju = put('jupiter', 'Júpiter', 'gas', 6.9911e7, { temp: 165, g: 24.8, pole: radec(268.06, 64.5), gas: { tex: 'jupiter', seed: 3, turb: 1 }, desc: 'Uma tempestade maior que a Terra gira aqui há séculos.' });
  moon(ju, 'Io', 'lava', 1.8216e6, 4.217e8, .7, { temp: 130, liquidCol: [1, .28, .03], surf: { pal: { low: c('#8a7a30'), mid: c('#c9b45a'), high: c('#e8dfae'), rock: c('#6a4a20'), stain: c('#b4552a') }, liquid: 2, bias: .3, craters: 0 }, desc: 'O corpo mais vulcânico do Sistema Solar.' });
  moon(ju, 'Europa', 'ice', 1.5608e6, 6.709e8, 2.6, { key: 'europa', temp: 102, surf: { pal: { low: c('#c8bfae'), mid: c('#e2ddd2'), high: c('#f2f0ea'), rock: c('#8a5a40') }, craters: .03, cracks: 260, mount: .08, hills: .5, amp: 900 }, desc: 'Sob o gelo, um oceano com o dobro da água da Terra.' });
  moon(ju, 'Ganimedes', 'ice', 2.6341e6, 1.0704e9, 4.4, { temp: 110, surf: { pal: { low: c('#6e6558'), mid: c('#948a7c'), high: c('#c4beb4'), rock: c('#554d44') }, craters: .4, cracks: 160 }, desc: 'A maior lua do Sistema Solar. Maior que Mercúrio.' });
  moon(ju, 'Calisto', 'rock', 2.4103e6, 1.8827e9, 5.6, { temp: 134, surf: { pal: { low: c('#4a443c'), mid: c('#655c50'), high: c('#a89e90'), rock: c('#3a352f') }, craters: .95 }, desc: 'A superfície mais craterada que conhecemos.' });
  const sa = put('saturn', 'Saturno', 'gas', 5.8232e7, { temp: 134, g: 10.44, pole: radec(40.59, 83.54), gas: { tex: 'saturn', seed: 5, turb: .3 }, rings: { r0: 7.45e7, r1: 1.4022e8, tex: 'saturn_ring', col: [1, .93, .82], dens: 1, seed: 1 }, desc: 'Os anéis têm 280 mil quilômetros de largura e, em média, dez metros de espessura.' });
  moon(sa, 'Encélado', 'ice', 2.521e5, 2.38e8, 1.9, { temp: 75, surf: { pal: { low: c('#dfe8ee'), mid: c('#f0f5f8'), high: c('#ffffff'), rock: c('#a8c4d4') }, amp: 700, cracks: 200, craters: .2 }, desc: 'Gêiseres lançam oceano no espaço.' });
  moon(sa, 'Reia', 'ice', 7.638e5, 5.27e8, 3.4, { temp: 73, surf: { craters: .8 } });
  moon(sa, 'Titã', 'toxic', 2.5747e6, 1.2219e9, 5.1, { temp: 94, atmo: atmo([.9, .55, .2], .42, 21000, [1, .72, .36], .8), clouds: { cover: .55, col: [1, .75, .42] }, liquidCol: [.05, .025, .008], surf: { liquid: 3, bias: .1, amp: 900, dunes: 90, craters: .03, pal: { low: c('#6a4522'), mid: c('#8c6032'), high: c('#b48a54'), rock: c('#3d2817'), beach: c('#5a3a1e') } }, desc: 'Rios e mares de metano sob um céu laranja.' });
  moon(sa, 'Jápeto', 'ice', 7.345e5, 3.5613e9, .3, { temp: 110, surf: { craters: .7, pal: { low: c('#3a2f26'), mid: c('#8c8478'), high: c('#e8e6e0'), rock: c('#2a221c') } }, desc: 'Metade negra, metade branca.' });
  const ur = put('uranus', 'Urano', 'icegiant', 2.5362e7, { temp: 76, g: 8.69, pole: radec(257.31, -15.18), gas: { tex: 'uranus', seed: 7, turb: .1 }, rings: { r0: 4.1e7, r1: 5.12e7, seed: 40, col: [.5, .52, .56], dens: .22 }, desc: 'O planeta que gira deitado.' });
  moon(ur, 'Miranda', 'ice', 2.358e5, 1.299e8, 2.2, { temp: 60, surf: { amp: 5200, cracks: 900, craters: .4, canyon: 5000 }, desc: 'Penhascos de vinte quilômetros de altura.' });
  moon(ur, 'Titânia', 'ice', 7.884e5, 4.363e8, 4.9, { temp: 70 });
  const ne = put('neptune', 'Netuno', 'icegiant', 2.4622e7, { temp: 72, g: 11.15, pole: radec(299.4, 42.95), gas: { tex: 'neptune', seed: 9, turb: .2 }, desc: 'Ventos supersônicos no escuro. Visitado uma única vez.' });
  moon(ne, 'Tritão', 'ice', 1.3534e6, 3.5476e8, .9, { temp: 38, surf: { pal: { low: c('#c9b0a8'), mid: c('#e4d8d0'), high: c('#f6f0ec'), rock: c('#8a7a7c'), stain: c('#b08a84') }, craters: .08, cracks: 180 }, desc: 'Uma lua roubada, que orbita ao contrário.' });
  const pl = put('pluto', 'Plutão', 'ice', 1.1883e6, { temp: 44, g: .62, surf: { ...makeSurface(mr, 'ice', 1.1883e6, 44).surf, craters: .25, pal: { low: c('#6a4a38'), mid: c('#c4a68a'), high: c('#efe6da'), rock: c('#4a342a'), stain: c('#7a4a34') } }, desc: 'Continua valendo.' });
  moon(pl, 'Caronte', 'rock', 6.06e5, 1.9591e7, 2, { temp: 53, surf: { craters: .4, canyon: 3000 } });
  return out;
}
export const VOYAGER = radec(258, 12.2, 170 * AU); // Voyager 1, ~170 UA na direção de Ofiúco
