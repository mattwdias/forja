import type { RelapseDto, ViceDto } from '../../../../shared/api.types.ts';
import { all, insert, owned, remove, rowOf, rowsOf, run, update, value } from '../../db/db.ts';
import type { RelapseRow, ViceRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import type { User } from '../../game/user.ts';
import { addXp, undoXp, type XpContext } from '../../game/xp.ts';
import { DAY, daysSince, HOUR, iso } from '../../lib/dates.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

const relapseDto = (row: RelapseRow): RelapseDto =>
  ({ id: row.id, vice_id: row.vice_id, at: iso(row.ts), ts: row.ts, trigger: row.trigger, note: row.note, lesson: row.lesson, reviewed_at: iso(row.reviewed_at) });
function viceDto(row: ViceRow): ViceDto {
  const clean = daysSince(row.clean_since);
  return {
    id: row.id, name: row.name, clean_since: iso(row.clean_since), clean_since_ts: row.clean_since, clean_days: clean, best_streak_days: Math.max(row.best_streak, clean),
    focus: !!row.focus, plan: row.plan || '', created_at: iso(row.created_at),
    relapses: all<RelapseRow>('SELECT * FROM relapses WHERE vice_id=? ORDER BY ts', row.id).map(relapseDto),
  };
}
const vice = (user: User, id: string): ViceDto => viceDto(owned('vices', id, user));

/** O que está em foco vem primeiro. */
export const vices = (user: User): ViceDto[] => rowsOf('vices', user, 'ORDER BY focus DESC, created_at').map(viceDto);

const clearFocus = (user: User) => run('UPDATE vices SET focus=0 WHERE user_id=?', user.id);

/** O novo entra em foco. */
export function create(user: User, name: string, cleanDays = 0): ViceDto {
  const id = uid(), now = Date.now(), days = Math.max(0, cleanDays);
  clearFocus(user);
  insert('vices', { id, user_id: user.id, name, clean_since: now - days * DAY, best_streak: days, focus: 1, created_at: now });
  return vice(user, id);
}
export function edit(user: User, id: string, { name, focus, plan }: { name?: string; focus?: boolean; plan?: string }): ViceDto {
  owned('vices', id, user);
  if (focus) clearFocus(user);
  update('vices', id, { name, plan, focus: focus === undefined ? undefined : focus ? 1 : 0 });
  return vice(user, id);
}
export function destroy(user: User, id: string) {
  remove('vices', owned('vices', id, user).id);
  return { deleted: id };
}

/* ---------- recaídas ---------- */
/** Zera o contador; o recorde fica, e o que havia antes também, para desfazer. */
export function relapse(xp: XpContext, viceId: string, { trigger, note }: { trigger?: string; note?: string }) {
  const { user } = xp, current = owned('vices', viceId, user), id = uid(), now = Date.now();
  insert('relapses', { id, user_id: user.id, vice_id: viceId, ts: now, trigger, note, prev_clean_since: current.clean_since, prev_best: current.best_streak });
  update('vices', viceId, { clean_since: now, best_streak: Math.max(current.best_streak, Math.floor((now - current.clean_since) / DAY)) });
  addXp(xp, RULES.relapse, 'Recaída: ' + current.name, 'basics', { ref: 'relapse:' + id });
  return { ...vice(user, viceId), relapse_id: id };
}

function relapseOf(user: User, viceId: string, id: string): RelapseRow {
  const row = rowOf('relapses', user, 'AND id=? AND vice_id=?', id, viceId);
  if (!row) throw notFound('Relapse');
  return row;
}
/** Só a recaída mais recente pode ser desfeita: o contador, o recorde e o XP voltam. */
export function undoRelapse(xp: XpContext, viceId: string, relapseId: string): ViceDto {
  const { user } = xp, current = owned('vices', viceId, user), undone = relapseOf(user, viceId, relapseId);
  if (value<string>('SELECT id FROM relapses WHERE vice_id=? ORDER BY ts DESC LIMIT 1', viceId) !== relapseId) throw conflict('not_latest', 'Only the most recent relapse can be undone');
  remove('relapses', relapseId);
  if (undone.prev_clean_since !== null) update('vices', viceId, { clean_since: undone.prev_clean_since, best_streak: undone.prev_best ?? current.best_streak });
  undoXp(xp, 'relapse:' + relapseId);
  undoXp(xp, 'relapse-review:' + relapseId);
  return vice(user, viceId);
}
export function reviewRelapse(xp: XpContext, viceId: string, relapseId: string, lesson: string): RelapseDto {
  const { user } = xp, reviewed = relapseOf(user, viceId, relapseId), now = Date.now();
  if (reviewed.reviewed_at) throw conflict('already_reviewed', 'Relapse already reviewed');
  update('relapses', relapseId, { lesson, reviewed_at: now });
  if (now - reviewed.ts <= RULES.relapse_review_window_hours * HOUR) addXp(xp, RULES.relapse_reviewed, 'Revisou a recaída', 'basics', { ref: 'relapse-review:' + relapseId });
  return relapseDto(relapseOf(user, viceId, relapseId));
}
