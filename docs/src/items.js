// Dados do jogo: materiais, itens, receitas, melhorias e pintura da nave, conquistas. E a mochila.
export const STACK = 99, BAG = 30, HOT = 6;
// t: tipo (mat, tool, arma, uso, roupa); c: cor do ícone; i: desenho do ícone
export const IT = {
  pedra: { n: 'Pedra', t: 'mat', i: 'rock', c: '#9b958c', d: 'Sai de qualquer rocha.' },
  fibra: { n: 'Fibra', t: 'mat', i: 'leaf', c: '#8fbf6a', d: 'De plantas e árvores de mundos vivos.' },
  madeira: { n: 'Lenho', t: 'mat', i: 'log', c: '#a87b4f', d: 'De árvores, palmas, fungos e corais.' },
  seiva: { n: 'Seiva luminosa', t: 'mat', i: 'drop', c: '#6ff0d0', d: 'De lanternas, corais e agulhas vivas.' },
  ferro: { n: 'Ferro', t: 'mat', i: 'ore', c: '#c98d6b', d: 'Veios avermelhados. Existe em quase todo mundo rochoso.' },
  cobre: { n: 'Cobre', t: 'mat', i: 'ore', c: '#e08a4a', d: 'Veios alaranjados, em mundos desérticos e vivos.' },
  silicio: { n: 'Silício', t: 'mat', i: 'ore', c: '#9fb4c9', d: 'Veios claros, comuns em luas e desertos.' },
  gelo: { n: 'Gelo', t: 'mat', i: 'ore', c: '#bfe9ff', d: 'Blocos azulados de mundos frios. Vira oxigênio.' },
  enxofre: { n: 'Enxofre', t: 'mat', i: 'ore', c: '#e6d44a', d: 'Veios amarelos de mundos de lava e tóxicos.' },
  titanio: { n: 'Titânio', t: 'mat', i: 'ore', c: '#d9dde6', d: 'Veios prateados. Pede picareta de ferro.' },
  ouro: { n: 'Ouro', t: 'mat', i: 'ore', c: '#ffcf52', d: 'Veios dourados, raros. Pede picareta de ferro.' },
  cristal: { n: 'Cristal', t: 'mat', i: 'gem', c: '#b58cff', d: 'Formações brilhantes de mundos hostis e vivos.' },
  couro: { n: 'Couro alienígena', t: 'mat', i: 'hide', c: '#b98a72', d: 'De criaturas abatidas.' },
  quitina: { n: 'Quitina', t: 'mat', i: 'shell', c: '#8a94b8', d: 'Carapaça de rastejantes e serpentes.' },
  reliquia: { n: 'Relíquia', t: 'mat', i: 'relic', c: '#ffb469', d: 'Fragmento de quem deixou os monólitos. Fica em montes enterrados: use a pá.' },

  picareta1: { n: 'Picareta de pedra', t: 'tool', i: 'pick', c: '#9b958c', use: 'pick', pw: 1, tier: 1, d: 'Quebra rochas e veios comuns.' },
  picareta2: { n: 'Picareta de ferro', t: 'tool', i: 'pick', c: '#c98d6b', use: 'pick', pw: 2, tier: 2, d: 'Mais rápida. Alcança titânio e ouro.' },
  picareta3: { n: 'Picareta de titânio', t: 'tool', i: 'pick', c: '#e4ecff', use: 'pick', pw: 4, tier: 3, d: 'Parte pedregulhos em segundos.' },
  pa1: { n: 'Pá de pedra', t: 'tool', i: 'shovel', c: '#9b958c', use: 'dig', pw: 1, tier: 1, d: 'Abre montes enterrados.' },
  pa2: { n: 'Pá de titânio', t: 'tool', i: 'shovel', c: '#e4ecff', use: 'dig', pw: 3, tier: 2, d: 'Abre montes enterrados bem mais rápido.' },
  facao: { n: 'Facão', t: 'tool', i: 'blade', c: '#c9d2dc', use: 'cut', pw: 2.5, tier: 1, dmg: 9, d: 'Corta plantas depressa. Também serve para se defender.' },
  lanca: { n: 'Lança', t: 'arma', i: 'spear', c: '#c98d6b', use: 'melee', dmg: 18, reach: 4.6, cd: .6, d: 'Arma de curto alcance, sem munição.' },
  pistola: { n: 'Pistola', t: 'arma', i: 'gun', c: '#b9bec6', use: 'gun', dmg: 24, cd: .2, mag: 12, ammo: 'celula', range: 130, d: 'Afasta predadores. Carregador de 12 balas: R recarrega, botão direito mira.' },
  rifle: { n: 'Rifle de plasma', t: 'arma', i: 'rifle', c: '#ff9a5c', use: 'gun', dmg: 34, cd: .14, mag: 30, ammo: 'celula', range: 260, auto: 1, d: 'Disparo contínuo e longo alcance. Carregador de 30.' },
  celula: { n: 'Munição', t: 'mat', i: 'cell', c: '#e0a45a', d: 'Serve na pistola e no rifle.' },

  capsula: { n: 'Cápsula de oxigênio', t: 'uso', i: 'cap', c: '#8fe0ff', use: 'eat', o2: 60, d: 'Recupera 60 de oxigênio na hora.' },
  medkit: { n: 'Kit médico', t: 'uso', i: 'med', c: '#ff7a6b', use: 'eat', hp: 60, d: 'Recupera 60 de saúde.' },
  bolsa: { n: 'Bolsa térmica', t: 'uso', i: 'heat', c: '#ffc27a', use: 'eat', th: 70, d: 'Devolve o traje à temperatura ideal.' },

  filtro: { n: 'Filtro de ar', t: 'roupa', slot: 'ar', i: 'mask', c: '#a9e08f', filter: 1, d: 'Em mundos vivos, respire o ar de lá sem gastar oxigênio.' },
  reciclador: { n: 'Reciclador', t: 'roupa', slot: 'ar', i: 'mask', c: '#8fe0ff', filter: 1, o2k: .5, d: 'Filtra o ar dos mundos vivos e corta pela metade o gasto de oxigênio nos outros.' },
  tanque1: { n: 'Tanque médio', t: 'roupa', slot: 'tanque', i: 'tank', c: '#c98d6b', o2max: 80, d: '+80 de oxigênio.' },
  tanque2: { n: 'Tanque grande', t: 'roupa', slot: 'tanque', i: 'tank', c: '#e4ecff', o2max: 220, d: '+220 de oxigênio.' },
  colete1: { n: 'Colete de couro', t: 'roupa', slot: 'corpo', i: 'vest', c: '#b98a72', arm: .2, d: 'Reduz o dano em 20%.' },
  colete2: { n: 'Armadura de quitina', t: 'roupa', slot: 'corpo', i: 'vest', c: '#8a94b8', arm: .4, d: 'Reduz o dano em 40%.' },
  colete3: { n: 'Armadura de titânio', t: 'roupa', slot: 'corpo', i: 'vest', c: '#e4ecff', arm: .6, d: 'Reduz o dano em 60%.' },
  capacete1: { n: 'Capacete reforçado', t: 'roupa', slot: 'cabeca', i: 'helm', c: '#c98d6b', arm: .1, d: 'Reduz o dano em 10%.' },
  capacete2: { n: 'Capacete de titânio', t: 'roupa', slot: 'cabeca', i: 'helm', c: '#e4ecff', arm: .2, d: 'Reduz o dano em 20%.' },
  termico1: { n: 'Forro térmico', t: 'roupa', slot: 'termico', i: 'therm', c: '#ffc27a', cold: 130, hot: 60, d: 'Aguenta frio e calor moderados.' },
  termico2: { n: 'Traje extremo', t: 'roupa', slot: 'termico', i: 'therm', c: '#ff8a4a', cold: 260, hot: 700, d: 'De luas congeladas a mundos de lava.' },
};
export const SLOTS = { cabeca: 'Cabeça', corpo: 'Corpo', ar: 'Respiração', tanque: 'Tanque', termico: 'Térmico' };
// w: 1 = precisa estar perto da nave (bancada)
export const REC = [
  ['picareta1', { pedra: 6 }, 0, 'Ferramentas'], ['pa1', { pedra: 5 }, 0, 'Ferramentas'], ['facao', { pedra: 4, ferro: 3 }, 0, 'Ferramentas'],
  ['picareta2', { ferro: 12, pedra: 10 }, 1, 'Ferramentas'], ['picareta3', { titanio: 14, cristal: 6 }, 1, 'Ferramentas'], ['pa2', { titanio: 8, ferro: 6 }, 1, 'Ferramentas'],
  ['capsula', { gelo: 4 }, 0, 'Respiração', 2], ['filtro', { fibra: 8, silicio: 4 }, 0, 'Respiração'], ['tanque1', { ferro: 14, silicio: 6 }, 1, 'Respiração'], ['tanque2', { titanio: 16, ouro: 4 }, 1, 'Respiração'], ['reciclador', { cristal: 8, cobre: 12, silicio: 12 }, 1, 'Respiração'],
  ['medkit', { fibra: 6, seiva: 2 }, 0, 'Sobrevivência'], ['bolsa', { enxofre: 3, pedra: 4 }, 0, 'Sobrevivência'], ['termico1', { couro: 4, silicio: 8, cobre: 4 }, 1, 'Sobrevivência'], ['termico2', { titanio: 12, cristal: 8, ouro: 4 }, 1, 'Sobrevivência'],
  ['capacete1', { ferro: 10, silicio: 5 }, 1, 'Armadura'], ['colete1', { couro: 8, fibra: 8 }, 0, 'Armadura'], ['colete2', { quitina: 12, couro: 4 }, 1, 'Armadura'], ['capacete2', { titanio: 10, silicio: 8 }, 1, 'Armadura'], ['colete3', { titanio: 22, quitina: 6 }, 1, 'Armadura'],
  ['lanca', { ferro: 6, madeira: 4 }, 0, 'Armas'], ['celula', { cobre: 2, enxofre: 1 }, 0, 'Armas', 12], ['celula', { cristal: 1 }, 0, 'Armas', 10], ['pistola', { ferro: 14, cobre: 10, silicio: 8 }, 1, 'Armas'], ['rifle', { titanio: 18, cristal: 10, cobre: 14 }, 1, 'Armas'],
].map(([id, need, w, cat, q = 1]) => ({ id, need, w, cat, q }));

