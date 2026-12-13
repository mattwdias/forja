// Treinos, finanças, metas → planos de ação → rotina, identidade, semana, vision board, vídeos.
const crypto = require('crypto');
const { route } = require('../app');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, HttpError, weekStart, isMonth, isDay, sum, J, addDays, diffDays } = require('../util');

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

/* ================= FINANÇAS ================= */
const monthOf = (u, m) => isMonth(m) ? m : E.today(u).slice(0, 7);
route('GET', '/api/finance/summary', { tag: 'Finance', summary: 'Resumo do mês: receitas, despesas, saldo e gastos por categoria.', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => {
  const m = monthOf(u, query.month), rows = db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day LIKE ?').all(u.id, m + '%');
  const income = sum(rows.filter(r => r.type === 'income').map(r => r.amount)), expense = sum(rows.filter(r => r.type === 'expense').map(r => r.amount));
  const cats = {}; rows.filter(r => r.type === 'expense').forEach(r => cats[r.category] = (cats[r.category] || 0) + r.amount);
  return { month: m, income: +income.toFixed(2), expense: +expense.toFixed(2), balance: +(income - expense).toFixed(2), entries: rows.length, expense_by_category: Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount: +amount.toFixed(2) })) };
});
route('GET', '/api/finance/entries', { tag: 'Finance', summary: 'Lançamentos do mês, mais recentes primeiro.', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day LIKE ? ORDER BY day DESC').all(u.id, monthOf(u, query.month) + '%').map(X.entry));
route('POST', '/api/finance/entries', { status: 201, tag: 'Finance', summary: 'Lança uma receita ou despesa. Com "repeat" (week, month, year) vira recorrente e entra sozinha nos próximos períodos.', body: { type: 'expense', amount: 45.9, category: 'Alimentação', description: 'Mercado', day: '2026-12-12', repeat: 'none' } }, ({ u, body }) => {
  const b = pick(body, { type: 'enum:income|expense!', amount: 'number!', category: 'string!', description: 'string', day: 'day', repeat: 'enum:none|week|month|year' });
  if (b.amount <= 0) throw bad('amount must be > 0');
  const day = b.day || E.today(u);
  if (b.repeat && b.repeat !== 'none') {
    const id = uid(); db.prepare('INSERT INTO finance_recurring (id,user_id,type,amount,category,description,every,start_day) VALUES (?,?,?,?,?,?,?,?)').run(id, u.id, b.type, b.amount, b.category, b.description || b.category, b.repeat, day);
    E.runRecurring(u); return { recurring: X.recurring(own('finance_recurring', id, u, 'Recurring')) };
  }
  const id = uid(); db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)').run(id, u.id, b.type, b.amount, b.category, b.description || '', day);
  return X.entry(own('finance_entries', id, u, 'Entry'));
});
// extrato: vários lançamentos de uma vez (lidos pela IA de um print ou PDF do banco), sem repetir o que já está lançado
const catKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const CATS = new Map(E.FINANCE_CATEGORIES.map(c => [catKey(c), c]));
const TYPES = { income: 'income', expense: 'expense', entrada: 'income', saida: 'expense' };
// "R$ 1.234,56", "-45,90", 45.9 → número
const money = v => {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  let s = v.replace(/[R$\s]/g, '').replace(/[−–]/g, '-').replace(/^\+/, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return s ? Number(s) : NaN;
};
// linhas de extrato que não são gasto nem receita: entrariam em dobro ou inflariam o mês
const NOT_SPENDING = [
  [/pagamento (d[aeo] )?fatura|pgto\.? (d[aeo] )?fatura|pag\.? fatura|fatura (d[oe] )?cart[aã]o/i, 'pagamento de fatura do cartão (os gastos entram pelo extrato do cartão)'],
  [/\baplic(a[cç][aã]o|\.)|\bresgate\b|\bcaixinha\b|dinheiro guardado|\bcdb\b|tesouro direto/i, 'aplicação ou resgate de investimento'],
  [/^\s*saldo\b/i, 'linha de saldo'],
];
const r2 = v => Math.round(v * 100) / 100;
route('POST', '/api/finance/import', { tag: 'Finance', summary: `Lança um extrato inteiro de uma vez (ex.: lido de um print ou PDF do app do banco): todas as linhas em "items", numa chamada só. Não mande transferência entre contas da própria pessoa. Sem ano no extrato, use o ano mais recente que não deixa a data no futuro. type: income (entrada) ou expense (saída); amount positivo; category: ${E.FINANCE_CATEGORIES.join(', ')} (outra vira Outros). O que já está lançado não entra de novo (mesmo dia, tipo e valor; o que veio de conta recorrente vale com até 3 dias de diferença) e volta em "already_there". Ficam de fora, em "left_out" com o motivo: data no futuro, valor zero, pagamento de fatura do cartão, aplicação ou resgate de investimento e linha de saldo (para lançar mesmo assim, use POST /api/finance/entries). "statement_totals" soma as entradas e saídas do extrato (novas e já lançadas), para conferir com o banco.`, body: { items: [{ day: '2026-12-10', type: 'expense', amount: 32.5, description: 'Padaria Pão Quente', category: 'Alimentação' }, { day: '2026-12-11', type: 'income', amount: 150, description: 'Pix recebido', category: 'Freela' }] } }, ({ u, body }) => {
  const { items } = pick(body, { items: 'array!' });
  if (!items.length) throw bad('items must not be empty');
  if (items.length > 300) throw bad('items: at most 300 per call');
  const today = E.today(u), ok = [], left_out = [];
  items.forEach((raw, i) => {
    const it = raw && typeof raw === 'object' ? raw : {}, n = money(it.amount), description = String(it.description ?? '').trim().slice(0, 200);
    const type = TYPES[catKey(it.type)] || (n < 0 ? 'expense' : null), line = i + 1;
    const why = !isDay(it.day) ? 'data inválida (use YYYY-MM-DD)' : it.day > today ? 'data no futuro' : !Number.isFinite(n) ? 'valor inválido' : Math.abs(n) < 0.005 ? 'valor zero'
      : !type ? 'sem tipo (income ou expense)' : (NOT_SPENDING.find(([re]) => re.test(description)) || [])[1];
    if (why) return left_out.push({ line, day: it.day ?? null, amount: Number.isFinite(n) ? r2(Math.abs(n)) : it.amount ?? null, description, reason: why });
    ok.push({ line, type, amount: r2(Math.abs(n)), category: CATS.get(catKey(it.category)) || 'Outros', description, day: it.day });
  });
  // o que já existe: primeiro o mesmo dia; depois, lançamento de conta recorrente com até 3 dias de diferença
  // (o banco paga o salário no dia útil, a recorrência lança no dia marcado). Cada lançamento existente casa uma vez só,
  // então duas compras iguais no mesmo dia continuam sendo duas.
  const found = [];
  if (ok.length) {
    const days = ok.map(x => x.day).sort();
    const pool = db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day BETWEEN ? AND ?').all(u.id, addDays(days[0], -3), addDays(days[days.length - 1], 3));
    const taken = new Set(), same = (e, x) => !taken.has(e.id) && e.type === x.type && Math.abs(e.amount - x.amount) < 0.005;
    for (const near of [false, true]) ok.forEach((x, i) => {
      if (found[i]) return;
      const e = pool.find(e => same(e, x) && (near ? e.recurring_id && Math.abs(diffDays(e.day, x.day)) <= 3 : e.day === x.day));
      if (e) { taken.add(e.id); found[i] = e; }
    });
  }
  const ins = db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)'), created = [];
  ok.forEach((x, i) => { if (found[i]) return; const id = uid(); ins.run(id, u.id, x.type, x.amount, x.category, x.description, x.day); created.push(id); });
  const total = t => r2(sum(ok.filter(x => x.type === t).map(x => x.amount)));
  return {
    added: created.length,
    already_there: ok.filter((x, i) => found[i]).map(x => ({ line: x.line, day: x.day, type: x.type, amount: x.amount, description: x.description })),
    left_out,
    statement_totals: { income: total('income'), expense: total('expense') },
    entries: created.map(id => X.entry(own('finance_entries', id, u, 'Entry'))),
  };
});
route('DELETE', '/api/finance/entries/:id', { tag: 'Finance', summary: 'Apaga um lançamento.' }, ({ u, params }) => { own('finance_entries', params.id, u, 'Entry'); db.prepare('DELETE FROM finance_entries WHERE id=?').run(params.id); return { deleted: params.id }; });
route('GET', '/api/finance/recurring', { tag: 'Finance', summary: 'Contas e receitas recorrentes.' }, ({ u }) => db.prepare('SELECT * FROM finance_recurring WHERE user_id=?').all(u.id).map(X.recurring));
route('DELETE', '/api/finance/recurring/:id', { tag: 'Finance', summary: 'Para uma recorrência (os lançamentos já feitos ficam).' }, ({ u, params }) => { own('finance_recurring', params.id, u, 'Recurring'); db.prepare('DELETE FROM finance_recurring WHERE id=?').run(params.id); return { deleted: params.id }; });
route('GET', '/api/finance/savings-goals', { tag: 'Finance', summary: 'Caixinhas (metas de poupança).' }, ({ u }) => db.prepare('SELECT * FROM savings_goals WHERE user_id=?').all(u.id).map(X.savings));
route('POST', '/api/finance/savings-goals', { status: 201, tag: 'Finance', summary: 'Cria uma caixinha.', body: { name: 'Viagem', target: 3000 } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!', target: 'number!', saved: 'number' }); if (b.target <= 0) throw bad('target must be > 0');
  const id = uid(); db.prepare('INSERT INTO savings_goals (id,user_id,name,target,saved) VALUES (?,?,?,?,?)').run(id, u.id, b.name, b.target, b.saved || 0);
  return X.savings(own('savings_goals', id, u, 'Savings goal'));
});
for (const [verb, sign, label] of [['deposit', 1, 'Guarda'], ['withdraw', -1, 'Retira']]) route('POST', `/api/finance/savings-goals/:id/${verb}`, { tag: 'Finance', summary: `${label} um valor na caixinha.`, body: { amount: 100 } }, ({ u, params, body }) => {
  const g = own('savings_goals', params.id, u, 'Savings goal'), b = pick(body, { amount: 'number!' }); if (b.amount <= 0) throw bad('amount must be > 0');
  db.prepare('UPDATE savings_goals SET saved=MAX(0, saved + ?) WHERE id=?').run(sign * b.amount, g.id); return X.savings(own('savings_goals', g.id, u, 'Savings goal'));
});
route('DELETE', '/api/finance/savings-goals/:id', { tag: 'Finance', summary: 'Apaga uma caixinha.' }, ({ u, params }) => { own('savings_goals', params.id, u, 'Savings goal'); db.prepare('DELETE FROM savings_goals WHERE id=?').run(params.id); return { deleted: params.id }; });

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

/* ================= VISION BOARD ================= */
const visBody = { kind: 'enum:image|quote|text', title: 'string', text: 'string', author: 'string', image_url: 'string', area: AREA, goal_id: 'string', year: 'int', position: 'int' };
function storeImage(u, dataUrl) {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(dataUrl || ''); if (!m) throw bad('image_data_url must be data:image/...;base64,...');
  const buf = Buffer.from(m[3], 'base64'); if (buf.length > 8 * 1024 * 1024) throw bad('Image too large (max 8 MB)');
  const id = crypto.randomBytes(16).toString('hex'); db.prepare('INSERT INTO media (id,user_id,kind,mime,data,created_at) VALUES (?,?,?,?,?,?)').run(id, u.id, 'vision', m[1], buf, Date.now()); return id;
}
route('GET', '/api/vision-board', { tag: 'Vision board', summary: 'Itens do vision board de um ano (imagens com legenda, frases, textos). Padrão: ano atual.', query: { year: 'YYYY (opcional)' } }, ({ u, query }) => {
  const y = +query.year || +E.today(u).slice(0, 4);
  return { year: y, years: db.prepare('SELECT DISTINCT year FROM vision_items WHERE user_id=? ORDER BY year DESC').all(u.id).map(r => r.year), items: db.prepare('SELECT * FROM vision_items WHERE user_id=? AND year=? ORDER BY position, created_at').all(u.id, y).map(X.vision) };
});
route('POST', '/api/vision-board', { status: 201, tag: 'Vision board', summary: 'Adiciona um item. kind: image (com image_data_url em base64 ou image_url), quote ou text. "text" é a legenda: o que isso representa para você.', body: { kind: 'image', title: 'Meia maratona', text: 'Cruzar a linha de chegada inteiro', image_data_url: 'data:image/jpeg;base64,...', area: 'health', goal_id: 'ID_DA_META', year: 2027 } }, ({ u, body }) => {
  const b = pick(body, { ...visBody, image_data_url: 'string' }), id = uid(), y = b.year || +E.today(u).slice(0, 4);
  if (b.goal_id) own('goals', b.goal_id, u, 'Goal');
  const media = b.image_data_url ? storeImage(u, b.image_data_url) : null;
  if ((b.kind || 'image') === 'image' && !media && !b.image_url) throw bad('Image items need image_data_url or image_url');
  const pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM vision_items WHERE user_id=? AND year=?').get(u.id, y).p;
  db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,author,media_id,image_url,area,goal_id,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, u.id, b.kind || 'image', b.title || '', b.text || '', b.author || '', media, b.image_url || null, b.area || 'personal', b.goal_id || null, y, b.position ?? pos, Date.now());
  return X.vision(own('vision_items', id, u, 'Vision item'));
});
route('PATCH', '/api/vision-board/:id', { tag: 'Vision board', summary: 'Edita legenda, título, área, meta ligada, ano, posição ou troca a imagem.', body: { text: 'Nova legenda', goal_id: 'ID_DA_META' } }, ({ u, params, body }) => {
  const v = own('vision_items', params.id, u, 'Vision item'), b = pick(body, { ...visBody, image_data_url: 'string' }), n = { ...v, ...b };
  if (b.goal_id) own('goals', b.goal_id, u, 'Goal');
  if (b.image_data_url) { if (v.media_id) db.prepare('DELETE FROM media WHERE id=?').run(v.media_id); n.media_id = storeImage(u, b.image_data_url); }
  db.prepare('UPDATE vision_items SET kind=?,title=?,text=?,author=?,media_id=?,image_url=?,area=?,goal_id=?,year=?,position=? WHERE id=?').run(n.kind, n.title, n.text, n.author, n.media_id, n.image_url, n.area, n.goal_id, n.year, n.position, v.id);
  return X.vision(own('vision_items', v.id, u, 'Vision item'));
});
route('PUT', '/api/vision-board/order', { tag: 'Vision board', summary: 'Reordena os itens: lista de ids na ordem desejada.', body: { ids: ['ID1', 'ID2', 'ID3'] } }, ({ u, body }) => {
  const b = pick(body, { ids: 'array!' }); b.ids.forEach((id, i) => db.prepare('UPDATE vision_items SET position=? WHERE id=? AND user_id=?').run(i, id, u.id)); return { ordered: b.ids.length };
});
route('DELETE', '/api/vision-board/:id', { tag: 'Vision board', summary: 'Remove um item (e a imagem enviada).' }, ({ u, params }) => { const v = own('vision_items', params.id, u, 'Vision item'); if (v.media_id) db.prepare('DELETE FROM media WHERE id=?').run(v.media_id); db.prepare('DELETE FROM vision_items WHERE id=?').run(v.id); return { deleted: v.id }; });

