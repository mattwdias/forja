// Tokens de sessão (login), de API e dos outros apps do ecossistema: Authorization: Bearer <token>. No banco fica só o hash.
import crypto from 'node:crypto';
import type { Request } from 'express';
import { insert, one, update } from '../db/db.ts';
import type { ApiToken } from '../db/tables.ts';
import { loadUser, type User } from '../game/user.ts';
import { DAY, iso } from '../lib/dates.ts';
import { unauthorized } from '../lib/errors.ts';
import { randomHex, sha256 } from '../lib/util.ts';

const SESSION_DAYS = 30;

export function issueToken(userId: string, kind: ApiToken['kind'] = 'session', name = 'session') {
  const token = 'fj_' + crypto.randomBytes(24).toString('base64url');
  const id = randomHex(8), now = Date.now(), expires = kind === 'api' ? null : now + SESSION_DAYS * DAY;
  insert('api_tokens', { id, user_id: userId, token_hash: sha256(token), name, kind, created_at: now, expires_at: expires });
  return { id, token, token_type: 'Bearer', kind, name, expires_at: iso(expires) };
}

/** O token que veio no pedido (Authorization: Bearer ou x-api-key), ou ''. */
export function tokenOf(req: Request): string {
  const header = req.get('authorization') ?? '';
  return (header.startsWith('Bearer ') ? header.slice(7) : req.get('x-api-key') ?? '').trim();
}

export function authenticate(req: Request): User {
  const token = tokenOf(req);
  if (!token) throw unauthorized('Missing token. Send "Authorization: Bearer <token>" (get one at POST /api/auth/login).');
  const row = one<ApiToken>('SELECT * FROM api_tokens WHERE token_hash = ?', sha256(token));
  if (!row || (row.expires_at && row.expires_at < Date.now())) throw unauthorized('Invalid or expired token. Log in again at POST /api/auth/login.');
  update('api_tokens', row.id, { last_used_at: Date.now() });
  const user = loadUser(row.user_id);
  if (!user) throw unauthorized('User no longer exists');
  user.token = row;
  return user;
}
