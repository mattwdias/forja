// Módulo goals. Tela Metas: metas, planos de ação, identidade e a semana.
const route = require('../app').moduleRoute('goals');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, HttpError, weekStart, isDay, J } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= IDENTIDADE ================= */
route('GET', '/api/identity', { tag: 'Goals', summary: 'Identidade: quem você é, o que sustenta e o que rejeita. É o critério que orienta as metas.' }, ({ u }) => u.settings.identity);
route('PUT', '/api/identity', { tag: 'Goals', summary: 'Define a identidade.', body: { who_i_am: 'Alguém que cumpre o que promete a si mesmo', i_sustain: ['Treino', 'Sono', 'Honestidade'], i_reject: ['Rolagem infinita', 'Promessa vazia'] } }, ({ u, body }) => {
  const b = pick(body, { who_i_am: 'string', i_sustain: 'array', i_reject: 'array' });
  u.settings.identity = { ...u.settings.identity, ...b, i_sustain: (b.i_sustain || u.settings.identity.i_sustain).map(String), i_reject: (b.i_reject || u.settings.identity.i_reject).map(String) };
  E.saveSettings(u); return u.settings.identity;
});

/* ================= METAS e PLANOS DE AÇÃO ================= */
const AREA = 'enum:' + Object.keys(E.LIFE_AREAS).join('|');
const goalBody = { title: 'string', area: AREA, why: 'string', target_date: 'day', metric_unit: 'string', metric_start: 'number', metric_target: 'number', metric_current: 'number', obstacles: 'string', short_term_benefits: 'string', mid_term_benefits: 'string', if_then_plan: 'string', expected_feeling: 'string' };
route('GET', '/api/goals', { tag: 'Goals', summary: 'Metas com progresso, plano de ação (6 campos), ações, hábitos e blocos de rotina ligados. status: active (padrão), achieved, dropped ou all.', query: { status: 'active|achieved|dropped|all', area: 'health|career|finance|… (opcional)' } }, ({ u, query }) => {
  let rows = db.prepare('SELECT * FROM goals WHERE user_id=? ORDER BY created_at').all(u.id);
  if ((query.status || 'active') !== 'all') rows = rows.filter(r => r.status === (query.status || 'active'));
  if (query.area) rows = rows.filter(r => r.area === query.area);
  return rows.map(r => X.goal(r));
});
route('POST', '/api/goals', { status: 201, tag: 'Goals', summary: 'Cria uma meta. Áreas: health, career, finance, relationships, mind, learning, leisure, spirituality, personal. Os campos do plano de ação são opcionais.', body: { title: 'Correr uma meia maratona', area: 'health', why: 'Provar para mim que consigo constância', target_date: '2027-06-30', metric_unit: 'km', metric_start: 5, metric_target: 21, metric_current: 5, obstacles: 'Preguiça de manhã', short_term_benefits: 'Mais energia', mid_term_benefits: 'Saúde e disciplina', if_then_plan: 'Se chover, faço esteira', expected_feeling: 'Orgulho' } }, ({ u, body }) => {
  const b = pick(body, { ...goalBody, title: 'string!' }), id = uid();
  db.prepare(`INSERT INTO goals (id,user_id,title,area,why,target_date,metric_unit,metric_start,metric_target,metric_current,obstacles,short_term_benefits,mid_term_benefits,if_then_plan,expected_feeling,created_at) VALUES (@id,@user_id,@title,@area,@why,@target_date,@metric_unit,@metric_start,@metric_target,@metric_current,@obstacles,@short_term_benefits,@mid_term_benefits,@if_then_plan,@expected_feeling,@created_at)`)
    .run({ id, user_id: u.id, area: 'personal', why: '', target_date: null, metric_unit: '', metric_start: null, metric_target: null, metric_current: null, obstacles: '', short_term_benefits: '', mid_term_benefits: '', if_then_plan: '', expected_feeling: '', ...b, created_at: Date.now() });
  return X.goal(own('goals', id, u, 'Goal'));
});
route('GET', '/api/goals/:id', { tag: 'Goals', summary: 'Uma meta com plano de ação, ações, hábitos e blocos de rotina.' }, ({ u, params }) => X.goal(own('goals', params.id, u, 'Goal')));
route('PATCH', '/api/goals/:id', { tag: 'Goals', summary: 'Edita a meta, o plano de ação ou a métrica (ex.: atualizar metric_current).', body: { metric_current: 10, if_then_plan: 'Se faltar tempo, corro 20 minutos' } }, ({ u, params, body }) => {
  const g = own('goals', params.id, u, 'Goal'), n = { ...g, ...pick(body, goalBody) };
  db.prepare('UPDATE goals SET title=@title,area=@area,why=@why,target_date=@target_date,metric_unit=@metric_unit,metric_start=@metric_start,metric_target=@metric_target,metric_current=@metric_current,obstacles=@obstacles,short_term_benefits=@short_term_benefits,mid_term_benefits=@mid_term_benefits,if_then_plan=@if_then_plan,expected_feeling=@expected_feeling WHERE id=@id').run(n);
  return X.goal(own('goals', g.id, u, 'Goal'));
});
route('POST', '/api/goals/:id/achieve', { tag: 'Goals', summary: 'Marca a meta como alcançada (+50 XP).' }, ({ u, ctx, params }) => {
  const g = own('goals', params.id, u, 'Goal'); if (g.status !== 'active') throw new HttpError(409, 'not_active', 'Goal is not active');
  db.prepare("UPDATE goals SET status='achieved', achieved_at=? WHERE id=?").run(Date.now(), g.id); E.addXP(ctx, E.RULES.goal_achieved, 'Meta alcançada: ' + g.title, 'goals');
  return X.goal(own('goals', g.id, u, 'Goal'));
});
route('POST', '/api/goals/:id/drop', { tag: 'Goals', summary: 'Desiste da meta, sem perder XP (metas mudam; tudo bem).' }, ({ u, params }) => { const g = own('goals', params.id, u, 'Goal'); db.prepare("UPDATE goals SET status='dropped' WHERE id=?").run(g.id); return X.goal(own('goals', g.id, u, 'Goal')); });
route('POST', '/api/goals/:id/reopen', { tag: 'Goals', summary: 'Reabre uma meta alcançada ou abandonada.' }, ({ u, params }) => { const g = own('goals', params.id, u, 'Goal'); db.prepare("UPDATE goals SET status='active', achieved_at=NULL WHERE id=?").run(g.id); return X.goal(own('goals', g.id, u, 'Goal')); });
route('DELETE', '/api/goals/:id', { tag: 'Goals', summary: 'Apaga a meta e suas ações. Hábitos e blocos ligados continuam, só perdem o vínculo.' }, ({ u, params }) => {
  own('goals', params.id, u, 'Goal');
  db.prepare('UPDATE habits SET goal_id=NULL WHERE goal_id=?').run(params.id); db.prepare('UPDATE routine_blocks SET goal_id=NULL, action_id=NULL WHERE goal_id=?').run(params.id); db.prepare('UPDATE vision_items SET goal_id=NULL WHERE goal_id=?').run(params.id);
  db.prepare('DELETE FROM goals WHERE id=?').run(params.id); return { deleted: params.id };
});
// ações do plano
const ownAction = (u, gid, aid) => { const a = db.prepare('SELECT * FROM goal_actions WHERE id=? AND goal_id=? AND user_id=?').get(aid, gid, u.id); if (!a) throw notFound('Action'); return a; };
route('POST', '/api/goals/:id/actions', { status: 201, tag: 'Goals', summary: 'Adiciona uma ação ao plano da meta: o quê, como e quando.', body: { title: 'Comprar tênis de corrida', how: 'Loja do shopping, até R$ 400', due_day: '2026-12-20' } }, ({ u, params, body }) => {
  own('goals', params.id, u, 'Goal'); const b = pick(body, { title: 'string!', how: 'string', due_day: 'day' });
  const pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM goal_actions WHERE goal_id=?').get(params.id).p, id = uid();
  db.prepare('INSERT INTO goal_actions (id,user_id,goal_id,title,how,due_day,position,created_at) VALUES (?,?,?,?,?,?,?,?)').run(id, u.id, params.id, b.title, b.how || '', b.due_day || null, pos, Date.now());
  return X.action(ownAction(u, params.id, id));
});
route('PATCH', '/api/goals/:id/actions/:actionId', { tag: 'Goals', summary: 'Edita uma ação. status: todo, doing ou done (done dá +10 XP; voltar desfaz).', body: { status: 'doing', due_day: '2026-12-22' } }, ({ u, ctx, params, body }) => {
  const a = ownAction(u, params.id, params.actionId), b = pick(body, { title: 'string', how: 'string', due_day: 'day', status: 'enum:todo|doing|done', position: 'int' }), n = { ...a, ...b }, ref = 'action:' + a.id;
  if (b.status === 'done' && a.status !== 'done') { n.done_at = Date.now(); if (!E.hasRef(u, ref)) E.addXP(ctx, E.RULES.action_completed, 'Ação: ' + a.title, 'goals', { ref }); }
  if (b.status && b.status !== 'done' && a.status === 'done') { n.done_at = null; E.removeXPRef(ctx, ref); }
  db.prepare('UPDATE goal_actions SET title=?,how=?,due_day=?,status=?,position=?,done_at=? WHERE id=?').run(n.title, n.how, n.due_day, n.status, n.position, n.done_at, a.id);
  return X.action(ownAction(u, params.id, a.id));
});
route('DELETE', '/api/goals/:id/actions/:actionId', { tag: 'Goals', summary: 'Remove uma ação do plano.' }, ({ u, params }) => { ownAction(u, params.id, params.actionId); db.prepare('UPDATE routine_blocks SET action_id=NULL WHERE action_id=?').run(params.actionId); db.prepare('DELETE FROM goal_actions WHERE id=?').run(params.actionId); return { deleted: params.actionId }; });
route('POST', '/api/goals/:id/actions/:actionId/schedule', { status: 201, tag: 'Goals', summary: 'Leva a ação para a rotina: cria um bloco de tempo ligado à meta e à ação.', body: { weekdays: [2, 4], start: '19:00', end: '20:00', category: 'study' } }, ({ u, params, body }) => {
  const g = own('goals', params.id, u, 'Goal'), a = ownAction(u, g.id, params.actionId), b = pick(body, { weekdays: 'array!', start: 'time!', end: 'time!', category: 'enum:' + E.ROUTINE_CATEGORIES.join('|'), name: 'string' });
  if (b.end <= b.start) throw bad('end must be after start');
  const id = uid(); db.prepare('INSERT INTO routine_blocks (id,user_id,name,start,end,category,weekdays,goal_id,action_id) VALUES (?,?,?,?,?,?,?,?,?)').run(id, u.id, b.name || a.title, b.start, b.end, b.category || 'other', JSON.stringify(b.weekdays), g.id, a.id);
  if (a.status === 'todo') db.prepare("UPDATE goal_actions SET status='doing' WHERE id=?").run(a.id);
  return X.block(own('routine_blocks', id, u, 'Block'));
});
route('POST', '/api/goals/:id/habits', { status: 201, tag: 'Goals', summary: 'Cria um hábito que sustenta a meta (aparece no checklist e conta no progresso da meta).', body: { label: 'Correr 30 min', frequency: 'weekdays', weekdays: [1, 3, 5] } }, ({ u, params, body }) => {
  own('goals', params.id, u, 'Goal'); const b = pick(body, { label: 'string!', frequency: 'enum:daily|times_per_week|weekdays|every_n_days', times_per_week: 'int', weekdays: 'array', every_n_days: 'int', due_time: 'time' }), id = uid();
  db.prepare('INSERT INTO habits (id,user_id,label,frequency,times_per_week,weekdays,every_n_days,start_day,type,due_time,goal_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(id, u.id, b.label, b.frequency || 'daily', b.times_per_week ?? (b.frequency === 'times_per_week' ? 3 : null), JSON.stringify(b.weekdays || []), b.every_n_days ?? null, E.today(u), 'check', b.due_time ?? null, params.id, Date.now());
  return X.habit(db.prepare('SELECT * FROM habits WHERE id=?').get(id));
});

/* ================= SEMANA: prioridades e revisão ================= */
function weekRow(u, ws) { db.prepare('INSERT OR IGNORE INTO weekly_plans (user_id, week_start) VALUES (?,?)').run(u.id, ws); return db.prepare('SELECT * FROM weekly_plans WHERE user_id=? AND week_start=?').get(u.id, ws); }
const wsOf = (u, s) => isDay(s) ? weekStart(s) : weekStart(E.today(u));
route('GET', '/api/weeks/current', { tag: 'Goals', summary: 'A semana atual: até 3 metas prioritárias, foco e revisão.' }, ({ u }) => { const w = X.week(weekRow(u, wsOf(u))); return { ...w, priority_goals: w.priorities.map(id => db.prepare('SELECT * FROM goals WHERE id=? AND user_id=?').get(id, u.id)).filter(Boolean).map(r => X.goal(r, false)) }; });
route('GET', '/api/weeks', { tag: 'Goals', summary: 'Histórico das semanas (prioridades e revisões).' }, ({ u }) => db.prepare('SELECT * FROM weekly_plans WHERE user_id=? ORDER BY week_start DESC').all(u.id).map(X.week));
route('PUT', '/api/weeks/:weekStart', { tag: 'Goals', summary: 'Define as prioridades (no máximo 3 metas) e o foco da semana. weekStart: qualquer dia da semana (vira a segunda-feira).', body: { priorities: ['ID_META_1', 'ID_META_2'], focus: 'Constância no treino' } }, ({ u, params, body }) => {
  const ws = wsOf(u, params.weekStart), b = pick(body, { priorities: 'array', focus: 'string' }), w = weekRow(u, ws);
  if (b.priorities) { if (b.priorities.length > E.RULES.max_weekly_priorities) throw bad(`At most ${E.RULES.max_weekly_priorities} priorities per week`); b.priorities.forEach(id => own('goals', id, u, 'Goal')); }
  db.prepare('UPDATE weekly_plans SET priorities=?, focus=? WHERE user_id=? AND week_start=?').run(JSON.stringify(b.priorities ?? J(w.priorities)), b.focus ?? w.focus, u.id, ws);
  return X.week(weekRow(u, ws));
});
route('POST', '/api/weeks/:weekStart/review', { tag: 'Goals', summary: 'Revisão semanal: o que avançou, o que travou e o que ajustar. A primeira revisão da semana dá +20 XP.', body: { went_well: 'Treinei 3x', got_stuck: 'Diário à noite', adjust: 'Escrever no almoço' } }, ({ u, ctx, params, body }) => {
  const ws = wsOf(u, params.weekStart), b = pick(body, { went_well: 'string', got_stuck: 'string', adjust: 'string' }), w = weekRow(u, ws);
  if (!b.went_well && !b.got_stuck && !b.adjust) throw bad('Fill at least one of went_well, got_stuck, adjust');
  db.prepare('UPDATE weekly_plans SET went_well=?, got_stuck=?, adjust=?, reviewed_at=? WHERE user_id=? AND week_start=?').run(b.went_well ?? w.went_well, b.got_stuck ?? w.got_stuck, b.adjust ?? w.adjust, Date.now(), u.id, ws);
  if (!w.reviewed_at && !E.hasRef(u, 'review:' + ws)) E.addXP(ctx, E.RULES.weekly_review, 'Revisão semanal', 'goals', { ref: 'review:' + ws });
  return X.week(weekRow(u, ws));
});
