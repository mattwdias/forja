// Módulo egos. Tela Egos: o lado forte contra o fraco.
const route = require('../app').moduleRoute('egos');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { pick, bad } = require('../util');

/* ================= EGOS ================= */
route('GET', '/api/egos/today', { tag: 'Egos', summary: 'Placar de hoje entre o lado forte e o fraco, linha do tempo dos votos e a reflexão do dia.' }, ({ u }) => {
  const t = E.today(u), v = E.egoVotes(u, t);
  return { day: t, good_name: u.settings.good_ego_name, bad_name: u.settings.bad_ego_name, good_votes: v.good, bad_votes: v.bad, leading: v.good === v.bad ? 'tie' : v.good > v.bad ? 'good' : 'bad',
    timeline: v.votes.map(x => ({ side: x.side, at: X.iso(x.ts), what: x.what })), reflection: db.prepare('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t)?.winner || null };
});
route('GET', '/api/egos/reflections', { tag: 'Egos', summary: 'Histórico das reflexões diárias (quem venceu cada dia).', query: { limit: 'padrão 90' } }, ({ u, query }) => db.prepare('SELECT day, winner FROM ego_reflections WHERE user_id=? ORDER BY day DESC LIMIT ?').all(u.id, Math.min(1000, +query.limit || 90)));
route('PUT', '/api/egos/reflection', { tag: 'Egos', summary: 'Registra quem dominou hoje: good (disciplina) ou bad (impulso). A primeira do dia dá +10 XP; trocar depois não dá mais.', body: { winner: 'good' } }, ({ u, ctx, body }) => {
  const b = pick(body, { winner: 'enum:good|bad!' }), t = E.today(u), had = db.prepare('SELECT 1 FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t);
  db.prepare('INSERT INTO ego_reflections (user_id,day,winner) VALUES (?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET winner=excluded.winner').run(u.id, t, b.winner);
  if (!had) E.addXP(ctx, E.RULES.ego_reflection, 'Reflexão do dia', 'egos', { ref: 'reflection:' + t });
  return { day: t, winner: b.winner };
});
route('PATCH', '/api/egos', { tag: 'Egos', summary: 'Renomeia os egos e escreve a ficha de cada um.', body: { good_name: 'Titã', bad_name: 'Sombra', good_profile: 'Acorda cedo e treina mesmo cansado', bad_profile: 'Aparece à noite e diz "só 5 minutinhos"' } }, ({ u, body }) => {
  const b = pick(body, { good_name: 'string', bad_name: 'string', good_profile: 'string', bad_profile: 'string' });
  for (const [k, v] of Object.entries(b)) u.settings[k.replace('good_', 'good_ego_').replace('bad_', 'bad_ego_')] = v;
  E.saveSettings(u); return { good_name: u.settings.good_ego_name, bad_name: u.settings.bad_ego_name, good_profile: u.settings.good_ego_profile, bad_profile: u.settings.bad_ego_profile };
});
