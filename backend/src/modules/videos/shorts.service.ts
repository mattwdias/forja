// Shorts com freio de tempo: um baralho finito e um orçamento que conta só reprodução (o app manda os segundos assistidos).
// Zerou, bloqueia por cooldown_hours. Fica no servidor, então vale em qualquer aparelho e não some limpando o navegador.
import type { ShortDto, ShortsSession, ShortsSettings } from '../../../../shared/api.types.ts';
import { saveUser, type ShortsState, type User } from '../../game/user.ts';
import { HOUR, iso, MINUTE } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { clamp } from '../../lib/util.ts';
import { shorts, videoDto, type FullVideo } from './videos.service.ts';

const SEEN_MAX = 300;
type OpenState = ShortsState & { remaining_ms: number };

/** O estado de agora: se o bloqueio venceu, começa uma sessão nova. */
function currentState(user: User): OpenState {
  const { shorts: rules, shorts_state: saved } = user.settings, budget = rules.minutes * MINUTE;
  const expired = saved.locked_until > 0 && saved.locked_until <= Date.now();
  const state: OpenState = expired ? { ...saved, locked_until: 0, deck: [], remaining_ms: budget } : { ...saved, remaining_ms: saved.remaining_ms ?? budget };
  user.settings.shorts_state = state;
  return state;
}

export function session(user: User, withDeck = true): ShortsSession {
  const state = currentState(user), { enabled, minutes, cooldown_hours } = user.settings.shorts, wait = state.locked_until - Date.now(), locked = wait > 0;
  const result: ShortsSession = {
    enabled, budget_minutes: minutes, cooldown_hours, remaining_seconds: Math.ceil(state.remaining_ms / 1000),
    locked, locked_until: locked ? iso(state.locked_until) : null, unlock_in_minutes: locked ? Math.ceil(wait / MINUTE) : 0,
  };
  if (withDeck && !locked && enabled) result.deck = deckOf(user, state);
  saveUser(user);
  return result;
}
export function consume(user: User, seconds: number): ShortsSession {
  const state = currentState(user);
  if (state.locked_until <= Date.now()) {
    state.remaining_ms = Math.max(0, state.remaining_ms - clamp(seconds, 0, 120) * 1000);
    if (!state.remaining_ms) state.locked_until = Date.now() + user.settings.shorts.cooldown_hours * HOUR;
  }
  return session(user, false);
}
export function markSeen(user: User, youtubeId: string) {
  const state = currentState(user);
  state.seen = [...state.seen.filter(id => id !== youtubeId), youtubeId].slice(-SEEN_MAX);
  saveUser(user);
  return { seen: youtubeId };
}
export function configure(user: User, changes: Partial<ShortsSettings>): ShortsSession {
  const { minutes, cooldown_hours, deck_size } = changes, { settings } = user, before = settings.shorts.minutes;
  if (minutes !== undefined && !(minutes >= 1 && minutes <= 120)) throw badRequest('minutes must be 1..120');
  if (cooldown_hours !== undefined && !(cooldown_hours >= 0 && cooldown_hours <= 48)) throw badRequest('cooldown_hours must be 0..48');
  if (deck_size !== undefined && !(deck_size >= 1 && deck_size <= 500)) throw badRequest('deck_size must be 1..500');
  settings.shorts = { ...settings.shorts, ...changes };
  const state = currentState(user);
  if (minutes && minutes !== before && !state.locked_until) state.remaining_ms = Math.min(state.remaining_ms + (minutes - before) * MINUTE, minutes * MINUTE);
  if (deck_size) state.deck = [];
  return session(user, false);
}

/* ---------- baralho ---------- */
function deckOf(user: User, state: OpenState): ShortDto[] {
  const available = shorts(user), byId = new Map(available.map(video => [video.youtube_id, video])), seen = new Set(state.seen);
  let deck = state.deck.map(id => byId.get(id)).filter(video => video !== undefined);
  if (!deck.length) {
    deck = newDeck(available, seen, user.settings.shorts.deck_size);
    state.deck = deck.map(video => video.youtube_id);
  }
  return deck.map(video => ({ ...videoDto(video), seen: seen.has(video.youtube_id) }));
}
/** Os não vistos primeiro, intercalando canais: nada de três seguidos do mesmo. */
function newDeck(available: FullVideo[], seen: Set<string>, size: number): FullVideo[] {
  const byChannel = [...Map.groupBy(available, video => video.channel_name).values()].map(shuffle), line: FullVideo[] = [];
  for (let turn = 0; byChannel.some(videos => videos[turn]); turn++) for (const videos of byChannel) if (videos[turn]) line.push(videos[turn]!);
  const isSeen = (video: FullVideo) => seen.has(video.youtube_id);
  return [...line.filter(video => !isSeen(video)), ...line.filter(isSeen)].slice(0, size);
}
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}
