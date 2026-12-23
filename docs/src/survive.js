// A pé: saúde, oxigênio e temperatura; coleta, ferramentas, armas e o que se carrega.
import * as THREE from 'three';
import { mergeGeometries } from 'three/utils/BufferGeometryUtils.js';
import { ADD, setId } from './glsl.js';
import { clamp, lerp, rng } from './noise.js';
import { IT, REC, UPS, upv, Bag, BAG, HOT, PAINT0, ACH } from './items.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FWD = V(0, 0, -1);
const pick = a => a[Math.random() * a.length | 0], ri = (a, b) => a + (Math.random() * (b - a + 1) | 0);
const PLN = { tree: 'Árvore', palm: 'Palma', mush: 'Fungo gigante', coral: 'Coral', spire: 'Agulha viva', fern: 'Samambaia', bulb: 'Lanterna', crystal: 'Cristal' };

export class Survive {
  constructor(g) {
    this.g = g; this.hand = new THREE.Group(); this.hand.visible = false; g.scene.add(this.hand); this.models = {}; this.cd = 0; this.sw = 0; this.radar = []; this.look = null; this.warnT = 0; this.hurtT = 99; this.dmg = 0;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 8, 14), ...ADD, depthWrite: false })); this.beam.visible = false; this.beam.frustumCulled = false; g.scene.add(this.beam); this.bT = 0; g.env.bite = (F, a, d) => this.bite(F, d); this.reset(false);
  }
  reset(free) { const g = this.g; this.bag = new Bag(BAG); this.hold = new Bag(upv.porao[0]); this.eq = {}; this.sel = 0; this.hp = 100; this.o2 = 100; this.th = 100; g.mined = {}; g.stat = { mats: {}, made: {} }; g.up = { motor: 0, impulso: 0, dobra: 0, radar: 0, porao: 0, farol: 0 }; g.paint = { ...PAINT0 }; g.done = {}; g.ship?.setPaint?.(g.paint); for (const [k, n] of free ? [['picareta2', 1], ['pa1', 1], ['facao', 1], ['pistola', 1], ['celula', 60], ['capsula', 5], ['medkit', 3]] : [['capsula', 2], ['medkit', 1]]) this.bag.add(k, n); if (!free) { const q = this.bag.s; [q[0], q[1], q[4], q[5]] = [null, null, q[0], q[1]]; } }
  save() { return { b: this.bag.s, h: this.hold.s, e: this.eq, s: this.sel, v: [this.hp, this.o2, this.th], m: this.g.mined, st: this.g.stat, up: this.g.up, p: this.g.paint, a: this.g.done }; }
  load(d) { this.reset(false); if (!d) return; const g = this.g, ok = a => a.map(q => q && IT[q.id] ? q : null); this.bag.s = ok(d.b); this.bag.resize(BAG); this.eq = d.e || {}; this.sel = d.s || 0;[this.hp, this.o2, this.th] = d.v; g.mined = d.m || {}; g.stat = { mats: {}, made: {}, ...d.st }; Object.assign(g.up, d.up); g.paint = { ...PAINT0, ...d.p }; g.done = d.a || {}; this.hold.s = ok(d.h); this.hold.resize(upv.porao[g.up.porao]); g.ship.setPaint(g.paint); }
  // ─── atributos do traje ───
  st(k) { let v = 0; for (const s in this.eq) v += IT[this.eq[s]]?.[k] || 0; return v; }
  get o2max() { return 100 + this.st('o2max'); }
  get item() { const q = this.bag.s[this.sel]; return q ? IT[q.id] : null; }
  nearShip() { const m = this.g.mode; return m !== 'walk' || this.g.shipD < 25; }
  have(id) { return this.bag.count(id) + (this.nearShip() ? this.hold.count(id) : 0); }
  can(need) { return Object.entries(need).every(([k, n]) => this.have(k) >= n); }
  pay(need) { for (const k in need) { const r = this.bag.take(k, need[k]); if (r) this.hold.take(k, r); } }
  give(id, n) { const left = this.bag.add(id, n), got = n - left; if (got) { this.g.hooks.loot?.(id, got, this.bag.count(id)); if (IT[id].t === 'mat' && id !== 'celula') this.g.stat.mats[id] = 1; } if (left) { const l2 = this.nearShip() ? this.hold.add(id, left) : left; if (l2) this.g.hooks.toast?.('Mochila cheia', 'Guarde materiais no porão da nave.'); } return got; }
  craft(r) { if (!this.can(r.need) || (r.w && !this.nearShip())) return this.g.snd.fx('no'); this.pay(r.need); const l = this.bag.add(r.id, r.q); if (l) this.hold.add(r.id, l); this.g.stat.made[r.id] = 1; this.g.snd.fx('craft'); this.g.checkAch(); return true; }
  upgrade(k) { const g = this.g, l = g.up[k], c = UPS[k].cost[l]; if (!c || !this.can(c)) return g.snd.fx('no'); this.pay(c); g.up[k]++; if (k === 'porao') this.hold.resize(upv.porao[g.up.porao]); g.snd.fx('found'); g.checkAch(); return true; }
  use(i = this.sel) { const q = this.bag.s[i], I = q && IT[q.id]; if (I?.t !== 'uso') return; if (I.hp && this.hp > 99 || I.o2 && this.o2 >= this.o2max || I.th && this.th > 99) return this.g.hooks.toast?.('Não é preciso agora'); if (I.hp) this.hp = Math.min(100, this.hp + I.hp); if (I.o2) this.o2 = Math.min(this.o2max, this.o2 + I.o2); if (I.th) this.th = Math.min(100, this.th + I.th); if (!--q.n) this.bag.s[i] = null; this.g.snd.fx('eat'); return true; }
  hurt(d, why) { if (this.g.mode !== 'walk' || this.hp <= 0) return; this.hp -= d * (1 - Math.min(.85, why === 'bicho' || why === 'queda' ? this.st('arm') : 0)); this.hurtT = 0; this.dmg = Math.min(1, this.dmg + d / 40 + .05); if (this.hp <= 0) this.die(why); }
  bite(F, d) { this.g.snd.fx('hurt'); this.g.shake = Math.max(this.g.shake, .9); this.by = F.name; this.hurt(d, 'bicho'); }
  die(why) {
    const g = this.g; this.hp = 0; g.fadeT = 1; g.dying = 1; g.snd.fx('boom'); let lost = 0; for (const q of this.bag.s) if (q && IT[q.id].t === 'mat') { const k = Math.floor(q.n / 2); q.n -= k; lost += k; } g.stat.dead = (g.stat.dead || 0) + 1;
    const txt = { bicho: `${this.by} levou a melhor.`, o2: 'O oxigênio acabou.', frio: 'O traje congelou.', calor: 'O traje não aguentou o calor.', lava: 'Lava não perdoa.', acido: 'O ácido dissolveu o traje.', queda: 'A queda foi longa demais.' }[why] || '';
    setTimeout(() => { g.callT = 0; if (g.mode === 'walk') g.mode = 'landed'; g.look.y = g.look.p = 0; g.blend = 0; this.hp = 70; this.o2 = this.o2max; this.th = 100; this.dmg = 0; g.fadeT = 0; g.dying = 0; g.hooks.big?.('A Andorinha trouxe você de volta', `${txt} ${lost ? `Você perdeu ${lost} materiais pelo caminho.` : 'Nada se perdeu.'}`); g.save(); }, 1900);
  }
  update(dt) {
    const g = this.g, b = g.nb, walk = g.mode === 'walk', S = 1 - Math.exp(-dt * 2); this.dmg = Math.max(0, this.dmg - dt * .7); this.hurtT += dt; if (this.bT > 0) { this.bT -= dt; this.beam.visible = this.bT > 0; }
    if (!walk) { g.tap = false; this.hand.visible = false; this.look = null; this.radar = []; this.o2 = Math.min(this.o2max, this.o2 + dt * 40); this.th = Math.min(100, this.th + dt * 25); this.hp = Math.min(100, this.hp + dt * 5); this.air = 'nave'; return; }
    if (g.dying) return; if (!g.first.pick && (this.footT = (this.footT || 0) + dt) > 7) { g.first.pick = 1; if (!['picareta1', 'picareta2', 'picareta3'].some(k => this.bag.count(k))) g.hooks.toast?.('Faça sua primeira picareta', 'Mire em pedras pequenas e segure o clique esquerdo. Com 6 pedras, aperte I e abra Fabricar.'); }
    const near = g.shipD < 12, alive = b.life && b.solid && b.atmo, run = g.keys.ShiftLeft && g.speed > 5, C = b.temp - 273.15;
    let use = .24 * (run ? 1.5 : 1) * (g.jet ? 1.5 : 1); this.air = 'tanque'; if (near) { use = 0; this.o2 = Math.min(this.o2max, this.o2 + dt * 25); this.air = 'nave'; } else if (b.key === 'earth') { use = 0; this.o2 = Math.min(this.o2max, this.o2 + dt * 10); this.air = 'livre'; } else if (alive) { if (this.st('filter')) { use = 0; this.o2 = Math.min(this.o2max, this.o2 + dt * 4); this.air = 'filtro'; } else { use *= .4; this.air = 'esporos'; } }
    this.o2 = Math.max(0, this.o2 - use * (this.st('o2k') || 1) * dt); const lo = -75 - this.st('cold'), hi = 65 + this.st('hot'), ov = C < lo ? lo - C : C > hi ? C - hi : 0; this.over = ov * (C < lo ? -1 : 1); if (near || !ov) this.th = Math.min(100, this.th + dt * (near ? 25 : 6)); else this.th = Math.max(0, this.th - dt * clamp(ov / 160, .18, 3.2));
    if (this.o2 <= 0) this.hurt(dt * 6, 'o2'); if (this.th <= 0) this.hurt(dt * 5, C < 0 ? 'frio' : 'calor'); const o = g.walkH(g.wp); if (b.surf.liquid > 1 && o.g < -.25 && o.h < 2.2) this.hurt(dt * (b.surf.liquid === 2 ? 34 : 9), b.surf.liquid === 2 ? 'lava' : 'acido'); if (this.hurtT > 7 && this.o2 > 0 && this.th > 0) this.hp = Math.min(100, this.hp + dt * 2.2);
    this.warnT -= dt; const w = this.o2 < 25 ? 'OXIGÊNIO BAIXO' : this.th < 25 ? (C < 0 ? 'TRAJE CONGELANDO' : 'TRAJE SUPERAQUECENDO') : this.hp < 30 ? 'SAÚDE CRÍTICA' : null; if (w) { g.hooks.warn?.(w); if (this.warnT < 0) { this.warnT = 3; g.snd.fx('alarm'); } }
    this.tool(dt, S); if (g.frame % 40 === 3) this.scanOre();
  }
  // ─── mirar, coletar e atacar ───
  loc() { const g = this.g, b = g.nb, qi = b.q.clone().invert(); return { c: g.rel(b, g.camP).applyQuaternion(qi), f: FWD.clone().applyQuaternion(g.camQ).applyQuaternion(qi) }; }
  info(o) { const q = o.q, L = q.layer, t = q.type; if (L === 'ore') return { n: q.mat === 'gelo' ? 'Bloco de gelo' : `Veio de ${IT[q.mat].n.toLowerCase()}`, use: 'pick', hp: 5, tier: ['titanio', 'ouro'].includes(q.mat) ? 2 : 1 }; if (L === 'dig') return { n: 'Monte enterrado', use: 'dig', hp: 6, tier: 1 }; if (t === 'crystal') return { n: 'Cristal', use: 'pick', hp: 4, tier: 1 }; if (L === 'big') return { n: 'Pedregulho', use: 'pick', hp: 5 + o.s * 3, tier: 1 }; if (L === 'small') return { n: 'Pedra', use: 'pick', hp: 1.4 + o.s * 2, tier: 0 }; if (L === 'tree') return { n: PLN[t], use: 'cut', hp: 6, tier: 0 }; return { n: PLN[t] || 'Planta', use: 'cut', hp: 1.3, tier: 0 }; }
  drop(o) { const q = o.q, L = q.layer, t = q.type, g = this.g, G = (k, n) => n > 0 && this.give(k, n), b = g.nb; if (L === 'ore') { G(q.mat, ri(3, 5)); G('pedra', ri(0, 2)); return; }
    if (L === 'dig') { g.stat.dug = (g.stat.dug || 0) + 1; const r = Math.random(); if (r < .45) G('reliquia', 1); G(pick(['ouro', 'titanio', 'cristal', 'cobre']), ri(2, 5)); if (r > .7) G(pick(['celula', 'medkit', 'capsula']), 2); return; } if (t === 'crystal') return G('cristal', ri(2, 4)); if (L === 'big') { G('pedra', Math.round(3 + o.s * 2)); if (Math.random() < .5) G(b.temp < 200 ? 'gelo' : 'ferro', ri(1, 3)); return; } if (L === 'small') { G('pedra', ri(1, 2 + Math.round(o.s))); if (Math.random() < .16) G('ferro', 1); return; }
    if (L === 'tree') { G('madeira', ri(3, 6)); G('fibra', ri(1, 3)); if (['coral', 'spire', 'mush'].includes(t)) G('seiva', ri(1, 2)); return; } G('fibra', ri(1, 3)); if (['bulb', 'coral', 'spire'].includes(t)) G('seiva', ri(1, 2)); }
  tool(dt, S) {
    const g = this.g, L = g.views.get(g.nb)?.life, I = this.item, id = this.bag.s[this.sel]?.id || null; const { c, f } = this.loc(); this.cd -= dt; if (this.sw > 0) this.sw = Math.max(0, this.sw - dt * 2.6);
    const gun = I?.use === 'gun', reach = I?.reach || 3.8; this.look = null; const an = L?.hitAnimal(c, f, gun ? I.range : reach), ob = gun ? null : L?.hitObject(c, f, reach); if (an && (!ob || an.d < ob.d)) this.look = { an, n: an.F.name, fr: an.a.hp / an.F.hp, foe: an.F.tmp > 1 }; else if (ob) { const i = this.info(ob.o), ok = i.use === I?.use && I.tier >= i.tier, hand = !ok && !i.tier; this.look = { ob, i, n: i.n, fr: 1 - (ob.o.dm || 0) / i.hp, no: ok || hand ? null : i.use === 'dig' ? 'precisa de uma pá' : i.tier > 1 ? 'precisa de picareta de ferro' : 'precisa de picareta' }; }
    const press = g.fire || g.tap, edge = press && !this.pf; this.pf = press; g.tap = false; if (press && this.cd <= 0) {
      const byHand = this.look?.ob && !this.look.no; if (I?.t === 'uso' && !byHand) { if (edge) { this.use(); this.sw = 1; this.cd = .4; } }
      else if (gun) { if (edge || I.auto) this.shoot(I, an, c, f); }
      else { this.sw = 1; this.cd = I?.cd || .42; this.hitT = .13; g.snd.fx('swing'); } }
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) this.strike(L, I);
    this.held(id, I, dt, S);
  }
  puff(pL, col, n = 5, v = 2.2, sz = .1) { const g = this.g, b = g.nb, w = pL.clone().applyQuaternion(b.q).add(b === g.ref ? V() : b.pos).sub(b === g.ref ? V() : g.ref?.pos || V()); if (!g.parts.P.length) g.pAnchor.copy(g.wp); w.sub(g.pAnchor); const up = g.upv; for (let i = 0; i < n; i++) g.parts.add(w, V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(v).addScaledVector(up, 1 + Math.random()), sz * (.6 + Math.random()), .5 + Math.random() * .7, col, { grow: sz * 1.6, a: .75, drag: 2, up: up.clone().multiplyScalar(-g.nb.g * .06) }); }
  strike(L, I) {
    const g = this.g, k = this.look; if (!k || !L) return; if (k.an) return this.wound(L, k.an, I?.dmg || 5); const o = k.ob.o, i = k.i; if (k.no) { g.snd.fx('clink'); if (!this.told || this.told < g.t - 4) { this.told = g.t; g.hooks.toast?.(k.n, k.no[0].toUpperCase() + k.no.slice(1) + '. Aperte I para fabricar.'); } return; }
    const rk = i.use === 'pick', pw = i.use === I?.use ? I.pw : I ? .5 : .55; o.dm = (o.dm || 0) + pw; g.snd.fx(rk ? 'mine' : i.use === 'dig' ? 'dig' : 'chop'); const rc = rk ? [.5, .47, .43] : i.use === 'dig' ? [.45, .36, .26] : [.3, .5, .2]; this.puff(k.ob.p, rc, 4); if (i.use === 'pick' && pw >= 1) g.shake = Math.max(g.shake, .12);
    if (o.dm >= i.hp) { this.puff(k.ob.p, rc, 14, 4, .25); g.snd.fx('break'); L.remove(o); const M = g.mined[g.nb.id] ||= []; M.push(o.key); if (M.length > 600) M.splice(0, 100); const ks = Object.keys(g.mined); if (ks.length > 40) delete g.mined[ks[0]]; if (rk) g.stat.mined = (g.stat.mined || 0) + 1; this.drop(o); g.checkAch(); }
  }
  wound(L, h, d) { const g = this.g, { F, a } = h; if (a.dead) return; a.hp -= d; a.hurt = 1; a.fl = .15; g.snd.fx('flesh'); this.puff(h.p, F.blood, 6, 2.5, .09); if (a.hp <= 0) { a.dead = .01; g.snd.fx('growl'); const n = Math.max(1, Math.round(F.size)); if (F.shell) this.give('quitina', ri(1, 2) + n); this.give('couro', F.kind === 'fly' ? 1 : ri(1, 2) + (F.shell ? 0 : n)); if (F.kind === 'float') this.give('seiva', ri(2, 4)); if (F.tmp > 1) { g.stat.pred = (g.stat.pred || 0) + 1; g.checkAch(); } } }
  shoot(I, an, c, f) {
    const g = this.g; this.cd = I.cd; if (!this.bag.count(I.ammo)) { this.cd = .5; g.snd.fx('no'); return g.hooks.toast?.('Sem munição', 'Fabrique células de energia com cobre e enxofre, ou com cristal.'); } this.bag.take(I.ammo, 1); g.snd.fx(I.auto ? 'plasma' : 'pulse'); this.sw = .5; this.g.wpit = Math.min(1.5, g.wpit + .006); const L = g.views.get(g.nb)?.life, D = an ? an.d : I.range;
    const q = g.camQ, m = V(.2, -.16, -.75).applyQuaternion(q), e = FWD.clone().applyQuaternion(q).multiplyScalar(D).sub(m); this.beam.position.copy(m); this.beam.quaternion.setFromUnitVectors(FWD, e.clone().normalize()); this.beam.scale.set(.012, .012, e.length()); this.beam.material.color.setRGB(...(I.auto ? [14, 5, 1.5] : [3, 8, 14])); this.beam.visible = true; this.bT = .06; if (an) this.wound(L, an, I.dmg); L?.scare?.(c, 40);
  }
  scanOre() { const g = this.g, R = upv.radar[g.up.radar], L = g.views.get(g.nb)?.life; if (!R || !L) { this.radar = []; return; } const { c } = this.loc(); this.radar = L.find(c, R, o => o.q.layer === 'ore' || o.q.layer === 'dig').slice(0, 6).map(o => ({ id: o.key, n: o.q.layer === 'dig' ? 'Monte enterrado' : IT[o.q.mat].n, p: V(o.x, o.y, o.z).applyQuaternion(g.nb.q), up: V(o.x, o.y, o.z).normalize().applyQuaternion(g.nb.q) })); }
  // ─── o que está na mão ───
  held(id, I, dt, S) {
    const g = this.g, H = this.hand; if (this.hid !== id) { this.hid = id; H.clear(); this.eqT = 0; const u = I && (I.use === 'eat' ? 'item' : I.i); if (I && I.t !== 'mat' && I.t !== 'roupa') H.add(this.models[id] ||= makeTool(u, I)); } this.eqT = Math.min(1, (this.eqT || 0) + dt * 4); H.visible = H.children.length > 0 && !g.dying; if (!H.visible) return;
    const s = this.sw, k = Math.sin(s * Math.PI) * (s > 0 ? 1 : 0), gun = I.use === 'gun', bob = g.ongr ? Math.sin(g.bob || 0) : 0, bx = g.ongr ? Math.cos((g.bob || 0) * .5) * .012 : 0, q = g.camQ; const p = gun ? V(.24 + bx, -.22 + bob * .008, -.48 + k * .07) : V(.34 + bx - k * .12, -.34 + bob * .012 + k * .1, -.62 - k * .16); p.y -= (1 - this.eqT) * .4;
    H.position.copy(p.applyQuaternion(q)); H.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(gun ? new THREE.Euler(k * .16, .05, 0) : I.i === 'spear' ? new THREE.Euler(-1.25 - k * .25, .12, 0) : new THREE.Euler(.12 - k * 1.25, .35, -.12 + k * .25)));
  }
}

