// Toda a configuração do servidor, num lugar só. Vem do .env (computador) ou do SSM /forja/env/* (Lambda),
// lida uma vez ao carregar: quem define variáveis precisa fazer isso antes de importar o app.
import { PATHS } from './paths.ts';

const env = process.env;
const OPENROUTER = 'https://openrouter.ai/api/v1';
const viaCdn = env.FORJA_VIA_CDN === '1';
const publicUrl = (env.FORJA_PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/+$/, '');
const llmUrl = (env.FORJA_LLM_URL || OPENROUTER).replace(/\/+$/, '');

export const config = {
  /** file: um SQLite em disco. dynamo: um SQLite em memória por pessoa, guardado no DynamoDB (db/dynamo.ts). */
  store: env.FORJA_STORE === 'dynamo' ? 'dynamo' : 'file',
  databaseFile: env.FORJA_DB || PATHS.database,
  table: env.FORJA_TABLE || 'forja-data',
  voiceModels: env.FORJA_AI_DIR || PATHS.voiceModels,

  port: Number(env.PORT) || 3000,
  host: env.HOST || '127.0.0.1',
  onLambda: !!env.AWS_LAMBDA_FUNCTION_NAME,
  /** uma linha por chamada: sempre na AWS (CloudWatch), e no computador com FORJA_LOG=1 */
  logRequests: !!env.AWS_LAMBDA_FUNCTION_NAME || env.FORJA_LOG === '1',
  /** quantos proxies confiar para achar o IP real: 2 com o CloudFront, 1 sem ele */
  trustProxy: env.FORJA_TRUST_PROXY ? Number(env.FORJA_TRUST_PROXY) || env.FORJA_TRUST_PROXY : null,
  /** com CDN, só o CloudFront fala com o servidor: ele manda este segredo no cabeçalho x-forja-origin */
  originSecret: viaCdn ? env.FORJA_ORIGIN_SECRET || '' : '',

  /** endereço público do app, usado nos links dos e-mails */
  publicUrl,
  /** os outros apps do ecossistema (game/extensions.ts); vazio = não aparece */
  apps: {
    companion: (env.FORJA_APP_COMPANION_URL || '').trim(),
    teacher: (env.FORJA_APP_TEACHER_URL || '').trim(),
  },
  /** vazio = sem e-mail; 'console' = imprime no terminal; "Sigo <voce@dominio.com>" = Amazon SES */
  mailFrom: (env.FORJA_MAIL_FROM || '').trim(),

  llm: {
    /**
     * DESLIGADA por decisão do dono (01/01/2027): quem conversa é o modelo do celular, no app do Companion. FORJA_AI=on religa. O endereço e a
     * chave continuam guardados, porque o Teacher usa os mesmos.
     */
    enabled: env.FORJA_AI === 'on' && !!(env.FORJA_LLM_KEY || env.FORJA_LLM_URL),
    url: llmUrl,
    key: env.FORJA_LLM_KEY || '',
    model: env.FORJA_LLM_MODEL || 'meta/muse-glimmer-1.5',
    openrouter: llmUrl.startsWith(OPENROUTER),
    /** quanto o modelo pensa antes de responder (reasoning_effort), em toda chamada; 'none' desliga */
    reasoning: (env.FORJA_LLM_REASONING || 'low').trim().toLowerCase(),
    /** quem lê os PDFs anexados no OpenRouter (pdf-text é grátis) */
    pdfEngine: env.FORJA_LLM_PDF || 'pdf-text',
    /** a IA pode pesquisar na web (só pelo OpenRouter, que cobra por pesquisa); 'off' desliga */
    webSearch: env.FORJA_LLM_WEB !== 'off',
    /** a partir de quantos tokens a conversa vira resumo */
    contextTokens: Math.max(4000, Number(env.FORJA_LLM_CONTEXT) || 32000),
  },
} as const;
