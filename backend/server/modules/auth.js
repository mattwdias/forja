// Módulo auth. Conta: criar, entrar, sair, confirmar e-mail, esqueci a senha, trocar e-mail e senha, tokens de API.
// Cada link do e-mail leva um token aleatório de uso único. No banco fica só o hash (tabela auth_tokens).
const crypto = require('crypto');
const route = require('../app').moduleRoute('auth');
const { issueToken, hashToken } = require('../app');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const mailer = require('../mailer');
const { limit } = require('../ratelimit');
const { hashPassword, checkPassword, MIN_PW } = require('../passwords');
const { uid, pick, bad, notFound, HttpError } = require('../util');

const TTL = { verify: 24 * 3600e3, reset: 3600e3, email: 3600e3 };
const PATH = { verify: 'confirm-email', reset: 'reset-password', email: 'confirm-new-email' };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ipOf = req => req.ip || 'ip';
const norm = e => String(e || '').trim().toLowerCase();
const invalid = () => new HttpError(400, 'invalid_token', 'Este link é inválido, já foi usado ou expirou. Peça um novo.');

// cria um token novo e invalida os anteriores do mesmo tipo
function makeToken(userId, kind, email) {
  const token = crypto.randomBytes(32).toString('base64url'), now = Date.now();
  db.prepare('DELETE FROM auth_tokens WHERE user_id = ? AND kind = ?').run(userId, kind);
  db.prepare('INSERT INTO auth_tokens (id,user_id,kind,token_hash,email,created_at,expires_at) VALUES (?,?,?,?,?,?,?)')
    .run(crypto.randomBytes(8).toString('hex'), userId, kind, hashToken(token), email || null, now, now + TTL[kind]);
  return token;
}
// usa o token (uma vez só)
function consume(token, kind) {
  return db.transaction(() => {
    const row = db.prepare('SELECT * FROM auth_tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?').get(hashToken(String(token || '')), kind, Date.now());
    if (!row) throw invalid();
    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(Date.now(), row.id);
    return row;
  })();
}
const linkFor = (kind, token) => `${mailer.publicUrl()}/#/${PATH[kind]}?token=${token}`;
async function mail(kind, to, token, extra) {
  try { return await mailer.send(kind, to, token ? linkFor(kind, token) : '', extra); }
  catch (e) { console.error(`  e-mail (${kind}) para ${to} falhou:`, e.message); return false; }
}
// espera ao menos 60s entre dois envios do mesmo tipo para a mesma conta
function cooldown(userId, kind) {
  const last = db.prepare('SELECT created_at FROM auth_tokens WHERE user_id = ? AND kind = ? ORDER BY created_at DESC LIMIT 1').get(userId, kind);
  return !!last && Date.now() - last.created_at < 60e3;
}

async function sendVerification(user) {
  return mail('verify', user.email, makeToken(user.id, 'verify'));
}

route('POST', '/api/auth/verify-email', { auth: false, tag: 'Auth', summary: 'Confirma o e-mail do cadastro com o token do link recebido por e-mail e já devolve um token de sessão.', body: { token: 'token-do-link' } }, ({ body, req }) => {
  limit(`verify:${ipOf(req)}`, 20, 15 * 60e3);
  const b = pick(body, { token: 'string!' }), row = consume(b.token, 'verify');
  db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ? AND email_verified_at IS NULL').run(Date.now(), row.user_id);
  return { ...issueToken(row.user_id), user: X.userPublic(E.loadUser(row.user_id)) };
});

route('POST', '/api/auth/resend-verification', { auth: false, async: true, tag: 'Auth', summary: 'Reenvia o e-mail de confirmação do cadastro. Sempre responde igual, exista a conta ou não.', body: { email: 'voce@email.com' } }, async ({ body, req }) => {
  limit(`resend:${ipOf(req)}`, 10, 3600e3);
  const b = pick(body, { email: 'string!' }), u = db.prepare('SELECT * FROM users WHERE email = ?').get(norm(b.email));
  if (u && !u.email_verified_at && mailer.enabled && !cooldown(u.id, 'verify')) await sendVerification(u);
  return { sent: true };
});

