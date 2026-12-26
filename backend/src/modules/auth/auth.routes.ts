// Conta: criar, entrar, sair, confirmar e-mail, esqueci a senha, trocar e-mail e senha, tokens de API.
import type { Request } from 'express';
import { remove } from '../../db/db.ts';
import { mailEnabled } from '../../http/mailer.ts';
import { limitAttempts } from '../../http/rate-limit.ts';
import { moduleRoutes } from '../../http/router.ts';
import { issueToken } from '../../http/session.ts';
import { read, required, text } from '../../http/validate.ts';
import { HOUR, MINUTE } from '../../lib/dates.ts';
import { HttpError } from '../../lib/errors.ts';
import * as auth from './auth.service.ts';

const route = moduleRoutes('auth');
const limitByIp = (what: string, req: Request, max: number, windowMs: number) => limitAttempts(`${what}:${req.ip}`, max, windowMs);

/* ---------- links por e-mail ---------- */
route('POST', '/api/auth/verify-email', {
  auth: false, tag: 'Auth', summary: 'Confirma o e-mail do cadastro com o token do link recebido por e-mail e já devolve um token de sessão.', body: { token: 'token-do-link' },
}, ({ req, body }) => {
  limitByIp('verify', req, 20, 15 * MINUTE);
  return auth.verifyEmail(read(body, { token: required(text) }).token);
});

route('POST', '/api/auth/resend-verification', {
  auth: false, async: true, tag: 'Auth', summary: 'Reenvia o e-mail de confirmação do cadastro. Sempre responde igual, exista a conta ou não.', body: { email: 'voce@email.com' },
}, ({ req, body }) => {
  limitByIp('resend', req, 10, HOUR);
  return auth.resendVerification(read(body, { email: required(text) }).email);
});

route('POST', '/api/auth/forgot-password', {
  auth: false, async: true, tag: 'Auth', summary: 'Manda por e-mail um link para redefinir a senha. Sempre responde igual, exista a conta ou não.', body: { email: 'voce@email.com' },
}, ({ req, body }) => {
  limitByIp('forgot', req, 10, HOUR);
  if (!mailEnabled) throw new HttpError(503, 'mail_disabled', 'Este servidor não envia e-mail, então não dá para redefinir a senha por aqui.');
  return auth.forgotPassword(read(body, { email: required(text) }).email);
});

route('POST', '/api/auth/reset-password', {
  auth: false, tag: 'Auth', summary: 'Define a nova senha com o token do link recebido por e-mail. Encerra as sessões abertas e já devolve uma sessão nova.',
  body: { token: 'token-do-link', password: 'senhanova' },
}, ({ req, body }) => {
  limitByIp('reset', req, 20, 15 * MINUTE);
  const { token, password } = read(body, { token: required(text), password: required(text) });
  return auth.resetPassword(token, password);
});

route('POST', '/api/auth/email', {
  async: true, tag: 'Auth',
  summary: 'Pede a troca do e-mail da conta (pede a senha). Manda um link para o endereço novo; o e-mail só muda quando a pessoa confirma. Em servidor sem e-mail, troca na hora.',
  body: { new_email: 'novo@email.com', password: 'senhaatual' },
}, ({ user, body }) => {
  limitAttempts(`email:${user.id}`, 5, HOUR);
  const { new_email, password } = read(body, { new_email: required(text), password: required(text) });
  return auth.requestEmailChange(user, new_email, password);
});

route('POST', '/api/auth/email/confirm', {
  auth: false, async: true, tag: 'Auth', summary: 'Confirma o e-mail novo com o token do link recebido no endereço novo.', body: { token: 'token-do-link' },
}, ({ req, body }) => {
  limitByIp('emailc', req, 20, 15 * MINUTE);
  return auth.confirmEmailChange(read(body, { token: required(text) }).token);
});

/* ---------- entrar e sair ---------- */
route('POST', '/api/auth/register', {
  auth: false, async: true, status: 201, tag: 'Auth',
  summary: 'Cria uma conta. Com e-mail ligado no servidor, manda um link de confirmação e não devolve token (verification_required: true); sem e-mail, devolve o token de sessão (30 dias).',
  body: { email: 'voce@email.com', password: 'minhasenha', name: 'Matheus', timezone: 'America/Sao_Paulo' },
}, ({ req, body }) => {
  limitByIp('register', req, 10, HOUR);
  return auth.register(read(body, { email: required(text), password: required(text), name: text, timezone: text }));
});

route('POST', '/api/auth/login', {
  auth: false, tag: 'Auth',
  summary: 'Troca email e senha por um token de sessão (30 dias). Envie o token como "Authorization: Bearer <token>". Conta com e-mail ainda não confirmado recebe 403 email_not_verified.',
  body: { email: 'voce@email.com', password: 'minhasenha' },
}, ({ req, body }) => {
  const { email, password } = read(body, { email: required(text), password: required(text) });
  limitAttempts(`login:${req.ip}:${email.toLowerCase()}`, 10, 15 * MINUTE);
  return auth.login(email, password);
});

route('POST', '/api/auth/logout', { tag: 'Auth', apps: ['companion'], summary: 'Invalida o token usado nesta requisição.' }, ({ user }) => {
  remove('api_tokens', user.token!.id);
  return { logged_out: true };
});

route('POST', '/api/auth/password', {
  tag: 'Auth', summary: 'Troca a senha (pede a atual). Os outros tokens de sessão continuam válidos.', body: { current_password: 'senhaatual', new_password: 'senhanova' },
}, ({ user, body }) => {
  const { current_password, new_password } = read(body, { current_password: required(text), new_password: required(text) });
  return auth.changePassword(user, current_password, new_password);
});

/* ---------- tokens ---------- */
route('GET', '/api/auth/me', { tag: 'Auth', apps: ['companion'], summary: 'Quem é o dono do token, e de que tipo é o token.' }, ({ user }) => auth.whoAmI(user));

route('POST', '/api/auth/tokens', {
  status: 201, tag: 'Auth', summary: 'Cria um token de API sem validade, para um agente de IA ou script. O valor só aparece nesta resposta.', body: { name: 'meu-agente' },
}, ({ user, body }) => issueToken(user.id, 'api', read(body, { name: required(text) }).name));

route('GET', '/api/auth/tokens', { tag: 'Auth', summary: 'Lista os tokens ativos (sem o valor).' }, ({ user }) => auth.tokens(user));

route('DELETE', '/api/auth/tokens/:id', { tag: 'Auth', summary: 'Revoga um token.' }, ({ user, params }) => auth.revokeToken(user, params.id));
