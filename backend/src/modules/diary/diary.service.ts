import type { Day, DiaryEntry, Emotions } from '../../../../shared/api.types.ts';
import { fromJson, json, rowOf, rowsOf, run } from '../../db/db.ts';
import type { DiaryRow } from '../../db/tables.ts';
import { RULES } from '../../game/catalog.ts';
import { saveUser, today, type User } from '../../game/user.ts';
import { addXp, hasXp, type XpContext } from '../../game/xp.ts';
import { diffDays, isDay, iso } from '../../lib/dates.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';

export const diaryDto = (row: DiaryRow): DiaryEntry => ({
  day: row.day, text: row.text, gratitude: fromJson(row.gratitude, []), milestone: row.milestone, emotions: fromJson(row.emotions, []), updated_at: iso(row.updated_at),
});

/** Os dias que começam com `prefix`: '2026-12', '2026' ou '' (todos). */
export const entries = (user: User, prefix: string): DiaryEntry[] => rowsOf('diary_entries', user, 'AND day LIKE ? ORDER BY day DESC', prefix + '%').map(diaryDto);
export function entryOn(user: User, day: Day): DiaryEntry | null {
  const row = rowOf('diary_entries', user, 'AND day=?', day);
  return row ? diaryDto(row) : null;
}
export function entry(user: User, day: Day): DiaryEntry {
  const found = entryOn(user, day);
  if (!found) throw notFound('Diary entry');
  return found;
}

export interface DiaryInput { text: string; gratitude?: unknown[]; milestone?: string; emotions?: unknown[] }
/** Escreve ou reescreve um dia. Só a entrada nova de hoje dá XP. */
export function write(xp: XpContext, day: Day, input: DiaryInput): DiaryEntry {
  const { user } = xp, now = today(user);
  if (!isDay(day)) throw badRequest('day must be YYYY-MM-DD');
  const age = diffDays(day, now);
  if (age < 0) throw badRequest('Cannot write in the future');
  if (age > RULES.diary_backfill_days) throw conflict('too_old', `Only the last ${RULES.diary_backfill_days} days can be written`);
  const isNew = !entryOn(user, day), ref = 'diary:' + day;
  save(user, day, input);
  if (isNew && age === 0 && !user.settings.paper_diary && !hasXp(user, ref)) addXp(xp, RULES.diary_written, 'Escreveu no diário', 'mind', { ref });
  return entry(user, day);
}
/** Troca só o texto do dia; gratidão, marco e emoções ficam. */
export function writeText(user: User, day: Day, text: string): void {
  run('INSERT INTO diary_entries (user_id,day,text,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET text=excluded.text, updated_at=excluded.updated_at', user.id, day, text, Date.now());
}
function save(user: User, day: Day, { text, gratitude = [], milestone = '', emotions = [] }: DiaryInput): void {
  run(`INSERT INTO diary_entries (user_id,day,text,gratitude,milestone,emotions,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,day)
       DO UPDATE SET text=excluded.text, gratitude=excluded.gratitude, milestone=excluded.milestone, emotions=excluded.emotions, updated_at=excluded.updated_at`,
    user.id, day, text, json(gratitude.map(String).slice(0, 3)), milestone, json(emotions.map(String)), Date.now());
}

export function setEmotions(user: User, groups: Partial<Record<keyof Emotions, unknown[]>>): Emotions {
  user.settings.emotions = { ...user.settings.emotions, ...groups as Partial<Emotions> };
  saveUser(user);
  return user.settings.emotions;
}
