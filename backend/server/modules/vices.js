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
route('PATCH', '/api/vices/:id', { tag: 'Vices', summary: 'Renomeia, coloca em foco (focus: true tira o foco dos outros) ou define o plano para a hora difícil (plan; "" apaga).', body: { name: 'Redes sociais', focus: true, plan: 'Quando a vontade vier, deixo o celular na sala.' } }, ({ u, params, body }) => {
  const v = own('vices', params.id, u, 'Vice'), b = pick(body, { name: 'string', focus: 'bool' });
  if (body && body.plan !== undefined) db.prepare('UPDATE vices SET plan=? WHERE id=?').run(String(body.plan || '').slice(0, 500), v.id);
  if (b.focus) db.prepare('UPDATE vices SET focus=0 WHERE user_id=?').run(u.id);
  db.prepare('UPDATE vices SET name=?, focus=? WHERE id=?').run(b.name || v.name, b.focus === undefined ? v.focus : b.focus ? 1 : 0, v.id);
  return X.vice(own('vices', v.id, u, 'Vice'));
});
route('DELETE', '/api/vices/:id', { tag: 'Vices', summary: 'Para de rastrear e apaga o histórico de recaídas.' }, ({ u, params }) => { own('vices', params.id, u, 'Vice'); db.prepare('DELETE FROM vices WHERE id=?').run(params.id); return { deleted: params.id }; });
route('POST', '/api/vices/:id/relapses', { status: 201, tag: 'Vices', summary: 'Registra uma recaída: zera o contador (o recorde fica guardado) e tira 20 XP. Revisar em até 24h devolve 10. Devolve relapse_id para desfazer.', body: { trigger: 'Tédio', note: 'À noite, cansado' } }, ({ u, ctx, params, body }) => {
  const v = own('vices', params.id, u, 'Vice'), b = pick(body, { trigger: 'string', note: 'string' }), id = uid(), clean = Math.floor((Date.now() - v.clean_since) / 864e5);
  db.prepare('INSERT INTO relapses (id,user_id,vice_id,ts,trigger,note,prev_clean_since,prev_best) VALUES (?,?,?,?,?,?,?,?)').run(id, u.id, v.id, Date.now(), b.trigger || '', b.note || '', v.clean_since, v.best_streak);
  db.prepare('UPDATE vices SET clean_since=?, best_streak=MAX(best_streak, ?) WHERE id=?').run(Date.now(), clean, v.id);
  E.addXP(ctx, E.RULES.relapse, 'Recaída: ' + v.name, 'basics', { ref: 'relapse:' + id });
  return { ...X.vice(own('vices', v.id, u, 'Vice')), relapse_id: id };
});
route('DELETE', '/api/vices/:id/relapses/:relapseId', { tag: 'Vices', summary: 'Desfaz uma recaída registrada por engano: o contador e o recorde voltam e o XP perdido é devolvido. Só vale para a recaída mais recente do vício.' }, ({ u, ctx, params }) => {
  const v = own('vices', params.id, u, 'Vice'), r = db.prepare('SELECT * FROM relapses WHERE id=? AND vice_id=? AND user_id=?').get(params.relapseId, v.id, u.id); if (!r) throw notFound('Relapse');
  const last = db.prepare('SELECT id FROM relapses WHERE vice_id=? ORDER BY ts DESC LIMIT 1').get(v.id);
  if (last.id !== r.id) throw new HttpError(409, 'not_latest', 'Only the most recent relapse can be undone');
  db.prepare('DELETE FROM relapses WHERE id=?').run(r.id);
  if (r.prev_clean_since != null) db.prepare('UPDATE vices SET clean_since=?, best_streak=? WHERE id=?').run(r.prev_clean_since, r.prev_best ?? v.best_streak, v.id);
  E.removeXPRef(ctx, 'relapse:' + r.id); E.removeXPRef(ctx, 'relapse-review:' + r.id);
  return X.vice(own('vices', v.id, u, 'Vice'));
});
route('POST', '/api/vices/:id/relapses/:relapseId/review', { tag: 'Vices', summary: 'Revisa uma recaída com o que aprendeu (+10 XP se for em até 24h).', body: { lesson: 'Celular carregando fora do quarto' } }, ({ u, ctx, params, body }) => {
  const r = db.prepare('SELECT * FROM relapses WHERE id=? AND vice_id=? AND user_id=?').get(params.relapseId, params.id, u.id); if (!r) throw notFound('Relapse');
  if (r.reviewed_at) throw new HttpError(409, 'already_reviewed', 'Relapse already reviewed');
  const b = pick(body, { lesson: 'string!' });
  db.prepare('UPDATE relapses SET lesson=?, reviewed_at=? WHERE id=?').run(b.lesson, Date.now(), r.id);
  if (Date.now() - r.ts <= E.RULES.relapse_review_window_hours * 3600e3) E.addXP(ctx, E.RULES.relapse_reviewed, 'Revisou a recaída', 'basics', { ref: 'relapse-review:' + r.id });
  return X.relapse(db.prepare('SELECT * FROM relapses WHERE id=?').get(r.id));
});
