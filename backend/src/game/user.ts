// A pessoa da requisição: a linha de users com as configurações abertas. Mudou algo em user.settings? Chame saveUser().
import type { Emotions, Identity, MusicSettings, Settings, ShortsSettings, UserDto } from '../../../shared/api.types.ts';
import { fromJson, one, update } from '../db/db.ts';
import type { ApiToken, UserTable } from '../db/tables.ts';
import { dayKey, iso } from '../lib/dates.ts';
import type { Lang } from '../lib/lang.ts';
import { currentName, moduleStates } from './app-modules.ts';
import { identityOf } from './identity.ts';

export interface StoredMusic extends MusicSettings { v: number }
export interface ShortsState { remaining_ms: number | null; locked_until: number; deck: string[]; seen: string[] }
/** O que fica em users.settings (JSON). */
export interface UserSettings {
  timezone: string; modules: Record<string, boolean>;
  /** o que a pessoa adicionou ou tirou do menu (game/extensions.ts) */
  extensions: Partial<Record<string, boolean>>;
  accent_color: string; background_preset: string; background_dim: number;
  avatar_media_id: string | null; background_media_id: string | null; sounds_enabled: boolean; paper_diary: boolean; notifications: boolean;
  gamification: boolean; language: Lang | null; prestige: number; xp_offset: number; good_ego_name: string; bad_ego_name: string; good_ego_profile: string; bad_ego_profile: string;
  start_day: string | null; last_closed_day: string | null; city: string;
  shorts: ShortsSettings; shorts_state: ShortsState; music: StoredMusic; identity: Identity; emotions: Emotions;
  /** missed: o último dia com itens fechou incompleto */
  streak: { current: number; best: number; shields: number; missed?: boolean }; shield_log: { day: string; type: 'earned' | 'used' }[];
  tips_seen: Record<string, boolean>; onboarded: boolean;
  /** dia em que o roteiro já abriu a conversa */
  roteiro_day?: string;
}
export interface User extends Omit<UserTable, 'settings'> {
  settings: UserSettings;
  /** o token desta requisição */
  token?: ApiToken;
}

/** A música de fundo do app. MUSIC_VERSION sobe quando ela muda para todo mundo: cada conta troca a lista pela faixa nova, uma vez. */
const MUSIC_TRACK = { video_id: 'iDyWWtY-Xaw', title: 'A classical mix for a prince building his empire', artist: 'Resonance Reverie' };
const MUSIC_VERSION = 2;

export function defaultSettings(timezone?: string): UserSettings {
  return {
    timezone: timezone || 'America/Sao_Paulo', modules: {}, extensions: {}, accent_color: '#ffffff', background_preset: 'estacao', background_dim: 0.6,
    avatar_media_id: null, background_media_id: null, sounds_enabled: true, paper_diary: false, notifications: true,
    gamification: false, language: null, prestige: 0, xp_offset: 0, good_ego_name: 'Titã', bad_ego_name: 'Sombra', good_ego_profile: '', bad_ego_profile: '',
    start_day: null, last_closed_day: null, city: '',
    shorts: { enabled: true, minutes: 5, cooldown_hours: 1, deck_size: 200 },
    shorts_state: { remaining_ms: null, locked_until: 0, deck: [], seen: [] },
    music: { enabled: false, volume: 40, tracks: [{ ...MUSIC_TRACK }], v: MUSIC_VERSION },
    identity: { who_i_am: '', i_sustain: [], i_reject: [] },
    emotions: {
      cultivate: ['Calma', 'Gratidão', 'Confiança', 'Alegria', 'Foco'], observe: ['Ansiedade', 'Tédio', 'Cansaço', 'Solidão'], reduce: ['Raiva', 'Culpa', 'Vergonha', 'Inveja'],
    },
    streak: { current: 0, best: 0, shields: 0 }, shield_log: [], tips_seen: {}, onboarded: false,
  };
}

export function loadUser(id: string): User | null {
  const row = one<UserTable>('SELECT * FROM users WHERE id = ?', id);
  return row ? openUser(row) : null;
}
function openUser(row: UserTable): User {
  const settings = { ...defaultSettings(), ...fromJson<Partial<UserSettings>>(row.settings, {}) };
  settings.modules = withCurrentNames(settings.modules);
  settings.tips_seen = withCurrentNames(settings.tips_seen);
  settings.music = currentMusic(settings.music);
  settings.identity = identityOf(settings.identity);
  return { ...row, settings };
}
/** As telas e os módulos passaram a ter nome em inglês: converte o que foi salvo com os nomes antigos. */
const withCurrentNames = (saved: Record<string, boolean> | null): Record<string, boolean> =>
  Object.fromEntries(Object.entries(saved ?? {}).map(([id, value]) => [currentName(id), value]));

/** Antes havia uma faixa só, em video_id/title/artist; hoje é uma lista. */
function currentMusic(saved: Partial<StoredMusic> & { video_id?: string; title?: string; artist?: string } | null): StoredMusic {
  const { video_id, title = '', artist = '', ...music } = { enabled: false, volume: 40, ...saved };
  if ((music.v ?? 0) < MUSIC_VERSION) return { ...music, tracks: [{ ...MUSIC_TRACK }], v: MUSIC_VERSION };
  const tracks = Array.isArray(music.tracks) ? music.tracks : video_id ? [{ video_id, title, artist }] : [{ ...MUSIC_TRACK }];
  return { ...music, tracks, v: music.v! };
}

export const saveUser = (user: User): void => update('users', user.id, { settings: JSON.stringify(user.settings), name: user.name });
export const today = (user: User): string => dayKey(user.settings.timezone);

/* ---------- formato da API ---------- */
export const mediaUrl = (id: string | null | undefined): string | null => id ? `/media/${id}` : null;
export const userDto = (user: UserTable | User): UserDto =>
  ({ id: user.id, email: user.email, name: user.name, email_verified: !!user.email_verified_at, created_at: iso(user.created_at) });

export function settingsDto(user: User): Settings {
  const { settings } = user;
  return {
    timezone: settings.timezone, accent_color: settings.accent_color, background_preset: settings.background_preset, background_dim: settings.background_dim,
    avatar_url: mediaUrl(settings.avatar_media_id), background_url: mediaUrl(settings.background_media_id),
    sounds_enabled: settings.sounds_enabled, paper_diary: settings.paper_diary, notifications: settings.notifications, gamification: settings.gamification, language: settings.language,
    good_ego_name: settings.good_ego_name, bad_ego_name: settings.bad_ego_name, good_ego_profile: settings.good_ego_profile, bad_ego_profile: settings.bad_ego_profile,
    city: settings.city || '', identity: settings.identity, emotions: settings.emotions, modules: moduleStates(user), music: settings.music, shorts: settings.shorts,
    tips_seen: settings.tips_seen, onboarded: !!settings.onboarded, start_day: settings.start_day, last_closed_day: settings.last_closed_day,
  };
}
