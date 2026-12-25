// Ferramentas do agente: o que o assistente sabe consultar e fazer no banco.
// Cada ferramenta tem nome, descrição e parâmetros em JSON Schema — o mesmo formato que IAs com
// "tool use" esperam. O cérebro local usa estas funções hoje; um modelo de IA pode usar as mesmas amanhã.
const { db } = require('../db');
const { isEn } = require('../lang');
const E = require('../engine');
const X = require('../serialize');
const { uid, addDays, weekday, nowHM } = require('../util');
const { parseWhen, describeWhen, norm } = require('./when');

const fmtBRL = v => (isEn() ? (v || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })); // a moeda que a pessoa vê no app
const words = s => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w));
const STOP = new Set(['que', 'para', 'pra', 'com', 'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas', 'meu', 'minha', 'meus', 'minhas', 'sobre', 'como', 'esta', 'esse', 'essa', 'isso', 'qual', 'quais', 'tem', 'ter', 'por', 'mais', 'muito', 'the']);
// pontua o quanto "texto" combina com a busca (0 = nada)
function score(query, text) {
  const q = words(query), t = norm(text); if (!q.length) return 0;
  const tw = t.split(/[^a-z0-9]+/);
  let s = 0;
  for (const w of q) {
    if (t.includes(w)) s += w.length > 4 ? 2 : 1;
    else { const stem = w.slice(0, Math.max(4, w.length - 3)); if (w.length >= 5 && tw.some(x => x.startsWith(stem))) s += 1; } // corrida ~ correr
  }
  if (t.includes(norm(query).trim())) s += 3;
  return s / q.length;
}
// notas com a tag "privada" não aparecem em buscas do assistente (só abrindo pelo título exato)
const PUBLIC_NOTES = `AND tags NOT LIKE '%"privada"%' AND hidden=0`; // notas do cofre (hidden) nunca vão para a IA
const best = (query, items, key) => items.map(i => ({ i, s: score(query, key(i)) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);

const T = [];
const tool = (name, module, description, params, run, mutates = false) => T.push({ name, module, description, input_schema: { type: 'object', properties: params, required: Object.entries(params).filter(([, p]) => p.required).map(([k]) => k) }, run, mutates });
const str = (description, required) => ({ type: 'string', description, ...(required ? { required: true } : {}) });

/* ---------- visão geral ---------- */
tool('get_today', 'dashboard', 'Resumo de hoje: checklist (feito e pendente), blocos da rotina, lembretes do dia, XP e sequência.', {}, ({ u }) => {
  const t = E.today(u), st = E.dayStatus(u, t), hm = nowHM(u.settings.timezone);
  const blocks = db.prepare('SELECT * FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id).map(X.block).filter(b => b.weekdays.includes(weekday(t)));
  const rem = remindersBetween(u, t);
  const dx = E.dayXP(u, t), L = E.levelInfo(E.totalXP(u));
  const now = blocks.find(b => b.start <= hm && hm < b.end), next = blocks.find(b => b.start > hm);
  return { day: t, now: hm, checklist: { done: st.done.map(h => h.label), pending: st.due.filter(h => !st.done.includes(h)).map(h => h.label), total: st.total }, routine: { now: now?.name || null, next: next ? `${next.start} ${next.name}` : null, blocks: blocks.map(b => `${b.start}–${b.end} ${b.name}`) }, reminders: rem.map(r => ({ id: r.id, text: r.text, when: describeWhen(r.due_at, u.settings.timezone) })), xp_today: dx.net, level: L.level, streak: u.settings.streak.current };
});
tool('get_progress', 'dashboard', 'Nível, XP total, faixa, sequência de dias e escudos.', {}, ({ u }) => { const p = X.progress(u); return { level: p.level, xp_total: p.total, xp_to_next: p.xp_for_next_level - p.xp_in_level, tier: p.tier, streak: p.streak.current, best_streak: p.streak.best, shields: p.streak.shields }; });
tool('get_identity', 'goals', 'Quem a pessoa quer ser: norte, o que sustenta e o que rejeita.', {}, ({ u }) => u.settings.identity || {});

/* ---------- hábitos ---------- */
tool('list_habits', 'checklist', 'Hábitos ativos e se foram feitos hoje.', {}, ({ u }) => { const t = E.today(u); return E.listHabits(u).map(h => ({ id: h.id, label: h.label, due_today: E.isDue(h, t), done_today: E.isDone(h, t), frequency: h.frequency })); });
tool('complete_habit', 'checklist', 'Marca um hábito como feito hoje (dá XP). Use quando a pessoa disser que fez algo do checklist.', { habit: str('nome ou parte do nome do hábito', true) }, ({ u, ctx }, a) => {
  const hs = E.listHabits(u), m = best(a.habit, hs, h => h.label)[0];
  if (!m) return { found: false, habits: hs.map(h => h.label) };
  const h = m.i, t = E.today(u); if (E.isDone(h, t)) return { found: true, already_done: true, habit: h.label };
  E.setHabitValue(ctx, h, h.type === 'check' ? 1 : h.goal || 1);
  const st = E.dayStatus(u, t); return { found: true, habit: h.label, done: true, remaining: st.total - st.completed };
}, true);

/* ---------- metas ---------- */
tool('list_goals', 'goals', 'Metas ativas com progresso; filtre por área (career, finance, health, learning, personal…).', { area: str('área da vida, opcional') }, ({ u }, a) => {
  const rows = db.prepare("SELECT * FROM goals WHERE user_id=? AND status='active' ORDER BY created_at").all(u.id).filter(r => !a.area || r.area === a.area);
  return rows.map(r => { const g = X.goal(r, false); return { id: g.id, title: g.title, area: g.area_label, progress: g.progress_percent, target_date: g.target_date, actions: `${g.actions_done}/${g.actions_total}` }; });
});
tool('get_goal', 'goals', 'Detalhes de uma meta: porquê, prazo, métrica, plano de ação, hábitos e notas ligadas.', { goal: str('nome ou parte do nome da meta', true) }, ({ u }, a) => {
  const rows = db.prepare('SELECT * FROM goals WHERE user_id=?').all(u.id), m = best(a.goal, rows, r => r.title + ' ' + r.why)[0];
  if (!m) return { found: false };
  const g = X.goal(m.i); return { found: true, title: g.title, area: g.area_label, why: g.why, target_date: g.target_date, progress: g.progress_percent, metric: g.metric, next_actions: g.actions.filter(x => x.status !== 'done').map(x => x.title + (x.due_day ? ` (até ${x.due_day})` : '')), habits: g.habits.map(h => h.label), notes: g.notes.map(n => n.title) };
});
tool('next_actions', 'goals', 'Próximas ações pendentes dos planos de ação, das mais urgentes para as outras.', {}, ({ u }) => db.prepare("SELECT a.title, a.due_day, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id WHERE a.user_id=? AND a.status!='done' AND g.status='active' ORDER BY a.due_day IS NULL, a.due_day, a.position LIMIT 8").all(u.id));

/* ---------- rotina ---------- */
tool('get_routine', 'routine', 'Blocos da rotina de um dia (hoje se não disser).', { day: str('YYYY-MM-DD, "amanhã" ou nome do dia, opcional') }, ({ u }, a) => {
  let d = E.today(u); if (a.day) { const p = parseWhen(a.day, u.settings.timezone); if (p.day) d = p.day; else if (/^\d{4}-\d{2}-\d{2}$/.test(a.day)) d = a.day; }
  return { day: d, blocks: db.prepare('SELECT * FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id).map(X.block).filter(b => b.weekdays.includes(weekday(d))).map(b => `${b.start}–${b.end} ${b.name}`) };
});

/* ---------- lembretes ---------- */
function remindersBetween(u, day) {
  const r = db.prepare('SELECT * FROM reminders WHERE user_id=? AND done_at IS NULL ORDER BY due_at IS NULL, due_at').all(u.id);
  return day ? r.filter(x => x.due_at && require('../util').dayKey(u.settings.timezone, new Date(x.due_at)) <= day) : r;
}
tool('create_reminder', 'assistant', 'Cria um lembrete. "when" aceita linguagem natural ("amanhã às 10h", "daqui a 20 minutos"); sem hora vira pendência.', { text: str('o que lembrar', true), when: str('quando, opcional') }, ({ u, source }, a) => {
  const p = parseWhen(`${a.text} ${a.when || ''}`, u.settings.timezone), text = p.text || a.text;
  const r = { id: uid(), text: text[0].toUpperCase() + text.slice(1), due_at: p.due_at };
  db.prepare('INSERT INTO reminders (id,user_id,text,due_at,source,created_at) VALUES (?,?,?,?,?,?)').run(r.id, u.id, r.text, r.due_at, source || 'chat', Date.now());
  return { created: true, id: r.id, text: r.text, when: describeWhen(r.due_at, u.settings.timezone), due_at: r.due_at };
}, true);
tool('list_reminders', 'assistant', 'Lembretes pendentes (com e sem hora).', {}, ({ u }) => remindersBetween(u).map(r => ({ id: r.id, text: r.text, when: describeWhen(r.due_at, u.settings.timezone), overdue: !!r.due_at && r.due_at < Date.now() })));
tool('complete_reminder', 'assistant', 'Marca um lembrete como feito.', { reminder: str('texto ou parte do texto do lembrete', true) }, ({ u }, a) => {
  const m = best(a.reminder, remindersBetween(u), r => r.text)[0]; if (!m) return { found: false };
  db.prepare('UPDATE reminders SET done_at=? WHERE id=?').run(Date.now(), m.i.id); return { found: true, text: m.i.text };
}, true);

/* ---------- notas e diário ---------- */
tool('search_notes', 'notes', 'Procura nas notas pelo título e pelo conteúdo; devolve trechos.', { query: str('o que procurar', true) }, ({ u }, a) => {
  const notes = db.prepare(`SELECT id, title, folder, body FROM notes WHERE user_id=? ${PUBLIC_NOTES}`).all(u.id);
  return best(a.query, notes, n => n.title + ' ' + n.title + ' ' + n.body).slice(0, 5).map(({ i }) => ({ id: i.id, title: i.title, folder: i.folder, snippet: snippet(i.body, a.query) }));
});
function snippet(body, q) {
  const plain = body.replace(/[#>*_`\[\]]/g, '').replace(/\s+/g, ' '), nb = norm(plain), ws = words(q);
  const at = ws.map(w => nb.indexOf(w)).filter(i => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const s = Math.max(0, at - 60); return (s ? '…' : '') + plain.slice(s, s + 220).trim() + '…';
}
tool('read_note', 'notes', 'Lê uma nota inteira pelo título.', { title: str('título ou parte dele', true) }, ({ u }, a) => {
  const all = db.prepare('SELECT id, title, body, tags FROM notes WHERE user_id=? AND hidden=0').all(u.id).filter(n => !/"privada"/.test(n.tags) || norm(a.title).includes(norm(n.title)));
  const m = best(a.title, all, n => n.title)[0];
  return m ? { found: true, id: m.i.id, title: m.i.title, body: m.i.body.slice(0, 6000) } : { found: false };
});
tool('create_note', 'notes', 'Cria uma nota (ideias, rascunhos). Vai para a pasta "Ideias" se não disser outra.', { title: str('título', true), body: str('conteúdo em Markdown'), folder: str('pasta, opcional') }, ({ u }, a) => {
  const id = uid(), now = Date.now();
  db.prepare('INSERT INTO notes (id,user_id,title,body,folder,tags,pinned,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, u.id, a.title.slice(0, 120), a.body || '', a.folder || 'Ideias', '[]', 0, 'assistente', now, now);
  return { created: true, id, title: a.title.slice(0, 120), folder: a.folder || 'Ideias' };
}, true);
tool('append_diary', 'diary', 'Acrescenta um trecho ao diário de hoje.', { text: str('o que escrever', true) }, ({ u, ctx }, a) => {
  const t = E.today(u), cur = db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(u.id, t);
  const text = cur && cur.text ? `${cur.text}\n\n${a.text}` : a.text;
  if (cur) db.prepare('UPDATE diary_entries SET text=?, updated_at=? WHERE user_id=? AND day=?').run(text, Date.now(), u.id, t);
  else db.prepare('INSERT INTO diary_entries (user_id,day,text,updated_at) VALUES (?,?,?,?)').run(u.id, t, text, Date.now());
  const ref = 'diary:' + t; if (!u.settings.paper_diary && !E.hasRef(u, ref)) E.addXP(ctx, E.RULES.diary_written, 'Diário escrito', 'mind', { ref });
  return { saved: true, day: t };
}, true);

/* ---------- vícios, treinos, finanças ---------- */
tool('vices_status', 'vices', 'Dias limpo de cada vício e recorde.', {}, ({ u }) => db.prepare('SELECT * FROM vices WHERE user_id=?').all(u.id).map(r => { const v = X.vice(r); return { name: v.name, days_clean: v.clean_days, best: v.best_streak_days }; }));
tool('recent_workouts', 'workouts', 'Últimos treinos feitos.', {}, ({ u }) => db.prepare('SELECT name, day, duration_minutes, volume_kg FROM workout_sessions WHERE user_id=? ORDER BY ts DESC LIMIT 5').all(u.id));
tool('finance_summary', 'finance', 'Entradas, saídas e saldo de um mês (o atual se não disser), com os maiores gastos por categoria.', { month: str('YYYY-MM, opcional') }, ({ u }, a) => {
  const m = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : E.today(u).slice(0, 7);
  const rows = db.prepare("SELECT type, amount, category FROM finance_entries WHERE user_id=? AND substr(day,1,7)=?").all(u.id, m);
  const inc = rows.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0), out = rows.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const cat = {}; rows.filter(r => r.type === 'expense').forEach(r => { cat[r.category] = (cat[r.category] || 0) + r.amount; });
  return { month: m, income: fmtBRL(inc), expenses: fmtBRL(out), balance: fmtBRL(inc - out), top_categories: Object.entries(cat).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}: ${fmtBRL(v)}`), entries: rows.length };
});
const FIN_LIST = 60;
tool('finance_entries', 'finance', 'Lançamentos um a um de um dia ou de um mês (o mês atual se não disser), mais recentes primeiro.', { day: str('YYYY-MM-DD, opcional'), month: str('YYYY-MM, opcional') }, ({ u }, a) => {
  const p = /^\d{4}-\d{2}-\d{2}$/.test(a.day || '') ? a.day : /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : E.today(u).slice(0, 7);
  const rows = db.prepare('SELECT day, type, amount, category, description, recurring_id FROM finance_entries WHERE user_id=? AND day LIKE ? ORDER BY day DESC').all(u.id, p + '%');
  return { period: p, count: rows.length, entries: rows.slice(0, FIN_LIST).map(r => ({ day: r.day, type: r.type === 'income' ? 'entrada' : 'saída', amount: fmtBRL(r.amount), description: r.description, category: r.category, ...(r.recurring_id ? { recurring: true } : {}) })), ...(rows.length > FIN_LIST ? { not_shown: rows.length - FIN_LIST } : {}) };
});

/* ---------- busca geral ---------- */
tool('search_everything', 'dashboard', 'Busca um assunto em metas, notas, hábitos, rotina e lembretes de uma vez.', { query: str('assunto', true) }, ({ u }, a) => {
  const q = a.query, out = [];
  best(q, db.prepare('SELECT id, title, why FROM goals WHERE user_id=?').all(u.id), r => r.title + ' ' + r.why).slice(0, 3).forEach(({ i }) => out.push({ type: 'meta', title: i.title }));
  if (E.moduleOn(u, 'notes')) best(q, db.prepare(`SELECT id, title, body FROM notes WHERE user_id=? ${PUBLIC_NOTES}`).all(u.id), n => n.title + ' ' + n.body).slice(0, 3).forEach(({ i }) => out.push({ type: 'nota', title: i.title, snippet: snippet(i.body, q) }));
  best(q, E.listHabits(u), h => h.label + ' ' + (h.description || '')).slice(0, 2).forEach(({ i }) => out.push({ type: 'hábito', title: i.label }));
  best(q, db.prepare('SELECT name FROM routine_blocks WHERE user_id=?').all(u.id), b => b.name).slice(0, 2).forEach(({ i }) => out.push({ type: 'rotina', title: i.name }));
  best(q, remindersBetween(u), r => r.text).slice(0, 2).forEach(({ i }) => out.push({ type: 'lembrete', title: i.text }));
  return out;
});

/* ---------- registro ---------- */
const available = u => T.filter(t => E.moduleOn(u, t.module));
const definitions = u => available(u).map(t => ({ name: t.name, description: t.description, input_schema: t.input_schema, mutates: t.mutates }));
function run(c, name, args = {}) {
  const t = available(c.u).find(x => x.name === name); if (!t) { const e = new Error(`Unknown or disabled tool: ${name}`); e.code = 'unknown_tool'; throw e; }
  for (const k of t.input_schema.required) if (args[k] == null || args[k] === '') { const e = new Error(`Missing argument: ${k}`); e.code = 'bad_request'; throw e; }
  return t.run(c, args);
}
module.exports = { definitions, run, available, best, score, snippet, fmtBRL };
