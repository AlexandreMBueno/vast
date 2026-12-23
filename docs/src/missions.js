// Missões: um passo por vez, sempre com o porquê e a tecla. Nada tranca o jogo: quem quiser só explora.
import { STORY } from './story.js';
import { IT, uses, GUIA } from './items.js';
import { SPECIAL, starById, LY } from './galaxy.js';
const nf = v => Math.round(v).toLocaleString('pt-BR'), tier = g => Math.max(0, ...[...g.sv.bag.s, ...g.sv.hold.s].map(q => IT[q?.id]?.use === 'pick' ? IT[q.id].tier : 0)), num = (g, id) => g.sv.bag.count(id) + g.sv.hold.count(id), foot = g => g.mode === 'walk', down = g => foot(g) || g.mode === 'landed', made = (g, ...a) => a.some(k => g.stat.made?.[k] || num(g, k) || Object.values(g.sv.eq).includes(k));
const dest = g => { const s = STORY[g.stage]; return s?.star ? SPECIAL[s.star] || starById(s.star) : null; }, at = g => dest(g)?.id === g.star.id, gap = g => { const d = dest(g); return d ? g.star.pos.distanceTo(d.pos) : 0; };
// juntar material: `skip` diz quando já não precisa
const get = (id, n, why, skip = () => false, how) => ({ k: id + n, t: `Junte ${n} ${{ pedra: 'pedras', fibra: 'fibras', cristal: 'cristais' }[id] || 'de ' + IT[id].n.toLowerCase()}`, mat: id, n, why, how: how || `${GUIA[id][0]} Mire, segure o clique e siga o marcador.`, done: g => skip(g) || num(g, id) >= n });
const jump = nm => ({ k: 'salto', t: `Salte para ${nm}`, why: g => `Fica a ${nf(gap(g))} anos-luz. Seu motor alcança ${nf(g.reach)} de cada vez.`, how: 'O alvo já está marcado. Afaste-se do planeta e aperte [J].', done: at });
const land = (nm, is) => ({ k: 'pouso', t: `Pouse em ${nm}`, why: 'O sinal de um monólito vem de lá.', how: g => is(g.nb) && g.alt < 4e5 ? 'Desça abaixo de 4 km e aperte [L]: a nave pousa sozinha.' : 'O alvo já está marcado. Aperte [G] e a nave voa sozinha até lá.', done: g => at(g) && is(g.nb) && down(g) });
const mono = why => ({ k: 'mono', t: 'Ouça o monólito', why, how: g => foot(g) ? 'Siga o marcador Sinal e, de frente para a pedra, segure [E].' : g.mode === 'landed' ? 'Saia da nave com [F] e siga o marcador Sinal.' : 'Voe até o marcador Sinal com [G] e pouse perto com [L].', done: () => false });
const pick2 = g => tier(g) > 1;
const dobra = (l, o) => ['silicio', 'cristal', 'ouro'].filter(m => o[m]).map(m => ({ ...get(m, o[m], g => `O próximo destino está a ${nf(gap(g))} anos-luz e seu motor alcança ${nf(g.reach)}: longe demais. Isto melhora a dobra.`, g => at(g) || g.up.dobra >= l || g.reach >= gap(g)) })).concat({ k: 'dobra' + l, t: 'Melhore o motor de dobra', why: 'Com ele mais forte, a próxima estrela fica ao alcance.', how: 'Na nave ou perto dela: [I], aba Nave, item Dobra, botão Instalar.', done: g => at(g) || g.up.dobra >= l || g.reach >= gap(g) });
const MIS = {
  1: [
    { k: 'ir', t: 'Voe até a Lua', why: 'Um sinal que ninguém explica vem de lá.', how: 'O alvo já está marcado. Aperte [G] e a nave voa sozinha.', done: g => g.nb?.key === 'moon' && (down(g) || g.alt < 3e5) },
    { k: 'pouso', t: 'Pouse na Lua', why: 'A resposta está no chão.', how: 'Desça abaixo de 4 km e aperte [L]: a nave pousa sozinha.', done: g => down(g) },
    { k: 'sair', t: 'Saia da nave', why: 'Você vai precisar de ferramentas, e elas saem das pedras.', how: 'Aperte [F].', done: foot },
    get('pedra', 6, 'Com a mão só dá para soltar as pedras pequenas. Seis delas viram uma picareta.', g => tier(g) > 0, 'Mire numa pedra pequena, a até 4 metros, e segure o clique esquerdo.'),
    { k: 'pic1', t: 'Fabrique a picareta de pedra', why: 'Ela abre os veios de minério, que a mão não quebra.', how: 'Aperte [I], abra Fabricar e clique em Picareta de pedra. Depois escolha com [1] a [6].', done: g => tier(g) > 0 },
    get('ferro', 12, 'Ferro vira a picareta de ferro, a única que quebra titânio e ouro. A de pedra não risca esses dois.', pick2), get('pedra', 10, 'O cabo e a base da picareta de ferro.', pick2),
    { k: 'pic2', t: 'Fabrique a picareta de ferro', why: 'Com ela você alcança titânio e ouro, que melhoram a nave.', how: 'Perto da nave: [I], aba Fabricar. Se estiver longe, [C] chama a nave.', done: pick2 },
    mono('Ele guarda o motor de dobra. Sem dobra, as outras estrelas ficam longe demais.')],
  2: [land('Europa', b => b?.key === 'europa'), get('gelo', 4, 'Gelo vira oxigênio. Cada cápsula dá uns 4 minutos a mais longe da nave.', g => g.stat.made?.capsula), { k: 'cap', t: 'Fabrique cápsulas de oxigênio', why: 'Longe da nave, o ar do traje acaba.', how: 'Aperte [I], abra Fabricar, categoria Respiração.', done: g => g.stat.made?.capsula }, mono('Ele aumenta o alcance da dobra até as estrelas vizinhas.')],
  3: [jump('Alfa Centauri'), land('Nova Aurora', b => b?.name === 'Nova Aurora'),
    get('fibra', 8, 'Fibra e silício viram um filtro: você respira o ar daqui sem gastar oxigênio.', g => made(g, 'filtro', 'reciclador')), get('silicio', 4, 'A outra metade do filtro de ar.', g => made(g, 'filtro', 'reciclador')),
    { k: 'fil', t: 'Fabrique e vista o filtro de ar', why: 'O ar daqui tem esporos: sem filtro, seu oxigênio cai.', how: 'Em [I], Fabricar. Depois, na Mochila, segure Shift e clique no filtro para vestir.', done: g => !!g.sv.eq.ar },
    { k: 'bicho', t: 'Escaneie uma criatura', why: 'O scanner diz se ela é mansa ou caçadora antes de você chegar perto.', how: 'Mire no animal e segure [E].', done: g => Object.values(g.disc.bio || {}).some(b => b.a) },
    { k: 'arma', t: 'Fabrique uma arma', why: 'Alguns bichos daqui caçam. A lança pede 6 de ferro e 4 de lenho, que sai de qualquer árvore.', how: 'Em [I], Fabricar, categoria Armas.', done: g => made(g, 'lanca', 'pistola', 'rifle') }, mono('Ele aponta para um sistema com sete mundos.')],
  4: [jump('TRAPPIST-1'), land('TRAPPIST-1 e', b => b?.name === 'TRAPPIST-1 e'), mono('Daqui em diante a distância passa a pesar.')],
  5: [...dobra(1, { silicio: 20, cristal: 6 }), jump('a Nebulosa de Órion'), land('Berço', b => b?.name === 'Berço'), mono('Ele sabe onde as estrelas terminam.')],
  6: [jump('o Pulsar do Caranguejo'), { ...land('o mundo mais distante do pulsar', b => !!b && g_mono(b)), done: g => at(g) && down(g) && !!g_site(g) && g_site(g).b === g.nb }, mono('É a última pedra antes do centro.')],
  7: [...dobra(2, { cristal: 18, ouro: 6 }), jump('Sagitário A*'), { k: 'bn', t: 'Atravesse o horizonte do buraco negro', why: 'A resposta está do outro lado.', how: 'Voe direto para dentro dele.', done: () => false }],
  8: [
    { k: 'l1', t: 'Pouse em qualquer mundo', why: 'É no chão que se acha material para melhorar a nave.', how: 'Aponte para um planeta, [T] seleciona e [G] leva você. Abaixo de 4 km, [L] pousa.', done: g => down(g) && g.nb?.solid },
    get('silicio', 8, 'Silício e cobre viram um radar que mostra os veios a pé.', g => g.up.radar > 0), get('cobre', 6, 'A outra parte do radar de solo.', g => g.up.radar > 0),
    { k: 'l2', t: 'Instale o radar de solo', why: 'Com ele, veios e montes enterrados aparecem na tela.', how: 'Perto da nave: [I], aba Nave, Radar de solo.', done: g => g.up.radar > 0 },
    { k: 'l3', t: 'Desenterre uma relíquia', why: 'Montes guardam restos de quem fez os monólitos, e metais raros.', how: 'Com a pá na mão, siga um marcador Monte enterrado e segure o clique.', mat: 'reliquia', n: 1, done: g => g.stat.mats?.reliquia || num(g, 'reliquia') },
    get('ferro', 15, 'Ferro e cobre deixam o motor da nave 30% mais rápido.', g => g.up.motor > 0), get('cobre', 8, 'Falta o cobre do motor.', g => g.up.motor > 0),
    { k: 'l4', t: 'Melhore o motor da nave', why: 'Viagens dentro do sistema ficam mais curtas.', how: 'Perto da nave: [I], aba Nave, Motor.', done: g => g.up.motor > 0 },
    { k: 'l5', t: 'Encontre um mundo vivo', why: 'Plantas, criaturas e predadores que ninguém catalogou.', how: 'No mapa [M], use o filtro "Com vida". Lá, escaneie um animal com [E].', done: g => Object.values(g.disc.bio || {}).some(b => b.a) },
    { k: 'l6', t: 'Visite um buraco negro', why: 'Há doze deles para achar.', how: 'No mapa [M], filtro "Buracos negros". Chegue perto e segure [E].', done: g => Object.values(g.disc.star || {}).some(s => s.c === 'BH') }],
};
function g_site(g) { return g.sites.find(s => s.type === 'mono' && s.stage === g.stage); }
function g_mono(b) { const g = globalThis.G; return !!g && g_site(g)?.b === b; }

