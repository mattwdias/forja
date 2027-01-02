import { toMissions } from '../core/missions';

/** Dicas de cada tela: aparecem na primeira visita e no botão "?" do topo. */
const TIPS: Record<string, string[]> = {
  dashboard: [
    'O anel mostra o seu nível e quanto falta para o próximo. Ao lado, o XP do dia e a barra do checklist, um tracinho por item.',
    'O chip "Próximo" marca o próximo item do checklist sem sair daqui. Sequência, vício, egos e diário ficam à direita e levam para cada tela.',
    'Bateu a vontade de fazer besteira? O botão Fluir está sempre à mão.',
  ],
  checklist: [
    'Cada item marcado vale +5 XP. Completar todos os itens do dia dá mais +10 de combo.',
    'Dia que fecha incompleto tira 15 XP, mas não apaga a sequência: ela só cai no segundo dia seguido. Aí um escudo segura; sem escudo, ela zera e saem mais 20.',
    'Você ganha 1 escudo a cada 7 dias completos e guarda no máximo 2.',
    'Hábitos "X por semana" não vencem num dia específico: aparecem em Na semana.',
  ],
  diary: [
    'Escrever no dia vale +10 XP. Dia sem diário tira 5 (dá para desligar no Perfil se você escreve no papel).',
    'Dá para escrever até 3 dias para trás, mas aí não pontua.',
    'O Marco do dia vira sua "história": conquistas que você quer lembrar.',
  ],
  quests: [
    'Quest é desafio que tira da zona de conforto. O XP depende da dificuldade: 10, 20, 40 ou 100.',
    'Quebre em passos, um por linha. Abandonar uma quest tira 10 XP.',
    'Quests que repetem voltam sozinhas depois de concluídas.',
  ],
  vices: [
    'O contador sobe sozinho, até os segundos. Você só mexe nele quando registra uma recaída, e o recorde fica guardado.',
    'Registrar recaída pede o que puxou e que você segure o botão até a barra encher. Errou? Dá para desfazer por 10 segundos.',
    '"O que te derruba" junta os gatilhos e o relógio mostra a que horas você cai. Escreva o seu plano pra essa hora.',
    '"Estou com vontade agora" abre o Fluir ligado a este vício: cada vontade vencida conta aqui.',
  ],
  routine: [
    'Monte a semana em blocos de tempo. Toque num bloco para editar.',
    'A linha colorida marca a hora atual.',
  ],
  challenges: [
    'Um desafio por vez, com começo e fim. Cada dia com todas as regras cumpridas vale +10 XP.',
    'Ao completar o número de dias, você ganha +60 XP e uma medalha.',
  ],
  workouts: [
    'Monte fichas com séries, repetições, carga e RIR. Comece o treino pela ficha e marque cada série.',
    'Cada treino finalizado vale +15 XP. A aba Evolução mostra a carga subindo ao longo do tempo.',
  ],
  finance: [
    'Lance receitas e despesas. Contas que se repetem entram sozinhas.',
    'Caixinhas são metas de poupança: guarde aos poucos e acompanhe quanto falta.',
  ],
  calendar: [
    'Cada quadrado mostra a intensidade do dia pelo XP ganho. O pontinho mostra quem venceu: seu lado forte ou o fraco.',
    'Toque num dia para ver tudo que aconteceu nele.',
  ],
  egos: [
    'Cada coisa boa que você faz hoje é um voto para o seu lado forte. Só recaídas votam no lado fraco: atrasar uma tarefa não conta.',
    'No fim do dia, registre quem dominou: vale +10 XP.',
    'Dê nomes e escreva a ficha de cada lado: conhecer o inimigo ajuda.',
  ],
  profile: [
    'Aqui você muda cor, fotos, sons, fuso e exporta seus dados.',
    'No nível 30 dá para fazer prestígio: volta ao nível 1 com uma estrela.',
  ],
  identity: [
    'Quem você quer ser é o critério de tudo: quando uma meta não combina com isto, é a meta que muda.',
    'Uma frase basta. Em valores, escreva o que você sustenta e o que rejeita, um por linha.',
    'Embaixo, como você tem estado: as respostas da revisão da semana e as emoções que você marca no Diário.',
  ],
  goals: [
    'O sistema funciona em cadeia: sua identidade e seus valores orientam as metas, cada meta ganha um plano de ação, e as ações viram blocos na rotina ou hábitos.',
    'Escolha no máximo 3 metas prioritárias por semana. No fim da semana, revise: como você está, o que avançou, o que travou e se isso ainda é o que você quer (+20 XP).',
    'Cada ação concluída vale +10 XP e alcançar a meta vale +50.',
  ],
  'vision-board': [
    'O vision board ilustra metas que você já tem. Cada imagem pede uma legenda: o que ela representa para você?',
    'Um quadro por ano. Ligue cada item a uma meta para lembrar o porquê.',
  ],
  videos: [
    'Só os vídeos mais recentes dos canais que você escolheu, sem recomendação e sem rolagem infinita.',
    'Vídeo aberto some do feed. Use a estrela para guardar nos favoritos.',
    'Em Favoritos, cole o link de qualquer vídeo do YouTube: o canal não precisa estar na sua lista.',
    'Em Canais, arraste um canal para mudar de categoria. Os vídeos dele vão junto.',
    'Os vídeos novos chegam sozinhos quando você abre esta tela. Atualizar busca na hora.',
    'Shorts é um baralho finito: o tempo só conta enquanto toca e, quando acaba, a aba bloqueia por um tempo.',
  ],
  notes: [
    'Notas são textos livres em Markdown, independentes do diário. Use pastas e tags para organizar.',
    'Escreva [[Título de outra nota]] para ligar notas entre si, e use "Ligar a…" para conectar a nota a uma meta, hábito, bloco da rotina, quest ou vício.',
    'O Mapa mostra como suas notas se conectam com o resto do sistema.',
  ],
  personas: [
    'Uma persona é um assistente com um papel seu: professor, personal trainer, mentor técnico… Ela segue o prompt que você escreve e usa as notas ligadas como base de conhecimento.',
    'Ligue uma pasta ou uma tag em vez de nota por nota: nota nova que entrar nela já vale para a persona.',
    'Notas com a tag <b>privada</b> nunca vão para a IA, nem ligadas a uma persona.',
    'As personas não veem nem mexem nos dados do app. Para lembretes, hábitos e metas, converse com o Sigo.',
    'Para conversar, toque em Conversar aqui ou no botão à esquerda da barra Fale com o Sigo, no Início.',
  ],
};
/** As mesmas dicas para quem usa sem gamificação, só nas telas em que mudam. */
const PLAIN_TIPS: Record<string, string[]> = {
  dashboard: [
    'O anel e a barra mostram quanto do checklist de hoje já foi, um tracinho por item.',
    TIPS['dashboard'][1], TIPS['dashboard'][2],
  ],
  checklist: [
    'Marque cada item quando fizer. Completar todos os itens do dia aumenta a sequência.',
    'Um dia ruim não apaga a sequência: ela só volta a zero com dois dias incompletos seguidos, e o recorde fica guardado.',
    TIPS['checklist'][3],
  ],
  diary: [
    'Escreva no fim do dia. Esqueceu? Dá para voltar até 3 dias.',
    TIPS['diary'][2],
  ],
  quests: [
    'Missão é um desafio que tira da zona de conforto. Escolha a dificuldade e, se quiser, um prazo.',
    'Quebre em passos, um por linha.',
    'Missões que repetem voltam sozinhas depois de concluídas.',
  ],
  challenges: [
    'Um desafio por vez, com começo e fim. O dia só conta com todas as regras cumpridas.',
    'Ao completar o número de dias, o desafio fica guardado nos concluídos.',
  ],
  workouts: [
    TIPS['workouts'][0],
    'A aba Evolução mostra a carga subindo ao longo do tempo.',
  ],
  calendar: [
    'Cada quadrado mostra a intensidade do dia pelo que você fez. O pontinho mostra quem venceu: seu lado forte ou o fraco.',
    TIPS['calendar'][1],
  ],
  egos: [
    TIPS['egos'][0],
    'No fim do dia, registre quem dominou.',
    TIPS['egos'][2],
  ],
  profile: [
    TIPS['profile'][0],
    'Em Módulos você escolhe as telas. Ali também liga a Gamificação: XP, nível, medalhas e escudos.',
  ],
  goals: [
    TIPS['goals'][0],
    'Escolha no máximo 3 metas prioritárias por semana. No fim da semana, revise: como você está, o que avançou, o que travou e se isso ainda é o que você quer.',
  ],
  notes: [
    TIPS['notes'][0], toMissions(TIPS['notes'][1]), TIPS['notes'][2],
  ],
};
export const tipsOf = (screen: string, gamified: boolean): string[] => (!gamified && PLAIN_TIPS[screen]) || (TIPS[screen] ?? []);
