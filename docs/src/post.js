// Pós-processamento: atmosfera volumétrica + nuvens, bloom, reflexo de lente, dobra e revelação final.
import * as THREE from 'three';
import { ATMO, N3, fsMat, fsPass } from './glsl.js';

const ATM = /* glsl */`
precision highp float; ${ATMO}${N3}
uniform sampler2D uCol; uniform highp sampler2D uDep; uniform float uFC,uTanF,uAsp,uTime; uniform mat3 uCam; varying vec2 vUv;
struct At{ vec3 c; float R,top,H,camH; vec3 bR,bM,sun,sunC; float cAlt,cOn,cThick; vec3 cCol; mat3 w2l; };
uniform At uA[2]; uniform int uN; uniform samplerCube uC0,uC1; uniform int uSteps; uniform float uFlash;
vec2 hit(float b,float cc){ float D=b*b-cc; if(D<0.) return vec2(1.,-1.)*1e30; D=sqrt(D); return vec2(-b-D,-b+D); }
void cloud(int i, At A, vec3 oc, vec3 rd, float t, float dist, inout vec3 L, inout vec3 T){
  if(t<=0.||t>dist) return; vec3 p=oc+rd*t, up=normalize(p), d=A.w2l*up; float mu=dot(up,A.sun); vec3 sl=A.w2l*A.sun;
  float base=i==0?texture(uC0,d).r:texture(uC1,d).r; vec3 q=d*(A.R/60000.); float fk=smoothstep(3e6,2e5,t);
  float dn=0.; if(fk>0.){ vec3 a=n3(q*.9).xyz; dn=(fbm4(q*1.3+a*.2)*.5+fbm4(q*5.1+a)*.28+fbm4(q*19.)*.14*smoothstep(3e5,2e4,t))*fk; }
  float v=base+dn*(.25+base*.7)*step(.02,base+dn*.2); float a=smoothstep(.12,.85,v)*A.cThick; a=min(a,.985); float g=abs(dot(rd,up)); a=1.-pow(1.-a,min(1./max(g,.18),3.)); a*=smoothstep(0.,2500.,t); if(a<.003) return;
  vec3 d2=normalize(d+(sl-d*mu)*.0035); float b2=i==0?texture(uC0,d2).r:texture(uC1,d2).r; float self=exp(-max(0.,b2*1.3-base*.6)*.9);
  vec3 Ts=exp(-(A.bR+A.bM)*A.H*chapman(A.R/A.H,A.cAlt/A.H,mu)); float und=dot(rd,up)>0.?.55*(1.-a*.55):1.; // por baixo é mais escura
  float day=smoothstep(-.15,.3,mu); float fw=pow(max(dot(rd,A.sun),0.),8.)*(1.-a)*2.;
  vec3 amb=(A.bR/max(max(A.bR.r,A.bR.g),A.bR.b)*.35+.4)*day*.42*min(1.,A.top/60000.);
  vec3 c=A.cCol*(A.sunC*.36*Ts*smoothstep(-.06,.12,mu)*self*(und+fw)+amb); L+=T*c*a; T*=1.-a;
}
void seg(vec3 si,vec3 xd,float l,inout vec3 L,inout vec3 T){ vec3 e=exp(-xd*l); L+=T*si*(1.-e); T*=e; }
void apply(int i, At A, vec3 rd, float dist, inout vec3 col){
  vec3 oc=-A.c; float b=dot(oc,rd), R=A.R, cT=(A.camH-A.top)*(A.camH+2.*R+A.top); vec2 h=hit(b,cT); if(h.y<=0.||h.x>h.y) return;
  float t0=max(h.x,0.), t1=min(h.y,dist); if(t1<=t0) return;
  float X=R/A.H, nu=dot(rd,A.sun), k=(A.camH)*(2.*R+A.camH), pr=.0597*(1.+nu*nu), g=.78, pm=.0796*(1.-g*g)/pow(1.+g*g-2.*g*nu,1.5);
  vec2 ch=vec2(-1.); if(A.cOn>.5){ ch=hit(b,(A.camH-A.cAlt)*(A.camH+2.*R+A.cAlt)); if(ch.x>ch.y) ch=vec2(-1.); }
  vec3 L=vec3(0.), T=vec3(1.), ext=A.bR+A.bM; float len=t1-t0, prev=t0; float pw=(A.camH<A.top*.6&&dist>len*.999&&b>0.)?1.:(A.camH<A.top?1.7:1.); int n=uSteps;
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int s=1;s<=n;s++){ float f=pow(float(s)/float(n),pw), t=t0+len*f, dt=t-prev, tm=prev+dt*(.35+.3*jit);
    float nn=k+2.*b*tm+tm*tm; float r=sqrt(max(R*R+nn,1.)); float al=max(nn/(r+R),0.)/A.H; vec3 up=(oc+rd*tm)/r; float mu=dot(up,A.sun); float d=exp(-al);
    vec3 st=exp(-ext*A.H*chapman(X,al,mu)); 
    vec3 sc=(A.bR*pr+A.bM*pm)*st*5.2 + (A.bR+A.bM*.6)*.018*smoothstep(-.18,.25,mu);
    vec3 si=sc*A.sunC/max(ext,1e-12), xd=ext*d; // o passo é dividido onde a camada de nuvens é cruzada
    if(ch.x>prev&&ch.x<=t){ seg(si,xd,ch.x-prev,L,T); cloud(i,A,oc,rd,ch.x,dist,L,T); prev=ch.x; }
    if(ch.y>prev&&ch.y<=t){ seg(si,xd,ch.y-prev,L,T); cloud(i,A,oc,rd,ch.y,dist,L,T); prev=ch.y; }
    seg(si,xd,t-prev,L,T); prev=t; }
  col=col*T+L;
}
void main(){
  vec2 q=(vUv*2.-1.)*vec2(uTanF*uAsp,uTanF); vec3 v=normalize(vec3(q,-1.)); vec3 rd=normalize(uCam*v);
  vec3 col=texture(uCol,vUv).rgb; col=min(col,vec3(400.)); float d=texture(uDep,vUv).r; float dist=d>=.999999?1e30:(exp2(d*2./uFC)-1.)/-v.z;
  if(uN>1) apply(1,uA[1],rd,dist,col); if(uN>0) apply(0,uA[0],rd,dist,col);
  gl_FragColor=vec4(col,1.);
}`;
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float uFirst; varying vec2 vUv;
vec3 s(float x,float y){ vec3 c=texture(t,vUv+vec2(x,y)*px).rgb; if(uFirst>.5){ c=min(c,vec3(60.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.9,l)*.9+.02; } return c; }
void main(){ vec3 c=s(0.,0.)*.125+(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125+(s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.))*.0625+(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125; gl_FragColor=vec4(c,1.); }`;
const UP = `uniform sampler2D t,b; uniform vec2 px; uniform float k; varying vec2 vUv;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) c+=texture(t,vUv+vec2(x,y)*px*1.2).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(texture(b,vUv).rgb+c/16.*k,1.); }`;
const FINAL = /* glsl */`
precision highp float; uniform sampler2D t,bl; uniform highp sampler2D uDep; uniform float uTime,uExp,uWarp,uSpeed,uFade,uAsp,uFlash,uHeat,uShake,uVis,uDmg,uCab; uniform vec3 uFadeC; uniform vec3 uSunS; uniform vec3 uSunCol; uniform vec2 uPx; varying vec2 vUv;
${N3}
vec3 aces(vec3 x){ x*=.72; const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
float disc(vec2 p,float r,float s){ return smoothstep(r,r*(1.-s),length(p)); }
void main(){
  vec2 uv=vUv, c=uv-.5; vec2 ca=vec2(c.x*uAsp,c.y); float r=length(ca); float wp=uWarp;
  float nr=uCab>0.?step(texture(uDep,vUv).r,uCab):0.; // a cabine não treme nem borra com a dobra
  if(wp>0.) uv=.5+c*(1.-wp*.35*exp(-r*2.)); if(uCab>0.&&(nr>.5||texture(uDep,uv).r<uCab)) uv=vUv;
  if(uHeat>0.) uv+=n3(vec3(uv*3.,uTime*.9)).xy*.0022*uHeat;
  float ab=.0009+(uSpeed*.004+wp*.02+uShake*.002)*(1.-nr); vec3 col; vec2 o=c*r*ab; col.r=texture(t,uv+o).r; col.g=texture(t,uv).g; col.b=texture(t,uv-o).b;
  if(nr<.5&&(uSpeed>.02||wp>.02)){ vec3 a=vec3(0.); float w=uSpeed*.05+wp*.18; for(int i=1;i<=7;i++){ vec2 q=uv-c*w*float(i)/7.*smoothstep(.12,.8,r); if(uCab>0.&&texture(uDep,q).r<uCab) q=uv; a+=min(texture(t,q).rgb,vec3(6.)); } col=mix(col,a/7.,.75*smoothstep(.1,.6,r)); }
  vec3 bm=texture(bl,uv).rgb; col+=bm*.085;
  if(uSunS.z>0.){ vec2 s=uSunS.xy*vec2(uAsp,1.); vec2 p=ca; float vis=uVis*uSunS.z; vec3 f=vec3(0.); vec2 ax=-s; 
    f+=vec3(.25,.5,1.)*disc(p-ax*.55,.055,.3)*.035+vec3(.9,.5,.2)*disc(p-ax*.8,.028,.5)*.05+vec3(.3,.9,.6)*disc(p-ax*1.35,.085,.2)*.022+vec3(.8,.3,.6)*disc(p+ax*.42,.04,.6)*.03+vec3(.5,.6,1.)*disc(p-ax*1.75,.15,.12)*.016;
    float rr=length(p-s); f+=vec3(.55,.7,1.)*exp(-abs(p.y-s.y)*150.)*exp(-abs(p.x-s.x)*2.6)*.22; f+=uSunCol*exp(-rr*7.)*.12; col+=f*uSunCol*vis; }
  if(wp>0.&&nr<.5){ // túnel de dobra
    float a=atan(ca.y,ca.x); float z=.35/max(r,.02); vec2 dir=ca/max(r,1e-3); float tt=uTime*2.4;
    vec3 n1=n3(vec3(dir*1.1,z*.16+tt*.42)).xyz, n2=n3(vec3(dir*3.3+n1.xy*.2,z*.06+tt*.55)).xyz; float st=pow(max(0.,n2.x*1.4+n1.y*.9),2.2);
    float line=pow(max(0.,n3(vec3(dir*7.5,z*.018+tt*.22)).a*1.5),3.5); vec3 w=mix(vec3(.12,.25,.9),vec3(.75,.35,.95),.5+.5*n1.z)*st*2.2+vec3(.8,.9,1.)*line*5.; w*=smoothstep(.0,.28,r); w+=vec3(.75,.85,1.)*exp(-r*11.)*2.6;
    col=mix(col,w,smoothstep(.25,.85,wp)); }
  col*=uExp; col=aces(col); col=pow(col,vec3(1./2.2));
  col*=1.-.3*smoothstep(.45,1.2,r); float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*113.,vec2(12.9898,78.233)))*43758.5453); col+=(g-.5)*(.012+.01*uShake);
  col=mix(col,vec3(1.),uFlash); col=mix(col,uFadeC,uFade); gl_FragColor=vec4(col,1.);
}`;

export class Post {
  constructor(renderer, n3) {
    this.r = renderer; const w = x => ({ value: x }), V = () => new THREE.Vector3();
    const at = () => ({ c: V(), R: 1, top: 1, H: 1, camH: 1, bR: V(), bM: V(), sun: V(), sunC: V(), cAlt: 1, cOn: 0, cThick: 1, cCol: V(), w2l: new THREE.Matrix3() });
    this.black = new THREE.WebGLCubeRenderTarget(1);
    this.A = [at(), at()];
    this.ua = { uN3: w(n3), uCol: w(null), uDep: w(null), uFC: w(1), uTanF: w(1), uAsp: w(1), uTime: w(0), uCam: w(new THREE.Matrix3()), uA: w(this.A), uN: w(0), uC0: w(this.black.texture), uC1: w(this.black.texture), uSteps: w(16), uFlash: w(0) };
    this.uf = { uN3: w(n3), t: w(null), bl: w(null), uDep: w(null), uTime: w(0), uExp: w(1), uWarp: w(0), uSpeed: w(0), uFade: w(1), uFadeC: w(V()), uAsp: w(1), uFlash: w(0), uHeat: w(0), uShake: w(0), uVis: w(0), uDmg: w(0), uCab: w(0), uSunS: w(V()), uSunCol: w(new THREE.Vector3(1, 1, 1)), uPx: w(new THREE.Vector2()) };
    this.ud = { t: w(null), px: w(new THREE.Vector2()), uFirst: w(0) }; this.uu = { t: w(null), b: w(null), px: w(new THREE.Vector2()), k: w(1) };
    this.mA = fsMat(ATM, this.ua); this.mF = fsMat(FINAL, this.uf); this.mD = fsMat(DOWN, this.ud); this.mU = fsMat(UP, this.uu); this.samples = 4; this.bloomOn = true;
  }
  size(W, H) {
    if (W === this.W && H === this.H && this.sm === this.samples) return; this.W = W; this.H = H; this.sm = this.samples;
    [this.scene, this.at, ...(this.d || []), ...(this.up || [])].forEach(t => t?.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples, depthBuffer: true }); this.scene.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType);
    this.at = new THREE.WebGLRenderTarget(W, H, o); this.d = []; this.up = [];
    for (let i = 1; i <= 7; i++) { const a = Math.max(2, W >> i), b = Math.max(2, H >> i); this.d.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 7) this.up.push(new THREE.WebGLRenderTarget(a, b, o)); }
  }
  render(scene, cam) {
    const R = this.r; R.setRenderTarget(this.scene); R.clear(); R.render(scene, cam);
    const a = this.ua; a.uCol.value = this.scene.texture; a.uDep.value = this.scene.depthTexture; a.uFC.value = 2 / Math.log2(cam.far + 1); a.uTanF.value = Math.tan(cam.fov * Math.PI / 360); a.uAsp.value = cam.aspect; a.uCam.value.setFromMatrix4(cam.matrixWorld);
    fsPass(R, this.mA, this.at);
    if (this.over) { const m = cam.layers.mask, ac = R.autoClear; R.autoClear = false; cam.layers.set(1); R.setRenderTarget(this.at); R.render(this.over, cam); cam.layers.mask = m; R.autoClear = ac; }
    let src = this.at.texture, w = this.W, h = this.H;
    this.d.forEach((t, i) => { this.ud.t.value = src; this.ud.px.value.set(1 / w, 1 / h); this.ud.uFirst.value = i ? 0 : 1; fsPass(R, this.mD, t); src = t.texture; w = t.width; h = t.height; });
    for (let i = 5; i >= 0; i--) { this.uu.t.value = i === 5 ? this.d[6].texture : this.up[i + 1].texture; this.uu.b.value = this.d[i].texture; const q = i === 5 ? this.d[6] : this.up[i + 1]; this.uu.px.value.set(1 / q.width, 1 / q.height); fsPass(R, this.mU, this.up[i]); }
    this.uf.t.value = this.at.texture; this.uf.uDep.value = this.scene.depthTexture; this.uf.uCab.value = this.near ? Math.log2(1 + this.near) * a.uFC.value / 2 : 0; this.uf.bl.value = this.up[0].texture; this.uf.uAsp.value = cam.aspect; fsPass(R, this.mF, null);
  }
}
