// Ferramentas de consulta e registro rápido: o cérebro local usa todas, a IA chega nelas por "consultar" (app-tools.ts),
// e agentes externos por /api/assistant/tools. Os parâmetros saem em JSON Schema, o formato de "tool use".
import { all, column, insert, rowsOf, update } from '../db/db.ts';
import type { ReminderRow } from '../db/tables.ts';
import { isModuleOn } from '../game/app-modules.ts';
import { RULES } from '../game/catalog.ts';
import { activeHabits, dayStatus, isDone, isDue, setValueToday } from '../game/habits.ts';
import { today, type User } from '../game/user.ts';
import { addXp, hasXp, levelOf, progressOf, totalXp, xpOnDay, type XpContext } from '../game/xp.ts';
import { dayKey, isDay, isMonth, nowHM } from '../lib/dates.ts';
import { isEn } from '../lib/lang.ts';
import { keysOf, plain, sum, uid } from '../lib/util.ts';
import { describeWhen, parseWhen } from '../lib/when.ts';
import { entryOn, writeText } from '../modules/diary/diary.service.ts';
import { goalDto, goalSummary } from '../modules/goals/goals.service.ts';
import { blocksOn } from '../modules/routine/routine.service.ts';
import { vices } from '../modules/vices/vices.service.ts';
import { bestMatch, matches, snippet } from './match.ts';

/** Na moeda que a pessoa vê no app. */
export const formatMoney = (amount: number): string =>
  isEn() ? amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const blockLine = ({ start, end, name }: { start: string; end: string; name: string }): string => `${start}–${end} ${name}`;

export interface ToolContext { user: User; xp: XpContext; source: 'chat' | 'voice' | 'api' }
interface Param { type: 'string'; description: string; required?: true }
type RequiredNames<P> = { [K in keyof P]: P[K] extends { required: true } ? K : never }[keyof P];
type Args<P> = { [K in RequiredNames<P>]: string } & { [K in Exclude<keyof P, RequiredNames<P>>]?: string };
interface Tool<P extends Record<string, Param>, R> { module: string; description: string; params: P; mutates: boolean; run: (context: ToolContext, args: Args<P>) => R }

const optional = (description: string) => ({ type: 'string', description }) as const;
const required = (description: string) => ({ type: 'string', description, required: true }) as const;
const query = <P extends Record<string, Param>, R>(module: string, description: string, params: P, run: Tool<P, R>['run']): Tool<P, R> => ({ module, description, params, mutates: false, run });
const action = <P extends Record<string, Param>, R>(module: string, description: string, params: P, run: Tool<P, R>['run']): Tool<P, R> => ({ module, description, params, mutates: true, run });

/** Notas com a tag "privada" e as do cofre nunca vão para a IA. */
export const PUBLIC_NOTES = `AND tags NOT LIKE '%"privada"%' AND hidden=0`;
const pendingReminders = (user: User): ReminderRow[] => rowsOf('reminders', user, 'AND done_at IS NULL ORDER BY due_at IS NULL, due_at');
const MAX_ENTRIES = 60, MAX_NOTE = 6000;

