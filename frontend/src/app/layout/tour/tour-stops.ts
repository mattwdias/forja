export interface TourStop {
  screen: string; title: string; text: string;
  /** o texto de quem usa sem gamificação, quando muda */
  plain?: string;
  /** módulo que precisa estar ligado, quando não é o da própria tela */
  module?: string;
  /** parte da tela a destacar; sem ela, o destaque é o botão que abre a tela */
  target?: string;
}

/** As paradas, na ordem de uso: do porquê ao dia a dia (a mesma da barra lateral, em model/navigation.ts). */
export const TOUR_STOPS: TourStop[] = [
  {
    screen: 'dashboard', title: 'Início',
    text: 'Seu painel do dia: XP, checklist, rotina e o que vem a seguir. É por aqui que o dia começa. Na aba Histórico, o mês inteiro: toque num dia para ver tudo o que aconteceu nele.',
    plain: 'Seu painel do dia: checklist, rotina e o que vem a seguir. É por aqui que o dia começa. Na aba Histórico, o mês inteiro: toque num dia para ver tudo o que aconteceu nele.',
  },
  {
    screen: 'dashboard', title: 'Assistente', module: 'assistant', target: '#askf',
    text: 'Não é uma tela: é a barra Fale com o Sigo, aqui no Início. Mande uma mensagem e a conversa abre ali mesmo, embaixo do cabeçalho (o botão de chat ao lado do mic também abre). Pergunte sobre seus dados, marque hábitos e crie lembretes. O Modo voz é para usar andando, só falando.',
  },
  {
    screen: 'identity', title: 'Identidade',
    text: 'Tudo começa aqui: quem você quer ser, o que você sustenta e o que rejeita. É o critério das suas metas. Aqui também dá para ver como você tem estado, semana a semana.',
  },
  {
    screen: 'goals', title: 'Metas',
    text: 'O que você quer, a partir de quem você é. Cada meta tem um plano de ação: o que fazer, como e quando. Toda semana, até 3 prioridades e uma revisão: como você está e se isso ainda é o que você quer.',
  },
  {
    screen: 'vision-board', title: 'Vision board',
    text: 'Suas metas em imagens e frases: a vida que você quer viver. Cada item fica ligado a uma meta, para lembrar o porquê.',
  },
  {
    screen: 'routine', title: 'Rotina',
    text: 'As ações das metas viram blocos do dia. É aqui que o plano vira agenda.',
  },
  {
    screen: 'checklist', title: 'Hábitos',
    text: 'Os hábitos de cada dia. Cada um marcado dá XP; completar o dia dá combo e aumenta a sequência.',
    plain: 'Os hábitos de cada dia. Completar o dia aumenta a sequência, e um dia ruim não a apaga.',
  },
  {
    screen: 'vices', title: 'Vícios e Egos',
    text: 'Vícios também são hábitos, só que os que você quer largar: conte os dias limpo e, se recair, registre e revise em até 24h. Na aba Egos, seu lado forte contra o fraco: no fim do dia você vê quem ganhou. Bateu a vontade? O botão Fluir, sempre à mão, leva essa energia para outro lugar, em 4 passos.',
  },
  {
    screen: 'diary', title: 'Diário',
    text: 'No fim do dia, escreva o que viveu, a gratidão e as emoções. Escreve no papel? Escanear página transcreve a foto. Dia sem diário tira XP.',
    plain: 'No fim do dia, escreva o que viveu, a gratidão e as emoções. Escreve no papel? Escanear página transcreve a foto.',
  },
  {
    screen: 'notes', title: 'Notas',
    text: 'Notas livres em Markdown, ligadas a metas e hábitos. [[Título]] conecta uma nota a outra, e o mapa mostra tudo. O botão de tela cheia deixa ler e escrever sem distração, e Escanear transforma a foto de uma página de caderno numa nota.',
  },
  {
    screen: 'challenges', title: 'Desafios',
    text: 'Desafios de 30 dias com regras fixas, para dar um empurrão. Na aba Quests, missões com etapas e dificuldade; sem ideia, Gerar quest sugere uma.',
    plain: 'Desafios de 30 dias com regras fixas, para dar um empurrão. Na aba Missões, desafios menores com etapas e dificuldade; sem ideia, Gerar missão sugere uma.',
  },
  {
    screen: 'workouts', title: 'Treinos',
    text: 'Suas fichas de treino e as sessões feitas, com carga e volume.',
  },
  {
    screen: 'finance', title: 'Finanças',
    text: 'Entradas, saídas, contas recorrentes e caixinhas para juntar dinheiro. Em Lançar extrato, mande o print do app do banco: a IA lança tudo.',
  },
  {
    screen: 'videos', title: 'Conteúdos',
    text: 'Só os canais que você escolheu, sem algoritmo. Os Shorts têm tempo limite por sessão.',
  },
  {
    screen: 'profile', title: 'Perfil', target: '#modulesCard',
    text: 'Aparência, sons, fuso, acesso por API e os módulos: ligue só o que fizer sentido e o app se ajusta.',
    plain: 'Aparência, sons, fuso, acesso por API e os módulos: ligue só o que fizer sentido e o app se ajusta. Gosta de jogo? Ligue a Gamificação.',
  },
];
