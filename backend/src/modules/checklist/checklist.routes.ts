// Tela Checklist: hábitos e o checklist do dia.
import type { Frequency, HabitType } from '../../../../shared/api.types.ts';
import { activeHabits, allHabits } from '../../game/habits.ts';
import { today } from '../../game/user.ts';
import { moduleRoutes } from '../../http/router.ts';
import { day, int, list, number, oneOf, read, required, text, time } from '../../http/validate.ts';
import { isDay } from '../../lib/dates.ts';
import * as checklist from './checklist.service.ts';

const route = moduleRoutes('checklist');
const FREQUENCIES: Frequency[] = ['daily', 'times_per_week', 'weekdays', 'every_n_days', 'once', 'on_date'];
const TYPES: HabitType[] = ['check', 'number', 'minutes'];
const FIELDS = {
  label: text, description: text, frequency: oneOf(FREQUENCIES), times_per_week: int, weekdays: list, every_n_days: int, on_date: day,
  type: oneOf(TYPES), goal: number, unit: text, due_time: time, goal_id: text,
};

/* ---------- hábitos ---------- */
route('GET', '/api/habits', {
  tag: 'Habits', summary: 'Lista os hábitos ativos. Use ?include_archived=true para ver os arquivados.', query: { include_archived: 'true|false' },
}, ({ user, query }) => query.include_archived === 'true' ? allHabits(user) : activeHabits(user));

route('POST', '/api/habits', {
  status: 201, tag: 'Habits',
  summary: 'Cria um hábito. frequency: daily, times_per_week (com times_per_week: 3), weekdays (com weekdays: [1,3,5], 0 = domingo), every_n_days (com every_n_days: 2), once ou on_date (com on_date). type: check (padrão, só marcar), number ou minutes (com goal e unit).',
  body: { label: 'Ler', frequency: 'daily', type: 'number', goal: 20, unit: 'páginas', due_time: '22:00' },
}, ({ user, body }) => checklist.create(user, read(body, { ...FIELDS, label: required(text) })));

route('GET', '/api/habits/:id', { tag: 'Habits', summary: 'Um hábito, com o histórico dos últimos 30 dias.' }, ({ user, params }) => checklist.withHistory(user, params.id));

route('PATCH', '/api/habits/:id', {
  tag: 'Habits', summary: 'Edita um hábito. Mande só os campos que mudam.', body: { label: 'Ler 30 páginas', goal: 30 },
}, ({ user, params, body }) => checklist.edit(user, params.id, read(body, FIELDS)));

route('DELETE', '/api/habits/:id', { tag: 'Habits', summary: 'Arquiva o hábito (sai do checklist; o XP ganho continua).' }, ({ user, params }) => checklist.archive(user, params.id));

/* ---------- marcar ---------- */
route('POST', '/api/habits/:id/check', {
  tag: 'Checklist', summary: 'Marca o hábito como feito hoje (+5 XP; completar o dia dá +10 de combo). Para number/minutes, mande "value" (sem value = bate a meta).', body: { value: 20 },
}, ({ xp, params, body }) => checklist.check(xp, params.id, read(body, { value: number }).value));

route('POST', '/api/habits/:id/uncheck', { tag: 'Checklist', summary: 'Desmarca o hábito hoje (devolve só o XP que ele deu).' }, ({ xp, params }) => checklist.uncheck(xp, params.id));

route('POST', '/api/habits/:id/increment', {
  tag: 'Checklist', summary: 'Soma (ou subtrai, se negativo) ao valor de hoje de um hábito number/minutes.', body: { amount: 5 },
}, ({ xp, params, body }) => checklist.increment(xp, params.id, read(body, { amount: required(number) }).amount));

route('GET', '/api/checklist', {
  tag: 'Checklist', summary: 'Checklist de um dia: o que vence, o que já foi feito, hábitos semanais, combo e sequência. Padrão: hoje.', query: { day: 'YYYY-MM-DD (opcional)' },
}, ({ user, query }) => checklist.checklistOf(user, isDay(query.day) ? query.day : today(user)));
