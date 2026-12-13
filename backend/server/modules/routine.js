// Módulo routine. Tela Rotina: blocos do dia.
const route = require('../app').moduleRoute('routine');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, weekday, isDay } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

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