const TOOLS = {
  /* ---------- visão geral ---------- */
  get_today: query('dashboard', 'Resumo de hoje: checklist (feito e pendente), blocos da rotina, lembretes do dia, sequência e, com gamificação, XP.', {}, ({ user }) => {
    const day = today(user), { timezone } = user.settings, now = nowHM(timezone), { due, total } = dayStatus(user, day), blocks = blocksOn(user, day);
    const next = blocks.find(block => block.start > now);
    return {
      day, now,
      checklist: { done: due.filter(habit => isDone(habit, day)).map(habit => habit.label), pending: due.filter(habit => !isDone(habit, day)).map(habit => habit.label), total },
      routine: { now: blocks.find(block => block.start <= now && now < block.end)?.name ?? null, next: next ? `${next.start} ${next.name}` : null, blocks: blocks.map(blockLine) },
      reminders: pendingReminders(user).filter(row => row.due_at && dayKey(timezone, new Date(row.due_at)) <= day).map(row => ({ id: row.id, text: row.text, when: describeWhen(row.due_at, timezone) })),
      streak: user.settings.streak.current, ...(user.settings.gamification ? { xp_today: xpOnDay(user, day).net, level: levelOf(totalXp(user)).level } : {}),
    };
  }),
  get_progress: query('dashboard', 'Sequência de dias e, com gamificação, nível, XP total, faixa e escudos.', {}, ({ user }) => {
    const { level, total, xp_for_next_level, xp_in_level, tier, streak } = progressOf(user);
    const game = user.settings.gamification ? { level, xp_total: total, xp_to_next: xp_for_next_level - xp_in_level, tier, shields: streak.shields } : undefined;
    return { streak: streak.current, best_streak: streak.best, game };
  }),
  get_identity: query('identity', 'Quem a pessoa quer ser (norte) e os valores e princípios dela: o que sustenta e o que rejeita.', {}, ({ user }) => user.settings.identity),

  /* ---------- hábitos ---------- */
  list_habits: query('checklist', 'Hábitos ativos e se foram feitos hoje.', {}, ({ user }) => {
    const day = today(user);
    return activeHabits(user).map(habit => ({ id: habit.id, label: habit.label, due_today: isDue(habit, day), done_today: isDone(habit, day), frequency: habit.frequency }));
  }),
  complete_habit: action('checklist', 'Marca um hábito como feito hoje. Use quando a pessoa disser que fez algo do checklist.', { habit: required('nome ou parte do nome do hábito') }, ({ user, xp }, args) => {
    const habits = activeHabits(user), day = today(user), habit = bestMatch(args.habit, habits, item => item.label);
    if (!habit) return { found: false as const, habits: habits.map(item => item.label) };
    if (isDone(habit, day)) return { found: true as const, already_done: true as const, habit: habit.label };
    setValueToday(xp, habit, habit.type === 'check' ? 1 : habit.goal || 1);
    const { total, completed } = dayStatus(user, day);
    return { found: true as const, habit: habit.label, done: true, remaining: total - completed };
  }),

  /* ---------- metas ---------- */
  list_goals: query('goals', 'Metas ativas com progresso; filtre por área (career, finance, health, learning, personal…).', { area: optional('área da vida, opcional') }, ({ user }, { area }) =>
    rowsOf('goals', user, "AND status='active' ORDER BY created_at").filter(row => !area || row.area === area).map(row => {
      const goal = goalSummary(row);
      return { id: goal.id, title: goal.title, area: goal.area_label, progress: goal.progress_percent, target_date: goal.target_date, actions: `${goal.actions_done}/${goal.actions_total}` };
    })),
  get_goal: query('goals', 'Detalhes de uma meta: porquê, prazo, métrica, plano de ação, hábitos e notas ligadas.', { goal: required('nome ou parte do nome da meta') }, ({ user }, args) => {
    const row = bestMatch(args.goal, rowsOf('goals', user), item => `${item.title} ${item.why}`);
    if (!row) return { found: false as const };
    const goal = goalDto(row);
    return {
      found: true as const, title: goal.title, area: goal.area_label, why: goal.why, target_date: goal.target_date, progress: goal.progress_percent, metric: goal.metric,
      next_actions: goal.actions.filter(item => item.status !== 'done').map(item => item.title + (item.due_day ? ` (até ${item.due_day})` : '')),
      habits: goal.habits.map(habit => habit.label), notes: goal.notes.map(note => note.title),
    };
  }),
  next_actions: query('goals', 'Próximas ações pendentes dos planos de ação, das mais urgentes para as outras.', {}, ({ user }) => all<{ title: string; due_day: string | null; goal: string }>(
    `SELECT a.title, a.due_day, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id
     WHERE a.user_id=? AND a.status!='done' AND g.status='active' ORDER BY a.due_day IS NULL, a.due_day, a.position LIMIT 8`, user.id)),

  /* ---------- rotina ---------- */
  get_routine: query('routine', 'Blocos da rotina de um dia (hoje se não disser).', { day: optional('YYYY-MM-DD, "amanhã" ou nome do dia, opcional') }, ({ user }, args) => {
    const day = args.day ? parseWhen(args.day, user.settings.timezone).day ?? (isDay(args.day) ? args.day : today(user)) : today(user);
    return { day, blocks: blocksOn(user, day).map(blockLine) };
  }),

  /* ---------- lembretes ---------- */
  create_reminder: action('assistant', 'Cria um lembrete. "when" aceita linguagem natural ("amanhã às 10h", "daqui a 20 minutos"); sem hora vira pendência.', {
    text: required('o que lembrar'), when: optional('quando, opcional'),
  }, ({ user, source }, args) => {
    const { timezone } = user.settings, spoken = parseWhen(`${args.text} ${args.when ?? ''}`, timezone), id = uid(), text = capitalize(spoken.text || args.text), { due_at } = spoken;
    insert('reminders', { id, user_id: user.id, text, due_at, source, created_at: Date.now() });
    return { created: true, id, text, when: describeWhen(due_at, timezone), due_at };
  }),
  list_reminders: query('assistant', 'Lembretes pendentes (com e sem hora).', {}, ({ user }) => pendingReminders(user).map(({ id, text, due_at }) =>
    ({ id, text, when: describeWhen(due_at, user.settings.timezone), overdue: !!due_at && due_at < Date.now() }))),
  complete_reminder: action('assistant', 'Marca um lembrete como feito.', { reminder: required('texto ou parte do texto do lembrete') }, ({ user }, args) => {
    const reminder = bestMatch(args.reminder, pendingReminders(user), row => row.text);
    if (!reminder) return { found: false as const };
    update('reminders', reminder.id, { done_at: Date.now() });
    return { found: true as const, text: reminder.text };
  }),

  /* ---------- notas e diário ---------- */
  search_notes: query('notes', 'Procura nas notas pelo título e pelo conteúdo; devolve trechos.', { query: required('o que procurar') }, ({ user }, args) =>
    matches(args.query, rowsOf('notes', user, PUBLIC_NOTES), note => `${note.title} ${note.title} ${note.body}`).slice(0, 5)
      .map(({ id, title, folder, body }) => ({ id, title, folder, snippet: snippet(body, args.query) }))),
  read_note: query('notes', 'Lê uma nota inteira pelo título.', { title: required('título ou parte dele') }, ({ user }, args) => {
    // a privada só abre para quem diz o título inteiro
    const readable = rowsOf('notes', user, 'AND hidden=0').filter(row => !row.tags.includes('"privada"') || plain(args.title).includes(plain(row.title)));
    const note = bestMatch(args.title, readable, row => row.title);
    return note ? { found: true as const, id: note.id, title: note.title, body: note.body.slice(0, MAX_NOTE) } : { found: false as const };
  }),
  create_note: action('notes', 'Cria uma nota (ideias, rascunhos). Vai para a pasta "Ideias" se não disser outra.', {
    title: required('título'), body: optional('conteúdo em Markdown'), folder: optional('pasta, opcional'),
  }, ({ user }, { title: fullTitle, body, folder = 'Ideias' }) => {
    const id = uid(), now = Date.now(), title = fullTitle.slice(0, 120);
    insert('notes', { id, user_id: user.id, title, body, folder, source: 'assistente', created_at: now, updated_at: now });
    return { created: true, id, title, folder };
  }),
  append_diary: action('diary', 'Acrescenta um trecho ao diário de hoje.', { text: required('o que escrever') }, ({ user, xp }, args) => {
    const day = today(user), written = entryOn(user, day), ref = 'diary:' + day;
    writeText(user, day, written?.text ? `${written.text}\n\n${args.text}` : args.text);
    if (!user.settings.paper_diary && !hasXp(user, ref)) addXp(xp, RULES.diary_written, 'Diário escrito', 'mind', { ref });
    return { saved: true, day };
  }),

  /* ---------- vícios, treinos e finanças ---------- */
  vices_status: query('vices', 'Dias limpo de cada vício e recorde.', {}, ({ user }) => vices(user).map(vice => ({ name: vice.name, days_clean: vice.clean_days, best: vice.best_streak_days }))),
  recent_workouts: query('workouts', 'Últimos treinos feitos.', {}, ({ user }) => rowsOf('workout_sessions', user, 'ORDER BY ts DESC LIMIT 5')
    .map(({ name, day, duration_minutes, volume_kg }) => ({ name, day, duration_minutes, volume_kg }))),
  finance_summary: query('finance', 'Entradas, saídas e saldo de um mês (o atual se não disser), com os maiores gastos por categoria.', { month: optional('YYYY-MM, opcional') }, ({ user }, args) => {
    const month = isMonth(args.month) ? args.month : today(user).slice(0, 7), rows = rowsOf('finance_entries', user, 'AND day LIKE ?', month + '%'), expenses = rows.filter(row => row.type === 'expense');
    const income = sum(rows.filter(row => row.type === 'income').map(row => row.amount)), spent = sum(expenses.map(row => row.amount));
    const byCategory = [...Map.groupBy(expenses, row => row.category)].map(([category, items]) => ({ category, amount: sum(items.map(row => row.amount)) }));
    return {
      month, income: formatMoney(income), expenses: formatMoney(spent), balance: formatMoney(income - spent),
      top_categories: byCategory.sort((a, b) => b.amount - a.amount).slice(0, 4).map(({ category, amount }) => `${category}: ${formatMoney(amount)}`), entries: rows.length,
    };
  }),
  finance_entries: query('finance', 'Lançamentos um a um de um dia ou de um mês (o mês atual se não disser), mais recentes primeiro.', {
    day: optional('YYYY-MM-DD, opcional'), month: optional('YYYY-MM, opcional'),
  }, ({ user }, { day, month }) => {
    const period = isDay(day) ? day : isMonth(month) ? month : today(user).slice(0, 7), rows = rowsOf('finance_entries', user, 'AND day LIKE ? ORDER BY day DESC', period + '%');
    const shown = rows.slice(0, MAX_ENTRIES).map(row => ({
      day: row.day, type: row.type === 'income' ? 'entrada' : 'saída', amount: formatMoney(row.amount), description: row.description, category: row.category,
      ...(row.recurring_id ? { recurring: true } : {}),
    }));
    return { period, count: rows.length, entries: shown, ...(rows.length > MAX_ENTRIES ? { not_shown: rows.length - MAX_ENTRIES } : {}) };
  }),

  /* ---------- busca geral ---------- */
  search_everything: query('dashboard', 'Busca um assunto em metas, notas, hábitos, rotina e lembretes de uma vez.', { query: required('assunto') }, ({ user }, args) => {
    const notes = isModuleOn(user, 'notes') ? rowsOf('notes', user, PUBLIC_NOTES) : [];
    const found: { type: string; title: string; snippet?: string }[] = [
      ...matches(args.query, rowsOf('goals', user), row => `${row.title} ${row.why}`).slice(0, 3).map(row => ({ type: 'meta', title: row.title })),
      ...matches(args.query, notes, row => `${row.title} ${row.body}`).slice(0, 3).map(row => ({ type: 'nota', title: row.title, snippet: snippet(row.body, args.query) })),
      ...matches(args.query, activeHabits(user), habit => `${habit.label} ${habit.description}`).slice(0, 2).map(habit => ({ type: 'hábito', title: habit.label })),
      ...matches(args.query, column<string>('SELECT name FROM routine_blocks WHERE user_id=?', user.id), name => name).slice(0, 2).map(title => ({ type: 'rotina', title })),
      ...matches(args.query, pendingReminders(user), row => row.text).slice(0, 2).map(row => ({ type: 'lembrete', title: row.text })),
    ];
    return found;
  }),
};

