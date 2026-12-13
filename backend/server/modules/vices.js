// Módulo vices. Tela Vícios: vícios, recaídas e bloqueios.
const route = require('../app').moduleRoute('vices');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, notFound, HttpError } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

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
