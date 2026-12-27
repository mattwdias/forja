// As ferramentas da IA: consultar, criar e marcar_feito. Poucas de propósito: um modelo pequeno erra menos com 3 ferramentas
// claras do que com 150 rotas, e as instruções ficam menores. Editar, mover e apagar ficam nas telas, e a IA diz onde (guide.ts).
// Criar passa pela própria API (api-client.ts). Os exemplos de campos saem do catálogo de rotas: mudou a rota, mudou o exemplo.
import { all, rowOf, rowsOf, transaction } from '../db/db.ts';
import { isModuleOn, modulesOf } from '../game/app-modules.ts';
import { today, type User } from '../game/user.ts';
import { redoable } from '../game/xp.ts';
import { CATALOG } from '../http/router.ts';
import { saveLate } from '../http/store.ts';
import { isDay, weekStart } from '../lib/dates.ts';
import { clamp, isObject, keysOf } from '../lib/util.ts';
import { overview } from '../modules/challenges/challenges.service.ts';
import { entryOn } from '../modules/diary/diary.service.ts';
import { scoreboard } from '../modules/egos/egos.service.ts';
import { editAction } from '../modules/goals/goals.service.ts';
import { weekDto } from '../modules/goals/weeks.service.ts';
import { complete as completeQuest, questDto } from '../modules/quests/quests.service.ts';
import { plans } from '../modules/workouts/workouts.service.ts';
import { callApi, type ApiAnswer, type InnerApi } from './api-client.ts';
import { bestMatch } from './match.ts';
import { formatMoney, PUBLIC_NOTES, runToolByName, type ToolContext, type ToolName } from './tools.ts';

export interface AppContext extends ToolContext { api: InnerApi }
export interface ToolDefinition { name: string; description: string; input_schema: object }
type Data = Record<string, unknown>;

const local = (context: AppContext, name: ToolName, args: Data = {}): unknown => transaction(() => runToolByName(context, name, args));
/** Muda os dados no banco da mensagem, sem passar pela API. Grava já: a IA só diz que fez o que está gravado. */
const change = <T>({ xp }: AppContext, work: () => T): Promise<T> => saveLate(redoable(xp, work));
const activeGoals = (user: User) => rowsOf('goals', user, "AND status='active'");
const activeQuests = (user: User) => rowsOf('quests', user, "AND status='active' ORDER BY created_at").map(questDto);

/* ---------- consultar ---------- */
interface Filters { busca?: string; dia?: string; mes?: string }
interface Query { module: string; about: string; run: (context: AppContext, filters: Filters) => unknown }

