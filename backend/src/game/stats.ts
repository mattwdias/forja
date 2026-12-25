// Os números gerais da pessoa (GET /api/stats). As medalhas são decididas a partir deles.
import type { Day } from '../../../shared/api.types.ts';
import { column, countOf, fromJson, rowsOf } from '../db/db.ts';
import { addDays, daysSince, diffDays } from '../lib/dates.ts';
import { sum } from '../lib/util.ts';
import { today, type User } from './user.ts';
import { levelOf, totalXp, xpOnDay } from './xp.ts';

export type Stats = ReturnType<typeof statsOf>;
export function statsOf(user: User) {
  const now = today(user), { prestige, streak } = user.settings, level = levelOf(totalXp(user));
  const diary = rowsOf('diary_entries', user, 'ORDER BY day'), reflections = rowsOf('ego_reflections', user, 'ORDER BY day');
  const recent = reflections.filter(reflection => diffDays(reflection.day, now) < 90);
  const activeDays = new Set([...column<Day>('SELECT DISTINCT day FROM xp_events WHERE user_id=?', user.id), ...diary.map(entry => entry.day)]);
  const quests = rowsOf('quests', user), completed = quests.filter(quest => quest.status === 'completed'), vices = rowsOf('vices', user);
  return {
    level: level.level, total_xp: level.total, prestige, active_days: activeDays.size,
    current_streak: streak.current, best_streak: streak.best, shields: streak.shields,
    combos: countOf('combos', user),
    habits_completed: countOf('habit_logs', user),
    diary_entries: diary.length, diary_best_streak: longestRun(diary.map(entry => entry.day)),
    gratitude_best_streak: longestRun(diary.filter(entry => fromJson(entry.gratitude, []).some(Boolean)).map(entry => entry.day)),
    milestones: diary.filter(entry => entry.milestone).length,
    quests_completed: completed.length, quests_created: quests.length,
    legendary_quests: completed.filter(quest => quest.difficulty === 'legendary').length,
    quest_steps_done: sum(quests.map(quest => fromJson(quest.steps, []).filter(step => step.done).length)),
    channelings: countOf('channelings', user),
    reflections: reflections.length, good_best_streak: longestRun(reflections.filter(reflection => reflection.winner === 'good').map(reflection => reflection.day)),
    good_ratio_90d: recent.length >= 90 ? recent.filter(reflection => reflection.winner === 'good').length / recent.length : 0,
    best_clean: Math.max(0, ...vices.map(vice => Math.max(vice.best_streak, daysSince(vice.clean_since)))),
    no_loss_best_streak: daysWithoutLoss(user, now, activeDays), workouts: countOf('workout_sessions', user),
    challenges_completed: column<string>("SELECT slug FROM challenges WHERE user_id=? AND status='completed'", user.id),
    goals_achieved: countOf('goals', user, "AND status='achieved'"),
    weekly_reviews: countOf('weekly_plans', user, 'AND reviewed_at IS NOT NULL'),
    actions_done: countOf('goal_actions', user, "AND status='done'"),
    savings_goals_reached: countOf('savings_goals', user, 'AND saved>=target AND target>0'),
  };
}

/** A maior sequência de dias seguidos (os dias vêm em ordem). */
function longestRun(days: Day[]): number {
  let best = 0, current = 0;
  days.forEach((day, index) => {
    current = index > 0 && diffDays(days[index - 1]!, day) === 1 ? current + 1 : 1;
    best = Math.max(best, current);
  });
  return best;
}
/** Nos últimos 60 dias, a maior sequência de dias ativos sem perder XP. */
function daysWithoutLoss(user: User, now: Day, activeDays: Set<Day>): number {
  let best = 0, current = 0;
  for (let ago = 60; ago >= 1; ago--) {
    const day = addDays(now, -ago);
    current = activeDays.has(day) && xpOnDay(user, day).lost === 0 ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
}
