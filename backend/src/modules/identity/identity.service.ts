import type { Identity } from '../../../../shared/api.types.ts';
import { toGroups } from '../../game/identity.ts';
import { saveUser, type User } from '../../game/user.ts';

export interface IdentityInput { who_i_am?: string; i_sustain?: unknown[]; i_reject?: unknown[] }
/** O que não veio fica como estava. */
export function setIdentity(user: User, { who_i_am, i_sustain, i_reject }: IdentityInput): Identity {
  const { identity } = user.settings;
  user.settings.identity = {
    ...identity, who_i_am: who_i_am ?? identity.who_i_am,
    i_sustain: i_sustain ? toGroups(i_sustain) : identity.i_sustain,
    i_reject: (i_reject ?? identity.i_reject).map(item => String(item).trim()).filter(Boolean),
  };
  saveUser(user);
  return user.settings.identity;
}