const QUERIES: Record<string, Query> = {
  hoje: { module: 'dashboard', about: 'resumo de hoje: checklist, rotina, lembretes e sequência', run: context => local(context, 'get_today') },
  progresso: { module: 'dashboard', about: 'sequência de dias e, com gamificação, nível, XP e escudos', run: context => local(context, 'get_progress') },
  buscar: { module: 'dashboard', about: 'procura um assunto (busca) em metas, notas, hábitos, rotina e lembretes', run: (context, { busca }) => local(context, 'search_everything', { query: busca }) },
  identidade: { module: 'identity', about: 'quem a pessoa quer ser e os valores e princípios dela (o que sustenta e o que rejeita)', run: context => local(context, 'get_identity') },
  metas: { module: 'goals', about: 'metas ativas com progresso', run: context => local(context, 'list_goals') },
  meta: { module: 'goals', about: 'uma meta em detalhe (busca = nome da meta): porquê, prazo, ações, hábitos', run: (context, { busca }) => local(context, 'get_goal', { goal: busca }) },
  acoes: { module: 'goals', about: 'próximas ações pendentes dos planos', run: context => local(context, 'next_actions') },
  semana: { module: 'goals', about: 'prioridades e revisão da semana: como a pessoa está (feeling, de 1 = mal a 5 = muito bem) e as metas que ela quer repensar', run: ({ user }) => thisWeek(user) },
  habitos: { module: 'checklist', about: 'hábitos e se foram feitos hoje', run: context => local(context, 'list_habits') },
  rotina: { module: 'routine', about: 'blocos da rotina de um dia (dia opcional)', run: (context, { dia }) => local(context, 'get_routine', { day: dia }) },
  lembretes: { module: 'assistant', about: 'lembretes pendentes', run: context => local(context, 'list_reminders') },
  notas: { module: 'notes', about: 'procura nas notas (busca); sem busca, as últimas', run: (context, { busca }) => busca ? local(context, 'search_notes', { query: busca }) : latestNotes(context.user) },
  nota: { module: 'notes', about: 'lê uma nota inteira (busca = título)', run: (context, { busca }) => local(context, 'read_note', { title: busca }) },
  diario: { module: 'diary', about: 'o diário de um dia (dia opcional, padrão hoje)', run: ({ user }, { dia }) => {
    const day = isDay(dia) ? dia : today(user);
    return entryOn(user, day) ?? { day, written: false };
  } },
  quests: { module: 'quests', about: 'quests ativas', run: ({ user }) =>
    activeQuests(user).map(({ title, difficulty, xp_reward, steps, due_day }) => ({ title, difficulty, ...(user.settings.gamification ? { xp: xp_reward } : {}), steps, due_day })) },
  vicios: { module: 'vices', about: 'dias limpo de cada vício', run: context => local(context, 'vices_status') },
  treinos: { module: 'workouts', about: 'fichas de treino e últimos treinos', run: context => ({ fichas: plans(context.user).map(plan => plan.name), ultimos: local(context, 'recent_workouts') }) },
  financas: { module: 'finance', about: 'entradas, saídas e saldo do mês (mes YYYY-MM opcional)', run: (context, { mes }) => local(context, 'finance_summary', { month: mes }) },
  lancamentos: { module: 'finance', about: 'lançamentos um a um de um dia (dia) ou de um mês (mes), para ver o que já foi lançado', run: (context, { dia, mes }) => local(context, 'finance_entries', { day: dia, month: mes }) },
  desafios: { module: 'challenges', about: 'desafio ativo e os que dá para começar', run: ({ user }) => {
    const { active, catalog } = overview(user);
    return { active, catalog: catalog.map(({ slug, name, days }) => ({ slug, name, days })) };
  } },
  egos: { module: 'egos', about: 'placar de hoje entre o lado forte e o fraco', run: ({ user }) => scoreboard(user) },
  modulos: { module: 'dashboard', about: 'telas ligadas e desligadas', run: ({ user }) => modulesOf(user).map(({ id, name, enabled }) => ({ id, name, enabled })) },
};
function thisWeek(user: User) {
  const row = rowOf('weekly_plans', user, 'AND week_start=?', weekStart(today(user)));
  if (!row) return { priorities: [], reviewed: false };
  const { week_start, focus, priorities, review } = weekDto(row);
  const titles = (ids: string[]) => ids.map(id => rowOf('goals', user, 'AND id=?', id)?.title).filter(Boolean);
  return { week_start, focus, priorities: titles(priorities), review: { ...review, rethink: titles(review.rethink) } };
}
const latestNotes = (user: User) =>
  rowsOf('notes', user, `${PUBLIC_NOTES} ORDER BY pinned DESC, updated_at DESC LIMIT 15`).map(({ title, folder }) => ({ title, folder }));

/* ---------- criar ---------- */
interface Creator { module: string; example: () => string; create: (context: AppContext, data: Data) => unknown }

const post = ({ api, xp }: AppContext, path: string, data?: Data): Promise<ApiAnswer> => callApi(api, xp, 'POST', path, data);
/** Cria com um POST direto na rota, com os campos dela. */
const byRoute = (module: string, path: string): Creator => ({ module, example: routeExample('POST', path), create: (context, data) => post(context, path, data) });

