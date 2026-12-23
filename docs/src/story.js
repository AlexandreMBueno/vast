// A história: uma trilha de monólitos, da Lua ao centro da galáxia.
export const STORY = [
  { obj: 'Lance o foguete em Alcântara', hint: 'Segure ESPAÇO para autorizar a ignição.' },
  { obj: 'Siga o sinal na Lua', hint: 'Mire no marcador da Lua e aperte T para selecionar. Depois G para o piloto automático.', star: 'x:sol', body: b => b.key === 'moon', site: { lat: .69, lon: 23.43 },
    title: 'MAR DA TRANQUILIDADE', text: ['Vocês demoraram.', 'Vimos a sua estrela quando nela só havia algas. Deixamos isto aqui, do lado que vocês sempre veem.', 'Quem chega até a Lua aprendeu a sair de casa. Quem lê isto quer ir mais longe.', 'Procure a lua de gelo do gigante. Embaixo dela há um mar.'], gain: { range: 10, txt: 'MOTOR DE DOBRA: alcance de 10 anos-luz' } },
  { obj: 'Encontre o monólito em Europa', hint: 'Europa orbita Júpiter. A luz leva mais de meia hora da Terra até lá.', star: 'x:sol', body: b => b.key === 'europa', site: { lat: 12, lon: 40 },
    title: 'EUROPA', text: ['Há vida sob os seus pés, no escuro, a vinte quilômetros de profundidade.', 'Ela nunca viu uma estrela. Acha que o gelo é o fim do universo.', 'Vocês também achavam isso do céu.', 'A estrela vizinha tem um mundo com amanhecer. Abra o mapa. Salte.'], gain: { range: 60, txt: 'MOTOR DE DOBRA: alcance de 60 anos-luz' } },
  { obj: 'Salte para Alfa Centauri e pouse em Nova Aurora', hint: 'Abra o mapa com M, escolha Alfa Centauri A e aperte J para saltar.', star: 'alfa', body: b => b.name === 'Nova Aurora', site: { lat: 18, lon: -60, land: 1 },
    title: 'NOVA AURORA', text: ['Quatro anos-luz. É o quintal da sua casa.', 'Olhe para trás: o Sol daqui é só mais um ponto na constelação de Cassiopeia.', 'Todos os reis, todas as guerras, todas as cartas de amor cabem naquele ponto.', 'Sete mundos dançam em volta de uma brasa. Vá vê-los.'], gain: { range: 1500, txt: 'MOTOR DE DOBRA: alcance de 1.500 anos-luz' } },
  { obj: 'Visite TRAPPIST-1 e pouse no quarto mundo', hint: 'TRAPPIST-1 está a 41 anos-luz do Sol. O quarto mundo é o "e".', star: 'x:trappist', body: b => b.name === 'TRAPPIST-1 e', site: { lat: -8, lon: 95, land: 1 },
    title: 'O QUARTO MUNDO', text: ['Esta estrela vai brilhar por doze trilhões de anos. A sua já gastou metade do tempo dela.', 'Quando o último sol amarelo se apagar, ainda haverá manhã aqui.', 'Nós não somos deste lugar. Também só estávamos de passagem.', 'Há um berço onde os sóis nascem às centenas. Na espada do caçador.'], gain: { range: 7500, txt: 'MOTOR DE DOBRA: alcance de 7.500 anos-luz' } },
  { obj: 'Entre na Nebulosa de Órion e pouse em Berço', hint: 'Procure Theta-1 Orionis C na lista de lugares do mapa.', star: 'x:orion', body: b => b.name === 'Berço', site: { lat: 25, lon: 10, land: 1 },
    title: 'BERÇO', text: ['Tudo o que você toca foi feito num lugar como este.', 'O ferro do seu sangue. O cálcio dos seus ossos. O ouro dos seus anéis.', 'Você não está visitando as estrelas. Está voltando.', 'Agora veja como elas terminam. Siga o farol que os seus antepassados viram acender em 1054.'], gain: { range: 45000, txt: 'MOTOR DE DOBRA: alcance de 45.000 anos-luz' } },
  { obj: 'Encontre o monólito junto ao Pulsar do Caranguejo', hint: 'O planeta mais distante do pulsar guarda o sinal.', star: 'x:crab', body: (b, all) => b === all.filter(q => q.solid && !q.moon).at(-1), site: { lat: 30, lon: 140, land: 1 },
    title: 'O FAROL', text: ['Aqui houve uma estrela. Aqui houve mundos. Chegamos tarde demais para eles.', 'Foi por isso que começamos a deixar pedras. Para que alguém soubesse que não estava só.', 'O universo é quase todo escuro, quase todo vazio, quase todo silêncio.', 'O quase é você. Venha ao centro. Não pare na borda.'], gain: { txt: 'COORDENADAS: SAGITÁRIO A*' } },
  { obj: 'Vá ao centro da galáxia e atravesse o horizonte', hint: 'Sagitário A* está na lista de lugares do mapa. Voe para dentro do buraco negro.', star: 'x:sgra', horizon: true },
  { obj: 'Exploração livre: a galáxia inteira é sua', hint: 'Bilhões de estrelas. Cada uma pode ser visitada.' },
];
export const FINALE = ['Não há dor. Não há som. Só o tempo, parando.', 'Você viu onde os sóis nascem e onde eles morrem.', 'Falta ver a casa inteira.'];
export const FINALE2 = ['Isto é tudo. A Via Láctea, vista de fora.', 'Trezentos bilhões de sóis. Um deles é o seu.', 'A luz que sai da Terra agora só chega aqui daqui a sessenta mil anos.', 'A que chega neste instante mostra gente pintando animais em cavernas, à luz do fogo, olhando para cima.', 'Eles também queriam saber.', 'Boa viagem.'];
export const FIRSTS = {
  c: ['Você passou da velocidade da luz', 'Nada no universo conhecido faz isso. As estrelas à frente ficam azuis; as de trás, vermelhas.'],
  space: ['100 km: a linha de Kármán', 'Daqui para cima não há ar para levar o som. Escute.'],
  life: ['Assinatura biológica detectada', 'Este mundo está vivo. Pouse, saia da nave com F e segure E para catalogar o que encontrar.'],
  voyager: ['Voyager 1', 'Lançada em 1977. Leva um disco de ouro com o som da chuva, o canto das baleias e um "olá" em 55 línguas.'],
};
