// Forja na AWS Lambda. As 3 Lambdas (forja-backend-app, -assistant, -voice) usam este mesmo arquivo:
// o API Gateway é que decide qual delas atende cada caminho (infra/api.js).
//
// Como funciona: o app Express de sempre sobe dentro da Lambda numa porta local, e cada chamada do
// API Gateway vira uma requisição HTTP para ele. A resposta volta em streaming (o assistente manda o texto
// aos poucos). O banco é o modo dynamo (server/store-dynamo.js).
//
// Configuração: tudo o que estiver em /forja/env/ no SSM Parameter Store vira variável de ambiente
// (FORJA_ORIGIN_SECRET, FORJA_PUBLIC_URL, FORJA_MAIL_FROM, FORJA_LLM_KEY…). Segredos ficam só no SSM.
process.env.FORJA_STORE = process.env.FORJA_STORE || 'dynamo';
const http = require('http');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');

let server = null, ready = null;

async function loadEnv() {
  const { SSMClient, GetParametersByPathCommand } = require('@aws-sdk/client-ssm');
  const ssm = new SSMClient({});
  let NextToken;
  do {
    const r = await ssm.send(new GetParametersByPathCommand({ Path: '/forja/env/', WithDecryption: true, NextToken }));
    for (const p of r.Parameters || []) {
      const k = p.Name.split('/').pop();
      if (process.env[k] === undefined) process.env[k] = p.Value;
    }
    NextToken = r.NextToken;
  } while (NextToken);
}

function init() {
  return ready || (ready = (async () => {
    if (process.env.FORJA_SKIP_SSM !== '1') await loadEnv();
    const { app } = require('./server/app');
    server = http.createServer(app);
    server.keepAliveTimeout = 65000;
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  })().catch(e => { ready = null; throw e; }));
}
init().catch(e => console.error('init:', e)); // começa já na inicialização da Lambda

// Resposta em streaming: o status e os cabeçalhos só saem junto com o primeiro byte. Sem corpo nenhum (204, 404 vazio,
// HEAD, redirecionamento sem texto) o API Gateway não recebe nada e responde 502. Então sempre vai ao menos um byte.
const nonEmpty = () => { let n = 0; return new Transform({ transform(c, e, cb) { n += c.length; cb(null, c); }, flush(cb) { cb(null, n ? undefined : Buffer.from(' ')); } }); };

const DROP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length']);
// sem keep-alive: conexão aberta seguraria a Lambda até o tempo limite (e cobraria por ele)
const agent = new http.Agent({ keepAlive: false });

function query(event) {
  const q = event.multiValueQueryStringParameters;
  if (!q) return '';
  const parts = [];
  for (const [k, vs] of Object.entries(q)) for (const v of vs || []) parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  return parts.length ? '?' + parts.join('&') : '';
}

async function handle(event, responseStream, context) {
  if (context) context.callbackWaitsForEmptyEventLoop = false; // o servidor local fica ligado entre chamadas
  await init();
  const headers = {};
  for (const [k, vs] of Object.entries(event.multiValueHeaders || {})) headers[k.toLowerCase()] = (vs || []).join(', ');
  for (const [k, v] of Object.entries(event.headers || {})) if (headers[k.toLowerCase()] === undefined) headers[k.toLowerCase()] = v;
  delete headers['transfer-encoding']; delete headers['connection'];
  // sem 304: resposta sem corpo vira 502 no API Gateway (veja nonEmpty); o cache do navegador revalida baixando de novo
  delete headers['if-none-match']; delete headers['if-modified-since'];
  headers.connection = 'close';
  const body = event.body == null ? null : Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8');
  headers['content-length'] = String(body ? body.length : 0);

  const res = await new Promise((resolve, reject) => {
    const req = http.request({ agent, host: '127.0.0.1', port: server.address().port, method: event.httpMethod, path: (event.path || '/') + query(event), headers }, resolve);
    req.on('error', reject);
    req.end(body || undefined);
  });
  const out = {};
  for (const [k, v] of Object.entries(res.headers)) if (!DROP.has(k)) out[k] = Array.isArray(v) ? v.join(', ') : v;
  const stream = awslambda.HttpResponseStream.from(responseStream, { statusCode: res.statusCode, headers: out });
  try { await pipeline(res, nonEmpty(), stream); } finally { if (!responseStream.writableEnded) responseStream.end(); }
}

exports.handler = awslambda.streamifyResponse(handle);
