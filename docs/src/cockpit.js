// Cabine da Andorinha: painel, telas e comandos. Tudo aqui lê o estado real do voo.
// Coordenadas em metros, com origem 7 cm abaixo dos olhos: x para a direita, y para cima, -z para a frente.
import { shipAlarms } from './alerts.js';
import * as THREE from 'three';
import { T, merge, CAN } from './models.js';
import { mergeGeometries } from 'three/utils/BufferGeometryUtils.js';
import { N3, VZ } from './glsl.js';
import { KIND, AU, C, SPECIAL } from './galaxy.js';
import { clamp, lerp, sstep, rng } from './noise.js';
import { drawLeft, drawNav, drawShip, drawGlass, GLASS } from './screens.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), damp = (k, dt) => 1 - Math.exp(-k * dt);
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const FONT = '"Encode Sans Expanded",sans-serif';
export const EYE = .07, EZ = .09; // olhos: altura e recuo

// ─── formas ────────────────────────────────────────────────────────────
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
function rshape(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; r = Math.min(r, x * .99, y * .99); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5); return s; }
// bloco de cantos arredondados, centrado, com profundidade em z
function rb(w, h, d, r = .01, seg = 3) { const b = Math.min(r * .6, d * .45, w * .3, h * .3), g = new THREE.ExtrudeGeometry(rshape(w - 2 * b, h - 2 * b, r), { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 5 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
// moldura retangular vazada
function ring(w, h, t, d, r = .012) { const s = rshape(w + 2 * t, h + 2 * t, r), o = rshape(w, h, r * .5); s.holes.push(new THREE.Path(o.getPoints(5).reverse())); const b = Math.min(t, d) * .3, g = new THREE.ExtrudeGeometry(s, { depth: d - b, bevelEnabled: true, bevelThickness: b, bevelSize: b * .6, bevelSegments: 2, curveSegments: 5 }); return g; }
const tube = (pts, r, n = 40, m = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, m);
// superfície varrida: caminho [x,z] visto de cima, perfil [distância rumo ao piloto, y]
function sweep(path, prof, n = 72) {
  const c = new THREE.CatmullRomCurve3(path.map(p => V(p[0], 0, p[1]))), pc = new THREE.CatmullRomCurve3(prof.map(p => V(p[0], p[1], 0)), false, 'catmullrom', .35), m = prof.length * 5, P = [], U = [], I = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), nx = -d.z, nz = d.x; for (let j = 0; j <= m; j++) { const q = pc.getPoint(j / m); P.push(p.x + nx * q.x, q.y, p.z + nz * q.x); U.push(t * 6, j / m); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// base de um painel: u para a direita, v para cima, n para o piloto
const frame = (p, yaw, tilt) => new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX(-tilt)).setPosition(...p);
const on = (M, g, u, v, n = 0, r = [0, 0, 0]) => { g = T(g, [u, v, n], r); g.applyMatrix4(M); return g; };

// Três telas em volta do piloto, cada uma de frente para os olhos.
const face = (d, yaw, pit) => frame([-d * Math.cos(pit) * Math.sin(yaw), EYE - d * Math.sin(pit), EZ - d * Math.cos(pit) * Math.cos(yaw)], yaw, pit);
const PAN = {
  C: { m: face(.84, 0, .4), w: .57, h: .392 },
  L: { m: face(.84, .625, .305), w: .48, h: .365 },
  R: { m: face(.84, -.625, .305), w: .48, h: .365 },
  P: { m: frame([0, -.585, -.375], 0, .98), w: .5, h: .3 },
  E: { m: frame([-.76, -.54, -.12], 0, PI / 2 - .1), w: .42, h: .86 },
  D: { m: frame([.76, -.54, -.12], 0, PI / 2 - .1), w: .42, h: .86 },
  A: { m: face(.95, 1.13, .56), w: .35, h: .19 }, // teclados dos consoles, virados para o piloto
  B: { m: face(.95, -1.13, .56), w: .35, h: .19 },
  O: { m: frame([0, .625, -.26], 0, -1.4), w: .66, h: .4 },
};
// perfil da cúpula vista de dentro, em coordenadas da cabine
const cz = CAN.map(c => ({ ...c, z: c.z + 3.9, y: c.y - .95 }));
function can(z) { let i = 0; while (i < cz.length - 2 && cz[i + 1].z < z) i++; const t = clamp((z - cz[i].z) / (cz[i + 1].z - cz[i].z), 0, 1), g = q => cz[clamp(q, 0, cz.length - 1)], o = {}; for (const k of ['w', 'h', 'y', 'n']) { const a = g(i - 1)[k], b = g(i)[k], c = g(i + 1)[k], d = g(i + 2)[k]; o[k] = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); } return o; }
const cpt = (z, a, k = .955) => { const c = can(z), x = Math.cos(a), y = Math.sin(a), e = 2 / c.n; return [Math.sign(x) * Math.abs(x) ** e * c.w * k, c.y + Math.sign(y) * Math.abs(y) ** e * c.h * k, z]; };
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), DG = PI / 180;
// superfície a partir de uma grade de pontos
function skin(rows) { const m = rows[0].length, P = [], U = [], I = []; rows.forEach((r, i) => r.forEach((p, j) => { P.push(...p); U.push(j / m * 3, i / rows.length * 3); })); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }

// ─── comandos ──────────────────────────────────────────────────────────
const AMB = [1, .55, .16], GRN = [.25, 1, .5], CYA = [.35, .8, 1], RED = [1, .16, .08], WHI = [1, .9, .75];
const nearSolid = g => g.nb?.solid && g.alt < 4000 && !g.water;
function nextTarget(g) { // percorre o sinal da história e os corpos mais próximos
  const L = [...g.sites.filter(s => s.type === 'mono' && s.stage === g.stage).map(s => ({ site: s })), ...g.bodies().filter(b => !b.isStar || g.star.cls === 'BH').sort((a, b) => a.sd - b.sd).slice(0, 10).map(b => ({ b }))]; if (!L.length) return;
  const i = L.findIndex(t => g.target && (t.b ? t.b === g.target.b : t.site === g.target.site)); g.target = L[(i + 1) % L.length]; g.auto = false; g.hooks.toast?.('Alvo', g.targetInfo().name);
}
// destinos rápidos: escolhe o alvo certo com um toque
function goTo(g, k) {
  const say = (a, b) => g.hooks.toast?.(a, b), dist = b => g.rel(b).length(), L = g.sys.bodies.filter(b => !b.point && b !== g.nb).sort((a, b) => dist(a) - dist(b)); let t = null;
  if (k === 'sinal') { const s = g.sites.find(s => s.type === 'mono' && s.stage === g.stage); if (!s) return say('Nenhum sinal neste sistema', 'Siga a missão no canto da tela.'); t = { site: s }; }
  if (k === 'vida') { const b = L.find(b => b.life && b.solid); if (!b) return say(g.nb?.life && g.nb.solid ? 'Você já está no mundo vivo daqui' : 'Nenhum outro mundo vivo aqui', 'No mapa, o filtro "Com vida" mostra onde procurar.'); t = { b }; }
  if (k === 'chao') { const b = L.find(b => b.solid); if (!b) return say('Nenhum outro mundo com chão aqui'); t = { b }; }
  if (k === 'estrela') t = { b: g.sb };
  if (k === 'casa') { const b = g.sys.bodies.find(b => b.key === 'earth'); t = b ? { b } : { star: SPECIAL.sol }; }
  if (k === 'nada') { g.target = null; g.auto = false; return say('Alvo limpo'); }
  g.target = t; g.auto = false; g.snd.fx('ok'); const T = g.targetInfo(); say('Alvo: ' + T.name, T.star ? 'Aperte SALTO para ir.' : 'Aperte AUTO para ir.');
}
const tgt = (g, f) => { const t = g.target; return t && f(t) ? 1 : 0; };
// ajustes do jogo que também moram na cabine
const setg = (g, k, L) => { const s = g.set, i = L.findIndex(v => v > s[k] + .01); s[k] = L[Math.max(0, i)]; localStorage.vast_cfg = JSON.stringify(s); g.snd.setVol(s.vol, s.mus); };
// p: painel; u,v: posição; txt/key: o que está escrito na tecla; lit: 0 apagada, 1 acesa, 2 piscando
const B = [];
const row = (p, v, u0, du, w, h, list) => list.forEach(([txt, key, name, fn, lit, col = AMB], i) => B.push({ p, u: u0 + i * du, v, w, h, txt, key, name, fn, lit: lit || (() => 0), col }));
row('C', -.166, -.2275, .091, .085, .044, [
  ['AUTO', 'G', 'Piloto automático até o alvo', g => g.toggleAuto(), g => g.auto ? 1 : 0, GRN], ['ALVO', 'T', 'Próximo alvo', nextTarget, g => g.target ? 1 : 0, CYA],
  ['SALTO', 'J', 'Salto de dobra', g => g.tryJump(), g => g.jump ? 2 : g.target?.star && g.range ? 1 : 0, CYA], ['POUSO', 'L', 'Pouso automático (abaixo de 4 km)', g => g.tryLand(), g => g.mode === 'land' ? 2 : g.mode === 'landed' ? 1 : g.mode === 'fly' && nearSolid(g) ? 1 : 0, GRN],
  ['PARAR', 'X', 'Zerar o acelerador', g => { g.thr = 0; g.cancelAuto(); }, g => Math.abs(g.thr) < .01 ? 1 : 0], ['GALÁXIA', 'M', 'Mapa da galáxia', (g, u) => u.map.toggle(null)]]);
row('C', .1735, -.2275, .091, .085, .028, [...[['AUTO', 'Tela do meio: escolha automática', 0], ['SISTEMA', 'Tela do meio: sistema inteiro', 1], ['LOCAL', 'Tela do meio: arredores', 2], ['RELEVO', 'Tela do meio: radar de relevo', 3]].map(r => [r[0], '', r[1], (g, u, c) => { c.nav = r[2]; c.zoom = 0; }, (g, c) => c.nav === r[2] ? 1 : 0, GRN]),
  ['ZOOM +', '', 'Aproximar o mapa', (g, u, c) => { c.zoom = Math.min(6, c.zoom + 1); }], ['ZOOM −', '', 'Afastar o mapa', (g, u, c) => { c.zoom = Math.max(-6, c.zoom - 1); }]]);
const tab = (p, f, L) => row(p, .158, -.168, .112, .106, .032, L.map(([t, n], i) => [t, '', n, (g, u, c) => { c[f] = i; }, (g, c) => c[f] === i ? 1 : p === 'R' && i === 3 && c.alarms.some(a => a[1] > 1) ? 2 : 0, p === 'R' && i === 3 ? RED : CYA]));
tab('L', 'pageL', [['VOO', 'Tela: voo'], ['ALVO', 'Tela: ficha do alvo'], ['MISSÃO', 'Tela: o que fazer agora'], ['CARGA', 'Tela: materiais a bordo']]);
tab('R', 'page', [['VIDA', 'Tela: suporte de vida'], ['MOTOR', 'Tela: reator e motores'], ['CASCO', 'Tela: casco e ambiente'], ['AVISOS', 'Tela: avisos']]);
row('P', -.028, -.192, .096, .09, .044, [
  ['NIVELAR', '', 'Nivelar a nave com o horizonte', g => g.maneuver('nivel'), g => g.turn ? 2 : 0, GRN], ['MIRAR', '', 'Virar o bico para o alvo', g => g.maneuver('alvo'), g => g.target ? 1 : 0, CYA], ['GIRAR', '', 'Meia-volta', g => g.maneuver('volta')],
  ['FAROL', 'N', 'Farol', g => { g.lampOn = !g.lampOn; }, g => g.lampOn ? 1 : 0, WHI], ['FORA', 'V', 'Câmera externa', g => { g.setLean(false); g.cock = false; g.startBlend(.5); }]]);
row('P', -.09, -.192, .096, .09, .044, [...[25, 50, 75, 100].map(n => [n + '%', '', `Acelerador em ${n}%`, g => { if (g.mode !== 'fly') return g.hooks.toast?.('Só em voo'); g.cancelAuto(); g.thr = n / 100; }, g => Math.abs(g.thr - n / 100) < .02 ? 1 : 0]), ['CALAR', 'K', 'Calar a sirene', (g, u, c) => { c.mute = true; }, (g, c) => c.alarms.some(a => a[1] > 1) && !c.mute ? 2 : 0, RED]]);
const grid = (p, L) => L.forEach(([txt, key, name, fn, lit, col = AMB], i) => B.push({ p, u: (i % 3 - 1) * .112, v: .026 - (i / 3 | 0) * .066, w: .106, h: .056, txt, key, name, fn, lit: lit || (() => 0), col }));
grid('A', [['SINAL', '', 'Alvo: sinal da missão', g => goTo(g, 'sinal'), g => tgt(g, t => t.site?.type === 'mono')], ['VIDA', '', 'Alvo: mundo com vida mais perto', g => goTo(g, 'vida'), g => tgt(g, t => t.b?.life && t.b.solid), GRN], ['CHÃO', '', 'Alvo: mundo mais perto para pousar', g => goTo(g, 'chao'), g => tgt(g, t => t.b?.solid), GRN],
  ['ESTRELA', '', 'Alvo: estrela deste sistema', g => goTo(g, 'estrela'), g => tgt(g, t => t.b?.isStar), WHI], ['CASA', '', 'Alvo: a Terra', g => goTo(g, 'casa'), g => tgt(g, t => t.b?.key === 'earth'), CYA], ['LIMPAR', '', 'Tirar o alvo', g => goTo(g, 'nada')]]);
grid('B', [['MOCHILA', 'I', 'Abrir a mochila', (g, u) => u.bag.start('moc')], ['OFICINA', '', 'Melhorar e pintar a nave', (g, u) => u.bag.start('nav')], ['DIÁRIO', 'B', 'Diário de bordo', (g, u) => u.map.toggle('dia')], ['LISTA', 'Tab', 'Mundos deste sistema', (g, u) => u.map.toggle('sis')], ['FOTO', 'P', 'Tirar uma foto', (g, u) => u.photo()],
  ['SAIR', 'F', 'Sair da nave (pousada)', g => g.mode === 'landed' ? g.exitShip() : g.hooks.toast?.('Pouse antes de sair', 'Abaixo de 4 km, aperte POUSO.'), g => g.mode === 'landed' ? 1 : 0, GRN]]);
// luzes de aviso, embaixo das telas laterais
[['ALERTA', (g, c) => c.alarms.some(a => a[1] > 1) ? 2 : 0, RED], ['PRESSÃO', (g, c) => c.press < 80 ? 2 : 0, RED], ['CALOR', (g, c) => c.hull > 420 ? 2 : c.hull > 180 ? 1 : 0, RED], ['SOLO', (g, c) => c.prox ? 2 : 0, AMB], ['AR LÁ FORA', (g, c) => c.ext > .5 ? 1 : 0, CYA], ['VIDA', g => g.nb?.life && g.nb.solid && g.alt < g.nb.R * 3 ? 1 : 0, GRN], ['SINAL', g => g.sites.some(s => s.type === 'mono' && s.stage === g.stage) ? 1 : 0, AMB], ['DOBRA', g => g.jump || g.warp > 0 ? 2 : g.range ? 1 : 0, CYA]]
  .forEach(([txt, lit, col], i) => B.push({ p: i < 4 ? 'L' : 'R', u: -.168 + i % 4 * .112, v: -.163, w: .106, h: .021, txt, key: '', lit, col, lamp: true }));
// teto: chaves [letreiro, nome, campo] e botões giratórios
const SW = [['PRESSÃO', 'Pressurização da cabine', 'press'], ['OXIGÊNIO', 'Fluxo de oxigênio', 'ox'], ['FILTRO CO₂', 'Filtro de gás carbônico', 'co2'], ['AQUECER', 'Aquecimento da cabine', 'heat'], ['CABINE', 'Luz da cabine', 'dome'], ['PAINEL', 'Luz do painel', 'back'], ['VISOR', 'Visor de vidro', 'glass'], ['FAROL', 'Farol', 'lamp']]
  .map(([txt, name, k], i) => ({ p: 'O', u: -.225 + (i % 4) * .15, v: i < 4 ? .085 : -.025, txt, name, k, sw: true }));
const Q4 = [0, .25, .5, .75, 1], pc = v => Math.round(v * 100) + '%', TOM = [['branca', [1, .82, .6]], ['âmbar', [1, .5, .16]], ['vermelha', [1, .12, .06]], ['azul', [.3, .6, 1]]];
const KN = [['MÚSICA', 'Música', g => pc(g.set.mus), g => setg(g, 'mus', Q4), g => g.set.mus], ['VOLUME', 'Volume geral', g => pc(g.set.vol), g => setg(g, 'vol', Q4), g => g.set.vol], ['TELAS', 'Brilho das telas', (g, c) => ['alto', 'médio', 'baixo'][c.dim], (g, u, c) => { c.dim = (c.dim + 1) % 3; }, (g, c) => 1 - c.dim / 2], ['COR DA LUZ', 'Luz da cabine', (g, c) => TOM[c.tom][0], (g, u, c) => { c.tom = (c.tom + 1) % 4; c.sw.dome = 1; }, (g, c) => c.tom / 3]]
  .map(([txt, name, val, fn, k], i) => ({ p: 'O', u: -.225 + i * .15, v: -.146, txt, name, val, fn, k01: k, knob: true, a: 0 }));
const GAU = [['PRESSÃO', 'kPa', 0, 120, 20, c => c.press, [0, 80]], ['FORÇA G', 'g', 0, 6, 1, c => c.gf, [4.5, 6]], ['REATOR', '%', 0, 120, 20, c => c.react * 100, [100, 120]], ['CASCO', '×100 °C', -2, 14, 2, c => c.hull / 100, [8, 14]]]
  .map(([t, un, a, b, st, val, red], i) => ({ t, un, a, b, st, val, red, u: -.18 + i * .12, v: .076 })), GS = .86;
const A0 = PI * 1.25, AR = -PI * 1.5; // varredura dos ponteiros

// ─── camada nítida: telas, visor e letreiros ───────────────────────────
// É pintada por cima da imagem pronta, sempre na resolução da janela: não borra, não treme e não depende da qualidade gráfica.
const OU = { uDep: { value: null }, uFC: { value: 1 }, uNear: { value: .12 }, uRes: { value: new THREE.Vector2(1, 1) } };
function crisp(u, { vp = '', vm = '', fp = '', fm, op = false } = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...OU, ...u }, transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: op ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor, blendSrcAlpha: op ? THREE.OneFactor : THREE.ZeroFactor, blendDstAlpha: op ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
    vertexShader: `varying vec2 vU; varying float vZ; ${vp}\nvoid main(){ vec3 p=position; vU=uv; ${vm} vec4 q=modelViewMatrix*vec4(p,1.); vZ=-q.z; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `precision highp float; uniform highp sampler2D uDep; uniform vec2 uRes; varying vec2 vU; varying float vZ;\n${VZ}\n${fp}
void main(){ vec2 s=gl_FragCoord.xy/uRes, e=.6/vec2(textureSize(uDep,0)); float lim=vZ*.985-.012, k=0.; for(int i=0;i<4;i++) k+=step(lim,vz(textureLod(uDep,s+e*vec2(i<2?-1.:1.,(i&1)==0?-1.:1.),0.).r))*.25; vec4 c=vec4(0.,0.,0.,1.); ${fm} gl_FragColor=c*k; }` });
}

// ─── iluminação própria da cabine ──────────────────────────────────────
const LU = { uCabM: { value: new THREE.Matrix4() }, uScr: { value: new THREE.Color() }, uDome: { value: 0 }, uDomC: { value: new THREE.Color(1, .82, .6) }, uOut: { value: new THREE.Color() }, uN3: { value: null } };
function lit(m, { grain = .1, wear = .12, vp = '', vm = '', fp = '', fm = '', u = {} } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, LU, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform mat4 uCabM; varying vec3 vCp,vCn;\n${vp}`).replace('#include <project_vertex>', `${vm}\n{ vec4 q=vec4(transformed,1.); vec3 m=objectNormal;\n#ifdef USE_INSTANCING\n q=instanceMatrix*q; m=mat3(instanceMatrix)*m;\n#endif\n mat4 W=uCabM*modelMatrix; vCp=(W*q).xyz; vCn=mat3(W)*m; }\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uScr,uOut; uniform float uDome; uniform vec3 uDomC; varying vec3 vCp,vCn;\n${N3}\n${fp}
vec3 cabL(vec3 n,vec3 p,vec3 c,float k){ vec3 d=p-vCp; float q=dot(d,d); return c*(max(dot(n,d)*inversesqrt(q+1e-4),0.)*.85+.15)/(1.+q*k); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ vec4 w=n3(vCp*1.7); roughnessFactor=clamp(roughnessFactor*(1.+w.x*${(wear * 1.6).toFixed(3)}),.05,1.); diffuseColor.rgb*=(1.+w.y*${wear.toFixed(3)})*mix(.42,1.,smoothstep(-1.15,-.35,vCp.y)); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+n3(vCp*26.).xyz*${grain.toFixed(3)});`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fm}\n{ vec3 n=normalize(vCn)*(gl_FrontFacing?1.:-1.); vec3 L=cabL(n,vec3(0.,-.22,-.62),uScr,3.2)+cabL(n,vec3(-.62,-.2,-.55),uScr*.6,5.)+cabL(n,vec3(.62,-.2,-.55),uScr*.6,5.);
 L+=(cabL(n,vec3(-.3,.72,.3),uDomC,1.3)+cabL(n,vec3(.3,.72,.3),uDomC,1.3))*uDome; L+=cabL(n,vec3(0.,-1.,-.45),vec3(1.,.42,.12),14.)*.16+cabL(n,vec3(0.,.5,-1.5),uOut,.6); totalEmissiveRadiance+=diffuseColor.rgb*L; }`);
  };
  m.customProgramCacheKey = () => 'cab' + grain + wear + vm.length + fm.length; return m;
}
const std = (color, roughness, metalness, o, l) => lit(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), l);

export class Cockpit {
  constructor(n3) {
    LU.uN3.value = n3; const G = this.group = new THREE.Group();
    this.sw = { press: 1, ox: 1, co2: 1, heat: 1, dome: 0, back: 1, glass: 1, lamp: 0 }; this.page = 0; this.pageL = 0; this.tom = 0; this.nav = 0; this.zoom = 0; this.dim = 0; this.hud = new THREE.Group(); G.add(this.hud); this.mute = false; this.hover = null; this.first = true;
    this.press = 101.3; this.o2 = 20.9; this.co2 = .04; this.temp = 21.5; this.hull = -60; this.ext = 0; this.extT = -270; this.react = .2; this.gf = 0; this.rt = 640; this.eL = this.eR = 300; this.vs = 0; this.alarms = []; this.prox = false; this.pow = 0; this.beepT = 0; this.hist = [];
    this.M = {
      soft: std('#24272b', .93, 0, {}, { grain: .22, wear: .2 }), body: std('#3d4249', .6, .25, {}, { grain: .07 }), shell: std('#b9b5aa', .6, .05, {}, { grain: .05, wear: .07 }), alu: std('#8f959c', .34, .9, {}, { grain: .05 }), blk: std('#16181b', .42, .2, {}, { grain: .04 }),
      org: std('#d4581a', .5, .1, {}, { grain: .06 }), pele: std('#e9e6df', .5, .2, { side: THREE.DoubleSide }, { grain: .03, wear: .1 }), forro: std('#a9a59b', .75, .05, { side: THREE.DoubleSide }, { grain: .08, wear: .1 }), vinco: std('#24272b', .93, 0, { side: THREE.DoubleSide }, { grain: .2, wear: .2 }), hide: std('#3a322d', .7, 0, { side: THREE.DoubleSide }, { grain: .3, wear: .25 }),
    };
    this.build(); this.controls(); this.faces(); this.displays();
    G.traverse(o => { if (o.isMesh && !o.userData.ns) { o.receiveShadow = true; o.castShadow = o.castShadow !== false && !o.userData.nc && o !== this.caps; } });
  }
  link(u) { OU.uDep = u.uDep; OU.uFC = u.uFC; OU.uNear = u.uNear; this.hud.traverse(o => { if (o.material?.uniforms?.uDep) Object.assign(o.material.uniforms, OU); }); }
  top(g, m, ord = 10) { const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.layers.set(1); e.renderOrder = ord; e.userData.ns = 1; this.hud.add(e); return e; }
  add(g, m, ns) { const e = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m); e.frustumCulled = false; if (ns) e.userData.ns = 1; this.group.add(e); return e; }
  build() { // estrutura: tudo nasce do perfil da cúpula, então a cabine afina para a frente como o casco
    const p = { soft: [], body: [], shell: [], alu: [], blk: [], org: [], hide: [] }, both = f => { f(1); f(-1); }, rib = (a, z0, z1, n = 14, k = .955) => span(z0, z1, n).map(z => cpt(z, a * DG, k)), arch = (z, a0, a1, n = 26, k = .955) => span(a0, a1, n).map(a => cpt(z, a * DG, k));
    // janelas: dois arcos, trilhos do teto e o para-brisa em V, que desce até o bico
    for (const [z, r] of [[-.7, .027], [.2, .026]]) { p.shell.push(tube(arch(z, 0, 180), r, 90, 12)); p.blk.push(tube(arch(z - .012, 0, 180, 26, .975), r + .004, 90, 10)); }
    both(s => { const A = a => s > 0 ? a : 180 - a; p.shell.push(tube(rib(A(44), -.7, -2.45), .017, 60, 10)); p.blk.push(tube(rib(A(44), -.7, -2.45, 14, .97), .02, 60, 8)); p.shell.push(tube(rib(A(66), -.7, .92), .022, 40, 10)); p.shell.push(tube(rib(A(1), -2.5, .92, 26, .965), .034, 90, 12)); });
    // capa do painel: da borda junto das telas até o bico, acompanhando o contorno da nave
    { const at = (P, u, v, n = 0) => V(u, v, n).applyMatrix4(PAN[P].m), hv = .2, lip = [at('L', -.262, hv - .012), at('L', -.12, hv), at('L', .12, hv), at('L', .235, hv - .002).lerp(at('C', -.285, .214), .5), at('C', -.14, .212), at('C', .14, .212), at('R', -.235, hv - .002).lerp(at('C', .285, .214), .5), at('R', -.12, hv), at('R', .12, hv), at('R', .262, hv - .012)], cv = new THREE.CatmullRomCurve3(lip, false, 'centripetal'), N = 84;
      const rows = span(0, 1, N).map(t => { const q = cv.getPointAt(t), s = t * 2 - 1, sg = Math.sign(s) || 1, z = -.42 - 2.1 * (1 - Math.abs(s) ** .8), w = cpt(clamp(z, -2.5, .9), s < 0 ? PI : 0, .95), T = V(lerp(w[0] * (Math.abs(s) < .02 ? 0 : 1), 0, 0), w[1] + .02, z), d = q.clone().sub(V(0, EYE, EZ)).setY(0).normalize(), o = (f, y) => [q.x + d.x * f, q.y + y, q.z + d.z * f], mid = k => { const m = q.clone().addScaledVector(d, .06).lerp(T, k); m.y = lerp(q.y + .008, T.y, k ** 1.25); return m.toArray(); }; return [o(.05, -.05), o(.012, -.02), o(-.012, -.012), o(-.02, 0), o(-.012, .011), o(.02, .014), mid(0), mid(.12), mid(.3), mid(.55), mid(.8), T.toArray()]; });
      const h = this.add(skin(rows), this.M.vinco); h.castShadow = true; p.org.push(tube(span(0, 1, 40).map(t => { const q = cv.getPointAt(t), d = q.clone().sub(V(0, EYE, EZ)).setY(0).normalize(); return [q.x - d.x * .021, q.y + .001, q.z - d.z * .021]; }), .0032, 120, 8)); }
    // o bico da nave, visto pelo para-brisa, na cor da pintura
    { const nose = span(0, 1, 26).map(t => { const z = -2.2 - 3.5 * t, w = .62 * (1 - t) ** .72 + .012, y = lerp(-.2, -.42, t ** 1.1); return span(0, 180, 20).map(a => [Math.cos(a * DG) * w, y - .3 * (1 - t) ** .6 + Math.sin(a * DG) ** .9 * .3 * (1 - t) ** .6, z]); }); this.nose = this.add(skin(nose), this.M.pele); this.nose.userData.nc = 1; this.tip = this.add([T(new THREE.ConeGeometry(.05, .5, 20), [0, -.43, -5.75], [-PI / 2, 0, 0]), T(rb(.05, .012, 1.5, .004), [0, -.243, -3.3], [-.07, 0, 0])], this.M.org); this.tip.userData.nc = 1; }
    // paredes: descem do contorno da cúpula e fecham para dentro no piso
    both(s => { const a = s > 0 ? 0 : PI, W = span(-1.5, .92, 22).map(z => { const c = cpt(z, a, .965), k = [[1, 0], [1.012, -.12], [1.0, -.32], [.95, -.56], [.84, -.78], [.7, -.95]]; return k.map(([f, d]) => [c[0] * f, Math.max(-1.16, c[1] + d * (1.16 + c[1]) / .95), z]); }); this.add(skin(s > 0 ? W : W.map(r => [...r].reverse())), this.M.forro);
      const wl = (z, d) => { const c = cpt(z, a, .965); return [c[0] - s * .012, c[1] + d, z]; }, yw = z => Math.atan2(cpt(z + .1, a, .965)[0] - cpt(z - .1, a, .965)[0], .2); // painéis e faixa das laterais, seguindo a curva
      for (const z of [-.12, .24, .6]) { const q = wl(z, -.2); p.body.push(T(rb(.018, .17, .3, .012), q, [0, yw(z), 0])); p.org.push(T(box(.02, .008, .3), [q[0], q[1] + .1, q[2]], [0, yw(z), 0])); }
      p.alu.push(tube([[...wl(-.1, .07)], [...wl(-.06, .085)].map((v, i) => i ? v : v - s * .03), [...wl(.24, .085)].map((v, i) => i ? v : v - s * .03), [...wl(.28, .07)]], .0095, 30, 10));
      p.body.push(T(rb(.46, .56, 1.0, .05), [s * .76, -.84, -.1])); p.soft.push(T(rb(.075, .035, .4, .016), [s * .545, -.512, .2])); // console e apoio de braço
      p.hide.push(T(rb(.035, .62, .012, .006), [s * .12, -.3, .232], [-.12, 0, s * .06])); p.alu.push(T(rb(.05, .035, .018, .006), [s * .12, -.33, .222])); p.alu.push(T(rb(.12, .17, .016, .012), [s * .2, -1.0, -.94], [-.6, 0, 0])); for (let i = 0; i < 4; i++) p.blk.push(T(box(.1, .008, .01), [s * .2, -1.045 + i * .03, -.915 - i * .021], [-.6, 0, 0])); // cintos e pedais
      p.soft.push(T(rb(.17, .32, .07, .03), [s * .29, -.36, .3], [-.12, s * .5, 0])); p.soft.push(T(rb(.09, .5, .11, .04), [s * .27, -.68, .02], [PI / 2, 0, 0])); // abas do banco
      p.shell.push(T(rb(.3, .42, .05, .05), [s * .66, .1, .87])); p.alu.push(T(rb(.06, .014, .02, .006), [s * .56, .1, .84])); p.shell.push(T(rb(.3, .5, .05, .05), [s * .66, -.44, .87])); p.org.push(T(box(.24, .008, .004), [s * .66, .28, .843])); });
    for (const k of ['C', 'L', 'R', 'P', 'O', 'E', 'D', 'A', 'B']) { const q = PAN[k]; p.body.push(on(q.m, rb(q.w + .014, q.h + .014, .05, .022), 0, 0, -.0262)); for (const s of [1, -1]) for (const t of [1, -1]) if (!'LCR'.includes(k)) p.alu.push(on(q.m, cyl(.0042, .0042, .003, 12), s * (q.w / 2 - .011), t * (q.h / 2 - .009), .0006, [PI / 2, 0, 0])); }
    both(s => p.body.push(on(PAN[s > 0 ? 'B' : 'A'].m, rb(.33, .17, .22, .04), 0, -.02, -.13))); p.blk.push(on(PAN.C.m, rb(.9, .5, .08, .06), 0, -.06, -.11)); both(s => p.blk.push(on(PAN[s > 0 ? 'R' : 'L'].m, rb(.56, .4, .1, .06), s * .03, -.05, -.1))); // costas do painel
    // teto opaco atrás da cabeça, seguindo a cúpula, e o apoio do painel de chaves
    this.add(skin(span(-.12, .92, 12).map(z => span(64, 116, 12).map(a => cpt(z, a * DG, .94)))), this.M.forro); p.body.push(T(rb(.72, .07, .5, .04), [0, .705, -.24], [-.17, 0, 0])); both(s => p.body.push(tube([[s * .3, .68, -.44], cpt(-.5, (s > 0 ? 70 : 110) * DG, .93), cpt(-.7, (s > 0 ? 74 : 106) * DG, .95)], .016, 20, 8)));
    { const sh = new THREE.Shape(), L = span(0, 180, 30).map(a => cpt(.9, a * DG, .965)); sh.moveTo(.78, -1.16); sh.lineTo(1.0, -.6); for (const q of L) sh.lineTo(q[0], q[1]); sh.lineTo(-1.0, -.6); sh.lineTo(-.78, -1.16); p.blk.push(T(new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }), [0, 0, .895])); } // fundo no formato da cúpula
    p.blk.push(T(box(1.7, .04, 2.4), [0, -1.16, -.25])); // piso
    p.shell.push(T(ring(.56, 1.34, .05, .06, .24), [0, -.38, .84])); p.body.push(T(rb(.54, 1.32, .04, .23), [0, -.38, .88])); p.org.push(T(rb(.2, .022, .02, .01), [0, -.2, .85])); p.alu.push(T(new THREE.TorusGeometry(.085, .011, 10, 32), [0, 0, .845]), ...[0, 1, 2].map(i => T(cyl(.006, .006, .16, 8), [0, 0, .845], [0, 0, i * PI / 3]))); // escotilha
    for (let i = 0; i < 9; i++) p.alu.push(T(box(1.0, .004, .012), [0, -1.137, -.6 + i * .16]));
    // banco
    p.hide.push(T(rb(.48, .5, .1, .06, 4), [0, -.76, .06], [PI / 2 - .1, 0, 0]), T(rb(.46, .78, .09, .07, 4), [0, -.38, .3], [-.12, 0, 0]), T(rb(.27, .2, .08, .05, 4), [0, .1, .36], [-.05, 0, 0]));
    for (let i = 0; i < 4; i++) p.soft.push(T(rb(.26, .085, .03, .014), [0, -.62 + i * .115, .243 + i * .0135], [-.12, 0, 0])); p.org.push(T(tube([[-.215, -.72, 0], [-.225, -.1, 0], [-.15, .0, 0], [.15, 0, 0], [.225, -.1, 0], [.215, -.72, 0]], .0035, 60, 6), [0, 0, .262], [-.12, 0, 0])); p.body.push(T(cyl(.1, .16, .36), [0, -.98, .08]));
    p.body.push(on(PAN.P.m, rb(.4, .34, .3, .04), 0, -.01, -.178)); // pedestal
    for (const k in p) if (p[k].length) this.add(p[k], this.M[k]);
    // manetes de potência e manche, com movimento
    const lever = (x, col) => { const L = new THREE.Group(); L.position.set(x, -.528, .02); const a = new THREE.Mesh(merge([T(rb(.016, .14, .02, .005), [0, .07, 0])]), this.M.alu), b = new THREE.Mesh(merge([T(rb(.05, .05, .062, .018), [0, .15, 0])]), col); L.add(a, b); for (const m of [a, b]) m.frustumCulled = false; this.group.add(L); return L; };
    this.lev = [lever(-.8, this.M.blk), lever(-.742, this.M.blk)]; this.lev3 = lever(-.68, this.M.org); this.lev3.scale.set(.8, .72, .8);
    const S = this.stick = new THREE.Group(); S.position.set(.74, -.518, .02); const grip = new THREE.LatheGeometry([[0, .055], [.019, .056], [.0225, .075], [.0195, .1], [.022, .13], [.0205, .16], [.026, .19], [.025, .21], [.014, .222], [0, .224]].map(q => new THREE.Vector2(...q)), 24);
    const s1 = new THREE.Mesh(merge([T(grip, [0, 0, 0], [0, 0, 0], [1, 1, 1.3]), T(rb(.06, .012, .075, .005), [0, .056, 0]), T(cyl(.008, .008, .06), [0, .03, 0])]), this.M.blk), s2 = new THREE.Mesh(merge([T(cyl(.006, .007, .008, 14), [-.008, .226, .008]), T(rb(.01, .022, .012, .004), [0, .175, -.036])]), this.M.org), s3 = new THREE.Mesh(merge([T(cyl(.0075, .009, .007, 14), [.01, .225, -.006]), T(new THREE.TorusGeometry(.021, .003, 8, 24), [0, .058, 0], [PI / 2, 0, 0])]), this.M.alu); S.add(s1, s2, s3); for (const m of S.children) m.frustumCulled = false; this.group.add(S);
    this.add([T(new THREE.ConeGeometry(.062, .07, 24, 6, true), [.74, -.486, .02]), T(new THREE.TorusGeometry(.056, .007, 8, 32), [.74, -.515, .02], [PI / 2, 0, 0])], this.M.soft); this.add([-.8, -.742, -.68].map(x => T(rb(.012, .006, .2, .002), [x, -.512, .02], [.1, 0, 0])), this.M.blk);
    // fitas de luz do teto
    this.sm = std('#000', .6, 0, { emissive: new THREE.Color(0) }); this.strip = this.add([-.3, .3].map(x => T(rb(.02, .5, .008, .003), [x, .765, .5], [PI / 2, 0, 0])), this.sm, 1);
  }
  controls() { // teclas iluminadas (uma malha só), chaves, enfeites e ponteiros
    const COL = 8, CW = 256, CH = 128, rows = Math.ceil(B.length / COL), a = canvas(COL * CW, rows * CH), g = a.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, a.width, a.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const caps = []; B.forEach((b, i) => {
      const w = b.w * 1000, h = b.h * 1000; g.setTransform(CW / w, 0, 0, CH / h, (i % COL + .5) * CW, ((i / COL | 0) + .5) * CH); const two = b.key && h > 40, z = b.lamp ? 13 : h < 36 ? 17 : 18; g.font = `600 ${z}px ${FONT}`; g.globalAlpha = 1; g.fillText(b.txt, 0, two ? -5 : .6, w - 9); if (two) { g.font = `400 11px ${FONT}`; g.globalAlpha = .7; g.fillText(b.key, 0, 12.5); }
      const M = PAN[b.p].m, k = rb(b.w, b.h, b.lamp ? .005 : .013, .005), P = T(k, [b.u, b.v, b.lamp ? .001 : .005]), uv = P.attributes.uv, ps = P.attributes.position, nr = P.attributes.normal; // face frontal recebe o texto
      for (let j = 0; j < uv.count; j++) { const f = nr.getZ(j) > .9; const s = f ? clamp((ps.getX(j) - b.u) / b.w + .5, .01, .99) : .02, t = f ? clamp((ps.getY(j) - b.v) / b.h + .5, .02, .98) : .02; uv.setXY(j, (i % COL + s) / COL, 1 - ((i / COL | 0) + 1 - t) / rows); }
      P.applyMatrix4(M); P.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(uv.count).fill(i), 1)); const n = V(0, 0, 1).transformDirection(M), an = new Float32Array(uv.count * 3); for (let j = 0; j < uv.count; j++) an.set([n.x, n.y, n.z], j * 3); P.setAttribute('aN', new THREE.BufferAttribute(an, 3)); caps.push(P); b.pos = V(b.u, b.v, .012).applyMatrix4(M);
    });
    const tx = this.atlas = new THREE.CanvasTexture(a); tx.anisotropy = 8; this.uBt = { value: B.map(() => new THREE.Vector4()) };
    const BV = `attribute float aId; attribute vec3 aN; uniform vec4 uBt[${B.length}]; varying vec2 vAt; varying vec4 vBt;`, m = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: .42, metalness: .05 }); lit(m, { grain: .03, u: { uBt: this.uBt }, vp: BV, vm: 'vBt=uBt[int(aId+.5)]; vAt=uv; transformed-=aN*max(0.,-vBt.w)*.006;', fp: 'varying vec2 vAt; varying vec4 vBt;', fm: 'totalEmissiveRadiance+=vBt.rgb*max(0.,vBt.w)*.16;' });
    const cg = mergeGeometries(caps.map(q => { q.computeBoundingSphere(); return q; }), false); this.caps = this.add(cg, m); this.top(cg, crisp({ uBt: this.uBt, uAt: { value: tx } }, { vp: BV, vm: 'vBt=uBt[int(aId+.5)]; vAt=uv; p+=aN*(.0006-max(0.,-vBt.w)*.006);', fp: 'uniform sampler2D uAt; varying vec2 vAt; varying vec4 vBt;', fm: 'c.rgb=vBt.rgb*texture(uAt,vAt,-.5).r;' }), 12);
    // chaves
    const bat = merge([T(cyl(.0062, .004, .026, 14), [0, .013, 0]), T(new THREE.SphereGeometry(.0062, 14, 8), [0, .026, 0])]), base = merge([T(cyl(.0095, .0105, .006, 6), [0, .002, 0]), T(cyl(.0068, .0072, .01, 16), [0, .005, 0])]); const TG = this.tg = [...SW];
    this.bats = new THREE.InstancedMesh(bat, this.M.alu, TG.length); this.bats.frustumCulled = false; this.group.add(this.bats); this.add(TG.map(t => { t.pos = V(t.u, t.v, .02).applyMatrix4(PAN[t.p].m); t.a = 0; return on(PAN[t.p].m, base, t.u, t.v, 0, [PI / 2, 0, 0]); }), this.M.blk);
    // botões giratórios do teto: música, volume, brilho e cor da luz
    const kn = merge([T(cyl(.017, .02, .018, 28), [0, .009, 0]), T(cyl(.024, .025, .004, 28), [0, .002, 0])]), mk = T(box(.004, .003, .015), [0, .0185, -.009]);
    this.kn = KN.map(q => { const o = new THREE.Group(); for (const [ge, ma] of [[kn, this.M.blk], [mk, this.M.org]]) { const e = new THREE.Mesh(ge, ma); e.frustumCulled = false; o.add(e); } o.matrixAutoUpdate = false; this.group.add(o); q.pos = V(q.u, q.v, .02).applyMatrix4(PAN.O.m); return o; });
    // mostradores redondos
    const bz = new THREE.LatheGeometry([[.0635, 0], [.066, .009], [.0625, .0125], [.0565, .011], [.0555, .002]].map(q => new THREE.Vector2(...q)), 48), nd = merge([T(rb(.0034, .05, .0016, .0008), [0, .019, .0055]), T(rb(.006, .016, .0016, .0012), [0, -.011, .0055])]);
    const bs = T(bz, [0, 0, 0], [0, 0, 0], [GS, GS, GS]); this.add(GAU.map(q => on(PAN.P.m, bs, q.u, q.v, 0, [PI / 2, 0, 0])), this.M.alu); this.add(GAU.map(q => on(PAN.P.m, cyl(.0065, .007, .008, 20), q.u, q.v, .005, [PI / 2, 0, 0])), this.M.blk);
    this.nm = { value: new THREE.Color(1.5, .42, .08) }; const nmat = crisp({ uC: this.nm }, { op: true, fp: 'uniform vec3 uC;', fm: 'c.rgb=uC;' }); this.ned = GAU.map(q => { const e = this.top(nd, nmat, 14); e.matrixAutoUpdate = false; q.a = q.val(this); return e; });
  }
  faces() { // serigrafia dos painéis: a mesma arte serve de cor e de luz de fundo
    const S = 2.6; this.fm = []; const mk = (P, col, draw) => {
      const art = back => { const c = canvas(P.w * 1000 * S, P.h * 1000 * S), g = c.getContext('2d'); g.fillStyle = back ? '#000' : col; g.fillRect(0, 0, c.width, c.height); g.setTransform(S, 0, 0, S, c.width / 2, c.height / 2); const ink = back ? '#fff' : '#d9d6cd';
        const t = (s, u, v, z = 8, al = 'center', w = 600, k = ink) => { g.fillStyle = k; g.font = `${w} ${z}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, u * 1000, -v * 1000); }, l = (...p) => { g.strokeStyle = back ? '#555' : 'rgba(217,214,205,.42)'; g.lineWidth = .7; g.beginPath(); p.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u * 1000, -v * 1000)); g.stroke(); }, r = (u, v, w, h, f) => { g.fillStyle = f; g.fillRect(u * 1000, -v * 1000, w * 1000, h * 1000); };
        draw({ g, t, l, r, back }); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
      const m = std('#fff', .66, .15, { map: art(0) }, { grain: .06 }), uC = { value: new THREE.Color() }; this.fm.push(uC); const G = new THREE.PlaneGeometry(P.w - .012, P.h - .01); { const q = G.attributes.uv; for (let i = 0; i < 4; i++) q.setXY(i, .5 + (q.getX(i) - .5) * (1 - .012 / P.w), .5 + (q.getY(i) - .5) * (1 - .01 / P.h)); } G.translate(0, 0, .0004); G.applyMatrix4(P.m); this.add(G, m).userData.nc = 1; this.top(G, crisp({ map: { value: art(1) }, uC }, { fp: 'uniform sampler2D map; uniform vec3 uC;', fm: 'c.rgb=texture(map,vU,-.5).rgb*uC;' }), 11); };
    const dark = '#343940';
    mk(PAN.P, dark, ({ g, t, back }) => { for (const q of GAU) { const x = q.u * 1000, y = -q.v * 1000, an = v => A0 + AR * (v - q.a0) / (q.b - q.a0); q.a0 = q.a0 ?? q.st0 ?? (q.t === 'CASCO' ? -2 : 0); g.save(); g.translate(x * (1 - GS), y * (1 - GS)); g.scale(GS, GS); if (!back) { g.fillStyle = '#08090b'; g.beginPath(); g.arc(x, y, 57, 0, 7); g.fill(); }
        g.lineWidth = 3.2; g.strokeStyle = back ? '#a22' : '#c8321c'; g.beginPath(); g.arc(x, y, 50, -an(q.red[0]), -an(q.red[1])); g.stroke(); const N = (q.b - q.a0) / q.st; for (let i = 0; i <= N * 4; i++) { const a = -an(q.a0 + i * q.st / 4), big = i % 4 === 0; g.strokeStyle = back ? '#fff' : '#eee'; g.lineWidth = big ? 1.5 : .7; g.beginPath(); g.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52); g.lineTo(x + Math.cos(a) * (big ? 43 : 47), y + Math.sin(a) * (big ? 43 : 47)); g.stroke(); if (big) { g.fillStyle = back ? '#fff' : '#eee'; g.font = `600 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.a0 + i / 4 * q.st, x + Math.cos(a) * 33, y + Math.sin(a) * 33); } }
        t(q.t, q.u, q.v + .017, 7.5, 'center', 600, back ? '#fff' : '#eee'); t(q.un, q.u, q.v - .03, 8, 'center', 400, back ? '#999' : '#aaa'); g.restore(); } });
    mk(PAN.C, dark, () => { }); mk(PAN.L, dark, () => { }); mk(PAN.R, dark, () => { });
    mk(PAN.E, dark, ({ t, l }) => { for (let i = 0; i <= 4; i++) { const v = -.23 + i * .045; l([.098, v], [.112, v]); t(i * 25, .136, v, 12); } t('MOTOR', -.012, -.262, 11); t('IMPULSO', .08, -.262, 11); }); mk(PAN.D, dark, () => { });
    mk(PAN.A, dark, ({ t }) => t('DESTINOS RÁPIDOS', 0, .074, 14)); mk(PAN.B, dark, ({ t }) => t('A BORDO', 0, .074, 14));
    mk(PAN.O, dark, ({ t, l }) => { for (const s of SW) { t(s.txt, s.u, s.v + .034, 12); t('LIGA', s.u + .02, s.v + .012, 7.5, 'left', 600); t('DESL', s.u + .02, s.v - .012, 7.5, 'left', 600); } t('SUPORTE DE VIDA', -.29, .155, 11, 'left'); l([-.16, .155], [.3, .155]); t('LUZES', -.29, .042, 11, 'left'); l([-.235, .042], [.3, .042]); t('CONFORTO', -.29, -.071, 11, 'left'); l([-.2, -.071], [.3, -.071]); for (const k of KN) t(k.txt, k.u, k.v + .038, 11); });
  }
  displays() {
    const D = this.D = {}, bez = [], mk = (k, p, u, v, w, h, px, lw, draw) => { const c = canvas(px, px * h / w), t = new THREE.CanvasTexture(c); c.k = px / lw; t.flipY = false; t.premultiplyAlpha = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.PlaneGeometry(w, h); g.translate(u, v, .003); g.applyMatrix4(PAN[p].m); this.add(g, std('#030405', .2, 0, {}, { grain: 0, wear: 0 })).userData.nc = 1; const uC = { value: new THREE.Color(1, 1, 1) }; this.top(g, crisp({ map: { value: t }, uC }, { fp: 'uniform sampler2D map; uniform vec3 uC;', fm: 'c.rgb=texture(map,vec2(vU.x,1.-vU.y),-.7).rgb*uC;' }), 11); bez.push(on(PAN[p].m, ring(w, h, .009, .009, .016), u, v, 0)); D[k] = { c, x: c.getContext('2d', { willReadFrequently: true, alpha: false }), t, uC, draw }; };
    mk('voo', 'L', 0, -.006, .45, .277, 936, 720, drawLeft); mk('nav', 'C', 0, .013, .54, .277, 1040, 832, drawNav); mk('sis', 'R', 0, -.006, .45, .277, 936, 720, drawShip); this.add(bez, this.M.blk);
    // visor de vidro: colimado, o horizonte desenhado cai sobre o horizonte real
    // fica na camada 1, pintada depois da atmosfera; senão a névoa o cobre
    const W = .66, H = .4, Z = -.93, c = canvas(1040, 630), t = new THREE.CanvasTexture(c); c.k = 1.3; t.flipY = false; t.premultiplyAlpha = true;  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const vC = { value: new THREE.Color(1, 1, 1) }, e = this.top(new THREE.PlaneGeometry(W, H), crisp({ map: { value: t }, uNum: { value: GLASS.tex() }, uC: vC, ...(this.gu = GLASS.un()) }, GLASS), 30); e.position.set(0, .085, Z); D.vis = { c, x: c.getContext('2d', { willReadFrequently: true, alpha: false }), t, uC: vC, e, draw: drawGlass, k: c.height / c.k / H * (EZ - Z), y0: c.height / c.k / 2 - (EYE - .085) * c.height / c.k / H };
    this.gA = { value: .3 }; this.gls = this.top(new THREE.PlaneGeometry(W, H), crisp({ uA: this.gA }, { op: true, fp: 'uniform float uA;', fm: 'c=vec4(vec3(.0006,.0016,.0012)*uA,uA);' }), 5); this.gls.position.set(0, .085, Z - .002);
    const fr = [T(rb(W + .03, .014, .02, .005), [0, .085 - H / 2 - .004, Z]), T(rb(.2, .035, .08, .01), [0, -.128, Z + .005])]; for (const s of [1, -1]) fr.push(T(rb(.0028, H, .006, .001), [s * (W / 2 + .002), .085, Z]), T(rb(.014, .06, .014, .004), [s * .1, -.12, Z])); this.frm = this.add(fr, this.M.blk);
  }

  // ─── suporte de vida e motores ─────────────────────────────────────
  sim(g, dt) {
    const s = this.sw, b = g.nb, near = b && !b.isStar && !b.point, fly = g.mode === 'fly' || g.mode === 'warp'; s.lamp = g.lampOn ? 1 : 0;
    let ps = 0; if (near && b.atmo) ps = ({ earth: 101.3, venus: 9200, mars: .61 }[b.key] ?? (b.name === 'Titã' ? 147 : 101.3 * b.atmo.dens * (b.solid ? 1 : 10))) * Math.exp(-Math.max(0, g.alt) / b.atmo.H); this.ext = ps < 1e-4 ? 0 : ps;
    const d = g.rel(g.sb).length(), c = g.sun.color, shade = c.r + c.g + c.b < .02, air = sstep(.01, 5, ps), Te = Math.min(3000, 278 * Math.pow(Math.max(g.star.L, 1e-6), .25) / Math.sqrt(d / AU)) * (shade ? .42 : 1.12) - 273; this.extT = near && air > 0 ? lerp(Te, b.temp - 273.15, air) : Te;
    const drag = fly || g.mode === 'land' ? Math.min(1500, ps / 101.3 * (g.speed / 900) ** 2 * 60) : 0; this.hull = lerp(this.hull, this.extT + drag, damp(.35, dt)); this.drag = drag;
    this.press = lerp(this.press, s.press ? 101.3 : Math.min(ps, 118), damp(s.press ? .5 : .22, dt)); this.o2 = lerp(this.o2, s.ox ? 20.9 : 13, damp(s.ox ? .3 : .02, dt)); this.co2 = lerp(this.co2, s.co2 ? .04 : 4.5, damp(s.co2 ? .25 : .012, dt)); this.temp = lerp(this.temp, s.heat ? 21.5 : clamp(this.hull, -80, 70), damp(s.heat ? .2 : .01, dt));
    const en = fly || g.mode === 'land' ? g.eng || 0 : 0; this.react = lerp(this.react, .18 + en * .52 + (g.boost || 0) * .18 + (g.charge || 0) * .45 + (g.warp || 0) * .5, damp(1.1, dt)); this.rt = lerp(this.rt, 420 + this.react * 900, damp(.3, dt)); const y = g.yr || 0; this.eL = lerp(this.eL, 240 + en * 1500 * (1 + y * .12), damp(.7, dt)); this.eR = lerp(this.eR, 240 + en * 1500 * (1 - y * .12), damp(.7, dt)); this.pow = this.react * 4.2;
    const lg = near ? b.g / 9.81 * (b.R / (b.R + Math.max(0, g.alt))) ** 2 : 0; this.gf = lerp(this.gf, lg + (fly ? Math.min(3.2, Math.abs(y) * 1.4 + (g.boost || 0) * 1.5 + en * .5 + (g.charge || 0) * 1.6) : 0), damp(2.5, dt)); this.lg = lg;
    this.vs = near && g.upv ? g.vel.dot(g.upv) : 0; const lo = g.alt; this.prox = g.mode === 'fly' && near && this.vs < -25 && !g.auto && lo / -this.vs < 6 && lo < 5e4;
    const A = this.alarms = shipAlarms(g, this, ps);
    const n = A.filter(a => a[1] > 1).length; if (n !== this.nA) { if (n > (this.nA || 0)) this.mute = false; this.nA = n; this.beepT = 0; }
    if ((this.ht = (this.ht || 0) + dt) > .5) { this.ht = 0; this.hist.push([this.react, this.press]); if (this.hist.length > 90) this.hist.shift(); }
  }
  // tecla K: religa o suporte de vida e cala a sirene
  fix(g) { const s = this.sw, off = ['press', 'ox', 'co2', 'heat'].filter(k => !s[k]); for (const k of off) s[k] = 1; g.snd.fx(off.length ? 'ok' : 'click'); if (off.length) g.hooks.toast?.('Suporte de vida religado', 'A cabine volta ao normal em alguns segundos.'); else if (this.alarms.some(a => a[1] > 1)) { this.mute = true; g.hooks.toast?.('Sirene silenciada', 'O aviso continua na tela até o perigo passar.'); } }
  // o que está no centro da visão quando se olha em volta
  aim(g) {
    this.hover = null; if (!g.cock || !(g.freeCam || g.mode === 'landed') || g.blend > 0) return; const e = g.camP.clone().sub(g.P).applyQuaternion(g.shipQ.clone().invert()).sub(this.group.position), f = V(0, 0, -1).applyQuaternion(g.shipQ.clone().invert().multiply(g.camQ)); let best = .062;
    for (const b of [...B, ...SW, ...KN]) { if (b.lamp || b.p === 'O' && f.y < .1) continue; const a = b.pos.clone().sub(e).normalize().angleTo(f); if (a < best) { best = a; this.hover = b; } }
  }
  get all() { return [...B.filter(b => !b.lamp), ...SW, ...KN]; }
  press1(g, ui) { const b = this.hover; if (!b) return; b.dn = .16; g.snd.fx('click'); if (b.sw) { if (b.k === 'lamp') g.lampOn = !g.lampOn; else this.sw[b.k] ^= 1; } else b.fn(g, ui, this); }
  label(g) { const b = this.hover; return b ? b.name + (b.val ? ': ' + b.val(g, this) : '') + (b.sw ? (this.sw[b.k] ? ': ligado' : ': desligado') : '') : ''; }
  update(g, dt, vis) {
    this.sim(g, dt); const al = this.alarms[0]; if (al?.[1] > 1 && !this.mute && ['fly', 'land', 'landed'].includes(g.mode) && !g.paused && (this.beepT -= dt) < 0) { this.beepT = al[1] > 2 ? 1.12 : 2.4; g.snd.klaxon(al[1]); } if (!vis) { this.hover = null; return; } const t = g.t, s = this.sw, F = g.frame;
    this.group.updateWorldMatrix(true, false); LU.uCabM.value.copy(this.group.matrixWorld).invert(); const br = [1, .6, .28][this.dim], day = g.day || 0; LU.uScr.value.setRGB(.52, .62, .74).multiplyScalar(br * (1 + day)); LU.uDome.value = lerp(LU.uDome.value, s.dome ? 1.7 : .42, damp(6, dt)); const tc = TOM[this.tom][1]; LU.uDomC.value.lerp(this.tcol ||= new THREE.Color(), damp(6, dt)); this.tcol.setRGB(...tc); this.sm.emissive.copy(LU.uDomC.value).multiplyScalar(.1 + LU.uDome.value * 1.2); g.r.getDrawingBufferSize(OU.uRes.value); { const h = g.ship.pm.hull; this.M.pele.color.copy(h.color); this.M.pele.roughness = h.roughness; this.M.pele.metalness = Math.min(.6, h.metalness); }
    const w = g.warp || 0, fl = .7 + .3 * Math.sin(t * 23) * Math.sin(t * 7.3); LU.uOut.value.setRGB(.35, .5, 1).multiplyScalar(w * fl * 1.1 + (g.charge || 0) * .15);
    const bk = s.back ? .5 + day * .4 : 0; for (const c of this.fm) c.value.setRGB(1, .72, .42).multiplyScalar(bk * 1.15); this.nm.value.setRGB(1.5, .42, .08).multiplyScalar(s.back ? 1 : .35);
    const blink = t % .7 < .4 ? 1 : 0; B.forEach((b, i) => { const l = b.lit(g, this), o = l === 2 ? blink : l, h = this.hover === b ? 1 : 0, q = this.uBt.value[i]; b.dn = Math.max(0, (b.dn || 0) - dt); const idle = b.lamp ? .035 : s.back ? .34 + day * .3 : .1, k = o ? 1.25 + day * .7 : idle, c = o ? b.col : [.8, .78, .72]; q.set(c[0] * k + h * .5, c[1] * k + h * .32, c[2] * k + h * .1, b.dn > 0 ? -1 : o ? 1 : h * .5); });
    const m4 = new THREE.Matrix4(), tr = new THREE.Matrix4(); this.tg.forEach((q, i) => { const a = s[q.k] ? -.42 : .42; q.a += (a - q.a) * damp(22, dt); m4.copy(PAN[q.p].m).multiply(tr.makeTranslation(q.u, q.v, .004)).multiply(tr.makeRotationX(PI / 2 + q.a)); if (this.hover === q) m4.scale(V(1.25, 1.25, 1.25)); this.bats.setMatrixAt(i, m4); }); this.bats.instanceMatrix.needsUpdate = true;
    GAU.forEach((q, i) => { const lo = q.a0 ?? 0, v = clamp(q.val(this), lo, q.b); q.a += (v - q.a) * damp(7, dt); const jit = Math.sin(t * 31 + i * 9) * .004 * (1 + g.shake * 6); this.ned[i].matrix.copy(PAN.P.m).multiply(tr.makeTranslation(q.u, q.v, .002)).multiply(tr.makeScale(GS, GS, 1)).multiply(tr.makeRotationZ(A0 + AR * (q.a - lo) / (q.b - lo) - PI / 2 + jit)); });
    const th = clamp(g.thr, -.25, 1); this.lv = lerp(this.lv ?? 0, th, damp(9, dt)); this.lev.forEach((l, i) => l.rotation.x = .5 - this.lv * 1.05 + (i ? -1 : 1) * (g.yr || 0) * .06); this.lev3.rotation.x = .5 - (g.boost || 0) * .95;
    const k = g.keys, rl = (k.KeyQ ? 1 : 0) - (k.KeyE && !g.scanning ? 1 : 0), pt = clamp((g.pr || 0), -1, 1); this.sx = lerp(this.sx || 0, pt * .22, damp(10, dt)); this.sz = lerp(this.sz || 0, (g.yr || 0) * .26 + rl * .24, damp(10, dt)); this.stick.rotation.set(this.sx, 0, this.sz);
    const D = this.D, go = q => { q.draw(q.x, q.c.width / q.c.k, q.c.height / q.c.k, g, this, q); q.t.needsUpdate = true; }; D.vis.e.visible = this.gls.visible = this.frm.visible = !!s.glass; if (s.glass) { GLASS.set(this.gu, g, this, D.vis, 800, 630 / 1.3); const pl = g.nb && !g.nb.isStar && g.alt < g.nb.R * 4 ? 1 : 0; this.gb = lerp(this.gb ?? 1, .95 + Math.max(day, pl * .9) * 1.5, damp(2, dt)); D.vis.uC.value.setScalar(this.gb * br * (1 + day) * 1.15); this.gA.value = .25 + .3 * Math.max(day, pl * .4); }
    KN.forEach((q, i) => { q.a += ((q.k01(g, this) - .5) * -4.4 - q.a) * damp(12, dt); this.kn[i].matrix.copy(PAN.O.m).multiply(tr.makeTranslation(q.u, q.v, 0)).multiply(tr.makeRotationX(PI / 2)).multiply(tr.makeRotationY(q.a)); if (this.hover === q) this.kn[i].matrix.scale(V(1.15, 1.15, 1.15)); this.kn[i].matrixWorldNeedsUpdate = true; });
    // cada tela se redesenha no próprio ritmo, no máximo uma por quadro: enviar imagem para a placa custa caro
    const sig = [this.page, this.pageL, this.nav, this.zoom, s.press, s.ox, s.co2, s.heat].join(); if (this.first) { for (const q in D) go(D[q]); this.first = false; } else { if (sig !== this.sig) { D.voo.w = D.nav.w = D.sis.w = 1; } let bq = null, bw = 1; for (const [q, hz] of [['voo', this.pageL ? 5 : 20], ['nav', 11], ['sis', this.page ? 5 : 3], ['vis', 9]]) { const d = D[q]; if (q === 'vis' && !s.glass) continue; d.w = (d.w || 0) + dt * hz; if (d.w >= bw) { bw = d.w; bq = d; } } if (bq) { bq.w = 0; go(bq); } } this.sig = sig;
    for (const q of ['voo', 'nav', 'sis']) D[q].uC.value.setScalar((1.2 + day * .7) * br);
  }
  // a cabine tapa o sol? (para o reflexo de lente)
  blocks(d) { const h = Math.hypot(d.x, d.z); if (d.y / h < -.2) return true; if (d.z > 0) { const t = .85 / d.z; if (Math.abs(d.x * t) < 1.1 && d.y * t < 1) return true; } if (d.y > 0) { const t = .85 / d.y, z = d.z * t; if (z > -.4 && Math.abs(d.x * t) < .4) return true; } return false; }
}
