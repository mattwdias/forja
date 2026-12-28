// Conta: cadastro, entrada, senha, e-mail e tokens. Cada link de e-mail leva um token aleatório de uso único; no banco fica só o hash.
import crypto from 'node:crypto';
import type { ApiTokenDto } from '../../../../shared/api.types.ts';
import { config } from '../../config.ts';
import { exists, insert, one, owned, remove, rowsOf, run, transaction, update, value } from '../../db/db.ts';
import type { MailToken, MailTokenKind, UserTable } from '../../db/tables.ts';
import { defaultSettings, loadUser, userDto, type User } from '../../game/user.ts';
import { mailEnabled, sendMail } from '../../http/mailer.ts';
import { checkPassword, hashPassword, MIN_PASSWORD } from '../../http/passwords.ts';
import { issueToken } from '../../http/session.ts';
import { DAY, HOUR, iso, MINUTE } from '../../lib/dates.ts';
import { badRequest, conflict, HttpError } from '../../lib/errors.ts';
import { randomHex, sha256, uid } from '../../lib/util.ts';

const LINKS: Record<Exclude<MailTokenKind, 'app'>, { page: string; lifetime: number }> = {
  verify: { page: 'confirm-email', lifetime: DAY }, reset: { page: 'reset-password', lifetime: HOUR }, email: { page: 'confirm-new-email', lifetime: HOUR },
};
const isEmail = (text: string): boolean => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text);
const cleanEmail = (text: string): string => text.trim().toLowerCase();
export const wrongPassword = (message: string) => new HttpError(401, 'invalid_credentials', message);

const accountOf = (email: string) => one<UserTable>('SELECT * FROM users WHERE email = ?', cleanEmail(email));
/** A sessão nova e quem entrou. */
export const signIn = (userId: string) => ({ ...issueToken(userId), user: userDto(loadUser(userId)!) });

/* ---------- links por e-mail ---------- */
/** Cria um link novo e invalida os anteriores do mesmo tipo. */
function newLink(userId: string, kind: keyof typeof LINKS, email?: string): string {
  const token = crypto.randomBytes(32).toString('base64url'), now = Date.now(), { page, lifetime } = LINKS[kind];
  run('DELETE FROM auth_tokens WHERE user_id = ? AND kind = ?', userId, kind);
  insert('auth_tokens', { id: randomHex(8), user_id: userId, kind, token_hash: sha256(token), email, created_at: now, expires_at: now + lifetime });
  return `${config.publicUrl}/#/${page}?token=${token}`;
}
export const consumeToken = (token: string, kind: MailTokenKind): MailToken => transaction(() => {
  const row = one<MailToken>('SELECT * FROM auth_tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?', sha256(token), kind, Date.now());
  if (!row) throw new HttpError(400, 'invalid_token', 'Este link é inválido, já foi usado ou expirou. Peça um novo.');
  run('UPDATE auth_tokens SET used_at = ? WHERE id = ?', Date.now(), row.id);
  return row;
});
/** Um envio por minuto, de cada tipo, para a mesma conta. */
const sentJustNow = (userId: string, kind: MailTokenKind): boolean =>
  exists('SELECT 1 FROM auth_tokens WHERE user_id = ? AND kind = ? AND created_at > ?', userId, kind, Date.now() - MINUTE);

/* ---------- cadastro e entrada ---------- */
export async function register({ email, password, name, timezone }: { email: string; password: string; name?: string; timezone?: string }) {
  const address = cleanEmail(email), id = uid(), now = Date.now();
  if (!isEmail(address)) throw badRequest('Invalid email');
  if (password.length < MIN_PASSWORD) throw badRequest(`Password must have at least ${MIN_PASSWORD} characters`);
  if (accountOf(address)) throw conflict('email_taken', 'This email already has an account. Use POST /api/auth/login.');
  insert('users', {
    id, email: address, name: name || email.split('@')[0], password_hash: hashPassword(password), settings: JSON.stringify(defaultSettings(timezone)), created_at: now,
    email_verified_at: mailEnabled ? null : now,
  });
  if (!mailEnabled) return signIn(id);
  await sendMail('verify', address, newLink(id, 'verify'));
  return { verification_required: true, email: address };
}
export async function resendVerification(email: string) {
  const account = accountOf(email);
  if (account && !account.email_verified_at && mailEnabled && !sentJustNow(account.id, 'verify')) await sendMail('verify', account.email, newLink(account.id, 'verify'));
  return { sent: true };
}
export function verifyEmail(token: string) {
  const { user_id } = consumeToken(token, 'verify');
  run('UPDATE users SET email_verified_at = ? WHERE id = ? AND email_verified_at IS NULL', Date.now(), user_id);
  return signIn(user_id);
}
export function login(email: string, password: string) {
  const account = accountOf(email);
  if (!account || !checkPassword(password, account.password_hash)) throw wrongPassword('Wrong email or password');
  if (mailEnabled && !account.email_verified_at) {
    throw new HttpError(403, 'email_not_verified', 'Confirme seu e-mail antes de entrar. Procure a mensagem do Sigo na caixa de entrada (ou no spam).');
  }
  return signIn(account.id);
}

