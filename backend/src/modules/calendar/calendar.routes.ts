// Aba Calendário (no Início): o mês e cada dia.
import { today } from '../../game/user.ts';
import { moduleRoutes } from '../../http/router.ts';
import { isDay, isMonth } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import * as calendar from './calendar.service.ts';

const route = moduleRoutes('calendar');

route('GET', '/api/calendar', {
  tag: 'Calendar', summary: 'Mapa do mês: XP ganho e perdido por dia, dia ativo, dia forte (100+ XP) e quem venceu (egos).', query: { month: 'YYYY-MM (padrão: mês atual)' },
}, ({ user, query }) => calendar.monthMap(user, isMonth(query.month) ? query.month : today(user).slice(0, 7)));

route('GET', '/api/calendar/:day', { tag: 'Calendar', summary: 'Tudo que aconteceu num dia: eventos de XP, checklist, diário, vezes no Fluir, reflexão.' }, ({ user, params }) => {
  if (!isDay(params.day)) throw badRequest('day must be YYYY-MM-DD');
  return calendar.dayReport(user, params.day);
});
