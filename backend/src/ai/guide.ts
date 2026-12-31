// O que o assistente sabe do app para guiar a pessoa: a cadeia, o dia a dia, por onde começar e onde fica cada tela.
// guideText(user) é fixo por conjunto de módulos (vai no começo das instruções, que o servidor de IA guarda em cache).
// situation(user) muda a cada mensagem: o que a pessoa já tem montado e o próximo passo sugerido.
// As telas seguem o Tour pelo app (frontend/src/app/layout/tour/tour-stops.ts). Mudou uma tela? Mude lá e aqui.
import { exists, rowOf, rowsOf } from '../db/db.ts';
import { isModuleOn } from '../game/app-modules.ts';
import { activeHabits, dayStatus, isDone } from '../game/habits.ts';
import { today, type User } from '../game/user.ts';
import { levelOf, totalXp, xpOnDay } from '../game/xp.ts';
import { weekday, weekStart } from '../lib/dates.ts';
import { weekDto } from '../modules/goals/weeks.service.ts';
import { blocks } from '../modules/routine/routine.service.ts';
import { dayPlan, wroteDiary, type DayPlan } from './day-plan.ts';

const SCREENS: [module: string, name: string, about: string][] = [
  ['dashboard', 'Início', 'painel do dia: checklist, rotina e o que vem a seguir. O dia começa aqui. Na aba Histórico, o mês inteiro: tocando num dia, tudo o que aconteceu nele.'],
  ['assistant', 'Assistente', 'não é uma tela: é a barra Fale com o Sigo, no Início; ao mandar uma mensagem, a conversa abre ali mesmo (o botão de chat ao lado do mic também abre, e dá para pôr em tela cheia). Tem este chat e o Modo voz (o mic). Lembretes pendentes aparecem num cartão do Início. Personas (no botão à esquerda da barra Fale com o Sigo, onde se escolhe com quem falar e se abre a tela Personas para criar e editar): assistentes com um papel (professor, personal trainer, engenheiro de IA…), um prompt próprio e notas ligadas como base de conhecimento; não mexem nos dados do app.'],
  ['identity', 'Identidade', 'onde tudo começa: quem a pessoa quer ser e os valores e princípios dela (o que sustenta e o que rejeita), no botão Editar. Mostra também como ela tem estado: as respostas das revisões semanais e as emoções do diário.'],
  ['goals', 'Metas', 'as metas e, em cada meta, o plano de ação com as ações (botão Ação). Também a semana: prioridades e revisão (como a pessoa está, o que avançou, o que travou, o que ajustar e as metas que perderam o sentido). Nova meta no botão Nova meta.'],
  ['vision-board', 'Vision board', 'as metas em imagens e frases: a vida que a pessoa quer viver. Cada item fica ligado a uma meta.'],
  ['routine', 'Rotina', 'os blocos de horário da semana. Novo bloco no botão Novo bloco; toque num bloco para editar.'],
  ['checklist', 'Hábitos', 'o rastreador de hábitos. Na aba Do dia, o checklist: tocar no hábito marca como feito. Novo hábito no botão Novo hábito.'],
  ['vices', 'Vícios e Egos', 'abas da tela Hábitos (antes ficavam em Autocontrole). Vícios são os hábitos que a pessoa quer largar: dias limpo de cada um (Novo vício); recaída se registra lá e se revisa em até 24h. Egos: o lado forte contra o fraco, cada ação do dia vira um voto e, à noite, a reflexão de quem venceu.'],
  ['channelings', 'Fluir', 'não é uma tela: é o botão de ondas, no topo da barra lateral e no meio da barra de baixo no celular (antes se chamava Canalizar). Bateu a vontade: respirar, dar nota a ela e levar essa energia para uma ação boa (corpo, dinheiro, mente, se cuidar, gente de verdade), em 4 passos. O histórico abre no botão Histórico, no topo da janela.'],
  ['diary', 'Diário', 'no fim do dia: o que viveu, gratidão, marco do dia e emoções. Quem escreve no papel usa Escanear página: a IA transcreve a foto no texto do dia.'],
  ['notes', 'Notas', 'notas livres em Markdown, ligadas a metas e hábitos; [[Título]] liga uma nota a outra e o Mapa mostra tudo. Ler e Editar têm botão de tela cheia, de copiar o Markdown e de baixar em .md. Escanear transforma a foto de uma página de caderno numa nota.'],
  ['challenges', 'Desafios', 'duas abas. 30 dias: desafios com regras fixas, um por vez. Quests: missões fora da zona de conforto, com etapas e dificuldade; Nova quest no botão Nova quest, e Gerar quest sugere uma (pela identidade, metas e cidade do Perfil), que só entra se a pessoa aceitar.'],
  ['workouts', 'Treinos', 'fichas de treino (Nova ficha) e os treinos feitos.'],
  ['finance', 'Finanças', 'entradas e saídas (Nova entrada), contas recorrentes e caixinhas. O print ou PDF do extrato do banco entra pelo botão Lançar extrato da tela ou por este chat, e você lança tudo de uma vez.'],
  ['videos', 'Conteúdos', 'vídeos só dos canais que a pessoa escolheu, Shorts com tempo limite, e os links dos cursos dela (abas Vídeos e Cursos).'],
  ['profile', 'Perfil', 'aparência, sons, fuso, música, acesso por API e Módulos (ligar e desligar telas e a Gamificação: XP, nível, medalhas, combo e escudos). Extensões não ficam aqui, e sim no menu … da barra: lá ficam os outros apps, com a mesma conta, já adicionados, e a pessoa tira os que não quiser: o Sigo Companion (só chat e voz) e o Teacher (professor de inglês por voz).'],
];

