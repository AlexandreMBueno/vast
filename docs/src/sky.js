// Céu: Via Láctea integrada a partir da sua posição real na galáxia + estrelas visíveis daqui.
import * as THREE from 'three';
import { N3, fsMat, fsPass, CUBEDIR } from './glsl.js';
import { skyStars, nebulaeNear, tempColor, radec } from './galaxy.js';
import { rng } from './noise.js';

const BAKE = /* glsl */`
precision highp float; precision highp int;
${CUBEDIR}${N3}
uniform vec3 uPos; uniform int uNn; uniform vec4 uNP[4]; uniform vec3 uNC[4]; uniform vec3 uND[4]; uniform vec2 uNS[4];
uniform vec4 uGal[26]; uniform vec4 uGa2[26];
float spiral(vec3 p, float r){ float a=atan(p.z,p.x); float w=fbm4(p*.035)*1.1; return pow(.5+.5*cos(2.*(a+log(max(r,.9)/26.67)*4.4-.35)+w), 2.4); }
void main(){
  vec3 rd=cubeDir(), col=vec3(0.); float T=1.; vec3 Tc=vec3(1.);
  float t=.012+.02*hash13(rd*811.);
  float fix=0., ay=abs(uPos.y); if(ay>4.){ float s=-sign(uPos.y)*rd.y; if(s<.02) t=200.; else { t=(ay-3.2)/s; fix=min(6.4/s,40.)/84.; t+=fix*hash13(rd*811.); } }
  for(int i=0;i<84;i++){ if(t>150.) break;
    float dt=fix>0.?fix:.028+t*.083; vec3 p=uPos+rd*(t+dt*.5); float r=length(p.xz), h=abs(p.y);
    if((r>58.||h>14.) && dot(rd,p)>0.) break; if(fix>0.&&r>58.){ t+=dt; continue; }
    float arm=spiral(p,r);
    float disc=exp(-(r-26.67)/9.)*step(r,56.)*smoothstep(56.,44.,r);
    float bul=exp(-length(vec3(p.x*.8,p.y*1.75,p.z*1.05))/1.75);
    vec4 nz=n3(p*.11); float cl=.5+.5*nz.r, f=dot(nz,vec4(.45,.28,.17,.1));
    float thin=exp(-h/.42);
    float st=disc*thin*(.25+1.25*arm)*(.7+.6*cl);
    float halo=disc*exp(-h/1.5)*.1;
    // poeira: camada fina e filamentosa
    float dn=smoothstep(-.05,.55, f+.55*fbm4(p*.47+3.)+.28*fbm4(p*1.9)+.2*arm-.1);
    float dust=disc*exp(-h/.13)*dn*(.35+1.2*arm)*smoothstep(1.,4.5,r);
    float hii=pow(max(0.,fbm4(p*.33+7.7)),3.)*28.*arm*disc*exp(-h/.12);
    vec3 e=vec3(.62,.74,1.)*st*(.55+.6*arm)+vec3(1.,.83,.62)*(halo+st*.5*(1.-arm))+vec3(1.,.74,.46)*bul*19.+vec3(1.,.28,.42)*hii*.55;
    col+=Tc*e*dt; Tc*=exp(-dust*dt*vec3(.75,1.05,1.5)*2.1); t+=dt; if(t>120.) break;
  }
  float rc=length(uPos*vec3(1.,3.,1.)); col*=.0135*mix(.2,1.,smoothstep(.5,14.,rc))*(1.+5.*smoothstep(12.,30.,abs(uPos.y))); col/=1.+dot(col,vec3(.33))*2.2;
  float lum=dot(col,vec3(.33)); // granulado de estrelas não resolvidas
  vec3 q=rd*560.; float g=hash13(floor(q)); col*=1.+.35*(g-.5); 
  vec3 q2=floor(rd*330.); float s=hash13(q2+7.); col+=step(1.-min(.05,lum*.16+.0012),s)*(mix(.02,.004,smoothstep(12.,30.,abs(uPos.y)))+lum*mix(.6,.2,smoothstep(12.,30.,abs(uPos.y))))*mix(vec3(1.,.82,.65),vec3(.7,.83,1.),hash13(q2+3.))*hash13(q2+9.);
  for(int i=0;i<26;i++){ // outras galáxias
    vec4 G=uGal[i]; float c=dot(rd,G.xyz); if(c<.985) continue; vec3 d=rd-G.xyz*c; vec4 A=uGa2[i]; vec3 u=normalize(cross(G.xyz,vec3(.31,.7,.2))),v=cross(G.xyz,u);
    vec2 k=vec2(dot(d,u),dot(d,v)); float ca=cos(A.x),sa=sin(A.x); k=mat2(ca,sa,-sa,ca)*k; k.y/=A.y; float r=length(k)/G.w; if(r>4.) continue;
    float sp=.75+.25*cos(2.*atan(k.y,k.x)-log(r+.05)*5.); col+=(exp(-r*2.2)*sp*.055+exp(-r*9.)*.14)*A.z*mix(vec3(1.,.85,.7),vec3(.75,.85,1.),A.w);
  }
  for(int i=0;i<uNn;i++){ // nebulosas (anos-luz)
    vec3 o=-uNP[i].xyz; float R=uNP[i].w, b=dot(o,rd), cc=dot(o,o)-R*R, D=b*b-cc; if(D<0.) continue; D=sqrt(D); float t0=max(0.,-b-D), t1=-b+D; if(t1<0.) continue;
    const int S=44; float dt=(t1-t0)/float(S), tt=t0+dt*hash13(rd*977.+float(i)); vec3 acc=vec3(0.); float tr=1.; vec3 so=vec3(uNS[i].x*3.1,uNS[i].x*1.7,uNS[i].x);
    for(int k=0;k<S;k++){ vec3 p=(o+rd*tt)/R; float r=length(p); vec3 w=p*.7+so; vec3 wr=n3(w*.6).xyz*.12; float n=fbm8(w+wr); float rid=1.-abs(fbm4(w*2.1+wr*2.))*2.6;
      float fall=smoothstep(1.,.25,r+n*.55); float d=max(0.,n*1.5+.14+rid*.34)*fall; d*=d;
      float m=smoothstep(-.25,.35,fbm4(w*.8+11.)+(.35-r)*.8); vec3 cc2=mix(uNC[i],uND[i],m);
      float lit=.35+1.5*exp(-r*2.6); float dk=smoothstep(.1,.5,fbm4(w*1.6+5.)+rid*.2)*fall;
      acc+=tr*cc2*d*lit*dt/R; tr*=exp(-(d*1.1+dk*1.5)*dt/R*1.6); tt+=dt; }
    float k=uNS[i].y; acc=pow(acc*k*1.9,vec3(1.25))*1.5; acc/=1.+dot(acc,vec3(.33))*.8; col=col*mix(1.,tr,min(1.,k))+acc;
  }
  gl_FragColor=vec4(max(col,0.),1.);
}`;

