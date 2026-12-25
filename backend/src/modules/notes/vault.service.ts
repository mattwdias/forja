// Cofre: nota com hidden=1 some do mapa, da lista, da busca, das ligações e da IA. Só aparece com o cofre aberto, que abre
// com a senha do login, vale só para a sessão que abriu e tranca sozinho depois de 10 minutos sem uso.
import { countOf, exists, update } from '../../db/db.ts';
import type { User } from '../../game/user.ts';
import { checkPassword } from '../../http/passwords.ts';
import { limitAttempts } from '../../http/rate-limit.ts';
import { iso, MINUTE } from '../../lib/dates.ts';
import { HttpError } from '../../lib/errors.ts';

const OPEN_MS = 10 * MINUTE;

export const isVaultOpen = ({ token }: User): boolean => token?.kind === 'session' && (token.vault_until ?? 0) > Date.now();
/** Cada uso renova os 10 minutos. */
export function requireVault(user: User): void {
  if (!isVaultOpen(user)) throw new HttpError(403, 'vault_locked', 'Esta nota está no cofre. Abra o cofre com a senha do login (POST /api/notes/vault/unlock).');
  setOpenUntil(user, Date.now() + OPEN_MS);
}
export const hasHiddenNotes = (user: User): boolean => exists('SELECT 1 FROM notes WHERE user_id=? AND hidden=1 LIMIT 1', user.id);

function setOpenUntil({ token }: User, until: number | null): void {
  if (!token) return;
  update('api_tokens', token.id, { vault_until: until });
  token.vault_until = until;
}

/** A contagem de notas só vem com o cofre aberto. */
export function vaultState(user: User) {
  const open = isVaultOpen(user);
  return { open, until: open ? iso(user.token?.vault_until) : null, count: open ? countOf('notes', user, 'AND hidden=1') : null };
}
export function unlock(user: User, password: string) {
  if (!checkPassword(password, user.password_hash)) throw new HttpError(403, 'wrong_password', 'Senha errada.'); // 403, não 401: 401 derruba a sessão no app
  setOpenUntil(user, Date.now() + OPEN_MS);
  return vaultState(user);
}
/** Só uma sessão de login abre o cofre, com limite de tentativas. */
export function checkUnlockAttempt(user: User): void {
  if (user.token?.kind !== 'session') throw new HttpError(403, 'forbidden', 'O cofre só abre numa sessão de login, não com token de API.');
  limitAttempts(`vault:${user.id}`, 10, 15 * MINUTE);
}
export function lock(user: User) {
  setOpenUntil(user, null);
  return { open: false };
}