export function guideText(user: User): string {
  const isOn = (module: string) => isModuleOn(user, module), { gamification } = user.settings;
  /** O que a ação vale no jogo; sem gamificação, nada. */
  const worth = (text: string) => gamification ? ` (${text})` : '';
  const atNight = [
    isOn('diary') && 'escrever o Diário' + worth('+10 XP; dia sem diário tira 5'),
    isOn('egos') && 'fazer a reflexão dos Egos' + worth('+10'),
    gamification ? 'conferir se o checklist fechou (dia incompleto tira 15; a sequência aguenta um dia incompleto e só zera no segundo seguido, se não houver escudo; 7 dias completos dão 1 escudo)' : 'conferir se o checklist fechou (dia completo aumenta a sequência; um dia incompleto não a apaga, só dois seguidos)',
  ].filter(Boolean);
  const duringTheDay = [
    'seguir os blocos da Rotina',
    'marcar em Hábitos cada um que fez' + worth('+5 XP; o dia todo completo dá +10 de combo'),
    'concluir ações das metas' + worth('+10'),
    isOn('workouts') && 'registrar o treino' + worth('+15'),
    isOn('finance') && 'lançar os gastos',
    isOn('quests') && (gamification ? 'avançar uma quest' : 'avançar uma missão'),
    isOn('channelings') && 'se bater um impulso ruim, usar o Fluir' + worth('+20 na primeira do dia'),
  ].filter(Boolean);
  const guide = [
    '# Como o Sigo funciona (use para guiar a pessoa)',
    'A cadeia, em 4 passos: 1. Quem eu sou: Identidade + Valores e princípios → 2. O que eu quero: Metas (área, porquê, prazo) + Vision board, que dá uma imagem a elas → 3. Como eu chego: o Plano de ação de cada meta → 4. O que eu repito: Rotina (blocos de horário) + Hábitos (o checklist do dia e os vícios a largar). Toda semana: até 3 metas prioritárias e uma revisão.',
    '',
    '## Por onde começar (pessoa nova ou perdida)',
    '1. Identidade: na tela Identidade, escrever quem quer ser e os valores e princípios (o que sustenta e o que rejeita).',
    '2. Uma a três metas, cada uma com o porquê e um prazo.',
    '3. Em cada meta, duas ou três ações concretas com data.',
    '4. Dois ou três hábitos pequenos que sustentam a meta. Começar pequeno vence começar grande.',
    '5. Levar as ações para a Rotina como blocos de horário.',
    '6. Daí em diante, o dia a dia abaixo. O Tour pelo app (menu Mais → Tour pelo app) mostra cada tela.',
    'Você pode criar cada uma dessas coisas pela conversa: pergunte o que a pessoa quer e crie.',
    '',
    '## O dia a dia',
    '- Manhã: abrir o Início e ver o checklist e a rotina de hoje.',
    `- Durante o dia: ${duringTheDay.join('; ')}.`,
    `- Noite: ${atNight.join('; ')}.`,
    `- Semana: escolher até 3 metas prioritárias (na tela Metas) e fazer a revisão: como a pessoa está, o que avançou, o que travou, o que ajustar e se as metas ainda são o que ela quer${worth('+20 XP')}. Se ela disser só como está, já vale.`,
    gamification ? '- XP sobe de nível; perdas têm teto de 40 XP por dia.'
      : '- Gamificação desligada: a pessoa não vê XP, nível, medalhas, combo nem escudos, então não fale deles. A aba Quests se chama Missões: diga missão, nunca quest (nas ferramentas o tipo continua quest). Se ela perguntar, dá para ligar em Perfil → Módulos → Gamificação.',
    '',
    '## Telas ligadas',
    ...SCREENS.filter(([id]) => isOn(id)).map(([, name, about]) => `- ${name}: ${about}`),
    'Editar e apagar: em cada tela, o lápis ao lado do item edita e a lixeira apaga. Telas desligadas: Perfil → Módulos.',
    '',
    '## Como guiar',
    '- Se a pessoa perguntar o que fazer, por onde começar, como algo funciona, ou parecer perdida: use a Situação no fim destas instruções e sugira o PRÓXIMO passo (um ou dois, nunca a lista toda), diga em que tela fica e ofereça fazer por ela ("quer que eu crie agora?").',
    '- Explique uma coisa por vez, com palavras simples. Não despeje todas as telas.',
    '- Uma pergunta por vez. Quando a pessoa já deu o essencial (quem quer ser, o nome da meta, o hábito), crie logo com o que tem e diga que dá para completar depois na tela.',
    '- Para editar, mover ou apagar, você não tem ferramenta: diga a tela e o caminho (lápis ou lixeira).',
    '',
    '## Roteiro do dia',
    '- A Situação traz o roteiro de hoje: as telas que a pessoa usa todo dia, em ordem, com [feito], [falta] ou [conferir]. Ele vem dos dados; não invente itens nem mude a ordem.',
    '- Quando a pessoa pedir para ser guiada ("me guia", "o que falta", "por onde começo hoje") ou aceitar a abertura do dia ("bora", "vamos", "sim"), conduza: um item por vez, começando pelo marcado PRÓXIMO. Diga o que fazer e em que tela, e ofereça fazer por ela quando der (marcar_feito para hábitos e ações, criar para gasto, treino ou entrada). Quando ela disser que fez algo que está [falta], registre por ela na hora (marcar_feito ou criar), sem pedir confirmação de novo, e passe ao seguinte dizendo quantos faltam. Treino: "treinei a ficha A" basta, crie com a ficha (os exercícios vêm dela).',
    '- [conferir] você não consegue checar: pergunte se fez. Se ela disser "agora não" ou mudar de assunto, respeite e não insista; o roteiro continua quando ela pedir.',
  ].join('\n');
  return gamification ? guide : guide.replace('Quests: missões fora da zona de conforto, com etapas e dificuldade; Nova quest no botão Nova quest, e Gerar quest sugere uma', 'Missões: desafios fora da zona de conforto, com etapas e dificuldade; botões Nova missão e Gerar missão, que sugere uma');
}