route('POST', '/api/auth/forgot-password', { auth: false, async: true, tag: 'Auth', summary: 'Manda por e-mail um link para redefinir a senha. Sempre responde igual, exista a conta ou não.', body: { email: 'voce@email.com' } }, async ({ body, req }) => {
  limit(`forgot:${ipOf(req)}`, 10, 3600e3);
  if (!mailer.enabled) throw new HttpError(503, 'mail_disabled', 'Este servidor não envia e-mail, então não dá para redefinir a senha por aqui.');
  const b = pick(body, { email: 'string!' }), u = db.prepare('SELECT * FROM users WHERE email = ?').get(norm(b.email));
  if (u && !cooldown(u.id, 'reset')) await mail('reset', u.email, makeToken(u.id, 'reset'));
  return { sent: true };
});

route('POST', '/api/auth/reset-password', { auth: false, tag: 'Auth', summary: 'Define a nova senha com o token do link recebido por e-mail. Encerra as sessões abertas e já devolve uma sessão nova.', body: { token: 'token-do-link', password: 'senhanova' } }, ({ body, req }) => {
  limit(`reset:${ipOf(req)}`, 20, 15 * 60e3);
  const b = pick(body, { token: 'string!', password: 'string!' });
  if (b.password.length < MIN_PW) throw bad(`A senha precisa ter pelo menos ${MIN_PW} caracteres`);
  const row = consume(b.token, 'reset');
  db.prepare('UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?').run(hashPassword(b.password), Date.now(), row.user_id);
  db.prepare("DELETE FROM api_tokens WHERE user_id = ? AND kind = 'session'").run(row.user_id);
  return { ...issueToken(row.user_id), user: X.userPublic(E.loadUser(row.user_id)) };
});

route('POST', '/api/auth/email', { async: true, tag: 'Auth', summary: 'Pede a troca do e-mail da conta (pede a senha). Manda um link para o endereço novo; o e-mail só muda quando a pessoa confirma. Em servidor sem e-mail, troca na hora.', body: { new_email: 'novo@email.com', password: 'senhaatual' } }, async ({ u, body, req }) => {
  limit(`email:${u.id}`, 5, 3600e3);
  const b = pick(body, { new_email: 'string!', password: 'string!' }), novo = norm(b.new_email);
  if (!EMAIL_RE.test(novo)) throw bad('E-mail inválido');
  if (!checkPassword(b.password, db.prepare('SELECT password_hash FROM users WHERE id = ?').get(u.id).password_hash)) throw new HttpError(401, 'invalid_credentials', 'Senha incorreta');
  if (novo === norm(u.email)) throw bad('Este já é o e-mail da conta');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(novo)) throw new HttpError(409, 'email_taken', 'Este e-mail já tem uma conta');
  if (!mailer.enabled) { db.prepare('UPDATE users SET email = ? WHERE id = ?').run(novo, u.id); return { changed: true, email: novo }; }
  if (cooldown(u.id, 'email')) throw new HttpError(429, 'too_many_requests', 'Aguarde um minuto para pedir de novo.');
  if (!await mail('email', novo, makeToken(u.id, 'email', novo))) throw new HttpError(502, 'mail_failed', 'Não consegui enviar o e-mail de confirmação. Tente de novo em instantes.');
  return { pending: true, email: novo };
});

route('POST', '/api/auth/email/confirm', { auth: false, async: true, tag: 'Auth', summary: 'Confirma o e-mail novo com o token do link recebido no endereço novo.', body: { token: 'token-do-link' } }, async ({ body, req }) => {
  limit(`emailc:${ipOf(req)}`, 20, 15 * 60e3);
  const b = pick(body, { token: 'string!' }), row = consume(b.token, 'email');
  if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id <> ?').get(row.email, row.user_id)) throw new HttpError(409, 'email_taken', 'Este e-mail já tem uma conta');
  const antigo = db.prepare('SELECT email FROM users WHERE id = ?').get(row.user_id).email;
  db.prepare('UPDATE users SET email = ?, email_verified_at = ? WHERE id = ?').run(row.email, Date.now(), row.user_id);
  await mail('changed', antigo, null, row.email); // aviso para o endereço antigo
  return { changed: true, email: row.email };
});

