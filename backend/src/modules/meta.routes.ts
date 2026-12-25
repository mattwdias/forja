// O catálogo da API e o sinal de vida. Por último em modules/index.ts.
import { CATALOG, moduleRoutes } from '../http/router.ts';

const route = moduleRoutes();

route('GET', '/api', { auth: false, tag: 'Meta', summary: 'Catálogo de todas as rotas da API, com corpo de exemplo. Comece por aqui.' }, () => ({
  name: 'Sigo API', version: '1.0',
  auth: 'POST /api/auth/login (ou /register) devolve um token. Envie em todas as outras rotas: "Authorization: Bearer <token>". Para agentes, crie um token sem validade em POST /api/auth/tokens.',
  conventions: {
    dates: 'Dias no formato YYYY-MM-DD, sempre no fuso do usuário (settings.timezone). Horários HH:MM.',
    responses: 'GET devolve o recurso direto. POST/PUT/PATCH/DELETE devolvem { data, effects }: effects diz quanto XP entrou ou saiu, medalhas novas e se subiu de nível.',
    errors: '{ error: { code, message } } com o status HTTP certo (400 validação, 401 token, 404 não encontrado, 409 conflito).',
    ids: 'Ids são strings opacas. Use os valores devolvidos pelas rotas de listagem.',
  },
  endpoints: CATALOG.map(({ method, path, tag, summary, auth, query, body }) => ({ method, path, tag, summary, auth, query, body })),
}));

route('GET', '/api/health', { auth: false, tag: 'Meta', summary: 'Verifica se o servidor está no ar.' }, () => ({ ok: true, time: new Date().toISOString() }));
