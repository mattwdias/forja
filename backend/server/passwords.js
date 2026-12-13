// Senhas: hash scrypt com sal. Usado por cadastro, login, troca e redefinição.
const crypto = require('crypto');

const MIN_PW = 8;
function hashPassword(pw) { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`; }
function checkPassword(pw, stored) { const [, salt, hash] = stored.split('$'); const a = crypto.scryptSync(pw, salt, 64), b = Buffer.from(hash, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); }

module.exports = { MIN_PW, hashPassword, checkPassword };