const CREATORS: Record<string, Creator> = {
  lembrete: { ...byRoute('assistant', '/api/reminders'), create: (context, data) => post(context, '/api/reminders', { ...data, source: context.source }) },
  nota: { module: 'notes', example: ownExample({ title: 'Ideia de viagem', body: 'texto em Markdown', folder: 'Ideias', tags: ['viagem'] }), create: (context, data) => post(context, '/api/notes', { folder: 'Ideias', ...data }) },
  diario: { module: 'diary', example: ownExample({ text: 'o que escrever no diário de hoje' }), create: (context, { text }) => change(context, () => local(context, 'append_diary', { text })) },
  identidade: { module: 'identity', example: routeExample('PUT', '/api/identity'), create: ({ api, xp }, data) => callApi(api, xp, 'PUT', '/api/identity', data) },
  meta: byRoute('goals', '/api/goals'),
  acao: { module: 'goals', example: ownExample({ meta: 'nome da meta', title: 'Comprar tênis de corrida', how: 'Loja do shopping, até R$ 400', due_day: '2026-12-20' }),
    create: (context, { meta, ...data }) => insideGoal(context, meta, 'actions', data) },
  habito: { module: 'checklist', example: routeExample('POST', '/api/habits', { meta: 'nome da meta que o hábito sustenta, opcional' }),
    create: (context, { meta, ...data }) => meta ? insideGoal(context, meta, 'habits', data) : post(context, '/api/habits', data) },
  bloco_rotina: byRoute('routine', '/api/routine/blocks'),
  revisao_semana: { module: 'goals', example: routeExample('POST', '/api/weeks/:weekStart/review', { rethink: ['nome da meta'] }), create: reviewWeek },
  quest: byRoute('quests', '/api/quests'),
  vicio: byRoute('vices', '/api/vices'),
  lancamento: byRoute('finance', '/api/finance/entries'),
  extrato: { ...byRoute('finance', '/api/finance/import'), create: importStatement },
  caixinha: byRoute('finance', '/api/finance/savings-goals'),
  treino: { module: 'workouts', create: logWorkout, example: ownExample({
    plan: 'nome da ficha (com ficha, sets e duration_minutes são opcionais: "treinei a ficha A" já basta)', name: 'Treino A', duration_minutes: 50, sets: [{ exercise: 'Supino reto', weight_kg: 60, reps: 10 }],
  }) },
  fluir: byRoute('channelings', '/api/channelings'),
  desafio: { module: 'challenges', example: ownExample({ slug: 'monk-mode, screen-fast, gym-month ou money-reset' }), create: (context, { slug }) => post(context, `/api/challenges/${encodeURIComponent(String(slug ?? ''))}/start`) },
};
function insideGoal(context: AppContext, name: unknown, what: 'actions' | 'habits', data: Data) {
  const goals = activeGoals(context.user), goal = bestMatch(String(name ?? ''), goals, item => item.title);
  return goal ? post(context, `/api/goals/${goal.id}/${what}`, data) : { error: 'meta não encontrada', metas: goals.map(item => item.title) };
}
/** A IA conhece as metas pelo nome; a rota, pelo id. */
function reviewWeek(context: AppContext, { rethink, ...data }: Data) {
  const goals = activeGoals(context.user), names = Array.isArray(rethink) ? rethink.map(String) : [], found = names.map(name => bestMatch(name, goals, item => item.title));
  if (found.includes(undefined)) return { error: 'meta não encontrada', metas: goals.map(item => item.title) };
  return post(context, `/api/weeks/${weekStart(today(context.user))}/review`, { ...data, ...(names.length ? { rethink: found.map(goal => goal!.id) } : {}) });
}
async function importStatement(context: AppContext, data: Data) {
  const answer = await post(context, '/api/finance/import', { items: data.items || data.itens || data.lancamentos });
  if (answer.error) return answer;
  const { income, expense } = answer.statement_totals as { income: number; expense: number };
  return {
    added: answer.added, already_there: answer.already_there, left_out: answer.left_out, statement_totals: { income: formatMoney(income), expense: formatMoney(expense) },
    tell: 'Conte à pessoa: quantos lançamentos entraram, quantos já estavam lançados, o que ficou de fora e por quê, e os totais de entradas e saídas do extrato, para ela conferir com o banco. O que ficou de fora só entra se ela pedir (criar lancamento, um por um).',
  };
}
/** Só com a ficha, as séries vêm dos exercícios dela, como planejados. */
function logWorkout(context: AppContext, { plan: name, ...data }: Data) {
  const plan = name ? bestMatch(String(name), plans(context.user), item => item.name) : undefined;
  if (!plan) return post(context, '/api/workouts/sessions', data);
  const planned = () => plan.exercises.flatMap(({ name: exercise, sets, reps, weight_kg }) => Array.from({ length: clamp(sets || 1, 1, 10) }, () => ({ exercise, weight_kg, reps, done: true })));
  return post(context, '/api/workouts/sessions', {
    ...data, plan_id: plan.id, sets: Array.isArray(data.sets) && data.sets.length ? data.sets : planned(), duration_minutes: data.duration_minutes || plan.duration_minutes || 60,
  });
}

function ownExample(fields: Data): () => string {
  return () => JSON.stringify(fields);
}
/** O resumo e o corpo de exemplo da rota, lidos na hora: o catálogo só está completo depois que todas as rotas carregam. */
function routeExample(method: string, path: string, extra: Data = {}): () => string {
  return () => {
    const route = CATALOG.find(item => item.method === method && item.path === path)!;
    const summary = route.summary.replace(/^Cria (um|uma) [^.]*\.\s*/, '').replace(/\s*A primeira[^.]*\./, '').trim();
    return `${summary ? summary + ' ' : ''}Ex.: ${JSON.stringify({ ...route.body as Data, ...extra })}`;
  };
}

/* ---------- marcar como feito ---------- */
interface Completer { module: string; complete: (context: AppContext, name: string) => unknown }

