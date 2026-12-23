// Modelos 3D construídos por código.
import * as THREE from 'three';
import { mergeGeometries } from 'three/utils/BufferGeometryUtils.js';
import { rng } from './noise.js';
import { FIN, GLOWS, PAINT0 } from './items.js';
import { LOGV, LOGF, N3, ADD, PRE, MIX } from './glsl.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const M4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...(Array.isArray(s) ? s : [s, s, s])));
const prep = g => { g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; };
export const T = (g, p, r, s) => { g = prep(g.clone()); g.applyMatrix4(M4(p, r, s)); return g; };
export const merge = a => mergeGeometries(a.map(prep), false);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 32, o = false) => new THREE.CylinderGeometry(a, b, h, n, 1, o), sph = (r, a = 32, b = 20) => new THREE.SphereGeometry(r, a, b);
const lathe = (p, n = 48) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n);

// superfície lofted ao longo de z: seções {z,w,h,y,n,x}; suavizada por Catmull-Rom
// cúpula da nave; a cabine por dentro (cockpit.js) nasce deste mesmo perfil, por isso as duas têm o mesmo bico
export const CAN = [{ z: -6.5, w: .18, h: .06, y: .4, n: 2 }, { z: -5.6, w: .7, h: .48, y: .56, n: 2.1 }, { z: -4.8, w: 1.02, h: .84, y: .66, n: 2.2 }, { z: -4, w: 1.14, h: 1.07, y: .76, n: 2.25 }, { z: -3.1, w: 1.12, h: 1.07, y: .8, n: 2.25 }, { z: -2.2, w: .9, h: .8, y: .94, n: 2.2 }, { z: -1.3, w: .48, h: .4, y: 1.2, n: 2.2 }];
export function loft(sec, { seg = 40, rings = 60, cap = true, scaleUV = .12 } = {}) {
  const P = [], U = [], I = [], cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const at = t => { const f = t * (sec.length - 1), i = Math.min(sec.length - 2, Math.floor(f)), k = f - i, g = q => sec[Math.max(0, Math.min(sec.length - 1, q))], o = {}; for (const p of ['z', 'w', 'h', 'y', 'n', 'x']) { const v = q => g(q)[p] ?? (p === 'n' ? 2 : 0); o[p] = cr(v(i - 1), v(i), v(i + 1), v(i + 2), k); } o.w = Math.max(.002, o.w); o.h = Math.max(.002, o.h); return o; };
  for (let j = 0; j <= rings; j++) { const s = at(j / rings); for (let i = 0; i <= seg; i++) { const a = i / seg * 2 * PI, c = Math.cos(a), n = Math.sin(a), e = 2 / s.n; P.push(s.x + Math.sign(c) * Math.pow(Math.abs(c), e) * s.w, s.y + Math.sign(n) * Math.pow(Math.abs(n), e) * s.h, s.z); U.push(i / seg * 2, s.z * scaleUV); } }
  const W = seg + 1; for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; I.push(a, b, c, b, d, c); }
  if (cap) for (const j of [0, rings]) { const s = at(j / rings), c = P.length / 3; P.push(s.x, s.y, s.z); U.push(.5, .5); for (let i = 0; i < seg; i++) { const a = j * W + i; j ? I.push(a, a + 1, c) : I.push(a + 1, a, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j <= rings; j++) { const a = j * W, b = a + seg, n = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  return g;
}
function plate(pts, th, bevel = .04) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }); g.translate(0, 0, -th / 2); return g; }

