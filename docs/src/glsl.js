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
