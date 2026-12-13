// Pilares: hábitos/checklist, diário, quests, vícios, rotina, desafios, canalização, egos, calendário.
const { route } = require('../app');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const gerarQuest = require('../agent/gerar-quest');
const { uid, pick, bad, notFound, HttpError, addDays, diffDays, dayKey, weekday, stepDate, isMonth, isDay, J } = require('../util');

const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };
const tsDay = (u, ts) => dayKey(u.settings.timezone, new Date(ts));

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

/* ================= DIÁRIO ================= */
route('GET', '/api/diary', { tag: 'Diary', summary: 'Entradas do diário. Filtre por mês ou ano.', query: { month: 'YYYY-MM (opcional)', year: 'YYYY (opcional)' } }, ({ u, query }) => {
  const like = isMonth(query.month) ? query.month + '%' : /^\d{4}$/.test(query.year || '') ? query.year + '%' : '%';
  return db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day LIKE ? ORDER BY day DESC').all(u.id, like).map(X.diary);
});
route('GET', '/api/diary/:day', { tag: 'Diary', summary: 'A entrada de um dia.' }, ({ u, params }) => { const r = db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(u.id, params.day); if (!r) throw notFound('Diary entry'); return X.diary(r); });
route('PUT', '/api/diary/:day', { tag: 'Diary', summary: 'Escreve ou reescreve a entrada de um dia (até 3 dias atrás). Só a entrada nova de hoje dá +10 XP. emotions usa os nomes de settings.emotions.', body: { text: 'Hoje foi um dia bom…', gratitude: ['Saúde', 'Família', 'Café'], milestone: 'Corri 5 km sem parar', emotions: ['Calma', 'Foco'] } }, ({ u, ctx, params, body }) => {
  const day = params.day, t = E.today(u);
  if (!isDay(day)) throw bad('day must be YYYY-MM-DD');
  const back = diffDays(day, t);
  if (back < 0) throw bad('Cannot write in the future');
  if (back > E.RULES.diary_backfill_days) throw new HttpError(409, 'too_old', `Only the last ${E.RULES.diary_backfill_days} days can be written`);
  const b = pick(body, { text: 'string!', gratitude: 'array', milestone: 'string', emotions: 'array' });
  const existed = db.prepare('SELECT 1 FROM diary_entries WHERE user_id=? AND day=?').get(u.id, day);
  db.prepare('INSERT INTO diary_entries (user_id,day,text,gratitude,milestone,emotions,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET text=excluded.text, gratitude=excluded.gratitude, milestone=excluded.milestone, emotions=excluded.emotions, updated_at=excluded.updated_at')
    .run(u.id, day, b.text, JSON.stringify((b.gratitude || []).map(String).slice(0, 3)), b.milestone || '', JSON.stringify((b.emotions || []).map(String)), Date.now());
  if (!existed && day === t && !u.settings.paper_diary && !E.hasRef(u, 'diary:' + day)) E.addXP(ctx, E.RULES.diary_written, 'Escreveu no diário', 'mind', { ref: 'diary:' + day });
  return X.diary(db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(u.id, day));
});
route('PUT', '/api/diary-emotions', { tag: 'Diary', summary: 'Define as listas de emoções dos três grupos: quero cultivar, observar e reduzir.', body: { cultivate: ['Calma', 'Gratidão'], observe: ['Ansiedade'], reduce: ['Raiva'] } }, ({ u, body }) => {
  const b = pick(body, { cultivate: 'array', observe: 'array', reduce: 'array' });
  u.settings.emotions = { ...u.settings.emotions, ...b }; E.saveSettings(u); return u.settings.emotions;
});

