// Gera a definição do API Gateway (OpenAPI) a partir do catálogo de rotas do app (GET /api).
// Uma rota por prefixo de módulo: /api/finance e /api/finance/{proxy+} -> Lambda do módulo finance.
// Uso: node infra/api.js <região> <conta>   (escreve o JSON na saída)
process.env.FORJA_STORE = 'dynamo';
const { CATALOG } = require('../backend/server/app');
const [region, account] = process.argv.slice(2);
if (!region || !account) { console.error('uso: node infra/api.js <região> <conta>'); process.exit(1); }

// módulo -> Lambda (forja-backend-<nome>); quem não está aqui vai para "app"
const LAMBDA = { assistant: 'assistant', voice: 'voice' };
const TIMEOUT = { app: 29000, assistant: 300000, voice: 60000 };

const integration = fn => ({
  type: 'aws_proxy', httpMethod: 'POST', passthroughBehavior: 'when_no_match',
  uri: `arn:aws:apigateway:${region}:lambda:path/2021-11-15/functions/arn:aws:lambda:${region}:${account}:function:forja-backend-${fn}/response-streaming-invocations`,
  responseTransferMode: 'STREAM', timeoutInMillis: TIMEOUT[fn],
});
const route = (fn, mod, proxy) => ({
  'x-amazon-apigateway-any-method': {
    summary: `módulo ${mod} -> forja-backend-${fn}`, tags: [mod],
    ...(proxy ? { parameters: [{ name: 'proxy', in: 'path', required: true, schema: { type: 'string' } }] } : {}),
    'x-amazon-apigateway-integration': integration(fn),
  },
});

const prefixes = new Map(); // prefixo -> { mod, fn }
for (const r of CATALOG) {
  const m = r.path.match(/^\/api\/([^/]+)/); if (!m) continue;
  const mod = r.module || 'core', fn = LAMBDA[mod] || 'app', p = m[1], cur = prefixes.get(p);
  if (cur && cur.fn !== fn) throw new Error(`/api/${p} aparece em módulos de Lambdas diferentes: ${cur.mod} e ${mod}`);
  if (!cur) prefixes.set(p, { mod, fn });
}
const paths = {
  '/': route('app', 'core', false), // o site (sem CDN, o app entrega a página)
  '/api': route('app', 'core', false),
  '/media/{proxy+}': route('app', 'core', true),
  '/{proxy+}': route('app', 'core', true), // caminho desconhecido: o app responde 404 em JSON
};
for (const [p, { mod, fn }] of [...prefixes].sort()) {
  paths[`/api/${p}`] = route(fn, mod, false);
  paths[`/api/${p}/{proxy+}`] = route(fn, mod, true);
}
process.stdout.write(JSON.stringify({
  openapi: '3.0.1',
  info: { title: 'forja-api', version: new Date().toISOString(), description: 'Gerado por infra/api.js a partir do catálogo de rotas. Não edite no console: o próximo deploy sobrescreve.' },
  'x-amazon-apigateway-binary-media-types': ['*/*'],
  paths,
}, null, 2));