export const UPS = {
  motor: { n: 'Motor', d: 'Velocidade de cruzeiro', v: ['100%', '130%', '170%', '220%'], cost: [{ ferro: 15, cobre: 8 }, { titanio: 12, cobre: 20 }, { titanio: 25, cristal: 15, ouro: 5 }] },
  impulso: { n: 'Impulso', d: 'Força do Shift', v: ['3×', '4×', '5,5×', '8×'], cost: [{ ferro: 10, enxofre: 10 }, { titanio: 10, enxofre: 20 }, { cristal: 20, ouro: 8 }] },
  dobra: { n: 'Dobra', d: 'Alcance do salto', v: ['100%', '125%', '160%', '200%'], cost: [{ silicio: 20, cristal: 6 }, { cristal: 18, ouro: 6 }, { cristal: 30, reliquia: 5 }] },
  radar: { n: 'Radar de solo', d: 'Mostra veios e montes a pé', v: ['Sem radar', '80 m', '150 m', '220 m'], cost: [{ silicio: 8, cobre: 6 }, { silicio: 18, ouro: 3 }, { cristal: 12, reliquia: 2 }] },
  porao: { n: 'Porão', d: 'Espaços de carga', v: ['12', '20', '30', '42'], cost: [{ ferro: 14 }, { ferro: 30, titanio: 8 }, { titanio: 24 }] },
  farol: { n: 'Farol', d: 'Força da luz', v: ['100%', '200%', '350%', '600%'], cost: [{ silicio: 6 }, { silicio: 14, cobre: 8 }, { cristal: 8 }] },
};
export const upv = { motor: [1, 1.3, 1.7, 2.2], impulso: [3, 4, 5.5, 8], dobra: [1, 1.25, 1.6, 2], radar: [0, 80, 150, 220], porao: [12, 20, 30, 42], farol: [1, 2, 3.5, 6] };
export const SW = ['#e9e6df', '#b9bec6', '#6f7681', '#2b2e35', '#0f1115', '#7c1f22', '#c8342c', '#e2611c', '#f0a72e', '#e8d24a', '#4f7a3a', '#1f5b4c', '#2b8fa8', '#2458b8', '#1b2a5e', '#5a3a94', '#c05a9a', '#8a5a3a'];
export const FIN = { padrao: ['Pintado', .5, .22, .35], fosco: ['Fosco', .85, 0, 0], brilho: ['Brilhante', .32, .05, 1], metal: ['Metálico', .3, .9, .5], ouro: ['Anodizado', .18, 1, 1] };
export const PATS = ['Liso', 'Faixas', 'Metade', 'Diagonal', 'Camuflado'];
export const GLOWS = { azul: [.12, .38, 1], ciano: [.08, .85, .9], verde: [.15, .95, .3], violeta: [.6, .22, 1], rosa: [1, .2, .55], laranja: [1, .42, .1], branco: [.75, .8, 1] };
export const PAINT0 = { hull: '#e9e6df', acc: '#e2611c', dark: '#26282d', fin: 'padrao', pat: 0, glow: 'azul' };
export const LIV = [['Andorinha', PAINT0], ['Meia-noite', { hull: '#1b2a5e', acc: '#e9e6df', dark: '#0f1115', fin: 'brilho', pat: 1, glow: 'ciano' }], ['Resgate', { hull: '#e2611c', acc: '#e9e6df', dark: '#2b2e35', fin: 'padrao', pat: 2, glow: 'azul' }], ['Fantasma', { hull: '#2b2e35', acc: '#6f7681', dark: '#0f1115', fin: 'fosco', pat: 0, glow: 'violeta' }], ['Selva', { hull: '#4f7a3a', acc: '#2b2e35', dark: '#1f5b4c', fin: 'fosco', pat: 4, glow: 'verde' }], ['Cometa', { hull: '#b9bec6', acc: '#2b8fa8', dark: '#2b2e35', fin: 'metal', pat: 3, glow: 'branco' }], ['Relíquia', { hull: '#f0a72e', acc: '#0f1115', dark: '#2b2e35', fin: 'ouro', pat: 0, glow: 'laranja' }], ['Rubi', { hull: '#7c1f22', acc: '#f0a72e', dark: '#0f1115', fin: 'brilho', pat: 1, glow: 'rosa' }]];

