// Tela Metas: identidade, metas com plano de ação e a semana.
import { AREAS, ROUTINE_CATEGORIES } from '../../game/catalog.ts';
import { moduleRoutes } from '../../http/router.ts';
import { day, int, list, number, oneOf, read, required, text, time } from '../../http/validate.ts';
import * as goals from './goals.service.ts';
import * as weeks from './weeks.service.ts';

const route = moduleRoutes('goals');

/* ---------- identidade ---------- */
route('GET', '/api/identity', {
  tag: 'Goals', summary: 'Identidade: quem você é e os seus valores e princípios (o que sustenta e o que rejeita). É o critério que orienta as metas.',
}, ({ user }) => user.settings.identity);

route('PUT', '/api/identity', {
  tag: 'Goals', summary: 'Define a identidade.',
  body: { who_i_am: 'Alguém que cumpre o que promete a si mesmo', i_sustain: ['Treino', 'Sono', 'Honestidade'], i_reject: ['Rolagem infinita', 'Promessa vazia'] },
}, ({ user, body }) => goals.setIdentity(user, read(body, { who_i_am: text, i_sustain: list, i_reject: list })));

/* ---------- metas ---------- */
const GOAL_FIELDS = {
  title: text, area: oneOf(AREAS), why: text, target_date: day, metric_unit: text, metric_start: number, metric_target: number, metric_current: number,
  obstacles: text, short_term_benefits: text, mid_term_benefits: text, if_then_plan: text, expected_feeling: text,
};

route('GET', '/api/goals', {
  tag: 'Goals', summary: 'Metas com progresso, plano de ação (6 campos), ações, hábitos e blocos de rotina ligados. status: active (padrão), achieved, dropped ou all.',
  query: { status: 'active|achieved|dropped|all', area: 'health|career|finance|… (opcional)' },
}, ({ user, query }) => goals.goals(user, query.status || 'active', query.area));

route('POST', '/api/goals', {
  status: 201, tag: 'Goals',
  summary: 'Cria uma meta. Áreas: health, career, finance, relationships, mind, learning, leisure, spirituality, personal. Os campos do plano de ação são opcionais.',
  body: {
    title: 'Correr uma meia maratona', area: 'health', why: 'Provar para mim que consigo constância', target_date: '2027-06-30',
    metric_unit: 'km', metric_start: 5, metric_target: 21, metric_current: 5, obstacles: 'Preguiça de manhã', short_term_benefits: 'Mais energia',
    mid_term_benefits: 'Saúde e disciplina', if_then_plan: 'Se chover, faço esteira', expected_feeling: 'Orgulho',
  },
}, ({ user, body }) => goals.create(user, read(body, { ...GOAL_FIELDS, title: required(text) })));

route('GET', '/api/goals/:id', { tag: 'Goals', summary: 'Uma meta com plano de ação, ações, hábitos e blocos de rotina.' }, ({ user, params }) => goals.goal(user, params.id));

route('PATCH', '/api/goals/:id', {
  tag: 'Goals', summary: 'Edita a meta, o plano de ação ou a métrica (ex.: atualizar metric_current).', body: { metric_current: 10, if_then_plan: 'Se faltar tempo, corro 20 minutos' },
}, ({ user, params, body }) => goals.edit(user, params.id, read(body, GOAL_FIELDS)));

route('POST', '/api/goals/:id/achieve', { tag: 'Goals', summary: 'Marca a meta como alcançada (+50 XP).' }, ({ xp, params }) => goals.achieve(xp, params.id));

route('POST', '/api/goals/:id/drop', {
  tag: 'Goals', summary: 'Desiste da meta, sem perder XP (metas mudam; tudo bem).',
}, ({ user, params }) => goals.edit(user, params.id, { status: 'dropped' }));

route('POST', '/api/goals/:id/reopen', {
  tag: 'Goals', summary: 'Reabre uma meta alcançada ou abandonada.',
}, ({ user, params }) => goals.edit(user, params.id, { status: 'active', achieved_at: null }));