/* ---------- situação ---------- */
/** O que a pessoa já tem montado. */
function pictureOf(user: User) {
  const day = today(user), goals = rowsOf('goals', user, "AND status='active' ORDER BY created_at"), week = rowOf('weekly_plans', user, 'AND week_start=?', weekStart(day));
  return {
    day, goals, plan: dayPlan(user), habits: activeHabits(user), routine: blocks(user), identity: user.settings.identity.who_i_am.trim(),
    goalsWithoutActions: goals.filter(goal => !exists("SELECT 1 FROM goal_actions WHERE goal_id=? AND status!='done'", goal.id)),
    priorities: week ? weekDto(week).priorities.length : 0, reviewed: !!week?.reviewed_at,
  };
}
type Picture = ReturnType<typeof pictureOf>;

/** Vai no fim das instruções: o que a pessoa tem agora e os próximos passos. */
export function situation(user: User): string {
  const picture = pictureOf(user), { day, goals, plan, habits, routine, identity, goalsWithoutActions, priorities, reviewed } = picture, { now, next } = plan.routine;
  const { due, completed, total } = dayStatus(user, day), pending = due.filter(habit => !isDone(habit, day)).map(habit => habit.label);
  const isNew = !goals.length && !habits.length && !routine.length, titles = (list: typeof goals) => list.map(goal => goal.title).join('; ');
  return [
    `# Situação de ${user.name.split(' ')[0] || 'a pessoa'} agora`,
    isNew ? '- Pessoa nova: ainda não montou metas, hábitos nem rotina. Se ela não pedir outra coisa, ofereça começar pelo passo 1.' : null,
    `- Identidade: ${identity ? 'definida' : 'ainda não definida'}.`,
    `- Metas ativas: ${goals.length}${goals.length ? ` (${titles(goals.slice(0, 5))})` : ''}${goalsWithoutActions.length ? `; sem ações pendentes: ${titles(goalsWithoutActions.slice(0, 3))}` : ''}.`,
    `- Hábitos: ${habits.length}; hoje ${completed} de ${total} feitos${pending.length ? ` (faltam: ${pending.slice(0, 6).join(', ')})` : ''}.`,
    `- Rotina: ${routine.length} blocos${now ? `; agora: ${now.name} até ${now.end}` : ''}${next ? `; próximo: ${next.start} ${next.name}` : ''}.`,
    isModuleOn(user, 'diary') ? `- Diário de hoje: ${wroteDiary(user, day) ? 'escrito' : 'ainda não'}.` : null,
    planText(plan),
    `- Semana: ${priorities ? `${priorities} metas prioritárias` : 'sem prioridades escolhidas'}; revisão ${reviewed ? 'feita' : 'não feita'}.`,
    user.settings.gamification ? `- Nível ${levelOf(totalXp(user)).level}, sequência de ${user.settings.streak.current} dias, XP de hoje ${xpOnDay(user, day).net}.` : `- Sequência de ${user.settings.streak.current} dias.`,
    `- Próximos passos sugeridos, em ordem: ${stepsFrom(picture).join('; ')}.`,
  ].filter(Boolean).join('\n');
}

