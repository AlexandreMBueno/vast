// Pós-processamento. Ordem: cena → oclusão e sombra de contato → ar, nuvens e reflexo na água → antisserrilhado temporal
// (que também reconstrói a resolução) → bloom → borrão de movimento, exposição, tom e grão.
import * as THREE from 'three';
import { ATMO, N3, VZ, fsMat, fsPass, CUBEDIR } from './glsl.js';

const AIR = /* glsl */`
precision highp float; ${ATMO}${N3}
uniform float uTime;
struct At{ vec3 c; float R,top,H,camH; vec3 bR,bM,sun,sunC; float cAlt,cOn,cThick; vec3 cCol; mat3 w2l; vec4 sty; };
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
  if(A.sty.w>0.) L=mix(L,dot(L,vec3(.3,.55,.15))*A.sty.rgb,A.sty.w); // céu ilustrado
  col=col*T+L;
}`;

const CAMU = 'uniform highp sampler2D uDep; uniform float uTanF,uAsp; varying vec2 vUv;';
// ─── oclusão ambiente por horizonte + sombra de contato rumo ao sol (meia resolução) ─
const AOF = /* glsl */`
precision highp float; ${CAMU}${VZ} uniform float uFr; uniform vec4 uSunV; uniform vec2 uPx;
vec3 P(vec2 uv){ uv=(clamp(floor(uv/uPx),vec2(0.),1./uPx-1.)+.5)*uPx; float z=min(vz(textureLod(uDep,uv,0.).r),1e7); return vec3((uv*2.-1.)*vec2(uTanF*uAsp,uTanF)*z,-z); }
void main(){
  vec2 u0=(floor(gl_FragCoord.xy)*2.+.5)*uPx; vec3 p=P(u0); float z=-p.z; if(z>3e4){ gl_FragColor=vec4(1.); return; }
  vec3 l=P(u0-vec2(uPx.x,0.)),r=P(u0+vec2(uPx.x,0.)),b=P(u0-vec2(0.,uPx.y)),t=P(u0+vec2(0.,uPx.y));
  vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p; vec3 N=normalize(cross(dx,dy));
  ivec2 c4=ivec2(gl_FragCoord.xy)&3; int bi=(c4.x^c4.y)&1, bj=((c4.x^c4.y)>>1)&1, by=(bi<<3)|((c4.y&1)<<2)|(bj<<1)|((c4.y>>1)&1); float n1=fract((float(by)+.5)/16.+uFr*.618034), n2=fract(float((by*7+3)&15)/16.+uFr*.754878);
  float R=clamp(z*.075,.12,70.), sr=min(R/(z*uTanF*2.),.22), occ=0.;
  for(int i=0;i<3;i++){ float a=(float(i)+n1)*1.0471976; vec2 d=vec2(cos(a)/uAsp,sin(a))*sr;
    for(int s=0;s<2;s++){ float h=0.; for(int k=0;k<4;k++){ float q=(float(k)+.15+.85*n2)*.25; vec3 v=P(u0+d*q*q)-p; float L=length(v); h=max(h,(dot(N,v)/max(L,1e-5)-.12)*clamp(1.25-L*L/(R*R),0.,1.)); } occ+=h; d=-d; } }
  float ao=clamp(1.-occ/6.*1.5,0.,1.), cs=1.;
  if(uSunV.w>.5){ float nl=dot(N,uSunV.xyz), L=clamp(z*.07,.12,30.), hit=0.; if(nl>.01){ vec3 q=p+N*z*.0015; for(int i=1;i<=12;i++){ float f=(float(i)-n1*.9)/12.; vec3 w=q+uSunV.xyz*L*f*f; if(w.z>-.05) break; vec2 uv=w.xy/(-w.z*vec2(uTanF*uAsp,uTanF))*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; vec3 o=P(uv); float g=o.z-w.z, e=dot(N,o-p); if(g>z*.0008&&g<L*.4&&e>z*.0025+length(o-p)*.05){ hit=1.-f*f; break; } }
    cs=1.-min(hit*1.4,1.)*smoothstep(.01,.12,nl); } }
  gl_FragColor=vec4(ao*ao,cs,0.,1.);
}`;
// ─── junta as 16 amostras vizinhas que estão no mesmo plano (1/z é linear na tela) ─
const AOB = /* glsl */`
precision highp float; ${CAMU}${VZ} uniform sampler2D uAO; uniform vec2 uPx;
float I(ivec2 c){ ivec2 m=ivec2(1./uPx+.5)-1; return 1./vz(texelFetch(uDep,clamp(c*2,ivec2(0),m),0).r); }
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy), m=textureSize(uAO,0)-1; float z=I(c); if(z<3.3e-5){ gl_FragColor=vec4(1.); return; }
  float l=z-I(c-ivec2(1,0)), r=I(c+ivec2(1,0))-z, b=z-I(c-ivec2(0,1)), t=I(c+ivec2(0,1))-z; vec2 g=vec2(abs(l)<abs(r)?l:r,abs(b)<abs(t)?b:t);
  vec2 s=vec2(0.); float w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ ivec2 o=ivec2(x,y), q=c+o; if(any(lessThan(q,ivec2(0)))||any(greaterThan(q,m))) continue; float k=(abs(x)==2?.5:1.)*(abs(y)==2?.5:1.); k*=exp(-abs(I(q)-z-dot(g,vec2(o)))/z*90.)+1e-5; s+=texelFetch(uAO,q,0).rg*k; w+=k; }
  gl_FragColor=vec4(s/w,0.,1.);
}`;
// ─── ar, nuvens, água ────────────────────────────────────────────────
const ATM = /* glsl */`${AIR}${CAMU}${VZ}
uniform sampler2D uCol,uAO; uniform vec2 uJ,uAPx; uniform mat3 uCam; uniform samplerCube uEnv; uniform vec3 uWOff; uniform float uAOk,uWat;
vec2 aoAt(float z){ vec2 q=vUv/uAPx-.5,i=floor(q),f=q-i; vec2 s=vec2(0.); float w=0.; for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 o=vec2(x,y),u=(i+o+.5)*uAPx; float k=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.02; k*=exp(-abs(vz(textureLod(uDep,u,0.).r)-z)/z*50.)+1e-4; s+=textureLod(uAO,u,0.).rg*k; w+=k; } return s/w; }
vec3 water(vec3 col, vec3 rd, float dist, vec3 v){ // reflexo por raios na tela; onde não há, o céu em volta
  vec3 p=rd*dist, up=normalize(p-uA[0].c); vec3 q=(p+uWOff); float fk=exp(-dist/900.), fm=exp(-dist/9000.);
  vec3 w=(n3(q*vec3(.03125)+vec3(uTime*.021,0.,uTime*.013)).yzw)*.055*fk+(n3(q*vec3(.00390625)-vec3(0.,uTime*.006,uTime*.004)).yzw)*.05*fm+n3(q*vec3(.1875)+vec3(uTime*.09)).yzw*.03*exp(-dist/90.);
  vec3 N=normalize(up+w-up*dot(w,up)); float nv=max(dot(N,-rd),.0); float F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(rd,N); float ru=dot(R,up); if(ru<.02) R=normalize(R+up*(.03-ru));
  vec3 e=textureLod(uEnv,R,1.+1.5*(1.-fk)).rgb; mat3 iv=transpose(uCam); vec3 rv=iv*R, pv=v*dist, hc=vec3(0.); float ha=0.;
  if(dist<2.5e4){ float st=dist*.045, t=st*(.4+.6*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))); for(int i=0;i<22;i++){ vec3 s=pv+rv*t; if(s.z>-.05) break; vec2 uv=s.xy/(-s.z*vec2(uTanF*uAsp,uTanF))*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; float z=vz(textureLod(uDep,uv,0.).r), g=-s.z-z; if(g>0.&&g<st*2.2+z*.02){ vec4 c=textureLod(uCol,uv,0.); if(c.a<5.5){ hc=min(c.rgb,vec3(30.)); vec2 b=smoothstep(vec2(0.),vec2(.08),uv)*smoothstep(vec2(0.),vec2(.08),1.-uv); ha=b.x*b.y; } break; } t+=st; st*=1.24; } }
  return mix(col,mix(e,hc,ha),clamp(F,0.,1.)*uWat);
}
void main(){
  vec2 q=((vUv-uJ)*2.-1.)*vec2(uTanF*uAsp,uTanF); vec3 v=normalize(vec3(q,-1.)); vec3 rd=normalize(uCam*v);
  vec4 c4=textureLod(uCol,vUv,0.); vec3 col=clamp(c4.rgb,vec3(0.),vec3(400.)); float z=vz(textureLod(uDep,vUv,0.).r), dist=z>1e29?1e30:z/-v.z; float id=c4.a;
  if(z<3e4&&uAOk>0.&&id>.5){ vec2 a=aoAt(z); float lu=dot(col,vec3(.3,.6,.1)); vec3 al=clamp(col*1.4,0.,.9); float A=mix(1.,a.x,uAOk); vec3 mb=max(vec3(A),((A*(2.04*al-.33)+(-4.79*al+.64))*A+(2.75*al+.69))*A); vec3 k=mb*mix(1.,.42+.58*a.y,uAOk); col*=mix(k,vec3(1.),smoothstep(2.5,8.,lu)); }
  if(id>5.5&&id<6.5&&uN>0) col=water(col,rd,dist,v);
  if(uN>1) apply(1,uA[1],rd,dist,col); if(uN>0) apply(0,uA[0],rd,dist,col);
  gl_FragColor=vec4(col,id);
}`;
// ─── velocidade por pixel ────────────────────────────────────────────
const VEL = /* glsl */`
uniform mat4 uP0,uP2; // mundo parado e nave: posição de agora → tela do quadro anterior
vec2 prevUv(vec2 uv, float z, float id){ if(id>2.5&&id<3.5) return uv; vec2 q=(uv*2.-1.)*vec2(uTanF*uAsp,uTanF); vec3 d=uCam*vec3(q,-1.); vec4 p=z>1e29?vec4(d,0.):vec4(d*z,1.); vec4 c=(id>1.5&&id<2.5?uP2:uP0)*p; return c.w<=0.?uv:c.xy/c.w*.5+.5; }`;
// ─── antisserrilhado temporal com reconstrução de resolução ──────────
const TAA = /* glsl */`
precision highp float; ${CAMU}${VZ} uniform mat3 uCam; ${VEL}
uniform sampler2D uCur,uHis; uniform vec2 uIn,uOut,uJit; uniform float uReset;
vec3 enc(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 dec(vec3 y){ vec3 c=max(vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.0022); }
vec4 cat(vec2 uv){ vec2 s=uv*uOut,a=floor(s-.5)+.5,f=s-a; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,o=w2/w; vec2 p0=(a-1.)/uOut,p3=(a+2.)/uOut,p=(a+o)/uOut;
  vec4 r=texture(uHis,vec2(p.x,p0.y))*w.x*w0.y+texture(uHis,vec2(p0.x,p.y))*w0.x*w.y+texture(uHis,p)*w.x*w.y+texture(uHis,vec2(p3.x,p.y))*w3.x*w.y+texture(uHis,vec2(p.x,p3.y))*w.x*w3.y; return max(r/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y),0.); }
void main(){
  vec2 ip=vUv*uIn; ivec2 c=ivec2(floor(ip+uJit)), mx=ivec2(uIn)-1; float up=uOut.x/uIn.x;
  vec3 m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mxx=vec3(-9.),sum=vec3(0.); float ws=0.,wm=0.,zc=1e30,ic=0.,re=0.; 
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 t=clamp(c+ivec2(x,y),ivec2(0),mx); vec4 s=texelFetch(uCur,t,0); vec3 e=enc(s.rgb); vec2 d=vec2(c+ivec2(x,y))+.5-uJit-ip; float d2=dot(d,d); float w=exp(-d2*2.3); sum+=e*w; ws+=w; wm=max(wm,exp(-d2*up*up*1.6)); m1+=e; m2+=e*e; mn=min(mn,e); mxx=max(mxx,e);
    float z=vz(texelFetch(uDep,t,0).r); if(s.a>3.5&&s.a<4.5) re=1.; if(z<zc){ zc=z; ic=s.a; } }
  vec3 cur=sum/ws; vec2 pu=prevUv(vUv,zc,ic); vec2 mv=(pu-vUv)*uOut; float sp=length(mv);
  if(uReset>.5||pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.){ gl_FragColor=vec4(dec(cur),0.); return; }
  m1/=9.; m2=sqrt(max(m2/9.-m1*m1,0.)); float g=mix(1.6,1.,clamp(sp*.08+re,0.,1.)); vec3 lo=max(mn,m1-m2*g),hi=min(mxx,m1+m2*g);
  vec4 hs=cat(pu); vec3 h=enc(hs.rgb), cc=(lo+hi)*.5, ex=(hi-lo)*.5+1e-4, dv=(h-cc)/ex; float k=max(abs(dv.x),max(abs(dv.y),abs(dv.z))); if(k>1.) h=cc+(h-cc)/k;
  float a=mix(.045,.12,clamp(sp*.03,0.,1.)); a=max(a*mix(.35,1.,wm)*(up>1.05?1.25:1.),.02); a=mix(a,.35,re*.6); a=max(a,1./(hs.a+1.));
  gl_FragColor=vec4(dec(mix(h,cur,a)),min(hs.a+1.,40.));
}`;
// ─── exposição automática: média logarítmica da cena, com peso no centro ─
const LUM = /* glsl */`precision highp float; uniform sampler2D t,uPrev; uniform float uK,uDay; varying vec2 vUv;
void main(){ float s=0.,w=0.; for(int y=0;y<9;y++)for(int x=0;x<14;x++){ vec2 u=(vec2(x,y)+.5)/vec2(14.,9.); float k=1.-.6*length(u-.5); s+=log(dot(min(texture(t,u).rgb,vec3(20.)),vec3(.25,.6,.15))+.004)*k; w+=k; }
  float a=exp(s/w), e=clamp(pow(.2/a,.34),.62,mix(1.1,1.35,uDay)), p=texture(uPrev,vec2(.5)).r; gl_FragColor=vec4(p>0.?mix(p,e,uK):e,a,0.,1.); }`;