/* ---------- senha ---------- */
export async function forgotPassword(email: string) {
  const account = accountOf(email);
  if (account && !sentJustNow(account.id, 'reset')) await sendMail('reset', account.email, newLink(account.id, 'reset'));
  return { sent: true };
}
/** Encerra as sessões abertas, tira as biometrias (alguém com a senha antiga pode ter cadastrado a dele) e já abre uma nova. */
export function resetPassword(token: string, password: string) {
  if (password.length < MIN_PASSWORD) throw badRequest(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres`);
  const { user_id } = consumeToken(token, 'reset');
  run('UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?', hashPassword(password), Date.now(), user_id);
  run("DELETE FROM api_tokens WHERE user_id = ? AND kind IN ('session', 'app')", user_id);
  run('DELETE FROM passkeys WHERE user_id = ?', user_id);
  return signIn(user_id);
}
export function changePassword(user: User, current: string, next: string) {
  if (!checkPassword(current, user.password_hash)) throw wrongPassword('Current password is wrong');
  if (next.length < MIN_PASSWORD) throw badRequest(`New password must have at least ${MIN_PASSWORD} characters`);
  update('users', user.id, { password_hash: hashPassword(next) });
  return { changed: true };
}

/* ---------- trocar o e-mail ---------- */
/** Só muda quando a pessoa confirma pelo endereço novo. Em servidor sem e-mail, muda na hora. */
export async function requestEmailChange(user: User, newEmail: string, password: string) {
  const email = cleanEmail(newEmail);
  if (!isEmail(email)) throw badRequest('E-mail inválido');
  if (!checkPassword(password, user.password_hash)) throw wrongPassword('Senha incorreta');
  if (email === cleanEmail(user.email)) throw badRequest('Este já é o e-mail da conta');
  if (accountOf(email)) throw emailTaken();
  if (!mailEnabled) {
    update('users', user.id, { email });
    return { changed: true, email };
  }
  if (sentJustNow(user.id, 'email')) throw new HttpError(429, 'too_many_requests', 'Aguarde um minuto para pedir de novo.');
  if (!await sendMail('email', email, newLink(user.id, 'email', email))) throw new HttpError(502, 'mail_failed', 'Não consegui enviar o e-mail de confirmação. Tente de novo em instantes.');
  return { pending: true, email };
}
export async function confirmEmailChange(token: string) {
  const { user_id, email } = consumeToken(token, 'email');
  if (exists('SELECT 1 FROM users WHERE email = ? AND id <> ?', email, user_id)) throw emailTaken();
  const before = value<string>('SELECT email FROM users WHERE id = ?', user_id)!;
  update('users', user_id, { email: email!, email_verified_at: Date.now() });
  await sendMail('changed', before, '', email!); // aviso para o endereço antigo
  return { changed: true, email };
}
const emailTaken = () => conflict('email_taken', 'Este e-mail já tem uma conta');

/* ---------- tokens ---------- */
export const tokens = (user: User): ApiTokenDto[] => rowsOf('api_tokens', user, 'ORDER BY created_at DESC').map(({ id, name, kind, created_at, last_used_at, expires_at }) =>
  ({ id, name, kind, created_at: iso(created_at), last_used_at: iso(last_used_at), expires_at: iso(expires_at), current: id === user.token?.id }));
export function revokeToken(user: User, id: string) {
  remove('api_tokens', owned('api_tokens', id, user).id);
  return { revoked: id };
}
export function whoAmI(user: User) {
  const { id, kind, name, expires_at } = user.token!;
  // a língua da conta vai junto: o Companion (outra origem) não enxerga a escolha feita no Sigo
  return { user: userDto(user), language: user.settings.language, token: { id, kind, name, expires_at: iso(expires_at) } };
}
