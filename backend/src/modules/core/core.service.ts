import type { Catalog, HabitLog, StateDto } from '../../../../shared/api.types.ts';
import { all, column, insert, rowsOf, run } from '../../db/db.ts';
import { USER_TABLES, type Table } from '../../db/tables.ts';
import { MODULE_PRESETS, MODULES } from '../../game/app-modules.ts';
import { extensionsOf } from '../../game/extensions.ts';
import { badgesOf } from '../../game/badges.ts';
import { CHALLENGES, CHANNELING_ACTIONS, FINANCE_CATEGORIES, LIFE_AREAS, QUEST_CATEGORIES, RULES } from '../../game/catalog.ts';
import { allHabits } from '../../game/habits.ts';
import { defaultSettings, saveUser, settingsDto, today, userDto, type User } from '../../game/user.ts';
import { progressOf } from '../../game/xp.ts';
import { loadMedia } from '../../http/store.ts';
import { DAY, nowHM } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { isObject } from '../../lib/util.ts';
import { reminderDto } from '../assistant/reminders.service.ts';
import { xpEventDto } from '../calendar/calendar.service.ts';
import { challengeDto } from '../challenges/challenges.service.ts';
import { channelingDto } from '../channelings/channelings.service.ts';
import { diaryDto } from '../diary/diary.service.ts';
import { entryDto, recurring, savings } from '../finance/finance.service.ts';
import { goalDto } from '../goals/goals.service.ts';
import { weekDto } from '../goals/weeks.service.ts';
import { hasHiddenNotes, requireVault } from '../notes/vault.service.ts';
import { hasCourseSecrets } from '../videos/videos.service.ts';
import { questDto } from '../quests/quests.service.ts';
import { blockDto } from '../routine/routine.service.ts';
import { vices } from '../vices/vices.service.ts';
import { visionDto } from '../vision-board/vision-board.service.ts';
import { planDto, sessionDto } from '../workouts/workouts.service.ts';

/** As listas fixas que o app mostra. */
export const CATALOG_LISTS: Catalog = {
  modules: MODULES, module_presets: MODULE_PRESETS, challenges: CHALLENGES, channeling_actions: CHANNELING_ACTIONS, finance_categories: FINANCE_CATEGORIES,
  quest_categories: QUEST_CATEGORIES, life_areas: LIFE_AREAS,
};

/** Tudo de uma vez, menos vídeos e notas: é o que o app web carrega ao abrir. */
export const fullState = (user: User): StateDto => ({
  user: userDto(user), settings: settingsDto(user), progress: progressOf(user), today: today(user), now: nowHM(user.settings.timezone), rules: RULES, catalog: CATALOG_LISTS, extensions: extensionsOf(user),
  xp_events: rowsOf('xp_events', user, 'ORDER BY ts').map(xpEventDto),
  habits: allHabits(user),
  habit_logs: all<HabitLog>('SELECT habit_id, day, value FROM habit_logs WHERE user_id=?', user.id),
  combos: column<string>('SELECT day FROM combos WHERE user_id=?', user.id),
  diary: rowsOf('diary_entries', user, 'ORDER BY day').map(diaryDto),
  quests: rowsOf('quests', user, 'ORDER BY created_at').map(questDto),
  vices: vices(user),
  routine_blocks: rowsOf('routine_blocks', user).map(blockDto),
  reminders: rowsOf('reminders', user, 'AND (done_at IS NULL OR done_at > ?) ORDER BY due_at IS NULL, due_at', Date.now() - DAY).map(row => reminderDto(user, row)),
  challenges: rowsOf('challenges', user, 'ORDER BY start_day').map(challengeDto),
  channelings: rowsOf('channelings', user, 'ORDER BY ts').map(channelingDto),
  workout_plans: rowsOf('workout_plans', user).map(planDto),
  workout_sessions: rowsOf('workout_sessions', user, 'ORDER BY ts').map(sessionDto),
  finance: { entries: rowsOf('finance_entries', user, 'ORDER BY day').map(entryDto), recurring: recurring(user), savings_goals: savings(user) },
  ego_reflections: rowsOf('ego_reflections', user).map(({ day, winner }) => ({ day, winner })),
  badges: badgesOf(user),
  goals: rowsOf('goals', user, 'ORDER BY created_at').map(goalDto),
  weekly_plans: rowsOf('weekly_plans', user, 'ORDER BY week_start').map(weekDto),
  vision_items: rowsOf('vision_items', user, 'ORDER BY position, created_at').map(visionDto),
});

/* ---------- backup ---------- */
/** As imagens vão em base64. Com notas no cofre, ou login de curso guardado, pede o cofre aberto: o backup leva o conteúdo deles. */
export async function exportData(user: User) {
  if (hasHiddenNotes(user) || hasCourseSecrets(user)) requireVault(user);
  await loadMedia(column<string>('SELECT id FROM media WHERE user_id=?', user.id));
  const tables = Object.fromEntries(USER_TABLES.map(table => [table, table === 'media'
    ? rowsOf('media', user).map(row => ({ ...row, data: row.data.toString('base64') }))
    : rowsOf(table, user)]));
  return { exported_at: new Date().toISOString(), user: userDto(user), settings: user.settings, tables };
}

export function importData(user: User, { tables, settings }: Record<string, unknown>) {
  if (!isObject(tables)) throw badRequest('Body must be the JSON from GET /api/export');
  wipe(user);
  for (const table of USER_TABLES.toReversed()) {
    const rows = tables[table], columns = columnsOf(table);
    for (const row of Array.isArray(rows) ? rows.filter(isObject) : []) insert(table, { ...fromBackup(table, row, columns), user_id: user.id });
  }
  if (isObject(settings)) {
    user.settings = { ...defaultSettings(), ...settings };
    saveUser(user);
  }
  return { imported: true };
}
const columnsOf = (table: Table) => new Set(column<string>('SELECT name FROM pragma_table_info(?)', table));
/** Só as colunas que existem: os nomes vêm do arquivo enviado e entram no SQL. */
function fromBackup(table: Table, row: Record<string, unknown>, columns: Set<string>): Record<string, unknown> {
  const known = Object.fromEntries(Object.entries(row).filter(([name]) => columns.has(name)));
  return table === 'media' ? { ...known, data: Buffer.from(String(row.data ?? ''), 'base64') } : known;
}

export const wipe = (user: User): void => USER_TABLES.forEach(table => run(`DELETE FROM ${table} WHERE user_id=?`, user.id));
export function wipeAndReset(user: User) {
  wipe(user);
  user.settings = { ...defaultSettings(user.settings.timezone), language: user.settings.language };
  saveUser(user);
  return { wiped: true };
}
