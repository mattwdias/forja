// O resto da vida da pessoa de exemplo: quests, rotina, finanças, semanas, vision board, notas e vídeos.
import type { BlockCategory, Difficulty, LifeArea, QuestStep } from '../../../shared/api.types.ts';
import { insert, json } from '../db/db.ts';
import type { LinkType, QuestRow } from '../db/tables.ts';
import { RULES } from '../game/catalog.ts';
import { addDays, DAY, weekStart } from '../lib/dates.ts';
import { uid } from '../lib/util.ts';
import type { Demo } from './demo.ts';
import type { Setup } from './setup.ts';
import { addVideos } from './videos.ts';

type Goals = Setup['goals'];

export function addLife(demo: Demo, { goals }: Setup): void {
  addQuests(demo);
  addRoutine(demo, goals);
  addFinances(demo);
  addWeeks(demo, goals);
  addVisionBoard(demo, goals);
  addNotes(demo, goals);
  addVideos(demo.user);
}

function addQuests(demo: Demo): void {
  const steps = (done: string[], todo: string[]): QuestStep[] => [...done.map(title => ({ title, done: true })), ...todo.map(title => ({ title, done: false }))];
  const quest = (title: string, difficulty: Difficulty, fields: Partial<QuestRow> = {}, doneAgo?: number) => {
    const id = uid(), day = demo.daysFromNow(-(doneAgo ?? 0)), doneAt = demo.at(day, 17);
    insert('quests', { id, user_id: demo.user.id, title, difficulty, status: doneAgo ? 'completed' : 'active', created_at: demo.at(demo.daysFromNow(-15), 10), completed_at: doneAgo ? doneAt : null, ...fields });
    if (doneAgo) demo.xp(day, doneAt, RULES.quest_completed[difficulty], 'Quest: ' + title, 'quests', 'quest:' + id);
  };
  quest('Puxar assunto com um estranho', 'normal', {
    detail: 'Na academia ou na fila do café. Conta se a conversa passar de 1 minuto.', steps: json(steps(['Escolher o lugar', 'Ir sozinho'], ['Puxar assunto'])),
  });
  quest('Correr 5 km abaixo de 30 min', 'hard', { due_day: demo.daysFromNow(12), steps: json(steps(['3 km sem parar'], ['4 km sem parar', '5 km cronometrado'])) });
  quest('Ligar para um amigo antigo', 'easy', { repeat: 'monthly', due_day: demo.daysFromNow(3) });
  quest('Fazer check-up de rotina', 'easy', {}, 12);
  quest('Apresentar o projeto para a diretoria', 'hard', {}, 5);
  quest('Ir ao cinema sozinho', 'normal', {}, 19);
}

function addRoutine(demo: Demo, goals: Goals): void {
  const workdays = [1, 2, 3, 4, 5], everyDay = [0, 1, 2, 3, 4, 5, 6];
  const block = (name: string, start: string, end: string, category: BlockCategory, weekdays: number[], goal_id?: string, action_id?: string) =>
    insert('routine_blocks', { id: uid(), user_id: demo.user.id, name, start, end, category, weekdays: json(weekdays), goal_id, action_id });
  block('Corrida (planilha)', '06:30', '07:30', 'exercise', [1, 3, 5], goals.run, goals.followPlan);
  block('Trabalho', '09:00', '12:00', 'work', workdays);
  block('Almoço', '12:00', '13:00', 'routine', workdays);
  block('Trabalho', '13:00', '18:00', 'work', workdays);
  block('Estudo AWS', '19:30', '21:00', 'study', [2, 4], goals.aws);
  block('Simulado AWS', '09:00', '11:00', 'study', [6], goals.aws, goals.mockExams);
  block('Leitura', '22:00', '22:30', 'routine', everyDay);
  block('Futebol', '14:00', '16:00', 'leisure', [6]);
  block('Corrida longa', '07:00', '08:00', 'exercise', [0], goals.run);
}

const SPENDING: [category: string, description: string, min: number, max: number][] = [
  ['Alimentação', 'Mercado', 180, 420], ['Alimentação', 'Almoço fora', 28, 55], ['Transporte', 'Combustível', 120, 220], ['Transporte', 'Aplicativo', 15, 40], ['Lazer', 'Cinema', 30, 70],
  ['Saúde', 'Farmácia', 25, 90], ['Roupas', 'Camiseta', 60, 140], ['Contas', 'Internet', 99, 99], ['Contas', 'Luz', 140, 210],
];
function addFinances(demo: Demo): void {
  const user_id = demo.user.id, firstMonth = demo.daysFromNow(-62).slice(0, 8);
  const monthly = (dayOfMonth: string, type: 'income' | 'expense', amount: number, category: string, description: string) =>
    insert('finance_recurring', { id: uid(), user_id, type, amount, category, description, every: 'month', start_day: firstMonth + dayOfMonth });
  monthly('05', 'income', 4800, 'Salário', 'Salário');
  monthly('10', 'expense', 1350, 'Moradia', 'Aluguel');
  monthly('08', 'expense', 119.9, 'Saúde', 'Academia');
  monthly('15', 'expense', 21.9, 'Assinaturas', 'Streaming de música');

  for (let ago = 60; ago >= 0; ago -= 2) if (demo.chance(0.7)) {
    const [category, description, min, max] = demo.pick(SPENDING), amount = Math.round((min + demo.random() * (max - min)) * 100) / 100;
    insert('finance_entries', { id: uid(), user_id, type: 'expense', amount, category, description, day: demo.daysFromNow(-ago) });
  }
  insert('finance_entries', { id: uid(), user_id, type: 'income', amount: 650, category: 'Freela', description: 'Site de um cliente', day: demo.daysFromNow(-7) });

  const savings = (name: string, target: number, saved: number) => insert('savings_goals', { id: uid(), user_id, name, target, saved });
  savings('Viagem de fim de ano', 3000, 1250);
  savings('Notebook novo', 5500, 800);
  savings('Reserva de emergência', 10000, 4300);
}

