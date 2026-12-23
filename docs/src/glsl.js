import * as THREE from 'three';
import { rng } from './noise.js';

// ─── texturas de ruído geradas na CPU ────────────────────────────────
function periodic(seed, P) { // ruído de gradiente 3D periódico
  const r = rng(seed), n = P * P * P, g = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const z = r() * 2 - 1, a = r() * 6.28318, s = Math.sqrt(1 - z * z); g[i * 3] = Math.cos(a) * s; g[i * 3 + 1] = Math.sin(a) * s; g[i * 3 + 2] = z; }
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; const u = f(x), v = f(y), w = f(z);
    const d = (i, j, k) => { const q = ((((Z + k) % P + P) % P) * P + (((Y + j) % P + P) % P)) * P + (((X + i) % P + P) % P); return g[q * 3] * (x - i) + g[q * 3 + 1] * (y - j) + g[q * 3 + 2] * (z - k); };
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(d(0, 0, 0), d(1, 0, 0), u), l(d(0, 1, 0), d(1, 1, 0), u), v), l(l(d(0, 0, 1), d(1, 0, 1), u), l(d(0, 1, 1), d(1, 1, 1), u), v), w);
  };
}
export function makeNoise3D() { // RGBA = oitavas de período 4, 8, 16, 32
  const S = 64, a = new Uint8Array(S * S * S * 4), fs = [4, 8, 16, 32].map((p, i) => [p, periodic(50 + i, p)]);
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (const [p, f] of fs) a[o++] = 127.5 + 127.5 * Math.max(-1, Math.min(1, f((x + .5) * p / S, (y + .5) * p / S, (z + .5) * p / S) * 1.45));
  const t = new THREE.Data3DTexture(a, S, S, S); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export function makeDetail2D() { // RG = gradiente, B = altura, A = manchas
  const S = 512, h = new Float32Array(S * S), m = new Float32Array(S * S), o = [8, 16, 32, 64, 128].map((p, i) => [p, periodic(80 + i, Math.min(p, 32)), .5 ** (i * .85)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, w = 0; for (const [p, f, a] of o) { const q = Math.min(p, 32); let n = f(x * p / S % q, y * p / S % q, .37); v += a * (p >= 32 ? .28 - Math.abs(n) : n); } w = o[0][1](x * 8 / S, y * 8 / S, 3.6) + .5 * o[1][1](x * 16 / S, y * 16 / S, 5.4) + .3 * o[2][1](x * 32 / S, y * 32 / S, 7.7); h[y * S + x] = v; m[y * S + x] = w; }
  const a = new Uint8Array(S * S * 4), at = (x, y) => h[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; a[k] = 127.5 + (at(x + 1, y) - at(x - 1, y)) * 420; a[k + 1] = 127.5 + (at(x, y + 1) - at(x, y - 1)) * 420; a[k + 2] = Math.max(0, Math.min(255, 127.5 + h[y * S + x] * 130)); a[k + 3] = Math.max(0, Math.min(255, 127.5 + m[y * S + x] * 170)); }
  const t = new THREE.DataTexture(a, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const N3 = /* glsl */`
uniform mediump sampler3D uN3;
vec4 n3(vec3 p){ return texture(uN3, p)*2.-1.; }
float fbm4(vec3 p){ return dot(n3(p), vec4(.53,.27,.13,.07)); }
float fbm8(vec3 p){ return fbm4(p)*.85 + dot(n3(p*7.13+.37), vec4(.5,.25,.15,.1))*.12; }
float hash1(float n){ return fract(sin(n)*43758.5453); }
float hash13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
`;

// Massa de ar de Chapman (aprox. de Schüler): X = R/H, h = alt/H, c = cos zênite
export const ATMO = /* glsl */`
float chapman(float X, float h, float c){
  float s=sqrt(X+h);
  if(c>=0.) return s/(s*c+1.)*exp(-h);
  float x0=sqrt(max(0.,1.-c*c))*(X+h), s0=sqrt(x0);
  return 2.*s0*exp(min(X-x0,30.)) - s/(1.-s*c)*exp(-h);
}
`;
// profundidade → distância de vista em metros (1e30 = céu). Z invertido quando a placa permite; logarítmica se não.
export const VZ = /* glsl */`
uniform float uFC,uNear;
float vz(float d){
#ifdef USE_REVERSED_DEPTH_BUFFER
  return d<=0.?1e30:uNear/d;
#else
  return d>=.999999?1e30:exp2(d*2./uFC)-1.;
#endif
}
`;
export const FARZ = '\n#ifdef USE_REVERSED_DEPTH_BUFFER\n gl_Position.z=0.;\n#endif\n'; // fundo do céu
// O alfa da cena guarda "de quem é o pixel": 0 céu, 1 mundo parado, 2 nave, 3 preso à câmera, 4 bicho, 6 água.
THREE.ShaderChunk.opaque_fragment += '\n#ifdef OBJ_ID\n gl_FragColor.a=OBJ_ID;\n#endif\n';
const KEEP = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const ADD = { ...KEEP, transparent: true, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
export const MIX = { ...KEEP, transparent: true, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const PRE = { ...KEEP, transparent: true, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const setId = (o, id) => o.traverse(e => { for (const m of [e.material].flat()) if (m?.isMeshStandardMaterial && !m.transparent) { m.defines = { ...m.defines, OBJ_ID: id.toFixed(1) }; } });

export const LOGV = '\n#include <common>\n#include <logdepthbuf_pars_vertex>';
export const LOGF = '\n#include <common>\n#include <logdepthbuf_pars_fragment>';

// quad de tela cheia
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(tri);
fsMesh.frustumCulled = false; fsScene.add(fsMesh);
export function fsPass(renderer, mat, target, face = 0) { fsMesh.material = mat; renderer.setRenderTarget(target, face); renderer.render(fsScene, fsCam); }
export const fsMat = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: frag, ...o });
export const CUBEDIR = /* glsl */`
uniform int uFace; varying vec2 vUv;
vec3 cubeDir(){ vec2 q=vUv*2.-1.; float s=q.x,t=q.y; vec3 d = uFace==0?vec3(1,-t,-s):uFace==1?vec3(-1,-t,s):uFace==2?vec3(s,1,t):uFace==3?vec3(s,-1,-t):uFace==4?vec3(s,-t,1):vec3(-s,-t,-1); return normalize(d); }
`;

// ─── materiais de chão ───────────────────────────────────────────────
// Oito camadas PBR geradas na placa: RG = normal, B = altura, A = cavidade (oclusão miúda e brilho).
export const LAY = { po: 0, cascalho: 1, rocha: 2, areia: 3, solo: 4, neve: 5, placas: 6, estratos: 7 };
const GH = /* glsl */`
precision highp float; uniform float uL; varying vec2 vUv;
float h1(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.103,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec2 h2(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.103,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float gn(vec2 u,vec2 P,float s){ u*=P; vec2 i=floor(u),f=u-i; vec2 w=f*f*f*(f*(f*6.-15.)+10.); 
  #define G(o) dot(normalize(h2(mod(i+o,P)+s)-.5+1e-4),f-o)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),w.x),mix(G(vec2(0,1)),G(vec2(1,1)),w.x),w.y)*1.4; }
float fb(vec2 u,vec2 P,int n,float g,float s){ float a=1.,v=0.,t=0.; for(int i=0;i<n;i++){ v+=a*gn(u,P,s+float(i)*17.); t+=a; a*=g; P*=2.; } return v/t; }
float rg(vec2 u,vec2 P,int n,float s){ float a=1.,v=0.,t=0.,q=1.; for(int i=0;i<n;i++){ float k=1.-abs(gn(u,P,s+float(i)*13.)); k*=k; v+=a*k*q; q=k; t+=a; a*=.52; P*=2.; } return v/t; }
// Voronoi periódico: x = F1, y = distância à borda, z = sorteio da célula, w = raio sorteado
vec4 vo(vec2 u,vec2 P,float s){ u*=P; vec2 i=floor(u),f=u-i,mr=vec2(0.),mg=mr; float m=9.,id=0.,rd=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P)+s,o=h2(c)*.8+.1; vec2 r=g+o-f; float d=dot(r,r); if(d<m){ m=d; mr=r; mg=g; id=h1(c+3.7); rd=h1(c+9.1); } }
  float e=9.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y),o=h2(mod(i+g,P)+s)*.8+.1; vec2 r=g+o-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); }
  return vec4(sqrt(m),e,id,rd); }
float stone(vec2 u,float P,float dens,float s){ vec2 w=u+vec2(gn(u,vec2(P*2.),s+5.),gn(u,vec2(P*2.),s+8.))*.16/P; vec4 v=vo(w,vec2(P),s); float r=.2+.3*v.w; r=min(r,v.x+v.y); float k=1.-v.x*v.x/(r*r); return v.z<dens&&k>0.?pow(k,.6)*(.45+.55*v.w)*(1.+.25*gn(u,vec2(P*5.),s)):0.; }
void main(){ vec2 u=vUv; float h=0.; int L=int(uL+.5);
  if(L==0){ h=fb(u,vec2(5.),6,.55,1.)*.26; for(int i=0;i<3;i++){ float P=5.*pow(2.2,float(i)); P=floor(P); vec4 v=vo(u,vec2(P),20.+float(i)); float r=.1+.2*v.w, q=v.x/r; if(v.z<.4){ h+=(q<1.?(q*q-1.)*.16:0.)/float(i+1)*.8; float e=(q-1.)/.28; h+=.07*exp(-e*e)/float(i+1); } }
    h+=stone(u,18.,.22,3.)*.16+stone(u,42.,.3,4.)*.08+stone(u,88.,.3,5.)*.04; h+=fb(u,vec2(64.),4,.7,6.)*.07; h=.5+h; }
  if(L==1){ float a=stone(u,8.,.45,1.),b=stone(u,17.,.7,2.)*.6,c=stone(u,36.,.8,3.)*.34,d=stone(u,80.,.9,4.)*.17; h=max(max(a,b),max(c,d))*.72+.1+fb(u,vec2(6.),5,.55,5.)*.1+fb(u,vec2(96.),3,.7,6.)*.03; }
  if(L==2){ vec2 w=u+vec2(fb(u,vec2(4.),4,.5,1.),fb(u,vec2(4.),4,.5,2.))*.07; vec4 v=vo(w,vec2(5.,4.),3.),v2=vo(w+.31,vec2(13.,11.),4.); float r=rg(w,vec2(4.),7,5.); vec2 t=h2(vec2(v.z*91.,3.))-.5; h=.3+r*.42+(v.z-.5)*.24+dot(fract(w*vec2(5.,4.))-.5,t)*.14+(v2.z-.5)*.1; h-=.22*exp(-v.y*26.)+.08*exp(-v2.y*30.); h+=fb(u,vec2(48.),4,.62,7.)*.09; }
  if(L==3){ float w=fb(u,vec2(3.),4,.5,1.); float x=u.y*11.+w*1.5+gn(u,vec2(2.,5.),3.)*.35; x=fract(x); float rp=x<.68?smoothstep(0.,.68,x):1.-smoothstep(.68,1.,x); float am=.55+.6*fb(u,vec2(3.),3,.5,6.); h=.35+rp*.27*am+w*.16+gn(u,vec2(150.),4.)*.03+gn(u,vec2(290.),5.)*.035+stone(u,30.,.05,8.)*.12; }
  if(L==4){ h=.42+fb(u,vec2(7.),6,.58,1.)*.36; float bl=0.; for(int i=0;i<4;i++){ float a=float(i)*.785+.3; mat2 m=mat2(1.,float(i)-1.,0.,1.); vec2 q=m*u; bl=max(bl,smoothstep(.18,.75,gn(q,i%2==0?vec2(170.,34.):vec2(34.,170.),float(i)*7.))*(.7+.5*gn(u,vec2(20.),30.+float(i)))); } h+=bl*.15; h+=stone(u,26.,.12,12.)*.14+gn(u,vec2(200.),9.)*.04; }
  if(L==5){ float w=fb(u,vec2(3.),3,.5,2.); float a=fb(u+vec2(0.,w*.06),vec2(3.,11.),6,.5,1.); h=.5+a*.34+max(0.,gn(u+w*.05,vec2(4.,13.),4.))*.16+gn(u,vec2(190.),5.)*.022; }
  if(L==6){ vec2 w=u+vec2(fb(u,vec2(6.),4,.5,1.),fb(u,vec2(6.),4,.5,2.))*.05; vec4 v=vo(w,vec2(6.),3.),v2=vo(w,vec2(17.),4.); float e=smoothstep(.0,.085,v.y); h=.18+e*.44+(v.z-.5)*.13*e; h-=.1*exp(-v2.y*34.)*e; h+=.1*exp(-pow((v.y-.09)/.05,2.)); h+=fb(u,vec2(12.),6,.58,5.)*.15; }
  if(L==7){ float w=fb(u,vec2(3.),5,.5,1.); float y=u.y*9.+w*1.3; float i=floor(y),f=y-i; float id=h1(vec2(mod(i,9.),2.)); h=.3+id*.3*smoothstep(0.,.1,f)*smoothstep(1.,.86,f)+rg(u,vec2(5.,10.),5,3.)*.2; float y2=u.y*36.+w*5.2; h+=.06*h1(vec2(mod(floor(y2),36.),5.)); vec4 v=vo(u,vec2(9.,5.),6.); h-=.14*exp(-v.y*24.); h+=fb(u,vec2(40.),4,.6,8.)*.09; }
  gl_FragColor=vec4(h,h,h,1.); }`;
const GP = /* glsl */`
precision highp float; uniform sampler2D uH; uniform float uK; varying vec2 vUv;
void main(){ vec2 e=vec2(1./1024.,0.); float h=textureLod(uH,vUv,0.).r; vec2 g=vec2(textureLod(uH,vUv+e.xy,0.).r-textureLod(uH,vUv-e.xy,0.).r,textureLod(uH,vUv+e.yx,0.).r-textureLod(uH,vUv-e.yx,0.).r)*uK;
  float c=(h-textureLod(uH,vUv,4.).r)*2.2+(h-textureLod(uH,vUv,6.5).r)*1.4; gl_FragColor=vec4(clamp(g*.5+.5,0.,1.),clamp(h,0.,1.),clamp(.5+c,0.,1.)); }`;
export function makeGround(R) {
  const S = 1024, o = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
  const t = new THREE.WebGLRenderTarget(S, S, { ...o, type: THREE.HalfFloatType, generateMipmaps: true }), a = new THREE.WebGLArrayRenderTarget(S, S, 8, o); a.texture.wrapS = a.texture.wrapT = THREE.RepeatWrapping; a.texture.minFilter = THREE.LinearMipmapLinearFilter; a.texture.magFilter = THREE.LinearFilter; a.texture.anisotropy = 8; a.texture.generateMipmaps = true;
  const h = fsMat(GH, { uL: { value: 0 } }), p = fsMat(GP, { uH: { value: t.texture }, uK: { value: 1 } }), K = [22, 26, 24, 26, 18, 26, 24, 24];
  for (let i = 0; i < 8; i++) { h.uniforms.uL.value = i; fsPass(R, h, t); p.uniforms.uK.value = K[i]; a.texture.mipmapsAutoUpdate = i === 7; fsPass(R, p, a, i); }
  R.setRenderTarget(null); t.dispose(); h.dispose(); p.dispose(); return a.texture;
}
