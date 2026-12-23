import { Game } from './game.js';
import { UI } from './ui.js';
for (const k of ['', '_cfg']) { const o = localStorage['vastidao' + k]; if (o) { localStorage['vast' + k] ??= o; delete localStorage['vastidao' + k]; } } // jornadas salvas com o nome antigo
const $ = q => document.querySelector(q), fail = m => { $('#load').style.display = ''; $('#load').style.opacity = 1; $('#load p').textContent = m; };
(async () => {
  let g; try { g = new Game($('#gl')); } catch (e) { return fail('Seu navegador não conseguiu iniciar o WebGL2. Ative a aceleração de hardware e recarregue.'); }
  window.G = g; await document.fonts.load('600 20px "Encode Sans Expanded"').catch(() => { });
  try { await g.load((p, t) => { $('#load .bar i').style.width = p * 100 + '%'; $('#load p').textContent = t; }); } catch (e) { console.error(e); return fail('Falha ao carregar: ' + e.message + '. Abra pelo servidor local (npm start), não direto pelo arquivo.'); }
  const ui = window.U = new UI(g); ui.menu(); let last = performance.now(); setTimeout(() => { $('#load').style.opacity = 0; $('#load').style.pointerEvents = 'none'; setTimeout(() => $('#load').style.display = 'none', 1500); }, 600);
  const loop = now => { requestAnimationFrame(loop); const ms = now - last; last = now; g.tick(ms / 1000); ui.update(); if (document.visibilityState === 'visible') g.autoScale(ms); }; requestAnimationFrame(loop);
})();