/** Como a pessoa disse que estava, da semana passada para trás: começou mal e foi melhorando. */
const FEELINGS = [4, 3, 3, 2];

function addWeeks(demo: Demo, goals: Goals): void {
  const user_id = demo.user.id, thisWeek = weekStart(demo.today);
  insert('weekly_plans', { user_id, week_start: thisWeek, priorities: json([goals.run, goals.aws]), focus: 'Constância no treino e 3 sessões de estudo.' });
  FEELINGS.forEach((feeling, index) => {
    const week_start = addDays(thisWeek, -7 * (index + 1)), sunday = addDays(week_start, 6), reviewed_at = demo.at(sunday, 20);
    insert('weekly_plans', { user_id, week_start, feeling, reviewed_at, ...(index ? {} : {
      priorities: json([goals.run, goals.money]), focus: 'Voltar a correr.', went_well: 'Corri 3 vezes e não pedi comida nenhuma vez.',
      got_stuck: 'Diário à noite: cheguei cansado demais.', adjust: 'Escrever o diário no almoço.',
    }) });
    demo.xp(sunday, reviewed_at, RULES.weekly_review, 'Revisão semanal', 'goals', 'review:' + week_start);
  });
}

/** Só frases e textos: as imagens são da pessoa. */
function addVisionBoard(demo: Demo, goals: Goals): void {
  const year = Number(demo.today.slice(0, 4));
  let position = 0;
  const item = (kind: 'quote' | 'text', title: string, text: string, area: LifeArea, { author, goal_id }: { author?: string; goal_id?: string } = {}) =>
    insert('vision_items', { id: uid(), user_id: demo.user.id, kind, title, text, author, area, goal_id, year, position: position++, created_at: Date.now() });
  item('quote', 'Constância', 'Somos o que fazemos repetidamente.', 'mind', { author: 'Will Durant' });
  item('text', 'Linha de chegada', 'Cruzar os 21 km inteiro, sorrindo e sem pressa.', 'health', { goal_id: goals.run });
  item('text', 'Certificado na mão', 'Mostrar para mim que estudar à noite valeu cada minuto.', 'career', { goal_id: goals.aws });
  item('text', 'Paz no bolso', 'Seis meses de custo guardados. Escolher em vez de aceitar.', 'finance', { goal_id: goals.money });
  item('quote', 'Foco', 'Você tem poder sobre sua mente, não sobre os eventos.', 'mind', { author: 'Marco Aurélio' });
  item('text', 'Presença', 'Jantar com a família sem celular na mesa, toda semana.', 'relationships');
}

function addNotes(demo: Demo, goals: Goals): void {
  const user_id = demo.user.id;
  const note = (title: string, folder: string, tags: string[], links: [LinkType, string][], body: string, pinned = false) => {
    const id = uid(), now = Date.now();
    insert('notes', { id, user_id, title, body, folder, tags: json(tags), pinned: pinned ? 1 : 0, created_at: now - DAY * demo.between(3, 20), updated_at: now - DAY * demo.between(0, 5) });
    links.forEach(([target_type, target_id]) => insert('note_links', { user_id, note_id: id, target_type, target_id }));
  };
  note('Planilha de corrida', 'Saúde', ['corrida', 'treino'], [['goal', goals.run]],
    '## Semanas 1 a 4\n- Seg: 4 km leve\n- Qua: intervalado 6×400 m\n- Sex: 5 km contínuo\n- Dom: longão, +1 km por semana\n\n## Regras\n- [x] Aquecer 10 min\n- [ ] Alongar depois\n- [ ] Dormir antes das 23h na véspera do longão\n\nVer também [[Por que eu corro]].', true);
  note('Por que eu corro', 'Saúde', ['reflexão'], [['goal', goals.run]],
    '> Correr é o único momento do dia em que eu não negocio comigo.\n\nComecei porque o médico pediu. Continuo porque é a prova diária de que eu cumpro o que combino comigo.');
  note('Resumo: VPC e redes na AWS', 'Estudos', ['aws', 'resumo'], [['goal', goals.aws]],
    '## VPC\n- Sub-rede pública: tem rota para o **Internet Gateway**\n- Sub-rede privada: sai pela **NAT Gateway**\n\n| Recurso | Escopo |\n|---|---|\n| Security Group | instância, com estado |\n| NACL | sub-rede, sem estado |\n\nRevisar antes do [[Checklist da prova AWS]].');
  note('Checklist da prova AWS', 'Estudos', ['aws'], [['goal', goals.aws], ['goal_action', goals.mockExams]],
    '- [ ] Fazer os 3 simulados\n- [ ] Revisar IAM e políticas\n- [ ] Ler o guia do exame\n- [ ] Separar documento com foto');
  note('Ideias soltas', '', ['ideias'], [],
    '- Livro: *Hábitos Atômicos*, reler o capítulo 3\n- Testar escrever o diário no almoço\n- Presente de aniversário da mãe: aula de cerâmica');
  note('Compras do mês', 'Casa', ['lista'], [],
    '- [ ] Café\n- [ ] Aveia\n- [x] Detergente\n- [ ] Pilha AA');
}
