// Módulo channelings. Tela Canalização: transformar o impulso.
const route = require('../app').moduleRoute('channelings');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, dayKey } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };
const tsDay = (u, ts) => dayKey(u.settings.timezone, new Date(ts));

/* ================= CANALIZAÇÃO ================= */
route('GET', '/api/channelings', { tag: 'Channeling', summary: 'Histórico de canalizações (impulso transformado em ação), mais recentes primeiro.', query: { limit: 'padrão 50' } }, ({ u, query }) => db.prepare('SELECT * FROM channelings WHERE user_id=? ORDER BY ts DESC LIMIT ?').all(u.id, Math.min(500, +query.limit || 50)).map(X.channeling));
route('GET', '/api/channelings/actions', { auth: false, tag: 'Channeling', summary: 'Sugestões de ações para onde mandar a energia do impulso.' }, () => E.CHANNELING_ACTIONS);
route('POST', '/api/channelings', { status: 201, tag: 'Channeling', summary: 'Registra uma canalização (uma vontade vencida): vontade antes e depois (0 a 10) e a ação feita. vice_id liga a vontade a um vício. A primeira do dia dá +20 XP.', body: { urge_before: 8, urge_after: 3, action: 'Banho gelado', breathing_minutes: 5, reason: 'Quero chegar nos 90 dias', note: '', vice_id: null } }, ({ u, ctx, body }) => {
  const b = pick(body, { urge_before: 'int!', urge_after: 'int!', action: 'string!', breathing_minutes: 'int', reason: 'string', note: 'string', vice_id: 'string' });
  if (b.vice_id) own('vices', b.vice_id, u, 'Vice');
  if ([b.urge_before, b.urge_after].some(n => n < 0 || n > 10)) throw bad('urge_before and urge_after must be 0..10');
  const t = E.today(u), first = !db.prepare('SELECT ts FROM channelings WHERE user_id=?').all(u.id).some(r => tsDay(u, r.ts) === t), id = uid();
  db.prepare('INSERT INTO channelings (id,user_id,ts,breathing_minutes,urge_before,urge_after,reason,action,note,vice_id) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, u.id, Date.now(), b.breathing_minutes || 0, b.urge_before, b.urge_after, b.reason || '', b.action, b.note || '', b.vice_id || null);
  if (first) E.addXP(ctx, E.RULES.first_channeling_of_day, 'Canalização', 'channeling');
  return X.channeling(own('channelings', id, u, 'Channeling'));
});
