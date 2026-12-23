// Corpos celestes: relevo em quadtree (escala 1:1), gigantes gasosos, anéis, estrelas e buracos negros.
import * as THREE from 'three';
import { N3, ATMO, LOGV, LOGF, FARZ, ADD, MIX, LAY, fsMat, fsPass, CUBEDIR } from './glsl.js';
import { chunkIndex, faceDir, makeTerrain, FACES, N } from './terrain-gen.js';
import { tempColor } from './galaxy.js';

const V3 = THREE.Vector3, v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);
export const maps = {};
const texLoader = new THREE.TextureLoader(), texCache = {};
export function tex(name, srgb = true, ext = 'jpg') {
  if (texCache[name]) return texCache[name];
  const t = texLoader.load(`assets/tex/${name}.${ext}`); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return texCache[name] = t;
}
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

// ─── fila de geração em workers ──────────────────────────────────────
export const pool = {
  ws: [], q: [], map: new Map(), k: 0, ready: [],
  init() {
    const n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
    for (let i = 0; i < n; i++) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = e => { w.busy--; this.ready.push(e.data); this.pump(); }; this.ws.push(w); }
  },
  all(m) { this.ws.forEach(w => w.postMessage(m)); },
  ask(node) { this.q.push(node); },
  pump() {
    for (const w of this.ws) while (w.busy < 2 && this.q.length) {
      let b = 0; for (let i = 1; i < this.q.length; i++) if (this.q[i].pri < this.q[b].pri) b = i;
      const n = this.q[b]; this.q[b] = this.q[this.q.length - 1]; this.q.pop(); if (n.dead) { n.asked = false; continue; }
      const k = ++this.k; this.map.set(k, n); w.busy++; w.postMessage({ t: 'chunk', id: n.P.id, f: n.f, L: n.L, i: n.i, j: n.j, k });
    }
  },
  collect(max) { let c = 0; while (this.ready.length && c < max) { const m = this.ready.shift(), n = this.map.get(m.k); this.map.delete(m.k); if (n && !m.gone && !n.dead && !n.P.dead) { n.P.attach(n, m); c++; } } },
};

const RINGS = /* glsl */`
uniform sampler2D uRingT; uniform vec4 uRing; uniform vec3 uRingC; // r0,r1,seed,dens
float rh(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*12.9898)*43758.5),fract(sin((i+1.)*12.9898)*43758.5),f); }
vec4 ringAt(float r){
  float t=(r-uRing.x)/(uRing.y-uRing.x); if(t<0.||t>1.) return vec4(0.);
  if(uRing.z<2.){ vec4 c=texture(uRingT,vec2(t,.5)); return vec4(c.rgb,c.a); }
  float s=uRing.z*7.; float a=rh(t*7.+s)*.55+rh(t*31.+s)*.3+rh(t*120.+s)*.18+rh(t*600.+s)*.1; a*=smoothstep(.12,.4,rh(t*11.+s+4.)); a*=smoothstep(0.,.03,t)*smoothstep(1.,.95,t);
  return vec4(uRingC*(.7+.5*rh(t*50.+s)), clamp(a*uRing.w*1.4,0.,.96));
}
float ringShadow(vec3 p, vec3 L){ if(uRing.y<=0.) return 1.; float t=-p.y/(abs(L.y)<1e-4?1e-4:L.y); if(t<=0.) return 1.; return 1.-ringAt(length((p+L*t).xz)).a*.85; }
`;

