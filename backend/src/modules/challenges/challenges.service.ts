import type { ChallengeDto } from '../../../../shared/api.types.ts';
import { fromJson, insert, json, owned, rowOf, rowsOf, update } from '../../db/db.ts';
import type { ChallengeRow } from '../../db/tables.ts';
import { CHALLENGES, RULES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addXp, hasXp, undoXp, type XpContext } from '../../game/xp.ts';
import { iso } from '../../lib/dates.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

const isComplete = (rules: boolean[]) => rules.length > 0 && rules.every(Boolean);
const definitionOf = (slug: string) => CHALLENGES.find(challenge => challenge.slug === slug);

export function challengeDto(row: ChallengeRow): ChallengeDto {
  const definition = definitionOf(row.slug), checks = fromJson(row.checks, {});
  return {
    id: row.id, slug: row.slug, name: definition?.name, total_days: definition?.days, rules: definition?.rules, start_day: row.start_day, status: row.status,
    days_completed: Object.values(checks).filter(isComplete).length, checks, finished_at: iso(row.finished_at),
  };
}
const challenge = (user: User, id: string): ChallengeDto => challengeDto(owned('challenges', id, user));
const activeOf = (user: User) => rowOf('challenges', user, "AND status='active'");
function requireActive(user: User): ChallengeRow {
  const active = activeOf(user);
  if (!active) throw notFound('Active challenge');
  return active;
}

export function overview(user: User) {
  const active = activeOf(user);
  return {
    catalog: CHALLENGES, active: active ? challengeDto(active) : null,
    completed: rowsOf('challenges', user, "AND status='completed' ORDER BY finished_at DESC").map(challengeDto),
  };
}
/** Um desafio por vez. */
export function start(user: User, slug: string): ChallengeDto {
  if (!definitionOf(slug)) throw notFound('Challenge');
  if (activeOf(user)) throw conflict('challenge_active', 'There is already an active challenge. Quit it first: POST /api/challenges/active/quit');
  const id = uid();
  insert('challenges', { id, user_id: user.id, slug, start_day: today(user) });
  return challenge(user, id);
}
/** Marca ou desmarca uma regra hoje. O dia completo dá XP, e o último dia conclui o desafio. */
export function toggleRule(xp: XpContext, index: number): ChallengeDto {
  const { user } = xp, active = requireActive(user), { rules, days, name } = definitionOf(active.slug)!, now = today(user);
  if (!(index in rules)) throw notFound('Rule');
  const checks = fromJson(active.checks, {}), day = checks[now] ??= rules.map(() => false), ref = `challenge:${active.id}:${now}`;
  day[index] = !day[index];
  if (isComplete(day)) {
    if (!hasXp(user, ref)) addXp(xp, RULES.challenge_day_completed, 'Dia de desafio cumprido', 'challenge', { ref });
  } else undoXp(xp, ref);
  update('challenges', active.id, { checks: json(checks) });
  if (Object.values(checks).filter(isComplete).length >= days) {
    update('challenges', active.id, { status: 'completed', finished_at: Date.now() });
    addXp(xp, RULES.challenge_completed, 'Desafio concluído: ' + name, 'challenge');
  }
  return challenge(user, active.id);
}
export function quit(user: User) {
  const { id, slug } = requireActive(user);
  update('challenges', id, { status: 'quit', finished_at: Date.now() });
  return { quit: slug };
}
