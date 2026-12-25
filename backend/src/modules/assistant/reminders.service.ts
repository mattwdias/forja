import type { ReminderDto } from '../../../../shared/api.types.ts';
import { insert, owned, remove, rowsOf, update } from '../../db/db.ts';
import type { ReminderRow } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { iso, MINUTE } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';
import { describeWhen, parseWhen } from '../../lib/when.ts';

export const reminderDto = (user: User, row: ReminderRow): ReminderDto => ({
  id: row.id, text: row.text, due_at: iso(row.due_at), due_ts: row.due_at, when: describeWhen(row.due_at, user.settings.timezone),
  overdue: !!row.due_at && !row.done_at && row.due_at < Date.now(), source: row.source, notified_at: iso(row.notified_at), done_at: iso(row.done_at), created_at: iso(row.created_at),
});
const reminder = (user: User, id: string): ReminderDto => reminderDto(user, owned('reminders', id, user));

const FILTERS: Record<string, string> = { pending: 'AND done_at IS NULL', done: 'AND done_at IS NOT NULL', all: '' };
/** onlyDue: só os que já venceram e ainda não foram avisados. */
export function reminders(user: User, status = 'pending', onlyDue = false): ReminderDto[] {
  const rows = rowsOf('reminders', user, `${FILTERS[status] ?? FILTERS.pending} ORDER BY done_at IS NOT NULL, due_at IS NULL, due_at, created_at`);
  return rows.filter(row => !onlyDue || (row.due_at && row.due_at <= Date.now() && !row.notified_at && !row.done_at)).map(row => reminderDto(user, row));
}

function parseIso(date: unknown): number {
  const time = Date.parse(String(date));
  if (isNaN(time)) throw badRequest('due_at must be an ISO date');
  return time;
}
const notUnderstood = (when: string) => badRequest(`Could not understand "when": ${when}`);

/** A data vem em due_at, em "when" ou no meio do próprio texto ("ligar pro dentista amanhã às 10h"). */
export function create(user: User, { text, when, due_at, source = 'app' }: { text: string; when?: string; due_at?: string; source?: string }): ReminderDto {
  const id = uid(), spoken = due_at ? null : parseWhen(`${text} ${when ?? ''}`, user.settings.timezone), due = due_at ? parseIso(due_at) : spoken!.due_at;
  if (when && !due) throw notUnderstood(when);
  insert('reminders', { id, user_id: user.id, text: spoken?.text || text, due_at: due, source, created_at: Date.now() });
  return reminder(user, id);
}
/** due_at null tira a hora. Mudou a hora, avisa de novo. */
export function edit(user: User, id: string, { text, when, due_at }: { text?: string; when?: string; due_at?: unknown }): ReminderDto {
  const before = owned('reminders', id, user);
  let due = before.due_at;
  if (due_at === null) due = null;
  else if (due_at) due = parseIso(due_at);
  else if (when) {
    due = parseWhen(when, user.settings.timezone).due_at;
    if (!due) throw notUnderstood(when);
  }
  update('reminders', id, { text, due_at: due, notified_at: due === before.due_at ? undefined : null });
  return reminder(user, id);
}
export function mark(user: User, id: string, changes: Pick<Partial<ReminderRow>, 'done_at' | 'notified_at' | 'due_at'>): ReminderDto {
  update('reminders', owned('reminders', id, user).id, changes);
  return reminder(user, id);
}
export const snooze = (user: User, id: string, minutes = 10): ReminderDto => mark(user, id, { due_at: Date.now() + minutes * MINUTE, notified_at: null });
export function destroy(user: User, id: string) {
  remove('reminders', owned('reminders', id, user).id);
  return { deleted: id };
}