// Os pedaços do relevo moram em blocos grandes de vértices e saem em poucos comandos de desenho.
// O número do vértice diz a qual pedaço ele pertence; os dados de cada pedaço vêm de uma textura.
const NV = (N + 1) ** 2 + 4 * (N + 1), PAGE = 128, glv = f => FACES.map(q => `vec3(${q[f].map(x => x.toFixed(1)).join()})`).join();
const TV = /* glsl */`
attribute vec4 aN; attribute vec4 aC; attribute vec2 aHM;
uniform highp sampler2D uChk; uniform mat3 uRot;
varying vec3 vP,vN,vUp,vW; varying vec4 vC; varying float vH; flat varying highp vec3 uOff,uCamL,uAx,uAy;
${LOGV}
const vec3 FX[6]=vec3[6](${glv(1)}), FY[6]=vec3[6](${glv(2)});
void main(){
  int s=gl_VertexID/${NV}; vec4 a=texelFetch(uChk,ivec2(0,s),0), b=texelFetch(uChk,ivec2(1,s),0); int f=int(b.w+.5);
  uOff=texelFetch(uChk,ivec2(2,s),0).xyz; uCamL=texelFetch(uChk,ivec2(3,s),0).xyz; uAx=FX[f]; uAy=FY[f];
  vec3 up=normalize(b.xyz+position); vec3 p=position+up*aHM.y*a.w;
  vP=p; vN=aN.xyz; vC=aC; vH=aHM.x; vUp=up;
  vW=uRot*p+a.xyz; vec4 mv=viewMatrix*vec4(vW,1.); gl_Position=projectionMatrix*mv;
  #include <logdepthbuf_vertex>
}`;
const TF = /* glsl */`
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
${LOGF}
${ATMO}${N3}${RINGS}
flat varying highp vec3 uOff,uCamL,uAx,uAy; uniform vec3 uSun,uSunC,uAmb,uLiqC,uRock; uniform float uR,uTime,uLiq,uTexOn,uNightOn,uCloudOn,uCloudAlt,uStar,uLamp,uPrb,uGloss,uJn; uniform vec3 uLampP,uLampD; uniform float uSty; uniform vec4 uLay; uniform mat3 uL2W; uniform vec3 uTint;
uniform sampler2D uDet,uTex,uNight; uniform sampler2DArray uGnd; uniform samplerCube uCloud,uEnv; uniform vec4 uAt; uniform vec3 uBR,uBM; // uAt: H,on
uniform sampler2DShadow uShT; uniform mat4 uShM; uniform float uShOn;
varying vec3 vP,vN,vUp,vW; varying vec4 vC; varying float vH;
vec2 equi(vec3 d){ return vec2(atan(-d.z,d.x)/6.2831853+.5, asin(clamp(d.y,-1.,1.))/3.14159265+.5); }
vec4 texEq(sampler2D t, vec3 d){ vec2 u=equi(d); vec2 u2=vec2(fract(u.x+.5)-.5,u.y); vec2 a=dFdx(u),b=dFdy(u),c=dFdx(u2),e=dFdy(u2); if(dot(c,c)+dot(e,e)<dot(a,a)+dot(b,b)){a=c;b=e;} return textureGrad(t,u,a*.7,b*.7); }
float shadow(){ if(uShOn<.5) return 1.; vec4 s=uShM*vec4(vW,1.); vec3 q=s.xyz/s.w; if(any(lessThan(q,vec3(.01)))||any(greaterThan(q,vec3(.99)))) return 1.;
#ifdef USE_REVERSED_DEPTH_BUFFER
  q.z+=.0009;
#else
  q.z-=.0009;
#endif
  float f=0.,ph=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy+uJn*5.588238,vec2(.06711056,.00583715)))); for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.)*.0013,a=float(i)*2.3999632+ph; f+=texture(uShT,vec3(q.xy+vec2(cos(a),sin(a))*r,q.z)); } f/=8.; vec2 e=abs(q.xy-.5)*2.; return mix(f,1.,smoothstep(.8,.98,max(e.x,e.y))); }
// amostra de um material: perto usa ladrilho de 4 m; longe, o de 32 m girado, para não repetir
vec2 gQ,gX,gY; float gF;
vec4 lay(float l){ vec4 a=vec4(0.),b; vec2 r=mat2(.8,.6,-.6,.8)*gQ/32., rx=mat2(.8,.6,-.6,.8)*gX/32., ry=mat2(.8,.6,-.6,.8)*gY/32.; b=textureGrad(uGnd,vec3(r,l),rx,ry); b.xy=mat2(.8,-.6,.6,.8)*(b.xy-.5); 
  if(gF<.99){ a=textureGrad(uGnd,vec3(gQ/4.,l),gX/4.,gY/4.); a.xy=(a.xy-.5)+b.xy*.45; a.zw=mix(a.zw,b.zw,.25); return mix(a,b,gF); } return b; }
void main(){
  #include <logdepthbuf_fragment>
  vec3 up=normalize(vUp), N=normalize(vN), Vv=uCamL-vP; float dist=length(Vv); Vv/=dist;
  vec3 pp=vP+uOff, uAz=cross(uAx,uAy); vec2 q=vec2(dot(pp,uAx),dot(pp,uAy)); vec2 qx=dFdx(q)*.7,qy=dFdy(q)*.7;
  vec4 d1=texture(uDet,q/64.), d2=texture(uDet,q/512.+.3), d3=texture(uDet,q/4096.+.6), d4=texture(uDet,q/32768.+.1);
  vec3 alb=vC.rgb*vC.rgb; float fert=vC.a, slope=1.-dot(N,up), H=vH;
  if(uTexOn>.5){ vec3 t=texEq(uTex,up).rgb; alb=mix(t*alb*2.,t,.25); alb=mix(vec3(dot(alb,vec3(.3,.55,.15))),alb,.84)*uTint; }
  else if(uSty<.5){ float l=dot(alb,vec3(.3,.55,.15)); alb=mix(vec3(l),alb,.66); alb*=mix(vec3(1.),vec3(1.75,1.2,.75),smoothstep(.36,.66,d2.b*.4+d1.a*.35+d3.b*.25)*fert*.75); }
  float dt=d1.b*.3+d2.b*.3+d3.b*.25+d4.b*.15, dv=dt-.5, mid=exp(-dist/900.);
  if(uSty>.5){ // ilustrado: manchas grandes de borda macia, sem granulado
    float p1=smoothstep(.44,.56,d2.b*.35+d3.b*.65), p2=smoothstep(.47,.6,d2.a*.5+d3.a*.5+(d1.b-.5)*.12*exp(-dist/90.)); if(uTexOn>.5) alb=mix(alb,mix(mix(vec3(.34,.21,.11),vec3(.46,.32,.17),p2),mix(vec3(.10,.22,.045),vec3(.20,.31,.06),p2),smoothstep(.2,.55,fert)),step(0.,H)*.8*exp(-dist/2600.)); alb*=mix(.8,1.16,p1); alb=mix(alb,alb*vec3(1.22,1.08,.86),p2*.6); float nr=exp(-dist/34.); if(uTexOn<.5){ float l=dot(alb,vec3(.3,.55,.15)); alb=mix(vec3(l),alb,.86); } alb*=1.+nr*(.17*smoothstep(.42,.6,texture(uDet,q/3.1).b)+.12*smoothstep(.45,.58,texture(uDet,q/1.15+.7).a)-.13); }
  else alb*=1.+dv*1.35;
  float wr=smoothstep(.09,.27,slope+(d2.b-.5)*.1+(d1.b-.5)*.07); vec3 rkc=uRock*(.7+.6*d2.a); if(uSty>.5){ float hb=H/34.+(d3.b-.5)*3.+(d2.b-.5)*.5, b1=smoothstep(.3,.42,fract(hb))*smoothstep(1.,.86,fract(hb)), b2=step(.5,fract(floor(hb)*.381966)); rkc=uRock*mix(.82,1.5,mix(b1*.5,b1,b2)); rkc=mix(rkc,rkc*vec3(1.35,1.02,.8),b2*b1*.6); rkc=mix(uRock*1.15,rkc,exp(-dist/9000.)); wr=smoothstep(.13,.19,slope+(d2.b-.5)*.06); }
  alb=mix(alb,rkc,wr*(uSty>.5?.94:uTexOn>.5?.45:.7)*step(.001,uRock.r+uRock.g));
  vec2 g=(d1.rg-.5)*.45*exp(-dist/2500.)+(d2.rg-.5)*.7*exp(-dist/2e4)+(d3.rg-.5)*.7*exp(-dist/1.6e5)+(d4.rg-.5)*.5; g*=.55+.9*slope; if(uSty>.5) g=(d2.rg-.5)*.32*exp(-dist/2e4)+(d3.rg-.5)*.5*exp(-dist/1.6e5)+(d4.rg-.5)*.4;
  float rough=.94, cav=.5, dn=exp(-dist/1700.);
  if(uSty>.5&&dn>.01){ // uma camada só, suave: menos leituras de textura e nada menor que o pixel
    gF=1.; gQ=q*(wr>.5?1.4:2.2); gX=qx*(wr>.5?1.4:2.2); gY=qy*(wr>.5?1.4:2.2); vec4 a=lay(wr>.5?uLay.z:fert>.35?uLay.w:uLay.x); float k=exp(-dist/160.); g+=a.xy*(wr>.5?.8:0.)*k; if(wr<.5) g+=((texture(uDet,q/9.).rg-.5)*.16+(texture(uDet,q/2.7+.4).rg-.5)*.07*exp(-dist/14.))*exp(-dist/70.); if(wr<.5) a=vec4(0.,0.,.5+(d1.b-.5)*.8,.62); cav=mix(.62,mix(.62,a.w,.5),k); alb*=mix(1.,.86+.28*a.b,k); rough=.9; }
  else if(dn>.01){ // materiais PBR, misturados pela altura de cada um
    gF=smoothstep(14.,110.,dist); float mac=smoothstep(.40,.62,d1.a*.45+d2.a*.55), wp=smoothstep(.12,.6,fert+(d1.b-.5)*.5)*(1.-wr); vec4 W=vec4((1.-mac),mac,0.,0.)*(1.-wr)*(1.-wp); W.z=wr; W.w=wp; vec4 a=vec4(0.),b=a,c=a,e=a,hh=vec4(-9.);
    float px=0.; if(dist<22.){ vec2 vt=vec2(dot(Vv,uAx),dot(Vv,uAy))/max(dot(Vv,up),.35); float hp=textureGrad(uGnd,vec3(q/4.,wp>.5?uLay.w:wr>.5?uLay.z:mac>.5?uLay.y:uLay.x),qx/4.,qy/4.).b; q+=vt*(hp-.6)*.075*smoothstep(22.,6.,dist); }
    gQ=q; gX=qx; gY=qy;
    if(W.x>.01){ a=lay(uLay.x); hh.x=W.x+a.z*.6; } if(W.y>.01){ b=lay(uLay.y); hh.y=W.y+b.z*.6; } if(W.w>.01){ e=lay(uLay.w); hh.w=W.w+e.z*.6; }
    if(W.z>.01){ c=lay(uLay.z)*.999; vec3 an=abs(vec3(dot(N,uAx),dot(N,uAy),dot(N,uAz))); if(an.z<.86){ bool ax=an.x>an.y; float z=dot(pp,uAz); vec3 dx=dFdx(pp)*.7,dy=dFdy(pp)*.7; gQ=ax?vec2(q.y,z):vec2(q.x,z); gX=ax?vec2(qx.y,dot(dx,uAz)):vec2(qx.x,dot(dx,uAz)); gY=ax?vec2(qy.y,dot(dy,uAz)):vec2(qy.x,dot(dy,uAz)); vec4 s=lay(uLay.z); s.xy=ax?vec2(0.,s.x):vec2(s.x,0.); c=mix(s,c,smoothstep(.5,.86,an.z)); } hh.z=W.z+c.z*.6; }
    float m=max(max(hh.x,hh.y),max(hh.z,hh.w))-.16; vec4 w=max(hh-m,0.); w/=w.x+w.y+w.z+w.w; vec4 r=a*w.x+b*w.y+c*w.z+e*w.w;
    g+=r.xy*vec2(1.5)*dn; cav=mix(.5,r.w,dn); alb*=mix(1.,.45+1.1*cav,dn*.85)*(1.+(r.z-.5)*.35*dn); rough=mix(rough,clamp(.9-uGloss*(w.x+w.y*.4)-(cav-.5)*.25-w.z*.08,.18,1.),dn); }
  vec3 T1=normalize(uAx-N*dot(uAx,N)),T2=normalize(uAy-N*dot(uAy,N)), n=normalize(N-(T1*g.x+T2*g.y)*(1.-fert*.25));
  float spec=0.,F0=.035; vec3 emi=vec3(0.); bool water=false;
  float shore=H+(d1.b-.5)*1.2*exp(-dist/600.);
  if(uLiq>.5&&uLiq<1.5){ float wet=smoothstep(2.2,.1,shore)*exp(-dist/3000.); alb*=1.-.5*wet; rough=mix(rough,.32,wet*.8); }
  if(uLiq>.5&&shore<0.){ water=true; float dep=-min(shore,0.); cav=.5;
    if(uLiq>1.5&&uLiq<2.5){ // lava
      vec2 fl=q/220.+vec2(uTime*.004,uTime*.0025); float c1=texture(uDet,fl).b, c2=texture(uDet,q/1700.-uTime*.0008).b, c3=texture(uDet,q/14000.).b, c4=texture(uDet,q/110000.).a; vec4 cr4=texture(uGnd,vec3(q/26.+vec2(uTime*.012,uTime*.007),6.));
      float w=clamp(length(fwidth(q))/220.,0.,1.); float cr=mix(c1,.5,w)*.5+c2*.3+c3*.35+(cr4.b-.45)*.5*exp(-dist/500.); float hot=smoothstep(.62,.3,cr+(c4-.5)*.5); hot=pow(hot,1.7); hot=mix(hot,.05+.25*smoothstep(.0,.35,fbm4(up*2.3+3.))*(.4+smoothstep(-.1,.3,fbm4(up*11.))),smoothstep(3e4,2.5e5,dist));
      alb=vec3(.03,.022,.02)*(.5+cr4.a); rough=.75; emi=uLiqC*(hot*7.+.05)+vec3(1.,.75,.3)*pow(hot,5.)*6.; n=normalize(up-(uAx*(cr4.x-.5)+uAy*(cr4.y-.5))*exp(-dist/300.)); N=up;
    } else {
      float t=uTime; float far=smoothstep(300.,9000.,dist);
      vec2 w=(texture(uDet,q/23.+vec2(t*.013,t*.009)).rg+texture(uDet,q/17.-vec2(t*.011,-t*.015)).rg-1.)*.5+(texture(uDet,q/170.+vec2(-t*.006,t*.004)).rg-.5)*.5+(texture(uDet,q/5.3+vec2(t*.05,-t*.04)).rg-.5)*.35*exp(-dist/80.);
      w*=1.-far*.8; vec3 A1=normalize(uAx-up*dot(uAx,up)),A2=normalize(uAy-up*dot(uAy,up)); n=normalize(up-(A1*w.x+A2*w.y)*.32);
      vec3 shal=mix(alb,uLiqC*5.+vec3(.0,.06,.06)*step(uLiq,1.5),.6); alb=mix(shal*.55,uLiqC,1.-exp(-dep*.045)); 
      float foam=smoothstep(1.6,.0,dep+(d1.b-.5)*4.+sin(t*.8+d1.a*9.)*.5)*exp(-dist/1500.); alb=mix(alb,vec3(.75),foam*.7*step(uLiq,1.5)); rough=mix(.09,.34,far); spec=1.; F0=.02;
    } }
  float mu=dot(up,uSun); vec3 Ts=vec3(1.);
  if(uAt.y>.5){ float X=uR/uAt.x; Ts=exp(-(uBR+uBM)*uAt.x*chapman(X,max(H,0.)/uAt.x,mu)); }
  else Ts=vec3(smoothstep(-.004,.004,mu));
  float cs=1.; if(uCloudOn>.5){ vec3 cd=normalize(up+uSun*uCloudAlt/uR/max(mu,.12)); float cv=texture(uCloud,cd).r; cs=1.-.72*smoothstep(.05,.8,cv); }
  float sh=shadow()*ringShadow(up*uR,uSun);
  float nl=max(dot(n,uSun),0.); if(!water){ nl*=smoothstep(-.02,.06,dot(N,uSun)+.02); nl*=uSty>.5?1.:clamp(nl*1.6+cav*cav*2.4-.05,0.,1.); } // microssombra
  vec3 S=uSunC*Ts*cs*sh; 
  float day=smoothstep(-.16,.35,mu); vec3 amb=uAmb*day*(.55+.45*dot(n,up))*mix(1.,.75,1.-cs);
  float pk=uPrb*exp(-dist/6e4); if(pk>.01) amb=mix(amb,textureLod(uEnv,uL2W*n,4.6).rgb*1.12,pk); amb+=vec3(.0034,.0042,.0064)*uStar;
  float ao=mix(1.,clamp(.35+1.3*cav,0.,1.15),mid);
  vec3 c=alb*(S*nl+amb*ao);
  vec3 h=normalize(uSun+Vv); float nh=max(dot(n,h),0.),nv=max(dot(n,Vv),.02);
  if(spec>.5||dist<4000.){ float a=rough*rough,a2=a*a,dd=nh*nh*(a2-1.)+1.; float D=a2/(3.14159*dd*dd), k=a*.5, Vs=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); float F=F0+(1.-F0)*pow(1.-max(dot(h,Vv),0.),5.); c+=S*min(D*F*Vs,40.)*nl;
    float Fr=F0+(max(1.-rough,F0)-F0)*pow(1.-nv,5.); if(spec>.5) c=mix(c,amb*1.5+S*.03,Fr*.75*day*max(smoothstep(4e4,6e4,dist),1.-uPrb)); else if(rough<.75&&pk>.01) c+=textureLod(uEnv,uL2W*reflect(-Vv,n),rough*4.5).rgb*Fr*pk*ao; }
  if(uNightOn>.5){ vec3 nt=texEq(uNight,up).rgb; nt=max(nt-vec3(.03,.035,.06),0.); emi+=nt*nt*vec3(1.,.66,.36)*6.*smoothstep(.02,-.12,mu)*(.5+d2.b); }
  if(uLamp>0.){ vec3 l=uLampP-vP; float dl=length(l); l/=dl; float sp=smoothstep(.86,.97,dot(-l,uLampD)); c+=alb*vec3(1.,.95,.86)*sp*max(dot(n,l),0.)*uLamp*900./(dl*dl+60.); }
  gl_FragColor=vec4(c+emi,spec>.5&&dist<6e4&&uPrb>.5?6.:1.);
}`;

