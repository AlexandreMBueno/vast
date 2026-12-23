// Estrelas cadentes: meteoros na atmosfera dos mundos e, no espaço aberto, gelo e cometas de passagem.
import * as THREE from 'three';
import { clamp, sstep } from './noise.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), N = 14;
const HUES = [[1, .93, .8], [1, .93, .8], [.55, 1, .72], [.6, .8, 1], [1, .68, .36]]; // ferro, sódio, níquel, magnésio
const side = d => { const s = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).cross(d); return s.lengthSq() < 1e-8 ? side(d) : s.normalize(); };

export class Meteors {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(), at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aH = at('aH', 3); this.aT = at('aT', 3); this.aC = at('aC', 4); g.instanceCount = 0; this.asp = { value: 1 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uAsp: this.asp }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aH,aT; attribute vec4 aC; uniform float uAsp; varying vec2 q; varying vec3 c;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){ vec4 h=projectionMatrix*viewMatrix*vec4(aH,1.), t=projectionMatrix*viewMatrix*vec4(aT,1.); q=position.xy; c=aC.rgb;
 if(h.w<=0.||t.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); }
 else { vec2 a=vec2(uAsp,1.), d=(h.xy/h.w-t.xy/t.w)*a; float L=length(d); d=L>1e-5?d/L:vec2(1.,0.); float w=aC.w/540.;
  vec4 p=mix(t,h,position.x); p.xy+=(vec2(-d.y,d.x)*position.y+d*(position.x*2.-1.))*w/a*p.w; gl_Position=p; }
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `varying vec2 q; varying vec3 c;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
#include <logdepthbuf_fragment>
 float t=clamp(q.x,0.,1.), y=abs(q.y), w=mix(.12,.42,t), k=exp(-y*y/(w*w)*2.)*t*t*smoothstep(1.,.9,t), core=exp(-y*y*60.)*pow(t,9.)*smoothstep(1.,.95,t);
 gl_FragColor=vec4(c*k+(c*.4+.6)*core*3.*max(c.r,max(c.g,c.b)),1.); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; scene.add(this.mesh); this.list = []; this.next = 4; this.rain = 0;
  }
  clear() { this.list.length = 0; this.next = 5; this.rain = 0; }
  // corpo com ar por perto: o meteoro queima lá. Longe de tudo: passa um pedaço de gelo.
  spawn(g, fwd) {
    const b = g.nb, near = b?.atmo && b.solid && g.alt < b.R * 2.5, r = near ? g.rel(b, g.camP) : null, hue = HUES[Math.random() * HUES.length | 0];
    if (near) {
      const d = r.length(), up = r.clone().divideScalar(d), H = clamp(b.atmo.H * 10, 3e4, 1.1e5), R = b.R + H, low = d < R, cap = low ? 0 : Math.acos(b.R / d) * .92; let best = null, bs = -9;
      for (let i = 0; i < 14; i++) { const ax = side(up), a = low ? rnd(35e3, 260e3) / b.R : cap * Math.sqrt(Math.random()), p = up.clone().applyAxisAngle(ax, a), s = p.clone().multiplyScalar(R).sub(r).normalize().dot(fwd) + Math.random() * .25; if (s > bs) { bs = s; best = p; } }
      const night = 1 - sstep(-.12, .1, best.dot(b.pos.clone().negate().normalize())); if (night < .05) return false;
      const big = Math.random() < .12 ? 2.2 : 1, v = side(best).addScaledVector(best, -rnd(.15, .45)).normalize().multiplyScalar(rnd(22e3, 60e3) * (low ? 1 : 1.6)), T = rnd(.7, 1.5) * (big > 1 ? 1.7 : 1);
      this.list.push({ b, p: best.multiplyScalar(R).addScaledVector(v, -T * .4), v, tail: v.clone().multiplyScalar(low ? -.6 : -1.5), t: 0, T, w: (low ? 4.5 : 3.6) * big, k: night * (low ? 2.6 : 3.2) * big, c: hue }); return true;
    }
    const comet = Math.random() < .2, dir = fwd.clone().applyAxisAngle(side(fwd), comet ? rnd(.35, .6) : rnd(.2, .7)), D = 5e3, s = side(dir), w = comet ? rnd(.02, .035) : rnd(.22, .5), T = comet ? rnd(16, 24) : rnd(1.3, 2.6), v = s.clone().multiplyScalar(w * D);
    if (comet && g.star.cls !== 'BH') { const sun = g.rel(g.sb, g.camP).normalize(), k = D * rnd(.24, .4), p = dir.multiplyScalar(D).addScaledVector(v, -T / 2); // a cauda aponta para longe da estrela
      this.list.push({ p, v, tail: sun.clone().multiplyScalar(k), t: 0, T, w: 9, k: .75, c: [.45, .75, 1], slow: 1 }, { p: p.clone(), v, tail: sun.clone().multiplyScalar(k * .7).addScaledVector(s, -k * .2), t: 0, T, w: 20, k: .32, c: [1, .86, .62], slow: 1 }); return true; }
    this.list.push({ p: dir.multiplyScalar(D).addScaledVector(v, -T / 2), v, tail: v.clone().multiplyScalar(-.75), t: 0, T, w: rnd(3, 5), k: rnd(1, 2.4), c: hue }); return true;
  }
  update(g, dt) {
    const on = ['fly', 'walk', 'landed', 'land'].includes(g.mode); if (!on || g.warp > .02) { if (this.list.length) this.clear(); this.mesh.visible = false; return; }
    const fwd = V(0, 0, -1).applyQuaternion(g.camQ); this.next -= dt;
    if (this.next <= 0) { const near = g.nb?.atmo && g.nb.solid && g.alt < g.nb.R * 2.5; if (this.list.length < N - 2) this.spawn(g, fwd); if (near && !this.rain && Math.random() < .06) this.rain = 18; this.next = this.rain ? (this.rain--, rnd(.25, 1.1)) : near ? rnd(3, 10) : rnd(7, 18); }
    let n = 0; const h = V(), rels = new Map(); for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]; m.t += dt; if (m.t > m.T) { this.list.splice(i, 1); continue; } m.p.addScaledVector(m.v, dt); h.copy(m.p); if (m.b) { if (!rels.has(m.b)) rels.set(m.b, g.rel(m.b, g.camP)); h.sub(rels.get(m.b)); }
      const x = m.t / m.T, f = m.slow ? sstep(0, .2, x) * (1 - sstep(.8, 1, x)) : sstep(0, .25, x) * (1 - sstep(.55, 1, x)) * (.85 + .15 * Math.sin(m.t * 70)), k = m.k * f, grow = m.slow ? 1 : Math.min(1, m.t / .42);
      this.aH.setXYZ(n, h.x, h.y, h.z); this.aT.setXYZ(n, h.x + m.tail.x * grow, h.y + m.tail.y * grow, h.z + m.tail.z * grow); this.aC.setXYZW(n, m.c[0] * k, m.c[1] * k, m.c[2] * k, m.w); n++;
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; this.asp.value = g.cam.aspect; this.aH.needsUpdate = this.aT.needsUpdate = this.aC.needsUpdate = true;
  }
}