const COPY = 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=texture(t,vUv); }';
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float uFirst; varying vec2 vUv;
vec3 s(float x,float y){ vec3 c=texture(t,vUv+vec2(x,y)*px).rgb; if(uFirst>.5){ c=min(c,vec3(60.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.9,l)*.9+.02; } return c; }
void main(){ vec3 c=s(0.,0.)*.125+(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125+(s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.))*.0625+(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125; gl_FragColor=vec4(c,1.); }`;
const UP = `uniform sampler2D t,b; uniform vec2 px; uniform float k; varying vec2 vUv;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) c+=texture(t,vUv+vec2(x,y)*px*1.2).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(texture(b,vUv).rgb+c/16.*k,1.); }`;
const FINAL = /* glsl */`
precision highp float; ${CAMU}${VZ} uniform mat3 uCam; ${VEL} uniform sampler2D t,bl,uScn,uLum,uOv; uniform float uOvK; uniform float uTime,uExp,uWarp,uSpeed,uFade,uFlash,uHeat,uShake,uVis,uDmg,uCab,uMB; uniform vec3 uFadeC; uniform vec3 uSunS; uniform vec3 uSunCol; uniform vec2 uPx;
${N3}
vec3 aces(vec3 x){ x*=.72; const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
float disc(vec2 p,float r,float s){ return smoothstep(r,r*(1.-s),length(p)); }
void main(){
  vec2 uv=vUv, c=uv-.5; vec2 ca=vec2(c.x*uAsp,c.y); float r=length(ca); float wp=uWarp;
  float zz=vz(textureLod(uDep,vUv,0.).r), nr=uCab>0.?step(zz,uCab):0.; // a cabine não treme nem borra com a dobra
  if(wp>0.) uv=.5+c*(1.-wp*.35*exp(-r*2.)); if(uCab>0.&&(nr>.5||vz(textureLod(uDep,uv,0.).r)<uCab)) uv=vUv;
  if(uHeat>0.) uv+=n3(vec3(uv*3.,uTime*.9)).xy*.0022*uHeat;
  float ab=.0009+(uSpeed*.004+wp*.02+uShake*.002)*(1.-nr); vec3 col=texture(t,uv).rgb; vec2 o=c*r*ab; col.r=texture(t,uv+o).r; col.b=texture(t,uv-o).b;
  { vec3 a=texture(t,uv+vec2(uPx.x,0.)).rgb,b=texture(t,uv-vec2(uPx.x,0.)).rgb,d=texture(t,uv+vec2(0.,uPx.y)).rgb,e=texture(t,uv-vec2(0.,uPx.y)).rgb; vec3 lo=min(col,min(min(a,b),min(d,e))),hi=max(col,max(max(a,b),max(d,e))); vec3 s=col+(col-(a+b+d+e)*.25)*.55; col=clamp(s,lo,hi); } // nitidez sem halo
  if(uMB>0.&&wp<=0.){ float id=textureLod(uScn,vUv,0.).a; if(id<1.5||id>2.5){ vec2 mv=(vUv-prevUv(vUv,zz,id))*uMB; float ml=length(mv*vec2(uAsp,1.)); if(ml>.0011){ mv*=min(1.,.035/ml); float jn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; vec3 a=col; float w=1.; for(int i=-4;i<=4;i++){ if(i==0) continue; vec2 q=uv+mv*(float(i)+jn)/4.; float qi=textureLod(uScn,q,0.).a; float k=(qi>1.5&&qi<3.5)?0.:1.; a+=min(texture(t,q).rgb,vec3(40.))*k; w+=k; } col=a/w; } } }
  if(nr<.5&&(uSpeed>.02||wp>.02)){ vec3 a=vec3(0.); float w=uSpeed*.05+wp*.18; for(int i=1;i<=7;i++){ vec2 q=uv-c*w*float(i)/7.*smoothstep(.12,.8,r); if(uCab>0.&&vz(textureLod(uDep,q,0.).r)<uCab) q=uv; a+=min(texture(t,q).rgb,vec3(6.)); } col=mix(col,a/7.,.75*smoothstep(.1,.6,r)); }
  vec3 bm=texture(bl,uv).rgb; col=mix(col,col*.985+bm*.075,1.);
  if(uOvK>0.){ vec4 o=textureLod(uOv,vUv,0.); col=col*(1.-o.a)+o.rgb; } // telas, visor e letreiros da cabine: resolução cheia, sem desfoque
  if(uSunS.z>0.){ vec2 s=uSunS.xy*vec2(uAsp,1.); vec2 p=ca; float vis=uVis*uSunS.z; vec3 f=vec3(0.); vec2 ax=-s; 
    f+=vec3(.25,.5,1.)*disc(p-ax*.55,.055,.3)*.035+vec3(.9,.5,.2)*disc(p-ax*.8,.028,.5)*.05+vec3(.3,.9,.6)*disc(p-ax*1.35,.085,.2)*.022+vec3(.8,.3,.6)*disc(p+ax*.42,.04,.6)*.03+vec3(.5,.6,1.)*disc(p-ax*1.75,.15,.12)*.016;
    float rr=length(p-s); f+=vec3(.55,.7,1.)*exp(-abs(p.y-s.y)*150.)*exp(-abs(p.x-s.x)*2.6)*.22; f+=uSunCol*exp(-rr*7.)*.12; col+=f*uSunCol*vis; }
  if(wp>0.&&nr<.5){ // túnel de dobra
    float a=atan(ca.y,ca.x); float z=.35/max(r,.02); vec2 dir=ca/max(r,1e-3); float tt=uTime*2.4;
    vec3 n1=n3(vec3(dir*1.1,z*.16+tt*.42)).xyz, n2=n3(vec3(dir*3.3+n1.xy*.2,z*.06+tt*.55)).xyz; float st=pow(max(0.,n2.x*1.4+n1.y*.9),2.2);
    float line=pow(max(0.,n3(vec3(dir*7.5,z*.018+tt*.22)).a*1.5),3.5); vec3 w=mix(vec3(.12,.25,.9),vec3(.75,.35,.95),.5+.5*n1.z)*st*2.2+vec3(.8,.9,1.)*line*5.; w*=smoothstep(.0,.28,r); w+=vec3(.75,.85,1.)*exp(-r*11.)*2.6;
    col=mix(col,w,smoothstep(.25,.85,wp)); }
  col*=uExp*texture(uLum,vec2(.5)).r; col=aces(col); { float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,1.06); col*=mix(vec3(.965,.985,1.045),vec3(1.02,1.,.965),smoothstep(.02,.6,l)); } col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col));
  col*=1.-.3*smoothstep(.45,1.2,r); float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*113.,vec2(12.9898,78.233)))*43758.5453); col+=(g-.5)*(.012+.01*uShake);
  col=mix(col,vec3(1.),uFlash); col=mix(col,uFadeC,uFade); gl_FragColor=vec4(col,1.);
}`;


// ─── sonda de ambiente ───────────────────────────────────────────────
// O céu real em volta do jogador (Via Láctea, ar, planeta iluminado) num cubo HDR; é ele que ilumina e se reflete em tudo.
const PRB = /* glsl */`${AIR}${CUBEDIR}
uniform samplerCube uSky; uniform float uDim; uniform vec4 uBd[2]; uniform vec3 uBc[2],uBs[2],uBl[2];
void main(){ vec3 rd=cubeDir(); float dist=1e30; vec3 col=textureLod(uSky,rd,3.5).rgb*uDim;
  for(int i=0;i<2;i++){ if(uBd[i].w<=0.) continue; vec3 oc=-uBd[i].xyz; float R=uBd[i].w,b=dot(oc,rd),cc=dot(oc,oc)-R*R,D=b*b-cc; if(D<0.) continue; float t=-b-sqrt(D); if(cc<0.) t=0.; if(t<0.||t>dist) continue; dist=max(t,1.); vec3 n=normalize(oc+rd*t); float mu=dot(n,uBs[i]); col=uBc[i]*(uBl[i]*smoothstep(-.03,.06,mu)*max(mu,0.)+uBl[i]*.09*smoothstep(-.2,.3,mu))+.0006; }
  if(uN>1) apply(1,uA[1],rd,dist,col); if(uN>0) apply(0,uA[0],rd,dist,col); gl_FragColor=vec4(min(col,vec3(14.)),1.); }`;
export class Probe {
  constructor(renderer, ua, sky) {
    const w = x => ({ value: x }), V = () => new THREE.Vector3(); this.r = renderer; this.f = 0; this.n = 0;
    this.rt = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.rt.texture.mipmapsAutoUpdate = false;
    this.u = { ...ua, uFace: w(0), uSky: w(sky.rt.texture), uDim: sky.uS.uDim, uSteps: w(7), uBd: w([new THREE.Vector4(), new THREE.Vector4()]), uBc: w([V(), V()]), uBs: w([V(), V()]), uBl: w([V(), V()]), uGlow: w(V()), uGD: w(V()) };
    this.m = fsMat(PRB, this.u); this.all();
    // entregue ao three.js já como mapa filtrado: os mips servem de aspereza, sem o custo do filtro GGX
    const t = this.tex = new THREE.CubeTexture(); t.mapping = THREE.CubeReflectionMapping; t.isRenderTargetTexture = true; t.isPMREMTexture = true; t.mipmaps = Array.from({ length: 6 }, (_, i) => ({ width: 64 >> i, height: 64 >> i })); t.type = THREE.HalfFloatType; t.colorSpace = THREE.LinearSRGBColorSpace;
    const P = renderer.properties; P.get(t).__webglTexture = P.get(this.rt.texture).__webglTexture; P.get(t).__webglInit = true;
  }
  face(i) { this.u.uFace.value = i; this.rt.texture.mipmapsAutoUpdate = i === 5; fsPass(this.r, this.m, this.rt, i); }
  all() { for (let i = 0; i < 6; i++) this.face(i); this.f = 0; }
  step() { this.face(this.f); this.f = (this.f + 1) % 6; }
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JIT = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]);
export class Post {
  constructor(renderer, n3) {
    this.r = renderer; const w = x => ({ value: x }), V = () => new THREE.Vector3(), V2 = () => new THREE.Vector2(), M = () => new THREE.Matrix4();
    const at = () => ({ c: V(), R: 1, top: 1, H: 1, camH: 1, bR: V(), bM: V(), sun: V(), sunC: V(), cAlt: 1, cOn: 0, cThick: 1, cCol: V(), w2l: new THREE.Matrix3(), sty: new THREE.Vector4() });
    this.black = new THREE.WebGLCubeRenderTarget(1); this.A = [at(), at()]; this.fr = 0; this.reset = true; this.taa = true; this.mb = 1;
    const C = this.uc = { uDep: w(null), uFC: w(1), uNear: w(.12), uTanF: w(1), uAsp: w(1), uCam: w(new THREE.Matrix3()), uP0: w(M()), uP2: w(M()) };
    this.ua = { ...C, uN3: w(n3), uCol: w(null), uAO: w(null), uAPx: w(V2()), uJ: w(V2()), uAOk: w(1), uWat: w(1), uEnv: w(this.black.texture), uWOff: w(V()), uTime: w(0), uA: w(this.A), uN: w(0), uC0: w(this.black.texture), uC1: w(this.black.texture), uSteps: w(16), uFlash: w(0) };
    this.uo = { ...C, uFr: w(0), uSunV: w(new THREE.Vector4()), uPx: w(V2()) };
    this.ut = { ...C, uCur: w(null), uHis: w(null), uIn: w(V2()), uOut: w(V2()), uJit: w(V2()), uReset: w(1) };
    this.ul = { t: w(null), uPrev: w(null), uK: w(1), uDay: w(0) };
    this.uf = { ...C, uN3: w(n3), t: w(null), bl: w(null), uScn: w(null), uLum: w(null), uOv: w(null), uOvK: w(0), uMB: w(0), uTime: w(0), uExp: w(1), uWarp: w(0), uSpeed: w(0), uFade: w(1), uFadeC: w(V()), uFlash: w(0), uHeat: w(0), uShake: w(0), uVis: w(0), uDmg: w(0), uCab: w(0), uSunS: w(V()), uSunCol: w(new THREE.Vector3(1, 1, 1)), uPx: w(V2()) };
    this.ud = { t: w(null), px: w(V2()), uFirst: w(0) }; this.uu = { t: w(null), b: w(null), px: w(V2()), k: w(1) }; this.uy = { t: w(null) };
    this.mA = fsMat(ATM, this.ua); this.mO = fsMat(AOF, this.uo); this.uob = { ...C, uPx: this.uo.uPx, uAO: w(null) }; this.mB = fsMat(AOB, this.uob); this.mT = fsMat(TAA, this.ut); this.mL = fsMat(LUM, this.ul); this.mF = fsMat(FINAL, this.uf); this.mD = fsMat(DOWN, this.ud); this.mU = fsMat(UP, this.uu); this.mC = fsMat(COPY, this.uy); this.bloomOn = true;
    const o1 = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.lum = [new THREE.WebGLRenderTarget(1, 1, o1), new THREE.WebGLRenderTarget(1, 1, o1)];
    this.pv = M(); this.pp = V(); this.po = { p: V(), q: new THREE.Quaternion(), on: false }; this.t1 = M(); this.t2 = M();
  }
  // W×H: saída; k: fração da resolução em que a cena é desenhada
  size(W, H, k = 1) {
    const w = Math.max(160, Math.round(W * k)), h = Math.max(90, Math.round(H * k)), o = { type: THREE.HalfFloatType, depthBuffer: false };
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; [...(this.his || []), this.cmp, ...(this.d || []), ...(this.up || [])].forEach(t => t?.dispose()); this.cmp = null; this.his = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, o)); this.d = []; this.up = []; this.reset = true;
      for (let i = 1; i <= 7; i++) { const a = Math.max(2, W >> i), b = Math.max(2, H >> i); this.d.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 7) this.up.push(new THREE.WebGLRenderTarget(a, b, o)); } }
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; [this.scene, this.at, this.ao, this.ao2].forEach(t => t?.dispose());
      this.scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.LinearFilter }); const d = this.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter;
      this.at = new THREE.WebGLRenderTarget(w, h, o); this.ao = new THREE.WebGLRenderTarget(w + 1 >> 1, h + 1 >> 1, { depthBuffer: false }); this.ao2 = this.ao.clone(); }
  }
  // cp: câmera no referencial do corpo atual; obj: {p, q} da nave relativa à câmera
  render(scene, cam, { cp, obj, sun, dt = 1 / 60 } = {}) {
    const R = this.r, a = this.ua, C = this.uc, { w, h, W, H } = this, P = cam.projectionMatrix.elements; this.fr++;
    const clean = this.t1.copy(cam.projectionMatrix), j = this.taa ? JIT[this.fr % 16] : [0, 0], V0 = cam.matrixWorldInverse; const pvNow = new THREE.Matrix4().multiplyMatrices(clean, V0);
    { // matrizes do quadro anterior
      const d = this.t2.makeTranslation(cp.x - this.pp.x, cp.y - this.pp.y, cp.z - this.pp.z); C.uP0.value.multiplyMatrices(this.pv, d);
      if (obj && this.po.on) { const M = new THREE.Matrix4().compose(this.po.p, this.po.q, ONE), N = new THREE.Matrix4().compose(obj.p, obj.q, ONE).invert(); C.uP2.value.multiplyMatrices(this.pv, M).multiply(N); } else C.uP2.value.copy(C.uP0.value);
    }
    P[8] -= 2 * j[0] / w; P[9] -= 2 * j[1] / h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    R.setRenderTarget(this.scene); R.clear(); R.render(scene, cam); cam.projectionMatrix.copy(clean); cam.projectionMatrixInverse.copy(clean).invert();
    C.uDep.value = this.scene.depthTexture; C.uFC.value = 2 / Math.log2(cam.far + 1); C.uNear.value = cam.near; C.uTanF.value = Math.tan(cam.fov * Math.PI / 360); C.uAsp.value = cam.aspect; C.uCam.value.setFromMatrix4(cam.matrixWorld);
    if (a.uAOk.value > 0) { const o = this.uo; o.uFr.value = this.taa ? this.fr % 16 : 0; o.uPx.value.set(1 / w, 1 / h); const s = sun ? V3.copy(sun).applyQuaternion(Q1.copy(cam.quaternion).invert()) : V3.set(0, 1, 0); o.uSunV.value.set(s.x, s.y, s.z, sun ? 1 : 0); fsPass(R, this.mO, this.ao); this.uob.uAO.value = this.ao.texture; fsPass(R, this.mB, this.ao2); }
    a.uCol.value = this.scene.texture; a.uAO.value = this.ao2.texture; a.uAPx.value.set(1 / this.ao.width, 1 / this.ao.height); a.uJ.value.set(j[0] / w, j[1] / h); fsPass(R, this.mA, this.at);
    // resolução temporal
    const t = this.ut, src0 = this.his[0], dst = this.his[1]; t.uCur.value = this.at.texture; t.uHis.value = src0.texture; t.uIn.value.set(w, h); t.uOut.value.set(W, H); t.uJit.value.set(...j); t.uReset.value = this.reset || !this.taa ? 1 : 0; fsPass(R, this.mT, dst); this.his = [dst, src0]; let img = dst;
    if (this.over) { this.cmp ||= new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); const m = cam.layers.mask, ac = R.autoClear, ca = R.getClearAlpha(); R.autoClear = false; cam.layers.set(1); R.setRenderTarget(this.cmp); R.setClearAlpha(0); R.clear(true, false, false); R.setClearAlpha(ca); R.render(this.over, cam); cam.layers.mask = m; R.autoClear = ac; }
    let src = img.texture, x = W, y = H;
    this.d.forEach((t, i) => { this.ud.t.value = src; this.ud.px.value.set(1 / x, 1 / y); this.ud.uFirst.value = i ? 0 : 1; fsPass(R, this.mD, t); src = t.texture; x = t.width; y = t.height; });
    for (let i = 5; i >= 0; i--) { const q = i === 5 ? this.d[6] : this.up[i + 1]; this.uu.t.value = q.texture; this.uu.b.value = this.d[i].texture; this.uu.px.value.set(1 / q.width, 1 / q.height); fsPass(R, this.mU, this.up[i]); }
    { const l = this.ul, [p, n] = this.lum; l.t.value = dst.texture; l.uPrev.value = p.texture; l.uK.value = this.reset ? 1 : 1 - Math.exp(-dt * 1.6); fsPass(R, this.mL, n); this.lum = [n, p]; this.uf.uLum.value = n.texture; }
    const f = this.uf; f.t.value = img.texture; f.uOv.value = this.over ? this.cmp.texture : null; f.uOvK.value = this.over ? 1 : 0; f.uScn.value = this.scene.texture; f.uMB.value = this.reset ? 0 : this.mb * Math.min(1.5, .0167 / Math.max(dt, .004)) * .5; f.uPx.value.set(1 / W, 1 / H); f.uCab.value = this.near || 0; f.bl.value = this.up[0].texture; fsPass(R, this.mF, null);
    this.pv.copy(pvNow); this.pp.copy(cp); if (obj) { this.po.p.copy(obj.p); this.po.q.copy(obj.q); } this.po.on = !!obj; this.reset = false;
  }
}
const ONE = new THREE.Vector3(1, 1, 1), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion();