const CLOUDBAKE = /* glsl */`
precision highp float; ${CUBEDIR}${N3}
uniform sampler2D uT; uniform float uSeed,uCover,uTexOn;
void main(){ vec3 d=cubeDir(); float v;
  if(uTexOn>.5){ vec2 u=vec2(atan(-d.z,d.x)/6.2831853+.5,asin(d.y)/3.14159265+.5); v=textureLod(uT,u,0.).r; }
  else { vec3 s=vec3(uSeed,uSeed*1.7,-uSeed); vec3 p=d*vec3(.42,.75,.42)+s; vec3 w=n3(p*.8).xyz; vec3 w2=n3(p*2.1+w*.35).yzx;
    float n=fbm8(d*.55+s+w*.15+w2*.05); float b=fbm4(d*.2+s*2.+w*.1); float str=1.-abs(fbm4(d*1.4+w*.5+s))*2.; float q=.46-uCover*.86; v=smoothstep(q,q+.55,n*1.15+b*.6+str*.12); }
  gl_FragColor=vec4(v,v,v,1.); }`;

// materiais de cada tipo de mundo: chão, chão alternativo, encosta, vegetação
const LAYK = { rock: [LAY.po, LAY.cascalho, LAY.rocha, LAY.solo], desert: [LAY.areia, LAY.cascalho, LAY.estratos, LAY.solo], temperate: [LAY.cascalho, LAY.areia, LAY.rocha, LAY.solo], ocean: [LAY.areia, LAY.cascalho, LAY.rocha, LAY.solo], exotic: [LAY.areia, LAY.placas, LAY.estratos, LAY.solo], ice: [LAY.neve, LAY.placas, LAY.rocha, LAY.neve], lava: [LAY.placas, LAY.cascalho, LAY.rocha, LAY.placas], toxic: [LAY.placas, LAY.po, LAY.estratos, LAY.solo], mars: [LAY.po, LAY.cascalho, LAY.estratos, LAY.po], venus: [LAY.placas, LAY.estratos, LAY.rocha, LAY.po] };
let IDX = null, GEOS = 0;
class Page extends THREE.Mesh { // um bloco com lugar para n pedaços
  constructor(T, n) {
    const g = new THREE.BufferGeometry(), at = (k, a, c, nm) => { const b = new THREE.BufferAttribute(a, c, nm); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); };
    if (!IDX) { const I = chunkIndex(), a = new Uint32Array(I.length * PAGE); for (let s = 0, o = 0; s < PAGE; s++) for (let i = 0; i < I.length; i++) a[o++] = I[i] + s * NV; IDX = new THREE.BufferAttribute(a, 1); IDX.each = I.length; }
    g.setIndex(IDX); at('position', new Float32Array(n * NV * 3), 3); at('aN', new Int16Array(n * NV * 4), 4, true); at('aC', new Uint8Array(n * NV * 4), 4, true); at('aHM', new Float32Array(n * NV * 2), 2);
    super(g, T.mat); this.n = n; this.d = new Float32Array(n * 16); const t = this.tex = new THREE.DataTexture(this.d, 4, n, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.freeS = Array.from({ length: n }, (_, i) => n - 1 - i); this.list = []; this.frustumCulled = false; this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false;
    this.isBatchedMesh = true; this._multiDrawStarts = new Int32Array(n); this._multiDrawCounts = new Int32Array(n).fill(IDX.each); this._multiDrawCount = 0; this._matricesTexture = this._indirectTexture = this._colorsTexture = null;
    this.onBeforeRender = (r, sc, cam) => { // só o que está dentro da vista
      const e = VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let k = 0; k < 4; k++) { const a = k >> 1, q = k & 1 ? -1 : 1, x = e[3] + q * e[a], y = e[7] + q * e[4 + a], z = e[11] + q * e[8 + a], l = 1 / Math.hypot(x, y, z); PL[k * 4] = x * l; PL[k * 4 + 1] = y * l; PL[k * 4 + 2] = z * l; PL[k * 4 + 3] = (e[15] + q * e[12 + a]) * l; }
      let c = 0; const d = this.d; for (const o of this.list) { const i = o.i * 16, x = d[i], y = d[i + 1], z = d[i + 2], m = -o.rad; if (PL[0] * x + PL[1] * y + PL[2] * z + PL[3] < m || PL[4] * x + PL[5] * y + PL[6] * z + PL[7] < m || PL[8] * x + PL[9] * y + PL[10] * z + PL[11] < m || PL[12] * x + PL[13] * y + PL[14] * z + PL[15] < m) continue; this._multiDrawStarts[c++] = o.i * IDX.each * 4; }
      this._multiDrawCount = c; T.u.uChk.value = this.tex; T.mat.uniformsNeedUpdate = true; };
  }
  put(k, a, i, s) { const b = this.geometry.attributes[k]; b.array.set(a, i * NV * s); b.addUpdateRange(i * NV * s, NV * s); b.needsUpdate = true; }
  dispose() { this.geometry.setIndex(null); this.geometry.dispose(); this.tex.dispose(); }
}
const VP = new THREE.Matrix4(), PL = new Float64Array(16);
export class Terrain {
  static n = 0;
  constructor(b, env) {
    this.b = b; this.s = b.surf; this.R = b.R; this.id = ++Terrain.n; this.env = env; this.group = new THREE.Group(); this.count = 0;
    pool.all({ t: 'planet', id: this.id, s: this.s });
    this.T = makeTerrain(this.s, maps);
    this.maxL = Math.max(3, Math.ceil(Math.log2(this.R * Math.PI / 2 / N / 1.3)));
    const s = this.s, a = b.atmo, rg = b.rings, w = x => ({ value: x });
    const tint = a ? v3(...a.bR).multiplyScalar(1 / Math.max(...a.bR)) : v3();
    this.u = {
      uN3: w(env.n3), uDet: w(env.detail), uChk: w(null), uRot: w(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(b.q))), uSun: w(v3(0, 1, 0)), uSunC: w(v3(3, 3, 3)),
      uAmb: w(a ? tint.lerp(v3(1, 1, 1), .35).multiplyScalar(Math.min(1.1, .35 + a.dens * .55)) : v3()), uLiqC: w(v3(...(b.liquidCol || [0, 0, 0]))), uLiq: w(s.liquid || 0), uRock: w(s.tex ? v3(s.map === 'earth' ? .13 : 0, s.map === 'earth' ? .11 : 0, s.map === 'earth' ? .09 : 0) : v3(...s.pal.rock)),
      uR: w(this.R), uTime: env.time, uTexOn: w(s.tex ? 1 : 0), uTex: w(s.tex ? tex(s.tex) : white), uNightOn: w(s.night ? 1 : 0), uNight: w(s.night ? tex(s.night) : white),
      uCloudOn: w(0), uCloud: w(null), uCloudAlt: w(4000), uStar: w(a ? 7 : 1), uAt: w(new THREE.Vector4(a ? a.H : 1, a ? 1 : 0, 0, 0)), uBR: w(v3(...(a ? a.bR : [0, 0, 0]))), uBM: w(v3(...(a ? a.bM : [0, 0, 0]))),
      uShT: env.shT, uShM: env.shM, uShOn: w(0), uGnd: env.gnd, uEnv: env.prb, uJn: env.jn, uPrb: w(0), uTint: w(b.key === 'mars' ? new THREE.Vector3(1.08, 1.16, .84) : new THREE.Vector3(1, 1, 1)), uL2W: w(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(b.q))), uSty: w(s.sty ? 1 : 0), uLay: w(new THREE.Vector4(...LAYK[b.key] || LAYK[b.kind] || LAYK.rock)), uGloss: w({ ice: .34, lava: .12, toxic: .16 }[b.kind] || .02), uLamp: w(0), uLampP: w(v3()), uLampD: w(v3(0, 0, 1)),
      uRingT: w(rg?.tex ? tex(rg.tex, true, 'png') : white), uRing: w(rg ? new THREE.Vector4(rg.r0, rg.r1, rg.tex ? 0 : rg.seed + 3, rg.dens) : new THREE.Vector4()), uRingC: w(v3(...(rg?.col || [1, 1, 1]))),
    };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: TV, fragmentShader: TF });
    this.roots = []; for (let f = 0; f < 6; f++) this.roots.push(this.node(f, 0, 0, 0));
    this.vis = []; this.pages = []; this.low = 0; this.cam = v3(); this.hMax = this.s.map ? 12000 : this.s.amp * 2.6; this.lod = 3.2; this.qi = b.q.clone().invert();
  }
  node(f, L, i, j) {
    const S = 2 ** L, d = faceDir(f, -1 + 2 * (i + .5) / S, -1 + 2 * (j + .5) / S);
    return { P: this, f, L, i, j, d: v3(...d), size: this.R * Math.PI / 2 / S, kids: null, mesh: null, asked: false, pri: 0, dead: false, seen: 0, hc: 0 };
  }
  height(dirL, cell) { return this.T.height(dirL.x, dirL.y, dirL.z, cell); }
  attach(n, m) {
    let p = this.pages.find(q => q.freeS.length); if (!p) { p = new Page(this, this.pages.length ? PAGE : 24); this.pages.push(p); this.group.add(p); }
    const i = p.freeS.pop(), c = v3(...m.c), P = 32768; p.put('position', m.pos, i, 3); p.put('aN', m.nor, i, 4); p.put('aC', m.col, i, 4); p.put('aHM', m.hm, i, 2);
    p.d.set([0, 0, 0, 0, c.x, c.y, c.z, n.f, c.x % P, c.y % P, c.z % P, 0, 0, 0, 0, 0], i * 16);
    n.mesh = { p, i, rad: m.rad }; n.cw = c.clone().applyQuaternion(this.b.q); n.c = c; n.hc = (m.mn + m.mx) / 2; n.top = m.mx + (m.mx - m.mn) * .2 + n.size * .004; this.low = Math.min(this.low, m.mn); n.born = 0; n.asked = false; this.count++;
  }
  free(n) { n.dead = true; if (n.mesh) { const p = n.mesh.p; p.freeS.push(n.mesh.i); n.mesh = null; this.count--; if (p.freeS.length === p.n && p !== this.pages[0]) { this.pages.splice(this.pages.indexOf(p), 1); this.group.remove(p); p.dispose(); } } if (n.kids) { n.kids.forEach(k => this.free(k)); n.kids = null; } }
  culled(n) { const R = this.R, na = n.size * .72 / R; const a = Math.acos(Math.min(1, Math.max(-1, n.d.dot(this.cd)))); return a > this.hor + na && n.L > 0; }
  under(n) { // o topo do pedaço está abaixo da linha do horizonte?
    const a = Math.acos(Math.min(1, n.d.dot(this.cd))) - n.size * .72 / this.R; return a > this.dip && a > this.dip + Math.acos(Math.min(1, this.lo / (this.R + Math.max(0, n.top)))); }
  visit(n) {
    n.seen = this.frame; if (n.mesh && n.L > 1 && this.under(n)) return; const t = this.tmp ||= v3(); t.copy(n.d).multiplyScalar(this.R + n.hc);
    const dist = Math.max(n.size * .04, t.distanceTo(this.cam) - n.size * .55);
    let split = n.L < this.maxL && dist < n.size * this.lod;
    if (split) {
      n.kids ||= [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => this.node(n.f, n.L + 1, n.i * 2 + a, n.j * 2 + b));
      let ok = true;
      for (const k of n.kids) { k.cul = this.culled(k); if (!k.cul && !k.mesh) { ok = false; this.want(k, dist); } }
      if (ok) { for (const k of n.kids) if (!k.cul) this.visit(k); return; }
    } else if (n.kids) { if (this.frame - (n.kseen || 0) > 0 && n.kids.every(k => this.frame - k.seen > 500)) { n.kids.forEach(k => this.free(k)); n.kids = null; } }
    if (n.mesh) { if (!n.born) n.born = this.env.time.value; n.dist = dist; this.shown++; this.vis.push(n); } else this.want(n, dist);
  }
  want(n, d) { n.pri = d / n.size + n.L * .15; if (!n.asked) { n.asked = true; pool.ask(n); this.pending++; } else this.pending++; }
  update(relCam, frame) { // relCam: câmera relativa ao centro, eixos do mundo (double)
  this.frame = frame; this.pending = 0; this.shown = 0; this.cam.copy(relCam).applyQuaternion(this.qi); const r = this.cam.length(); (this.cd ||= v3()).copy(this.cam).multiplyScalar(1 / r);
  const lo = this.R * .997; this.hor = Math.acos(Math.min(1, lo / Math.max(r, lo + 2))) + Math.acos(this.R / (this.R + this.hMax));
  this.lo = this.R + this.low * 1.1 - 30; this.dip = Math.acos(Math.min(1, this.lo / Math.max(r, this.lo)));
  this.vis.length = 0; for (const n of this.roots) this.visit(n);
  this.place(relCam);
  }
  place(relCam) {
    for (const p of this.pages) p.list.length = 0; this.vis.sort((a, b) => a.dist - b.dist); const t = this.env.time.value;
    for (const n of this.vis) { const w = n.cw, c = n.c, { p, i } = n.mesh, d = p.d, o = i * 16; d[o] = w.x - relCam.x; d[o + 1] = w.y - relCam.y; d[o + 2] = w.z - relCam.z; d[o + 3] = Math.max(0, 1 - (t - n.born) / .45); d[o + 12] = this.cam.x - c.x; d[o + 13] = this.cam.y - c.y; d[o + 14] = this.cam.z - c.z; p.list.push(n.mesh); }
    for (const p of this.pages) if (p.visible = p.list.length > 0) p.tex.needsUpdate = true;
  }
  dispose() { this.dead = true; this.roots.forEach(n => this.free(n)); pool.all({ t: 'drop', id: this.id }); this.mat.dispose(); }
}

