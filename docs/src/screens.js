// Telas da cabine, desenhadas em canvas com os dados reais do voo.
import * as THREE from 'three';
import { KIND, CLSNAME, AU, LY, C } from './galaxy.js';
import { clamp, lerp, sstep } from './noise.js';
import { IT } from './items.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, D2 = 180 / PI;
const INK = '#ece8de', DIM = 'rgba(236,232,222,.6)', LOW = 'rgba(236,232,222,.2)', AMB = '#ffb469', CYA = '#74d2ff', GRN = '#74f5ae', RED = '#ff5b3d', BG = '#05090d', FONT = '"Encode Sans Expanded",sans-serif';
const nf = (v, d = 0) => (Math.abs(v) < .5 * 10 ** -d ? 0 : v).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d });
const txt = (x, s, X, Y, z = 22, col = INK, al = 'left', w = 400, max) => { x.font = `${w} ${z}px ${FONT}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; max ? x.fillText(s, X, Y, max) : x.fillText(s, X, Y); };
const line = (x, col, w, ...p) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); };
const clear = (x, W, H) => { const k = x.canvas.k || 1; x.setTransform(k, 0, 0, k, 0, 0); x.globalAlpha = 1; x.fillStyle = BG; x.fillRect(0, 0, W, H); };
const bar = (x, X, Y, W, H, k, col) => { x.fillStyle = 'rgba(236,232,222,.12)'; x.fillRect(X, Y, W, H); x.fillStyle = col; x.fillRect(X, Y, W * clamp(k, 0, 1), H); };
const time = s => !isFinite(s) || s > 3e9 ? '—' : s < 90 ? nf(s) + ' s' : s < 5400 ? nf(s / 60) + ' min' : s < 172800 ? nf(s / 3600, 1) + ' h' : s < 6.3e7 ? nf(s / 86400) + ' dias' : nf(s / 3.156e7) + ' anos';
const near = g => g.nb && !g.nb.isStar && !g.nb.point;

// plano médio das órbitas do sistema, para mapas vistos de cima
function plane(g, c) {
  if (c.pl?.s === g.sys) return c.pl; const L = g.sys.bodies.filter(b => !b.moon).sort((a, b) => a.pos.length() - b.pos.length()), n = V(); let k = null;
  for (let i = 1; i < L.length; i++) { const q = V().crossVectors(L[i - 1].pos.clone().normalize(), L[i].pos.clone().normalize()); if (q.length() < .12) continue; if (k && q.dot(k) < 0) q.negate(); k ||= q.clone(); n.add(q.normalize()); }
  if (n.lengthSq() < .1) n.set(0, 1, 0); n.normalize(); const e1 = V(1, 0, 0).addScaledVector(n, -n.x); if (e1.lengthSq() < .01) e1.set(0, 0, 1).addScaledVector(n, -n.z); e1.normalize(); return c.pl = { s: g.sys, L, n, e1, e2: V().crossVectors(e1, n).normalize() };
}
// atitude: referência do planeta quando ele está perto; senão, o plano do sistema
export function attitude(g, c) {
  const pl = plane(g, c), on = near(g) && g.alt < g.nb.R * 3, up = on ? g.rel(g.nb).normalize() : pl.n, qi = g.shipQ.clone().invert(), u = up.clone().applyQuaternion(qi), f = V(0, 0, -1).applyQuaternion(g.shipQ);
  const nr = on ? V(0, 1, 0).applyQuaternion(g.nb.q) : pl.e1, N = nr.clone().addScaledVector(up, -nr.dot(up)).normalize(), Ea = V().crossVectors(N, up), h = (Math.atan2(f.dot(Ea), f.dot(N)) * D2 + 360) % 360;
  return { on, up, u, pitch: Math.asin(clamp(-u.z, -1, 1)), roll: Math.atan2(u.x, u.y), h, dip: on ? Math.acos(clamp(g.nb.R / (g.nb.R + Math.max(0, g.alt)), 0, 1)) : 0, qi };
}
function compass(x, X, Y, W, h, col) { x.save(); x.beginPath(); x.rect(X - W / 2, Y - 20, W, 44); x.clip(); const k = W / 80; for (let d = Math.floor((h - 42) / 10) * 10; d <= h + 42; d += 10) { const q = X + (d - h) * k, v = (d + 360) % 360, big = v % 30 === 0; line(x, col, 2, [q, Y + 20], [q, Y + (big ? 8 : 13)]); if (big) txt(x, { 0: 'N', 90: 'L', 180: 'S', 270: 'O' }[v] ?? String(v / 10).padStart(2, '0'), q, Y - 5, 23, col, 'center', 600); } x.restore(); line(x, AMB, 3, [X - 7, Y + 32], [X, Y + 22], [X + 7, Y + 32]); }

// ─── voo ───────────────────────────────────────────────────────────────
// tela da esquerda: quatro páginas
export function drawLeft(x, W, H, g, c) { [drawFlight, drawTarget, drawMission, drawCargo][c.pageL](x, W, H, g, c); }
function drawFlight(x, W, H, g, c) {
  clear(x, W, H); const a = attitude(g, c), cx = W / 2, cy = H / 2 + 14, R = 146, k = R / (32 / D2);
  x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip(); x.translate(cx, cy); x.rotate(a.roll); x.translate(0, a.pitch * k);
  if (a.on) { let q = x.createLinearGradient(0, -500, 0, 0); q.addColorStop(0, '#0b1a3a'); q.addColorStop(1, '#2f6fae'); x.fillStyle = q; x.fillRect(-400, -1200, 800, 1200); q = x.createLinearGradient(0, 0, 0, 500); q.addColorStop(0, '#7a4a22'); q.addColorStop(1, '#2a180c'); x.fillStyle = q; x.fillRect(-400, 0, 800, 1200); }
  else { x.fillStyle = '#0a1220'; x.fillRect(-400, -1200, 800, 1200); x.fillStyle = '#141018'; x.fillRect(-400, 0, 800, 1200); }
  line(x, INK, 3, [-400, 0], [400, 0]); for (let p = -80; p <= 80; p += 10) if (p) { const y = -p / D2 * k, w = p % 20 ? 26 : 48; line(x, INK, 2, [-w, y], [w, y]); if (!(p % 20)) { txt(x, Math.abs(p), -w - 8, y, 23, INK, 'right', 600); txt(x, Math.abs(p), w + 8, y, 23, INK, 'left', 600); } } x.restore();
  x.strokeStyle = LOW; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R + 2, 0, 7); x.stroke(); for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const t = (d - 90) / D2, l = d % 30 ? 8 : 15; line(x, DIM, 2, [cx + Math.cos(t) * (R + 4), cy + Math.sin(t) * (R + 4)], [cx + Math.cos(t) * (R + 4 + l), cy + Math.sin(t) * (R + 4 + l)]); }
  x.save(); x.translate(cx, cy); x.rotate(a.roll); x.fillStyle = AMB; x.beginPath(); x.moveTo(0, -R + 2); x.lineTo(-9, -R + 18); x.lineTo(9, -R + 18); x.fill(); x.restore();
  line(x, AMB, 5, [cx - 74, cy], [cx - 26, cy], [cx - 13, cy + 13], [cx, cy], [cx + 13, cy + 13], [cx + 26, cy], [cx + 74, cy]);
  // fitas de velocidade e altitude, como num conta-giros linear
  const S = g.hooks.fmtSpeed(g.speed || 0).split(' '), A = g.hooks.fmtDist(g.alt || 0).split(' '), big = (X, al, title, v, un, sub, col) => { txt(x, title, X, 40, 25, DIM, al, 600); txt(x, v, X, 104, 62, INK, al, 400, 182); txt(x, un, X, 152, 30, INK, al, 400, 182); txt(x, sub, X, 214, 28, col, al, 600, 150); };
  big(18, 'left', 'VELOCIDADE', S[0], S.slice(1).join(' '), g.boost > .3 ? 'IMPULSO' : '', AMB); big(W - 18, 'right', 'ALTITUDE', A[0], A.slice(1).join(' '), `${c.vs >= 0 ? '▲' : '▼'} ${g.hooks.fmtSpeed(Math.abs(c.vs))}`, c.vs < -25 && g.alt < 5e4 ? RED : CYA);
  { const k = clamp(g.thr, 0, 1), n = 10; txt(x, 'MOTOR', 18, 330, 25, DIM, 'left', 600); txt(x, nf(clamp(g.thr, -.25, 1) * 100) + '%', 18, 374, 42, g.thr > .01 ? AMB : INK, 'left', 400); for (let i = 0; i < n; i++) { x.fillStyle = i < Math.round(k * n) ? AMB : 'rgba(236,232,222,.14)'; x.fillRect(18 + i * 15, 404, 11, 20); } }
  txt(x, 'GRAVIDADE', W - 18, 330, 25, DIM, 'right', 600); txt(x, nf(c.gf, 1) + ' g', W - 18, 374, 42, c.gf > 4.5 ? RED : INK, 'right');
  compass(x, cx, 24, 250, a.h, INK); const st = g.jump ? 'DOBRA' : g.auto ? 'PILOTO AUTOMÁTICO' : g.turn ? 'MANOBRANDO' : { land: 'POUSANDO', landed: 'POUSADA', warp: 'DOBRA' }[g.mode]; if (st) { x.font = `600 24px ${FONT}`; const w = x.measureText(st).width + 28; x.fillStyle = 'rgba(5,9,13,.82)'; x.fillRect(cx - w / 2, cy + 74, w, 38); txt(x, st, cx, cy + 94, 24, GRN, 'center', 600); }
}

// ─── visor de vidro ────────────────────────────────────────────────────
// Só o texto passa por aqui. Horizonte, bússola e marcas são desenhados pela placa de vídeo (GLASS), a cada quadro e sem custo.
export function drawGlass(x, W, H, g, c, q) {
  x.setTransform(x.canvas.k, 0, 0, x.canvas.k, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); const G = '#6cffb4', g2 = 'rgba(108,255,180,.6)', cx = W / 2, cy = q.y0; if (g.mode === 'warp') { txt(x, 'DOBRA', cx, 60, 34, G, 'center', 600); txt(x, g.hooks.fmtSpeed(g.speed), cx, 100, 24, G, 'center'); return; }
  const on = near(g) && g.alt < g.nb.R * 3; txt(x, g.hooks.fmtSpeed(g.speed || 0), 12, cy, 36, G, 'left', 400, 150); txt(x, 'VEL', 12, cy - 38, 25, g2); txt(x, g.hooks.fmtDist(g.alt || 0), W - 12, cy, 36, G, 'right', 400, 150); txt(x, 'ALT', W - 12, cy - 38, 25, g2, 'right'); if (on) txt(x, `${c.vs >= 0 ? '▲' : '▼'} ${g.hooks.fmtSpeed(Math.abs(c.vs))}`, W - 12, cy + 40, 26, g2, 'right', 400, 150); txt(x, `G ${nf(c.gf, 1)}`, 12, cy + 40, 26, g2);
  line(x, AMB, 3, [cx - 7, 58], [cx, 48], [cx + 7, 58]); const al = c.alarms.find(q => q[1] > 1); if (al) txt(x, al[0].toUpperCase(), cx, 92, 27, '#ffb469', 'center', 600, W - 300); else if (g.auto) txt(x, 'PILOTO AUTOMÁTICO', cx, 92, 22, G, 'center', 600);
}
export const GLASS = {
  tex() { const c = document.createElement('canvas'); c.width = 18 * 64; c.height = 88; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 18; i++) txt(x, String((i + 1) * 5), i * 64 + 32, 23, 34, '#fff', 'center'); for (let i = 0; i < 12; i++) txt(x, { 0: 'N', 3: 'L', 6: 'S', 9: 'O' }[i] ?? String(i * 3).padStart(2, '0'), i * 64 + 32, 67, 34, '#fff', 'center', 600); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; },
  un: () => ({ uAt: { value: new THREE.Vector4() }, uHd: { value: 0 }, uV: { value: new THREE.Vector3() }, uT: { value: new THREE.Vector4() }, uK: { value: 1 }, uY0: { value: 240 } }),
  set(U, g, c, q, W, H) {
    const a = attitude(g, c), cx = W / 2; U.uK.value = q.k; U.uY0.value = q.y0; U.uAt.value.set(a.pitch, a.roll, a.dip, g.mode === 'warp' ? 0 : a.on ? 1 : .5); U.uHd.value = a.h;
    const mark = (d, o) => { const v = d.clone().applyQuaternion(a.qi); if (v.z > -.05 || g.mode === 'warp') return o.z = 0; const X = cx + v.x / -v.z * q.k, Y = q.y0 - v.y / -v.z * q.k; o.x = clamp(X, 134, W - 134); o.y = clamp(Y, 84, H - 94); o.z = 1; if (o.isVector4) o.w = X !== o.x || Y !== o.y ? 1 : 0; };
    if (g.vel.length() > 2) mark(g.vel.clone().normalize(), U.uV.value); else U.uV.value.z = 0; const T = g.targetInfo(); if (T) mark(T.dir, U.uT.value); else U.uT.value.z = 0;
  },
  fp: `uniform sampler2D map,uNum; uniform vec3 uC,uV; uniform vec4 uAt,uT; uniform float uHd,uK,uY0;
float wd(float d,float w,float a){ w=max(w,a); return clamp((w*.5+a*.5-abs(d))/a,0.,1.); } float bx(float x,float a,float b){ return step(a,x)*step(x,b); }
float num(float i,float r,vec2 q){ if(abs(q.x)>24.||abs(q.y)>16.) return 0.; vec2 u=vec2((i*64.+32.+q.x*1.32)/1152.,1.-(r*44.+23.+q.y*1.32)/88.); return textureLod(uNum,u,0.).r; }`,
  fm: `vec2 p=vec2(vU.x*800.,(1.-vU.y)*484.848); float a=fwidth(p.x)*1.1, L=0., D=0.; vec2 o=p-vec2(400.,uY0);
 if(uAt.w>.9&&bx(p.x,120.,680.)*bx(p.y,70.,405.)>0.){ float cs=cos(uAt.y),sn=sin(uAt.y); vec2 q=vec2(cs*o.x+sn*o.y,cs*o.y-sn*o.x); float X=abs(q.x); L+=wd(q.y-(uAt.x+uAt.z)*uK,2.5,a)*bx(X,70.,600.);
  float n=round((uAt.x-q.y/uK)*57.29578/5.)*5.; if(abs(n)>1.&&abs(n)<91.){ float y=q.y-(uAt.x-n/57.29578)*uK, s=sign(n); D+=wd(y,2.,a)*bx(X,86.,150.)*(n<0.?step(fract((150.-X)/20.),.6):1.)+wd(X-86.,2.,a)*bx(y*s,0.,9.)+num(abs(n)/5.-1.,0.,vec2(q.x-sign(q.x)*178.,y)); } }
 if(uAt.w>.1){ if(bx(p.x,250.,550.)*bx(p.y,4.,48.)>0.){ float d=uHd+(p.x-400.)/3.75, t=round(d/10.)*10., b=step(abs(mod(t+1.,30.)-1.),.5); D+=wd((d-t)*3.75,2.,a)*bx(p.y,b>.5?34.:39.,46.); float m=round(d/30.); D+=num(mod(m,12.),1.,vec2((d-m*30.)*3.75,p.y-19.)); }
  if(uV.z>.5){ vec2 v=p-uV.xy; L+=wd(length(v)-9.,2.5,a)+wd(v.y,2.5,a)*bx(abs(v.x),9.,25.)+wd(v.x,2.5,a)*bx(-v.y,9.,19.); } if(uT.z>.5){ vec2 v=abs(p-uT.xy); L+=wd((v.x+v.y-17.)*.7071,uT.w>.5?4.5:2.6,a); } }
 c.rgb=(texture(map,vec2(vU.x,1.-vU.y)).rgb+vec3(.15,1.,.46)*(min(L,1.)+min(D,1.)*.34))*uC;`,
};

// ─── navegação ─────────────────────────────────────────────────────────
const tone = b => b.key === 'earth' ? '#6fb7ff' : { rock: '#b9b2a6', desert: '#e0a36a', temperate: '#7fe0a0', ocean: '#5fb4ff', ice: '#d5efff', lava: '#ff7a45', toxic: '#d8d060', exotic: '#d88cff', gas: '#e8c79a', icegiant: '#8fd8ff' }[b.kind] || INK;
export function drawNav(x, W, H, g, c) {
  clear(x, W, H); const b = near(g) ? g.nb : null, terr = b?.solid && g.views.get(b)?.terr, can = terr && g.alt < 6e4, auto = can && g.alt < 15e3 ? 3 : b && g.alt < b.R * 45 ? 2 : 1; let m = c.nav || auto; if (m === 3 && !can) m = 2; if (m === 2 && !b) m = 1; if (m !== 3) c.ter = null;
  const pl = plane(g, c), P = g.rel(g.sb), f = V(0, 0, -1).applyQuaternion(g.shipQ), xy = p => [p.dot(pl.e1), -p.dot(pl.e2)], cx = W / 2, cy = H / 2 + 6, z = 1.6 ** c.zoom; const ship = (X, Y, a, s = 1) => { x.save(); x.translate(X, Y); x.rotate(a); x.fillStyle = AMB; x.beginPath(); x.moveTo(0, -15 * s); x.lineTo(9 * s, 11 * s); x.lineTo(0, 6 * s); x.lineTo(-9 * s, 11 * s); x.fill(); x.restore(); }, F = xy(f), fa = Math.atan2(F[0], -F[1]); let title = '';
  const T = g.targetInfo(), tb = g.target?.b || g.target?.site?.b;
  if (g.mode === 'warp' && g.jump) { // rota do salto
    const J = g.jump, k = 1 - Math.exp(-J.t / 3.2), A = 90, Bx = W - 90, to = J.star.name; c.from = J.st < 3 ? g.star.name : c.from || g.star.name; for (let i = 0; i < 70; i++) { const q = (Math.sin(i * 91.7) * 4e3 % 1 + 1) % 1, y = (Math.sin(i * 37.3) * 7e3 % 1 + 1) % 1, X = W - ((q * W + g.t * (60 + i * 5)) % W); line(x, `rgba(150,170,255,${.12 + .3 * y})`, 2, [X, y * H], [X + 20 + i * .7, y * H]); }
    line(x, LOW, 3, [A, cy], [Bx, cy]); line(x, CYA, 4, [A, cy], [lerp(A, Bx, k), cy]); for (const [X, n] of [[A, c.from], [Bx, to]]) { x.fillStyle = '#ffd9a0'; x.beginPath(); x.arc(X, cy, 11, 0, 7); x.fill(); txt(x, n, X, cy + 44, 28, INK, X === A ? 'left' : 'right', 600); } ship(lerp(A, Bx, k), cy, PI / 2, 1.5); txt(x, 'Em dobra', 16, 28, 30, INK, 'left', 600); txt(x, `${nf(J.ly * k, 1)} de ${nf(J.ly, 1)} anos-luz`, cx, cy - 60, 38, CYA, 'center', 400); return;
  }
  if (m === 1) { // sistema inteiro, escala logarítmica
    title = g.star.name; const L = pl.L, r0 = (L[0]?.pos.length() || AU) * .5, r1 = Math.max(P.length(), L.at(-1)?.pos.length() || AU), R = H / 2 - 40, ox = c.zoom > 0 ? xy(P) : [0, 0], sc = p => { const r = Math.hypot(...p), k = Math.log1p(r / r0) / Math.log1p(r1 / r0) * R * z / Math.max(r, 1); return [p[0] * k, p[1] * k]; }, o = c.zoom > 0 ? sc(ox) : [0, 0];
    x.save(); x.translate(cx - o[0], cy - o[1]); for (const q of L) { const s = sc(xy(q.pos)), r = Math.hypot(...s); x.strokeStyle = q === tb ? AMB : 'rgba(116,210,255,.28)'; x.lineWidth = q === tb ? 2.5 : 1.5; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
    const u = x.createRadialGradient(0, 0, 1, 0, 0, 22); u.addColorStop(0, '#fff'); u.addColorStop(.35, '#ffd9a0'); u.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = u; x.beginPath(); x.arc(0, 0, 22, 0, 7); x.fill(); const used = [];
    for (const q of L) { const s = sc(xy(q.pos)); x.fillStyle = tone(q); x.beginPath(); x.arc(s[0], s[1], q.gas ? 8 : 5, 0, 7); x.fill(); if (!used.some(p => Math.abs(p[0] - s[0]) < 130 && Math.abs(p[1] - s[1]) < 26) || q === tb) { txt(x, q.name, s[0] + 13, s[1], 24, q === tb ? AMB : DIM); used.push(s); } }
    const s = sc(xy(P)); if (tb && !tb.isStar) line(x, 'rgba(255,180,105,.6)', 2, s, sc(xy(tb.pos))); ship(s[0], s[1], fa); x.restore();
  } else if (m === 2) { // arredores, em escala
    const o = b.parent || b, rel = g.rel(o), p = xy(rel), rg = Math.max(o.R * 1.5, Math.hypot(...p) * 1.35, rel.length() * .7) / z, k = (H / 2 - 30) / rg; title = `Arredores de ${o.name}`; x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.translate(cx, cy);
    const st = 10 ** Math.floor(Math.log10(rg)); for (let i = 1; i < 10; i++) { x.strokeStyle = 'rgba(116,210,255,.13)'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, i * st * k, 0, 7); x.stroke(); }
    if (o.rings) { x.strokeStyle = 'rgba(232,199,154,.3)'; x.lineWidth = Math.max(2, (o.rings.r1 - o.rings.r0) * k); x.beginPath(); x.arc(0, 0, (o.rings.r1 + o.rings.r0) / 2 * k, 0, 7); x.stroke(); }
    const disc = (q, X, Y, r) => { const s = xy(q.pos.clone().negate().normalize()), a = Math.atan2(s[1], s[0]); x.fillStyle = tone(q); x.beginPath(); x.arc(X, Y, r, a - PI / 2, a + PI / 2); x.fill(); x.fillStyle = 'rgba(120,130,140,.28)'; x.beginPath(); x.arc(X, Y, r, a + PI / 2, a + PI * 1.5); x.fill(); }; disc(o, 0, 0, Math.max(5, o.R * k));
    for (const q of g.sys.bodies) if (q.parent === o) { const s = xy(q.pos.clone().sub(o.pos)).map(v => v * k), r = Math.hypot(...s); x.strokeStyle = 'rgba(116,210,255,.25)'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); if (Math.abs(s[0]) < W / 2 && Math.abs(s[1]) < H / 2) { disc(q, s[0], s[1], Math.max(4, q.R * k)); txt(x, q.name, s[0] + Math.max(4, q.R * k) + 8, s[1], 24, q === tb ? AMB : DIM); } }
    const X = p[0] * k, Y = p[1] * k, v = xy(g.vel), vl = Math.hypot(...v); if (vl > 1) line(x, GRN, 2, [X, Y], [X + v[0] / vl * 70, Y + v[1] / vl * 70]); ship(X, Y, fa); x.restore(); txt(x, `Anel: ${g.hooks.fmtDist(st)}`, W - 16, H - 66, 23, DIM, 'right');
  } else { // radar de relevo: varre o terreno linha por linha
    title = `Relevo de ${b.name}`; const n = 60, M = 34, up = g.rel(b).normalize(); let t = c.ter; if (!t || t.b !== b) t = c.ter = { b, h: new Float32Array(n * M).fill(NaN), row: 0, cv: Object.assign(document.createElement('canvas'), { width: n, height: M }) };
    if (t.row === 0) { t.up = up.clone(); t.f = f.clone().addScaledVector(up, -f.dot(up)); if (t.f.lengthSq() < 1e-4) t.f.set(up.y, -up.x, .01); t.f.normalize(); t.r = V().crossVectors(t.f, up); t.rg = clamp(g.alt * 5, 1500, 6e4) / z; t.qi = b.q.clone().invert(); }
    for (let j = 0; j < 2 && t.row < M; j++, t.row++) for (let i = 0; i < n; i++) { const X = (i / (n - 1) - .5) * 2 * t.rg * n / M, Y = (.5 - t.row / (M - 1)) * 2 * t.rg; t.h[t.row * n + i] = terr.height(t.up.clone().addScaledVector(t.r, X / b.R).addScaledVector(t.f, Y / b.R).normalize().applyQuaternion(t.qi), t.rg / 30); }
    const q = t.cv.getContext('2d'), im = q.createImageData(n, M), me = (g.ground > -1e8 ? g.ground : 0) + g.alt; let lo = 1e9, hi = -1e9; for (const h of t.h) if (h === h) { lo = Math.min(lo, h); hi = Math.max(hi, h); } const sea = b.surf.liquid, base = sea ? Math.max(0, lo) : lo;
    for (let j = 0; j < M; j++) for (let i = 0; i < n; i++) { const e = j * n + i, h = t.h[e], h2 = t.h[j * n + Math.min(n - 1, i + 1)], h3 = t.h[Math.min(M - 1, j + 1) * n + i]; let a = [8, 14, 18]; if (h === h) { const sl = clamp(.8 + ((h - (h2 === h2 ? h2 : h)) + (h - (h3 === h3 ? h3 : h))) / (t.rg / 17) * 2.2, .35, 1.6); if (sea && h < 0) a = sea === 2 ? [150, 45, 12] : [14, 52, 92]; else { const k = (h - base) / Math.max(60, hi - base); a = g.alt > 150 && h > me - 60 ? [235, 70, 40] : [lerp(28, 226, k) * sl, lerp(92, 190, Math.sqrt(k)) * sl, lerp(66, 120, k) * sl]; } } im.data.set([...a, 255], e * 4); }
    q.putImageData(im, 0, 0); x.imageSmoothingEnabled = true; x.drawImage(t.cv, 0, 0, W, H); const sy = t.row / M * H; line(x, 'rgba(116,245,174,.8)', 3, [0, sy], [W, sy]); if (t.row >= M) t.row = 0; for (const r of [.33, .66, 1]) { x.strokeStyle = 'rgba(236,232,222,.25)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, H / 2, r * H / 2, 0, 7); x.stroke(); }
    if (T?.site?.b === b) { const p = g.sitePos(T.site).clone().normalize(), X = p.dot(t.r) * b.R / t.rg * H / 2, Y = -p.dot(t.f) * b.R / t.rg * H / 2, l = Math.max(1, Math.abs(X) / (W / 2 - 20), Math.abs(Y) / (H / 2 - 60)); if (p.dot(t.up) > 0) line(x, AMB, 3, [cx + X / l, H / 2 + Y / l - 11], [cx + X / l + 11, H / 2 + Y / l], [cx + X / l, H / 2 + Y / l + 11], [cx + X / l - 11, H / 2 + Y / l], [cx + X / l, H / 2 + Y / l - 11]); }
    ship(cx, H / 2, 0); x.fillStyle = 'rgba(5,9,13,.7)'; x.fillRect(0, 0, W, 48); txt(x, `${nf(lo)} a ${nf(hi)} m`, W - 16, 24, 24, DIM, 'right');
  }
  txt(x, title, 16, 24, 28, INK, 'left', 600); if (m !== 3) txt(x, c.nav ? ['', 'SISTEMA', 'LOCAL', 'RELEVO'][m] : 'AUTO', W - 16, 24, 23, DIM, 'right', 600); x.fillStyle = 'rgba(5,9,13,.86)'; x.fillRect(0, H - 48, W, 48); if (T) { txt(x, T.name, 16, H - 23, 28, AMB, 'left', 600, 300); txt(x, g.hooks.fmtDist(T.d), cx + 24, H - 23, 28, INK, 'center', 600, 210); txt(x, g.speed > 5 && !T.star ? `Chegada: ${time(T.d / g.speed)}` : `Luz: ${time(T.d / C)}`, W - 16, H - 23, 26, DIM, 'right', 400, 270); } else txt(x, 'Sem alvo. Aperte ALVO para escolher.', 16, H - 23, 26, DIM);
}

// ─── sistemas da nave ──────────────────────────────────────────────────
export function drawShip(x, W, H, g, c) {
  clear(x, W, H); const s = c.sw, head = ['Suporte de vida', 'Reator e motores', 'Casco e ambiente', 'Avisos'][c.page]; txt(x, head, 18, 28, 30, INK, 'left', 600); const al = c.alarms.filter(a => a[1] > 1).length; txt(x, al ? `${al} alerta${al > 1 ? 's' : ''}` : 'Tudo normal', W - 18, 28, 26, al ? RED : GRN, 'right', 600); line(x, LOW, 2, [18, 54], [W - 18, 54]);
  const dial = (X, Y, R, v, a, b, name, val, un, bad) => { const A = PI * .75, S = PI * 1.5, k = clamp((v - a) / (b - a), 0, 1); x.lineCap = 'butt'; x.lineWidth = 16; x.strokeStyle = 'rgba(236,232,222,.12)'; x.beginPath(); x.arc(X, Y, R, A, A + S); x.stroke(); x.strokeStyle = bad ? RED : CYA; x.beginPath(); x.arc(X, Y, R, A, A + S * k); x.stroke(); txt(x, val, X, Y - 4, R * .54, bad ? RED : INK, 'center', 400, R * 1.55); txt(x, un, X, Y + R * .42, 25, DIM, 'center'); txt(x, name, X, Y + R + 12, 25, INK, 'center', 600); };
  const rw = (i, n, v, k, bad, X = 300, w = W - 318) => { const Y = 88 + i * 58; txt(x, n, X, Y, 27, DIM); txt(x, v, X + w, Y, 30, bad ? RED : INK, 'right', 600); bar(x, X, Y + 21, w, 8, k, bad ? RED : CYA); };
  const pr = v => v > 999 ? nf(v / 101.3) + ' atm' : v > 0 && v < .01 ? 'quase zero' : v ? nf(v, v < 10 ? 2 : 0) + ' kPa' : 'vácuo';
  if (c.page === 0) { dial(146, 196, 112, c.press, 0, 120, 'Pressão da cabine', nf(c.press, 1), 'kPa', c.press < 80); rw(0, 'Oxigênio', nf(c.o2, 1) + ' %', c.o2 / 25, c.o2 < 18); rw(1, 'Gás carbônico', nf(c.co2, 2) + ' %', c.co2 / 4, c.co2 > 1); rw(2, 'Temperatura', nf(c.temp, 1) + ' °C', (c.temp + 20) / 70, c.temp < 8 || c.temp > 35); rw(3, 'Pressão lá fora', pr(c.ext), c.ext / 120, false);
    [['Pressão', s.press], ['Oxigênio', s.ox], ['Filtro', s.co2], ['Calor', s.heat]].forEach(([n, v], i) => { const X = 18 + i * 172; x.fillStyle = v ? 'rgba(116,245,174,.16)' : 'rgba(255,91,61,.28)'; x.fillRect(X, H - 92, 166, 74); txt(x, n, X + 12, H - 70, 25, INK, 'left', 400, 142); txt(x, v ? 'ligado' : 'DESLIGADO', X + 12, H - 38, 25, v ? GRN : RED, 'left', 600, 142); }); }
  if (c.page === 1) { dial(128, 176, 92, c.react * 100, 0, 120, 'Reator', nf(c.react * 100), '%', c.react > 1); dial(W / 2, 176, 92, c.eL, 0, 2200, 'Motor E', nf(c.eL), '°C', c.eL > 2100); dial(W - 128, 176, 92, c.eR, 0, 2200, 'Motor D', nf(c.eR), '°C', c.eR > 2100);
    txt(x, 'Potência', 18, 334, 27, DIM); txt(x, `${nf(c.pow, 2)} GW`, 330, 334, 30, INK, 'right', 600); txt(x, 'Dobra alcança', 18, 372, 27, DIM); txt(x, g.range ? g.reach >= 2e5 ? 'tudo' : nf(g.reach) + ' al' : 'sem motor', 330, 372, 30, g.range ? CYA : DIM, 'right', 600); txt(x, g.jump ? 'Carga da dobra' : 'Vel. máxima', 18, 410, 27, DIM); txt(x, g.jump ? nf((g.charge || (g.warp ? 1 : 0)) * 100) + ' %' : g.hooks.fmtSpeed(g.vmax?.() || 0), 330, 410, 30, INK, 'right', 600, 120);
    const X = 360, Y = 316, w = W - 378, h = 108; x.fillStyle = 'rgba(236,232,222,.05)'; x.fillRect(X, Y, w, h); if (c.hist.length > 1) line(x, AMB, 3, ...c.hist.map((q, i) => [X + i / 89 * w, Y + h - clamp(q[0], 0, 1.2) / 1.2 * h])); txt(x, 'Últimos 45 s', X + 10, Y + 18, 23, DIM); }
  if (c.page === 2) { dial(146, 196, 112, c.hull, -270, 1500, 'Casco', nf(c.hull), '°C', c.hull > 420); rw(0, 'Lá fora', nf(c.extT) + ' °C', (c.extT + 270) / 1000, false); rw(1, 'Atrito do ar', c.drag > 1 ? '+' + nf(c.drag) + ' °C' : 'nenhum', c.drag / 1500, c.drag > 400); rw(2, 'Pressão externa', pr(c.ext), c.ext / 120, c.ext > 1000); rw(3, 'Gravidade daqui', nf(c.lg, 2) + ' g', c.lg / 3, false); rw(4, 'Força G sentida', nf(c.gf, 1) + ' g', c.gf / 6, c.gf > 4.5); const d = g.rel(g.sb).length() / AU; txt(x, `${g.star.name} a ${nf(d, d < 10 ? 2 : 0)} UA`, 18, H - 32, 26, DIM); txt(x, `Farol ${g.lampOn ? 'ligado' : 'desligado'}`, W - 18, H - 32, 26, g.lampOn ? GRN : DIM, 'right'); }
  if (c.page === 3) { const A = c.alarms; if (!A.length) { txt(x, 'Nenhum aviso', W / 2, H / 2 - 10, 48, INK, 'center'); txt(x, 'Todos os sistemas respondem.', W / 2, H / 2 + 42, 28, DIM, 'center'); } A.slice(0, 3).forEach((a, i) => { const Y = 70 + i * 122, k = a[1] > 1 ? RED : AMB; x.fillStyle = k; x.fillRect(18, Y, 7, 104); txt(x, a[0], 42, Y + 18, 32, k, 'left', 600, W - 60); wrap(x, a[3], 42, Y + 56, 27, INK, W - 60, 2); }); }
}
// texto com quebra de linha
function wrap(x, s, X, Y, z, col, w, max = 3) { x.font = `400 ${z}px ${FONT}`; const L = ['']; for (const p of String(s).replace(/\[([^\]]+)\]/g, '$1').split(' ')) { const t = L.at(-1) ? L.at(-1) + ' ' + p : p; if (x.measureText(t).width > w && L.at(-1)) L.push(p); else L[L.length - 1] = t; } if (L.length > max) { L.length = max; L[max - 1] += '…'; } L.forEach((t, i) => txt(x, t, X, Y + i * z * 1.3, z, col, 'left', 400, w)); return Y + L.length * z * 1.3; }

// ─── o que fazer agora ─────────────────────────────────────────────────
function drawMission(x, W, H, g) {
  clear(x, W, H); const e = document.querySelector('#obj'), q = k => e?.querySelector(k)?.textContent || '', t = q('h2'); txt(x, q('small') || 'Objetivo', 18, 28, 26, AMB, 'left', 600); line(x, LOW, 2, [18, 54], [W - 18, 54]); if (!t) return txt(x, 'Explore à vontade', W / 2, H / 2, 40, INK, 'center');
  let y = wrap(x, t, 18, 92, 40, INK, W - 36, 2) + 8; const c = g.mis?.cur; if (c?.mat) { const k = Math.min(1, (g.sv.bag.count(c.mat) + g.sv.hold.count(c.mat)) / c.n); bar(x, 18, y - 8, W - 36, 10, k, AMB); y += 26; } y = wrap(x, e.querySelector('p')?.textContent || '', 18, y, 27, DIM, W - 36, 3) + 14; wrap(x, q('.how'), 18, y, 28, INK, W - 36, 4);
}
// ─── materiais a bordo ─────────────────────────────────────────────────
function drawCargo(x, W, H, g) {
  clear(x, W, H); const n = {}; for (const q of [...g.sv.bag.s, ...g.sv.hold.s]) if (q && IT[q.id]?.t === 'mat') n[q.id] = (n[q.id] || 0) + q.n; const L = Object.entries(n).sort((a, b) => b[1] - a[1]); txt(x, 'Materiais a bordo', 18, 28, 30, INK, 'left', 600); txt(x, L.length ? `${L.length} tipo${L.length > 1 ? 's' : ''}` : '', W - 18, 28, 26, DIM, 'right'); line(x, LOW, 2, [18, 54], [W - 18, 54]);
  if (!L.length) { txt(x, 'Porão vazio', W / 2, H / 2 - 10, 46, INK, 'center'); txt(x, 'Pouse, saia e minere: tudo aparece aqui.', W / 2, H / 2 + 40, 27, DIM, 'center'); return; }
  L.slice(0, 16).forEach(([k, v], i) => { const X = 18 + (i >> 3) * 346, Y = 82 + i % 8 * 45; x.fillStyle = IT[k].c; x.beginPath(); x.arc(X + 11, Y, 10, 0, 7); x.fill(); txt(x, IT[k].n, X + 32, Y, 27, INK, 'left', 400, 200); txt(x, nf(v), X + 326, Y, 29, INK, 'right', 600, 90); });
}

// ─── alvo ──────────────────────────────────────────────────────────────
function drawTarget(x, W, H, g, c) {
  clear(x, W, H); const T = g.targetInfo(), b = T ? (T.star ? null : T.b) : g.nb, st = T?.star; if (!b && !st) { txt(x, 'Sem alvo', W / 2, H / 2, 46, DIM, 'center'); return; }
  const R = 104, cx = 132, cy = H / 2 + 30, a = g.t * .25, col = st ? '#ffd9a0' : b.isStar || b.point ? '#ffd9a0' : tone(b); x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fillStyle = 'rgba(116,210,255,.06)'; x.fill(); x.clip(); x.globalAlpha = .75; for (let i = -2; i <= 2; i++) { const y = Math.sin(i * .5), r = Math.cos(i * .5); x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy - y * R, r * R, r * R * .22, 0, 0, 7); x.stroke(); } for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(cx, cy, Math.abs(Math.cos(a + i * PI / 6)) * R, R, 0, 0, 7); x.stroke(); } x.restore(); x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
  const X = 268, L = []; txt(x, T ? T.name : b.name, 18, 34, 42, INK, 'left', 400, W - 36); txt(x, st ? CLSNAME[st.cls] : b.isStar ? CLSNAME[g.star.cls] : b.point ? 'Sonda' : T?.site ? `Em ${b.name}` : KIND[b.kind], 18, 78, 27, AMB, 'left', 400, W - 36);
  if (T) { L.push(['Distância', g.hooks.fmtDist(T.d)]); if (st) L.push(['No alcance', T.d / LY <= g.reach ? 'sim' : 'não'], ['Temperatura', st.cls === 'BH' ? '—' : nf(st.T) + ' K'], ['Luz leva', time(T.d / C)]); else L.push(['Chegada', g.speed > 5 ? time(T.d / g.speed) : 'parada']); } else L.push(['Altitude', g.hooks.fmtDist(g.alt)]);
  if (b && !b.isStar && !b.point) L.push(['Gravidade', nf(b.g / 9.81, 2) + ' g'], ['Temperatura', nf(b.temp - 273.15) + ' °C'], ['Ar', !b.atmo ? 'nenhum' : b.atmo.dens < .3 ? 'tênue' : b.atmo.dens < 1.2 ? 'moderado' : 'denso'], ['Vida', b.life && b.solid ? 'sim' : 'não'], ['Dá para pousar', b.solid ? 'sim' : 'não']); L.slice(0, 7).forEach(([n, v], i) => { const Y = 126 + i * 45; txt(x, n, X, Y, 27, DIM); txt(x, v, W - 18, Y, 29, v === 'sim' ? GRN : v === 'não' ? AMB : INK, 'right', 600, 240); });
}