const COMPLETERS: Record<string, Completer> = {
  habito: { module: 'checklist', complete: (context, habit) => local(context, 'complete_habit', { habit }) },
  lembrete: { module: 'assistant', complete: (context, reminder) => local(context, 'complete_reminder', { reminder }) },
  acao: { module: 'goals', complete: ({ user, xp }, name) => {
    const pending = all<{ id: string; goal_id: string; title: string; goal: string }>(
      "SELECT a.id, a.goal_id, a.title, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id WHERE a.user_id=? AND a.status!='done' AND g.status='active'", user.id);
    const action = bestMatch(name, pending, item => item.title);
    if (!action) return { found: false, pendentes: pending.slice(0, 10).map(item => `${item.title} (${item.goal})`) };
    transaction(() => editAction(xp, action.goal_id, action.id, { status: 'done' }));
    return { found: true, done: true, action: action.title, goal: action.goal };
  } },
  quest: { module: 'quests', complete: ({ user, xp }, name) => {
    const active = activeQuests(user), quest = bestMatch(name, active, item => item.title);
    if (!quest) return { found: false, ativas: active.map(item => item.title) };
    transaction(() => completeQuest(xp, quest.id));
    return { found: true, done: true, quest: quest.title };
  } },
};

/* ---------- para a IA ---------- */
const available = (user: User, options: Record<string, { module: string }>): string[] => keysOf(options).filter(name => isModuleOn(user, options[name]!.module));

/** Só com o que está ligado para a pessoa. */
export function appToolDefinitions(user: User): ToolDefinition[] {
  const queries = available(user, QUERIES), creators = available(user, CREATORS), completers = available(user, COMPLETERS);
  return [
    { name: 'consultar', description: `Lê os dados da pessoa. o_que:\n${queries.map(name => `- ${name}: ${QUERIES[name]!.about}`).join('\n')}`, input_schema: { type: 'object', properties: {
      o_que: { type: 'string', enum: queries }, busca: { type: 'string', description: 'nome ou assunto, quando o item pede' },
      dia: { type: 'string', description: 'YYYY-MM-DD, opcional' }, mes: { type: 'string', description: 'YYYY-MM, opcional' },
    }, required: ['o_que'] } },
    { name: 'criar', description: `Cria algo no app, igual às telas. tipo e os campos de "dados" (exemplo de cada um):\n${creators.map(name => `- ${name}: ${CREATORS[name]!.example()}`).join('\n')}\nMande só os campos que a pessoa disse ou que dá para supor com bom senso; se a resposta reclamar de um campo que falta, pergunte à pessoa. Datas YYYY-MM-DD, horários HH:MM, weekdays 0 (domingo) a 6.`, input_schema: { type: 'object', properties: {
      tipo: { type: 'string', enum: creators }, dados: { type: 'object', description: 'campos, como no exemplo do tipo', additionalProperties: true },
    }, required: ['tipo', 'dados'] } },
    ...(completers.length ? [{ name: 'marcar_feito', description: `Marca como feito: ${completers.join(', ')}. nome = nome ou parte do nome do item.`, input_schema: { type: 'object', properties: {
      tipo: { type: 'string', enum: completers }, nome: { type: 'string' },
    }, required: ['tipo', 'nome'] } }] : []),
  ];
}

export async function runAppTool(context: AppContext, name: string, args: Data): Promise<unknown> {
  const { user } = context;
  const pick = <T extends { module: string }>(options: Record<string, T>, choice: unknown): T | undefined => {
    const option = Object.hasOwn(options, String(choice)) ? options[String(choice)] : undefined;
    return option && isModuleOn(user, option.module) ? option : undefined;
  };
  if (name === 'consultar') {
    const query = pick(QUERIES, args.o_que), textOf = (value: unknown) => value ? String(value) : undefined;
    return query ? query.run(context, { busca: textOf(args.busca), dia: textOf(args.dia), mes: textOf(args.mes) }) : { error: `o_que inválido ou módulo desligado: ${args.o_que}` };
  }
  if (name === 'criar') {
    const creator = pick(CREATORS, args.tipo);
    if (!creator) return { error: `tipo inválido ou módulo desligado: ${args.tipo}` };
    // no extrato, a IA às vezes manda a lista direto
    const item = await creator.create(context, Array.isArray(args.dados) ? { items: args.dados } : isObject(args.dados) ? args.dados : {});
    return isObject(item) && item.error ? item : { created: true, tipo: args.tipo, item };
  }
  if (name === 'marcar_feito') {
    const completer = pick(COMPLETERS, args.tipo);
    return completer ? change(context, () => completer.complete(context, String(args.nome ?? ''))) : { error: `tipo inválido ou módulo desligado: ${args.tipo}` };
  }
  return { error: `ferramenta desconhecida: ${name}` };
}
export const changesData = (toolName: string): boolean => toolName === 'criar' || toolName === 'marcar_feito';