const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const cTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
let panels;
function panelTex() { // linhas de painel, rebites, desgaste
  if (panels) return panels; const S = 1024, r = rng(7), cells = [];
  const cut = (x, y, w, h, d) => { if (d < 1 || (w < 130 && h < 130) || (d < 4 && r() < .12)) { cells.push([x, y, w, h, r()]); return; } if (w > h) { const k = Math.round(w * (.3 + r() * .4) / 16) * 16; cut(x, y, k, h, d - 1); cut(x + k, y, w - k, h, d - 1); } else { const k = Math.round(h * (.3 + r() * .4) / 16) * 16; cut(x, y, w, k, d - 1); cut(x, y + k, w, h - k, d - 1); } };
  cut(0, 0, S, S, 7);
  const col = canvas(S, S, g => { for (const [x, y, w, h, k] of cells) { const v = 226 + k * 29 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h); } g.strokeStyle = 'rgba(40,42,48,.55)'; g.lineWidth = 2; for (const [x, y, w, h] of cells) g.strokeRect(x, y, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,55,50,${r() * .08})`; const l = 20 + r() * 130; g.fillRect(r() * S, r() * S, 1 + r() * 3, l); } });
  const bmp = canvas(S, S, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); for (const [x, y, w, h, k] of cells) { const v = 120 + k * 16 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h); g.fillStyle = '#5a5a5a'; for (let a = 10; a < w - 6; a += 16) { g.fillRect(x + a, y + 6, 2, 2); g.fillRect(x + a, y + h - 8, 2, 2); } } g.strokeStyle = '#000'; g.lineWidth = 3; for (const [x, y, w, h] of cells) g.strokeRect(x, y, w, h); });
  const rou = canvas(S, S, g => { for (const [x, y, w, h, k] of cells) { const v = 130 + k * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h); } });
  const nor = canvas(S, S, (g, W) => { const a = bmp.getContext('2d').getImageData(0, 0, S, S).data, o = g.createImageData(S, S), H = (x, y) => a[((y & W - 1) * W + (x & W - 1)) * 4] / 255; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * 1.6, dy = (H(x, y + 1) - H(x, y - 1)) * 1.6, l = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4; o.data[i] = (dx * l * .5 + .5) * 255; o.data[i + 1] = (-dy * l * .5 + .5) * 255; o.data[i + 2] = (l * .5 + .5) * 255; o.data[i + 3] = 255; } g.putImageData(o, 0, 0); });
  return panels = { map: cTex(col), normalMap: cTex(nor, false), roughnessMap: cTex(rou, false) };
}
const mat = (color, rough, metal, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o });

// ─── chama de motor ──────────────────────────────────────────────────
export class Plume {
  constructor(n3, r, len, { c1 = [1, .55, .2], c2 = [1, .85, .6], pow = 6, dia = 1 } = {}) {
    this.r = r; this.len = len; this.u = { uN3: { value: n3 }, uT: { value: 0 }, uK: { value: 0 }, uVac: { value: 0 }, uC1: { value: V(...c1) }, uC2: { value: V(...c2) }, uPow: { value: pow }, uDia: { value: dia } };
    const g = new THREE.CylinderGeometry(1, 1, 1, 40, 40, true); g.translate(0, -.5, 0);
    const m = new THREE.ShaderMaterial({ uniforms: this.u, ...ADD, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uVac,uK; varying vec3 q; varying vec3 n,v; ${LOGV}
        void main(){ q=position; float a=-position.y; float w=mix(1.-a*.55+sin(a*3.14)*.12, 1.+2.6*pow(a,.7), uVac); vec3 p=position; p.xz*=w; vec4 mv=modelViewMatrix*vec4(p,1.); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `${LOGF}\n${N3} uniform float uT,uK,uVac,uPow,uDia; uniform vec3 uC1,uC2; varying vec3 q,n,v;
        void main(){\n#include <logdepthbuf_fragment>\n float a=clamp(-q.y,0.,1.); float f=clamp(abs(dot(normalize(n),normalize(v))),0.,1.); float nz=.5+.5*n3(vec3(q.xz*.45,a*1.1+uT*3.2)).g+.4*n3(vec3(q.xz*.9,a*2.4+uT*5.)).b;
        float body=pow(f,mix(1.2,2.2,uVac))*pow(max(1.-a,0.),mix(1.3,2.4,uVac)); float dia=(1.-uVac)*uDia*pow(.5+.5*cos(a*44.),6.)*exp(-a*3.2)*pow(f,5.)*2.; vec3 c=mix(uC1,uC2,clamp(pow(f,3.)*(1.-a)*1.6+dia,0.,1.));
        gl_FragColor=vec4(c*(body*(.45+nz)+dia)*uPow*uK*mix(1.,.45,uVac),1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.visible = false; this.set(0, 0, 0);
  }
  set(k, t, vac = 0) { this.u.uK.value = k; this.u.uT.value = t; this.u.uVac.value = vac; this.mesh.visible = k > .01; this.mesh.scale.set(this.r, this.len * (.35 + .65 * k) * (1 + vac * .8), this.r); }
}

// ─── nave "Andorinha" ────────────────────────────────────────────────  frente = -Z
export function buildShip(n3) {
  const G = new THREE.Group(), pt = panelTex();
  const phy = (c, r, m) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, clearcoat: .35, clearcoatRoughness: .25, ...pt }), hull = phy('#e9e6df', .5, .22), dark = mat('#26282d', .5, .6, { ...pt }), acc = phy('#e2611c', .5, .2), metal = mat('#8d9096', .32, .95), glass = new THREE.MeshPhysicalMaterial({ color: '#0a1016', roughness: .06, metalness: .3, clearcoat: 1, clearcoatRoughness: .03 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, .7, 1) }), nav = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) });
  const body = loft([{ z: -8.6, w: .05, h: .04, y: -.28 }, { z: -8, w: .42, h: .26, y: -.24, n: 2.2 }, { z: -6, w: 1.0, h: .66, y: -.08, n: 2.5 }, { z: -3.4, w: 1.45, h: 1.05, y: .08, n: 2.7 }, { z: 0, w: 1.75, h: 1.25, y: .16, n: 3 }, { z: 3, w: 1.7, h: 1.18, y: .2, n: 3 }, { z: 5.2, w: 1.35, h: .92, y: .24, n: 2.8 }, { z: 6.2, w: 1.05, h: .7, y: .26, n: 2.6 }], { seg: 56, rings: 90 });
  const belly = loft([{ z: -5.2, w: .3, h: .06, y: -.72, n: 3 }, { z: -3, w: 1.25, h: .26, y: -.86, n: 4 }, { z: 2, w: 1.7, h: .32, y: -.92, n: 4 }, { z: 5, w: 1.1, h: .18, y: -.6, n: 3 }], { rings: 40 });
  const canopy = loft(CAN, { rings: 56 }) /* envolve a cabine: teto a 1,83 m por fora, 1,78 m por dentro */;
  const spine = loft([{ z: -2.6, w: .4, h: .26, y: 1.34 }, { z: -1, w: .62, h: .42, y: 1.32, n: 3 }, { z: 3, w: .55, h: .4, y: 1.3, n: 3 }, { z: 5.8, w: .26, h: .2, y: 1, n: 3 }], { rings: 30 });
  const frame = [-4.85, -3.85, -2.75].map((z, i) => T(new THREE.TorusGeometry(1, .034, 8, 56), [0, [.655, .77, .845][i], z], [0, 0, 0], [[1.035, .85, 1], [1.17, 1.1, 1], [1.08, .99, 1]][i]));
  const wing = [[0, 0], [4.4, 2.9], [4.4, 4.5], [3.6, 4.9], [0, 4.4]], wg = plate(wing, .14, .07), flap = plate([[1.2, 4.55], [3.5, 4.95], [3.45, 5.4], [1.2, 5.1]], .08, .03);
  const w1 = [], a1 = [], d1 = [], m1 = [];
  for (const s of [1, -1]) {
    const tf = g => { g = prep(g.clone()); g.applyMatrix4(new THREE.Matrix4().makeRotationX(PI / 2)); g.applyMatrix4(M4([1.3, -.15, -1.6], [0, 0, -.07])); if (s < 0) { g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); const p = g.attributes; for (const k of ['position', 'normal', 'uv']) { const a = p[k], z = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < z; j++) { const t = a.array[(i + 1) * z + j]; a.array[(i + 1) * z + j] = a.array[(i + 2) * z + j]; a.array[(i + 2) * z + j] = t; } } } return g; };
    w1.push(tf(wg)); d1.push(tf(flap));
    const lead = plate([[.4, .2], [4.42, 2.86], [4.42, 3.2], [.4, .62]], .17, .06); a1.push(tf(lead));
    const fin = loft([{ z: 1.1, w: .03, h: .3, y: 0, n: 3 }, { z: 2.4, w: .09, h: .95, y: .12, n: 3 }, { z: 3.6, w: .07, h: 1.3, y: .35, n: 3 }], { rings: 14, seg: 24 }); w1.push(T(fin, [5.72 * s, -.28, .1], [0, 0, -.16 * s]));
    // nacele
    const nac = loft([{ z: -2.2, w: .5, h: .5, n: 2.6 }, { z: -1.4, w: .74, h: .72, n: 2.8 }, { z: 1.6, w: .84, h: .8, n: 2.8 }, { z: 4.4, w: .74, h: .72, n: 2.4 }, { z: 5.3, w: .66, h: .66, n: 2 }], { rings: 40 }); w1.push(T(nac, [2.35 * s, .02, 1]));
    d1.push(T(cyl(.4, .46, .3, 32), [2.35 * s, .02, -1.25], [PI / 2, 0, 0])); a1.push(T(loft([{ z: -.9, w: .72, h: .7, n: 2.8 }, { z: -.86, w: .8, h: .78, n: 2.8 }, { z: -.4, w: .82, h: .79, n: 2.8 }, { z: -.36, w: .74, h: .72, n: 2.8 }], { rings: 24 }), [2.35 * s, .02, 1]));
    m1.push(T(lathe([[.42, 0], [.5, .15], [.6, .5], [.68, .95], [.72, 1], [.66, 1], [.56, .5], [.44, .12], [.3, .1]]), [2.35 * s, .02, 6.1], [PI / 2, 0, 0]));
    for (let k = 0; k < 4; k++) d1.push(T(box(.5, .05, .5), [1.05 * s, .98, .2 + k * .85], [0, 0, -.55 * s]));
    d1.push(T(box(.12, .1, 2.6), [1.75 * s, .52, 1.2], [0, 0, 0])); m1.push(T(cyl(.05, .05, .5, 8), [.62 * s, -.5, -7.1], [PI / 2, 0, 0]));
  }
  m1.push(T(lathe([[.3, 0], [.38, .15], [.5, .5], [.58, .8], [.52, .8], [.42, .4], [.2, .1]]), [0, .26, 6.0], [PI / 2, 0, 0])); d1.push(T(cyl(.02, .035, 1.3, 6), [0, 1.9, 3.4], [.35, 0, 0]), belly); m1.push(...frame);
  a1.push(T(box(.36, .06, 5), [0, 1.7, 1], [0, 0, 0]));
  const add = (g, m, sh = true) => { const e = new THREE.Mesh(g, m); e.castShadow = sh; e.receiveShadow = sh; G.add(e); return e; };
  add(merge([body, spine, ...w1]), hull); add(merge(d1), dark); add(merge(a1), acc); add(merge(m1), metal); add(prep(canopy), glass);
  // bocais acesos
  G.engGlow = new THREE.MeshBasicMaterial({ color: 0, map: cTex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(.35, '#cfe4ff'); q.addColorStop(.75, '#3a5a8a'); q.addColorStop(1, '#05070c'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); })) }); const eg = add(merge([2.35, -2.35].map(x => T(new THREE.CircleGeometry(.5, 32), [x, .02, 6.35], [0, 0, 0])).concat(T(new THREE.CircleGeometry(.36, 32), [0, .26, 6.3]))), G.engGlow, false);
  const L = (p, c) => { const e = new THREE.Mesh(sph(.06, 10, 8), nav(c)); e.position.set(...p); G.add(e); return e; };
  G.nav = [L([5.85, -.35, 2.3], [.1, 6, .8]), L([-5.85, -.35, 2.3], [8, .3, .2]), L([0, 2.45, 3.2], [6, 6, 7])];
  G.plumes = [[2.35, .02], [-2.35, .02]].map(([x, y]) => { const p = new Plume(n3, .55, 9, { c1: [.12, .38, 1], c2: [.65, .85, 1], pow: 7 }); p.mesh.position.set(x, y, 7); p.mesh.rotation.x = -PI / 2; G.add(p.mesh); return p; });
  // trem de pouso
  G.gear = new THREE.Group(); const gp = []; for (const [x, z] of [[0, -4.6], [2.35, 3], [-2.35, 3]]) gp.push(T(cyl(.09, .09, 1.5, 12), [x, -1.35, z]), T(cyl(.13, .13, .7, 12), [x, -.95, z]), T(cyl(.36, .46, .14, 20), [x, -2.12, z]), T(box(.07, 1.2, .07), [x, -1.2, z + .35], [.5, 0, 0]));
  const ge = new THREE.Mesh(merge(gp), metal); ge.castShadow = true; G.gear.add(ge); G.add(G.gear); G.gearH = 2.19;
  // pintura: cor, acabamento, padrão e brilho do motor
  const pu = { uPat: { value: 0 }, uPc: { value: new THREE.Color() }, uPd: { value: new THREE.Color() } }; hull.onBeforeCompile = s => { Object.assign(s.uniforms, pu); s.vertexShader = 'varying vec3 vPp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPp=position;'); s.fragmentShader = `varying vec3 vPp; uniform float uPat; uniform vec3 uPc,uPd; float hp(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float np(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.); return mix(mix(mix(hp(i),hp(i+e.yxx),f.x),mix(hp(i+e.xyx),hp(i+e.yyx),f.x),f.y),mix(mix(hp(i+e.xxy),hp(i+e.yxy),f.x),mix(hp(i+e.xyy),hp(i+e.yyy),f.x),f.y),f.z); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 p=vPp, tx=diffuseColor.rgb/max(diffuse,vec3(.02)); float a=0.,b=0.; if(uPat>.5&&uPat<1.5){ float x=abs(p.x); a=max(step(abs(x-.62),.13)*step(.2,p.y),max(step(abs(x-2.35),.13)*step(.3,p.y),step(abs(x-3.7),.18))); b=step(abs(x-.9),.05)*step(.2,p.y); } else if(uPat<2.5&&uPat>1.5) a=step(p.z+abs(p.x)*.7,-1.2); else if(uPat>2.5&&uPat<3.5) a=step(.5,fract((p.z+p.x*.9)*.24))*step(.4,p.z); else if(uPat>3.5){ float n=np(p*vec3(1.1,1.1,.8)+3.)*.7+np(p*2.7)*.3; a=step(.56,n); b=step(n,.36); } diffuseColor.rgb=mix(mix(diffuseColor.rgb,uPc*tx,a),uPd*tx,b); }`); };
  G.gc = [1, 1, 1]; G.setPaint = p => { p = { ...PAINT0, ...p }; const [, r, m, cc] = FIN[p.fin] || FIN.padrao; hull.color.set(p.hull); acc.color.set(p.acc); dark.color.set(p.dark); for (const q of [hull, acc]) { q.roughness = r; q.metalness = m; q.clearcoat = cc; } pu.uPat.value = p.pat; pu.uPc.value.set(p.acc); pu.uPd.value.set(p.dark); const g = GLOWS[p.glow] || GLOWS.azul; G.gc = g; for (const q of G.plumes) { q.u.uC1.value.set(...g); q.u.uC2.value.set(...g.map(v => .45 + v * .55)); } };
  G.eye = V(0, 1.02, -3.81); G.pm = { hull, acc }; G.ext = [...G.children]; // a cabine por dentro fica em cockpit.js
  return G;
}

