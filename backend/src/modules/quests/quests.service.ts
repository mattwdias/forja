import type { QuestDto, QuestStep } from '../../../../shared/api.types.ts';
import { fromJson, insert, json, owned, remove, rowsOf, update } from '../../db/db.ts';
import type { QuestRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addXp, type XpContext } from '../../game/xp.ts';
import { iso, stepDate, type Every } from '../../lib/dates.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { isObject, uid } from '../../lib/util.ts';

export const questDto = (row: QuestRow): QuestDto => ({
  id: row.id, title: row.title, detail: row.detail, difficulty: row.difficulty, category: row.category || null, xp_reward: RULES.quest_completed[row.difficulty],
  repeat: row.repeat, steps: fromJson(row.steps, []), due_day: row.due_day, status: row.status, created_at: iso(row.created_at), completed_at: iso(row.completed_at),
});
export const quest = (user: User, id: string): QuestDto => questDto(owned('quests', id, user));
export const quests = (user: User, status = 'active'): QuestDto[] =>
  (status === 'all' ? rowsOf('quests', user, 'ORDER BY created_at DESC') : rowsOf('quests', user, 'AND status=? ORDER BY created_at DESC', status)).map(questDto);

function activeQuest(user: User, id: string): QuestDto {
  const found = quest(user, id);
  if (found.status !== 'active') throw conflict('not_active', 'Quest is not active');
  return found;
}

type QuestInput = Partial<Pick<QuestDto, 'title' | 'detail' | 'difficulty' | 'category' | 'repeat' | 'due_day'>> & { steps?: unknown[] };
/** Passo pode vir como texto ou { title, done }. */
const toSteps = (steps: unknown[]): QuestStep[] =>
  steps.map(step => isObject(step) ? { title: String(step.title || ''), done: !!step.done } : { title: String(step ?? ''), done: false }).filter(step => step.title);

export function create(user: User, { steps = [], ...fields }: QuestInput & { title: string }): QuestDto {
  const id = uid();
  insert('quests', { ...fields, id, user_id: user.id, steps: json(toSteps(steps)), created_at: Date.now() });
  return quest(user, id);
}
export function edit(user: User, id: string, { steps, ...changes }: QuestInput): QuestDto {
  owned('quests', id, user);
  update('quests', id, { ...changes, ...(steps ? { steps: json(toSteps(steps)) } : {}) });
  return quest(user, id);
}
export function toggleStep(user: User, id: string, index: number): QuestDto {
  const { steps } = activeQuest(user, id), step = steps[index];
  if (!step) throw notFound('Step');
  step.done = !step.done;
  update('quests', id, { steps: json(steps) });
  return quest(user, id);
}

const EVERY: Record<Exclude<QuestDto['repeat'], 'once'>, Every> = { weekly: 'week', monthly: 'month', yearly: 'year' };
/** Conclui e, se a quest repete, cria a próxima rodada. */
export function complete(xp: XpContext, id: string): { quest: QuestDto; next_round: QuestDto | null } {
  const { user } = xp, done = activeQuest(user, id);
  update('quests', id, { status: 'completed', completed_at: Date.now(), steps: json(done.steps.map(step => ({ ...step, done: true }))) });
  addXp(xp, RULES.quest_completed[done.difficulty], 'Quest: ' + done.title, 'quests', { ref: 'quest:' + id });
  const { title, detail, difficulty, category, repeat, steps, due_day } = done;
  const next = repeat === 'once' ? null
    : create(user, { title, detail, difficulty, category, repeat, steps: steps.map(step => step.title), due_day: stepDate(due_day || today(user), EVERY[repeat]) });
  return { quest: quest(user, id), next_round: next };
}

const loseXp = (xp: XpContext, title: string) => addXp(xp, RULES.quest_abandoned, 'Quest abandonada: ' + title, 'quests');
export function abandon(xp: XpContext, id: string): QuestDto {
  const { title } = activeQuest(xp.user, id);
  update('quests', id, { status: 'abandoned' });
  loseXp(xp, title);
  return quest(xp.user, id);
}
/** Apagar uma quest ativa conta como abandono. */
export function destroy(xp: XpContext, id: string) {
  const { title, status } = owned('quests', id, xp.user);
  if (status === 'active') loseXp(xp, title);
  remove('quests', id);
  return { deleted: id };
}
