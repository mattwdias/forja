// Aba Vícios (em Hábitos): vícios, recaídas e o plano para a hora difícil.
import { moduleRoutes } from '../../http/router.ts';
import { bool, int, read, required, text } from '../../http/validate.ts';
import * as vices from './vices.service.ts';

const route = moduleRoutes('vices');

route('GET', '/api/vices', { tag: 'Vices', summary: 'Vícios rastreados com dias limpos, recorde e recaídas.' }, ({ user }) => vices.vices(user));

route('POST', '/api/vices', {
  status: 201, tag: 'Vices', summary: 'Começa a rastrear um vício. clean_days: há quantos dias já está limpo (padrão 0). O novo entra em foco.', body: { name: 'Scroll infinito', clean_days: 0 },
}, ({ user, body }) => {
  const { name, clean_days } = read(body, { name: required(text), clean_days: int });
  return vices.create(user, name, clean_days);
});

route('PATCH', '/api/vices/:id', {
  tag: 'Vices', summary: 'Renomeia, coloca em foco (focus: true tira o foco dos outros) ou define o plano para a hora difícil (plan; "" apaga).',
  body: { name: 'Redes sociais', focus: true, plan: 'Quando a vontade vier, deixo o celular na sala.' },
}, ({ user, params, body }) => vices.edit(user, params.id, {
  ...read(body, { name: text, focus: bool }),
  plan: body.plan === undefined ? undefined : String(body.plan || '').slice(0, 500), // '' é valor: apaga o plano
}));

route('DELETE', '/api/vices/:id', { tag: 'Vices', summary: 'Para de rastrear e apaga o histórico de recaídas.' }, ({ user, params }) => vices.destroy(user, params.id));

route('POST', '/api/vices/:id/relapses', {
  status: 201, tag: 'Vices',
  summary: 'Registra uma recaída: zera o contador (o recorde fica guardado) e tira 20 XP. Revisar em até 24h devolve 10. Devolve relapse_id para desfazer.',
  body: { trigger: 'Tédio', note: 'À noite, cansado' },
}, ({ xp, params, body }) => vices.relapse(xp, params.id, read(body, { trigger: text, note: text })));

route('DELETE', '/api/vices/:id/relapses/:relapseId', {
  tag: 'Vices', summary: 'Desfaz uma recaída registrada por engano: o contador e o recorde voltam e o XP perdido é devolvido. Só vale para a recaída mais recente do vício.',
}, ({ xp, params }) => vices.undoRelapse(xp, params.id, params.relapseId));

route('POST', '/api/vices/:id/relapses/:relapseId/review', {
  tag: 'Vices', summary: 'Revisa uma recaída com o que aprendeu (+10 XP se for em até 24h).', body: { lesson: 'Celular carregando fora do quarto' },
}, ({ xp, params, body }) => vices.reviewRelapse(xp, params.id, params.relapseId, read(body, { lesson: required(text) }).lesson));
