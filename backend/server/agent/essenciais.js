// As ferramentas da IA: consultar, criar e marcar como feito. Poucas de propósito: um modelo pequeno erra menos
// com 3 ferramentas claras do que com 150 rotas, e o prompt fica menor. Editar, mover e apagar ficam nas telas,
// e a IA explica onde (guia.js).
// Criar passa pela própria API (com o token da pessoa): mesma validação, mesmo XP que as telas.
// Os exemplos de campos vêm do "body" das rotas, então mudou a rota, mudou o exemplo.
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const tools = require('./tools');
const { weekStart } = require('../util');

const MAX_RESULT = 8000;
const trim = v => { const s = JSON.stringify(v ?? null); return s.length > MAX_RESULT ? s.slice(0, MAX_RESULT) + '… (cortado)' : s; };

// chamada à própria API, no endereço em que a mensagem chegou
async function http(c, method, path, body) {
  if (!c.api || !c.api.auth) throw new Error('API indisponível neste contexto');
  const res = await fetch(c.api.base + path, {
    method, signal: AbortSignal.timeout(60000),
    headers: { authorization: c.api.auth, ...(c.api.ctx ? { 'x-forja-ctx': c.api.ctx } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) return { error: j?.error || `HTTP ${res.status}` };
  if (j && j.effects && c.ctx) { (j.effects.xp_events || []).forEach(e => c.ctx.xp.push(e)); (j.effects.new_badges || []).forEach(b => c.ctx.badges.push(b)); }
  return j && 'data' in j && 'effects' in j ? j.data : j;
}
const local = (c, name, a) => db.transaction(() => tools.run({ u: c.u, ctx: c.ctx, source: c.source }, name, a))();
const findGoal = (u, q) => { const m = q && tools.best(String(q), db.prepare("SELECT id, title FROM goals WHERE user_id=? AND status='active'").all(u.id), g => g.title)[0]; return m && m.i; };
const goalTitles = u => db.prepare("SELECT title FROM goals WHERE user_id=? AND status='active'").all(u.id).map(g => g.title);

/* ---------- consultar ---------- */
const CONSULTAS = [
  ['hoje', 'dashboard', 'resumo de hoje: checklist, rotina, lembretes, XP e sequência', c => local(c, 'get_today', {})],
  ['progresso', 'dashboard', 'nível, XP, sequência e escudos', c => local(c, 'get_progress', {})],
  ['buscar', 'dashboard', 'procura um assunto (busca) em metas, notas, hábitos, rotina e lembretes', (c, a) => local(c, 'search_everything', { query: a.busca || '' })],
  ['identidade', 'goals', 'quem a pessoa quer ser, o que sustenta e o que rejeita', c => local(c, 'get_identity', {})],
  ['metas', 'goals', 'metas ativas com progresso', c => local(c, 'list_goals', {})],
  ['meta', 'goals', 'uma meta em detalhe (busca = nome da meta): porquê, prazo, ações, hábitos', (c, a) => local(c, 'get_goal', { goal: a.busca || '' })],
  ['acoes', 'goals', 'próximas ações pendentes dos planos', c => local(c, 'next_actions', {})],
  ['semana', 'goals', 'prioridades e revisão da semana', c => { const w = db.prepare('SELECT * FROM weekly_plans WHERE user_id=? AND week_start=?').get(c.u.id, weekStart(E.today(c.u))); if (!w) return { priorities: [], reviewed: false }; const x = X.week(w); return { week_start: x.week_start, focus: x.focus, priorities: x.priorities.map(id => db.prepare('SELECT title FROM goals WHERE id=?').get(id)?.title).filter(Boolean), review: x.review }; }],
  ['habitos', 'checklist', 'hábitos e se foram feitos hoje', c => local(c, 'list_habits', {})],
  ['rotina', 'routine', 'blocos da rotina de um dia (dia opcional)', (c, a) => local(c, 'get_routine', a.dia ? { day: a.dia } : {})],
  ['lembretes', 'assistant', 'lembretes pendentes', c => local(c, 'list_reminders', {})],
  ['notas', 'notes', 'procura nas notas (busca); sem busca, as últimas', (c, a) => a.busca ? local(c, 'search_notes', { query: a.busca }) : db.prepare(`SELECT title, folder FROM notes WHERE user_id=? AND hidden=0 AND tags NOT LIKE '%"privada"%' ORDER BY pinned DESC, updated_at DESC LIMIT 15`).all(c.u.id)],
  ['nota', 'notes', 'lê uma nota inteira (busca = título)', (c, a) => local(c, 'read_note', { title: a.busca || '' })],
  ['diario', 'diary', 'o diário de um dia (dia opcional, padrão hoje)', (c, a) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(a.dia || '') ? a.dia : E.today(c.u); const r = db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(c.u.id, d); return r ? X.diary(r) : { day: d, written: false }; }],
  ['quests', 'quests', 'quests ativas', c => db.prepare("SELECT * FROM quests WHERE user_id=? AND status='active' ORDER BY created_at").all(c.u.id).map(X.quest).map(q => ({ title: q.title, difficulty: q.difficulty, xp: q.xp_reward, steps: q.steps, due_day: q.due_day }))],
  ['vicios', 'vices', 'dias limpo de cada vício', c => local(c, 'vices_status', {})],
  ['treinos', 'workouts', 'fichas de treino e últimos treinos', c => ({ fichas: db.prepare('SELECT name FROM workout_plans WHERE user_id=?').all(c.u.id).map(p => p.name), ultimos: local(c, 'recent_workouts', {}) })],
  ['financas', 'finance', 'entradas, saídas e saldo do mês (mes YYYY-MM opcional)', (c, a) => local(c, 'finance_summary', a.mes ? { month: a.mes } : {})],
  ['lancamentos', 'finance', 'lançamentos um a um de um dia (dia) ou de um mês (mes), para ver o que já foi lançado', (c, a) => local(c, 'finance_entries', { day: a.dia, month: a.mes })],
  ['desafios', 'challenges', 'desafio ativo e os que dá para começar', c => http(c, 'GET', '/api/challenges').then(r => r.error ? r : { active: r.active, catalog: (r.catalog || []).map(x => ({ slug: x.slug, name: x.name, days: x.days })) })],
  ['egos', 'egos', 'placar de hoje entre o lado forte e o fraco', c => http(c, 'GET', '/api/egos/today')],
  ['modulos', 'dashboard', 'telas ligadas e desligadas', c => E.moduleList(c.u).map(m => ({ id: m.id, name: m.name, enabled: m.enabled }))],
];

/* ---------- criar ---------- */
// [tipo, módulo, rota de exemplo (para os campos), como cria]
const CRIAR = [
  ['lembrete', 'assistant', 'POST /api/reminders', (c, d) => http(c, 'POST', '/api/reminders', { ...d, source: c.source })],
  ['nota', 'notes', { title: 'Ideia de viagem', body: 'texto em Markdown', folder: 'Ideias', tags: ['viagem'] }, (c, d) => http(c, 'POST', '/api/notes', { folder: 'Ideias', ...d })],
  ['diario', 'diary', { text: 'o que escrever no diário de hoje' }, (c, d) => local(c, 'append_diary', { text: d.text || '' })],
  ['identidade', 'goals', 'PUT /api/identity', (c, d) => http(c, 'PUT', '/api/identity', d)],
  ['meta', 'goals', 'POST /api/goals', (c, d) => http(c, 'POST', '/api/goals', d)],
  ['acao', 'goals', { meta: 'nome da meta', title: 'Comprar tênis de corrida', how: 'Loja do shopping, até R$ 400', due_day: '2026-12-20' }, (c, d) => {
    const { meta, ...b } = d, g = findGoal(c.u, meta); if (!g) return { error: 'meta não encontrada', metas: goalTitles(c.u) };
    return http(c, 'POST', `/api/goals/${g.id}/actions`, b);
  }],
  ['habito', 'checklist', ['POST /api/habits', { meta: 'nome da meta que o hábito sustenta, opcional' }], (c, d) => {
    const { meta, ...b } = d; if (!meta) return http(c, 'POST', '/api/habits', b);
    const g = findGoal(c.u, meta); if (!g) return { error: 'meta não encontrada', metas: goalTitles(c.u) };
    return http(c, 'POST', `/api/goals/${g.id}/habits`, b);
  }],
  ['bloco_rotina', 'routine', 'POST /api/routine/blocks', (c, d) => http(c, 'POST', '/api/routine/blocks', d)],
  ['revisao_semana', 'goals', 'POST /api/weeks/:weekStart/review', (c, d) => http(c, 'POST', `/api/weeks/${weekStart(E.today(c.u))}/review`, d)],
  ['quest', 'quests', 'POST /api/quests', (c, d) => http(c, 'POST', '/api/quests', d)],
  ['vicio', 'vices', 'POST /api/vices', (c, d) => http(c, 'POST', '/api/vices', d)],
  ['lancamento', 'finance', 'POST /api/finance/entries', (c, d) => http(c, 'POST', '/api/finance/entries', d)],
  ['extrato', 'finance', 'POST /api/finance/import', (c, d) => {
    const items = Array.isArray(d) ? d : d.items || d.itens || d.lancamentos;
    return http(c, 'POST', '/api/finance/import', { items }).then(r => r.error ? r : {
      added: r.added, already_there: r.already_there, left_out: r.left_out,
      statement_totals: { income: tools.fmtBRL(r.statement_totals.income), expense: tools.fmtBRL(r.statement_totals.expense) },
      tell: 'Conte à pessoa: quantos lançamentos entraram, quantos já estavam lançados, o que ficou de fora e por quê, e os totais de entradas e saídas do extrato, para ela conferir com o banco. O que ficou de fora só entra se ela pedir (criar lancamento, um por um).',
    });
  }],
  ['caixinha', 'finance', 'POST /api/finance/savings-goals', (c, d) => http(c, 'POST', '/api/finance/savings-goals', d)],
  ['treino', 'workouts', { plan: 'nome da ficha (com ficha, sets e duration_minutes são opcionais: "treinei a ficha A" já basta)', name: 'Treino A', duration_minutes: 50, sets: [{ exercise: 'Supino reto', weight_kg: 60, reps: 10 }] }, (c, d) => {
    const { plan, ...b } = d; const p = plan && tools.best(String(plan), db.prepare('SELECT id, name, duration_minutes, exercises FROM workout_plans WHERE user_id=?').all(c.u.id), x => x.name)[0];
    if (p) { // só a ficha: as séries vêm dos exercícios dela, como planejados
      let ex = []; try { ex = JSON.parse(p.i.exercises) || []; } catch { }
      if (!Array.isArray(b.sets) || !b.sets.length) b.sets = ex.flatMap(e => Array.from({ length: Math.max(1, Math.min(10, parseInt(e.sets) || 1)) }, () => ({ exercise: e.name, weight_kg: +e.weight_kg || 0, reps: parseInt(e.reps) || 0, done: true })));
      if (!b.duration_minutes) b.duration_minutes = p.i.duration_minutes || 60;
    }
    return http(c, 'POST', '/api/workouts/sessions', { ...b, ...(p ? { plan_id: p.i.id } : {}) });
  }],
  ['canalizacao', 'channelings', 'POST /api/channelings', (c, d) => http(c, 'POST', '/api/channelings', d)],
  ['desafio', 'challenges', { slug: 'monk-mode, screen-fast, gym-month ou money-reset' }, (c, d) => http(c, 'POST', `/api/challenges/${encodeURIComponent(d.slug || '')}/start`)],
];
// como criar cada tipo: o resumo e o corpo de exemplo da rota (catálogo de GET /api), ou o exemplo escrito acima
function example(ex) {
  if (typeof ex === 'object' && !Array.isArray(ex)) return JSON.stringify(ex);
  const [key, extra] = Array.isArray(ex) ? ex : [ex], [method, path] = key.split(' ');
  const { CATALOG } = require('../app'), r = CATALOG.find(x => x.method === method && x.path === path) || {};
  const sum = (r.summary || '').replace(/^Cria (um|uma) [^.]*\.\s*/, '').replace(/\s*A primeira[^.]*\./, '').trim();
  return `${sum ? sum + ' ' : ''}Ex.: ${JSON.stringify({ ...(r.body || {}), ...(extra || {}) })}`;
}

/* ---------- marcar como feito ---------- */
const FEITO = [
  ['habito', 'checklist', (c, n) => local(c, 'complete_habit', { habit: n })],
  ['lembrete', 'assistant', (c, n) => local(c, 'complete_reminder', { reminder: n })],
  ['acao', 'goals', (c, n) => {
    const rows = db.prepare("SELECT a.id, a.goal_id, a.title, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id WHERE a.user_id=? AND a.status!='done' AND g.status='active'").all(c.u.id);
    const m = tools.best(n, rows, r => r.title)[0]; if (!m) return { found: false, pendentes: rows.slice(0, 10).map(r => `${r.title} (${r.goal})`) };
    return http(c, 'PATCH', `/api/goals/${m.i.goal_id}/actions/${m.i.id}`, { status: 'done' }).then(r => r.error ? r : { found: true, done: true, action: m.i.title, goal: m.i.goal });
  }],
  ['quest', 'quests', (c, n) => {
    const rows = db.prepare("SELECT id, title FROM quests WHERE user_id=? AND status='active'").all(c.u.id), m = tools.best(n, rows, r => r.title)[0];
    if (!m) return { found: false, ativas: rows.map(r => r.title) };
    return http(c, 'POST', `/api/quests/${m.i.id}/complete`).then(r => r.error ? r : { found: true, done: true, quest: m.i.title });
  }],
];

const on = (u, mod) => E.moduleOn(u, mod);
// definições no formato de "tool use", só com o que está ligado para a pessoa
function definitions(u) {
  const cs = CONSULTAS.filter(x => on(u, x[1])), cr = CRIAR.filter(x => on(u, x[1])), fe = FEITO.filter(x => on(u, x[1]));
  return [
    { name: 'consultar', description: `Lê os dados da pessoa. o_que:\n${cs.map(([id, , d]) => `- ${id}: ${d}`).join('\n')}`,
      input_schema: { type: 'object', properties: { o_que: { type: 'string', enum: cs.map(x => x[0]) }, busca: { type: 'string', description: 'nome ou assunto, quando o item pede' }, dia: { type: 'string', description: 'YYYY-MM-DD, opcional' }, mes: { type: 'string', description: 'YYYY-MM, opcional' } }, required: ['o_que'] } },
    { name: 'criar', description: `Cria algo no app, igual às telas. tipo e os campos de "dados" (exemplo de cada um):\n${cr.map(([id, , ex]) => `- ${id}: ${example(ex)}`).join('\n')}\nMande só os campos que a pessoa disse ou que dá para supor com bom senso; se a resposta reclamar de um campo que falta, pergunte à pessoa. Datas YYYY-MM-DD, horários HH:MM, weekdays 0 (domingo) a 6.`,
      input_schema: { type: 'object', properties: { tipo: { type: 'string', enum: cr.map(x => x[0]) }, dados: { type: 'object', description: 'campos, como no exemplo do tipo', additionalProperties: true } }, required: ['tipo', 'dados'] } },
    ...(fe.length ? [{ name: 'marcar_feito', description: `Marca como feito (dá XP): ${fe.map(x => x[0]).join(', ')}. nome = nome ou parte do nome do item.`,
      input_schema: { type: 'object', properties: { tipo: { type: 'string', enum: fe.map(x => x[0]) }, nome: { type: 'string' } }, required: ['tipo', 'nome'] } }] : []),
  ];
}

// executa; c = { u, ctx, source, api }
async function run(c, name, a = {}) {
  if (name === 'consultar') {
    const x = CONSULTAS.find(q => q[0] === a.o_que && on(c.u, q[1])); if (!x) return { error: `o_que inválido ou módulo desligado: ${a.o_que}` };
    return x[3](c, a);
  }
  if (name === 'criar') {
    const x = CRIAR.find(q => q[0] === a.tipo && on(c.u, q[1])); if (!x) return { error: `tipo inválido ou módulo desligado: ${a.tipo}` };
    const d = a.dados && typeof a.dados === 'object' ? a.dados : {};
    const r = await x[3](c, d); return r && r.error ? r : { created: true, tipo: a.tipo, item: r };
  }
  if (name === 'marcar_feito') {
    const x = FEITO.find(q => q[0] === a.tipo && on(c.u, q[1])); if (!x) return { error: `tipo inválido ou módulo desligado: ${a.tipo}` };
    return x[2](c, String(a.nome || ''));
  }
  return { error: `ferramenta desconhecida: ${name}` };
}
const mutates = name => name === 'criar' || name === 'marcar_feito';

module.exports = { definitions, run, trim, mutates };
