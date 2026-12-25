import type { ChannelingDto, Day } from '../../../../shared/api.types.ts';
import { insert, owned, rowsOf } from '../../db/db.ts';
import type { ChannelingRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addXp, type XpContext } from '../../game/xp.ts';
import { dayKey, iso } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

export const channelingDto = (row: ChannelingRow): ChannelingDto => ({
  id: row.id, vice_id: row.vice_id || null, at: iso(row.ts), ts: row.ts, breathing_minutes: row.breathing_minutes, urge_before: row.urge_before, urge_after: row.urge_after,
  reason: row.reason, action: row.action, note: row.note,
});

export const latest = (user: User, limit: number): ChannelingDto[] => rowsOf('channelings', user, 'ORDER BY ts DESC LIMIT ?', limit).map(channelingDto);
export const channelingsOn = (user: User, day: Day): ChannelingDto[] =>
  rowsOf('channelings', user).filter(row => dayKey(user.settings.timezone, new Date(row.ts)) === day).map(channelingDto);

export interface ChannelingInput { urge_before: number; urge_after: number; action: string; breathing_minutes?: number; reason?: string; note?: string; vice_id?: string }
/** A primeira do dia dá XP. */
export function create(xp: XpContext, input: ChannelingInput): ChannelingDto {
  const { user } = xp, id = uid();
  if (input.vice_id) owned('vices', input.vice_id, user);
  if ([input.urge_before, input.urge_after].some(urge => urge < 0 || urge > 10)) throw badRequest('urge_before and urge_after must be 0..10');
  const isFirst = !channelingsOn(user, today(user)).length;
  insert('channelings', { ...input, id, user_id: user.id, ts: Date.now() });
  if (isFirst) addXp(xp, RULES.first_channeling_of_day, 'Canalização', 'channeling');
  return channelingDto(owned('channelings', id, user));
}
