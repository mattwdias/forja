// Gera a definição do API Gateway (OpenAPI) a partir do catálogo de rotas do app (GET /api).
// Uma rota por prefixo de módulo: /api/finance e /api/finance/{proxy+} vão para a Lambda do módulo finance.
// Uso: node infra/api.ts <região> <conta>   (escreve o JSON na saída)
process.env.FORJA_STORE = 'dynamo'; // antes de carregar o app: aqui o banco não é usado
await import('../backend/src/http/app.ts');
const { CATALOG } = await import('../backend/src/http/router.ts');

const [region, account] = process.argv.slice(2);
if (!region || !account) {
  console.error('uso: node infra/api.ts <região> <conta>');
  process.exit(1);
}

/** As Lambdas (forja-backend-<nome>) e quanto o API Gateway espera por cada uma. */
const TIMEOUT = { app: 29_000, assistant: 300_000, voice: 60_000 };
type Lambda = keyof typeof TIMEOUT;
/** Os módulos que têm Lambda própria. Os outros ficam na "app". */
const LAMBDA_OF: Record<string, Lambda> = { assistant: 'assistant', voice: 'voice' };

const integration = (lambda: Lambda) => ({
  type: 'aws_proxy', httpMethod: 'POST', passthroughBehavior: 'when_no_match',
  uri: `arn:aws:apigateway:${region}:lambda:path/2021-11-15/functions/arn:aws:lambda:${region}:${account}:function:forja-backend-${lambda}/response-streaming-invocations`,
  responseTransferMode: 'STREAM', timeoutInMillis: TIMEOUT[lambda],
});
const route = (path: string, module: string, lambda: Lambda) => ({
  [path]: {
    'x-amazon-apigateway-any-method': {
      summary: `módulo ${module} -> forja-backend-${lambda}`, tags: [module],
      ...(path.endsWith('{proxy+}') ? { parameters: [{ name: 'proxy', in: 'path', required: true, schema: { type: 'string' } }] } : {}),
      'x-amazon-apigateway-integration': integration(lambda),
    },
  },
});

/** /api/<prefixo> -> o módulo e a Lambda que atendem. */
const prefixes = new Map<string, { module: string; lambda: Lambda }>();
for (const { path, module = 'core' } of CATALOG) {
  const prefix = /^\/api\/([^/]+)/.exec(path)?.[1], lambda = LAMBDA_OF[module] ?? 'app';
  if (!prefix) continue;
  const known = prefixes.get(prefix);
  if (known && known.lambda !== lambda) throw new Error(`/api/${prefix} aparece em módulos de Lambdas diferentes: ${known.module} e ${module}`);
  if (!known) prefixes.set(prefix, { module, lambda });
}

const paths = Object.assign({},
  route('/', 'core', 'app'), // o site (sem CDN, o app entrega a página)
  route('/api', 'core', 'app'),
  route('/media/{proxy+}', 'core', 'app'),
  route('/{proxy+}', 'core', 'app'), // caminho desconhecido: o app responde 404 em JSON
  ...[...prefixes].sort().flatMap(([prefix, { module, lambda }]) => [route(`/api/${prefix}`, module, lambda), route(`/api/${prefix}/{proxy+}`, module, lambda)]),
);
console.log(JSON.stringify({
  openapi: '3.0.1',
  info: { title: 'forja-api', version: new Date().toISOString(), description: 'Gerado por infra/api.ts a partir do catálogo de rotas. Não edite no console: o próximo deploy sobrescreve.' },
  'x-amazon-apigateway-binary-media-types': ['*/*'],
  paths,
}, null, 2));
