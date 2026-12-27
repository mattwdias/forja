import type { Day, Frequency, Settings, XpEvent } from '../../../../shared/api.types.ts';
import { insert, json, rowsOf } from '../../db/db.ts';
import { dropImage, saveImage } from '../../db/images.ts';
import { applyPreset, findModule, MODULE_PRESETS, modulesOf, setModules } from '../../game/app-modules.ts';
import { AREAS, RULES } from '../../game/catalog.ts';
import { extensionsOf, findApp } from '../../game/extensions.ts';
import { defaultSettings, saveUser, settingsDto, today, userDto, type User, type UserSettings } from '../../game/user.ts';
import { allXp, progressOf } from '../../game/xp.ts';
import { list, oneOf, read, required, text } from '../../http/validate.ts';
import { addDays } from '../../lib/dates.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { clamp, isObject, uid } from '../../lib/util.ts';
import { xpEventDto } from '../calendar/calendar.service.ts';
import { create as createGoal } from '../goals/goals.service.ts';
import { setIdentity } from '../identity/identity.service.ts';

export const profile = (user: User) => ({ user: userDto(user), settings: settingsDto(user) });

type Editable = 'timezone' | 'city' | 'accent_color' | 'background_preset' | 'background_dim' | 'sounds_enabled' | 'paper_diary' | 'notifications' | 'gamification' | 'language'
  | 'good_ego_name' | 'bad_ego_name' | 'good_ego_profile' | 'bad_ego_profile';
export function edit(user: User, { name, ...changes }: Partial<Pick<UserSettings, Editable>> & { name?: string }) {
  if (changes.timezone && !isTimezone(changes.timezone)) throw badRequest('Unknown timezone (use an IANA name like America/Sao_Paulo)');
  if (changes.accent_color && !/^#[0-9a-fA-F]{6}$/.test(changes.accent_color)) throw badRequest('accent_color must be #RRGGBB');
  if (changes.city) changes.city = changes.city.slice(0, 80);
  if (changes.background_dim !== undefined) changes.background_dim = clamp(changes.background_dim, 0.2, 0.95);
  user.name = name ?? user.name;
  Object.assign(user.settings, changes);
  saveUser(user);
  return profile(user);
}
function isTimezone(name: string): boolean {
  try { return !!new Intl.DateTimeFormat('en', { timeZone: name }); } catch { return false; }
}

/* ---------- foto e fundo ---------- */
export type ProfileImage = 'avatar' | 'background';
export function setImage(user: User, kind: ProfileImage, dataUrl: unknown): Settings {
  const id = saveImage(user, kind, dataUrl, 'data_url');
  if (kind === 'background') user.settings.background_preset = 'photo';
  return replaceImage(user, kind, id);
}
/** Sem foto de fundo, volta a que vem com o app. */
export function removeImage(user: User, kind: ProfileImage): Settings {
  if (kind === 'background' && user.settings.background_preset === 'photo') user.settings.background_preset = defaultSettings().background_preset;
  return replaceImage(user, kind, null);
}
function replaceImage(user: User, kind: ProfileImage, id: string | null): Settings {
  dropImage(user.settings[`${kind}_media_id`]);
  user.settings[`${kind}_media_id`] = id;
  saveUser(user);
  return settingsDto(user);
}

export function markTipSeen(user: User, screen: string) {
  user.settings.tips_seen[screen] = true;
  saveUser(user);
  return { tips_seen: user.settings.tips_seen };
}

/* ---------- progresso ---------- */
/** Volta ao nível 1 com uma estrela: o XP de antes deixa de contar no nível. */
export function doPrestige(user: User) {
  const { can_prestige, level } = progressOf(user);
  if (!can_prestige) throw conflict('prestige_unavailable', `Prestige needs level ${RULES.prestige_level} (now ${level}) and fewer than ${RULES.prestige_max} prestiges`);
  user.settings.prestige++;
  user.settings.xp_offset = allXp(user);
  saveUser(user);
  return progressOf(user);
}
export const xpEvents = (user: User, day: Day | undefined, limit: number): XpEvent[] =>
  (day ? rowsOf('xp_events', user, 'AND day=? ORDER BY ts DESC LIMIT ?', day, limit) : rowsOf('xp_events', user, 'ORDER BY ts DESC LIMIT ?', limit)).map(xpEventDto);

/* ---------- módulos ---------- */
export const modulesView = (user: User) => ({
  modules: modulesOf(user), presets: Object.entries(MODULE_PRESETS).map(([id, { name, description, on }]) => ({ id, name, description, modules: on })),
});
function requirePreset(user: User, preset: string): void {
  if (!applyPreset(user, preset)) throw badRequest(`Unknown preset. Use: ${Object.keys(MODULE_PRESETS).join(', ')}`);
}
export function editModules(user: User, { modules, preset }: { modules?: unknown; preset?: string }) {
  if (!modules && !preset) throw badRequest('Send "modules" or "preset"');
  if (preset) requirePreset(user, preset);
  if (modules) {
    if (!isObject(modules)) throw badRequest('"modules" must be an object like {"quests": false}');
    const unknown = Object.keys(modules).filter(id => !findModule(id));
    if (unknown.length) throw badRequest(`Unknown module: ${unknown.join(', ')}`);
    setModules(user, modules);
  }
  saveUser(user);
  return modulesView(user);
}
export function switchModule(user: User, id: string, enabled: boolean) {
  const module = findModule(id);
  if (!module) throw notFound('Module');
  if (module.core) throw badRequest(`"${module.id}" is part of the core and is always on`);
  setModules(user, { [module.id]: enabled });
  saveUser(user);
  return modulesOf(user).find(item => item.id === module.id);
}

/* ---------- extensões ---------- */
export function switchExtension(user: User, id: string, added: boolean) {
  const app = findApp(id);
  if (!app) throw notFound('Extension');
  user.settings.extensions = { ...user.settings.extensions, [app.id]: added };
  saveUser(user);
  return extensionsOf(user).find(extension => extension.id === app.id);
}

/* ---------- primeiro acesso ---------- */
export interface FirstSteps { preset?: string; identity?: unknown; goal?: unknown; vices?: unknown[]; habits?: unknown[] }
/** Começa pelo passo 1 da cadeia: quem a pessoa é e o que ela quer. Os hábitos já vêm com os dias escolhidos: ela ajusta depois, em Hábitos. */
export function onboard(user: User, { preset, identity, goal, vices = [], habits = [] }: FirstSteps) {
  const now = Date.now(), start = today(user);
  if (preset) requirePreset(user, preset);
  if (isObject(identity)) setIdentity(user, read(identity, { who_i_am: text, i_sustain: list, i_reject: list }));
  if (isObject(goal)) createGoal(user, read(goal, { title: required(text), area: oneOf(AREAS), why: text }));
  vices.forEach((name, index) => insert('vices', { id: uid(), user_id: user.id, name: String(name), clean_since: now, focus: index === 0 ? 1 : 0, created_at: now }));
  for (const habit of habits) {
    const { label, frequency = 'daily' } = isObject(habit) ? habit as { label?: string; frequency?: Frequency } : { label: String(habit) };
    insert('habits', {
      id: uid(), user_id: user.id, label: String(label), frequency, times_per_week: frequency === 'times_per_week' ? 3 : null,
      weekdays: json(frequency === 'weekdays' ? [1, 3, 5] : []), start_day: start, created_at: now,
    });
  }
  Object.assign(user.settings, { onboarded: true, start_day: start, last_closed_day: addDays(start, -1) } satisfies Partial<UserSettings>);
  saveUser(user);
  return { onboarded: true };
}
