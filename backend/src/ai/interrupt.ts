// A pessoa falou por cima: a mensagem nova (interrupt) para a resposta que ainda vinha na mesma conversa. O modelo atende uma por
// vez, e sem isto a resposta abandonada seguraria a nova. Só fechar a conexão não basta: a Lambda não fica sabendo, e sair do
// chat no meio não é interromper (a resposta termina e fica na conversa).
import type { User } from '../game/user.ts';
import { interruptedAt, markInterrupted, sharesAnswers } from '../http/store.ts';
import { HttpError } from '../lib/errors.ts';

/** na AWS, a mensagem nova cai em outra Lambda: a que está respondendo pergunta de tempos em tempos se foi interrompida */
const CHECK_EVERY = 700;

export class Interrupted extends HttpError {
  constructor() { super(409, 'interrupted', 'A pessoa falou de novo antes de esta resposta ficar pronta.'); }
}

const answering = new Set<{ conversationId: string; stop: AbortController }>();

/** Para o que ainda está sendo respondido nesta conversa, neste processo ou em outra Lambda. Confira antes se a conversa é da pessoa. */
export async function interrupt(user: User, conversationId: string): Promise<void> {
  for (const answer of answering) if (answer.conversationId === conversationId) answer.stop.abort(new Interrupted());
  await markInterrupted(user.id, conversationId);
}

/** Roda `work` com o sinal que dispara quando alguém interrompe a resposta da pergunta feita em `askedAt`. */
export async function interruptible<T>(user: User, conversationId: string, askedAt: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController(), answer = { conversationId, stop };
  const check = async () => { if (await interruptedAt(user.id, conversationId) > askedAt) stop.abort(new Interrupted()); };
  answering.add(answer);
  const checking = sharesAnswers ? setInterval(() => void check().catch(() => undefined), CHECK_EVERY) : undefined; // não deu para ler agora: tenta na próxima
  try { return await work(stop.signal); }
  finally { clearInterval(checking); answering.delete(answer); }
}
