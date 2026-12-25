import type { Difficulty } from '../../../../shared/api.types.ts';
import { all, rowOf } from '../../db/db.ts';
import { egoVotes, reflectionOf } from '../../game/egos.ts';
import { dayStatus, doneThisWeek, isDone, isLate, weeklyHabits } from '../../game/habits.ts';
import { today, type User } from '../../game/user.ts';
import { progressOf, xpOnDay } from '../../game/xp.ts';
import { DAY, nowHM } from '../../lib/dates.ts';
import { channelingsOn } from '../channelings/channelings.service.ts';
import { entryOn } from '../diary/diary.service.ts';
import { blocksOn } from '../routine/routine.service.ts';

/** O resumo de hoje: a melhor primeira chamada para um agente. */
export function dayPanel(user: User) {
  const day = today(user), { settings } = user, status = dayStatus(user, day), votes = egoVotes(user, day);
  const vice = rowOf('vices', user, 'ORDER BY focus DESC, created_at LIMIT 1');
  return {
    today: day, now: nowHM(settings.timezone), progress: progressOf(user), xp_today: xpOnDay(user, day),
    checklist: {
      total: status.total, completed: status.completed, all_done: status.all_done, rest_day: status.rest_day,
      pending: status.due.filter(habit => !isDone(habit, day)).map(habit => ({ id: habit.id, label: habit.label, due_time: habit.due_time, overdue: isLate(user, habit, day) })),
      weekly: weeklyHabits(user).map(habit => ({ id: habit.id, label: habit.label, done_this_week: doneThisWeek(habit, day), target: habit.times_per_week })),
    },
    focus_vice: vice ? { id: vice.id, name: vice.name, clean_days: Math.floor((Date.now() - vice.clean_since) / DAY) } : null,
    egos: { good_name: settings.good_ego_name, bad_name: settings.bad_ego_name, good_votes: votes.good, bad_votes: votes.bad, reflection: reflectionOf(user, day) },
    diary_written_today: !!entryOn(user, day),
    channelings_today: channelingsOn(user, day).length,
    active_quests: all<{ id: string; title: string; difficulty: Difficulty; due_day: string | null }>(
      "SELECT id,title,difficulty,due_day FROM quests WHERE user_id=? AND status='active' ORDER BY due_day IS NULL, due_day", user.id),
    next_actions: all<{ id: string; title: string; due_day: string | null; status: string; goal: string }>(
      `SELECT a.id, a.title, a.due_day, a.status, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id
       WHERE a.user_id=? AND a.status!='done' AND g.status='active' ORDER BY a.due_day IS NULL, a.due_day LIMIT 5`, user.id),
    routine_today: blocksOn(user, day),
  };
}
