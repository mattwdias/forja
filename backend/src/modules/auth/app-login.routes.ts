// Entrar nos outros apps do ecossistema com a conta do Sigo. O caminho inteiro está em app-login.service.ts.
import { limitAttempts } from '../../http/rate-limit.ts';
import { moduleRoutes } from '../../http/router.ts';
import { read, required, text } from '../../http/validate.ts';
import { HOUR, MINUTE } from '../../lib/dates.ts';
import { unauthorized } from '../../lib/errors.ts';
import { enterApp, sendToApp } from './app-login.service.ts';

const route = moduleRoutes('auth');

route('POST', '/api/auth/apps/code', {
  tag: 'Auth',
  summary: 'Leva a conta para outro app do ecossistema (GET /api/extensions): devolve o endereço dele com um código de uso único, que vale 2 minutos. challenge é o SHA-256, em base64url, do segredo que o app guardou. Só em sessão de login.',
  body: { app: 'companion', challenge: 'SHA-256 do segredo, em base64url', state: 'texto que o app sorteou e confere na volta' },
}, ({ user, body }) => {
  if (user.token?.kind !== 'session') throw unauthorized('Only a login session can sign in to other apps.');
  limitAttempts(`app-code:${user.id}`, 60, HOUR);
  const { app, challenge, state } = read(body, { app: required(text), challenge: required(text), state: required(text) });
  return sendToApp(user, app, challenge, state);
});

route('POST', '/api/auth/apps/token', {
  auth: false, tag: 'Auth',
  summary: 'O app troca o código e o segredo dele pela conta: user (id, nome e e-mail) e, se ele usa a API do Sigo, session com um token de 30 dias que só alcança as rotas dele.',
  body: { app: 'companion', code: 'o código que veio no endereço', verifier: 'o segredo que o app guardou' },
}, ({ req, body }) => {
  limitAttempts(`app-token:${req.ip}`, 60, 15 * MINUTE);
  const { app, code, verifier } = read(body, { app: required(text), code: required(text), verifier: required(text) });
  return enterApp(app, code, verifier);
});