const SPV = /* glsl */`varying vec3 vL,vW; ${LOGV}
void main(){ vL=position; vec4 mv=modelViewMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`;
const GASF = /* glsl */`
precision highp float; ${LOGF}
${N3}${RINGS}
uniform vec3 uSun,uSunC,uA,uB,uCc,uCamL; uniform float uR,uTexOn,uBands,uTurb,uSeed,uTime,uStorm; uniform sampler2D uTex; varying vec3 vL,vW;
void main(){
  #include <logdepthbuf_fragment>
  vec3 d=normalize(vL), V=normalize(uCamL-d*uR); vec3 c; float lat=asin(d.y);
  vec3 s=vec3(uSeed*.13,uSeed*.37,0.); vec3 w=n3(d*vec3(.7,2.2,.7)+s).xyz; vec3 w2=n3(d*vec3(2.4,6.,2.4)+s+w*.3).xyz; float cd=length(uCamL)/uR-1.;
  vec3 fine=n3(d*vec3(9.,26.,9.)+w2*.7+vec3(uTime*.0004,0.,0.)).xyz; float fk=exp(-cd*1.6);
  if(uTexOn>.5){ vec2 k=(w2.xy*.0016+fine.xy*.0009*fk)*uTurb; float u=atan(-d.z,d.x)/6.2831853+.5; float v=lat/3.14159265+.5; vec2 uv=vec2(u+k.x,v+k.y); vec2 gx=dFdx(vec2(fract(u+.5),v)),gy=dFdy(vec2(fract(u+.5),v)); vec2 hx=dFdx(uv),hy=dFdy(uv); if(dot(hx,hx)+dot(hy,hy)>dot(gx,gx)+dot(gy,gy)){hx=gx;hy=gy;} c=textureGrad(uTex,uv,hx,hy).rgb; c*=1.+(fine.z*.22+w2.z*.06)*fk*uTurb; }
  else { float y=lat*uBands+(w.x*.55+w2.x*.4)*uTurb+(fine.x*.1)*uTurb; float b=.5+.5*sin(y+uSeed)*cos(y*.37+uSeed*2.); float b2=.5+.5*sin(y*2.7+w2.y*2.*uTurb+1.3);
    c=mix(uA,uB,smoothstep(.2,.8,b)); c=mix(c,uCc,smoothstep(.55,.95,b2)*.6); c*=1.+w2.z*.25*uTurb+fine.z*.16;
    if(uStorm>.35){ vec3 sd=normalize(vec3(cos(uSeed),-.38+.5*fract(uSeed*.7),sin(uSeed))); vec3 e=d-sd; e.y*=1.9; float r=length(e)/.17; float sw=smoothstep(1.,.75,r); float sp=.5+.5*sin(atan(e.y,dot(e,cross(sd,vec3(0,1,0))))*2.+r*14.+w2.x*3.); c=mix(c,mix(uCc,uB,sp),sw*.85); } }
  float mu=dot(d,uSun); float l=smoothstep(-.09,.6,mu)*max(mu+.08,0.)*.74; float nv=max(dot(d,V),0.); 
  vec3 S=uSunC*ringShadow(d*uR,uSun); vec3 o=c*S*l*mix(.5,1.,pow(nv,.45)); 
  o+=c*.0022; gl_FragColor=vec4(o,1.);
}`;
const RINGF = /* glsl */`
precision highp float; ${LOGF}
${RINGS}
uniform vec3 uSun,uSunC,uCamL; uniform float uR; varying vec3 vL;
void main(){
  #include <logdepthbuf_fragment>
  vec4 r=ringAt(length(vL.xz)); if(r.a<.004) discard;
  float b=dot(vL,uSun); float d2=dot(vL,vL)-b*b; float sh=b<0.?smoothstep(uR*.997,uR*1.003,sqrt(max(d2,0.))):1.;
  vec3 V=normalize(uCamL-vL); float lit=(V.y*uSun.y>0.)?1.:.5+.5*pow(max(0.,-dot(V,uSun)),6.); float k=.3+.7*sqrt(abs(uSun.y)+.04);
  gl_FragColor=vec4(r.rgb*uSunC*(lit*k*sh*1.9+.0008),r.a);
}`;