export class Sky {
  constructor(n3) {
    this.rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const arr = (n, f) => Array.from({ length: n }, f), r = rng(4242), gal = [], ga2 = [];
    const known = [[10.68, 41.27, .024, .32, 1.5, .3, .6], [80.9, -69.75, .045, .75, 1.1, .8, .2], [13.19, -72.8, .022, .6, 1., .8, 1.4], [23.46, 30.66, .011, .65, .8, .7, .4], [201.37, -43.02, .006, .8, 1.2, 0, 0]];
    for (let i = 0; i < 26; i++) { const k = known[i], d = k ? radec(k[0], k[1]) : new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(); gal.push(new THREE.Vector4(d.x, d.y, d.z, k ? k[2] : .0025 + r() * .004)); ga2.push(k ? new THREE.Vector4(k[6], k[3], k[4], k[5]) : new THREE.Vector4(r() * 6.28, .2 + r() * .8, .4 + r() * .6, r())); }
    this.u = { uN3: { value: n3 }, uFace: { value: 0 }, uPos: { value: new THREE.Vector3() }, uNn: { value: 0 }, uNP: { value: arr(4, () => new THREE.Vector4()) }, uNC: { value: arr(4, () => new THREE.Vector3()) }, uND: { value: arr(4, () => new THREE.Vector3()) }, uNS: { value: arr(4, () => new THREE.Vector2()) }, uGal: { value: gal }, uGa2: { value: ga2 } };
    this.mat = fsMat(BAKE, this.u);
    this.group = new THREE.Group();
    this.uS = { uSky: { value: this.rt.texture }, uDim: { value: 1 }, uPx: { value: 1 }, uTime: { value: 0 }, uTw: { value: 0 } };
    const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
      uniforms: this.uS, side: THREE.BackSide, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: 'uniform samplerCube uSky; uniform float uDim; varying vec3 d; void main(){ gl_FragColor=vec4(texture(uSky,d).rgb*uDim,1.); }' }));
    dome.frustumCulled = false; dome.renderOrder = -100; this.group.add(dome); this.dome = dome;
    this.pmat = new THREE.ShaderMaterial({
      uniforms: this.uS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `attribute vec4 aC; uniform float uPx,uDim,uTime,uTw; varying vec3 c; varying float s;
        void main(){ vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; float I=aC.w;
          float tw=1.+uTw*.45*sin(uTime*(5.+fract(I*91.)*7.)+position.x*900.);
          s=clamp(1.2+pow(I,.36)*1.3,1.4,6.)*uPx; gl_PointSize=s+1.; float k=min(I*2.4,9.)*tw; c=aC.rgb*k*uDim; }`,
      fragmentShader: 'varying vec3 c; varying float s; void main(){ float r=length(gl_PointCoord-.5)*(s+1.)/(s*.5); float a=exp(-r*r*2.6); gl_FragColor=vec4(c*a,1.); }' });
    this.pts = null;
  }
  *bake(renderer, pos) { // gerador: um passo por quadro para não travar
    const p = pos.clone(), nb = nebulaeNear(p); this.nebs = nb;
    this.u.uPos.value.copy(p).multiplyScalar(.001); this.u.uNn.value = nb.length;
    nb.forEach((n, i) => { const d = n.pos.clone().sub(p); this.u.uNP.value[i].set(d.x, d.y, d.z, n.r); this.u.uNC.value[i].fromArray(n.col); this.u.uND.value[i].fromArray(n.col2); this.u.uNS.value[i].set(n.seed, n.k); });
    this.buildStars(p); yield;
    const gm = this.rt.texture.generateMipmaps;
    for (let f = 0; f < 6; f++) { this.u.uFace.value = f; this.rt.texture.generateMipmaps = f === 5 && gm; fsPass(renderer, this.mat, this.rt, f); yield; }
    this.rt.texture.generateMipmaps = gm; renderer.setRenderTarget(null);
  }
  buildStars(p) {
    const S = skyStars(p), a = [], d = new THREE.Vector3();
    for (const s of S) {
      d.copy(s.pos).sub(p); const ly = d.length(); if (ly < .02) continue;
      const F = s.L / (ly * ly) * 97; // ~1 para magnitude 0
      if (F < .0016) continue; a.push([d.x / ly, d.y / ly, d.z / ly, F, s.T || 3000]);
    }
    a.sort((x, y) => y[3] - x[3]); if (a.length > 16000) a.length = 16000;
    const n = a.length, P = new Float32Array(n * 3), C = new Float32Array(n * 4);
    a.forEach((s, i) => { P.set(s.slice(0, 3), i * 3); const c = tempColor(s[4]), I = Math.pow(s[3], .62); C.set([c[0] * .6 + .4, c[1] * .6 + .4, c[2] * .6 + .4, I], i * 4); });
    if (this.pts) { this.group.remove(this.pts); this.pts.geometry.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4));
    this.pts = new THREE.Points(g, this.pmat); this.pts.frustumCulled = false; this.pts.renderOrder = -99; this.group.add(this.pts);
  }
}