/* ================= VÍDEOS (curadoria) ================= */
// Ideia do projeto "foco": só os vídeos mais recentes de canais escolhidos, sem recomendação e sem rolagem infinita.
// Os feeds vêm do RSS público do YouTube (sem chave de API). Rode o servidor na sua máquina:
// o YouTube costuma bloquear IPs de datacenter.
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, n) => { const m = xml.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return m ? unesc(m[1].trim()) : ''; };
const parseFeed = xml => [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({ id: tag(e, 'yt:videoId'), title: tag(e, 'title'), channel: tag(e, 'name'), published: tag(e, 'published') })).filter(v => v.id);
async function fetchChannel(ch) {
  const RSS = 'https://www.youtube.com/feeds/videos.xml?';
  for (const url of [RSS + 'playlist_id=UULF' + ch.youtube_channel_id.slice(2), RSS + 'channel_id=' + ch.youtube_channel_id]) { // UULF = só vídeos longos (sem Shorts)
    try { const r = await fetch(url, { headers: { 'user-agent': 'forja-feed' }, signal: AbortSignal.timeout(10000) }); if (r.ok) return parseFeed(await r.text()); } catch { }
  }
  throw new Error('YouTube feed unreachable (404/blocked). Run the server on your own machine.');
}
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const stem = w => w.replace(/(mente|coes|cao|oes|ar|er|ir|ando|endo|indo|ado|ido|as|es|os|s|a|o|e)$/, '');
function parseChannelId(input) { const m = String(input || '').match(/(UC[0-9A-Za-z_-]{22})/); return m ? m[1] : null; }