// guia: como é, onde achar, com que ferramenta
export const GUIA = {"pedra": ["Qualquer pedra ou pedregulho do chão.", "Em todo mundo com chão firme.", "Mão para as pequenas; picareta para as grandes"], "fibra": ["Folhas, relva alta e galhos.", "Mundos vivos: Terra e Nova Aurora.", "Mão; facão corta mais rápido"], "madeira": ["Troncos, palmas, fungos gigantes.", "Mundos vivos: Terra e Nova Aurora.", "Mão; facão corta mais rápido"], "seiva": ["Plantas que brilham, corais e fungos.", "Mundos vivos com fungos ou corais.", "Mão; facão corta mais rápido"], "ferro": ["Rocha escura com pepitas cor de ferrugem.", "Quase todo mundo rochoso: Lua, Marte, Terra e desertos.", "Picareta de pedra"], "cobre": ["Rocha com pepitas laranja vivo.", "Terra, Marte, desertos e mundos vivos.", "Picareta de pedra"], "silicio": ["Rocha com pepitas azul-acinzentadas.", "Lua, Terra, Marte e luas de gelo.", "Picareta de pedra"], "gelo": ["Bloco azul-claro, quase transparente.", "Mundos frios: Europa, Encélado, Marte e Plutão.", "Picareta de pedra"], "enxofre": ["Rocha com pepitas amarelo-limão.", "Mundos de lava e tóxicos: Io e Titã.", "Picareta de pedra"], "titanio": ["Rocha com pepitas prateadas, bem claras.", "Lua, Mercúrio, mundos de gelo e de lava.", "Picareta de ferro: a de pedra não risca"], "ouro": ["Rocha com pepitas douradas que brilham.", "Lua, Mercúrio, desertos e mundos tóxicos.", "Picareta de ferro: a de pedra não risca"], "cristal": ["Pepitas ou pontas roxas que brilham no escuro.", "Mundos de gelo, de lava, tóxicos e exóticos.", "Picareta de pedra"], "couro": ["Cai de criaturas com pele.", "Mundos vivos, das criaturas maiores.", "Uma arma"], "quitina": ["Cai de rastejantes e serpentes com carapaça.", "Mundos vivos.", "Uma arma"], "reliquia": ["Monte de terra com pontas de metal antigo.", "Qualquer mundo com chão. O radar de solo mostra.", "Pá"], "celula": ["Balas para pistola e rifle.", "Fabrique com cobre e enxofre, ou com cristal.", "Aba Fabricar"]};
export const uses = id => [...REC.filter(r => r.need[id]).map(r => IT[r.id].n), ...Object.entries(UPS).filter(([, u]) => u.cost.some(c => c[id])).map(([, u]) => u.n + ' da nave')].filter((x, i, a) => a.indexOf(x) === i);
export const TH = ['ferro', 'cobre', 'silicio', 'gelo', 'enxofre', 'titanio', 'ouro', 'cristal', 'reliquia', 'pedra', 'madeira', 'fibra']; // ordem das fotos em assets/guia.webp
export class Bag {
  constructor(n) { this.s = Array(n).fill(null); }
  count(id) { return this.s.reduce((a, q) => a + (q?.id === id ? q.n : 0), 0); }
  add(id, n = 1) { const st = ['mat', 'uso'].includes(IT[id].t) ? STACK : 1; for (const q of this.s) if (n && q?.id === id && q.n < st) { const k = Math.min(n, st - q.n); q.n += k; n -= k; } while (n > 0) { const mat = IT[id].t === 'mat'; let i = mat ? this.s.findIndex((q, j) => !q && (j >= HOT || this.s.length !== BAG)) : -1; if (i < 0) i = this.s.findIndex(q => !q); if (i < 0) break; const k = Math.min(n, st); this.s[i] = { id, n: k }; n -= k; } return n; } // devolve o que não coube
  take(id, n) { for (let i = this.s.length - 1; i >= 0 && n > 0; i--) { const q = this.s[i]; if (q?.id !== id) continue; const k = Math.min(n, q.n); q.n -= k; n -= k; if (!q.n) this.s[i] = null; } return n; }
  resize(n) { while (this.s.length < n) this.s.push(null); }
}

