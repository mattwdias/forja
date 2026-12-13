// Limite de tentativas em memória (por chave). Segura login, cadastro e envio de e-mail contra abuso.
// Fica em memória de propósito: o servidor é um processo só, e reiniciar zera a contagem.
const { HttpError } = require('./util');

const hits = new Map();
function limit(key, max, windowMs) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    throw new HttpError(429, 'too_many_requests', `Muitas tentativas. Tente de novo em ${Math.ceil((windowMs - (now - list[0])) / 60000)} min.`);
  }
  list.push(now); hits.set(key, list);
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 3600e3)) hits.delete(k); }, 10 * 60e3).unref();

module.exports = { limit };