// ─── foguete ─────────────────────────────────────────────────────────  topo = +Y
export function buildRocket(n3) {
  const R = new THREE.Group(), pt = panelTex(), wht = mat('#efede8', .5, .1, { ...pt }), blk = mat('#1b1c20', .55, .3), eng = mat('#5b5048', .4, .9), org = mat('#b8602c', .85, 0);
  const scaleUV = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
  const decal = (t, r, y, hh, arc, rot) => { const g = new THREE.CylinderGeometry(r, r, hh, 24, 1, true, -arc / 2, arc); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, ...MIX, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.y = y; m.rotation.y = rot; return m; };
  const nozzle = s => lathe([[.35, 0], [.45, -.3], [.75, -1.1], [1.05, -2.2], [1.12, -2.5], [1.04, -2.5], [.7, -1.1], [.3, -.2]].map(p => [p[0] * s, p[1] * s]), 36);
  const mk = (parts, y) => { const g = new THREE.Group(); for (const [ge, m] of parts) { const e = new THREE.Mesh(ge.length ? merge(ge) : ge, m); e.castShadow = e.receiveShadow = true; g.add(e); } g.position.y = y; R.add(g); return g; };
  // estágio 1 (0..46m)
  const e1 = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].map(([x, z]) => T(nozzle(1), [x, 0, z]));
  R.s1 = mk([[[T(scaleUV(cyl(4.2, 4.2, 44, 64), 6, 9), [0, 24, 0])], wht], [[T(cyl(4.26, 4.4, 2.4, 64), [0, 1.2, 0]), T(cyl(4.24, 4.24, 2.2, 64), [0, 45, 0]), T(cyl(4.23, 4.23, .5, 64), [0, 30, 0])], blk], [e1, eng]], 0);
  const vt = cTex(canvas(256, 2048, (g, w, h) => { g.fillStyle = '#1b1c20'; g.translate(w / 2, h / 2); g.rotate(-PI / 2); g.font = '600 200px "Encode Sans Expanded", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VAST', 0, 0, h * .96); }));
  for (const k of [.9, .9 + PI]) R.s1.add(decal(vt, 4.23, 18, 22, .66, k));
  const fl = cTex(canvas(512, 256, (g, w, h) => { g.fillStyle = '#009b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fedf00'; g.beginPath(); g.moveTo(w / 2, 22); g.lineTo(w - 36, h / 2); g.lineTo(w / 2, h - 22); g.lineTo(36, h / 2); g.fill(); g.fillStyle = '#002776'; g.beginPath(); g.arc(w / 2, h / 2, 58, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2 - 20, h / 2 + 120, 128, -1.95, -.86); g.stroke(); }));
  for (const k of [.9, .9 + PI]) R.s1.add(decal(fl, 4.23, 36.5, 3, 1.4, k));
  // boosters
  R.boost = [1, -1].map(s => { const g = mk([[[T(scaleUV(cyl(1.9, 1.9, 34, 40), 3, 7), [0, 18, 0]), T(lathe([[1.9, 0], [1.75, 1.8], [1.2, 3.8], [.5, 5.2], [0, 5.7]], 40), [0, 35, 0])], wht], [[T(cyl(1.95, 2.1, 2, 40), [0, 1.3, 0]), T(cyl(1.93, 1.93, .8, 40), [0, 28, 0]), T(box(1.2, .5, .5), [-s * 2, 30, 0]), T(box(1.2, .5, .5), [-s * 2, 5, 0])], blk], [[T(nozzle(1.25), [0, .2, 0])], eng]], 0); g.position.x = s * 6.25; return g; });
  // interestágio + estágio 2
  R.inter = mk([[[T(cyl(4.2, 4.2, 5, 64, true), [0, 2.5, 0])], blk]], 46);
  R.s2 = mk([[[T(scaleUV(cyl(4.2, 4.2, 15, 64), 6, 3), [0, 9, 0])], wht], [[T(cyl(4.24, 4.24, .7, 64), [0, 2, 0]), T(cyl(5.7, 4.2, 3.2, 64), [0, 18, 0])], blk], [[T(nozzle(1.5), [0, 1.6, 0])], eng]], 48);
  // coifa em duas metades
  const fp = [[5.7, 0], [5.72, 13], [5.4, 16.5], [4.4, 20.2], [2.8, 23], [1.2, 24.6], [0, 25]];
  R.fair = [0, PI].map(a => { const g = new THREE.LatheGeometry(fp.map(p => new THREE.Vector2(...p)), 40, a, PI); const m = wht.clone(); m.side = THREE.DoubleSide; const e = new THREE.Mesh(g, m); e.castShadow = true; const q = new THREE.Group(); q.add(e); if (!a || 1) q.add(decal(fl, 5.75, 9, 3.4, 1.15, a + PI / 2)); q.position.y = 67.6; R.add(q); return q; });
  R.shipY = 80.5;
  const P = (o, r, l, x, y, z, c) => { const p = new Plume(n3, r, l, c); p.mesh.position.set(x, y, z); o.add(p.mesh); return p; };
  const hot = { c1: [1, .42, .12], c2: [1, .82, .55], pow: 9, dia: .8 };
  R.pl1 = [P(R.s1, 3.9, 46, 0, -2.2, 0, hot)]; R.plB = R.boost.map(b => P(b, 1.8, 50, 0, -2.8, 0, hot)); R.pl2 = [P(R.s2, 1.7, 30, 0, -2, 0, { c1: [.35, .5, 1], c2: [1, .85, .8], pow: 3.4, dia: .4 })];
  return R;
}