route('GET', '/api/videos/categories', { tag: 'Videos', summary: 'Categorias da curadoria com seus canais.' }, ({ u }) => db.prepare('SELECT * FROM video_categories WHERE user_id=? ORDER BY position, name').all(u.id).map(c => ({ id: c.id, name: c.name, position: c.position, channels: db.prepare('SELECT * FROM video_channels WHERE category_id=? ORDER BY name').all(c.id).map(ch => ({ id: ch.id, name: ch.name, youtube_channel_id: ch.youtube_channel_id, url: `https://www.youtube.com/channel/${ch.youtube_channel_id}`, last_fetched_at: X.iso(ch.last_fetched_at), last_error: ch.last_error, videos: db.prepare('SELECT COUNT(*) n FROM videos WHERE channel_id=?').get(ch.id).n })) })));
route('POST', '/api/videos/categories', { status: 201, tag: 'Videos', summary: 'Cria uma categoria (ex.: Vida, Inglês, Música).', body: { name: 'Inglês' } }, ({ u, body }) => { const b = pick(body, { name: 'string!' }), id = uid(), pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM video_categories WHERE user_id=?').get(u.id).p; db.prepare('INSERT INTO video_categories (id,user_id,name,position) VALUES (?,?,?,?)').run(id, u.id, b.name, pos); return { id, name: b.name, position: pos }; });
route('PATCH', '/api/videos/categories/:id', { tag: 'Videos', summary: 'Renomeia ou reposiciona uma categoria.', body: { name: 'Idiomas' } }, ({ u, params, body }) => { const c = own('video_categories', params.id, u, 'Category'), b = pick(body, { name: 'string', position: 'int' }); db.prepare('UPDATE video_categories SET name=?, position=? WHERE id=?').run(b.name || c.name, b.position ?? c.position, c.id); return own('video_categories', c.id, u, 'Category'); });
route('DELETE', '/api/videos/categories/:id', { tag: 'Videos', summary: 'Apaga a categoria, seus canais e vídeos guardados (favoritos também).' }, ({ u, params }) => { own('video_categories', params.id, u, 'Category'); db.prepare('DELETE FROM video_categories WHERE id=?').run(params.id); return { deleted: params.id }; });
route('POST', '/api/videos/channels', { status: 201, async: true, tag: 'Videos', summary: 'Adiciona um canal do YouTube a uma categoria e já busca os vídeos. Aceita o ID UC… ou um link youtube.com/channel/UC…', body: { category_id: 'ID_DA_CATEGORIA', youtube_channel: 'UCiKhN0fi01tPKjK5tweGL2Q', name: 'Rafael Gratta' } }, async ({ u, ctx, body }) => {
  const b = pick(body, { category_id: 'string!', youtube_channel: 'string!', name: 'string' }); own('video_categories', b.category_id, u, 'Category');
  const ucid = parseChannelId(b.youtube_channel);
  if (!ucid) throw bad('youtube_channel must contain a channel id starting with UC (22 chars after). To find it from a @handle: open the channel page, view source and look for "channelId" or the canonical link youtube.com/channel/UC…');
  if (db.prepare('SELECT 1 FROM video_channels WHERE user_id=? AND youtube_channel_id=?').get(u.id, ucid)) throw new HttpError(409, 'channel_exists', 'This channel is already in your curation');
  const id = uid(); db.prepare('INSERT INTO video_channels (id,user_id,category_id,name,youtube_channel_id) VALUES (?,?,?,?,?)').run(id, u.id, b.category_id, b.name || ucid, ucid);
  const result = await refreshChannel(u, db.prepare('SELECT * FROM video_channels WHERE id=?').get(id));
  return { id, name: db.prepare('SELECT name FROM video_channels WHERE id=?').get(id).name, youtube_channel_id: ucid, ...result };
});
route('DELETE', '/api/videos/channels/:id', { tag: 'Videos', summary: 'Remove um canal e os vídeos guardados dele.' }, ({ u, params }) => { own('video_channels', params.id, u, 'Channel'); db.prepare('DELETE FROM video_channels WHERE id=?').run(params.id); return { deleted: params.id }; });
// Shorts pelo mesmo RSS, sem chave e sem raspar HTML (mesma estratégia do foco):
// 1) playlist UUSH (shorts do canal); 2) eliminação: feed do canal − UULF (longos) − UULV (lives).
async function feedUrl(url) { const r = await fetch(url, { headers: { 'user-agent': 'forja-feed' }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(url + ' -> ' + r.status); return parseFeed(await r.text()); }
async function fetchShorts(ch) {
  const RSS = 'https://www.youtube.com/feeds/videos.xml?', tail = ch.youtube_channel_id.slice(2);
  const direct = await feedUrl(RSS + 'playlist_id=UUSH' + tail).catch(() => null);
  if (direct && direct.length) return direct;
  const all = await feedUrl(RSS + 'channel_id=' + ch.youtube_channel_id);
  const longs = await feedUrl(RSS + 'playlist_id=UULF' + tail); // sem a UULF não dá para eliminar: melhor nenhum short do que short errado
  const lives = await feedUrl(RSS + 'playlist_id=UULV' + tail).catch(() => []);
  const out = new Set([...longs, ...lives].map(v => v.id));
  return all.filter(v => !out.has(v.id));
}
async function refreshChannel(u, ch) {
  try {
    const vids = await fetchChannel(ch);
    const shorts = await fetchShorts(ch).catch(() => []);
    const insS = db.prepare('INSERT INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at,is_short) VALUES (?,?,?,?,?,?,1) ON CONFLICT(user_id,youtube_id) DO NOTHING');
    db.transaction(() => { for (const v of shorts) insS.run(u.id, v.id, ch.id, v.title, v.channel || ch.name, v.published); })();
    const ins = db.prepare('INSERT INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,youtube_id) DO UPDATE SET title=excluded.title');
    let added = 0; db.transaction(() => { for (const v of vids) { if (ins.run(u.id, v.id, ch.id, v.title, v.channel || ch.name, v.published).changes) added++; } })();
    const name = ch.name === ch.youtube_channel_id && vids[0]?.channel ? vids[0].channel : ch.name;
    db.prepare('UPDATE video_channels SET last_fetched_at=?, last_error=NULL, name=? WHERE id=?').run(Date.now(), name, ch.id);
    return { fetched: vids.length, shorts: shorts.length, ok: true };
  } catch (e) { db.prepare('UPDATE video_channels SET last_error=? WHERE id=?').run(e.message, ch.id); return { fetched: 0, ok: false, error: e.message }; }
}
route('POST', '/api/videos/refresh', { async: true, tag: 'Videos', summary: 'Busca os vídeos novos e os Shorts de todos os canais (RSS do YouTube, até 15 por canal por vez; o arquivo vai acumulando).' }, async ({ u, ctx }) => {
  const chans = db.prepare('SELECT * FROM video_channels WHERE user_id=?').all(u.id), results = [];
  for (const ch of chans) results.push({ channel: ch.name, ...(await refreshChannel(u, ch)) });
  return { channels: results.length, ok: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results };
});
const videoSelectAll = `SELECT v.*, c.name AS category_name FROM videos v JOIN video_channels ch ON ch.id=v.channel_id JOIN video_categories c ON c.id=ch.category_id WHERE v.user_id=?`;
const videoSelect = videoSelectAll + ' AND v.is_short=0';
route('GET', '/api/videos/feed', { tag: 'Videos', summary: 'Os vídeos mais recentes de cada canal (padrão 15 por canal), sem os já vistos. Filtre por categoria.', query: { category_id: 'opcional', per_channel: 'padrão 15', include_watched: 'true|false (padrão false)' } }, ({ u, query }) => {
  const per = Math.min(100, +query.per_channel || 15), withW = query.include_watched === 'true';
  let rows = db.prepare(videoSelect + (query.category_id ? ' AND c.id=?' : '') + ' ORDER BY v.published_at DESC').all(...[u.id, query.category_id].filter(Boolean));
  if (!withW) rows = rows.filter(r => !r.watched_at);
  const count = {}; rows = rows.filter(r => (count[r.channel_id] = (count[r.channel_id] || 0) + 1) <= per);
  return rows.map(X.video);
});
route('GET', '/api/videos/search', { tag: 'Videos', summary: 'Busca em todos os vídeos guardados (ignora acento e caixa; "jejum" acha "jejuar").', query: { q: 'texto', limit: 'padrão 30' } }, ({ u, query }) => {
  const q = norm(query.q || '').split(/\s+/).filter(Boolean); if (!q.length) throw bad('q is required');
  const rows = db.prepare(videoSelect + ' ORDER BY v.published_at DESC').all(u.id).map(r => {
    const t = norm(r.title), meta = norm(r.channel_name + ' ' + r.category_name); let score = 0;
    for (const w of q) { if (t.includes(w)) score += 3; else if (meta.includes(w)) score += 2; else if (t.split(/\W+/).some(x => stem(x) && stem(x) === stem(w))) score += 1; else return null; }
    return { r, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || b.r.published_at.localeCompare(a.r.published_at));
  return rows.slice(0, Math.min(200, +query.limit || 30)).map(x => X.video(x.r));
});
route('GET', '/api/videos/favorites', { tag: 'Videos', summary: 'Vídeos favoritos.' }, ({ u }) => db.prepare(videoSelect + ' AND v.favorite_at IS NOT NULL ORDER BY v.favorite_at DESC').all(u.id).map(X.video));
const ownVideo = (u, id) => { const v = db.prepare('SELECT * FROM videos WHERE user_id=? AND youtube_id=?').get(u.id, id); if (!v) throw notFound('Video'); return v; };
for (const [p, col, val, label] of [['watched', 'watched_at', true, 'Marca como visto (some do feed).'], ['favorite', 'favorite_at', true, 'Favorita.']]) {
  route('PUT', `/api/videos/:youtubeId/${p}`, { tag: 'Videos', summary: label }, ({ u, params }) => { ownVideo(u, params.youtubeId); db.prepare(`UPDATE videos SET ${col}=? WHERE user_id=? AND youtube_id=?`).run(Date.now(), u.id, params.youtubeId); return X.video(ownVideo(u, params.youtubeId)); });
  route('DELETE', `/api/videos/:youtubeId/${p}`, { tag: 'Videos', summary: p === 'watched' ? 'Desmarca como visto (volta ao feed).' : 'Tira dos favoritos.' }, ({ u, params }) => { ownVideo(u, params.youtubeId); db.prepare(`UPDATE videos SET ${col}=NULL WHERE user_id=? AND youtube_id=?`).run(u.id, params.youtubeId); return X.video(ownVideo(u, params.youtubeId)); });
}

/* ================= SHORTS: baralho finito com orçamento de tempo ================= */
// Ideia do foco: o tempo é o freio, não a contagem. O orçamento conta só tempo de REPRODUÇÃO
// (o app manda os segundos assistidos) e, zerado, bloqueia por cooldown_hours. Fica no servidor,
// então vale em qualquer aparelho e não some limpando o navegador.
function shortsState(u) {
  const cfg = u.settings.shorts, st = u.settings.shorts_state = { remaining_ms: null, locked_until: 0, deck: [], seen: [], ...(u.settings.shorts_state || {}) }, now = Date.now();
  if (st.locked_until && st.locked_until <= now) { st.locked_until = 0; st.deck = []; st.remaining_ms = cfg.minutes * 60000; }
  if (st.remaining_ms == null) st.remaining_ms = cfg.minutes * 60000;
  return st;
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function shortsDeck(u) {
  const st = shortsState(u), rows = db.prepare(videoSelectAll + ' AND v.is_short=1').all(u.id), byId = new Map(rows.map(r => [r.youtube_id, r]));
  if (st.deck.length) { const d = st.deck.map(id => byId.get(id)).filter(Boolean); if (d.length) return d; }
  const per = new Map(); rows.forEach(r => { if (!per.has(r.channel_name)) per.set(r.channel_name, []); per.get(r.channel_name).push(r); });
  const queues = [...per.values()].map(shuffle), line = [];
  for (let i = 0; queues.some(q => q[i]); i++) queues.forEach(q => q[i] && line.push(q[i])); // intercala canais: nada de 3 do mesmo seguidos
  const seen = new Set(st.seen), fresh = line.filter(r => !seen.has(r.youtube_id));
  const deck = (fresh.length >= u.settings.shorts.deck_size ? fresh : fresh.concat(line.filter(r => seen.has(r.youtube_id)))).slice(0, u.settings.shorts.deck_size);
  st.deck = deck.map(r => r.youtube_id); E.saveSettings(u);
  return deck;
}
function shortsSession(u, withDeck = true) {
  const st = shortsState(u), cfg = u.settings.shorts, locked = st.locked_until > Date.now();
  const out = { enabled: cfg.enabled, budget_minutes: cfg.minutes, cooldown_hours: cfg.cooldown_hours, remaining_seconds: Math.ceil(st.remaining_ms / 1000), locked, locked_until: locked ? X.iso(st.locked_until) : null, unlock_in_minutes: locked ? Math.ceil((st.locked_until - Date.now()) / 60000) : 0 };
  if (withDeck && !locked && cfg.enabled) { const seen = new Set(st.seen); out.deck = shortsDeck(u).map(r => ({ ...X.video(r), seen: seen.has(r.youtube_id) })); }
  E.saveSettings(u);
  return out;
}
route('GET', '/api/shorts/session', { tag: 'Shorts', summary: 'Sessão de Shorts: tempo que resta, bloqueio e o baralho (finito, canais intercalados, os não vistos primeiro).' }, ({ u }) => shortsSession(u));
route('POST', '/api/shorts/session/consume', { tag: 'Shorts', summary: 'Desconta segundos assistidos do orçamento (o app manda a cada poucos segundos de reprodução). Zerou = bloqueia por cooldown_hours.', body: { seconds: 5 } }, ({ u, body }) => {
  const b = pick(body, { seconds: 'number!' }), st = shortsState(u);
  if (st.locked_until > Date.now()) return shortsSession(u, false);
  st.remaining_ms = Math.max(0, st.remaining_ms - Math.min(120, Math.max(0, b.seconds)) * 1000);
  if (!st.remaining_ms) st.locked_until = Date.now() + u.settings.shorts.cooldown_hours * 3600e3;
  return shortsSession(u, false);
});
route('PUT', '/api/shorts/:youtubeId/seen', { tag: 'Shorts', summary: 'Marca um Short como visto (para o próximo baralho não repetir; guarda os últimos 300).' }, ({ u, params }) => {
  const st = shortsState(u); st.seen = [...st.seen.filter(x => x !== params.youtubeId), params.youtubeId].slice(-300); E.saveSettings(u); return { seen: params.youtubeId };
});
route('GET', '/api/shorts', { tag: 'Shorts', summary: 'Todos os Shorts guardados, mais recentes primeiro.', query: { limit: 'padrão 100' } }, ({ u, query }) => db.prepare(videoSelectAll + ' AND v.is_short=1 ORDER BY v.published_at DESC LIMIT ?').all(u.id, Math.min(1000, +query.limit || 100)).map(X.video));
route('PATCH', '/api/shorts/settings', { tag: 'Shorts', summary: 'Liga/desliga a aba e ajusta minutos por sessão, horas de espera e tamanho do baralho.', body: { enabled: true, minutes: 5, cooldown_hours: 1, deck_size: 200 } }, ({ u, body }) => {
  const b = pick(body, { enabled: 'bool', minutes: 'int', cooldown_hours: 'number', deck_size: 'int' });
  if (b.minutes != null && !(b.minutes >= 1 && b.minutes <= 120)) throw bad('minutes must be 1..120');
  if (b.cooldown_hours != null && !(b.cooldown_hours >= 0 && b.cooldown_hours <= 48)) throw bad('cooldown_hours must be 0..48');
  if (b.deck_size != null && !(b.deck_size >= 1 && b.deck_size <= 500)) throw bad('deck_size must be 1..500');
  const old = u.settings.shorts.minutes; u.settings.shorts = { ...u.settings.shorts, ...b };
  const st = shortsState(u); if (b.minutes && b.minutes !== old && !st.locked_until) st.remaining_ms = Math.min(st.remaining_ms + (b.minutes - old) * 60000, b.minutes * 60000);
  if (b.deck_size) st.deck = [];
  E.saveSettings(u); return shortsSession(u, false);
});

/* ================= MÚSICA DE FUNDO ================= */
route('GET', '/api/music', { tag: 'Music', summary: 'Música de fundo do app: vídeo do YouTube, título, artista, volume e se está ligada.' }, ({ u }) => u.settings.music);
route('PATCH', '/api/music', { tag: 'Music', summary: 'Troca a música (aceita o ID ou o link do YouTube), o volume (0 a 100) ou liga/desliga.', body: { video: 'https://www.youtube.com/watch?v=iqr3khMncqM', title: 'Idea 25', artist: 'Gibran Alcocer', volume: 40, enabled: true } }, ({ u, body }) => {
  const b = pick(body, { video: 'string', title: 'string', artist: 'string', volume: 'int', enabled: 'bool' }), m = u.settings.music;
  if (b.video) { const id = (b.video.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(b.video) ? b.video : null); if (!id) throw bad('video must be a YouTube link or an 11-character video id'); m.video_id = id; if (!b.title) m.title = ''; if (!b.artist) m.artist = ''; }
  if (b.volume != null) m.volume = Math.max(0, Math.min(100, b.volume));
  for (const k of ['title', 'artist', 'enabled']) if (b[k] !== undefined) m[k] = b[k];
  E.saveSettings(u); return m;
});
