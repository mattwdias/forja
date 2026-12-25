import type { ActionStatus, Day, GoalActionDto, GoalDto, GoalSummary, HabitDto, Identity, LifeArea, RoutineBlockDto } from '../../../../shared/api.types.ts';
import { all, insert, json, owned, remove, rowOf, rowsOf, run, update, value } from '../../db/db.ts';
import type { GoalActionRow, GoalRow } from '../../db/tables.ts';
import { LIFE_AREAS, RULES } from '../../game/catalog.ts';
import { habitDto } from '../../game/habits.ts';
import { saveUser, today, type User } from '../../game/user.ts';
import { addXp, hasXp, undoXp, type XpContext } from '../../game/xp.ts';
import { iso } from '../../lib/dates.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { clamp, uid } from '../../lib/util.ts';
import type { HabitInput } from '../checklist/checklist.service.ts';
import { blockDto } from '../routine/routine.service.ts';

/* ---------- formato da API ---------- */
const actionDto = (row: GoalActionRow): GoalActionDto => ({
  id: row.id, goal_id: row.goal_id, title: row.title, how: row.how, due_day: row.due_day, status: row.status, position: row.position, created_at: iso(row.created_at), done_at: iso(row.done_at),
});
const actionsOf = (goalId: string): GoalActionDto[] => all<GoalActionRow>('SELECT * FROM goal_actions WHERE goal_id=? ORDER BY position, created_at', goalId).map(actionDto);

function metricPercent({ metric_start, metric_target, metric_current }: GoalRow): number | null {
  if (metric_target === null || metric_current === null) return null;
  const start = metric_start ?? 0;
  return metric_target === start ? 100 : clamp(Math.round((metric_current - start) / (metric_target - start) * 100), 0, 100);
}
/** O progresso vem da métrica; sem ela, das ações feitas. */
export function goalSummary(row: GoalRow, actions = actionsOf(row.id)): GoalSummary {
  const done = actions.filter(action => action.status === 'done').length, percent = metricPercent(row);
  return {
    id: row.id, title: row.title, area: row.area, area_label: LIFE_AREAS[row.area], why: row.why, target_date: row.target_date, status: row.status,
    metric: { unit: row.metric_unit, start: row.metric_start, target: row.metric_target, current: row.metric_current, percent },
    action_plan: {
      obstacles: row.obstacles, short_term_benefits: row.short_term_benefits, mid_term_benefits: row.mid_term_benefits, if_then_plan: row.if_then_plan, expected_feeling: row.expected_feeling,
    },
    progress_percent: row.status === 'achieved' ? 100 : percent ?? (actions.length ? Math.round(done / actions.length * 100) : 0),
    actions_done: done, actions_total: actions.length, created_at: iso(row.created_at), achieved_at: iso(row.achieved_at),
  };
}
export function goalDto(row: GoalRow): GoalDto {
  const owner = { id: row.user_id }, actions = actionsOf(row.id);
  return {
    ...goalSummary(row, actions), actions,
    habits: rowsOf('habits', owner, 'AND goal_id=? AND archived=0', row.id).map(({ id, label }) => ({ id, label })),
    routine_blocks: rowsOf('routine_blocks', owner, 'AND goal_id=?', row.id).map(blockDto),
    notes: all<{ id: string; title: string }>("SELECT n.id, n.title FROM note_links l JOIN notes n ON n.id=l.note_id WHERE l.target_type='goal' AND l.target_id=? AND n.hidden=0", row.id),
  };
}

/* ---------- metas ---------- */
export const goal = (user: User, id: string): GoalDto => goalDto(owned('goals', id, user));
export const goals = (user: User, status = 'active', area?: string): GoalDto[] =>
  rowsOf('goals', user, 'ORDER BY created_at').filter(row => (status === 'all' || row.status === status) && (!area || row.area === area)).map(goalDto);

type PlanColumns = 'title' | 'why' | 'metric_unit' | 'obstacles' | 'short_term_benefits' | 'mid_term_benefits' | 'if_then_plan' | 'expected_feeling';
export type GoalInput = Partial<Record<PlanColumns, string> & Record<'metric_start' | 'metric_target' | 'metric_current', number> & { area: LifeArea; target_date: Day }>;