export function buildPad() {
  const G = new THREE.Group(), con = mat('#8f8c86', .95, 0), st = mat('#6d2f1e', .7, .4), gr = mat('#9aa0a6', .5, .6), dk = mat('#33363b', .8, .3), wh = mat('#d9d7d0', .7, .1);
  const beam = (a, b, r) => { const d = V(...b).sub(V(...a)), g = prep(box(r, d.length(), r)); g.applyMatrix4(new THREE.Matrix4().compose(V(...a).addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1))); return g; };
  const c = [T(cyl(72, 80, 9, 64), [0, -3.9, 0]), T(box(18, 7, 18), [0, 3.7, 0]), T(box(17, 6, 190), [0, -2.35, 128]), T(box(26, 5, 700), [0, -2.1, 380]), T(box(330, 4, 170), [-260, -1.7, 335])];
  const s = [], w = 9, x0 = -23, H = 104;
  for (const [a, b] of [[0, 0], [w, 0], [0, w], [w, w]]) s.push(beam([x0 - a, 0, b - w / 2], [x0 - a, H, b - w / 2], .7));
  for (let y = 0; y < H; y += 8) { const p = [[x0, -w / 2], [x0 - w, -w / 2], [x0 - w, w / 2], [x0, w / 2]]; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; s.push(beam([a[0], y + 8, a[1]], [b[0], y + 8, b[1]], .4), beam([a[0], y, a[1]], [b[0], y + 8, b[1]], .28), beam([b[0], y, b[1]], [a[0], y + 8, a[1]], .28)); } }
  const m = [T(box(4.6, H, 4.6), [x0 - w / 2, H / 2, 0])]; const arms = []; for (const y of [22, 47, 66, 84]) { arms.push(T(box(17, 2.4, 2.6), [x0 + 8.5, y, 0]), T(box(1.6, 3.4, 4), [x0 + 17.4, y, 0])); }
  G.arms = new THREE.Group(); const am = new THREE.Mesh(merge(arms), gr); am.castShadow = true; G.arms.add(am); G.add(G.arms);
  const mast = []; for (const [x, z] of [[-62, 58], [62, 58], [0, -80]]) { for (let y = 0; y < 130; y += 10) { const r = 3.4 * (1 - y / 150), q = 3.4 * (1 - (y + 10) / 150); for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) mast.push(beam([x + a * r, y, z + b * r], [x + a * q, y + 10, z + b * q], .35), beam([x + a * r, y, z + b * r], [x - b * q, y + 10, z + a * q], .2)); } mast.push(T(cyl(.12, .3, 16, 8), [x, 138, z])); }
  const tk = []; for (const [x, z, r] of [[-105, -30, 11], [-128, -56, 11], [-98, -78, 9]]) { tk.push(T(sph(r, 40, 24), [x, r + 1, z])); for (let i = 0; i < 8; i++) mast.push(beam([x + Math.cos(i * .785) * r * .8, -4, z + Math.sin(i * .785) * r * .8], [x + Math.cos(i * .785) * r * .9, r, z + Math.sin(i * .785) * r * .9], .5)); }
  const bd = [T(box(70, 62, 48), [-330, 26, 420]), T(box(46, 14, 30), [-240, 3, 330]), T(box(80, 10, 26), [-300, 1, 250]), T(box(30, 20, 30), [-420, 6, 330])], bd2 = [T(box(16, 46, 1), [-330, 19, 395.6]), T(box(50, 3, 1), [-240, 6, 314.8]), T(box(72, 2.6, 1), [-300, 3, 236.8])];
  G.lights = []; const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.2, 6.5) }), lg = []; for (const [x, z] of [[-50, 40], [50, 40], [46, -46], [-50, -46]]) { lg.push(T(box(3, 2, .5), [x, 24, z], [0, Math.atan2(-x, -z), 0])); mast.push(beam([x, 0, z], [x, 24, z], .4)); } G.add(new THREE.Mesh(merge(lg), lm));
  for (const [g, mt] of [[c, con], [s, st], [m, dk], [mast, gr], [tk, wh], [bd, wh], [bd2, dk]]) { const e = new THREE.Mesh(merge(g), mt); e.castShadow = e.receiveShadow = true; G.add(e); }

  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, .4, .2) }); G.red = red; for (const p of [[x0 - w / 2, H + 1.4, 0], [-62, 146.5, 58], [62, 146.5, 58], [0, 146.5, -80]]) { const e = new THREE.Mesh(sph(.7, 10, 8), red); e.position.set(...p); G.add(e); }
  return G;
}

