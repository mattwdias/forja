// Limite de tentativas em memória (por chave). Segura login, cadastro e envio de e-mail contra abuso.
// Fica em memória de propósito: o servidor é um processo só, e reiniciar zera a contagem.
import { HOUR, MINUTE } from '../lib/dates.ts';
import { HttpError } from '../lib/errors.ts';

const attempts = new Map<string, number[]>();

export function limitAttempts(key: string, max: number, windowMs: number): void {
  const now = Date.now(), recent = (attempts.get(key) ?? []).filter(time => now - time < windowMs);
  attempts.set(key, recent);
  if (recent.length >= max) {
    throw new HttpError(429, 'too_many_requests', `Muitas tentativas. Tente de novo em ${Math.ceil((windowMs - (now - recent[0]!)) / MINUTE)} min.`);
  }
  recent.push(now);
}

setInterval(() => {
  const now = Date.now();
  for (const [key, times] of attempts) if (!times.some(time => now - time < HOUR)) attempts.delete(key);
}, 10 * MINUTE).unref();