/* ================= QUESTS ================= */
const DIFF = 'enum:easy|normal|hard|legendary', REP = 'enum:once|weekly|monthly|yearly';
const normSteps = a => (a || []).map(s => typeof s === 'string' ? { title: s, done: false } : { title: String(s.title || ''), done: !!s.done }).filter(s => s.title);
route('GET', '/api/quests', { tag: 'Quests', summary: 'Lista quests. status: active (padrão), completed, abandoned ou all.', query: { status: 'active|completed|abandoned|all' } }, ({ u, query }) => {
  const st = query.status || 'active';
  return (st === 'all' ? db.prepare('SELECT * FROM quests WHERE user_id=? ORDER BY created_at DESC').all(u.id) : db.prepare('SELECT * FROM quests WHERE user_id=? AND status=? ORDER BY created_at DESC').all(u.id, st)).map(X.quest);
});
const QCAT = 'enum:' + Object.keys(E.QUEST_CATEGORIES).join('|');
route('POST', '/api/quests', { status: 201, tag: 'Quests', summary: `Cria uma quest (desafio fora da zona de conforto). XP por dificuldade: easy 10, normal 20, hard 40, legendary 100. category (opcional): ${Object.keys(E.QUEST_CATEGORIES).join(', ')}.`, body: { title: 'Puxar assunto com um estranho', detail: 'Na academia', difficulty: 'normal', category: 'social', repeat: 'once', steps: ['Escolher o lugar', 'Ir sozinho'], due_day: '2026-12-31' } }, ({ u, body }) => {
  const b = pick(body, { title: 'string!', detail: 'string', difficulty: DIFF, category: QCAT, repeat: REP, steps: 'array', due_day: 'day' }), id = uid();
  db.prepare('INSERT INTO quests (id,user_id,title,detail,difficulty,category,repeat,steps,due_day,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, u.id, b.title, b.detail || '', b.difficulty || 'normal', b.category || null, b.repeat || 'once', JSON.stringify(normSteps(b.steps)), b.due_day || null, Date.now());
  return X.quest(own('quests', id, u, 'Quest'));
});
route('POST', '/api/quests/generate', { async: true, tag: 'Quests', summary: `Sugere uma quest nova, como rascunho (não salva). Com a IA ligada, ela escreve a partir da identidade, das metas, da cidade do Perfil e das últimas quests; sem IA, ou se ela falhar, sorteia uma das quests prontas (aí vem "ai_error"). A dificuldade sobe quando você vem concluindo e desce quando abandona; mande "difficulty" para escolher. category: ${Object.keys(E.QUEST_CATEGORIES).join(', ')} (sem ela, sorteia uma diferente das últimas quests e de avoid_categories). exclude: títulos já sugeridos, para não repetir. Para aceitar, mande o rascunho para POST /api/quests. "source" diz de onde veio: ai ou local.`, body: { category: 'social', exclude: ['Puxar conversa com um desconhecido'], avoid_categories: ['coragem'] } }, async ({ u, body }) => {
  const b = pick(body, { category: QCAT, difficulty: DIFF, exclude: 'array', avoid_categories: 'array' });
  return gerarQuest.generate(u, b);
});
route('GET', '/api/quests/:id', { tag: 'Quests', summary: 'Uma quest.' }, ({ u, params }) => X.quest(own('quests', params.id, u, 'Quest')));
route('PATCH', '/api/quests/:id', { tag: 'Quests', summary: 'Edita título, detalhe, dificuldade, categoria, repetição, passos ou prazo.', body: { title: 'Novo título', steps: [{ title: 'Passo 1', done: true }] } }, ({ u, params, body }) => {
  const q = X.quest(own('quests', params.id, u, 'Quest')), b = pick(body, { title: 'string', detail: 'string', difficulty: DIFF, category: QCAT, repeat: REP, steps: 'array', due_day: 'day' }), n = { ...q, ...b };
  if (b.steps) n.steps = normSteps(b.steps);
  db.prepare('UPDATE quests SET title=?,detail=?,difficulty=?,category=?,repeat=?,steps=?,due_day=? WHERE id=?').run(n.title, n.detail, n.difficulty, n.category, n.repeat, JSON.stringify(n.steps), n.due_day, q.id);
  return X.quest(own('quests', q.id, u, 'Quest'));
});
route('POST', '/api/quests/:id/steps/:index/toggle', { tag: 'Quests', summary: 'Marca ou desmarca um passo da quest (índice começa em 0).' }, ({ u, params }) => {
  const q = X.quest(own('quests', params.id, u, 'Quest')), i = +params.index;
  if (q.status !== 'active') throw new HttpError(409, 'not_active', 'Quest is not active');
  if (!q.steps[i]) throw notFound('Step'); q.steps[i].done = !q.steps[i].done;
  db.prepare('UPDATE quests SET steps=? WHERE id=?').run(JSON.stringify(q.steps), q.id); return X.quest(own('quests', q.id, u, 'Quest'));
});
route('POST', '/api/quests/:id/complete', { tag: 'Quests', summary: 'Conclui a quest e ganha o XP da dificuldade. Quests que repetem criam a próxima rodada.' }, ({ u, ctx, params }) => {
  const q = X.quest(own('quests', params.id, u, 'Quest'));
  if (q.status !== 'active') throw new HttpError(409, 'not_active', 'Quest is not active');
  db.prepare("UPDATE quests SET status='completed', completed_at=?, steps=? WHERE id=?").run(Date.now(), JSON.stringify(q.steps.map(s => ({ ...s, done: true }))), q.id);
  E.addXP(ctx, E.RULES.quest_completed[q.difficulty], 'Quest: ' + q.title, 'quests', { ref: 'quest:' + q.id });
  let next = null;
  if (q.repeat !== 'once') {
    next = uid(); const every = { weekly: 'week', monthly: 'month', yearly: 'year' }[q.repeat];
    db.prepare('INSERT INTO quests (id,user_id,title,detail,difficulty,category,repeat,steps,due_day,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(next, u.id, q.title, q.detail, q.difficulty, q.category, q.repeat, JSON.stringify(q.steps.map(s => ({ title: s.title, done: false }))), stepDate(q.due_day || E.today(u), every), Date.now());
  }
  return { quest: X.quest(own('quests', q.id, u, 'Quest')), next_round: next ? X.quest(own('quests', next, u, 'Quest')) : null };
});
route('POST', '/api/quests/:id/abandon', { tag: 'Quests', summary: 'Abandona a quest (−10 XP).' }, ({ u, ctx, params }) => {
  const q = own('quests', params.id, u, 'Quest'); if (q.status !== 'active') throw new HttpError(409, 'not_active', 'Quest is not active');
  db.prepare("UPDATE quests SET status='abandoned' WHERE id=?").run(q.id); E.addXP(ctx, E.RULES.quest_abandoned, 'Quest abandonada: ' + q.title, 'quests');
  return X.quest(own('quests', q.id, u, 'Quest'));
});
route('DELETE', '/api/quests/:id', { tag: 'Quests', summary: 'Apaga a quest. Se estiver ativa, conta como abandono (−10 XP).' }, ({ u, ctx, params }) => {
  const q = own('quests', params.id, u, 'Quest'); if (q.status === 'active') E.addXP(ctx, E.RULES.quest_abandoned, 'Quest abandonada: ' + q.title, 'quests');
  db.prepare('DELETE FROM quests WHERE id=?').run(q.id); return { deleted: q.id };
});

/* ================= VÍCIOS ================= */
route('GET', '/api/vices', { tag: 'Vices', summary: 'Vícios rastreados com dias limpos, recorde e recaídas.' }, ({ u }) => db.prepare('SELECT * FROM vices WHERE user_id=? ORDER BY focus DESC, created_at').all(u.id).map(X.vice));
route('POST', '/api/vices', { status: 201, tag: 'Vices', summary: 'Começa a rastrear um vício. clean_days: há quantos dias já está limpo (padrão 0). O novo entra em foco.', body: { name: 'Scroll infinito', clean_days: 0 } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!', clean_days: 'int' }), d = Math.max(0, b.clean_days || 0), id = uid();
  db.prepare('UPDATE vices SET focus=0 WHERE user_id=?').run(u.id);
  db.prepare('INSERT INTO vices (id,user_id,name,clean_since,best_streak,focus,created_at) VALUES (?,?,?,?,?,1,?)').run(id, u.id, b.name, Date.now() - d * 864e5, d, Date.now());
  return X.vice(own('vices', id, u, 'Vice'));
});
route('PATCH', '/api/vices/:id', { tag: 'Vices', summary: 'Renomeia ou coloca em foco (focus: true tira o foco dos outros).', body: { name: 'Redes sociais', focus: true } }, ({ u, params, body }) => {
  const v = own('vices', params.id, u, 'Vice'), b = pick(body, { name: 'string', focus: 'bool' });
  if (b.focus) db.prepare('UPDATE vices SET focus=0 WHERE user_id=?').run(u.id);
  db.prepare('UPDATE vices SET name=?, focus=? WHERE id=?').run(b.name || v.name, b.focus === undefined ? v.focus : b.focus ? 1 : 0, v.id);
  return X.vice(own('vices', v.id, u, 'Vice'));
});
route('DELETE', '/api/vices/:id', { tag: 'Vices', summary: 'Para de rastrear e apaga o histórico de recaídas.' }, ({ u, params }) => { own('vices', params.id, u, 'Vice'); db.prepare('DELETE FROM vices WHERE id=?').run(params.id); return { deleted: params.id }; });
route('POST', '/api/vices/:id/relapses', { status: 201, tag: 'Vices', summary: 'Registra uma recaída: zera o contador (o recorde fica guardado) e tira 20 XP. Revisar em até 24h devolve 10.', body: { trigger: 'Tédio', note: 'À noite, cansado' } }, ({ u, ctx, params, body }) => {
  const v = own('vices', params.id, u, 'Vice'), b = pick(body, { trigger: 'string', note: 'string' }), id = uid(), clean = Math.floor((Date.now() - v.clean_since) / 864e5);
  db.prepare('INSERT INTO relapses (id,user_id,vice_id,ts,trigger,note) VALUES (?,?,?,?,?,?)').run(id, u.id, v.id, Date.now(), b.trigger || '', b.note || '');
  db.prepare('UPDATE vices SET clean_since=?, best_streak=MAX(best_streak, ?) WHERE id=?').run(Date.now(), clean, v.id);
  E.addXP(ctx, E.RULES.relapse, 'Recaída: ' + v.name, 'basics');
  return X.vice(own('vices', v.id, u, 'Vice'));
});
route('POST', '/api/vices/:id/relapses/:relapseId/review', { tag: 'Vices', summary: 'Revisa uma recaída com o que aprendeu (+10 XP se for em até 24h).', body: { lesson: 'Celular carregando fora do quarto' } }, ({ u, ctx, params, body }) => {
  const r = db.prepare('SELECT * FROM relapses WHERE id=? AND vice_id=? AND user_id=?').get(params.relapseId, params.id, u.id); if (!r) throw notFound('Relapse');
  if (r.reviewed_at) throw new HttpError(409, 'already_reviewed', 'Relapse already reviewed');
  const b = pick(body, { lesson: 'string!' });
  db.prepare('UPDATE relapses SET lesson=?, reviewed_at=? WHERE id=?').run(b.lesson, Date.now(), r.id);
  if (Date.now() - r.ts <= E.RULES.relapse_review_window_hours * 3600e3) E.addXP(ctx, E.RULES.relapse_reviewed, 'Revisou a recaída', 'basics');
  return X.relapse(db.prepare('SELECT * FROM relapses WHERE id=?').get(r.id));
});

/* ================= ROTINA ================= */
const CAT = 'enum:' + E.ROUTINE_CATEGORIES.join('|');
const blockBody = { name: 'string', start: 'time', end: 'time', category: CAT, weekdays: 'array', goal_id: 'string', action_id: 'string' };
const checkBlock = b => { if (b.end <= b.start) throw bad('end must be after start'); if (!Array.isArray(b.weekdays) || !b.weekdays.length || !b.weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) throw bad('weekdays must be a non-empty array of 0..6 (0 = Sunday)'); };
route('GET', '/api/routine/blocks', { tag: 'Routine', summary: 'Todos os blocos da rotina semanal.' }, ({ u }) => db.prepare('SELECT * FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id).map(X.block));
route('GET', '/api/routine/day', { tag: 'Routine', summary: 'Blocos de um dia, em ordem. Padrão: hoje.', query: { day: 'YYYY-MM-DD (opcional)' } }, ({ u, query }) => { const d = isDay(query.day) ? query.day : E.today(u); return { day: d, blocks: db.prepare('SELECT * FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id).map(X.block).filter(b => b.weekdays.includes(weekday(d))) }; });
route('POST', '/api/routine/blocks', { status: 201, tag: 'Routine', summary: 'Cria um bloco de tempo. category: work, exercise, study, leisure, routine, other. weekdays: 0 = domingo.', body: { name: 'Academia', start: '06:30', end: '07:30', category: 'exercise', weekdays: [1, 3, 5] } }, ({ u, body }) => {
  const b = pick(body, { ...blockBody, name: 'string!', start: 'time!', end: 'time!', weekdays: 'array!' }); checkBlock(b); const id = uid();
  db.prepare('INSERT INTO routine_blocks (id,user_id,name,start,end,category,weekdays,goal_id,action_id) VALUES (?,?,?,?,?,?,?,?,?)').run(id, u.id, b.name, b.start, b.end, b.category || 'other', JSON.stringify(b.weekdays), b.goal_id || null, b.action_id || null);
  return X.block(own('routine_blocks', id, u, 'Block'));
});
route('PATCH', '/api/routine/blocks/:id', { tag: 'Routine', summary: 'Edita um bloco.', body: { end: '08:00' } }, ({ u, params, body }) => {
  const cur = X.block(own('routine_blocks', params.id, u, 'Block')), n = { ...cur, ...pick(body, blockBody) }; checkBlock(n);
  db.prepare('UPDATE routine_blocks SET name=?,start=?,end=?,category=?,weekdays=?,goal_id=?,action_id=? WHERE id=?').run(n.name, n.start, n.end, n.category, JSON.stringify(n.weekdays), n.goal_id || null, n.action_id || null, n.id);
  return X.block(own('routine_blocks', n.id, u, 'Block'));
});
route('DELETE', '/api/routine/blocks/:id', { tag: 'Routine', summary: 'Apaga um bloco.' }, ({ u, params }) => { own('routine_blocks', params.id, u, 'Block'); db.prepare('DELETE FROM routine_blocks WHERE id=?').run(params.id); return { deleted: params.id }; });

/* ================= DESAFIOS ================= */
const activeCh = u => db.prepare("SELECT * FROM challenges WHERE user_id=? AND status='active'").get(u.id);
route('GET', '/api/challenges', { tag: 'Challenges', summary: 'Catálogo de desafios, o ativo (se houver) e os concluídos.' }, ({ u }) => {
  const a = activeCh(u);
  return { catalog: E.CHALLENGES, active: a ? X.challenge(a) : null, completed: db.prepare("SELECT * FROM challenges WHERE user_id=? AND status='completed' ORDER BY finished_at DESC").all(u.id).map(X.challenge) };
});
route('POST', '/api/challenges/:slug/start', { status: 201, tag: 'Challenges', summary: 'Começa um desafio hoje (um por vez). slugs: monk-mode, screen-fast, gym-month, money-reset.' }, ({ u, params }) => {
  if (!E.CHALLENGES.some(c => c.slug === params.slug)) throw notFound('Challenge');
  if (activeCh(u)) throw new HttpError(409, 'challenge_active', 'There is already an active challenge. Quit it first: POST /api/challenges/active/quit');
  const id = uid(); db.prepare('INSERT INTO challenges (id,user_id,slug,start_day) VALUES (?,?,?,?)').run(id, u.id, params.slug, E.today(u));
  return X.challenge(own('challenges', id, u, 'Challenge'));
});
route('POST', '/api/challenges/active/rules/:index/toggle', { tag: 'Challenges', summary: 'Marca ou desmarca uma regra do desafio hoje (índice começa em 0). Todas cumpridas = +10 XP; completar os dias = +60 XP e medalha.' }, ({ u, ctx, params }) => {
  const c = activeCh(u); if (!c) throw notFound('Active challenge');
  const def = E.CHALLENGES.find(x => x.slug === c.slug), t = E.today(u), i = +params.index, checks = J(c.checks) || {};
  if (!(i >= 0 && i < def.rules.length)) throw notFound('Rule');
  checks[t] = checks[t] || def.rules.map(() => false); checks[t][i] = !checks[t][i];
  const all = checks[t].every(Boolean), ref = `challenge:${c.id}:${t}`;
  if (all && !E.hasRef(u, ref)) E.addXP(ctx, E.RULES.challenge_day_completed, 'Dia de desafio cumprido', 'challenge', { ref });
  if (!all && E.hasRef(u, ref)) E.removeXPRef(ctx, ref);
  db.prepare('UPDATE challenges SET checks=? WHERE id=?').run(JSON.stringify(checks), c.id);
  const done = Object.values(checks).filter(a => a.length && a.every(Boolean)).length;
  if (done >= def.days) { db.prepare("UPDATE challenges SET status='completed', finished_at=? WHERE id=?").run(Date.now(), c.id); E.addXP(ctx, E.RULES.challenge_completed, 'Desafio concluído: ' + def.name, 'challenge'); }
  return X.challenge(own('challenges', c.id, u, 'Challenge'));
});
route('POST', '/api/challenges/active/quit', { tag: 'Challenges', summary: 'Desiste do desafio ativo (o XP dos dias cumpridos fica).' }, ({ u }) => { const c = activeCh(u); if (!c) throw notFound('Active challenge'); db.prepare("UPDATE challenges SET status='quit', finished_at=? WHERE id=?").run(Date.now(), c.id); return { quit: c.slug }; });

/* ================= CANALIZAÇÃO ================= */
route('GET', '/api/channelings', { tag: 'Channeling', summary: 'Histórico de canalizações (impulso transformado em ação), mais recentes primeiro.', query: { limit: 'padrão 50' } }, ({ u, query }) => db.prepare('SELECT * FROM channelings WHERE user_id=? ORDER BY ts DESC LIMIT ?').all(u.id, Math.min(500, +query.limit || 50)).map(X.channeling));
route('GET', '/api/channelings/actions', { auth: false, tag: 'Channeling', summary: 'Sugestões de ações para onde mandar a energia do impulso.' }, () => E.CHANNELING_ACTIONS);
route('POST', '/api/channelings', { status: 201, tag: 'Channeling', summary: 'Registra uma canalização: vontade antes e depois (0 a 10) e a ação feita. A primeira do dia dá +20 XP.', body: { urge_before: 8, urge_after: 3, action: 'Banho gelado', breathing_minutes: 5, reason: 'Quero chegar nos 90 dias', note: '' } }, ({ u, ctx, body }) => {
  const b = pick(body, { urge_before: 'int!', urge_after: 'int!', action: 'string!', breathing_minutes: 'int', reason: 'string', note: 'string' });
  if ([b.urge_before, b.urge_after].some(n => n < 0 || n > 10)) throw bad('urge_before and urge_after must be 0..10');
  const t = E.today(u), first = !db.prepare('SELECT ts FROM channelings WHERE user_id=?').all(u.id).some(r => tsDay(u, r.ts) === t), id = uid();
  db.prepare('INSERT INTO channelings (id,user_id,ts,breathing_minutes,urge_before,urge_after,reason,action,note) VALUES (?,?,?,?,?,?,?,?,?)').run(id, u.id, Date.now(), b.breathing_minutes || 0, b.urge_before, b.urge_after, b.reason || '', b.action, b.note || '');
  if (first) E.addXP(ctx, E.RULES.first_channeling_of_day, 'Canalização', 'channeling');
  return X.channeling(own('channelings', id, u, 'Channeling'));
});

/* ================= EGOS ================= */
route('GET', '/api/egos/today', { tag: 'Egos', summary: 'Placar de hoje entre o lado forte e o fraco, linha do tempo dos votos e a reflexão do dia.' }, ({ u }) => {
  const t = E.today(u), v = E.egoVotes(u, t);
  return { day: t, good_name: u.settings.good_ego_name, bad_name: u.settings.bad_ego_name, good_votes: v.good, bad_votes: v.bad, leading: v.good === v.bad ? 'tie' : v.good > v.bad ? 'good' : 'bad',
    timeline: v.votes.map(x => ({ side: x.side, at: X.iso(x.ts), what: x.what })), reflection: db.prepare('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t)?.winner || null };
});
route('GET', '/api/egos/reflections', { tag: 'Egos', summary: 'Histórico das reflexões diárias (quem venceu cada dia).', query: { limit: 'padrão 90' } }, ({ u, query }) => db.prepare('SELECT day, winner FROM ego_reflections WHERE user_id=? ORDER BY day DESC LIMIT ?').all(u.id, Math.min(1000, +query.limit || 90)));
route('PUT', '/api/egos/reflection', { tag: 'Egos', summary: 'Registra quem dominou hoje: good (disciplina) ou bad (impulso). A primeira do dia dá +10 XP; trocar depois não dá mais.', body: { winner: 'good' } }, ({ u, ctx, body }) => {
  const b = pick(body, { winner: 'enum:good|bad!' }), t = E.today(u), had = db.prepare('SELECT 1 FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t);
  db.prepare('INSERT INTO ego_reflections (user_id,day,winner) VALUES (?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET winner=excluded.winner').run(u.id, t, b.winner);
  if (!had) E.addXP(ctx, E.RULES.ego_reflection, 'Reflexão do dia', 'egos', { ref: 'reflection:' + t });
  return { day: t, winner: b.winner };
});
route('PATCH', '/api/egos', { tag: 'Egos', summary: 'Renomeia os egos e escreve a ficha de cada um.', body: { good_name: 'Titã', bad_name: 'Sombra', good_profile: 'Acorda cedo e treina mesmo cansado', bad_profile: 'Aparece à noite e diz "só 5 minutinhos"' } }, ({ u, body }) => {
  const b = pick(body, { good_name: 'string', bad_name: 'string', good_profile: 'string', bad_profile: 'string' });
  for (const [k, v] of Object.entries(b)) u.settings[k.replace('good_', 'good_ego_').replace('bad_', 'bad_ego_')] = v;
  E.saveSettings(u); return { good_name: u.settings.good_ego_name, bad_name: u.settings.bad_ego_name, good_profile: u.settings.good_ego_profile, bad_profile: u.settings.bad_ego_profile };
});

/* ================= CALENDÁRIO ================= */
route('GET', '/api/calendar', { tag: 'Calendar', summary: 'Mapa do mês: XP ganho e perdido por dia, dia ativo, dia forte (100+ XP) e quem venceu (egos).', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => {
  const m = isMonth(query.month) ? query.month : E.today(u).slice(0, 7);
  const xp = Object.fromEntries(db.prepare("SELECT day, SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) g, -SUM(CASE WHEN amount<0 THEN amount ELSE 0 END) l, COUNT(*) n FROM xp_events WHERE user_id=? AND day LIKE ? GROUP BY day").all(u.id, m + '%').map(r => [r.day, r]));
  const refl = Object.fromEntries(db.prepare('SELECT day, winner FROM ego_reflections WHERE user_id=? AND day LIKE ?').all(u.id, m + '%').map(r => [r.day, r.winner]));
  const diary = new Set(db.prepare('SELECT day FROM diary_entries WHERE user_id=? AND day LIKE ?').all(u.id, m + '%').map(r => r.day));
  const [y, mo] = m.split('-').map(Number), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const days = Array.from({ length: n }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, '0')}`, x = xp[d] || { g: 0, l: 0, n: 0 }; return { day: d, xp_gained: x.g, xp_lost: x.l, active: x.n > 0 || diary.has(d), strong_day: x.g >= 100, ego_winner: refl[d] || null, diary: diary.has(d) }; });
  return { month: m, xp_net: days.reduce((s, d) => s + d.xp_gained - d.xp_lost, 0), active_days: days.filter(d => d.active).length, good_days: days.filter(d => d.ego_winner === 'good').length, days };
});
route('GET', '/api/calendar/:day', { tag: 'Calendar', summary: 'Tudo que aconteceu num dia: eventos de XP, checklist, diário, canalizações, reflexão.' }, ({ u, params }) => {
  const d = params.day; if (!isDay(d)) throw bad('day must be YYYY-MM-DD');
  const st = E.dayStatus(u, d), dr = db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(u.id, d);
  return { day: d, xp: E.dayXP(u, d), xp_events: db.prepare('SELECT * FROM xp_events WHERE user_id=? AND day=? ORDER BY ts').all(u.id, d).map(X.xpEvent),
    checklist: { total: st.total, completed: st.completed }, diary: dr ? X.diary(dr) : null,
    channelings: db.prepare('SELECT * FROM channelings WHERE user_id=?').all(u.id).filter(r => tsDay(u, r.ts) === d).map(X.channeling),
    ego_winner: db.prepare('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, d)?.winner || null };
});