export function buildMonolith(n3) {
  const G = new THREE.Group(), u = { uN3: { value: n3 }, uT: { value: 0 }, uK: { value: .35 } }; G.u = u;
  const m = new THREE.Mesh(box(9, 20.25, 2.25), new THREE.MeshPhysicalMaterial({ color: '#030304', roughness: .16, metalness: .4, clearcoat: 1, clearcoatRoughness: .08 })); m.position.y = 9.6; m.castShadow = true; G.add(m);
  const g = new THREE.Mesh(box(9.03, 20.28, 2.28), new THREE.ShaderMaterial({ uniforms: u, ...ADD, depthWrite: false, vertexShader: `varying vec3 q,n; ${LOGV}\nvoid main(){ q=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `${LOGF}\n${N3} uniform float uT,uK; varying vec3 q,n; void main(){\n#include <logdepthbuf_fragment>\n if(abs(n.z)<.5) discard; vec2 c=q.xy/.62; vec2 i=floor(c),f=fract(c)-.5; float h=hash13(vec3(i,3.)); float on=step(.62,h)*step(abs(q.x),3.6)*step(abs(q.y),8.8); float r=length(f); float gl=mix(smoothstep(.06,.0,abs(r-.26))+smoothstep(.09,.05,r),max(smoothstep(.05,.0,abs(f.x))*step(abs(f.y),.36),smoothstep(.05,0.,abs(f.y-.2+h*.4))*step(abs(f.x),.3)),step(.8,h)); float w=.5+.5*sin(uT*1.1-i.y*.32+h*6.); float sc=smoothstep(.0,.12,uK-abs(fract(uT*.12)*24.-12.-q.y)*.05);
    gl_FragColor=vec4(vec3(1.,.62,.28)*(gl*on*(w*w*1.6*uK+sc*3.*uK)),1.); }` })); g.position.y = 9.6; G.add(g);
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(3, 1.2, 2600, 24, 1, true), new THREE.ShaderMaterial({ uniforms: u, ...ADD, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying float h; varying vec3 n,v; ${LOGV}\nvoid main(){ h=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`, fragmentShader: `${LOGF}\nvarying float h; varying vec3 n,v; uniform float uK; void main(){\n#include <logdepthbuf_fragment>\n float f=pow(abs(dot(normalize(n),normalize(v))),2.); gl_FragColor=vec4(vec3(1.,.6,.28)*f*pow(1.-h,1.6)*.55*uK,1.); }` })); bm.position.y = 1310; bm.frustumCulled = false; G.beam = bm; G.add(bm);
  return G;
}

