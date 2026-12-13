// Módulo diary. Tela Diário: entradas e emoções.
const route = require('../app').moduleRoute('diary');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { pick, bad, notFound, HttpError, diffDays, isMonth, isDay } = require('../util');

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
