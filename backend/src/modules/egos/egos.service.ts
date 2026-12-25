import type { Day, EgoReflectionDto, EgoSide } from '../../../../shared/api.types.ts';
import { all, run } from '../../db/db.ts';
import { RULES } from '../../game/catalog.ts';
import { egoVotes, reflectionOf } from '../../game/egos.ts';
import { saveUser, today, type User } from '../../game/user.ts';
import { addXp, type XpContext } from '../../game/xp.ts';
import { iso } from '../../lib/dates.ts';

export function scoreboard(user: User) {
  const day = today(user), { good, bad, votes } = egoVotes(user, day);
  return {
    day, good_name: user.settings.good_ego_name, bad_name: user.settings.bad_ego_name, good_votes: good, bad_votes: bad,
    leading: good === bad ? 'tie' : good > bad ? 'good' : 'bad',
    timeline: votes.map(({ side, ts, what }) => ({ side, at: iso(ts), what })), reflection: reflectionOf(user, day),
  };
}
export const reflections = (user: User, limit: number) => all<EgoReflectionDto>('SELECT day, winner FROM ego_reflections WHERE user_id=? ORDER BY day DESC LIMIT ?', user.id, limit);

/** A primeira reflexão do dia dá XP; trocar depois, não. */
export function reflect(xp: XpContext, winner: EgoSide): { day: Day; winner: EgoSide } {
  const { user } = xp, day = today(user), isFirst = !reflectionOf(user, day);
  run('INSERT INTO ego_reflections (user_id,day,winner) VALUES (?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET winner=excluded.winner', user.id, day, winner);
  if (isFirst) addXp(xp, RULES.ego_reflection, 'Reflexão do dia', 'egos', { ref: 'reflection:' + day });
  return { day, winner };
}

export function describe(user: User, { good_name, bad_name, good_profile, bad_profile }: { good_name?: string; bad_name?: string; good_profile?: string; bad_profile?: string }) {
  const { settings } = user;
  settings.good_ego_name = good_name ?? settings.good_ego_name;
  settings.bad_ego_name = bad_name ?? settings.bad_ego_name;
  settings.good_ego_profile = good_profile ?? settings.good_ego_profile;
  settings.bad_ego_profile = bad_profile ?? settings.bad_ego_profile;
  saveUser(user);
  return { good_name: settings.good_ego_name, bad_name: settings.bad_ego_name, good_profile: settings.good_ego_profile, bad_profile: settings.bad_ego_profile };
}