export class Missions {
  constructor(g) { this.g = g; g.mis = this; this.ms = {}; this.t = 0; this.mat = null; this.cur = null; }
  key(s, i) { return this.g.stage + ':' + i + s.k; }
  reset(ms) { this.ms = ms || {}; this.cur = null; this.quiet = 1; this.h = ''; this.tick(true); }
  tick(force) { // devolve true quando a tela precisa mudar
    const g = this.g, L = MIS[g.stage]; if (!force && !['fly', 'land', 'landed', 'walk'].includes(g.mode)) return; const off = g.set.mis === false; if (!L || off) { this.mat = null; this.cur = null; return this.show(null); }
    let was = this.cur, i = 0; while (i < L.length && (this.ms[this.key(L[i], i)] || L[i].done(g))) { this.ms[this.key(L[i], i)] = 1; i++; } const s = L[i]; this.mat = s?.mat && g.mode === 'walk' && num(g, s.mat) < s.n ? s.mat : null;
    if (was && this.st === g.stage && was !== s && !this.quiet) { g.snd.fx('found'); g.hooks.toast?.('Missão cumprida', was.t); } this.quiet = 0; this.st = g.stage; this.cur = s; this.show(s, i, L.length);
  }
  show(s, i, n) {
    const g = this.g, v = x => typeof x === 'function' ? x(g) : x, S = STORY[g.stage], K = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>'); let h;
    if (!s) h = `<h2>${K(S.obj)}</h2><p>${K(S.hint)}</p>`; else { const c = s.mat ? Math.min(s.n, num(g, s.mat)) : 0; let how = v(s.how); if (this.mat && !g.sv.radar.some(r => r.k)) { const Lf = g.views.get(g.nb)?.life; how = Lf && !Lf.species.some(q => g.sv.gives({ q }) === s.mat) ? `Este mundo não tem ${IT[s.mat].n.toLowerCase()}. ${GUIA[s.mat][1]}` : `Nenhum por perto. Ande mais um pouco ou pouse em outro ponto. ${GUIA[s.mat][0]}`; } else if (s.mat && g.mode !== 'walk') how = `${GUIA[s.mat][1]} Pouse com [L] e saia com [F].`;
      h = `<small>Missão ${i + 1} de ${n}</small><h2>${K(s.t)}${s.mat ? ` <b>${c}/${s.n}</b>` : ''}</h2>${s.mat ? `<i class="pg"><u style="width:${c / s.n * 100}%"></u></i>` : ''}<p>${K(v(s.why))}</p><p class="how">${K(how)}</p>`; }
    if (h !== this.h) { this.h = h; document.querySelector('#obj').innerHTML = h; }
  }
}