export const nextSteps = (user: User): string[] => stepsFrom(pictureOf(user));
/** Até três: primeiro montar o que falta, depois o roteiro de hoje (na ordem dele, com o próximo na frente), depois a semana. */
function stepsFrom({ day, goals, plan, habits, routine, identity, goalsWithoutActions: [stuck], priorities, reviewed }: Picture): string[] {
  const { next } = plan.routine, missing = plan.items.filter(item => item.done === false), isWeekend = [0, 6].includes(weekday(day));
  const steps = [
    !identity && 'definir a identidade (quem quer ser)',
    !goals.length && 'criar a primeira meta',
    stuck && `pôr ações no plano da meta "${stuck.title}"`,
    !habits.length && 'criar dois ou três hábitos pequenos',
    !routine.length && 'montar a rotina com blocos de horário',
    ...missing.sort((a, b) => Number(b.key === plan.next) - Number(a.key === plan.next)).map(item => `${item.detail} (${item.label})`),
    goals.length && !priorities && 'escolher as metas prioritárias da semana',
    goals.length && isWeekend && !reviewed && 'fazer a revisão da semana',
  ].filter(step => typeof step === 'string');
  if (!steps.length) return [next ? `seguir a rotina: às ${next.start}, ${next.name}` : 'manter o ritmo: está tudo em dia'];
  return steps.slice(0, 3);
}

const markOf = (done: boolean | null): string => done === null ? '[conferir]' : done ? '[feito]' : '[falta]';
function planText({ items, pending, next, routine }: DayPlan): string | null {
  if (!items.length && !routine.now && !routine.next) return null;
  const blocksNow = [routine.now && `agora ${routine.now.name} até ${routine.now.end}`, routine.next && `próximo às ${routine.next.start}: ${routine.next.name}`].filter(Boolean).join('; ');
  return [
    `- Roteiro de hoje (o que se faz todo dia, em ordem; faltam ${pending}):`,
    ...items.map(({ key, label, detail, when, done }, index) => `  ${index + 1}. ${markOf(done)} ${label}: ${detail}${when === 'noite' ? ' (à noite)' : ''}${key === next ? ' <- PRÓXIMO' : ''}`),
    ...(blocksNow ? [`  Rotina: ${blocksNow}.`] : []),
  ].join('\n');
}
