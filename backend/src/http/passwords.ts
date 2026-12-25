// Senhas: hash scrypt com sal. Usado por cadastro, login, troca, redefinição e o cofre de notas.
import crypto from 'node:crypto';
import { randomHex } from '../lib/util.ts';

export const MIN_PASSWORD = 8;

export function hashPassword(password: string): string {
  const salt = randomHex(16);
  return `scrypt$${salt}$${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
export function checkPassword(password: string, stored: string): boolean {
  const [, salt = '', hash = ''] = stored.split('$');
  const given = crypto.scryptSync(password, salt, 64), expected = Buffer.from(hash, 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
