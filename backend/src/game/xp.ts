// XP, níveis e o que cada requisição rendeu. Tudo que dá ou tira XP passa por addXp, venha do app ou de um agente.
import type { Day, Effects, Pillar, Progress } from '../../../shared/api.types.ts';
import { exists, insert, one, remove, rowOf, value } from '../db/db.ts';
import type { XpRow } from '../db/tables.ts';
import { sum, uid } from '../lib/util.ts';
import { checkBadges, type Badge } from './badges.ts';
import { RULES, TIERS } from './catalog.ts';
import { today, type User } from './user.ts';

/** Junta o XP e as medalhas de uma requisição, para contar à pessoa no fim (effects). */
export interface XpContext { user: User; events: Pick<XpRow, 'amount' | 'reason' | 'pillar'>[]; badges: Pick<Badge, 'id' | 'name' | 'rarity'>[]; levelBefore: number }

export const startXp = (user: User): XpContext => ({ user, events: [], badges: [], levelBefore: levelOf(totalXp(user)).level });

export function effectsOf(context: XpContext): Effects {
  checkBadges(context);
  const { events, badges, levelBefore, user } = context, after = levelOf(totalXp(user));
  return {
    xp_events: events.map(({ amount, reason, pillar }) => ({ amount, reason, pillar })),
    xp_delta: sum(events.map(event => event.amount)),
    new_badges: badges.map(({ id, name, rarity }) => ({ id, name, rarity })),
    level: after.level, total_xp: after.total,
    level_up: after.level > levelBefore ? { from: levelBefore, to: after.level } : null,
  };
}

/** Para o que pode ser refeito (saveLate, em http/store.ts): cada tentativa parte do XP que já havia, sem somar o da anterior. */
export function redoable<T>(context: XpContext, work: () => T): () => T {
  const { events, badges } = context;
  return () => { Object.assign(context, { events: [...events], badges: [...badges] }); return work(); };
}

/* ---------- total e nível ---------- */
export const allXp = (user: User): number => value<number>('SELECT COALESCE(SUM(amount),0) FROM xp_events WHERE user_id = ?', user.id) ?? 0;
/** O XP desde o último prestígio. */
export const totalXp = (user: User): number => Math.max(0, allXp(user) - (user.settings.xp_offset || 0));

const xpToNext = (level: number): number => 50 + (level - 1) * 25;
export function levelOf(total: number) {
  let level = 1, rest = total;
  while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
  return { level, xp_in_level: rest, xp_for_next_level: xpToNext(level), percent: Math.round(rest / xpToNext(level) * 100), total };
}

export function progressOf(user: User): Progress {
  const { prestige, streak, xp_offset } = user.settings, level = levelOf(totalXp(user));
  return {
    ...level, tier: TIERS.findLast(tier => level.level >= tier.level)!.name,
    prestige, can_prestige: level.level >= RULES.prestige_level && prestige < RULES.prestige_max,
    streak: { current: streak.current, best: streak.best, shields: streak.shields, shield_max: RULES.shield_max, at_risk: !!streak.missed && streak.current > 0 }, xp_offset,
  };
}

export function xpOnDay(user: User, day: Day): { gained: number; lost: number; net: number } {
  const { gained, lost } = one<{ gained: number; lost: number }>(
    'SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount END),0) gained, COALESCE(-SUM(CASE WHEN amount<0 THEN amount END),0) lost FROM xp_events WHERE user_id=? AND day=?', user.id, day)!;
  return { gained, lost, net: gained - lost };
}

/* ---------- dar, tirar e desfazer ---------- */
interface XpOptions {
  /** chave para desfazer depois (ex.: habit:<id>:<dia>) */
  ref?: string;
  day?: Day;
  ts?: number;
  /** não aparece nos efeitos da requisição */
  silent?: boolean;
}
/**
 * Perda de XP respeita o teto do dia; no teto, nada acontece. Sem gamificação nada é descontado: o que a pessoa registrou
 * (recaída, quest abandonada) fica no histórico valendo 0, e as perdas do fechamento do dia nem entram.
 */
export function addXp({ user, events }: XpContext, amount: number, reason: string, pillar: Pillar, { ref, day = today(user), ts = Date.now(), silent }: XpOptions = {}): void {
  if (amount < 0 && !user.settings.gamification) {
    if (silent) return;
    amount = 0;
  } else if (amount < 0) {
    const room = RULES.daily_loss_cap - xpOnDay(user, day).lost;
    if (room <= 0) return;
    amount = Math.max(amount, -room);
  }
  insert('xp_events', { id: uid(), user_id: user.id, ts, day, amount, reason, pillar, ref: ref ?? null });
  if (!silent && amount) events.push({ amount, reason, pillar });
}
export function undoXp({ user, events }: XpContext, ref: string): void {
  const event = rowOf('xp_events', user, 'AND ref=?', ref);
  if (!event) return;
  remove('xp_events', event.id);
  if (event.amount) events.push({ amount: -event.amount, reason: 'Desfeito: ' + event.reason, pillar: event.pillar });
}
export const hasXp = (user: User, ref: string): boolean => exists('SELECT 1 FROM xp_events WHERE user_id=? AND ref=?', user.id, ref);
