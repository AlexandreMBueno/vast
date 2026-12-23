// Mãos com luvas e pistola de verdade: modelo CC0 de Mateusz Sadek (Poly Haven) e mão MIT da Amazon (ver docs/arma/LICENSE.txt), preparados por tools/arma.mjs.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), K = {}, url = f => new URL('../arma/' + f, import.meta.url).href;
export const kit = K;
export async function loadKit() {
  const r = await fetch(url('kit.bin')); if (!r.ok) throw Error('arma'); const B = await r.arrayBuffer(), L = new DataView(B).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, L))), o = 4 + L;
  for (const [k, e] of Object.entries(H.parts)) {
    const n = e.n, q = new Uint16Array(B, o + e.p, n * 3), s = new Int8Array(B, o + e.s, n * 4), P = new Float32Array(n * 3), N = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { P[i * 3 + a] = e.mn[a] + q[i * 3 + a] / 65535 * (e.mx[a] - e.mn[a]); N[i * 3 + a] = s[i * 4 + a] / 127; }
    const g = new THREE.BufferGeometry(), A = (m, a, c, z) => g.setAttribute(m, new THREE.BufferAttribute(a, c, z)); A('position', P, 3); A('normal', N, 3); A('uv', new Uint16Array(B, o + e.u, n * 2), 2, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(B, o + e.x, e.i), 1)); if (e.j !== undefined) { A('skinIndex', new Uint8Array(B, o + e.j, n * 4), 4); A('skinWeight', new Uint8Array(B, o + e.w, n * 4), 4, true); } g.userData.at = e.at; K[k] = g; }
  K.joints = H.joints; const T = new THREE.TextureLoader(), tx = async (f, c) => { const t = await T.loadAsync(url(f)); t.flipY = false; t.anisotropy = 4; if (c) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [map, normalMap, m] = await Promise.all([tx('cor.webp', 1), tx('relevo.webp'), tx('metal.webp')]); K.mat = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: m, metalnessMap: m, roughness: 1, metalness: 1 });
}
// ─── superfícies: madeira, metal forjado, pedra lascada e tecido, desenhados no espaço do objeto ───
const NZ = `varying vec3 vOP; float h3(vec3 p){ p=fract(p*.3183+vec3(.1,.17,.13)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z); }
vec2 cell(vec3 x){ vec3 i=floor(x),f=fract(x); float a=9.,b=9.; for(int k=0;k<27;k++){ vec3 g=vec3(k%3,(k/3)%3,k/9)-1.; vec3 c=i+g; vec3 r=g+vec3(h3(c),h3(c+7.3),h3(c+3.1))-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else b=min(b,d); } return sqrt(vec2(a,b)); }
vec4 surf(vec3 p){ // cor, altura
#if SKIN==1
 float r=n3(p*vec3(40.,5.,40.))*9.+n3(p*vec3(90.,9.,90.))*2.; float g=.5+.5*sin(r*3.); float f=n3(p*vec3(420.,22.,420.)); return vec4(vec3(.62+.4*g)*(.72+.45*f),g*.00025+f*.0004);
#elif SKIN==2
 vec2 c=cell(p*70.); float d=smoothstep(0.,.75,c.x), s=smoothstep(.93,1.,n3(p*vec3(260.,30.,260.)+3.)), w=n3(p*26.)*.6+n3(p*90.)*.4; return vec4(vec3(mix(.42,1.1,smoothstep(.25,.7,w)))+s*.35,d*.0011+w*.0006-s*.0002);
#elif SKIN==5
 float w=n3(p*55.),b=n3(p*vec3(700.,700.,40.)); return vec4(vec3(.86+.16*w+.1*b),b*.00006);
#elif SKIN==3
 vec2 c=cell(p*26.+n3(p*30.)); float e=smoothstep(.0,.14,c.y-c.x), w=n3(p*160.); return vec4(vec3(.55+.35*n3(p*22.)+.35*w)*(.7+.3*e),c.x*.006+w*.0005);
#else
 float a=sin(p.z*1500.)*sin(atan(p.y,p.x)*70.), w=n3(p*38.); return vec4(vec3(.8+.22*w+.07*a),a*.00012+w*.0012);
#endif
}`;
export function skin(m, k) {
  m.defines = { ...m.defines, SKIN: k }; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NZ).replace('#include <color_fragment>', '#include <color_fragment>\n vec4 sk=surf(vOP); diffuseColor.rgb*=sk.rgb;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*(1.35-.35*sk.r),.08,1.);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); float hx=dFdx(sk.a),hy=dFdy(sk.a); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); vec3 gr=sign(dt)*(hx*r1+hy*r2); normal=normalize(abs(dt)*normal-gr); }'); }; m.customProgramCacheKey = () => 'skin' + k; return m;
}
// ─── mão ───
const PAR = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 8, 0, 10, 11, 12, 13, 0, 15, 16, 17, 18, 0, 20, 21, 22, 23];
export class Hand {
  constructor(left) {
    const m = left ? -1 : 1, J = K.joints.map(j => V(j.p[0] * m, j.p[1], j.p[2])); let g = K.hand.clone(); if (left) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } const x = g.index; for (let i = 0; i < x.count; i += 3) { const a = x.getX(i); x.setX(i, x.getX(i + 1)); x.setX(i + 1, a); } }
    // luva: costas claras, palma e pontas emborrachadas
    { const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), tip = [4, 9, 14, 19, 24, 3, 8, 13, 18, 23], kn = [6, 11, 16, 21], q = V(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const pal = -n.getX(i) * m, dt = Math.min(...tip.map(j => J[j].distanceTo(q))), dk = Math.min(...kn.map(j => J[j].distanceTo(q))), dark = pal > .15 || dt < .013, k = dark ? [.035, .037, .042] : dk < .015 && pal < -.3 ? [.62, .2, .06] : [.5, .5, .49]; c.set(k, i * 3); q.addScaledVector(V(n.getX(i), n.getY(i), n.getZ(i)), .0014); p.setXYZ(i, q.x, q.y, q.z); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    this.m = m; this.b = J.map(() => new THREE.Bone()); PAR.forEach((p, i) => { this.b[i].position.copy(J[i]); if (p >= 0) { this.b[i].position.sub(J[p]); this.b[p].add(this.b[i]); } });
    this.ax = [5, 10, 15, 20].map(i => J[i + 4].clone().sub(J[i + 1]).normalize().cross(V(-m, 0, 0)).normalize()); this.J = J;
    const root = this.root = new THREE.Group(), glove = Hand.glove ||= skin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 }), 4); root.add(this.b[0]); root.updateMatrixWorld(true); const s = this.mesh = new THREE.SkinnedMesh(g, glove); s.frustumCulled = false; root.add(s); s.bind(new THREE.Skeleton(this.b), new THREE.Matrix4());
    // punho e manga do traje
    const prof = [[.029, -.012], [.034, -.008], [.036, .004], [.036, .016], [.033, .02], [.035, .03], [.041, .05], [.044, .09], [.046, .16], [.05, .3], [.054, .5]], pt = prof.map(([r, z]) => new THREE.Vector2(r, z)), lg = new THREE.LatheGeometry(pt, 24).rotateX(Math.PI / 2), lp = lg.attributes.position, ln = lg.attributes.normal, lc = new Float32Array(lp.count * 3); for (let i = 0; i < lp.count; i++) { const z = lp.getZ(i), a = Math.atan2(lp.getY(i), lp.getX(i)); lc.set(z < .021 ? (z > -.006 && z < .012 ? [.62, .2, .06] : [.1, .1, .11]) : [.52, .52, .5], i * 3); if (z > .04) { const w = Math.sin(z * 190 + Math.sin(a * 2) * 1.3) * .0011; lp.setX(i, lp.getX(i) * (1 + w * 20)); lp.setY(i, lp.getY(i) * (1 + w * 20)); } } lg.setAttribute('color', new THREE.BufferAttribute(lc, 3)); const mat = Hand.sleeve ||= skin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), 4); this.arm = new THREE.Mesh(lg, mat); this.arm.frustumCulled = false; this.arm.position.copy(J[0]).add(V(-.004 * m, 0, 0)); root.add(this.arm);
  }
  // f: dobra de cada dedo [base, meio, ponta]; s: abertura; t: polegar [x, y, z] por junta
  pose(p) { const e = new THREE.Euler(), q = new THREE.Quaternion(), m = this.m; for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) { const b = this.b[6 + k * 5 + j]; b.quaternion.setFromAxisAngle(this.ax[k], p.f[k][j] ); if (!j) b.quaternion.premultiply(q.setFromEuler(e.set(p.s?.[k] || 0, 0, 0))); } for (let j = 0; j < 3; j++) { const t = p.t[j]; this.b[1 + j].quaternion.setFromEuler(e.set(t[0], t[1] * m, t[2] * m)); } }
}
export const mix = (a, b, k) => { const L = (x, y) => Array.isArray(x) ? x.map((v, i) => L(v, y[i])) : x + (y - x) * k; return { f: L(a.f, b.f), s: L(a.s, b.s), t: L(a.t, b.t) }; };
export const POSE = {
  grip: { f: [[.12, .42, .35], [.2, 1.45, .95], [.22, 1.45, .95], [.25, 1.4, .9]], s: [0, 0, 0, 0], t: [[-.25, .25, .35], [-.5, .1, .1], [-.25, .1, 0]] },
  sup: { f: [[.35, 1.0, .7], [.35, 1.05, .75], [.35, 1.05, .75], [.35, 1.0, .75]], s: [0, 0, 0, 0], t: [[-.35, .1, .1], [-.5, 0, 0], [-.2, 0, 0]] },
};
export const PLACE = { R: [[.001, .008, .054], [0, 0, 0], [-.25, .15, 0]], L: [[-.012, -.004, .03], [0, -.55, 0], [-.2, -.5, 0]] };
const st = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, E3 = new THREE.Euler(), Q1 = new THREE.Quaternion();
const fist = { f: [[.55, 1.4, .9], [.5, 1.45, .95], [.5, 1.45, .95], [.5, 1.4, .9]], s: [0, 0, 0, 0], t: [[-.25, .35, .55], [-.7, .1, .3], [-.5, .1, .2]] };
const POSES = { ...POSE, fist, can: { f: [[.25, .95, .6], [.25, .95, .6], [.25, .95, .6], [.3, .95, .6]], s: [0, 0, 0, 0], t: [[-.1, .2, .1], [-.2, .1, .5], [-.1, .1, .4]] }, mag: { f: [[.25, .5, .4], [.3, .7, .5], [.35, .8, .5], [.4, .9, .5]], s: [0, 0, 0, 0], t: [[-.1, .1, .35], [-.1, 0, .3], [0, 0, .2]] } };
// aponta o antebraço (no espaço do pai da mão) sem torcer a luva
const aim = (h, x, y, z) => h.arm.quaternion.copy(h.root.quaternion).invert().multiply(Q1.setFromUnitVectors(V(0, 0, 1), V(x, y, z).normalize()));
let FL; const flash = () => { if (FL) return FL; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + Math.random() * .4, l = 30 + Math.random() * 32; const g = x.createLinearGradient(0, 0, Math.cos(a) * l, Math.sin(a) * l); g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(Math.cos(a + .28) * 9, Math.sin(a + .28) * 9); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.lineTo(Math.cos(a - .28) * 9, Math.sin(a - .28) * 9); x.fill(); } const g = x.createRadialGradient(0, 0, 0, 0, 0, 26); g.addColorStop(0, '#fff'); g.addColorStop(.4, 'rgba(255,210,120,.9)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); return FL = new THREE.CanvasTexture(c); };
const fmat = () => new THREE.MeshBasicMaterial({ map: flash(), color: new THREE.Color(9, 6.5, 4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
export class Pistol {
  constructor() {
    const g = this.g = new THREE.Group(), P = this.P = {}; for (const k of ['frame', 'slide', 'hammer', 'trigger', 'mag']) { const m = P[k] = new THREE.Mesh(K[k], K.mat); m.frustumCulled = false; if (k !== 'mag') m.position.set(...K[k].userData.at); m.userData.p = m.position.clone(); g.add(m); }
    this.R = new Hand(false); this.L = new Hand(true); g.add(this.R.root, this.L.root); this.R.root.position.set(...PLACE.R[0]); this.R.pose(POSES.grip); aim(this.R, .32, -.34, 1); this.sl = 0; this.k = 0; this.kv = 0; this.rt = -1; this.fT = 0; this.tr = 0;
    const f = this.fl = new THREE.Group(), m = fmat(); for (const [w, h, r] of [[.17, .17, [0, 0, 0]], [.09, .24, [Math.PI / 2, 0, 0]], [.09, .24, [Math.PI / 2, 0, Math.PI / 2]]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.rotation.set(...r); if (r[0]) q.position.z = -.07; f.add(q); } f.position.set(0, .061, -.185); f.visible = false; g.add(f);
    this.caps = [0, 1, 2, 3].map(() => { const c = new THREE.Mesh(K.bullet.clone().center(), K.mat); c.visible = false; c.userData = { t: 9, v: V(), w: V() }; c.frustumCulled = false; return c; }); this.ci = 0;
  }
  fire(last) { this.kv = 9; this.sl = 1; this.hold = last; this.fT = .05; this.fl.rotation.z = Math.random() * 6; this.fl.scale.setScalar(.75 + Math.random() * .5); this.tr = 1; const c = this.caps[this.ci++ % 4]; c.visible = true; c.userData.t = 0; c.userData.v.set(.9 + Math.random() * .5, 1.3 + Math.random() * .5, .35); c.userData.w.set(Math.random() * 20, 12, 20); c.position.set(.012, .075, -.035).applyQuaternion(this.g.quaternion).add(this.g.position); }
  reload(empty) { this.rt = 0; this.empty = empty; this.ev = 0; this.T = empty ? 2.05 : 1.7; }
  // devolve o instante sonoro da recarga, se houver
  update(dt) {
    const P = this.P; this.kv += (-this.k * 260 - this.kv * 21) * dt; this.k += this.kv * dt; this.sl = Math.max(this.hold ? 1 : 0, this.sl - dt * 11); this.tr = Math.max(0, this.tr - dt * 7); if (this.fT > 0) this.fT -= dt; this.fl.visible = this.fT > 0;
    const s = Math.sin(Math.min(1, this.sl) * Math.PI / 2); P.slide.position.z = P.slide.userData.p.z + s * .034; P.hammer.rotation.x = s * .9; P.trigger.rotation.x = this.tr * .28; for (const c of this.caps) if (c.visible) { const u = c.userData; u.t += dt; u.v.y -= 7 * dt; c.position.addScaledVector(u.v, dt); c.rotation.x += u.w.x * dt; c.rotation.y += u.w.y * dt; c.rotation.z += u.w.z * dt; if (u.t > .8) c.visible = false; }
    let snd = null; const L = this.L, m = P.mag, A = PLACE.L; let a = 0, tilt = 0; m.visible = true; m.position.copy(m.userData.p);
    if (this.rt >= 0) {
      const t = this.rt += dt, e = this.empty; tilt = st(0, .22, t) * (1 - st(this.T - .42, this.T, t)); a = st(.05, .3, t) * (1 - st(this.T - .4, this.T - .05, t)); const EV = [[.24, 'solta'], [.98, 'encaixa'], ...(e ? [[1.42, 'ferrolho']] : [])]; if (EV[this.ev] && t >= EV[this.ev][0]) { snd = EV[this.ev++][1]; if (snd === 'ferrolho') { this.hold = false; this.sl = 1; } if (snd === 'encaixa') this.kv += 2.2; }
      let d = 0; if (t < .62) { d = Math.max(0, t - .24) ** 2 * 3.2; } else d = .34 * (1 - st(.64, .98, t)); m.visible = t < .55 || t > .6; m.position.set(0, -d, d * .2); const hd = t < .3 ? .05 : t < .62 ? .05 + st(.3, .6, t) * .33 : t < 1.02 ? d + .004 : .004 + st(1.05, 1.3, t) * .02; this.hp = [-.012, -.036 - hd, .036 + hd * .2]; if (t > this.T) { this.rt = -1; snd = snd || 'pronta'; }
    }
    // mão esquerda: do apoio para o carregador e de volta
    const h = this.hp || [0, 0, 0], B = [h[0] + .012, h[1], h[2]]; L.root.position.set(A[0][0] + (B[0] - A[0][0]) * a, A[0][1] + (B[1] - A[0][1]) * a - Math.sin(a * Math.PI) * .03, A[0][2] + (B[2] - A[0][2]) * a); L.root.quaternion.setFromEuler(E3.set(0, A[1][1], 0)).slerp(Q1.setFromEuler(E3.set(.1, -.35, 1.45)), a); L.pose(a <= 0 ? POSES.sup : a >= 1 ? POSES.mag : mix(POSES.sup, POSES.mag, a)); aim(L, -.62, -.5, .75); this.tilt = tilt; return snd;
  }
}
// uma ou duas mãos segurando qualquer outra ferramenta
export class Grip { constructor(pose, left) { this.R = new Hand(false); this.R.pose(POSES[pose]); if (left) { this.L = new Hand(true); this.L.pose(POSES[left]); } } }
// o cotovelo fica no lugar do corpo: o antebraço sempre aponta para ele, em qualquer golpe
const Q2 = new THREE.Quaternion(), P1 = V(), ELB = [V(.3, -.46, .1), V(-.24, -.46, .06)];
export const elbow = (obj, hands) => hands.forEach((h, i) => { if (!h) return; h.root.updateMatrix(); obj.updateMatrix(); P1.copy(h.arm.position).applyMatrix4(h.root.matrix).applyMatrix4(obj.matrix); const d = ELB[i].clone().sub(P1).normalize(); Q2.copy(obj.quaternion).multiply(h.root.quaternion).invert(); h.arm.quaternion.copy(Q2).multiply(Q1.setFromUnitVectors(V(0, 0, 1), d)); });
export { aim, POSES };