function makeTool(u, I) { // modelos simples, com metal e cabo de verdade
  const G = new THREE.Group(), box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), T = (g, p = [0, 0, 0], r = [0, 0, 0]) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(1, 1, 1))); return g; };
  const col = new THREE.Color(I.c), stone = I.c === '#9b958c', head = new THREE.MeshStandardMaterial({ color: col, roughness: stone ? .9 : .32, metalness: stone ? 0 : .9 }), grip = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: .8 }), body = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: .4, metalness: .5 }), glow = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.6) }); const add = (m, ...g) => { const e = new THREE.Mesh(g.length > 1 ? mergeGeometries(g) : g[0], m); G.add(e); };
  if (u === 'pick') { const arc = new THREE.TorusGeometry(.3, .024, 8, 24, 1.5); arc.scale(1, 1, 1.5); add(head, T(arc, [0, .02, 0], [0, 0, Math.PI / 2 - .75]), T(cyl(.034, .034, .09), [0, .31, 0])); add(grip, T(cyl(.016, .021, .72), [0, -.02, 0])); G.rotation.y = Math.PI / 2; }
  else if (u === 'shovel') { const s = new THREE.Shape(); s.moveTo(-.09, 0); s.lineTo(.09, 0); s.lineTo(.085, .17); s.quadraticCurveTo(.06, .26, 0, .29); s.quadraticCurveTo(-.06, .26, -.085, .17); add(head, T(new THREE.ExtrudeGeometry(s, { depth: .008, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 }), [0, .24, 0])); add(grip, T(cyl(.015, .018, .74), [0, -.1, 0]), T(cyl(.014, .014, .13), [0, -.47, 0], [0, 0, Math.PI / 2])); }
  else if (u === 'blade') { const s = new THREE.Shape(); s.moveTo(-.022, 0); s.lineTo(.03, 0); s.quadraticCurveTo(.065, .3, .01, .5); s.quadraticCurveTo(-.03, .3, -.022, 0); add(head, T(new THREE.ExtrudeGeometry(s, { depth: .006, bevelSize: .003, bevelThickness: .004, bevelSegments: 1 }), [0, 0, 0])); add(grip, T(cyl(.018, .022, .17), [0, -.08, 0]), T(box(.1, .018, .035), [0, .005, 0])); G.rotation.y = Math.PI / 2; }
  else if (u === 'spear') { add(head, T(new THREE.ConeGeometry(.04, .26, 4), [0, .85, 0]), T(cyl(.024, .024, .07), [0, .69, 0])); add(grip, T(cyl(.015, .017, 1.5), [0, 0, 0])); }
  else if (u === 'gun') { add(body, T(box(.05, .07, .26), [0, .03, -.05]), T(cyl(.018, .022, .16), [0, .04, -.24], [Math.PI / 2, 0, 0])); add(grip, T(box(.042, .14, .06), [0, -.06, .05], [.25, 0, 0]), T(box(.054, .02, .2), [0, .075, -.03])); add(glow, T(box(.053, .012, .13), [0, .035, -.06]), T(cyl(.012, .012, .01), [0, .04, -.322], [Math.PI / 2, 0, 0])); }
  else if (u === 'rifle') { add(body, T(box(.06, .09, .44), [0, .02, -.08]), T(cyl(.02, .024, .3), [0, .035, -.44], [Math.PI / 2, 0, 0]), T(box(.045, .08, .18), [0, -.01, .22])); add(grip, T(box(.045, .14, .06), [0, -.09, .06], [.25, 0, 0]), T(box(.04, .03, .2), [0, .1, -.06]), T(box(.05, .05, .16), [0, -.03, -.3])); add(glow, T(box(.063, .014, .26), [0, .035, -.1]), T(new THREE.TorusGeometry(.028, .005, 6, 16), [0, .035, -.5]), T(new THREE.TorusGeometry(.028, .005, 6, 16), [0, .035, -.55])); }
  else { add(body, T(cyl(.045, .045, .15, 20), [0, .05, 0])); add(glow, T(cyl(.047, .047, .03, 20), [0, .06, 0])); add(grip, T(cyl(.03, .045, .03, 20), [0, .14, 0]), T(cyl(.045, .03, .03, 20), [0, -.04, 0])); }
  setId(G, 3); return G;
}
export const checkAch = g => { for (const a of ACH) { const n = a.f(g); if (n >= a.t && !g.done[a.id]) { g.done[a.id] = 1; g.hooks.ach?.(a); } } };