export function buildApollo() { // estágio de descida + bandeira
  const G = new THREE.Group(), gold = mat('#b8862f', .35, .9), sil = mat('#a9acb0', .4, .8), wh = mat('#e8e8e8', .8, 0);
  const a = [T(cyl(2.1, 2.1, 1.7, 8), [0, 2.2, 0], [0, PI / 8, 0])], b = [T(lathe([[.3, .6], [.75, 0], [.7, 0], [.25, .6]], 24), [0, .75, 0])];
  for (let i = 0; i < 4; i++) { const t = i * PI / 2, c = Math.cos(t), s = Math.sin(t); b.push(T(cyl(.09, .09, 3.6, 8), [c * 2.9, 1.6, s * 2.9], [s * .55, 0, -c * .55]), T(cyl(.5, .5, .08, 20), [c * 3.85, .05, s * 3.85])); a.push(T(cyl(.11, .11, 1.5, 8), [c * 3.05, 1.35, s * 3.05], [s * .55, 0, -c * .55])); }
  for (let i = 0; i < 9; i++) b.push(T(box(.5, .04, .06), [3.35 - i * .1, .5 + i * .28, 0], [0, PI / 2, 0]));
  const f = canvas(256, 160, (g, w, h) => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#e9e6e2' : '#a83a3a'; g.fillRect(0, i * h / 13, w, h / 13 + 1); } g.fillStyle = '#3d4470'; g.fillRect(0, 0, w * .4, h * 7 / 13); g.fillStyle = '#eee'; for (let y = 0; y < 9; y++) for (let x = 0; x < 6; x++) g.fillRect(6 + x * 16 + (y % 2) * 8, 5 + y * 9, 3, 3); });
  b.push(T(cyl(.025, .025, 2.4, 8), [6.5, 1.2, 3]), T(cyl(.02, .02, 1.3, 8), [7.12, 2.35, 3], [0, 0, PI / 2])); const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .8, 8, 4), new THREE.MeshStandardMaterial({ map: cTex(f), side: THREE.DoubleSide, roughness: .9 })); fl.position.set(7.14, 1.92, 3); const p = fl.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * .05); fl.geometry.computeVertexNormals(); G.add(fl);
  for (const [g, m] of [[a, gold], [b, sil], [[T(box(.6, .5, .5), [-6, .3, 4]), T(box(.65, .02, .65), [-6.4, .5, 5.2], [.3, 0, 0])], wh]]) { const e = new THREE.Mesh(merge(g), m); e.castShadow = e.receiveShadow = true; G.add(e); } return G;
}
export function buildVoyager() {
  const G = new THREE.Group(), wh = mat('#dcdad4', .6, .1, { side: THREE.DoubleSide }), gd = mat('#d8a02c', .22, 1), dk = mat('#2c2d30', .6, .6), sl = mat('#a8a9ac', .4, .8);
  const dish = lathe([[0, 0], [.5, .05], [1, .2], [1.5, .48], [1.83, .78], [1.86, .8], [1.8, .8], [1, .26], [0, .06]], 64);
  for (const [g, m] of [[[T(dish, [0, .4, 0]), T(cyl(.18, .3, .5, 16), [0, 1.7, 0])], wh], [[T(cyl(.95, .95, .5, 10), [0, 0, 0]), T(cyl(.2, .2, 1.7, 14), [2.6, -.5, 0], [0, 0, 1.3])], dk], [[T(cyl(.31, .31, .03, 48), [.72, .02, .68], [PI / 2, 0, -.8 + PI / 2 - .78])], gd], [[T(cyl(.035, .035, 13, 8), [-6.8, -.2, 0], [0, 0, PI / 2]), T(cyl(.02, .02, 10, 6), [2, -3, 4], [.9, 0, .4]), T(cyl(.02, .02, 10, 6), [2, -3, -4], [-.9, 0, .4]), T(cyl(.05, .05, 2.4, 8), [1.6, -.2, 0], [0, 0, 1.3]), T(cyl(.05, .05, 2.4, 8), [-.4, -.2, -1.8], [PI / 2, 0, 0]), T(box(.7, .5, .6), [-.4, -.2, -3]), ...[0, 1, 2].map(i => T(cyl(.02, .02, 1.3, 6), [Math.cos(i * 2.1) * .5, 1.2, Math.sin(i * 2.1) * .5], [Math.sin(i * 2.1) * .4, 0, -Math.cos(i * 2.1) * -.4]))], sl]]) { const e = new THREE.Mesh(merge(g), m); e.castShadow = e.receiveShadow = true; G.add(e); } G.scale.setScalar(1.6); return G;
}

