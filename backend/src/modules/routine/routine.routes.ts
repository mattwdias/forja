// Tela Rotina: os blocos do dia.
import { ROUTINE_CATEGORIES } from '../../game/catalog.ts';
import { today } from '../../game/user.ts';
import { moduleRoutes } from '../../http/router.ts';
import { list, oneOf, read, required, text, time } from '../../http/validate.ts';
import { isDay } from '../../lib/dates.ts';
import * as routine from './routine.service.ts';

const route = moduleRoutes('routine');
const FIELDS = { name: text, start: time, end: time, category: oneOf(ROUTINE_CATEGORIES), weekdays: list, goal_id: text, action_id: text };

route('GET', '/api/routine/blocks', { tag: 'Routine', summary: 'Todos os blocos da rotina semanal.' }, ({ user }) => routine.blocks(user));

route('GET', '/api/routine/day', { tag: 'Routine', summary: 'Blocos de um dia, em ordem. Padrão: hoje.', query: { day: 'YYYY-MM-DD (opcional)' } }, ({ user, query }) => {
  const day = isDay(query.day) ? query.day : today(user);
  return { day, blocks: routine.blocksOn(user, day) };
});

route('POST', '/api/routine/blocks', {
  status: 201, tag: 'Routine', summary: 'Cria um bloco de tempo. category: work, exercise, study, leisure, routine, other. weekdays: 0 = domingo.',
  body: { name: 'Academia', start: '06:30', end: '07:30', category: 'exercise', weekdays: [1, 3, 5] },
}, ({ user, body }) => routine.create(user, read(body, { ...FIELDS, name: required(text), start: required(time), end: required(time), weekdays: required(list) })));

route('PATCH', '/api/routine/blocks/:id', { tag: 'Routine', summary: 'Edita um bloco.', body: { end: '08:00' } }, ({ user, params, body }) => routine.edit(user, params.id, read(body, FIELDS)));

route('DELETE', '/api/routine/blocks/:id', { tag: 'Routine', summary: 'Apaga um bloco.' }, ({ user, params }) => routine.destroy(user, params.id));
