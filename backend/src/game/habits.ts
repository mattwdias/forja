// Hábitos: quando vencem, quando contam como feitos e o que acontece ao marcar.
import type { Day, HabitDto } from '../../../shared/api.types.ts';
import { column, exists, fromJson, insert, rowsOf, run, value } from '../db/db.ts';
import type { HabitRow } from '../db/tables.ts';
import { diffDays, nowHM, weekday, weekStart } from '../lib/dates.ts';
import { RULES } from './catalog.ts';
import { today, type User } from './user.ts';
import { addXp, undoXp, type XpContext } from './xp.ts';

export function habitDto(row: HabitRow): HabitDto {
  const { user_id, said, ...habit } = row;
  return { ...habit, weekdays: fromJson(row.weekdays, []), goal_id: row.goal_id || null, archived: !!row.archived };
}
export const activeHabits = (user: User): HabitDto[] => rowsOf('habits', user, 'AND archived=0 ORDER BY created_at').map(habitDto);
export const allHabits = (user: User): HabitDto[] => rowsOf('habits', user, 'ORDER BY created_at').map(habitDto);
export const weeklyHabits = (user: User): HabitDto[] => activeHabits(user).filter(habit => habit.frequency === 'times_per_week');

/** Vence neste dia? Hábito "X por semana" nunca vence num dia específico. */
export function isDue(habit: HabitDto, day: Day): boolean {
  const age = diffDays(habit.start_day, day);
  if (habit.archived || age < 0) return false;
  switch (habit.frequency) {
    case 'daily': return true;
    case 'weekdays': return habit.weekdays.includes(weekday(day));
    case 'every_n_days': return age % (habit.every_n_days || 1) === 0;
    case 'once': return age === 0;
    case 'on_date': return habit.on_date === day;
    default: return false;
  }
}

/* ---------- feito ou não ---------- */
export const valueOn = (habit: HabitDto, day: Day): number | null => value<number>('SELECT value FROM habit_logs WHERE habit_id=? AND day=?', habit.id, day) ?? null;
const isEnough = (habit: HabitDto, amount: number | null): boolean => amount !== null && (habit.type === 'check' ? amount > 0 : amount >= (habit.goal || 1));
export const isDone = (habit: HabitDto, day: Day): boolean => isEnough(habit, valueOn(habit, day));
/** Quantas vezes foi feito na semana do dia, até o dia. */
export const doneThisWeek = (habit: HabitDto, day: Day): number =>
  column<number>('SELECT value FROM habit_logs WHERE habit_id=? AND day>=? AND day<=?', habit.id, weekStart(day), day).filter(amount => isEnough(habit, amount)).length;
export const isLate = (user: User, habit: HabitDto, day: Day): boolean =>
  !!habit.due_time && isDue(habit, day) && !isDone(habit, day) && nowHM(user.settings.timezone) > habit.due_time;

export interface DayStatus { due: HabitDto[]; total: number; completed: number; all_done: boolean; rest_day: boolean }
export function dayStatus(user: User, day: Day, habits = allHabits(user)): DayStatus {
  const due = habits.filter(habit => isDue(habit, day)), completed = due.filter(habit => isDone(habit, day)).length;
  return { due, total: due.length, completed, all_done: due.length > 0 && completed === due.length, rest_day: due.length === 0 };
}
export const hasCombo = (user: User, day: Day): boolean => exists('SELECT 1 FROM combos WHERE user_id=? AND day=?', user.id, day);

/* ---------- marcar ---------- */
/** Grava o valor de hoje (null desmarca), acerta o XP do hábito e o combo do dia. */
export function setValueToday(context: XpContext, habit: HabitDto, amount: number | null) {
  const { user } = context, day = today(user), wasDone = isDone(habit, day);
  if (amount === null || amount <= 0) run('DELETE FROM habit_logs WHERE habit_id=? AND day=?', habit.id, day);
  else {
    run('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?) ON CONFLICT(habit_id,day) DO UPDATE SET value=excluded.value, ts=excluded.ts',
      user.id, habit.id, day, amount, Date.now());
  }
  const done = isDone(habit, day), ref = `habit:${habit.id}:${day}`;
  if (!wasDone && done) addXp(context, RULES.habit_checked, habit.label, 'basics', { ref });
  if (wasDone && !done) undoXp(context, ref);
  updateCombo(context, day);
  return { day, value: valueOn(habit, day), done };
}
/**
 * Feito num dia que já passou (sem internet, a pessoa só conseguiu mandar depois). Entra no histórico e vale o XP do hábito, mas o dia já
 * fechou: a sequência e o combo dele não são refeitos.
 */
export function setDoneOn(context: XpContext, habit: HabitDto, day: Day): void {
  const amount = habit.type === 'check' ? 1 : habit.goal || 1;
  if (day === today(context.user)) return void setValueToday(context, habit, amount);
  run('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?) ON CONFLICT(habit_id,day) DO UPDATE SET value=excluded.value, ts=excluded.ts',
    context.user.id, habit.id, day, amount, Date.now());
  addXp(context, RULES.habit_checked, habit.label, 'basics', { ref: `habit:${habit.id}:${day}`, day });
}
/** Combo: o checklist inteiro do dia. Desmarcar um hábito desfaz. */
function updateCombo(context: XpContext, day: Day): void {
  const { user } = context, complete = dayStatus(user, day).all_done, combo = hasCombo(user, day), ref = 'combo:' + day;
  if (complete && !combo) {
    insert('combos', { user_id: user.id, day });
    addXp(context, RULES.daily_combo, 'Combo do dia: checklist completo', 'basics', { ref });
  }
  if (!complete && combo) {
    run('DELETE FROM combos WHERE user_id=? AND day=?', user.id, day);
    undoXp(context, ref);
  }
}
