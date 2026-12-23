# VAST

![VAST](docs/cover.jpg)

**▶ Jogar: https://alexandrembueno.github.io/vast/**

Um jogo de exploração espacial em escala real, no navegador.

Você decola de Alcântara num foguete, solta a nave Andorinha em órbita e segue um sinal: da Lua a Europa, de Alfa Centauri a TRAPPIST-1, da Nebulosa de Órion ao buraco negro no centro da galáxia. Depois disso, o mapa inteiro é seu.

## Rodar no seu computador

Precisa de [Node.js](https://nodejs.org) 18 ou mais novo e de um navegador com WebGL 2. Não há nada para instalar.

```bash
npm start
```

Abra <http://localhost:8000>. Para usar outra porta: `PORT=3000 npm start`.

## O que é real

- **Tamanhos e distâncias em escala 1:1.** A Lua está a 384 mil km. A luz do Sol leva 8 minutos até a Terra, e o jogo mostra isso.
- **10 mil estrelas do catálogo HYG** nas posições, cores e brilhos verdadeiros. O céu muda conforme você viaja: de Alfa Centauri, o Sol é só mais um ponto em Cassiopeia.
- **Planetas nas órbitas de hoje**, calculadas pela data do seu computador.
- **Relevo medido por sondas** na Lua (LOLA) e em Marte (MOLA). A Terra usa um mapa de relevo real. De perto, o jogo completa o detalhe.
- **Buraco negro** com a luz curvada pela equação de Schwarzschild, raio por raio.
- **No vácuo não há som.** Só o que chega pela estrutura da nave.

O resto da galáxia é procedural: bilhões de estrelas com planetas, luas, clima, plantas e bichos, sempre iguais a cada visita.

O que não é real: o motor de dobra e a velocidade da nave perto de planetas. Sem eles, chegar à estrela mais próxima na velocidade da Voyager 1 levaria mais de 70 mil anos.

## Controles

| Tecla | Ação |
|---|---|
| Mouse | Aponta a nave ou o olhar |
| Segurar o clique | Em voo, olha em volta sem girar a nave |
| W / S | Acelera / freia |
| Shift | Impulso; a pé, correr |
| A / D, Espaço / C | Desliza para os lados, sobe e desce |
| Q / E | Rolagem |
| X | Zera o acelerador |
| T | Seleciona o marcador na mira |
| G | Piloto automático até o alvo |
| J | Salto de dobra até a estrela escolhida |
| M, Tab, B | Mapa da galáxia, sistema atual, diário |
| L | Pouso automático (abaixo de 4 km) |
| F / R | Sai ou entra na nave / chama a nave |
| E (segurar) | Escaneia |
| V | Cabine ou câmera externa |
| N, H, P | Lanterna, esconder a interface, foto |
| Esc | Pausa |

## Se ficar lento

Em **Ajustes**, baixe a qualidade para Média ou Baixa e deixe a resolução automática ligada. Em notebooks com duas placas de vídeo, confira se o navegador está usando a dedicada.

## Por dentro

JavaScript puro com [Three.js](https://threejs.org), sem etapa de build. O site é a pasta `docs/`, publicada pelo GitHub Pages.

| Arquivo | O que faz |
|---|---|
| `docs/src/game.js` | Laço do jogo, voo, lançamento, pouso, caminhada, salto |
| `docs/src/galaxy.js` | Catálogo, gerador de estrelas e sistemas, Sistema Solar |
| `docs/src/terrain-gen.js`, `docs/src/worker.js` | Relevo, gerado em paralelo |
| `docs/src/planet.js` | Planetas, gigantes gasosos, anéis, estrelas, buraco negro |
| `docs/src/sky.js` | Via Láctea vista de qualquer ponto |
| `docs/src/post.js` | Atmosfera, nuvens, bloom, dobra |
| `docs/src/meteors.js` | Estrelas cadentes e cometas |
| `docs/src/life.js` | Plantas e criaturas |
| `docs/src/models.js` | Nave, foguete, base, monólitos |
| `docs/src/audio.js` | Som e música, sintetizados na hora |
| `tools/build_assets.py` | Refaz texturas e dados a partir das fontes originais |

Fontes e licenças em [CREDITOS.md](CREDITOS.md).
