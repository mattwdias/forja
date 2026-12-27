import type { Day, GoalSummary, WeeklyPlanDto } from '../../../../shared/api.types.ts';
import { fromJson, insert, json, owned, rowOf, rowsOf, run } from '../../db/db.ts';
import type { WeeklyPlanRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addXp, hasXp, type XpContext } from '../../game/xp.ts';
import { isDay, iso, weekStart } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { goalSummary } from './goals.service.ts';

export const weekDto = (row: WeeklyPlanRow): WeeklyPlanDto => ({
  week_start: row.week_start, priorities: fromJson(row.priorities, []), focus: row.focus,
  review: {
    feeling: row.feeling ?? null, went_well: row.went_well, got_stuck: row.got_stuck, adjust: row.adjust, rethink: fromJson(row.rethink, []), reviewed_at: iso(row.reviewed_at),
  },
});

/** A semana, criada na primeira vez que alguém pede. */
function weekOf(user: User, week: Day): WeeklyPlanRow {
  insert('weekly_plans', { user_id: user.id, week_start: week }, 'OR IGNORE');
  return rowOf('weekly_plans', user, 'AND week_start=?', week)!;
}
/** Qualquer dia da semana vira a segunda-feira. */
const mondayOf = (user: User, day: string): Day => weekStart(isDay(day) ? day : today(user));

export const weeks = (user: User): WeeklyPlanDto[] => rowsOf('weekly_plans', user, 'ORDER BY week_start DESC').map(weekDto);
export function currentWeek(user: User): WeeklyPlanDto & { priority_goals: GoalSummary[] } {
  const week = weekDto(weekOf(user, weekStart(today(user))));
  const goals = week.priorities.map(id => rowOf('goals', user, 'AND id=?', id)).filter(row => row !== undefined);
  return { ...week, priority_goals: goals.map(row => goalSummary(row)) };
}

export function plan(user: User, day: string, { priorities, focus }: { priorities?: unknown[]; focus?: string }): WeeklyPlanDto {
  const monday = mondayOf(user, day), week = weekOf(user, monday), ids = priorities?.map(String);
  if (ids && ids.length > RULES.max_weekly_priorities) throw badRequest(`At most ${RULES.max_weekly_priorities} priorities per week`);
  ids?.forEach(id => owned('goals', id, user));
  run('UPDATE weekly_plans SET priorities=?, focus=? WHERE user_id=? AND week_start=?', ids ? json(ids) : week.priorities, focus ?? week.focus, user.id, monday);
  return weekDto(weekOf(user, monday));
}

export interface ReviewInput { feeling?: number; went_well?: string; got_stuck?: string; adjust?: string; rethink?: unknown[] }
/** Basta uma resposta: num dia ruim, dizer como está já é a revisão. A primeira da semana dá XP; o que não veio fica como estava. */
export function review(xp: XpContext, day: string, { feeling, went_well, got_stuck, adjust, rethink }: ReviewInput): WeeklyPlanDto {
  if (!feeling && !went_well && !got_stuck && !adjust && !rethink) throw badRequest('Fill at least one of feeling, went_well, got_stuck, adjust, rethink');
  if (feeling !== undefined && (feeling < 1 || feeling > 5)) throw badRequest('feeling goes from 1 to 5');
  const goals = rethink?.map(String);
  goals?.forEach(id => owned('goals', id, xp.user));
  const { user } = xp, monday = mondayOf(user, day), week = weekOf(user, monday), ref = 'review:' + monday;
  run('UPDATE weekly_plans SET feeling=?, went_well=?, got_stuck=?, adjust=?, rethink=?, reviewed_at=? WHERE user_id=? AND week_start=?',
    feeling ?? week.feeling, went_well ?? week.went_well, got_stuck ?? week.got_stuck, adjust ?? week.adjust, goals ? json(goals) : week.rethink, Date.now(), user.id, monday);
  if (!week.reviewed_at && !hasXp(user, ref)) addXp(xp, RULES.weekly_review, 'Revisão semanal', 'goals', { ref });
  return weekDto(weekOf(user, monday));
}
