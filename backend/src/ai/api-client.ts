// A IA cria e marca coisas pela própria API do app, com o token da pessoa: mesma validação e mesmo XP que as telas.
import type { Effects } from '../../../shared/api.types.ts';
import type { XpContext } from '../game/xp.ts';
import type { Method } from '../http/router.ts';
import { INNER_CALL_HEADER, INNER_PROOF, INNER_PROOF_HEADER } from '../http/store.ts';
import { MINUTE } from '../lib/dates.ts';
import { isObject } from '../lib/util.ts';

/** Onde chamar, e em nome de quem: o endereço em que a mensagem chegou e a chave do banco já aberto (na AWS). */
export interface InnerApi { base: string; authorization: string; key: string }

export type ApiAnswer = Record<string, unknown>;
/** O corpo da resposta (só o data, nas escritas) ou { error }. O XP que a chamada rendeu entra no desta mensagem. */
export async function callApi(api: InnerApi, xp: XpContext, method: Method, path: string, body?: unknown): Promise<ApiAnswer> {
  const response = await fetch(api.base + path, {
    method, signal: AbortSignal.timeout(MINUTE),
    headers: { authorization: api.authorization, [INNER_PROOF_HEADER]: INNER_PROOF, ...(api.key ? { [INNER_CALL_HEADER]: api.key } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const answer: unknown = await response.json().catch(() => null), content = isObject(answer) ? answer : {};
  if (!response.ok) return { error: content.error ?? `HTTP ${response.status}` };
  if (!('data' in content && 'effects' in content)) return content;
  const effects = content.effects as Effects;
  xp.events.push(...effects.xp_events);
  xp.badges.push(...effects.new_badges);
  return content.data as ApiAnswer;
}