/* ================= AUTH ================= */
route('POST', '/api/auth/register', { auth: false, async: true, status: 201, tag: 'Auth', summary: 'Cria uma conta. Com e-mail ligado no servidor, manda um link de confirmação e não devolve token (verification_required: true); sem e-mail, devolve o token de sessão (30 dias).', body: { email: 'voce@email.com', password: 'minhasenha', name: 'Matheus', timezone: 'America/Sao_Paulo' } }, async ({ body, req }) => {
  limit(`register:${req.ip}`, 10, 3600e3);
  const b = pick(body, { email: 'string!', password: 'string!', name: 'string', timezone: 'string' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) throw bad('Invalid email');
  if (b.password.length < MIN_PW) throw bad(`Password must have at least ${MIN_PW} characters`);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(b.email)) throw new HttpError(409, 'email_taken', 'This email already has an account. Use POST /api/auth/login.');
  const id = uid(), settings = E.defaultSettings(b.timezone), now = Date.now();
  db.prepare('INSERT INTO users (id,email,name,password_hash,settings,created_at,email_verified_at) VALUES (?,?,?,?,?,?,?)').run(id, b.email.toLowerCase(), b.name || b.email.split('@')[0], hashPassword(b.password), JSON.stringify(settings), now, mailer.enabled ? null : now);
  if (mailer.enabled) { await sendVerification({ id, email: b.email.toLowerCase() }); return { verification_required: true, email: b.email.toLowerCase() }; }
  return { ...issueToken(id), user: X.userPublic(E.loadUser(id)) };
});
route('POST', '/api/auth/login', { auth: false, tag: 'Auth', summary: 'Troca email e senha por um token de sessão (30 dias). Envie o token como "Authorization: Bearer <token>". Conta com e-mail ainda não confirmado recebe 403 email_not_verified.', body: { email: 'voce@email.com', password: 'minhasenha' } }, ({ body, req }) => {
  const b = pick(body, { email: 'string!', password: 'string!' });
  limit(`login:${req.ip}:${b.email.toLowerCase()}`, 10, 15 * 60e3);
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(b.email);
  if (!u || !checkPassword(b.password, u.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
  if (mailer.enabled && !u.email_verified_at) throw new HttpError(403, 'email_not_verified', 'Confirme seu e-mail antes de entrar. Procure a mensagem da Forja na caixa de entrada (ou no spam).');
  return { ...issueToken(u.id), user: X.userPublic(u) };
});
route('POST', '/api/auth/logout', { tag: 'Auth', summary: 'Invalida o token usado nesta requisição.' }, ({ u }) => { db.prepare('DELETE FROM api_tokens WHERE id = ?').run(u.token.id); return { logged_out: true }; });
route('POST', '/api/auth/password', { tag: 'Auth', summary: 'Troca a senha (pede a atual). Os outros tokens de sessão continuam válidos.', body: { current_password: 'senhaatual', new_password: 'senhanova' } }, ({ u, body }) => {
  const b = pick(body, { current_password: 'string!', new_password: 'string!' });
  const row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(u.id);
  if (!checkPassword(b.current_password, row.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Current password is wrong');
  if (b.new_password.length < MIN_PW) throw bad(`New password must have at least ${MIN_PW} characters`);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.new_password), u.id);
  return { changed: true };
});
route('GET', '/api/auth/me', { tag: 'Auth', summary: 'Quem é o dono do token, e de que tipo é o token.' }, ({ u }) => ({ user: X.userPublic(u), token: { id: u.token.id, kind: u.token.kind, name: u.token.name, expires_at: X.iso(u.token.expires_at) } }));
route('POST', '/api/auth/tokens', { status: 201, tag: 'Auth', summary: 'Cria um token de API sem validade, para um agente de IA ou script. O valor só aparece nesta resposta.', body: { name: 'meu-agente' } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!' });
  return issueToken(u.id, 'api', b.name);
});
route('GET', '/api/auth/tokens', { tag: 'Auth', summary: 'Lista os tokens ativos (sem o valor).' }, ({ u }) => db.prepare('SELECT id,name,kind,created_at,last_used_at,expires_at FROM api_tokens WHERE user_id=? ORDER BY created_at DESC').all(u.id).map(t => ({ ...t, created_at: X.iso(t.created_at), last_used_at: X.iso(t.last_used_at), expires_at: X.iso(t.expires_at), current: t.id === u.token.id })));
route('DELETE', '/api/auth/tokens/:id', { tag: 'Auth', summary: 'Revoga um token.' }, ({ u, params }) => {
  const r = db.prepare('DELETE FROM api_tokens WHERE id=? AND user_id=?').run(params.id, u.id);
  if (!r.changes) throw notFound('Token'); return { revoked: params.id };
});

module.exports = { sendVerification };