export class GasGiant {
  constructor(b, env) {
    const g = b.gas, w = x => ({ value: x }), rg = b.rings; this.b = b;
    this.u = { uN3: w(env.n3), uTime: env.time, uSun: w(v3()), uSunC: w(v3()), uCamL: w(v3()), uR: w(b.R), uTexOn: w(g.tex ? 1 : 0), uTex: w(g.tex ? tex(g.tex) : white), uA: w(v3(...(g.a || [1, 1, 1]))), uB: w(v3(...(g.b || [1, 1, 1]))), uCc: w(v3(...(g.c || [1, 1, 1]))), uBands: w(g.bands || 9), uTurb: w(g.turb), uSeed: w(g.seed), uStorm: w(g.storm || 0),
      uRingT: w(rg?.tex ? tex(rg.tex, true, 'png') : white), uRing: w(rg ? new THREE.Vector4(rg.r0, rg.r1, rg.tex ? 0 : rg.seed + 3, rg.dens) : new THREE.Vector4()), uRingC: w(v3(...(rg?.col || [1, 1, 1]))) };
    this.mesh = new THREE.Mesh(GasGiant.geo ||= new THREE.SphereGeometry(1, 384, 192), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SPV, fragmentShader: GASF }));
    this.mesh.quaternion.copy(b.q); this.mesh.scale.setScalar(b.R); this.group = new THREE.Group(); this.group.add(this.mesh);
  }
  update(rel) { this.u.uCamL.value.copy(rel).applyQuaternion(this.qi ||= this.b.q.clone().invert()); this.mesh.position.copy(rel).negate(); }
  dispose() { this.mesh.material.dispose(); }
}
export class Rings {
  constructor(b, env) {
    const rg = b.rings, w = x => ({ value: x }); this.b = b;
    this.u = { uSun: w(v3()), uSunC: w(v3()), uCamL: w(v3()), uR: w(b.R), uRingT: w(rg.tex ? tex(rg.tex, true, 'png') : white), uRing: w(new THREE.Vector4(rg.r0, rg.r1, rg.tex ? 0 : rg.seed + 3, rg.dens)), uRingC: w(v3(...rg.col)) };
    const g = new THREE.RingGeometry(rg.r0 * .995, rg.r1 * 1.005, 384, 6); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SPV, fragmentShader: RINGF, ...MIX, side: THREE.DoubleSide, depthWrite: false })); this.mesh.quaternion.copy(b.q); this.mesh.renderOrder = 5; this.qi = b.q.clone().invert(); this.mesh.frustumCulled = false;
  }
  update(rel) { this.u.uCamL.value.copy(rel).applyQuaternion(this.qi); this.mesh.position.copy(rel).negate(); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
export function bakeClouds(renderer, b, env) {
  const c = b.clouds, rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.UnsignedByteType, format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  const go = t => { const m = fsMat(CLOUDBAKE, { uN3: { value: env.n3 }, uFace: { value: 0 }, uT: { value: t || white }, uTexOn: { value: t ? 1 : 0 }, uSeed: { value: (b.surf?.seed % 97) / 9 || 1 }, uCover: { value: c.cover } }); for (let f = 0; f < 6; f++) { m.uniforms.uFace.value = f; fsPass(renderer, m, rt, f); } renderer.setRenderTarget(null); m.dispose(); rt.ok = true; };
  if (c.tex) { const t = tex(c.tex, false); const wait = () => t.image?.complete !== false && t.image ? go(t) : setTimeout(wait, 100); wait(); } else go(null);
  return rt;
}

// ─── estrela ─────────────────────────────────────────────────────────
const STARF = /* glsl */`
precision highp float; ${LOGF}
${N3} uniform vec3 uCol,uCamL; uniform float uTime,uR,uSpot,uPow; varying vec3 vL;
void main(){
  #include <logdepthbuf_fragment>
  vec3 d=normalize(vL),V=normalize(uCamL-d*uR); float nv=max(dot(d,V),0.); float t=uTime*.0016;
  vec3 w=n3(d*1.1+t).xyz*.09; float g=fbm8(d*3.1+w+vec3(0.,t*2.,0.)); float gr=n3(d*11.+w*2.+t*3.).a; float sp=smoothstep(.22,.5,fbm4(d*.9+w+5.)+uSpot)*smoothstep(.8,.45,abs(d.y));
  float l=.82+g*.6+gr*.16; l*=1.-sp*.72; float limb=.35+.65*pow(nv,.55);
  vec3 c=mix(pow(uCol,vec3(9.)),pow(uCol,vec3(4.6)),limb); gl_FragColor=vec4(c*l*limb*uPow+uCol*uCol*pow(1.-nv,3.)*uPow*.3,1.);
}`;
const GLOWF = /* glsl */`
precision highp float; ${N3} uniform vec3 uCol; uniform float uTime,uPow,uK,uPuls; varying vec2 vU;
void main(){ float r=length(vU); if(r>1.) discard; vec2 d=vU/max(r,1e-4); float e=max(r*uK-1.,0.);
  float ray=.6+.8*fbm4(vec3(d*.45,uTime*.004+r*.12)); float g=exp(-e*1.7)*1.1*ray+.09/(1.+e*e*2.2); g*=smoothstep(1.,.35,r);
  gl_FragColor=vec4(uCol*g*uPow,1.); }`;
export class StarView {
  constructor(star, env) {
    this.star = star; const c = tempColor(star.T), w = x => ({ value: x }), m = Math.max(...c); this.col = v3(...c.map(v => v / m * .75 + .25));
    this.R = star.R; this.group = new THREE.Group();
    this.u = { uN3: w(env.n3), uCol: w(this.col), uCamL: w(v3()), uTime: env.time, uR: w(this.R), uSpot: w(star.T < 4500 ? .12 : -.02), uPow: w(star.R > 5 * 6.957e8 ? 6 : 11) };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SPV, fragmentShader: STARF })); this.mesh.scale.setScalar(this.R); this.group.add(this.mesh);
    this.K = 9; this.ug = { uN3: w(env.n3), uCol: w(this.col), uTime: env.time, uPow: w(3), uK: w(this.K), uPuls: w(0) };
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.ug, ...ADD, depthWrite: false, vertexShader: `varying vec2 vU; ${LOGV}\nvoid main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`, fragmentShader: GLOWF.replace('void main(){', '#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main(){\n#include <logdepthbuf_fragment>\n') }));
    this.glow.renderOrder = 8; this.glow.frustumCulled = false; this.group.add(this.glow);
    if (star.cls === 'NS') { // feixes do pulsar
      this.beam = new THREE.Group(); const g = new THREE.CylinderGeometry(.001, .07, 1, 48, 1, true); g.translate(0, -.5, 0);
      const mt = new THREE.ShaderMaterial({ ...ADD, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec3 q,n,v; ${LOGV}\nvoid main(){ q=position; vec4 mv=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`, fragmentShader: `${LOGF}\nvarying vec3 q,n,v; void main(){\n#include <logdepthbuf_fragment>\n float f=pow(abs(dot(normalize(n),normalize(v))),2.5); float a=-q.y; gl_FragColor=vec4(vec3(.45,.7,1.)*f*exp(-a*3.5)*1.6*smoothstep(0.,.02,a),1.); }` });
      for (const s of [0, Math.PI]) { const m2 = new THREE.Mesh(g, mt); m2.rotation.x = s; m2.frustumCulled = false; m2.renderOrder = 7; this.beam.add(m2); }
      this.beam.scale.setScalar(2.2e10); this.group.add(this.beam);
    }
  }
  update(rel, cam, t) {
    const d = rel.length(); this.mesh.position.copy(rel).negate(); this.u.uCamL.value.copy(rel);
    this.glow.position.copy(rel).negate(); this.glow.quaternion.copy(cam.quaternion);
    const min = d * .006; const s = Math.max(this.R * this.K, min); this.glow.scale.setScalar(s); this.ug.uK.value = s / Math.max(this.R, d * .0007); const cl = Math.min(1, Math.max(0, (this.R / d - .015) / .1)); this.ug.uPow.value = this.star.cls === 'NS' ? 5 + 3 * Math.sin(t * 9) : 3.2 - 2.3 * cl; this.u.uPow.value = 11 - 8.9 * cl;
    if (this.beam) { this.beam.position.copy(rel).negate(); this.beam.rotation.set(.6, 0, 0); this.beam.rotateOnWorldAxis(new V3(0, 1, 0), t * 2.1); }
  }
  dispose() { this.group.traverse(o => o.material?.dispose()); }
}

// ─── buraco negro: raios de luz integrados na métrica de Schwarzschild ─
const BHF = /* glsl */`
precision highp float; ${N3}
#ifdef USE_REVERSED_DEPTH_BUFFER
#define FAR0 0.
#define FAR1 1e-14
#else
#define FAR0 1.
#define FAR1 .99999
#endif
uniform samplerCube uSky; uniform vec3 uO; uniform mat3 uInv; uniform float uTime,uTanF,uAsp,uDisc,uDim; varying vec2 vUv;
vec3 discCol(vec3 p, vec3 rd, inout float a){ float r=length(p.xz); float t=(r-2.6)/(13.-2.6); float an=atan(p.z,p.x); float om=6./pow(r,1.5);
  float ph=uTime*om*.35; vec2 cs=vec2(cos(an+ph),sin(an+ph)); float n=fbm4(vec3(cs*r*.055,r*.21)); float n2=fbm4(vec3(cs*r*.16+3.,r*.7)); float rg=.5+.5*sin(r*5.+n*7.);
  float d=smoothstep(0.,.08,t)*pow(max(1.-t,0.),1.4)*(.6+n*1.3+n2*.7)*(.7+.3*rg); d=max(d,0.);
  vec3 v=normalize(vec3(p.z,0.,-p.x)); float be=.72/sqrt(max(r-1.,.6))*1.15; float D=pow(1./(1.+be*dot(v,rd)),3.2); float T=pow(3./r,.75)*pow(D,.33);
  vec3 c=mix(vec3(1.,.28,.06),vec3(1.,.72,.42),smoothstep(.3,.85,T)); c=mix(c,vec3(.8,.9,1.15),smoothstep(.85,1.5,T)); a=clamp(d*1.5,0.,1.); return c*d*D*5.*uDisc; }
void main(){
  vec2 q=(vUv*2.-1.)*vec2(uTanF*uAsp,uTanF); vec3 rd=normalize(uInv*vec3(q,-1.)); vec3 p=uO; vec3 col=vec3(0.); float tr=1.; float R0=70.;
  float b=dot(p,rd),c=dot(p,p)-R0*R0; vec3 rd0=rd; float bmin=length(p-rd*b);
  if(c>0.){ float D=b*b-c; if(D<0.||b>0.) { gl_FragDepth=FAR0; gl_FragColor=vec4(texture(uSky,rd).rgb*uDim,0.); return; } p+=rd*(-b-sqrt(D)); }
  vec3 h=cross(p,rd); float h2=dot(h,h); vec3 v=rd; bool cap=false;
  for(int i=0;i<230;i++){ float r2=dot(p,p),r=sqrt(r2); if(r<1.){cap=true;break;} if(r>R0+1.&&dot(p,v)>0.) break;
    float dt=clamp(r*.09,.035,4.); if(abs(p.y)<dt*1.5&&r<15.) dt=max(.05,min(dt,.22));
    vec3 a=-1.5*h2*p/(r2*r2*r); vec3 v2=v+a*dt*.5; vec3 np=p+v2*dt; float nr=length(np); v=v2-1.5*h2*np/(pow(nr,5.))*dt*.5;
    if(p.y*np.y<0.){ vec3 x=mix(p,np,p.y/(p.y-np.y)); float rr=length(x.xz); if(rr>2.6&&rr<13.){ float al=0.; vec3 dc=discCol(x,normalize(v),al); col+=tr*dc; tr*=1.-al*.8; } }
    float gl=exp(-abs(np.y)*5.)*smoothstep(13.,3.,nr)*smoothstep(2.,3.,nr); col+=tr*vec3(1.,.5,.2)*gl*dt*.03*uDisc; p=np; if(tr<.02) break; }
  float e=smoothstep(R0,R0*.45,bmin); vec3 fd=normalize(mix(rd0,normalize(v),c>0.?e:1.)); if(!cap) col+=tr*texture(uSky,fd).rgb*uDim;
  gl_FragDepth=(bmin<R0*.6||c<=0.)?FAR1:FAR0; gl_FragColor=vec4(col,0.);
}`;
export class BlackHole {
  constructor(star, env) {
    const w = x => ({ value: x }); this.star = star; this.R = star.R; this.col = v3(1, .78, .55);
    this.u = { uN3: w(env.n3), uSky: w(env.sky.rt.texture), uO: w(v3()), uInv: w(new THREE.Matrix3()), uTime: env.time, uTanF: w(1), uAsp: w(1), uDisc: w(1), uDim: env.sky.uS.uDim };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fsMat(BHF, this.u, { vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }', depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -90; this.group = new THREE.Group(); this.group.add(this.mesh);
    this.tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(.25, 0, .12)); this.ti = this.tilt.clone().invert();
  }
  update(rel, cam) { const r = rel.clone().multiplyScalar(1 / this.R); this.mesh.visible = r.length() < 9000; this.u.uO.value.copy(r).applyQuaternion(this.ti); const m = new THREE.Matrix4().makeRotationFromQuaternion(this.ti.clone().multiply(cam.quaternion)); this.u.uInv.value.setFromMatrix4(m); this.u.uTanF.value = Math.tan(cam.fov * Math.PI / 360); this.u.uAsp.value = cam.aspect; }
  dispose() { this.mesh.material.dispose(); }
}
