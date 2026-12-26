// Aba Fluir (em Autocontrole): levar a energia do impulso para uma ação boa.
import { CHANNELING_ACTIONS } from '../../game/catalog.ts';
import { moduleRoutes } from '../../http/router.ts';
import { int, limitOf, read, required, text } from '../../http/validate.ts';
import * as channelings from './channelings.service.ts';

const route = moduleRoutes('channelings');

route('GET', '/api/channelings', {
  tag: 'Channeling', summary: 'Histórico do Fluir (impulso transformado em ação), mais recentes primeiro.', query: { limit: 'padrão 50' },
}, ({ user, query }) => channelings.latest(user, limitOf(query.limit, 50, 500)));

route('GET', '/api/channelings/actions', { auth: false, tag: 'Channeling', summary: 'Sugestões de ações para onde mandar a energia do impulso.' }, () => CHANNELING_ACTIONS);

route('POST', '/api/channelings', {
  status: 201, tag: 'Channeling',
  summary: 'Registra uma vez no Fluir (uma vontade vencida): vontade antes e depois (0 a 10) e a ação feita. vice_id liga a vontade a um vício. A primeira do dia dá +20 XP.',
  body: { urge_before: 8, urge_after: 3, action: 'Banho gelado', breathing_minutes: 5, reason: 'Quero chegar nos 90 dias', note: '', vice_id: null },
}, ({ xp, body }) => channelings.create(xp, read(body, {
  urge_before: required(int), urge_after: required(int), action: required(text), breathing_minutes: int, reason: text, note: text, vice_id: text,
})));
