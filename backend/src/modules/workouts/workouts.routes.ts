// Tela Treinos: fichas e treinos feitos.
import { moduleRoutes } from '../../http/router.ts';
import { int, limitOf, list, read, required, text } from '../../http/validate.ts';
import * as workouts from './workouts.service.ts';

const route = moduleRoutes('workouts');
const PLAN_FIELDS = { name: text, goal: text, duration_minutes: int, rest_seconds: int, exercises: list };

/* ---------- fichas ---------- */
route('GET', '/api/workouts/plans', { tag: 'Workouts', summary: 'Fichas de treino.' }, ({ user }) => workouts.plans(user));

route('POST', '/api/workouts/plans', {
  status: 201, tag: 'Workouts', summary: 'Cria uma ficha. kind: weight ou cardio (para cardio, reps = minutos).',
  body: {
    name: 'Treino A · Peito e tríceps', goal: 'Hipertrofia', duration_minutes: 60, rest_seconds: 90,
    exercises: [{ name: 'Supino reto', kind: 'weight', sets: 4, reps: 10, weight_kg: 60, rir: 2 }],
  },
}, ({ user, body }) => workouts.createPlan(user, read(body, { ...PLAN_FIELDS, name: required(text), exercises: required(list) })));

route('PATCH', '/api/workouts/plans/:id', { tag: 'Workouts', summary: 'Edita uma ficha.', body: { rest_seconds: 120 } },
  ({ user, params, body }) => workouts.editPlan(user, params.id, read(body, PLAN_FIELDS)));

route('DELETE', '/api/workouts/plans/:id', { tag: 'Workouts', summary: 'Apaga uma ficha (o histórico fica).' }, ({ user, params }) => workouts.destroyPlan(user, params.id));

/* ---------- treinos feitos ---------- */
route('GET', '/api/workouts/sessions', { tag: 'Workouts', summary: 'Treinos feitos, mais recentes primeiro.', query: { limit: 'padrão 50' } },
  ({ user, query }) => workouts.sessions(user, limitOf(query.limit, 50, 500)));

route('POST', '/api/workouts/sessions', {
  status: 201, tag: 'Workouts', summary: 'Registra um treino feito (+15 XP). sets: uma linha por série.',
  body: { plan_id: 'ID_DA_FICHA', duration_minutes: 55, sets: [{ exercise: 'Supino reto', weight_kg: 62.5, reps: 10, done: true }] },
}, ({ xp, body }) => workouts.logSession(xp, read(body, { plan_id: text, name: text, duration_minutes: required(int), sets: required(list) })));

route('GET', '/api/workouts/progress', {
  tag: 'Workouts', summary: 'Evolução: carga máxima por treino de um exercício e volume por semana.', query: { exercise: 'nome do exercício (opcional)' },
}, ({ user, query }) => workouts.evolution(user, query.exercise));
