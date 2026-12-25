import type { Day, RoutineBlockDto } from '../../../../shared/api.types.ts';
import { fromJson, insert, json, owned, remove, rowsOf, update } from '../../db/db.ts';
import type { RoutineBlockRow } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { isWeekdayList } from '../../http/validate.ts';
import { weekday } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

export const blockDto = (row: RoutineBlockRow): RoutineBlockDto => ({
  id: row.id, name: row.name, start: row.start, end: row.end, category: row.category, weekdays: fromJson(row.weekdays, []), goal_id: row.goal_id, action_id: row.action_id,
});
const block = (user: User, id: string): RoutineBlockDto => blockDto(owned('routine_blocks', id, user));

export const blocks = (user: User): RoutineBlockDto[] => rowsOf('routine_blocks', user, 'ORDER BY start').map(blockDto);
export const blocksOn = (user: User, day: Day): RoutineBlockDto[] => blocks(user).filter(({ weekdays }) => weekdays.includes(weekday(day)));

type BlockInput = Partial<Pick<RoutineBlockDto, 'name' | 'start' | 'end' | 'category' | 'goal_id' | 'action_id'>> & { weekdays?: unknown[] };
function validate({ start, end, weekdays }: BlockInput) {
  if (end! <= start!) throw badRequest('end must be after start');
  if (!isWeekdayList(weekdays)) throw badRequest('weekdays must be a non-empty array of 0..6 (0 = Sunday)');
}

export function create(user: User, { weekdays, ...fields }: BlockInput & { name: string; start: string; end: string; weekdays: unknown[] }): RoutineBlockDto {
  validate({ ...fields, weekdays });
  const id = uid();
  insert('routine_blocks', { ...fields, id, user_id: user.id, weekdays: json(weekdays as number[]) });
  return block(user, id);
}
export function edit(user: User, id: string, { weekdays, ...changes }: BlockInput): RoutineBlockDto {
  const current = block(user, id);
  validate({ ...current, ...changes, weekdays: weekdays ?? current.weekdays });
  update('routine_blocks', id, { ...changes, ...(weekdays ? { weekdays: json(weekdays as number[]) } : {}) });
  return block(user, id);
}
export function destroy(user: User, id: string) {
  remove('routine_blocks', owned('routine_blocks', id, user).id);
  return { deleted: id };
}
