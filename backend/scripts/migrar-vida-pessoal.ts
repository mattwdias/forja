// Cria uma conta do Sigo já preenchida com o repositório vida-pessoal.
// Uso (na raiz do projeto):  npm run migrar
//   opções: --email voce@email.com  --senha minhasenha  --nome "Seu Nome"  --refazer (apaga e preenche de novo)
// Lê: backend/import/vida-pessoal (notas .md) e backend/import/vida-pessoal-vision (imagens do vision board).
import '../src/env.ts'; // primeiro: o config.ts lê as variáveis ao carregar
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { BlockCategory, LifeArea } from '../../shared/api.types.ts';
import { config } from '../src/config.ts';
import { insert, json, one, rowsOf, run, transaction, update } from '../src/db/db.ts';
import { saveImage } from '../src/db/images.ts';
import { USER_TABLES, type GoalRow, type HabitRow, type LinkType, type UserTable } from '../src/db/tables.ts';
import { defaultSettings, loadUser, saveUser, today, type User } from '../src/game/user.ts';
import { hashPassword } from '../src/http/passwords.ts';
import { addDays } from '../src/lib/dates.ts';
import { uid } from '../src/lib/util.ts';
import { importBundle } from '../src/modules/notes/note-import.service.ts';
import { PATHS } from '../src/paths.ts';
import { addVideos } from '../src/seed/videos.ts';

const { values: options } = parseArgs({
  options: { email: { type: 'string', default: 'matheus@forja.local' }, senha: { type: 'string', default: 'forja2026' }, nome: { type: 'string', default: 'Matheus' }, refazer: { type: 'boolean', default: false } },
});
const email = options.email.toLowerCase(), BUNDLE = 'vida-pessoal', now = Date.now();

const user = openAccount();
const total = transaction(() => {
  const identity = readNote('Identidade.md'), goalsText = readNote('Metas.md');
  addIdentity(identity);
  const goals = addGoals(goalsText);
  addActions(goals.find);
  const habits = addHabits(goals.find), blocks = addRoutine(goals.find('Consolidar performance'));
  const notes = importBundle(user, BUNDLE).total;
  linkNotes(goals, habits, blocks);
  const vision = addVisionBoard(goals.find, northOf(identity), northOf(goalsText));
  addVideos(user);
  finishSettings();
  return { goals: goals.ids.length, notes, vision, habits: Object.keys(habits).length, blocks: blocks.length };
});
console.log(`
  Migração do vida-pessoal concluída  (banco: ${config.databaseFile})

  ${total.goals} metas · ${total.notes} notas · ${total.vision} itens no vision board · ${total.habits} hábitos · ${total.blocks} blocos na rotina
  + identidade, planos de ação e a curadoria de vídeos do foco

  Entre em http://localhost:${config.port} com:
    email: ${email}
    senha: ${options.senha}
`);

/* ---------- conta ---------- */
function openAccount(): User {
  const known = one<UserTable>('SELECT * FROM users WHERE email=?', email), id = known?.id ?? uid();
  if (known && !options.refazer) {
    console.log(`\nJá existe uma conta ${email}. Use --refazer para apagar os dados dela e migrar de novo.\n`);
    process.exit(1);
  }
  const fields = { name: options.nome, password_hash: hashPassword(options.senha), settings: JSON.stringify(defaultSettings()) };
  if (known) {
    for (const table of USER_TABLES) run(`DELETE FROM ${table} WHERE user_id=?`, id);
    update('users', id, fields);
  } else insert('users', { id, email, created_at: now, ...fields });
  return loadUser(id)!;
}
function finishSettings(): void {
  const day = today(user);
  Object.assign(user.settings, {
    onboarded: true, start_day: day, last_closed_day: addDays(day, -1), good_ego_name: 'Adulto funcional', bad_ego_name: 'Piloto automático',
    good_ego_profile: 'Vive o que a Identidade sustenta: casa em ordem, corpo forte, fé, honestidade e trabalho de alto nível. Corrige a rota rápido.',
    bad_ego_profile: 'Liga o piloto automático: telas em excesso, conversa rasa, adia o treino e a rotina de cuidado.',
  });
  saveUser(user);
}

