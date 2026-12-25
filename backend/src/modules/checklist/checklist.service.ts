import type { Day, HabitDto } from '../../../../shared/api.types.ts';
import { all, insert, json, owned, update } from '../../db/db.ts';
import {
  dayStatus, doneThisWeek, habitDto, hasCombo, isDone, isLate, setValueToday, valueOn, weeklyHabits,
} from '../../game/habits.ts';
import { today, type User } from '../../game/user.ts';
import { progressOf, xpOnDay, type XpContext } from '../../game/xp.ts';
import { isWeekdayList } from '../../http/validate.ts';
import { addDays } from '../../lib/dates.ts';
import { badRequest, conflict } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

/** O que a pessoa escolhe num hábito. */
export type HabitInput = Partial<Omit<HabitDto, 'id' | 'start_day' | 'archived' | 'created_at' | 'weekdays'>> & { weekdays?: unknown[] };

const habit = (user: User, id: string): HabitDto => habitDto(owned('habits', id, user));

/** Cada frequência e cada tipo pedem o seu campo. */
function validate({ frequency, times_per_week, weekdays, every_n_days, on_date, type, goal }: HabitInput) {
  if (frequency === 'times_per_week' && !(times_per_week! >= 1 && times_per_week! <= 7)) throw badRequest('times_per_week must be 1..7');
  if (frequency === 'weekdays' && !isWeekdayList(weekdays)) throw badRequest('weekdays must be a non-empty array of 0..6 (0 = Sunday)');
  if (frequency === 'every_n_days' && !(every_n_days! >= 2)) throw badRequest('every_n_days must be >= 2');
  if (frequency === 'on_date' && !on_date) throw badRequest('on_date is required for frequency on_date');
  if (type !== 'check' && !(goal! > 0)) throw badRequest('goal must be > 0 for number/minutes habits');
}

export function create(user: User, input: HabitInput & { label: string }): HabitDto {
  const { weekdays = [], ...fields } = { frequency: 'daily' as const, type: 'check' as const, ...input }, id = uid();
  validate({ ...fields, weekdays });
  insert('habits', { ...fields, id, user_id: user.id, weekdays: json(weekdays as number[]), start_day: today(user), created_at: Date.now() });
  return habit(user, id);
}
export function edit(user: User, id: string, { weekdays, ...changes }: HabitInput): HabitDto {
  const current = habit(user, id);
  validate({ ...current, ...changes, weekdays: weekdays ?? current.weekdays });
  update('habits', id, { ...changes, ...(weekdays ? { weekdays: json(weekdays as number[]) } : {}) });
  return habit(user, id);
}
export function withHistory(user: User, id: string) {
  const history = all<{ day: Day; value: number }>('SELECT day, value FROM habit_logs WHERE habit_id=? AND day>=? ORDER BY day', id, addDays(today(user), -30));
  return { ...habit(user, id), history };
}
/** Sai do checklist; o histórico e o XP ganho continuam. */
export function archive(user: User, id: string) {
  update('habits', owned('habits', id, user).id, { archived: 1 });
  return { archived: id };
}

export function check(xp: XpContext, id: string, amount?: number) {
  const target = habit(xp.user, id);
  if (target.archived) throw conflict('archived', 'Habit is archived');
  return { habit_id: id, ...setValueToday(xp, target, target.type === 'check' ? 1 : amount ?? target.goal) };
}
export const uncheck = (xp: XpContext, id: string) => ({ habit_id: id, ...setValueToday(xp, habit(xp.user, id), null) });
export function increment(xp: XpContext, id: string, amount: number) {
  const target = habit(xp.user, id);
  if (target.type === 'check') throw badRequest('increment only works for number/minutes habits; use /check');
  return { habit_id: id, ...setValueToday(xp, target, Math.max(0, (valueOn(target, today(xp.user)) ?? 0) + amount)) };
}

export function checklistOf(user: User, day: Day) {
  const { due, total, completed, all_done, rest_day } = dayStatus(user, day), isToday = day === today(user);
  return {
    day, total, completed, all_done, rest_day, combo_earned: hasCombo(user, day),
    items: due.map(item => ({ ...item, value: valueOn(item, day), done: isDone(item, day), overdue: isToday && isLate(user, item, day) })),
    weekly: weeklyHabits(user).map(item => ({ ...item, done_today: isDone(item, day), done_this_week: doneThisWeek(item, day), target: item.times_per_week })),
    streak: progressOf(user).streak, xp: xpOnDay(user, day),
  };
}
