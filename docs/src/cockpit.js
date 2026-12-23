// Cabine da Andorinha: painel, telas e comandos. Tudo aqui lê o estado real do voo.
// Coordenadas em metros, com origem 7 cm abaixo dos olhos: x para a direita, y para cima, -z para a frente.
import * as THREE from 'three';
import { T, merge } from './models.js';
import { mergeGeometries } from 'three/utils/BufferGeometryUtils.js';
import { N3 } from './glsl.js';
import { KIND, AU, C } from './galaxy.js';
import { clamp, lerp, sstep, rng } from './noise.js';
import { drawFlight, drawNav, drawShip, drawTarget, drawGlass } from './screens.js';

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

const YS = .5, TS = .4;
const PAN = {
  C: { m: frame([0, -.365, -.985], 0, TS), w: .94, h: .4 },
  L: { m: frame([-.47 - .27 * Math.cos(YS), -.365, -.985 + .27 * Math.sin(YS)], YS, TS), w: .54, h: .4 },
  R: { m: frame([.47 + .27 * Math.cos(YS), -.365, -.985 + .27 * Math.sin(YS)], -YS, TS), w: .54, h: .4 },
  P: { m: frame([0, -.665, -.67], 0, 1.02), w: .4, h: .44 },
  E: { m: frame([-.74, -.54, -.15], 0, PI / 2 - .06), w: .42, h: .9 },
  D: { m: frame([.74, -.54, -.15], 0, PI / 2 - .06), w: .42, h: .9 },
  O: { m: frame([0, .8, -.26], 0, -1.4), w: .66, h: .4 },
};

// ─── comandos ──────────────────────────────────────────────────────────
const AMB = [1, .55, .16], GRN = [.25, 1, .5], CYA = [.35, .8, 1], RED = [1, .16, .08], WHI = [1, .9, .75];
const nearSolid = g => g.nb?.solid && g.alt < 4000 && !g.water;
function nextTarget(g) { // percorre o sinal da história e os corpos mais próximos
  const L = [...g.sites.filter(s => s.type === 'mono' && s.stage === g.stage).map(s => ({ site: s })), ...g.bodies().filter(b => !b.isStar || g.star.cls === 'BH').sort((a, b) => a.sd - b.sd).slice(0, 10).map(b => ({ b }))]; if (!L.length) return;
  const i = L.findIndex(t => g.target && (t.b ? t.b === g.target.b : t.site === g.target.site)); g.target = L[(i + 1) % L.length]; g.auto = false; g.hooks.toast?.('Alvo', g.targetInfo().name);
}
// p: painel; u,v: posição; txt/key: o que está escrito na tecla; lit: 0 apagada, 1 acesa, 2 piscando
const B = [];
const row = (p, v, u0, du, w, h, list) => list.forEach(([txt, key, name, fn, lit, col = AMB], i) => B.push({ p, u: u0 + i * du, v, w, h, txt, key, name, fn, lit, col }));
row('C', -.166, -.308, .088, .08, .036, [
  ['AUTO', 'G', 'Piloto automático', g => g.toggleAuto(), g => g.auto ? 1 : 0, GRN], ['ALVO', 'T', 'Próximo alvo', nextTarget, g => g.target ? 1 : 0, CYA],
  ['MAPA', 'M', 'Mapa da galáxia', (g, u) => u.map.toggle(null), () => 0], ['SALTO', 'J', 'Salto de dobra', g => g.tryJump(), g => g.jump ? 2 : g.target?.star && g.range ? 1 : 0, CYA],
  ['POUSO', 'L', 'Pouso automático', g => g.tryLand(), g => g.mode === 'land' ? 2 : g.mode === 'landed' ? 1 : g.mode === 'fly' && nearSolid(g) ? 1 : 0, GRN], ['PARAR', 'X', 'Zerar o acelerador', g => { g.thr = 0; g.cancelAuto(); }, g => Math.abs(g.thr) < .01 ? 1 : 0],
  ['FAROL', 'N', 'Farol', g => { g.lampOn = !g.lampOn; }, g => g.lampOn ? 1 : 0, WHI], ['FORA', 'V', 'Câmera externa', g => { g.cock = false; g.startBlend(.5); }, () => 0]]);
row('L', -.166, -.176, .088, .08, .036, [
  ['VISOR', '', 'Visor de vidro', (g, u, c) => { c.sw.glass ^= 1; }, (g, c) => c.sw.glass, GRN], ['BRILHO', '', 'Brilho das telas', (g, u, c) => { c.dim = (c.dim + 1) % 3; }, (g, c) => c.dim ? 0 : 1, WHI],
  ['SISTEMA', 'Tab', 'Lista do sistema', (g, u) => u.map.toggle('sis'), () => 0], ['DIÁRIO', 'B', 'Diário de bordo', (g, u) => u.map.toggle('dia'), () => 0], ['FOTO', 'P', 'Tirar uma foto', (g, u) => u.photo(), () => 0]]);
row('R', -.166, -.176, .088, .08, .036, [
  ['VIDA', '', 'Tela: suporte de vida', (g, u, c) => { c.page = 0; }, (g, c) => c.page === 0 ? 1 : 0, CYA], ['MOTOR', '', 'Tela: reator e motores', (g, u, c) => { c.page = 1; }, (g, c) => c.page === 1 ? 1 : 0, CYA],
  ['CASCO', '', 'Tela: casco e ambiente', (g, u, c) => { c.page = 2; }, (g, c) => c.page === 2 ? 1 : 0, CYA], ['AVISOS', '', 'Tela: avisos', (g, u, c) => { c.page = 3; }, (g, c) => c.page === 3 ? 1 : 0, CYA], ['CALAR', '', 'Silenciar o alarme', (g, u, c) => { c.mute = true; }, (g, c) => c.alarms.some(a => a[1] > 1) && !c.mute ? 2 : 0, RED]]);
