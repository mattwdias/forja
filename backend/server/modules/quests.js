// Módulo quests. Tela Quests.
const route = require('../app').moduleRoute('quests');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const gerarQuest = require('../agent/gerar-quest');
const { uid, pick, notFound, HttpError, stepDate } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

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