// ─── conquistas ──────────────────────────────────────────────────────
const vals = o => Object.values(o || {}), num = o => vals(o).length;
export const ACH = [
  { g: 'Céu profundo', id: 'bn', n: 'Buracos negros encontrados', t: 12, f: g => vals(g.disc.star).filter(s => s.c === 'BH').length, h: 'Mapa, filtro "Buracos negros". Chegue lá e escaneie com E.' },
  { g: 'Céu profundo', id: 'ns', n: 'Pulsares encontrados', t: 5, f: g => vals(g.disc.star).filter(s => s.c === 'NS').length, h: 'Mapa, filtro "Pulsares".' },
  { g: 'Céu profundo', id: 'neb', n: 'Nebulosas escaneadas', t: 5, f: g => num(g.disc.neb), h: 'Salte para dentro de uma nebulosa e aponte para ela.' },
  { g: 'Céu profundo', id: 'est', n: 'Estrelas escaneadas', t: 25, f: g => vals(g.disc.star).length, h: 'Em voo, aponte para a estrela do sistema e segure E.' },
  { g: 'Céu profundo', id: 'cls', n: 'Tipos de estrela', t: 13, f: g => new Set(vals(g.disc.star).map(s => s.c)).size, h: 'Das anãs vermelhas às supergigantes.' },
  { g: 'Céu profundo', id: 'sis', n: 'Sistemas visitados', t: 30, f: g => num(g.disc.sys), h: 'Cada salto conta.' },
  { g: 'Mundos', id: 'pla', n: 'Mundos escaneados', t: 50, f: g => num(g.disc.pla), h: 'Aponte para um planeta ou lua e segure E.' },
  { g: 'Mundos', id: 'sol', n: 'Mundos do Sistema Solar', t: 20, f: g => vals(g.disc.pla).filter(p => p.s === 'Sol').length, h: 'Planetas e luas da nossa estrela.' },
  { g: 'Mundos', id: 'kin', n: 'Tipos de mundo', t: 10, f: g => new Set(vals(g.disc.pla).map(p => p.k)).size, h: 'Rochoso, desértico, vivo, oceânico, gelo, lava, tóxico, exótico e gigantes.' },
  { g: 'Mundos', id: 'vid', n: 'Mundos com vida', t: 10, f: g => vals(g.disc.pla).filter(p => ['temperate', 'ocean', 'exotic'].includes(p.k)).length, h: 'Mapa, filtro "Com vida".' },
  { g: 'Mundos', id: 'mon', n: 'Monólitos ouvidos', t: 6, f: g => Object.keys(g.disc.loc || {}).filter(k => k[0] === 'm').length, h: 'Siga o objetivo da jornada.' },
  { g: 'Vida', id: 'bic', n: 'Criaturas catalogadas', t: 30, f: g => vals(g.disc.bio).filter(b => b.a).length, h: 'A pé, segure E mirando no animal.' },
  { g: 'Vida', id: 'flo', n: 'Plantas e cristais catalogados', t: 40, f: g => vals(g.disc.bio).filter(b => !b.a).length, h: 'A pé, segure E mirando na planta.' },
  { g: 'Vida', id: 'cac', n: 'Predadores vencidos', t: 10, f: g => g.stat.pred || 0, h: 'Leve uma arma.' },
  { g: 'Oficina', id: 'mat', n: 'Materiais diferentes', t: 15, f: g => num(g.stat.mats), h: 'Cada tipo de mundo tem os seus.' },
  { g: 'Oficina', id: 'min', n: 'Rochas e veios quebrados', t: 200, f: g => g.stat.mined || 0, h: 'Picareta na mão, segure o clique.' },
  { g: 'Oficina', id: 'rel', n: 'Montes desenterrados', t: 15, f: g => g.stat.dug || 0, h: 'Pá na mão. O radar de solo mostra onde.' },
  { g: 'Oficina', id: 'fab', n: 'Itens diferentes fabricados', t: 24, f: g => num(g.stat.made), h: 'Mochila (I), aba Fabricar.' },
  { g: 'Oficina', id: 'upg', n: 'Melhorias da nave', t: 18, f: g => vals(g.up).reduce((a, b) => a + b, 0), h: 'Mochila (I), aba Nave.' },
];
const P = (d, s = '') => `<path d="${d}" ${s}/>`;
const ICON = {
  rock: P('M5 20 3 13l5-7 8-2 5 7-2 9z') + P('M8 6l3 7 8-2M11 13l-6 7', 'class="l"'), ore: P('M5 20 3 13l5-7 8-2 5 7-2 9z', 'class="k"') + P('M6 9l5-3 3 4-4 4zM13 13l4-3 2 4-4 4zM6 15l4 0 1 4-4 0z', 'class="c"'), leaf: P('M4 21C4 10 10 4 21 3c0 11-6 17-14 16z') + P('M4 21 15 9', 'class="l"'), log: P('M3 9h15a3 5 0 0 1 0 9H3a3 5 0 0 0 0-9z') + P('M18 9a3 4.5 0 0 0 0 9', 'class="l"'), drop: P('M12 2c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13z'), gem: P('M12 2 19 9l-7 13L5 9z') + P('M5 9h14M12 2v20', 'class="l"'), hide: P('M5 4l4 2h6l4-2 2 5-3 3 1 8-5-2h-4l-5 2 1-8-3-3z'), shell: P('M3 17C3 8 8 4 12 4s9 4 9 13z') + P('M12 4v13M7 6l2 11M17 6l-2 11', 'class="l"'), relic: P('M8 2h8v20H8z') + P('M11 6h2v3h-2zM11 12h2v6h-2z', 'class="l"'),
  pick: P('M3 8C8 2 16 2 21 8c-5-2-7-2-7.5-1.5L13.5 22h-3l0-15.5C10 6 8 6 3 8z'), shovel: P('M10.5 2h3v11h3v4c0 3-3 5-4.5 5s-4.5-2-4.5-5v-4h3z'), blade: P('M20 2 8 14l2 2L21 6zM7 14l3 3-5 5-3-3z'), spear: P('M21 3l-7 2 1.5 1.5L3 19l2 2L17.5 8.5 19 10z'), gun: P('M3 6h18v5h-9l-1 3H9l-1.5 6H3l2-9H3z'), rifle: P('M1 9h7l1-2h7l1 2h6v3h-9l-1 3h-3l-1 4H6l1-6H1z'), cell: P('M7 5h2V3h6v2h2v17H7z') + P('M13 8l-3 6h4l-3 5', 'class="l"'),
  cap: P('M8 3h8a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z') + P('M5 12h14', 'class="l"'), med: P('M3 6h18v14H3z') + P('M12 9v8M8 13h8', 'class="l"'), heat: P('M5 4h14v17H5z') + P('M9 8c3 2-3 4 0 8M14 8c3 2-3 4 0 8', 'class="l"'), mask: P('M5 5h14v8l-4 7H9l-4-7z') + P('M9 14h6M9 11h6', 'class="l"'), tank: P('M7 7a4 4 0 0 1 10 0v14H7zM10.5 1h3v3h-3z'), vest: P('M5 3h4l3 3 3-3h4v6l-2 3v9H7v-9L5 9z'), helm: P('M4 14a8 9 0 0 1 16 0v5H4z') + P('M7 12h10v4H7z', 'class="l"'), therm: P('M10 3h4v10a5 5 0 1 1-4 0z') + P('M12 8v9', 'class="l"'),
};
export const icon = id => `<svg viewBox="0 0 24 24" style="--c:${IT[id].c}">${ICON[IT[id].i]}</svg>`;
