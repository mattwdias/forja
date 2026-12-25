/** Dicas de cada tela: aparecem na primeira visita e no botão "?" do topo. */
export const TIPS: Record<string, string[]> = {
  dashboard: [
    'O anel mostra o seu nível e quanto falta para o próximo. Ao lado, o XP do dia e a barra do checklist, um tracinho por item.',
    'O chip "Próximo" marca o próximo item do checklist sem sair daqui. Sequência, vício, egos e diário ficam à direita e levam para cada tela.',
    'Bateu a vontade de fazer besteira? O botão Canalizar está sempre à mão.',
  ],
  checklist: [
    'Cada item marcado vale +5 XP. Completar todos os itens do dia dá mais +10 de combo.',
    'Dia que fecha incompleto tira 15 XP. Se você tiver escudo, ele protege a sequência; sem escudo, a sequência zera e saem mais 20.',
    'Você ganha 1 escudo a cada 7 dias seguidos e guarda no máximo 2.',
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
    '"Estou com vontade agora" abre a canalização ligada a este vício: cada vontade vencida conta aqui.',
  ],
  routine: [
    'Monte a semana em blocos de tempo. Toque num bloco para editar.',
    'A linha colorida marca a hora atual.',
  ],
  challenges: [
    'Um desafio por vez, com começo e fim. Cada dia com todas as regras cumpridas vale +10 XP.',
    'Ao completar o número de dias, você ganha +60 XP e uma medalha.',
  ],
  channelings: [
    'Quando o impulso bater, respire primeiro: a vontade costuma baixar em poucos minutos.',
    'Depois escolha para onde a energia vai e faça. A primeira canalização do dia vale +20 XP.',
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
    'Cada coisa boa que você faz hoje é um voto para o seu lado forte. Recaídas e tarefas atrasadas votam no lado fraco.',
    'No fim do dia, registre quem dominou: vale +10 XP.',
    'Dê nomes e escreva a ficha de cada lado: conhecer o inimigo ajuda.',
  ],
  profile: [
    'Aqui você muda cor, fotos, sons, fuso e exporta seus dados.',
    'No nível 30 dá para fazer prestígio: volta ao nível 1 com uma estrela.',
  ],
  goals: [
    'O sistema funciona em cadeia: a identidade orienta as metas, cada meta ganha um plano de ação, e as ações viram blocos na rotina ou hábitos no checklist.',
    'Escolha no máximo 3 metas prioritárias por semana. No fim da semana, revise: o que avançou, o que travou, o que ajustar (+20 XP).',
    'Cada ação concluída vale +10 XP e alcançar a meta vale +50.',
  ],
  'vision-board': [
    'O vision board ilustra metas que você já tem. Cada imagem pede uma legenda: o que ela representa para você?',
    'Um quadro por ano. Ligue cada item a uma meta para lembrar o porquê.',
  ],
  videos: [
    'Só os vídeos mais recentes dos canais que você escolheu, sem recomendação e sem rolagem infinita.',
    'Vídeo aberto some do feed. Use a estrela para guardar nos favoritos.',
    'Atualizar busca os feeds do YouTube a partir do seu computador, sem chave de API.',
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
    'Para conversar, toque em Conversar aqui ou escolha a persona no começo de uma conversa nova, no Assistente.',
  ],
};
