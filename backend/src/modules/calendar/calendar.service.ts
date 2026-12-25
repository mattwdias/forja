import type { Day, XpEvent } from '../../../../shared/api.types.ts';
import { all, column, rowsOf } from '../../db/db.ts';
import type { XpRow } from '../../db/tables.ts';
import { reflectionOf } from '../../game/egos.ts';
import { dayStatus } from '../../game/habits.ts';
import type { User } from '../../game/user.ts';
import { xpOnDay } from '../../game/xp.ts';
import { iso, pad } from '../../lib/dates.ts';
import { sum } from '../../lib/util.ts';
import { channelingsOn } from '../channelings/channelings.service.ts';
import { entryOn } from '../diary/diary.service.ts';

const STRONG_DAY_XP = 100;

export const xpEventDto = (row: XpRow): XpEvent => ({ id: row.id, at: iso(row.ts), ts: row.ts, day: row.day, amount: row.amount, reason: row.reason, pillar: row.pillar, ref: row.ref });

/** O mês ('2026-12') dia a dia. */
export function monthMap(user: User, month: string) {
  const inMonth = month + '%';
  const xp = new Map(all<{ day: Day; gained: number; lost: number }>(
    `SELECT day, SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) gained, -SUM(CASE WHEN amount<0 THEN amount ELSE 0 END) lost
     FROM xp_events WHERE user_id=? AND day LIKE ? GROUP BY day`, user.id, inMonth).map(row => [row.day, row]));
  const winners = new Map(rowsOf('ego_reflections', user, 'AND day LIKE ?', inMonth).map(row => [row.day, row.winner]));
  const written = new Set(column<Day>('SELECT day FROM diary_entries WHERE user_id=? AND day LIKE ?', user.id, inMonth));
  const [year, number] = month.split('-').map(Number) as [number, number], length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const days = Array.from({ length }, (_, index) => {
    const day = `${month}-${pad(index + 1)}`, { gained = 0, lost = 0 } = xp.get(day) ?? {}, diary = written.has(day);
    return { day, xp_gained: gained, xp_lost: lost, active: xp.has(day) || diary, strong_day: gained >= STRONG_DAY_XP, ego_winner: winners.get(day) ?? null, diary };
  });
  return {
    month, xp_net: sum(days.map(day => day.xp_gained - day.xp_lost)), active_days: days.filter(day => day.active).length,
    good_days: days.filter(day => day.ego_winner === 'good').length, days,
  };
}

export function dayReport(user: User, day: Day) {
  const { total, completed } = dayStatus(user, day);
  return {
    day, xp: xpOnDay(user, day), xp_events: rowsOf('xp_events', user, 'AND day=? ORDER BY ts', day).map(xpEventDto), checklist: { total, completed },
    diary: entryOn(user, day), channelings: channelingsOn(user, day), ego_winner: reflectionOf(user, day),
  };
}