for (const [i, r] of [['AUTO', 'Mapa: escolha automática', 0], ['SISTEMA', 'Mapa: sistema inteiro', 1], ['LOCAL', 'Mapa: arredores', 2], ['RELEVO', 'Mapa: radar de relevo', 3]].entries()) B.push({ p: 'P', u: -.132 + i * .088, v: -.045, w: .08, h: .034, txt: r[0], key: '', name: r[1], fn: (g, u, c) => { c.nav = r[2]; c.zoom = 0; }, lit: (g, c) => c.nav === r[2] ? 1 : 0, col: GRN });
B.push({ p: 'P', u: -.132, v: -.095, w: .08, h: .034, txt: 'ZOOM +', key: '', name: 'Aproximar o mapa', fn: (g, u, c) => { c.zoom = Math.min(6, c.zoom + 1); }, lit: () => 0, col: AMB }, { p: 'P', u: -.044, v: -.095, w: .08, h: .034, txt: 'ZOOM −', key: '', name: 'Afastar o mapa', fn: (g, u, c) => { c.zoom = Math.max(-6, c.zoom - 1); }, lit: () => 0, col: AMB });
// luzes de aviso, no alto do painel
[['ALERTA', (g, c) => c.alarms.some(a => a[1] > 1) ? 2 : 0, RED], ['PRESSÃO', (g, c) => c.press < 80 ? 2 : 0, RED], ['CALOR', (g, c) => c.hull > 420 ? 2 : c.hull > 180 ? 1 : 0, RED], ['PROXIM.', (g, c) => c.prox ? 2 : 0, AMB], ['AR EXT.', (g, c) => c.ext > .5 ? 1 : 0, CYA], ['VIDA', g => g.nb?.life && g.nb.solid && g.alt < g.nb.R * 3 ? 1 : 0, GRN], ['SINAL', g => g.sites.some(s => s.type === 'mono' && s.stage === g.stage) ? 1 : 0, AMB], ['DOBRA', g => g.jump || g.warp > 0 ? 2 : g.range ? 1 : 0, CYA]]
  .forEach(([txt, lit, col], i) => B.push({ p: 'C', u: -.308 + i * .088, v: .18, w: .08, h: .021, txt, key: '', lit, col, lamp: true }));
// chaves do teto: [letreiro, nome, campo]
const SW = [['PRESSÃO', 'Pressurização da cabine', 'press'], ['OXIGÊNIO', 'Fluxo de oxigênio', 'ox'], ['FILTRO CO₂', 'Filtro de gás carbônico', 'co2'], ['AQUECER', 'Aquecimento da cabine', 'heat'], ['CABINE', 'Luz da cabine', 'dome'], ['PAINEL', 'Luz do painel', 'back'], ['VISOR', 'Visor de vidro', 'glass'], ['FAROL', 'Farol', 'lamp']]
  .map(([txt, name, k], i) => ({ p: 'O', u: -.225 + (i % 4) * .15, v: i < 4 ? .085 : -.035, txt, name, k, sw: true }));
const GAU = [['PRESSÃO', 'kPa', 0, 120, 20, c => c.press, [0, 80]], ['FORÇA G', 'g', 0, 6, 1, c => c.gf, [4.5, 6]], ['REATOR', '%', 0, 120, 20, c => c.react * 100, [100, 120]], ['CASCO', '×100 °C', -2, 14, 2, c => c.hull / 100, [8, 14]]]
  .map(([t, un, a, b, st, val, red], i) => ({ t, un, a, b, st, val, red, u: i < 2 ? -.352 : .352, v: i % 2 ? -.06 : .082 }));
const A0 = PI * 1.25, AR = -PI * 1.5; // varredura dos ponteiros

// ─── iluminação própria da cabine ──────────────────────────────────────
const LU = { uCabM: { value: new THREE.Matrix4() }, uScr: { value: new THREE.Color() }, uDome: { value: 0 }, uOut: { value: new THREE.Color() }, uN3: { value: null } };
function lit(m, { grain = .1, wear = .12, vp = '', vm = '', fp = '', fm = '', u = {} } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, LU, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform mat4 uCabM; varying vec3 vCp,vCn;\n${vp}`).replace('#include <project_vertex>', `${vm}\n{ vec4 q=vec4(transformed,1.); vec3 m=objectNormal;\n#ifdef USE_INSTANCING\n q=instanceMatrix*q; m=mat3(instanceMatrix)*m;\n#endif\n mat4 W=uCabM*modelMatrix; vCp=(W*q).xyz; vCn=mat3(W)*m; }\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uScr,uOut; uniform float uDome; varying vec3 vCp,vCn;\n${N3}\n${fp}
vec3 cabL(vec3 n,vec3 p,vec3 c,float k){ vec3 d=p-vCp; float q=dot(d,d); return c*(max(dot(n,d)*inversesqrt(q+1e-4),0.)*.85+.15)/(1.+q*k); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ vec4 w=n3(vCp*1.7); roughnessFactor=clamp(roughnessFactor*(1.+w.x*${(wear * 1.6).toFixed(3)}),.05,1.); diffuseColor.rgb*=(1.+w.y*${wear.toFixed(3)})*mix(.42,1.,smoothstep(-1.15,-.35,vCp.y)); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+n3(vCp*26.).xyz*${grain.toFixed(3)});`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fm}\n{ vec3 n=normalize(vCn)*(gl_FrontFacing?1.:-1.); vec3 L=cabL(n,vec3(0.,-.22,-.62),uScr,3.2)+cabL(n,vec3(-.62,-.2,-.55),uScr*.6,5.)+cabL(n,vec3(.62,-.2,-.55),uScr*.6,5.);
 L+=(cabL(n,vec3(-.3,.86,.22),vec3(1.,.82,.6),1.3)+cabL(n,vec3(.3,.86,.22),vec3(1.,.82,.6),1.3))*uDome; L+=cabL(n,vec3(0.,-1.,-.45),vec3(1.,.42,.12),14.)*.16+cabL(n,vec3(0.,.5,-1.5),uOut,.6); totalEmissiveRadiance+=diffuseColor.rgb*L; }`);
  };
  m.customProgramCacheKey = () => 'cab' + grain + wear + vm.length + fm.length; return m;
}
const std = (color, roughness, metalness, o, l) => lit(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), l);