// ─── fumaça e faíscas ────────────────────────────────────────────────
export class Particles {
  constructor(n3, max = 2400) {
    this.max = max; this.n = 0; this.P = []; const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.attributes.position = q.attributes.position;
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4); for (const [k, v] of [['iA', this.a], ['iB', this.b], ['iC', this.c]]) { const at = new THREE.InstancedBufferAttribute(v, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); }
    this.u = { uN3: { value: n3 }, uSun: { value: V(0, 1, 0) }, uSunC: { value: V(3, 3, 3) }, uAmb: { value: V(.3, .3, .3) }, uUp: { value: V(0, 1, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, ...PRE, depthWrite: false,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 q; varying vec4 B,C; varying float D,S; ${LOGV}\nvoid main(){ q=position.xy; S=iA.w; B=iB; C=iC; vec4 mv=viewMatrix*vec4(iA.xyz+modelMatrix[3].xyz,1.); D=-mv.z; float c=cos(iB.x),s=sin(iB.x); mv.xy+=mat2(c,s,-s,c)*position.xy*iA.w; gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `${LOGF}\n${N3} uniform vec3 uSun,uSunC,uAmb,uUp; varying vec2 q; varying vec4 B,C; varying float D,S; void main(){\n#include <logdepthbuf_fragment>\n float r=length(q); if(r>1.) discard; float n=fbm4(vec3(q*.32,B.x*1.7+B.y*.25)); float a=smoothstep(1.,.2,r+n*.7)*smoothstep(1.,.65,r)*B.z; a*=smoothstep(S*.6+.5,S*2.2+4.,D); if(a<.004) discard; vec3 N=normalize(vec3(q*1.1+n3(vec3(q*.4,B.x)).xy*.8,.75)); vec3 L=(viewMatrix*vec4(uSun,0.)).xyz; float l=max(dot(N,L)*.65+.35,0.); vec3 c=C.rgb*(uSunC*l*.36+uAmb*.8); c+=vec3(1.,.42,.12)*C.a*(.6+n); gl_FragColor=vec4(c*a,a*B.w); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; g.instanceCount = 0;
  }
  add(p, v, size, life, col, o = {}) { if (this.P.length >= this.max) this.P.splice(0, 40); this.P.push({ p: p.clone(), v: v.clone(), s: size, g: o.grow ?? size, l: life, t: 0, r: Math.random() * 6.28, w: (Math.random() - .5) * .3, c: col, a: o.a ?? .5, h: o.hot ?? 0, d: o.drag ?? .6, k: o.solid ?? 1, floor: o.floor, up: o.up }); }
  update(dt) {
    let i = 0; const { a, b, c } = this; this.P = this.P.filter(p => (p.t += dt) < p.l);
    for (const p of this.P) { p.p.addScaledVector(p.v, dt); const f = Math.exp(-p.d * dt); p.v.multiplyScalar(f); if (p.up) p.p.addScaledVector(p.up, dt); p.s += p.g * dt * Math.max(.15, 1 - p.t / p.l); p.r += p.w * dt; const k = p.t / p.l, o = i * 4;
      if (p.floor) { const h = p.p.dot(p.floor.n) - p.floor.d; if (h < p.s * .3) p.p.addScaledVector(p.floor.n, p.s * .3 - h); }
      a[o] = p.p.x; a[o + 1] = p.p.y; a[o + 2] = p.p.z; a[o + 3] = p.s; b[o] = p.r; b[o + 1] = p.t; b[o + 2] = p.a * Math.min(1, p.t * 6) * (1 - k) ** 1.2; b[o + 3] = p.k; c[o] = p.c[0]; c[o + 1] = p.c[1]; c[o + 2] = p.c[2]; c[o + 3] = p.h * Math.exp(-p.t * 2.6); i++; }
    const g = this.mesh.geometry; g.instanceCount = i; for (const k of ['iA', 'iB', 'iC']) { const t = g.attributes[k]; t.clearUpdateRanges(); t.addUpdateRange(0, i * 4); t.needsUpdate = true; } this.mesh.visible = i > 0;
  }
  clear() { this.P = []; }
}
