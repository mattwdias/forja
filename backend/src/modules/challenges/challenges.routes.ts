// Tela Desafios: 14 ou 30 dias com regras fixas.
import { moduleRoutes } from '../../http/router.ts';
import * as challenges from './challenges.service.ts';

const route = moduleRoutes('challenges');

route('GET', '/api/challenges', { tag: 'Challenges', summary: 'Catálogo de desafios, o ativo (se houver) e os concluídos.' }, ({ user }) => challenges.overview(user));

route('POST', '/api/challenges/:slug/start', {
  status: 201, tag: 'Challenges', summary: 'Começa um desafio hoje (um por vez). slugs: monk-mode, screen-fast, gym-month, money-reset.',
}, ({ user, params }) => challenges.start(user, params.slug));

route('POST', '/api/challenges/active/rules/:index/toggle', {
  tag: 'Challenges', summary: 'Marca ou desmarca uma regra do desafio hoje (índice começa em 0). Todas cumpridas = +10 XP; completar os dias = +60 XP e medalha.',
}, ({ xp, params }) => challenges.toggleRule(xp, Number(params.index)));

route('POST', '/api/challenges/active/quit', { tag: 'Challenges', summary: 'Desiste do desafio ativo (o XP dos dias cumpridos fica).' }, ({ user }) => challenges.quit(user));
