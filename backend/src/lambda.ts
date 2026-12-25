// Sigo na AWS Lambda. As 3 Lambdas (forja-backend-app, -assistant e -voice) usam este mesmo pacote: o API Gateway é que
// decide qual atende cada caminho (infra/api.ts).
//
// O app Express de sempre sobe dentro da Lambda numa porta local, e cada chamada do API Gateway vira uma requisição HTTP
// para ele. A resposta volta em streaming: o assistente manda o texto aos poucos.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Transform, type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/** O que chega do API Gateway (REST, integração proxy). */
interface GatewayEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string> | null;
  multiValueHeaders: Record<string, string[]> | null;
  multiValueQueryStringParameters: Record<string, string[]> | null;
  body: string | null;
  isBase64Encoded: boolean;
}
interface LambdaContext { callbackWaitsForEmptyEventLoop: boolean }
type StreamingHandler = (event: GatewayEvent, response: Writable, context: LambdaContext) => Promise<void>;
/** Global que a AWS põe no ambiente da Lambda. */
declare const awslambda: {
  streamifyResponse(handler: StreamingHandler): unknown;
  HttpResponseStream: { from(response: Writable, head: { statusCode: number; headers: Record<string, string> }): Writable };
};

export const handler = awslambda.streamifyResponse(async (event, response, context) => {
  context.callbackWaitsForEmptyEventLoop = false; // o servidor local fica ligado entre as chamadas
  const port = await start(), answer = await forward(event, port);
  const stream = awslambda.HttpResponseStream.from(response, { statusCode: answer.statusCode!, headers: responseHeaders(answer) });
  try {
    await pipeline(answer, atLeastOneByte(), stream);
  } finally {
    if (!response.writableEnded) response.end();
  }
});

/* ---------- ligar ---------- */
let running: Promise<number> | null = null;
/** A porta do servidor local. Liga só na primeira vez; se falhar, a próxima chamada tenta de novo. */
const start = (): Promise<number> => running ??= startServer().catch(error => {
  running = null;
  throw error;
});
start().catch(error => console.error('Não deu para ligar:', error)); // já na inicialização, antes da primeira chamada

async function startServer(): Promise<number> {
  process.env.FORJA_STORE ??= 'dynamo';
  if (process.env.FORJA_SKIP_SSM !== '1') await loadSettings();
  const { app } = await import('./http/app.ts'); // só agora: o config.ts lê as variáveis ao carregar
  const server = http.createServer(app);
  server.keepAliveTimeout = 65_000;
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  return (server.address() as AddressInfo).port;
}

/** Tudo em /forja/env/ no SSM vira variável de ambiente (FORJA_LLM_KEY, FORJA_PUBLIC_URL…). Os segredos ficam só lá. */
async function loadSettings(): Promise<void> {
  const { SSMClient, paginateGetParametersByPath } = await import('@aws-sdk/client-ssm');
  for await (const { Parameters = [] } of paginateGetParametersByPath({ client: new SSMClient({}) }, { Path: '/forja/env/', WithDecryption: true })) {
    for (const { Name = '', Value } of Parameters) process.env[Name.split('/').pop()!] ??= Value;
  }
}

/* ---------- pedido ---------- */
/** Sem keep-alive: uma conexão aberta seguraria a Lambda até o tempo limite (e cobraria por ele). */
const agent = new http.Agent({ keepAlive: false });
/** Sem 304: resposta sem corpo vira 502 no API Gateway. O navegador baixa de novo. */
const NOT_FORWARDED = ['transfer-encoding', 'connection', 'if-none-match', 'if-modified-since'];

function forward(event: GatewayEvent, port: number): Promise<http.IncomingMessage> {
  const body = Buffer.from(event.body ?? '', event.isBase64Encoded ? 'base64' : 'utf8');
  const headers: Record<string, string> = { ...lowerCaseNames(event.headers), ...lowerCaseNames(event.multiValueHeaders) };
  for (const name of NOT_FORWARDED) delete headers[name];
  return new Promise((resolve, reject) => {
    http.request({
      agent, host: '127.0.0.1', port, method: event.httpMethod, path: (event.path || '/') + queryOf(event), headers: { ...headers, connection: 'close', 'content-length': String(body.length) },
    }, resolve).on('error', reject).end(body);
  });
}
const lowerCaseNames = (headers: Record<string, string | string[]> | null): Record<string, string> =>
  Object.fromEntries(Object.entries(headers ?? {}).map(([name, value]) => [name.toLowerCase(), Array.isArray(value) ? value.join(', ') : value]));
function queryOf({ multiValueQueryStringParameters: parameters }: GatewayEvent): string {
  const pairs = Object.entries(parameters ?? {}).flatMap(([name, values]) => values.map(value => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`));
  return pairs.length ? `?${pairs.join('&')}` : '';
}

/* ---------- resposta ---------- */
const OF_THE_CONNECTION = ['connection', 'keep-alive', 'transfer-encoding', 'content-length'];
const responseHeaders = ({ headers }: http.IncomingMessage): Record<string, string> =>
  Object.fromEntries(Object.entries(headers).filter(([name]) => !OF_THE_CONNECTION.includes(name)).map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value ?? '']));

/** O status e os cabeçalhos só saem com o primeiro byte: sem corpo (204, HEAD, redirecionamento) o API Gateway responderia 502. */
function atLeastOneByte(): Transform {
  let isEmpty = true;
  return new Transform({
    transform(chunk, _encoding, done) {
      isEmpty = false;
      done(null, chunk);
    },
    flush: done => done(null, isEmpty ? ' ' : undefined),
  });
}