/* ---------- ler as notas ---------- */
function readNote(name: string): string {
  return fs.readFileSync(path.join(PATHS.noteBundles, BUNDLE, name), 'utf8').replace(/^---[\s\S]*?---\n/, '');
}
function clean(text: string): string {
  return text.replace(/\*+/g, '').replace(/\s+/g, ' ').trim().replace(/[:.]$/, '');
}
/** A frase depois de "**Norte:**". */
function northOf(text: string): string {
  return clean(/\*\*Norte:\*\*\s*(.+)/.exec(text)?.[1] ?? '');
}

/* ---------- identidade (Identidade.md) ---------- */
function addIdentity(text: string): void {
  /** Os itens em negrito da seção "## <número>." */
  const items = (number: string): string[] => {
    const section = text.split(/^(?=## )/m).find(part => part.startsWith(`## ${number}.`)) ?? '';
    return [...section.matchAll(/^- \*\*(.+?):?\*\*/gm)].map(([, item = '']) => clean(item));
  };
  user.settings.identity = { who_i_am: northOf(text), i_sustain: [{ title: '', items: [...items('01'), ...items('03')] }], i_reject: items('02') };
}

/* ---------- metas (Metas.md) ---------- */
type FindGoal = (titleStart: string) => string | undefined;
interface Goals { ids: string[]; find: FindGoal }

function addGoals(text: string): Goals {
  const AREAS: Record<string, LifeArea> = { 'Carreira & Estudos': 'career', 'Moradia & Patrimônio': 'finance', 'Finanças': 'finance', 'Saúde & Corpo': 'health' };
  const money = (metric_target: number, target_date?: string): Partial<GoalRow> => ({ metric_unit: 'R$', metric_start: 0, metric_target, target_date });
  /** Prazo e métrica que o próprio texto da meta diz. */
  const DETAILS: Record<string, Partial<GoalRow>> = {
    'Formar e blindar a reserva de emergência': money(25000),
    'Formar o Caixa da Casa': money(190000),
    'Acumular patrimônio investido e alcançar a Liberdade Financeira ("Caixa da Vida")': money(625000, '2035-12-31'),
    'Quitar as dívidas': { target_date: '2027-01-31' },
    'Acumular R$ 120 mil até o fim de 2027': money(120000, '2027-12-31'),
    'Acumular R$ 250–400 mil até 2028–2029': money(250000, '2029-12-31'),
    'Consolidar rotina de treino': { target_date: '2026-12-31' },
  };
  const byTitle = new Map<string, string>();
  let sectionArea: LifeArea = 'personal';
  for (const line of text.split('\n')) {
    const heading = /^## (.+)/.exec(line)?.[1];
    if (heading) { sectionArea = AREAS[heading.trim()] ?? 'personal'; continue; }
    const [, boldText, why = ''] = /^- \*\*(.+?)\*\*:?\s*(.*)$/.exec(line) ?? [];
    if (!boldText) continue;
    const title = clean(boldText), id = uid(), area = /carro/i.test(title) ? 'personal' : /inglês|Design System/i.test(title) ? 'learning' : sectionArea;
    insert('goals', { id, user_id: user.id, title, area, why: why.trim(), metric_unit: '', created_at: now, ...DETAILS[title] });
    byTitle.set(title, id);
  }
  return { ids: [...byTitle.values()], find: titleStart => [...byTitle].find(([title]) => title.startsWith(titleStart))?.[1] };
}

/* ---------- planos de ação (Carreira.md → "O próximo passo"; dívidas com prazo) ---------- */
function addActions(goal: FindGoal): void {
  const actions = (titleStart: string, ...list: { title: string; how?: string; due_day?: string }[]) => {
    const goal_id = goal(titleStart);
    if (goal_id) list.forEach((action, position) => insert('goal_actions', { id: uid(), user_id: user.id, goal_id, position, created_at: now, ...action }));
  };
  actions('Conquistar emprego remoto e internacional', ...[
    'Definir o nicho', 'Fortalecer a base técnica', 'Escrever as histórias STAR', 'Construir evidências (projetos publicados)', 'Me candidatar aos dois caminhos (Nubank e gringa)',
    'Aprender com cada entrevista ou proposta',
  ].map(title => ({ title, how: 'Carreira → O próximo passo' })));
  actions('Conquistar vaga no Nubank', { title: 'Acompanhar vagas e networking no Nubank', how: 'Carreira → Como vou buscar → Nubank' });
  actions('Consolidar performance', { title: 'Pedir feedback ativo ao gestor e aos pares', how: 'Aplicar na prática os princípios de engenharia' });
  actions('Alcançar fluência em inglês', { title: 'Praticar conversação toda semana', how: 'Medir horas de inglês e número de conversas' });
  actions('Quitar as dívidas', { title: 'Quitar conta negativa e cartão', due_day: '2026-11-30' }, { title: 'Quitar Mercado Livre', due_day: '2027-01-31' });
  actions('Cuidar da pele', { title: 'Concluir o tratamento prescrito', how: 'Aparência → Protocolo dermatológico' });
}

/* ---------- hábitos (Aparência → rito diário; Metas → saúde) ---------- */
type Habits = ReturnType<typeof addHabits>;
function addHabits(goal: FindGoal) {
  const start_day = today(user), skin = goal('Cuidar da pele');
  const habit = (label: string, description: string, goal_id?: string, frequency: Partial<HabitRow> = {}): string => {
    const id = uid();
    insert('habits', { id, user_id: user.id, label, description, goal_id, start_day, weekdays: '[]', created_at: now, ...frequency });
    return id;
  };
  const perWeek = (times_per_week: number) => ({ frequency: 'times_per_week', times_per_week }) as const;
  return {
    morning: habit('Rito da manhã', 'Dentes, rosto (limpeza, ativos e protetor), banho, cabelo e look', skin),
    night: habit('Rito da noite', 'Fio dental, rosto, hidratante nas mãos e pés, separar roupa', skin),
    training: habit('Treinar (ficha base)', '', goal('Consolidar rotina de treino'), perWeek(3)),
    sleep: habit('Dormir no horário', 'Horário constante para acordar com energia', goal('Dormir e acordar')),
    shutdown: habit('Shutdown ritual', 'Gancho para amanhã, Ivy Lee 6, X no Chain', goal('Consolidar performance'), { frequency: 'weekdays', weekdays: '[1,2,3,4,5]' }),
    weekly: habit('Cuidado semanal', 'Unhas, pelos, pés, toalhas e roupa de cama, polir correntes', undefined, perWeek(1)),
  };
}

/* ---------- rotina (Produtividade → Fluxo diário integrado) ---------- */
function addRoutine(goal_id: string | undefined): string[] {
  const block = (name: string, start: string, end: string, category: BlockCategory = 'work'): string => {
    const id = uid();
    insert('routine_blocks', { id, user_id: user.id, name, start, end, category, weekdays: json([1, 2, 3, 4, 5]), goal_id });
    return id;
  };
  return [
    block('Deep work · Tarefa #1 (Pomodoro 50/5 × 3)', '09:00', '11:30'),
    block('Janela Lote 1 · Slack, e-mails, PRs', '11:30', '12:00'),
    block('Tarefas #2 a #4 + reuniões', '13:00', '16:30'),
    block('Janela Lote 2 · batching + captura de notas', '16:30', '16:45'),
    block('Encerramento · Gancho + Ivy Lee 6', '17:50', '18:00', 'routine'),
  ];
}

/* ---------- ligações e cuidados com as notas ---------- */
function linkNotes({ ids, find: goal }: Goals, habits: Habits, blocks: string[]): void {
  const noteIds = new Map(rowsOf('notes', user).map(({ id, title }) => [title, id]));
  const link = (title: string, target_type: LinkType, targets: (string | undefined)[]) => {
    const note_id = noteIds.get(title);
    if (note_id) for (const target_id of targets) if (target_id) insert('note_links', { user_id: user.id, note_id, target_type, target_id }, 'OR IGNORE');
  };
  const work = goal('Consolidar performance'), depth = goal('Aprofundar domínio');
  link('Metas', 'goal', ids);
  link('Carreira', 'goal', [work, goal('Alcançar fluência em inglês'), depth, goal('Conquistar vaga no Nubank'), goal('Conquistar emprego remoto e internacional')]);
  link('Aparência', 'goal', [goal('Cuidar da pele')]);
  link('Aparência', 'habit', [habits.morning, habits.night, habits.weekly]);
  link('Presença', 'goal', [goal('Consolidar rotina de treino')]);
  link('Produtividade', 'routine_block', blocks);
  link('Produtividade', 'habit', [habits.shutdown]);
  link('Ofício e Expansão', 'goal', [work, depth]);
  link('Pertences', 'habit', [habits.morning, habits.night]);
  run("UPDATE notes SET pinned=1 WHERE user_id=? AND title IN ('Identidade','Metas')", user.id);
  // reflexões pessoais: fora das buscas do assistente e do modo voz (só abrem pelo título exato)
  run(`UPDATE notes SET tags='["privada"]' WHERE user_id=? AND folder LIKE 'Reflex%'`, user.id);
}

/* ---------- vision board 2026: as imagens e o Norte de cada nota ---------- */
function addVisionBoard(goal: FindGoal, north: string, goalsNorth: string): number {
  const remote = goal('Conquistar emprego remoto e internacional'), training = goal('Consolidar rotina de treino'), house = goal('Adquirir e quitar a casa');
  const IMAGES: [file: string, title: string, area: LifeArea, goal_id?: string][] = [
    ['imagem-1.png', 'Trabalho remoto com vista', 'career', remote], ['imagem-2.png', 'Trabalhar de qualquer lugar', 'career', remote], ['imagem-3.png', 'Calma, oração e presença', 'spirituality'],
    ['imagem-4.png', 'Corpo forte na natureza', 'health', training], ['imagem-5.png', 'Físico de quem treina com constância', 'health', training],
    ['imagem-6.png', 'Energia e leveza', 'health', goal('Dormir e acordar')], ['imagem-7.png', 'Presença e postura', 'personal'], ['imagem-8.png', 'Liberdade geográfica', 'leisure'],
    ['imagem-9.png', 'Acampar e viver devagar', 'leisure'], ['imagem-10.png', 'Natureza e tempo livre', 'leisure'], ['imagem-11.png', 'A casa', 'finance', house],
    ['imagem-12.png', 'Casa ampla e bem estruturada', 'finance', house], ['imagem-13.png', 'Casa própria quitada', 'finance', house],
    ['carro.png', 'Mitsubishi ASX 2014 à vista', 'personal', goal('Comprar carro à vista')], ['rosto.png', 'Pele cuidada', 'health', goal('Cuidar da pele')],
  ];
  const quote = (title: string, text: string, author: string, area: LifeArea) => ({ kind: 'quote' as const, title, text, author, area });
  const pictures = IMAGES.map(([file, title, area, goal_id]) => ({ file: path.join(PATHS.noteBundles, `${BUNDLE}-vision`, file), kind: 'image' as const, title, area, goal_id }))
    .filter(({ file }) => fs.existsSync(file))
    .map(({ file, ...item }) => ({ ...item, media_id: saveImage(user, 'vision', `data:image/png;base64,${fs.readFileSync(file, 'base64')}`, file) }));
  const items = [...pictures, quote('Norte', north, 'Identidade', 'personal'), ...(goalsNorth ? [quote('Norte das metas', goalsNorth, 'Metas', 'finance')] : [])];
  items.forEach((item, position) => insert('vision_items', { id: uid(), user_id: user.id, year: 2026, position, created_at: now, ...item }));
  return items.length;
}
