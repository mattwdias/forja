// Módulo checklist. Tela Checklist: hábitos e o checklist do dia.
const route = require('../app').moduleRoute('checklist');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, HttpError, addDays, isDay } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= HÁBITOS ================= */
const FREQ = 'enum:daily|times_per_week|weekdays|every_n_days|once|on_date';
const habitBody = { label: 'string', description: 'string', frequency: FREQ, times_per_week: 'int', weekdays: 'array', every_n_days: 'int', on_date: 'day', type: 'enum:check|number|minutes', goal: 'number', unit: 'string', due_time: 'time', goal_id: 'string' };
function validateHabit(h) {
  if (h.frequency === 'times_per_week' && !(h.times_per_week >= 1 && h.times_per_week <= 7)) throw bad('times_per_week must be 1..7');
  if (h.frequency === 'weekdays' && !(Array.isArray(h.weekdays) && h.weekdays.length && h.weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6))) throw bad('weekdays must be a non-empty array of 0..6 (0 = Sunday)');
  if (h.frequency === 'every_n_days' && !(h.every_n_days >= 2)) throw bad('every_n_days must be >= 2');
  if (h.frequency === 'on_date' && !h.on_date) throw bad('on_date is required for frequency on_date');
  if (h.type !== 'check' && !(h.goal > 0)) throw bad('goal must be > 0 for number/minutes habits');
}
route('GET', '/api/habits', { tag: 'Habits', summary: 'Lista os hábitos ativos. Use ?include_archived=true para ver os arquivados.', query: { include_archived: 'true|false' } }, ({ u, query }) => E.listHabits(u, query.include_archived === 'true'));
route('POST', '/api/habits', { status: 201, tag: 'Habits', summary: 'Cria um hábito. frequency: daily, times_per_week (com times_per_week: 3), weekdays (com weekdays: [1,3,5], 0 = domingo), every_n_days (com every_n_days: 2), once ou on_date (com on_date). type: check (padrão, só marcar), number ou minutes (com goal e unit).', body: { label: 'Ler', frequency: 'daily', type: 'number', goal: 20, unit: 'páginas', due_time: '22:00' } }, ({ u, body }) => {
  const b = pick(body, { ...habitBody, label: 'string!' });
  const h = { frequency: 'daily', type: 'check', weekdays: [], ...b };
  validateHabit(h);
  const id = uid();
  db.prepare('INSERT INTO habits (id,user_id,label,description,frequency,times_per_week,weekdays,every_n_days,on_date,start_day,type,goal,unit,due_time,goal_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, u.id, h.label, h.description || '', h.frequency, h.times_per_week ?? null, JSON.stringify(h.weekdays || []), h.every_n_days ?? null, h.on_date ?? null, E.today(u), h.type, h.goal ?? null, h.unit || '', h.due_time ?? null, h.goal_id ?? null, Date.now());
  return X.habit(own('habits', id, u, 'Habit'));
});
route('GET', '/api/habits/:id', { tag: 'Habits', summary: 'Um hábito, com o histórico dos últimos 30 dias.' }, ({ u, params }) => {
  const h = X.habit(own('habits', params.id, u, 'Habit'));
  return { ...h, history: db.prepare('SELECT day, value FROM habit_logs WHERE habit_id=? AND day>=? ORDER BY day').all(h.id, addDays(E.today(u), -30)) };
});
route('PATCH', '/api/habits/:id', { tag: 'Habits', summary: 'Edita um hábito. Mande só os campos que mudam.', body: { label: 'Ler 30 páginas', goal: 30 } }, ({ u, params, body }) => {
  const cur = X.habit(own('habits', params.id, u, 'Habit')), b = pick(body, habitBody), h = { ...cur, ...b };
  validateHabit(h);
  db.prepare('UPDATE habits SET label=?,description=?,frequency=?,times_per_week=?,weekdays=?,every_n_days=?,on_date=?,type=?,goal=?,unit=?,due_time=?,goal_id=? WHERE id=?')
    .run(h.label, h.description, h.frequency, h.times_per_week ?? null, JSON.stringify(h.weekdays || []), h.every_n_days ?? null, h.on_date ?? null, h.type, h.goal ?? null, h.unit, h.due_time ?? null, h.goal_id ?? null, h.id);
  return X.habit(own('habits', h.id, u, 'Habit'));
});
route('DELETE', '/api/habits/:id', { tag: 'Habits', summary: 'Arquiva o hábito (sai do checklist; o XP ganho continua).' }, ({ u, params }) => { own('habits', params.id, u, 'Habit'); db.prepare('UPDATE habits SET archived=1 WHERE id=?').run(params.id); return { archived: params.id }; });
const habitRow = (u, id) => X.habit(own('habits', id, u, 'Habit'));
route('POST', '/api/habits/:id/check', { tag: 'Checklist', summary: 'Marca o hábito como feito hoje (+5 XP; completar o dia dá +10 de combo). Para number/minutes, mande "value" (sem value = bate a meta).', body: { value: 20 } }, ({ u, ctx, params, body }) => {
  const h = habitRow(u, params.id); if (h.archived) throw new HttpError(409, 'archived', 'Habit is archived');
  const b = pick(body, { value: 'number' });
  return { habit_id: h.id, ...E.setHabitValue(ctx, h, h.type === 'check' ? 1 : (b.value ?? h.goal)) };
});
route('POST', '/api/habits/:id/uncheck', { tag: 'Checklist', summary: 'Desmarca o hábito hoje (devolve só o XP que ele deu).' }, ({ u, ctx, params }) => ({ habit_id: params.id, ...E.setHabitValue(ctx, habitRow(u, params.id), null) }));
route('POST', '/api/habits/:id/increment', { tag: 'Checklist', summary: 'Soma (ou subtrai, se negativo) ao valor de hoje de um hábito number/minutes.', body: { amount: 5 } }, ({ u, ctx, params, body }) => {
  const h = habitRow(u, params.id), b = pick(body, { amount: 'number!' });
  if (h.type === 'check') throw bad('increment only works for number/minutes habits; use /check');
  return { habit_id: h.id, ...E.setHabitValue(ctx, h, Math.max(0, (E.logValue(h, E.today(u)) || 0) + b.amount)) };
});
route('GET', '/api/checklist', { tag: 'Checklist', summary: 'Checklist de um dia: o que vence, o que já foi feito, hábitos semanais, combo e sequência. Padrão: hoje.', query: { day: 'YYYY-MM-DD (opcional)' } }, ({ u, query }) => {
  const day = query.day && isDay(query.day) ? query.day : E.today(u), st = E.dayStatus(u, day);
  return {
    day, total: st.total, completed: st.completed, all_done: st.all_done, rest_day: st.rest_day,
    combo_earned: !!db.prepare('SELECT 1 FROM combos WHERE user_id=? AND day=?').get(u.id, day),
    items: st.due.map(h => ({ ...h, value: E.logValue(h, day), done: E.isDone(h, day), overdue: day === E.today(u) && !!E.isOverdue(u, h, day) })),
    weekly: E.listHabits(u).filter(h => h.frequency === 'times_per_week').map(h => ({ ...h, done_today: E.isDone(h, day), done_this_week: E.weekCount(h, day), target: h.times_per_week })),
    streak: X.progress(u).streak, xp: E.dayXP(u, day),
  };
});
