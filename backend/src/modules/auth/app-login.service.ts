// Um login só para o ecossistema: quem entra é sempre o Sigo, e os outros apps recebem a conta pronta, sem ver a senha.
//
//   1. o app sorteia um segredo, guarda e manda a pessoa para #/connect?app=…&state=…&challenge=<SHA-256 do segredo>
//   2. o Sigo confere quem é (pede para entrar, se precisar) e a devolve ao app com um código de uso único, no endereço
//   3. o app troca o código e o segredo pela conta. Quem só viu o código, sem o segredo, não entra (é o PKCE do OAuth)
import crypto from 'node:crypto';
import { insert, run } from '../../db/db.ts';
import { addressOf, findApp } from '../../game/extensions.ts';
import { loadUser, userDto, type User } from '../../game/user.ts';
import { issueToken } from '../../http/session.ts';
import { MINUTE } from '../../lib/dates.ts';
import { badRequest, HttpError, notFound } from '../../lib/errors.ts';
import { randomHex, sha256 } from '../../lib/util.ts';
import { consumeToken } from './auth.service.ts';

const LIFETIME = 2 * MINUTE;
const CHALLENGE = /^[\w-]{43}$/, STATE = /^[\w-]{16,100}$/;

/** O endereço que leva a pessoa de volta ao app, já com o código. O código fica depois do #: não vai para nenhum servidor nem para os logs. */
export function sendToApp(user: User, id: string, challenge: string, state: string): { url: string } {
  const app = findApp(id);
  if (!app) throw notFound('App');
  if (!CHALLENGE.test(challenge) || !STATE.test(state)) throw badRequest('Bad challenge or state');
  // o app e o desafio vão dentro do código, e no banco fica o hash dele inteiro: trocar um pedaço é inventar outro código
  const code = [app.id, challenge, crypto.randomBytes(32).toString('base64url')].join('.'), now = Date.now();
  run("DELETE FROM auth_tokens WHERE user_id = ? AND kind = 'app' AND (used_at IS NOT NULL OR expires_at < ?)", user.id, now);
  insert('auth_tokens', { id: randomHex(8), user_id: user.id, kind: 'app', token_hash: sha256(code), created_at: now, expires_at: now + LIFETIME });
  return { url: `${addressOf(app.id)}#code=${code}&state=${state}` };
}

/** Quem é a pessoa e, para o app que usa a API do Sigo, um token só dele. */
export function enterApp(id: string, code: string, verifier: string) {
  const [boundTo, challenge] = code.split('.'), app = findApp(id);
  const isTheirs = app && boundTo === app.id && challenge === crypto.createHash('sha256').update(verifier).digest('base64url');
  if (!isTheirs) throw new HttpError(400, 'invalid_token', 'Este código não vale para este app. Entre de novo.');
  const { user_id } = consumeToken(code, 'app');
  return { user: userDto(loadUser(user_id)!), ...(app.usesApi ? { session: issueToken(user_id, 'app', app.id) } : {}) };
}
