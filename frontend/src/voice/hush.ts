import { afterWakeWord } from './wake-word';

/** O que se põe em volta do pedido sem mudar o sentido. */
const BEFORE = '(?:ei|ai|oi|ok|okay|ta|ta bom|tudo bem|certo|chega|espera|calma|nao|sigo|por favor|voce pode|da pra|hey|no|wait|please|can you|could you|just)';
const AFTER = '(?:ai|agora|ja|por favor|um pouco|um pouquinho|sigo|ta|ta bom|ok|obrigado|obrigada|cara|now|please|okay|for now|thanks|thank you)';

/** Com o app em português, o Bem-te-vi escreve "stop talking" como soa: "stop tokin", "istoptolkin", "estop token", "stock tolkien"… */
const STOP_TALKING = '(?:stop|quit) (?:talking|speaking)|[ie]?st[oa](?:p|t|ck|lk)[ie]? ?[ie]?t[oa][ln]? ?o?(?:k|qu|g)[ei][a-z]{0,3}';
const STOP_SPEAKING = 'par[ae] d[ei]s? ?falar';
const SILENCE = `${STOP_SPEAKING}|${STOP_TALKING}|(?:pode )?parar? de (?:falar|conversar)|cal[ae]r? a boca|fi(?:ca|que|car) (?:quieto|calado|em silencio)|fa(?:z|ca) silencio|(?:be|stay|keep) (?:quiet|silent)|shut up|hush`;
/** E, com o app em inglês, o Moonshine troca "pare de falar" por inglês parecido: "why did you follow", "party gifala"… */
const PARE_DE_FALAR = '(?:bite|biden|why|party|pari|by|paddy) (?:[a-z]{1,3} ){0,2}(?:de|gi|di)?f[aio]l[a-z]*(?: out| ah)?';
/** Ouvidas pela metade, ou curtas demais para valer sozinhas ("para", "chega"): só contam por cima da voz dele. */
const UNCERTAIN = `${PARE_DE_FALAR}|stopped talking|(?:[pc]?ar[aei] d[ei]|para de) ?[fvpb]alar|pare|para|parar|chega|chegando|[sc][ei]lencio|quieto|basta|stop|stop it|st[oa]p ?t?ok|enough|quiet|silence`;

const only = (request: string) => new RegExp(`^(?:${BEFORE} )*(?:(?:${request})(?: |$))+(?:${AFTER}(?: |$))*$`);
const CLEAR = only(SILENCE), TALKED_OVER = only(`${SILENCE}|${UNCERTAIN}`);
/** Um resto da voz dele pode vir colado na frente. */
const AT_THE_END = new RegExp(`^(?:[a-z0-9]+ ){1,4}(?:${STOP_SPEAKING}|${STOP_TALKING})$`);

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * "Pare de falar" ou "stop talking", nas duas línguas: ele cala e continua ouvindo, e nada vai para a IA.
 * `talkedOver`: a pessoa falou por cima dele (ou enquanto ele pensava).
 */
export function asksForSilence(text: string, talkedOver = false): boolean {
  const words = plain(afterWakeWord(text) || text);
  return CLEAR.test(words) || (talkedOver && (TALKED_OVER.test(words) || AT_THE_END.test(words)));
}