export class Cockpit {
  constructor(n3) {
    LU.uN3.value = n3; const G = this.group = new THREE.Group();
    this.sw = { press: 1, ox: 1, co2: 1, heat: 1, dome: 0, back: 1, glass: 1, lamp: 0 }; this.page = 0; this.nav = 0; this.zoom = 0; this.dim = 0; this.mute = false; this.hover = null; this.first = true;
    this.press = 101.3; this.o2 = 20.9; this.co2 = .04; this.temp = 21.5; this.hull = -60; this.ext = 0; this.extT = -270; this.react = .2; this.gf = 0; this.rt = 640; this.eL = this.eR = 300; this.vs = 0; this.alarms = []; this.prox = false; this.pow = 0; this.beepT = 0; this.hist = [];
    this.M = {
      soft: std('#24272b', .93, 0, {}, { grain: .22, wear: .2 }), body: std('#3d4249', .6, .25, {}, { grain: .07 }), shell: std('#b9b5aa', .6, .05, {}, { grain: .05, wear: .07 }), alu: std('#8f959c', .34, .9, {}, { grain: .05 }), blk: std('#16181b', .42, .2, {}, { grain: .04 }),
      org: std('#d4581a', .5, .1, {}, { grain: .06 }), hide: std('#3a322d', .7, 0, { side: THREE.DoubleSide }, { grain: .3, wear: .25 }),
    };
    this.build(); this.controls(); this.faces(); this.displays();
    G.traverse(o => { if (o.isMesh && !o.userData.ns) { o.receiveShadow = true; o.castShadow = !this.fm.includes(o.material) && !Object.values(this.D).some(d => d.m === o.material) && o !== this.caps; } });
  }
  add(g, m, ns) { const e = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m); e.frustumCulled = false; if (ns) e.userData.ns = 1; this.group.add(e); return e; }
  build() { // estrutura: painel, janelas, consoles, teto, banco e fundo
    const p = { soft: [], body: [], shell: [], alu: [], blk: [], org: [], hide: [] };
    const path = [[-1.12, -.42], [-1.02, -.64], [-.78, -.845], [-.46, -.985], [0, -1.012], [.46, -.985], [.78, -.845], [1.02, -.64], [1.12, -.42]];
    p.soft.push(sweep(path, [[-.12, -.172], [-.03, -.168], [.004, -.158], [.012, -.141], [.002, -.124], [-.03, -.116], [-.16, -.124], [-.36, -.17], [-.62, -.3]])); // quebra-sol
    p.org.push(sweep(path, [[.004, -.1615], [.0125, -.158], [.0145, -.154], [.0125, -.15]])); // friso
    p.body.push(sweep(path, [[-.14, -1.15], [-.1, -.8], [.01, -.62], [.03, -.56], [-.02, -.54]])); // joelhos
    for (const k of ['C', 'L', 'R', 'P', 'O', 'E', 'D']) { const q = PAN[k]; p.body.push(on(q.m, rb(q.w + .012, q.h + .012, .05, .014), 0, 0, -.0262)); for (const s of [1, -1]) for (const t of [1, -1]) p.alu.push(on(q.m, cyl(.0042, .0042, .003, 12), s * (q.w / 2 - .011), t * (q.h / 2 - .009), .0006, [PI / 2, 0, 0])); }
    for (const s of [1, -1]) { // emendas do painel, difusores de ar e colunas
      p.soft.push(on(frame([s * .476, -.365, -.978], -s * YS / 2, TS), rb(.032, .41, .03, .012), 0, 0, -.004), on(frame([s * .476, -.35, -.978], -s * YS / 2, TS), rb(.11, .46, .04, .01), 0, 0, -.045));
      const VT = frame([s * 1.0, -.345, -.62], -s * 1.0, .3); p.blk.push(on(VT, rb(.15, .17, .03, .02), 0, 0, 0)); p.alu.push(on(VT, ring(.13, .15, .008, .014, .018), 0, 0, .01)); for (let i = 0; i < 6; i++) p.body.push(on(VT, box(.128, .003, .026), 0, -.06 + i * .024, .016, [.55, 0, 0])); p.alu.push(on(VT, rb(.014, .03, .012, .004), .02, 0, .032));
      const st = [[s * .985, -.24, -.86], [s * .95, .02, -.85], [s * .86, .4, -.73], [s * .66, .74, -.56], [s * .42, .94, -.36], [s * .4, 1.0, .1], [s * .42, 1.0, .8]]; p.shell.push(tube(st, .031, 64, 12)); p.blk.push(tube(st.map(([x, y, z]) => [x * 1.035, y + .012, z - .012]), .034, 64, 10));
      p.shell.push(tube([[s * 1.03, -.17, .3], [s * 1.0, .25, .26], [s * .82, .7, .22], [s * .42, .985, .2]], .028, 40, 12)); // coluna do meio
      p.shell.push(T(rb(.11, .06, 1.75, .02), [s * 1.06, -.185, .0])); p.alu.push(tube([[s * .985, -.1, -.38], [s * .955, -.075, -.34], [s * .955, -.075, .02], [s * .985, -.1, .06]], .0095, 30, 10)); // parapeito e alça
      p.shell.push(T(rb(.05, .95, 1.75, .03), [s * 1.07, -.68, .0], [0, 0, -s * .08])); // parede
      p.body.push(T(rb(.5, .56, 1.06, .03), [s * .76, -.84, -.12])); p.soft.push(T(rb(.075, .035, .46, .016), [s * .555, -.512, .17])); // console e apoio de braço
      for (let i = 0; i < 3; i++) { p.body.push(T(rb(.014, .15, .3, .006), [s * 1.026, -.36, -.18 + i * .34], [0, 0, -s * .08])); p.org.push(T(box(.004, .012, .06), [s * 1.017, -.303, -.28 + i * .34])); }
      p.hide.push(T(rb(.035, .62, .012, .006), [s * .12, -.3, .232], [-.12, 0, s * .06])); p.alu.push(T(rb(.05, .035, .018, .006), [s * .12, -.33, .222])); p.alu.push(T(rb(.12, .17, .016, .012), [s * .2, -1.0, -.94], [-.6, 0, 0])); for (let i = 0; i < 4; i++) p.blk.push(T(box(.1, .008, .01), [s * .2, -1.045 + i * .03, -.915 - i * .021], [-.6, 0, 0])); // cintos e pedais
      p.soft.push(T(rb(.17, .32, .07, .03), [s * .29, -.36, .3], [-.12, s * .5, 0])); p.soft.push(T(rb(.09, .5, .11, .04), [s * .27, -.68, .02], [PI / 2, 0, 0])); // abas do banco
      p.shell.push(T(rb(.36, .55, .05, .03), [s * .74, .22, .87])); p.alu.push(T(rb(.06, .014, .02, .006), [s * .62, .22, .84])); p.shell.push(T(rb(.36, .5, .05, .03), [s * .74, -.4, .87])); p.org.push(T(box(.3, .008, .004), [s * .74, .46, .843])); // armários do fundo
    }
    p.shell.push(tube([[-.42, .94, -.36], [0, .965, -.4], [.42, .94, -.36]], .03, 24, 12), T(rb(.86, .06, .75, .03), [0, 1.02, .5])); p.body.push(T(rb(.72, .09, .52, .03), [0, .9, -.26], [-.17, 0, 0]));
    p.blk.push(T(rb(2.3, 2.3, .06, .1), [0, -.05, .93]), T(box(2.2, .04, 2.1), [0, -1.16, -.1])); // fundo e piso
    p.shell.push(T(ring(.62, 1.5, .05, .06, .2), [0, -.3, .84])); p.body.push(T(rb(.6, 1.48, .04, .19), [0, -.3, .88])); p.org.push(T(rb(.2, .022, .02, .01), [0, -.1, .85])); p.alu.push(T(new THREE.TorusGeometry(.085, .011, 10, 32), [0, .1, .845]), ...[0, 1, 2].map(i => T(cyl(.006, .006, .16, 8), [0, .1, .845], [0, 0, i * PI / 3]))); // escotilha
    for (let i = 0; i < 9; i++) p.alu.push(T(box(1.0, .004, .012), [0, -1.137, -.6 + i * .16]));
    // banco
    p.hide.push(T(rb(.48, .5, .1, .06, 4), [0, -.74, .02], [PI / 2 - .1, 0, 0]), T(rb(.46, .78, .09, .07, 4), [0, -.38, .3], [-.12, 0, 0]), T(rb(.27, .2, .08, .05, 4), [0, .1, .36], [-.05, 0, 0]));
    for (let i = 0; i < 4; i++) p.soft.push(T(rb(.26, .085, .03, .014), [0, -.62 + i * .115, .243 + i * .0135], [-.12, 0, 0])); p.org.push(T(tube([[-.215, -.72, 0], [-.225, -.1, 0], [-.15, .0, 0], [.15, 0, 0], [.225, -.1, 0], [.215, -.72, 0]], .0035, 60, 6), [0, 0, .262], [-.12, 0, 0])); p.body.push(T(cyl(.1, .16, .36), [0, -.98, .08]));
    p.body.push(on(PAN.P.m, rb(.43, .5, .3, .03), 0, -.01, -.178)); // pedestal
    for (const k in p) if (p[k].length) this.add(p[k], this.M[k]);
    // manetes de potência e manche, com movimento
    const lever = (x, col) => { const L = new THREE.Group(); L.position.set(x, -.548, -.37); const a = new THREE.Mesh(merge([T(rb(.016, .17, .02, .005), [0, .085, 0])]), this.M.alu), b = new THREE.Mesh(merge([T(rb(.05, .05, .062, .018), [0, .178, 0])]), col); L.add(a, b); for (const m of [a, b]) m.frustumCulled = false; this.group.add(L); return L; };
    this.lev = [lever(-.72, this.M.blk), lever(-.662, this.M.blk)]; this.lev3 = lever(-.6, this.M.org); this.lev3.scale.set(.8, .72, .8);
    const S = this.stick = new THREE.Group(); S.position.set(.69, -.54, -.37); const grip = new THREE.LatheGeometry([[0, .055], [.019, .056], [.0225, .075], [.0195, .1], [.022, .13], [.0205, .16], [.026, .19], [.025, .21], [.014, .222], [0, .224]].map(q => new THREE.Vector2(...q)), 24);
    const s1 = new THREE.Mesh(merge([T(grip, [0, 0, 0], [0, 0, 0], [1, 1, 1.3]), T(rb(.06, .012, .075, .005), [0, .056, 0]), T(cyl(.008, .008, .06), [0, .03, 0])]), this.M.blk), s2 = new THREE.Mesh(merge([T(cyl(.006, .007, .008, 14), [-.008, .226, .008]), T(rb(.01, .022, .012, .004), [0, .175, -.036])]), this.M.org), s3 = new THREE.Mesh(merge([T(cyl(.0075, .009, .007, 14), [.01, .225, -.006]), T(new THREE.TorusGeometry(.021, .003, 8, 24), [0, .058, 0], [PI / 2, 0, 0])]), this.M.alu); S.add(s1, s2, s3); for (const m of S.children) m.frustumCulled = false; this.group.add(S);
    this.add([T(new THREE.ConeGeometry(.062, .07, 24, 6, true), [.69, -.508, -.37]), T(new THREE.TorusGeometry(.056, .007, 8, 32), [.69, -.537, -.37], [PI / 2, 0, 0])], this.M.soft); this.add([-.72, -.662, -.6].map(x => T(rb(.012, .006, .24, .002), [x, -.537, -.37])), this.M.blk);
    // fitas de luz do teto
    this.strip = this.add([-.3, .3].map(x => T(rb(.02, .5, .008, .003), [x, .983, .48], [PI / 2, 0, 0])), new THREE.MeshBasicMaterial({ color: 0 }), 1);
  }
  controls() { // teclas iluminadas (uma malha só), chaves, enfeites e ponteiros
    const COL = 8, CW = 192, CH = 96, rows = Math.ceil(B.length / COL), a = canvas(COL * CW, rows * CH), g = a.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, a.width, a.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const caps = [], id = []; B.forEach((b, i) => {
      const x = (i % COL + .5) * CW, y = ((i / COL | 0) + .5) * CH; g.font = `600 ${b.lamp ? 44 : 34}px ${FONT}`; g.fillText(b.txt, x, b.key ? y - 13 : y + 2, CW - 18); if (b.key) { g.font = `400 21px ${FONT}`; g.globalAlpha = .62; g.fillText(b.key, x, y + 24); g.globalAlpha = 1; }
      const M = PAN[b.p].m, k = rb(b.w, b.h, b.lamp ? .005 : .013, .005), P = T(k, [b.u, b.v, b.lamp ? .001 : .005]), uv = P.attributes.uv, ps = P.attributes.position, nr = P.attributes.normal; // face frontal recebe o texto
      for (let j = 0; j < uv.count; j++) { const f = nr.getZ(j) > .9; const s = f ? clamp((ps.getX(j) - b.u) / b.w + .5, .01, .99) : .02, t = f ? clamp((ps.getY(j) - b.v) / b.h + .5, .02, .98) : .02; uv.setXY(j, (i % COL + s) / COL, 1 - ((i / COL | 0) + 1 - t) / rows); }
      P.applyMatrix4(M); P.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(uv.count).fill(i), 1)); const n = V(0, 0, 1).transformDirection(M), an = new Float32Array(uv.count * 3); for (let j = 0; j < uv.count; j++) an.set([n.x, n.y, n.z], j * 3); P.setAttribute('aN', new THREE.BufferAttribute(an, 3)); caps.push(P); id.push(i); b.pos = V(b.u, b.v, .012).applyMatrix4(M);
    });
    const tx = this.atlas = new THREE.CanvasTexture(a); tx.anisotropy = 8; this.uBt = { value: B.map(() => new THREE.Vector4()) }; this.atl = [g, a];
    const m = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: .42, metalness: .05 }); lit(m, { grain: .03, u: { uBt: this.uBt, uAt: { value: tx } }, vp: `attribute float aId; attribute vec3 aN; uniform vec4 uBt[${B.length}]; varying vec2 vAt; varying vec4 vBt;`, vm: 'vBt=uBt[int(aId+.5)]; vAt=uv; transformed-=aN*max(0.,-vBt.w)*.006;', fp: 'uniform sampler2D uAt; varying vec2 vAt; varying vec4 vBt;', fm: 'totalEmissiveRadiance+=vBt.rgb*(texture2D(uAt,vAt).r+max(0.,vBt.w)*.16);' });
    const cg = mergeGeometries(caps.map(q => { q.computeBoundingSphere(); return q; }), false); this.caps = this.add(cg, m);
    // chaves
    const bat = merge([T(cyl(.0062, .004, .026, 14), [0, .013, 0]), T(new THREE.SphereGeometry(.0062, 14, 8), [0, .026, 0])]), base = merge([T(cyl(.0095, .0105, .006, 6), [0, .002, 0]), T(cyl(.0068, .0072, .01, 16), [0, .005, 0])]); const R = rng(77), deco = [], TG = [...SW];
    for (let i = 0; i < 6; i++) TG.push({ p: 'E', u: -.13 + i * .052, v: -.2, st: R() < .6 ? 1 : 0 }, { p: 'D', u: -.13 + i * .052, v: -.2, st: R() < .6 ? 1 : 0 }); this.tg = TG;
    this.bats = new THREE.InstancedMesh(bat, this.M.alu, TG.length); this.bats.frustumCulled = false; this.group.add(this.bats); this.add(TG.map(t => { t.pos = V(t.u, t.v, .02).applyMatrix4(PAN[t.p].m); t.a = 0; return on(PAN[t.p].m, base, t.u, t.v, 0, [PI / 2, 0, 0]); }), this.M.blk);
    // guardas, botões giratórios, disjuntores e teclado numérico
    const kn = merge([T(cyl(.0125, .0145, .016, 24), [0, .008, 0]), T(cyl(.018, .019, .004, 24), [0, .002, 0]), T(box(.003, .004, .012), [0, .017, -.006])]), br = T(cyl(.0052, .0058, .012, 12), [0, .006, 0]), K = [], BR = [], KB = [];
    for (const [q, u, v, r] of [['P', .06, -.095, .4], ['P', .125, -.095, -1.1], ['E', -.14, -.29, 1], ['E', -.07, -.29, -.6], ['E', 0, -.29, 2.2], ['D', 0, -.29, -.4], ['D', .07, -.29, .9], ['D', .14, -.29, -2], ['O', .29, .085, .5], ['O', .29, -.035, -1.4]]) K.push(on(PAN[q].m, T(kn, [0, 0, 0], [0, r, 0]), u, v, 0, [PI / 2, 0, 0]));
    for (const q of ['E', 'D']) for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) BR.push(on(PAN[q].m, br, -.14 + i * .035, -.345 - j * .032, R() < .06 ? .005 : 0, [PI / 2, 0, 0])); for (let i = 0; i < 14; i++) BR.push(on(PAN.O.m, br, -.26 + i * .04, -.135, 0, [PI / 2, 0, 0]));
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) KB.push(on(PAN.D.m, rb(.03, .026, .012, .005), .06 + i * .037, -.02 - j * .033, .004)); this.add([...K, ...KB], this.M.blk); this.add(BR, this.M.body);
    // mostradores redondos
    const bz = new THREE.LatheGeometry([[.0635, 0], [.066, .009], [.0625, .0125], [.0565, .011], [.0555, .002]].map(q => new THREE.Vector2(...q)), 48), nd = merge([T(rb(.0034, .05, .0016, .0008), [0, .019, .0055]), T(rb(.006, .016, .0016, .0012), [0, -.011, .0055])]);
    this.add(GAU.map(q => on(PAN.C.m, bz, q.u, q.v, 0, [PI / 2, 0, 0])), this.M.alu); this.add(GAU.map(q => on(PAN.C.m, cyl(.0075, .008, .008, 20), q.u, q.v, .005, [PI / 2, 0, 0])), this.M.blk);
    this.nm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .42, .08) }); this.ned = GAU.map(q => { const e = new THREE.Mesh(nd, this.nm); e.matrixAutoUpdate = false; e.frustumCulled = false; e.userData.ns = 1; this.group.add(e); q.a = q.val(this); return e; });
  }
  faces() { // serigrafia dos painéis: a mesma arte serve de cor e de luz de fundo
    const S = 1.75; this.fm = []; const mk = (P, col, draw) => {
      const art = back => { const c = canvas(P.w * 1000 * S, P.h * 1000 * S), g = c.getContext('2d'); g.fillStyle = back ? '#000' : col; g.fillRect(0, 0, c.width, c.height); g.setTransform(S, 0, 0, S, c.width / 2, c.height / 2); const ink = back ? '#fff' : '#d9d6cd';
        const t = (s, u, v, z = 8, al = 'center', w = 600, k = ink) => { g.fillStyle = k; g.font = `${w} ${z}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, u * 1000, -v * 1000); }, l = (...p) => { g.strokeStyle = back ? '#555' : 'rgba(217,214,205,.42)'; g.lineWidth = .7; g.beginPath(); p.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u * 1000, -v * 1000)); g.stroke(); }, r = (u, v, w, h, f) => { g.fillStyle = f; g.fillRect(u * 1000, -v * 1000, w * 1000, h * 1000); };
        draw({ g, t, l, r, back }); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
      const m = std('#fff', .66, .15, { map: art(0), emissiveMap: art(1), emissive: new THREE.Color(1, .72, .42) }, { grain: .06 }); this.fm.push(m); const G = new THREE.PlaneGeometry(P.w - .012, P.h - .01); { const q = G.attributes.uv; for (let i = 0; i < 4; i++) q.setXY(i, .5 + (q.getX(i) - .5) * (1 - .012 / P.w), .5 + (q.getY(i) - .5) * (1 - .01 / P.h)); } G.translate(0, 0, .0004); G.applyMatrix4(P.m); this.add(G, m); };
    const dark = '#343940';
    mk(PAN.C, dark, ({ g, t, back }) => { for (const q of GAU) { const x = q.u * 1000, y = -q.v * 1000, an = v => A0 + AR * (v - q.a0) / (q.b - q.a0); q.a0 = q.a0 ?? q.st0 ?? (q.t === 'CASCO' ? -2 : 0); if (!back) { g.fillStyle = '#08090b'; g.beginPath(); g.arc(x, y, 57, 0, 7); g.fill(); }
        g.lineWidth = 3.2; g.strokeStyle = back ? '#a22' : '#c8321c'; g.beginPath(); g.arc(x, y, 50, -an(q.red[0]), -an(q.red[1])); g.stroke(); const N = (q.b - q.a0) / q.st; for (let i = 0; i <= N * 4; i++) { const a = -an(q.a0 + i * q.st / 4), big = i % 4 === 0; g.strokeStyle = back ? '#fff' : '#eee'; g.lineWidth = big ? 1.5 : .7; g.beginPath(); g.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52); g.lineTo(x + Math.cos(a) * (big ? 43 : 47), y + Math.sin(a) * (big ? 43 : 47)); g.stroke(); if (big) { g.fillStyle = back ? '#fff' : '#eee'; g.font = `400 8.5px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.a0 + i / 4 * q.st, x + Math.cos(a) * 34, y + Math.sin(a) * 34); } }
        t(q.t, q.u, q.v - .031, 7.2, 'center', 600, back ? '#fff' : '#eee'); t(q.un, q.u, q.v - .042, 6, 'center', 400, back ? '#999' : '#aaa'); } });
    mk(PAN.L, dark, ({ t }) => { t('VOO', -.245, .183, 8, 'left'); t('ANDORINHA  VX-01', .245, .183, 6.5, 'right', 400); }); mk(PAN.R, dark, ({ t }) => { t('SISTEMAS', -.245, .183, 8, 'left'); t('SUPORTE DE VIDA  REATOR  CASCO', .245, .183, 6.5, 'right', 400); });
    mk(PAN.P, dark, ({ t, l }) => { t('ALVO', -.18, .206, 8, 'left'); t('NAVEGAÇÃO', -.18, -.018, 7, 'left'); l([-.115, -.018], [.18, -.018]); t('BRILHO', .06, -.123, 6); t('CONTR.', .125, -.123, 6); for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) t('•', -.05 + j * .0078, -.15 - i * .006, 5, 'center', 600, '#090a0b'); });
    const con = (n, more) => ({ t, l, r, back }) => { t(n, -.19, .435, 8, 'left'); l([-.19, .42], [.19, .42]); ['ANT 1', 'ANT 2', 'RCS A', 'RCS B', 'BUS 1', 'BUS 2'].forEach((s, i) => t(s, -.13 + i * .052, -.173, 6)); t('DISJUNTORES', -.155, -.322, 6.5, 'left'); l([-.075, -.322], [.16, -.322]); more({ t, l, r, back }); };
    mk(PAN.E, dark, con('POTÊNCIA', ({ t, l }) => { for (let i = 0; i <= 10; i++) { const v = .115 + i * .021; l([-.012, v], [i % 5 ? 0 : .008, v]); if (i % 5 === 0) t(i * 10, -.024, v, 6.5, 'right'); } t('MOTOR E', .02, .085, 6); t('MOTOR D', .078, .085, 6); t('IMPULSO', .14, .085, 6); t('MÁX', .049, .345, 6.5); t('GANHO', -.14, -.262, 6); t('MISTURA', -.07, -.262, 6); t('ESTAB.', 0, -.262, 6); }));
    mk(PAN.D, dark, con('ATITUDE', ({ t }) => { t('ROLAGEM  ARFAGEM  GUINADA', -.05, .115, 6.5); t('CÓDIGO', .097, .012, 6.5); t('RÁDIO', 0, -.262, 6); t('CANAL', .07, -.262, 6); t('VOLUME', .14, -.262, 6); t('CAUTELA', -.12, -.02, 7, 'center', 600, '#ffb469'); t('Desligar a pressurização', -.12, -.036, 5.6, 'center', 400); t('só com o traje fechado.', -.12, -.047, 5.6, 'center', 400); }));
    mk(PAN.O, dark, ({ t, l }) => { for (const s of SW) { t(s.txt, s.u, s.v + .034, 7.5); t('LIGA', s.u + .02, s.v + .012, 5, 'left', 400); t('DESL', s.u + .02, s.v - .012, 5, 'left', 400); } t('SUPORTE DE VIDA', -.29, .15, 7.5, 'left'); l([-.2, .15], [.3, .15]); t('LUZES', -.29, .025, 7.5, 'left'); l([-.245, .025], [.3, .025]); t('DISJUNTORES', -.29, -.108, 7, 'left'); l([-.215, -.108], [.3, -.108]); });
  }
  displays() {
    const D = this.D = {}, bez = [], mk = (k, p, u, v, w, h, px, draw) => { const c = canvas(px, px * h / w), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = std('#030405', .16, 0, { emissiveMap: t, emissive: new THREE.Color(1, 1, 1) }, { grain: 0, wear: 0 }); const g = new THREE.PlaneGeometry(w, h); g.translate(u, v, .003); g.applyMatrix4(PAN[p].m); this.add(g, m).castShadow = false; bez.push(on(PAN[p].m, ring(w, h, .011, .009, .01), u, v, 0)); D[k] = { c, x: c.getContext('2d', { willReadFrequently: true }), t, m, draw }; };
    mk('voo', 'L', 0, .015, .44, .285, 720, drawFlight); mk('nav', 'C', 0, .015, .52, .285, 832, drawNav); mk('sis', 'R', 0, .015, .44, .285, 720, drawShip); mk('alvo', 'P', 0, .092, .36, .19, 672, drawTarget); this.add(bez, this.M.blk);
    // visor de vidro: colimado, o horizonte desenhado cai sobre o horizonte real
    // fica na camada 1, pintada depois da atmosfera; senão a névoa o cobre
    const W = .66, H = .4, Z = -.93, c = canvas(800, 485), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), e = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); e.position.set(0, .085, Z); e.renderOrder = 30; e.userData.ns = 1; e.layers.set(1); const hud = this.hud = new THREE.Group(); this.group.add(hud); hud.add(e); D.vis = { c, x: c.getContext('2d', { willReadFrequently: true }), t, m, e, draw: drawGlass, k: c.height / H * (EZ - Z), y0: c.height / 2 - (EYE - .085) * c.height / H };
    this.gls = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#020504', transparent: true, opacity: .34, depthWrite: false })); this.gls.position.copy(e.position); this.gls.position.z -= .002; this.gls.renderOrder = 29; this.gls.userData.ns = 1;
    const fr = [T(rb(W + .03, .014, .02, .005), [0, .085 - H / 2 - .004, Z]), T(rb(.2, .035, .08, .01), [0, -.128, Z + .005])]; for (const s of [1, -1]) fr.push(T(rb(.0028, H, .006, .001), [s * (W / 2 + .002), .085, Z]), T(rb(.014, .06, .014, .004), [s * .1, -.12, Z])); this.frm = this.add(fr, this.M.blk); this.gls.layers.set(1); this.hud.add(this.gls);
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
    this.vs = near && g.upv ? g.vel.dot(g.upv) : 0; const lo = g.alt; this.prox = g.mode === 'fly' && near && this.vs < -25 && lo / -this.vs < 6 && lo < 5e4;
    const A = this.alarms = []; const w = (x, n, t) => { if (x) A.push([t, n]); }; w(this.press < 80, 3, 'Pressão da cabine baixa'); w(this.prox, 3, 'Solo próximo'); w(this.hull > 420, 3, 'Casco superaquecido'); w(this.o2 < 18, 2, 'Oxigênio baixo'); w(this.co2 > 1, 2, 'Gás carbônico alto'); w(this.temp < 8, 2, 'Cabine fria demais'); w(this.temp > 35, 2, 'Cabine quente demais'); w(this.react > 1, 2, 'Reator acima do limite'); w(this.hull > 180 && this.hull <= 420, 1, 'Casco aquecendo'); w(ps > 1000, 1, 'Pressão externa extrema'); w(!s.press && this.press >= 80, 1, 'Pressurização desligada');
    const n = A.filter(a => a[1] > 1).length; if (n !== this.nA) { if (n > (this.nA || 0)) this.mute = false; this.nA = n; }
    if ((this.ht = (this.ht || 0) + dt) > .5) { this.ht = 0; this.hist.push([this.react, this.press]); if (this.hist.length > 90) this.hist.shift(); }
  }
  // o que está no centro da visão quando se olha em volta
  aim(g) {
    this.hover = null; if (!g.cock || !(g.freeCam || g.mode === 'landed') || g.blend > 0) return; const e = V(0, EYE, EZ), f = V(0, 0, -1).applyQuaternion(g.shipQ.clone().invert().multiply(g.camQ)); let best = .05;
    for (const b of [...B, ...SW]) { if (b.lamp) continue; const a = b.pos.clone().sub(e).normalize().angleTo(f); if (a < best) { best = a; this.hover = b; } }
  }
  press1(g, ui) { const b = this.hover; if (!b) return; b.dn = .16; g.snd.fx('click'); if (b.sw) { if (b.k === 'lamp') g.lampOn = !g.lampOn; else this.sw[b.k] ^= 1; } else b.fn(g, ui, this); }
  label(g) { const b = this.hover; return b ? b.name + (b.sw ? (this.sw[b.k] ? ': ligado' : ': desligado') : '') : ''; }
  update(g, dt, vis) {
    this.sim(g, dt); if (!vis) { this.hover = null; return; } const t = g.t, s = this.sw, F = g.frame;
    if (this.alarms.some(a => a[1] > 1) && !this.mute && (this.beepT -= dt) < 0) { this.beepT = 1.1; g.snd.fx('alarm'); }
    this.group.updateWorldMatrix(true, false); LU.uCabM.value.copy(this.group.matrixWorld).invert(); const br = [1, .6, .28][this.dim], day = g.day || 0; LU.uScr.value.setRGB(.52, .62, .74).multiplyScalar(br * (1 + day)); LU.uDome.value = lerp(LU.uDome.value, s.dome ? 1.7 : .42, damp(6, dt)); this.strip.material.color.setRGB(1, .82, .6).multiplyScalar(.1 + LU.uDome.value * 1.2);
    const w = g.warp || 0, fl = .7 + .3 * Math.sin(t * 23) * Math.sin(t * 7.3); LU.uOut.value.setRGB(.35, .5, 1).multiplyScalar(w * fl * 1.1 + (g.charge || 0) * .15);
    const bk = s.back ? .5 + day * .4 : 0; for (const m of this.fm) m.emissiveIntensity = bk; this.nm.color.setRGB(1.5, .42, .08).multiplyScalar(s.back ? 1 : .35);
    const blink = t % .7 < .4 ? 1 : 0; B.forEach((b, i) => { const l = b.lit(g, this), o = l === 2 ? blink : l, h = this.hover === b ? 1 : 0, q = this.uBt.value[i]; b.dn = Math.max(0, (b.dn || 0) - dt); const idle = b.lamp ? .035 : s.back ? .34 + day * .3 : .1, k = o ? 1.25 + day * .7 : idle, c = o ? b.col : [.8, .78, .72]; q.set(c[0] * k + h * .5, c[1] * k + h * .32, c[2] * k + h * .1, b.dn > 0 ? -1 : o ? 1 : h * .5); });
    const m4 = new THREE.Matrix4(), tr = new THREE.Matrix4(); this.tg.forEach((q, i) => { const a = (q.k ? s[q.k] : q.st) ? -.42 : .42; q.a += (a - q.a) * damp(22, dt); m4.copy(PAN[q.p].m).multiply(tr.makeTranslation(q.u, q.v, .004)).multiply(tr.makeRotationX(PI / 2 + q.a)); if (this.hover === q) m4.scale(V(1.25, 1.25, 1.25)); this.bats.setMatrixAt(i, m4); }); this.bats.instanceMatrix.needsUpdate = true;
    GAU.forEach((q, i) => { const lo = q.a0 ?? 0, v = clamp(q.val(this), lo, q.b); q.a += (v - q.a) * damp(7, dt); const jit = Math.sin(t * 31 + i * 9) * .004 * (1 + g.shake * 6); this.ned[i].matrix.copy(PAN.C.m).multiply(tr.makeTranslation(q.u, q.v, .002)).multiply(tr.makeRotationZ(A0 + AR * (q.a - lo) / (q.b - lo) - PI / 2 + jit)); });
    const th = clamp(g.thr, -.25, 1); this.lv = lerp(this.lv ?? 0, th, damp(9, dt)); this.lev.forEach((l, i) => l.rotation.x = .5 - this.lv * 1.05 + (i ? -1 : 1) * (g.yr || 0) * .06); this.lev3.rotation.x = .5 - (g.boost || 0) * .95;
    const k = g.keys, rl = (k.KeyQ ? 1 : 0) - (k.KeyE && !g.scanning ? 1 : 0), pt = clamp((g.pr || 0), -1, 1); this.sx = lerp(this.sx || 0, pt * .22, damp(10, dt)); this.sz = lerp(this.sz || 0, (g.yr || 0) * .26 + rl * .24, damp(10, dt)); this.stick.rotation.set(this.sx, 0, this.sz);
    const D = this.D, go = q => { q.draw(q.x, q.c.width, q.c.height, g, this, q); q.t.needsUpdate = true; }; D.vis.e.visible = this.gls.visible = this.frm.visible = !!s.glass; if (s.glass) { if (F % 2 === 0 || this.first) go(D.vis); const pl = g.nb && !g.nb.isStar && g.alt < g.nb.R * 4 ? 1 : 0; this.gb = lerp(this.gb ?? 1, .95 + Math.max(day, pl * .9) * 1.5, damp(2, dt)); D.vis.m.color.setScalar(this.gb * br * (1 + day)); this.gls.material.opacity = .25 + .3 * Math.max(day, pl * .4); }
    const o = ['voo', 'nav', 'voo', 'sis', 'nav', 'voo', 'alvo', 'nav']; if (this.first) { for (const q in D) go(D[q]); this.first = false; } else if (F % 2) go(D[o[(F >> 1) % o.length]]); for (const q of ['voo', 'nav', 'sis', 'alvo']) D[q].m.emissiveIntensity = (1.15 + day * .6) * br;
  }
  // a cabine tapa o sol? (para o reflexo de lente)
  blocks(d) { const h = Math.hypot(d.x, d.z); if (d.y / h < -.2) return true; if (d.z > 0) { const t = .85 / d.z; if (Math.abs(d.x * t) < 1.1 && d.y * t < 1) return true; } if (d.y > 0) { const t = .85 / d.y, z = d.z * t; if (z > -.4 && Math.abs(d.x * t) < .4) return true; } return false; }
}
