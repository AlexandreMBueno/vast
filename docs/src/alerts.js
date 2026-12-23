// Avisos da nave e do traje: o que está acontecendo, por que importa e o que fazer agora. [X] vira tecla na tela.
const nf = v => Math.round(v).toLocaleString('pt-BR');
// c: cabine (medidas), g: jogo. Devolve [nome, gravidade 1 a 3, motivo, o que fazer]
export function shipAlarms(g, c, ps) {
  const A = [], s = c.sw, w = (x, n, t, y = '', a = '') => { if (x) A.push([t, n, y, a]); }, fl = g.mode === 'fly' && !g.jump, b = g.nb, hz = g.t - (g.hzT ?? -9) < .4 ? g.hz : null, boost = g.keys.ShiftLeft && !g.auto;
  w(hz === 'estrela', 3, 'Calor crítico', 'Você está colado na estrela.', 'Vire a nave e saia da área imediatamente');
  w(hz === 'gas', 3, 'Pressão esmagadora', 'Este planeta não tem chão: quanto mais fundo, mais o ar aperta.', 'Puxe o nariz para cima e suba agora');
  w(c.prox, 3, 'Solo próximo', `Nesse ritmo você bate em ${Math.max(1, Math.round(g.alt / Math.max(1, -c.vs)))} s.`, 'Segure [S] para frear e puxe o nariz para cima');
  c.hot = c.hull > (c.hot ? 330 : 420) && fl; const at = c.drag > 150; if (c.hull > 700) c.cut = true; else if (c.hull < 420) c.cut = false;
  w(c.hot && !hz, at ? 3 : 2, 'Casco superaquecido', at ? `Você está rápido demais dentro do ar: ${nf(c.hull)} °C de atrito.${c.cut ? ' O impulso se desligou para proteger a nave.' : ''}` : c.ext > 1 ? 'O ar deste mundo já é um forno.' : 'A estrela está perto demais.', at ? (boost ? 'Solte o [Shift] e segure [S] até esfriar' : 'Segure [S] para reduzir, ou suba para o ar mais fino') : c.ext > 1 ? 'Suba para esfriar, ou pouse: parada, a nave aguenta' : 'Vire a nave e afaste-se da estrela');
  w(c.press < 80, 3, 'Pressão da cabine baixa', s.press ? 'A cabine ainda está enchendo de ar.' : 'A pressurização está desligada e o ar está vazando.', s.press ? 'Aguarde alguns segundos' : 'Aperte [K] para ligar a pressão da cabine');
  w(c.o2 < 18, 2, 'Oxigênio baixo', 'O fluxo de oxigênio da cabine está desligado.', 'Aperte [K] para religar'); w(c.co2 > 1, 2, 'Gás carbônico alto', 'Sem o filtro, o ar que você solta se acumula.', 'Aperte [K] para religar o filtro');
  w(c.temp < 8, 2, 'Cabine fria demais', 'O aquecimento está desligado.', 'Aperte [K] para religar'); w(c.temp > 35, 2, 'Cabine quente demais', 'O controle de temperatura está desligado.', 'Aperte [K] para religar');
  w(c.react > 1 && fl, 2, 'Reator acima do limite', 'Motor e impulso no máximo pedem energia demais.', 'Solte o [Shift] até o reator descansar');
  w(c.hull > 180 && !c.hot, 1, 'Casco aquecendo', 'O ar está ficando denso para essa velocidade.', 'Reduza um pouco'); w(ps > 1000, 1, 'Pressão externa extrema', 'Não fique muito tempo aqui.', 'Suba quando puder'); w(!s.press && c.press >= 80, 1, 'Pressurização desligada', 'A cabine vai perder ar.', 'Aperte [K] para religar');
  return A.sort((a, b) => b[1] - a[1]);
}
// a pé: s = sobrevivência, C = temperatura em °C
export function suitAlarm(s, g, C) {
  const has = (k, t) => { const i = s.bag.s.findIndex(q => q?.id === k); return i < 0 ? null : i < 6 ? `Aperte [${i + 1}] e clique para usar ${t}` : `Você tem ${t}: abra [I] e dê dois cliques`; }, ship = g.shipD < 25 ? 'Entre na nave com [F]' : 'Volte para a nave, ou chame com [C]';
  if (s.o2 < 25) return ['Oxigênio baixo', s.o2 <= 0 ? 3 : 2, s.o2 <= 0 ? 'Acabou. Sua saúde está caindo.' : 'O tanque está no fim. Perto da nave ele enche sozinho.', has('capsula', 'a cápsula de oxigênio') || ship];
  if (s.th < 25) return [C < 0 ? 'Traje congelando' : 'Traje superaquecendo', s.th <= 0 ? 3 : 2, `${nf(C)} °C lá fora: mais do que o seu traje aguenta.`, has('bolsa', 'a bolsa térmica') || ship + '. Um forro térmico resolve de vez'];
  if (s.hp < 30) return ['Saúde crítica', 2, 'Alguns segundos sem levar dano e ela volta a subir.', has('medkit', 'o kit médico') || 'Afaste-se do perigo e espere']; return null;
}