export function create(user: User, input: GoalInput & { title: string }): GoalDto {
  const id = uid();
  insert('goals', { ...input, id, user_id: user.id, created_at: Date.now() });
  return goal(user, id);
}
export function edit(user: User, id: string, changes: Partial<GoalRow>): GoalDto {
  update('goals', owned('goals', id, user).id, changes);
  return goal(user, id);
}
export function achieve(xp: XpContext, id: string): GoalDto {
  const { status, title } = owned('goals', id, xp.user);
  if (status !== 'active') throw conflict('not_active', 'Goal is not active');
  addXp(xp, RULES.goal_achieved, 'Meta alcançada: ' + title, 'goals');
  return edit(xp.user, id, { status: 'achieved', achieved_at: Date.now() });
}
/** O que estava ligado à meta continua, só perde o vínculo. */
export function destroy(user: User, id: string) {
  owned('goals', id, user);
  run('UPDATE habits SET goal_id=NULL WHERE goal_id=?', id);
  run('UPDATE routine_blocks SET goal_id=NULL, action_id=NULL WHERE goal_id=?', id);
  run('UPDATE vision_items SET goal_id=NULL WHERE goal_id=?', id);
  remove('goals', id);
  return { deleted: id };
}

/** Um hábito que sustenta a meta. */
export function addHabit(user: User, goalId: string, { weekdays = [], ...fields }: HabitInput & { label: string }): HabitDto {
  owned('goals', goalId, user);
  const id = uid(), times = fields.times_per_week ?? (fields.frequency === 'times_per_week' ? 3 : undefined);
  insert('habits', { ...fields, id, user_id: user.id, times_per_week: times, weekdays: json(weekdays as number[]), start_day: today(user), goal_id: goalId, created_at: Date.now() });
  return habitDto(owned('habits', id, user));
}

/* ---------- ações do plano ---------- */
function actionOf(user: User, goalId: string, id: string): GoalActionRow {
  const row = rowOf('goal_actions', user, 'AND id=? AND goal_id=?', id, goalId);
  if (!row) throw notFound('Action');
  return row;
}
export function addAction(user: User, goalId: string, input: { title: string; how?: string; due_day?: Day }): GoalActionDto {
  owned('goals', goalId, user);
  const id = uid(), position = value<number>('SELECT COALESCE(MAX(position),-1)+1 FROM goal_actions WHERE goal_id=?', goalId);
  insert('goal_actions', { ...input, id, user_id: user.id, goal_id: goalId, position, created_at: Date.now() });
  return actionDto(actionOf(user, goalId, id));
}
/** Concluir dá XP; voltar atrás desfaz. */
export function editAction(xp: XpContext, goalId: string, id: string, changes: { title?: string; how?: string; due_day?: Day; status?: ActionStatus; position?: number }): GoalActionDto {
  const { user } = xp, before = actionOf(user, goalId, id), ref = 'action:' + id;
  const wasDone = before.status === 'done', isDone = (changes.status ?? before.status) === 'done';
  if (isDone && !wasDone && !hasXp(user, ref)) addXp(xp, RULES.action_completed, 'Ação: ' + before.title, 'goals', { ref });
  if (!isDone && wasDone) undoXp(xp, ref);
  update('goal_actions', id, { ...changes, done_at: isDone === wasDone ? undefined : isDone ? Date.now() : null });
  return actionDto(actionOf(user, goalId, id));
}
export function destroyAction(user: User, goalId: string, id: string) {
  actionOf(user, goalId, id);
  run('UPDATE routine_blocks SET action_id=NULL WHERE action_id=?', id);
  remove('goal_actions', id);
  return { deleted: id };
}
/** Leva a ação para a rotina: um bloco ligado a ela e à meta. */
export function scheduleAction(user: User, goalId: string, actionId: string, input: { weekdays: unknown[]; start: string; end: string; category?: RoutineBlockDto['category']; name?: string }): RoutineBlockDto {
  owned('goals', goalId, user);
  const action = actionOf(user, goalId, actionId), id = uid(), { weekdays, start, end, category, name = action.title } = input;
  if (end <= start) throw badRequest('end must be after start');
  insert('routine_blocks', { id, user_id: user.id, name, start, end, category, weekdays: json(weekdays as number[]), goal_id: goalId, action_id: actionId });
  if (action.status === 'todo') update('goal_actions', actionId, { status: 'doing' });
  return blockDto(owned('routine_blocks', id, user));
}

/* ---------- identidade ---------- */
export function setIdentity(user: User, { who_i_am, i_sustain, i_reject }: { who_i_am?: string; i_sustain?: unknown[]; i_reject?: unknown[] }): Identity {
  const { identity } = user.settings;
  user.settings.identity = {
    ...identity, who_i_am: who_i_am ?? identity.who_i_am,
    i_sustain: (i_sustain ?? identity.i_sustain).map(String), i_reject: (i_reject ?? identity.i_reject).map(String),
  };
  saveUser(user);
  return user.settings.identity;
}
