// Liga cada requisição ao banco da pessoa. No modo arquivo não há nada a fazer; no modo dynamo, abre o banco dela
// em memória, deixa disponível para db.ts e grava no fim o que mudou.
import type { Request } from 'express';
import { config } from '../config.ts';
import { requestDb, transaction } from '../db/db.ts';
import type * as DynamoStore from '../db/dynamo.ts';
import type { UserDb } from '../db/dynamo.ts';
import { randomHex, sleep } from '../lib/util.ts';
import { tokenOf } from './session.ts';

// o SDK da AWS só carrega quando o modo é dynamo
const dynamo: typeof DynamoStore | null = config.store === 'dynamo' ? await import('../db/dynamo.ts') : null;
const currentUserDb = () => requestDb.getStore() as UserDb | undefined;

export async function withStore<T>(req: Request, work: () => Promise<T>, retries = 0, mediaId?: string): Promise<T> {
  if (!dynamo) return work();
  for (let attempt = 0; ; attempt++) {
    const userDb = await dynamo.open(ownerHints(req, mediaId));
    try {
      return await requestDb.run(userDb, async () => {
        const result = await work();
        await dynamo.commit(userDb);
        return result;
      });
    } catch (error) {
      dynamo.abort(userDb);
      if (!(error instanceof dynamo.Conflict) || attempt >= retries) throw error;
      await pause(attempt);
      if (userDb.innerCalls) await dynamo.reload(userDb); // a IA usando o app: o banco é o da mensagem, que continua aberto
    } finally { dynamo.close(userDb); }
  }
}

/** Duas gravações que se cruzaram não tentam de novo no mesmo instante. */
const pause = (attempt: number) => sleep(40 + Math.random() * 160 * (attempt + 1));

/** O que o pedido diz sobre o dono dos dados: o token, o e-mail do login, o token de um link, a passkey ou uma imagem. */
function ownerHints(req: Request, mediaId?: string): DynamoStore.OwnerHints {
  const body: Record<string, unknown> = req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : {};
  return {
    innerCall: req.get(INNER_CALL_HEADER) ?? '',
    token: tokenOf(req),
    linkToken: typeof body.token === 'string' ? body.token : typeof body.code === 'string' ? body.code : '', // code: outro app entrando (app-login.service.ts)
    email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : '',
    passkey: typeof body.passkey_id === 'string' ? body.passkey_id.trim() : '',
    mediaId,
  };
}

/** Cabeçalho com que a IA chama a própria API e reaproveita o banco já aberto (ai/api-client.ts). */
export const INNER_CALL_HEADER = 'x-forja-ctx';
export const innerCallKey = (): string => currentUserDb()?.key ?? '';
/** Prova de que a chamada saiu deste mesmo processo: a IA age por inteiro, mesmo quando a mensagem veio de um app que só alcança o chat. */
export const INNER_PROOF_HEADER = 'x-forja-inner', INNER_PROOF = randomHex(32);

/** Grava agora o que a requisição já mudou, sem esperar o fim dela. */
export async function saveNow(): Promise<void> {
  const userDb = currentUserDb();
  if (dynamo && userDb) await dynamo.commit(userDb);
}
const LATE_RETRIES = 4;
/**
 * Grava o fim de uma rota que esperou algo de fora. Se outra aba, outro aparelho ou outra pergunta gravou durante a espera,
 * recarrega os dados e refaz `work`: sem isto, a resposta da IA se perderia no conflito.
 */
export async function saveLate<T>(work: () => T): Promise<T> {
  const userDb = currentUserDb();
  if (!dynamo || !userDb) return transaction(work);
  for (let attempt = 0; ; attempt++) {
    const result = transaction(work);
    try {
      await dynamo.commit(userDb);
      return result;
    } catch (error) {
      if (!(error instanceof dynamo.Conflict) || attempt >= LATE_RETRIES) throw error;
      await pause(attempt);
      await dynamo.reload(userDb);
    }
  }
}
/** Mais de um processo responde a mesma pessoa: quem interrompe uma resposta pode não ser quem a está fazendo (ai/interrupt.ts). */
export const sharesAnswers = !!dynamo;
export const markInterrupted = async (userId: string, conversationId: string): Promise<void> => dynamo?.markInterrupted(userId, conversationId);
export const interruptedAt = async (userId: string, conversationId: string): Promise<number> => dynamo?.interruptedAt(userId, conversationId) ?? 0;
/** Na AWS, media.data chega vazio e os bytes vêm sob demanda: chame antes de ler media.data. */
export async function loadMedia(ids: string[]): Promise<void> {
  const userDb = currentUserDb();
  if (dynamo && userDb && ids.length) await dynamo.fill(userDb, ids);
}
const secrets = new Map<string, Promise<string>>();
/** Segredo para selar o que o servidor entrega e recebe de volta. No computador há um processo só: basta valer até reiniciar. */
export function sharedSecret(name: string): Promise<string> {
  const secret = secrets.get(name) ?? (dynamo ? dynamo.sharedSecret(name) : Promise.resolve(randomHex(32)));
  secrets.set(name, secret);
  secret.catch(() => secrets.delete(name)); // falhou agora: tenta de novo na próxima
  return secret;
}
/** Os bytes de uma imagem pelo caminho curto, sem abrir os dados da pessoa. null = use o caminho normal. */
export const mediaShortcut = async (id: string) => dynamo ? dynamo.mediaShortcut(id) : null;