route('DELETE', '/api/goals/:id', {
  tag: 'Goals', summary: 'Apaga a meta e suas ações. Hábitos e blocos ligados continuam, só perdem o vínculo.',
}, ({ user, params }) => goals.destroy(user, params.id));

/* ---------- plano de ação ---------- */
route('POST', '/api/goals/:id/actions', {
  status: 201, tag: 'Goals', summary: 'Adiciona uma ação ao plano da meta: o quê, como e quando.',
  body: { title: 'Comprar tênis de corrida', how: 'Loja do shopping, até R$ 400', due_day: '2026-12-20' },
}, ({ user, params, body }) => goals.addAction(user, params.id, read(body, { title: required(text), how: text, due_day: day })));

route('PATCH', '/api/goals/:id/actions/:actionId', {
  tag: 'Goals', summary: 'Edita uma ação. status: todo, doing ou done (done dá +10 XP; voltar desfaz).', body: { status: 'doing', due_day: '2026-12-22' },
}, ({ xp, params, body }) => goals.editAction(xp, params.id, params.actionId, read(body, {
  title: text, how: text, due_day: day, status: oneOf(['todo', 'doing', 'done']), position: int,
})));

route('DELETE', '/api/goals/:id/actions/:actionId', { tag: 'Goals', summary: 'Remove uma ação do plano.' }, ({ user, params }) => goals.destroyAction(user, params.id, params.actionId));

route('POST', '/api/goals/:id/actions/:actionId/schedule', {
  status: 201, tag: 'Goals', summary: 'Leva a ação para a rotina: cria um bloco de tempo ligado à meta e à ação.', body: { weekdays: [2, 4], start: '19:00', end: '20:00', category: 'study' },
}, ({ user, params, body }) => goals.scheduleAction(user, params.id, params.actionId, read(body, {
  weekdays: required(list), start: required(time), end: required(time), category: oneOf(ROUTINE_CATEGORIES), name: text,
})));

route('POST', '/api/goals/:id/habits', {
  status: 201, tag: 'Goals', summary: 'Cria um hábito que sustenta a meta (aparece no checklist e conta no progresso da meta).',
  body: { label: 'Correr 30 min', frequency: 'weekdays', weekdays: [1, 3, 5] },
}, ({ user, params, body }) => goals.addHabit(user, params.id, read(body, {
  label: required(text), frequency: oneOf(['daily', 'times_per_week', 'weekdays', 'every_n_days']), times_per_week: int, weekdays: list, every_n_days: int, due_time: time,
})));

/* ---------- semana ---------- */
route('GET', '/api/weeks/current', { tag: 'Goals', summary: 'A semana atual: até 3 metas prioritárias, foco e revisão.' }, ({ user }) => weeks.currentWeek(user));

route('GET', '/api/weeks', { tag: 'Goals', summary: 'Histórico das semanas (prioridades e revisões).' }, ({ user }) => weeks.weeks(user));

route('PUT', '/api/weeks/:weekStart', {
  tag: 'Goals', summary: 'Define as prioridades (no máximo 3 metas) e o foco da semana. weekStart: qualquer dia da semana (vira a segunda-feira).',
  body: { priorities: ['ID_META_1', 'ID_META_2'], focus: 'Constância no treino' },
}, ({ user, params, body }) => weeks.plan(user, params.weekStart, read(body, { priorities: list, focus: text })));

route('POST', '/api/weeks/:weekStart/review', {
  tag: 'Goals', summary: 'Revisão semanal: o que avançou, o que travou e o que ajustar. A primeira revisão da semana dá +20 XP.',
  body: { went_well: 'Treinei 3x', got_stuck: 'Diário à noite', adjust: 'Escrever no almoço' },
}, ({ xp, params, body }) => weeks.review(xp, params.weekStart, read(body, { went_well: text, got_stuck: text, adjust: text })));
