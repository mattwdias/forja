// Entrar com a biometria do aparelho (passkey). Quem conversa com o aparelho é o navegador (frontend: app/core/passkey.ts).
import { limitAttempts } from '../../http/rate-limit.ts';
import { moduleRoutes } from '../../http/router.ts';
import { read, required, text } from '../../http/validate.ts';
import { HOUR, MINUTE } from '../../lib/dates.ts';
import { unauthorized } from '../../lib/errors.ts';
import * as passkeys from './passkeys.service.ts';

const route = moduleRoutes('auth');
const ANSWER = { client_data: 'clientDataJSON em base64url', authenticator_data: 'authenticatorData em base64url' };

route('POST', '/api/auth/passkeys/login/options', {
  auth: false, async: true, tag: 'Auth', summary: 'Começa a entrada com biometria: devolve o desafio que o aparelho assina. Vale 5 minutos e uma vez só.',
}, ({ req }) => {
  limitAttempts(`passkey-options:${req.ip}`, 60, 15 * MINUTE);
  return passkeys.signInOptions();
});

route('POST', '/api/auth/passkeys/login', {
  auth: false, async: true, tag: 'Auth', summary: 'Entra com a biometria: confere a assinatura do aparelho e devolve um token de sessão (30 dias), como o login com senha.',
  body: { passkey_id: 'id da passkey em base64url', ...ANSWER, signature: 'assinatura em base64url' },
}, ({ req, body }) => {
  limitAttempts(`passkey:${req.ip}`, 20, 15 * MINUTE);
  const input = read(body, { passkey_id: required(text), client_data: required(text), authenticator_data: required(text), signature: required(text) });
  return passkeys.signInWithPasskey({ passkey_id: input.passkey_id, clientData: input.client_data, authenticatorData: input.authenticator_data, signature: input.signature });
});

route('GET', '/api/auth/passkeys', { tag: 'Auth', summary: 'Aparelhos em que a pessoa entra com biometria.' }, ({ user }) => passkeys.passkeys(user));

route('POST', '/api/auth/passkeys/options', {
  async: true, tag: 'Auth', summary: 'Começa o cadastro da biometria deste aparelho (pede a senha). Só em sessão de login: token de API não cadastra.', body: { password: 'senhaatual' },
}, ({ user, body }) => {
  if (user.token?.kind !== 'session') throw unauthorized('API tokens cannot set up biometrics. Log in with a password.');
  limitAttempts(`passkey-setup:${user.id}`, 10, HOUR);
  return passkeys.signUpOptions(user, read(body, { password: required(text) }).password);
});

route('POST', '/api/auth/passkeys', {
  async: true, status: 201, tag: 'Auth', summary: 'Guarda a biometria que o aparelho acabou de criar: só a chave pública, que não serve para entrar.',
  body: { passkey_id: 'id da passkey em base64url', public_key: 'chave pública (SPKI) em base64url', ...ANSWER, name: 'iPhone' },
}, ({ user, body }) => {
  const input = read(body, { passkey_id: required(text), public_key: required(text), client_data: required(text), authenticator_data: required(text), name: text });
  return passkeys.addPasskey(user, { passkey_id: input.passkey_id, public_key: input.public_key, name: input.name, clientData: input.client_data, authenticatorData: input.authenticator_data });
});

route('DELETE', '/api/auth/passkeys/:id', { tag: 'Auth', summary: 'Remove a biometria de um aparelho: ele volta a pedir a senha.' }, ({ user, params }) => passkeys.removePasskey(user, params.id));
