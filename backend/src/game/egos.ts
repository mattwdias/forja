// O lado forte contra o fraco: cada ação do dia vira um voto.
import type { Day, EgoSide } from '../../../shared/api.types.ts';
import { all, value } from '../db/db.ts';
import { dayKey } from '../lib/dates.ts';
import { activeHabits, isLate } from './habits.ts';
import { today, type User } from './user.ts';

interface Vote { side: EgoSide; ts: number; what: string }

export function egoVotes(user: User, day: Day): { good: number; bad: number; votes: Vote[] } {
  const good = all<{ ts: number; reason: string }>(
    `SELECT ts, reason FROM xp_events WHERE user_id=? AND day=? AND amount>0 AND pillar IN ('basics','mind','quests','channeling','workout','challenge')
     AND reason NOT LIKE 'Combo%' AND reason NOT LIKE 'Revisou%'`, user.id, day);
  const relapses = all<{ ts: number; name: string }>('SELECT r.ts, v.name FROM relapses r JOIN vices v ON v.id=r.vice_id WHERE r.user_id=?', user.id)
    .filter(relapse => dayKey(user.settings.timezone, new Date(relapse.ts)) === day);
  const late = day === today(user) ? activeHabits(user).filter(habit => isLate(user, habit, day)) : [];
  const votes: Vote[] = [
    ...good.map(event => ({ side: 'good' as const, ts: event.ts, what: event.reason })),
    ...relapses.map(relapse => ({ side: 'bad' as const, ts: relapse.ts, what: 'Recaída: ' + relapse.name })),
    ...late.map(habit => ({ side: 'bad' as const, ts: Date.now(), what: 'Passou do horário: ' + habit.label })),
  ].sort((a, b) => a.ts - b.ts);
  return { good: good.length, bad: votes.length - good.length, votes };
}

/** Quem a pessoa disse que venceu o dia, ou null se não refletiu. */
export const reflectionOf = (user: User, day: Day): EgoSide | null => value<EgoSide>('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?', user.id, day) ?? null;
