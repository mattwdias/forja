import type { ExerciseDto, WorkoutPlanDto, WorkoutSessionDto, WorkoutSetDto } from '../../../../shared/api.types.ts';
import { fromJson, insert, json, owned, remove, rowsOf, update } from '../../db/db.ts';
import type { WorkoutPlanRow, WorkoutSessionRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addXp, type XpContext } from '../../game/xp.ts';
import { iso, weekStart } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { isObject, sum, uid } from '../../lib/util.ts';

export const planDto = (row: WorkoutPlanRow): WorkoutPlanDto =>
  ({ id: row.id, name: row.name, goal: row.goal, duration_minutes: row.duration_minutes, rest_seconds: row.rest_seconds, exercises: fromJson(row.exercises, []) });
export const sessionDto = (row: WorkoutSessionRow): WorkoutSessionDto => ({
  id: row.id, plan_id: row.plan_id, name: row.name, at: iso(row.ts), ts: row.ts, day: row.day, duration_minutes: row.duration_minutes, sets: fromJson(row.sets, []), volume_kg: row.volume_kg,
});
const plan = (user: User, id: string): WorkoutPlanDto => planDto(owned('workout_plans', id, user));

/* ---------- fichas ---------- */
export const plans = (user: User): WorkoutPlanDto[] => rowsOf('workout_plans', user).map(planDto);

type PlanInput = Partial<Pick<WorkoutPlanDto, 'name' | 'goal' | 'duration_minutes' | 'rest_seconds'>> & { exercises?: unknown[] };
const toExercises = (list: unknown[]): ExerciseDto[] => list.filter(isObject).map(item => ({
  name: String(item.name || '').trim(), kind: item.kind === 'cardio' ? 'cardio' as const : 'weight' as const,
  sets: Number(item.sets) || 1, reps: Number(item.reps) || 0, weight_kg: Number(item.weight_kg) || 0, rir: item.rir == null ? null : Number(item.rir),
})).filter(exercise => exercise.name);

export function createPlan(user: User, { exercises, ...fields }: PlanInput & { name: string; exercises: unknown[] }): WorkoutPlanDto {
  const list = toExercises(exercises), id = uid();
  if (!list.length) throw badRequest('exercises needs at least one item with a name');
  insert('workout_plans', { ...fields, id, user_id: user.id, exercises: json(list) });
  return plan(user, id);
}
export function editPlan(user: User, id: string, { exercises, ...changes }: PlanInput): WorkoutPlanDto {
  owned('workout_plans', id, user);
  update('workout_plans', id, { ...changes, ...(exercises ? { exercises: json(toExercises(exercises)) } : {}) });
  return plan(user, id);
}
export function destroyPlan(user: User, id: string) {
  remove('workout_plans', owned('workout_plans', id, user).id);
  return { deleted: id };
}

/* ---------- treinos feitos ---------- */
export const sessions = (user: User, limit: number): WorkoutSessionDto[] => rowsOf('workout_sessions', user, 'ORDER BY ts DESC LIMIT ?', limit).map(sessionDto);

const toSets = (list: unknown[]): WorkoutSetDto[] => list.filter(isObject).map(item => ({
  exercise: String(item.exercise || ''), weight_kg: Number(item.weight_kg) || 0, reps: Number(item.reps) || 0, done: item.done !== false,
})).filter(set => set.exercise);

export function logSession(xp: XpContext, input: { plan_id?: string; name?: string; duration_minutes: number; sets: unknown[] }): WorkoutSessionDto {
  const { user } = xp, from = input.plan_id ? owned('workout_plans', input.plan_id, user) : null, sets = toSets(input.sets), done = sets.filter(set => set.done);
  if (!done.length) throw badRequest('At least one set must be done');
  const id = uid(), name = input.name || from?.name || 'Treino livre';
  insert('workout_sessions', {
    id, user_id: user.id, plan_id: from?.id, name, ts: Date.now(), day: today(user), duration_minutes: input.duration_minutes, sets: json(sets),
    volume_kg: sum(done.map(set => set.weight_kg * set.reps)),
  });
  addXp(xp, RULES.workout_logged, 'Treino: ' + name, 'workout');
  return sessionDto(owned('workout_sessions', id, user));
}

/** Carga máxima por treino de um exercício e volume por semana. */
export function evolution(user: User, wanted?: string) {
  const history = rowsOf('workout_sessions', user, 'ORDER BY ts').map(sessionDto), volume = new Map<string, number>();
  const exercises = [...new Set(history.flatMap(session => session.sets.filter(set => set.weight_kg > 0).map(set => set.exercise)))], exercise = wanted || exercises[0];
  for (const { day, volume_kg } of history) volume.set(weekStart(day), (volume.get(weekStart(day)) ?? 0) + volume_kg);
  const heaviest = ({ sets }: WorkoutSessionDto) => Math.max(0, ...sets.filter(set => set.exercise === exercise && set.done).map(set => set.weight_kg));
  return {
    exercises, exercise: exercise ?? null,
    max_weight: history.map(session => ({ day: session.day, weight_kg: heaviest(session) })).filter(point => point.weight_kg > 0),
    weekly_volume_kg: [...volume].sort().map(([week_start, kg]) => ({ week_start, volume_kg: Math.round(kg) })),
  };
}
