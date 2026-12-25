// Aba Egos (em Autocontrole): o lado forte contra o fraco.
import { moduleRoutes } from '../../http/router.ts';
import { limitOf, oneOf, read, required, text } from '../../http/validate.ts';
import * as egos from './egos.service.ts';

const route = moduleRoutes('egos');

route('GET', '/api/egos/today', { tag: 'Egos', summary: 'Placar de hoje entre o lado forte e o fraco, linha do tempo dos votos e a reflexão do dia.' }, ({ user }) => egos.scoreboard(user));

route('GET', '/api/egos/reflections', {
  tag: 'Egos', summary: 'Histórico das reflexões diárias (quem venceu cada dia).', query: { limit: 'padrão 90' },
}, ({ user, query }) => egos.reflections(user, limitOf(query.limit, 90, 1000)));

route('PUT', '/api/egos/reflection', {
  tag: 'Egos', summary: 'Registra quem dominou hoje: good (disciplina) ou bad (impulso). A primeira do dia dá +10 XP; trocar depois não dá mais.', body: { winner: 'good' },
}, ({ xp, body }) => egos.reflect(xp, read(body, { winner: required(oneOf(['good', 'bad'])) }).winner));

route('PATCH', '/api/egos', {
  tag: 'Egos', summary: 'Renomeia os egos e escreve a ficha de cada um.',
  body: { good_name: 'Titã', bad_name: 'Sombra', good_profile: 'Acorda cedo e treina mesmo cansado', bad_profile: 'Aparece à noite e diz "só 5 minutinhos"' },
}, ({ user, body }) => egos.describe(user, read(body, { good_name: text, bad_name: text, good_profile: text, bad_profile: text })));
