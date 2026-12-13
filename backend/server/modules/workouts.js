// Módulo workouts. Tela Treinos: fichas e sessões.
const route = require('../app').moduleRoute('workouts');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, weekStart, sum } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= TREINOS ================= */
const normEx = a => (a || []).map(e => ({ name: String(e.name || '').trim(), kind: e.kind === 'cardio' ? 'cardio' : 'weight', sets: +e.sets || 1, reps: +e.reps || 0, weight_kg: +e.weight_kg || 0, rir: e.rir == null ? null : +e.rir })).filter(e => e.name);
route('GET', '/api/workouts/plans', { tag: 'Workouts', summary: 'Fichas de treino.' }, ({ u }) => db.prepare('SELECT * FROM workout_plans WHERE user_id=?').all(u.id).map(X.plan));
route('POST', '/api/workouts/plans', { status: 201, tag: 'Workouts', summary: 'Cria uma ficha. kind: weight ou cardio (para cardio, reps = minutos).', body: { name: 'Treino A · Peito e tríceps', goal: 'Hipertrofia', duration_minutes: 60, rest_seconds: 90, exercises: [{ name: 'Supino reto', kind: 'weight', sets: 4, reps: 10, weight_kg: 60, rir: 2 }] } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!', goal: 'string', duration_minutes: 'int', rest_seconds: 'int', exercises: 'array!' }), ex = normEx(b.exercises);
  if (!ex.length) throw bad('exercises needs at least one item with a name');
  const id = uid(); db.prepare('INSERT INTO workout_plans (id,user_id,name,goal,duration_minutes,rest_seconds,exercises) VALUES (?,?,?,?,?,?,?)').run(id, u.id, b.name, b.goal || '', b.duration_minutes ?? null, b.rest_seconds ?? 90, JSON.stringify(ex));
  return X.plan(own('workout_plans', id, u, 'Plan'));
});
route('PATCH', '/api/workouts/plans/:id', { tag: 'Workouts', summary: 'Edita uma ficha.', body: { rest_seconds: 120 } }, ({ u, params, body }) => {
  const p = X.plan(own('workout_plans', params.id, u, 'Plan')), n = { ...p, ...pick(body, { name: 'string', goal: 'string', duration_minutes: 'int', rest_seconds: 'int', exercises: 'array' }) };
  if (body.exercises) n.exercises = normEx(body.exercises);
  db.prepare('UPDATE workout_plans SET name=?,goal=?,duration_minutes=?,rest_seconds=?,exercises=? WHERE id=?').run(n.name, n.goal, n.duration_minutes, n.rest_seconds, JSON.stringify(n.exercises), p.id);
  return X.plan(own('workout_plans', p.id, u, 'Plan'));
});
route('DELETE', '/api/workouts/plans/:id', { tag: 'Workouts', summary: 'Apaga uma ficha (o histórico fica).' }, ({ u, params }) => { own('workout_plans', params.id, u, 'Plan'); db.prepare('DELETE FROM workout_plans WHERE id=?').run(params.id); return { deleted: params.id }; });
route('GET', '/api/workouts/sessions', { tag: 'Workouts', summary: 'Treinos feitos, mais recentes primeiro.', query: { limit: 'padrão 50' } }, ({ u, query }) => db.prepare('SELECT * FROM workout_sessions WHERE user_id=? ORDER BY ts DESC LIMIT ?').all(u.id, Math.min(500, +query.limit || 50)).map(X.session));
route('POST', '/api/workouts/sessions', { status: 201, tag: 'Workouts', summary: 'Registra um treino feito (+15 XP). sets: uma linha por série.', body: { plan_id: 'ID_DA_FICHA', duration_minutes: 55, sets: [{ exercise: 'Supino reto', weight_kg: 62.5, reps: 10, done: true }] } }, ({ u, ctx, body }) => {
  const b = pick(body, { plan_id: 'string', name: 'string', duration_minutes: 'int!', sets: 'array!' });
  const plan = b.plan_id ? own('workout_plans', b.plan_id, u, 'Plan') : null;
  const sets = b.sets.map(s => ({ exercise: String(s.exercise || ''), weight_kg: +s.weight_kg || 0, reps: +s.reps || 0, done: s.done !== false })).filter(s => s.exercise);
  if (!sets.some(s => s.done)) throw bad('At least one set must be done');
  const name = b.name || plan?.name || 'Treino livre', id = uid();
  db.prepare('INSERT INTO workout_sessions (id,user_id,plan_id,name,ts,day,duration_minutes,sets,volume_kg) VALUES (?,?,?,?,?,?,?,?,?)').run(id, u.id, plan?.id || null, name, Date.now(), E.today(u), b.duration_minutes, JSON.stringify(sets), sum(sets.filter(s => s.done).map(s => s.weight_kg * s.reps)));
  E.addXP(ctx, E.RULES.workout_logged, 'Treino: ' + name, 'workout');
  return X.session(own('workout_sessions', id, u, 'Session'));
});
route('GET', '/api/workouts/progress', { tag: 'Workouts', summary: 'Evolução: carga máxima por treino de um exercício e volume por semana.', query: { exercise: 'nome do exercício (opcional)' } }, ({ u, query }) => {
  const ses = db.prepare('SELECT * FROM workout_sessions WHERE user_id=? ORDER BY ts').all(u.id).map(X.session);
  const exercises = [...new Set(ses.flatMap(s => s.sets.filter(x => x.weight_kg > 0).map(x => x.exercise)))];
  const ex = query.exercise || exercises[0];
  const weeks = {}; ses.forEach(s => { const w = weekStart(s.day); weeks[w] = (weeks[w] || 0) + s.volume_kg; });
  return { exercises, exercise: ex || null, max_weight: ses.map(s => ({ day: s.day, weight_kg: Math.max(0, ...s.sets.filter(x => x.exercise === ex && x.done).map(x => x.weight_kg)) })).filter(p => p.weight_kg > 0), weekly_volume_kg: Object.entries(weeks).sort().map(([week_start, volume_kg]) => ({ week_start, volume_kg: Math.round(volume_kg) })) };
});
