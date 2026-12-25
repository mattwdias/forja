// A base do app: o estado completo, backup (exportar e importar) e dados de exemplo.
import { moduleRoutes } from '../../http/router.ts';
import { seedDemo } from '../../seed/seed.ts';
import * as core from './core.service.ts';

const route = moduleRoutes('core');

route('GET', '/api/state', {
  tag: 'Dashboard', summary: 'Tudo de uma vez (menos vídeos). É o que o app web carrega; para agentes, prefira as rotas específicas.',
}, ({ user }) => core.fullState(user));

route('GET', '/api/export', {
  tag: 'Data', async: true,
  summary: 'Exporta todos os seus dados em JSON (backup). Se houver notas no cofre, precisa do cofre aberto (POST /api/notes/vault/unlock), porque o backup leva o conteúdo delas.',
}, ({ user }) => core.exportData(user));

route('POST', '/api/import', {
  tag: 'Data', summary: 'Restaura um backup gerado por GET /api/export. Substitui tudo.', body: { tables: {}, settings: {} },
}, ({ user, body }) => core.importData(user, body));

route('DELETE', '/api/data', { tag: 'Data', summary: 'Apaga todos os seus registros (a conta continua). Sem volta.' }, ({ user }) => core.wipeAndReset(user));

route('POST', '/api/demo', { tag: 'Data', summary: 'Substitui seus dados por 34 dias de dados de exemplo (para explorar o app).' }, ({ user }) => {
  core.wipe(user);
  seedDemo(user);
  return { seeded: true };
});