/* ---------- usar ---------- */
export type ToolName = keyof typeof TOOLS;
export type ToolArgs<N extends ToolName> = Parameters<(typeof TOOLS)[N]['run']>[1];
export type ToolResult<N extends ToolName> = ReturnType<(typeof TOOLS)[N]['run']>;

const available = (user: User): ToolName[] => keysOf(TOOLS).filter(name => isModuleOn(user, TOOLS[name].module));
export const toolDefinitions = (user: User) => available(user).map(name => {
  const { description, params, mutates } = TOOLS[name];
  return { name, description, input_schema: { type: 'object', properties: params, required: requiredOf(params) }, mutates };
});
const requiredOf = (params: Record<string, Param>): string[] => Object.keys(params).filter(name => params[name]!.required);

export const runTool = <N extends ToolName>(context: ToolContext, name: N, args: ToolArgs<N>): ToolResult<N> =>
  (TOOLS[name].run as unknown as (context: ToolContext, args: ToolArgs<N>) => ToolResult<N>)(context, args);

export class ToolError extends Error {
  readonly reason: 'unknown_tool' | 'bad_request';
  constructor(reason: ToolError['reason'], message: string) {
    super(message);
    this.reason = reason;
  }
}
/** Para quem manda o nome e os argumentos de fora: confere os dois antes. */
export function runToolByName(context: ToolContext, name: string, given: Record<string, unknown>): unknown {
  const tool = available(context.user).find(item => item === name);
  if (!tool) throw new ToolError('unknown_tool', `Unknown or disabled tool: ${name}`);
  const args = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== null && value !== undefined && value !== '').map(([key, value]) => [key, String(value)]));
  const missing = requiredOf(TOOLS[tool].params).find(key => !(key in args));
  if (missing) throw new ToolError('bad_request', `Missing argument: ${missing}`);
  return runTool(context, tool, args as ToolArgs<typeof tool>);
}
