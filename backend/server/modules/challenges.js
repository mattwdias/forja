// Módulo challenges. Tela Desafios.
const route = require('../app').moduleRoute('challenges');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, notFound, HttpError, J } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= DESAFIOS ================= */
const activeCh = u => db.prepare("SELECT * FROM challenges WHERE user_id=? AND status='active'").get(u.id);
route('GET', '/api/challenges', { tag: 'Challenges', summary: 'Catálogo de desafios, o ativo (se houver) e os concluídos.' }, ({ u }) => {
  const a = activeCh(u);
  return { catalog: E.CHALLENGES, active: a ? X.challenge(a) : null, completed: db.prepare("SELECT * FROM challenges WHERE user_id=? AND status='completed' ORDER BY finished_at DESC").all(u.id).map(X.challenge) };
});
route('POST', '/api/challenges/:slug/start', { status: 201, tag: 'Challenges', summary: 'Começa um desafio hoje (um por vez). slugs: monk-mode, screen-fast, gym-month, money-reset.' }, ({ u, params }) => {
  if (!E.CHALLENGES.some(c => c.slug === params.slug)) throw notFound('Challenge');
  if (activeCh(u)) throw new HttpError(409, 'challenge_active', 'There is already an active challenge. Quit it first: POST /api/challenges/active/quit');
  const id = uid(); db.prepare('INSERT INTO challenges (id,user_id,slug,start_day) VALUES (?,?,?,?)').run(id, u.id, params.slug, E.today(u));
  return X.challenge(own('challenges', id, u, 'Challenge'));
});
route('POST', '/api/challenges/active/rules/:index/toggle', { tag: 'Challenges', summary: 'Marca ou desmarca uma regra do desafio hoje (índice começa em 0). Todas cumpridas = +10 XP; completar os dias = +60 XP e medalha.' }, ({ u, ctx, params }) => {
  const c = activeCh(u); if (!c) throw notFound('Active challenge');
  const def = E.CHALLENGES.find(x => x.slug === c.slug), t = E.today(u), i = +params.index, checks = J(c.checks) || {};
  if (!(i >= 0 && i < def.rules.length)) throw notFound('Rule');
  checks[t] = checks[t] || def.rules.map(() => false); checks[t][i] = !checks[t][i];
  const all = checks[t].every(Boolean), ref = `challenge:${c.id}:${t}`;
  if (all && !E.hasRef(u, ref)) E.addXP(ctx, E.RULES.challenge_day_completed, 'Dia de desafio cumprido', 'challenge', { ref });
  if (!all && E.hasRef(u, ref)) E.removeXPRef(ctx, ref);
  db.prepare('UPDATE challenges SET checks=? WHERE id=?').run(JSON.stringify(checks), c.id);
  const done = Object.values(checks).filter(a => a.length && a.every(Boolean)).length;
  if (done >= def.days) { db.prepare("UPDATE challenges SET status='completed', finished_at=? WHERE id=?").run(Date.now(), c.id); E.addXP(ctx, E.RULES.challenge_completed, 'Desafio concluído: ' + def.name, 'challenge'); }
  return X.challenge(own('challenges', c.id, u, 'Challenge'));
});
route('POST', '/api/challenges/active/quit', { tag: 'Challenges', summary: 'Desiste do desafio ativo (o XP dos dias cumpridos fica).' }, ({ u }) => { const c = activeCh(u); if (!c) throw notFound('Active challenge'); db.prepare("UPDATE challenges SET status='quit', finished_at=? WHERE id=?").run(Date.now(), c.id); return { quit: c.slug }; });
