// Módulo dashboard. Tela Início: o painel do dia.
const route = require('../app').moduleRoute('dashboard');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { bad, dayKey, nowHM, weekday } = require('../util');

/* ================= PAINEL DO DIA (bom para agentes) ================= */
route('GET', '/api/dashboard', { tag: 'Dashboard', summary: 'Resumo de hoje: XP, checklist, sequência, vício em foco, egos, diário, quests, metas e rotina. A melhor primeira chamada para um agente.' }, ({ u }) => {
  const t = E.today(u), st = E.dayStatus(u, t), xp = E.dayXP(u, t), ego = E.egoVotes(u, t);
  const focus = db.prepare('SELECT * FROM vices WHERE user_id=? ORDER BY focus DESC, created_at LIMIT 1').get(u.id);
  const weekly = E.listHabits(u).filter(h => h.frequency === 'times_per_week');
  return {
    today: t, now: nowHM(u.settings.timezone), progress: X.progress(u), xp_today: xp,
    checklist: { total: st.total, completed: st.completed, all_done: st.all_done, rest_day: st.rest_day, pending: st.due.filter(h => !E.isDone(h, t)).map(h => ({ id: h.id, label: h.label, due_time: h.due_time, overdue: !!E.isOverdue(u, h, t) })), weekly: weekly.map(h => ({ id: h.id, label: h.label, done_this_week: E.weekCount(h, t), target: h.times_per_week })) },
    focus_vice: focus ? { id: focus.id, name: focus.name, clean_days: Math.floor((Date.now() - focus.clean_since) / 864e5) } : null,
    egos: { good_name: u.settings.good_ego_name, bad_name: u.settings.bad_ego_name, good_votes: ego.good, bad_votes: ego.bad, reflection: db.prepare('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t)?.winner || null },
    diary_written_today: !!db.prepare('SELECT 1 FROM diary_entries WHERE user_id=? AND day=?').get(u.id, t),
    channelings_today: db.prepare('SELECT ts FROM channelings WHERE user_id=?').all(u.id).filter(r => dayKey(u.settings.timezone, new Date(r.ts)) === t).length,
    active_quests: db.prepare("SELECT id,title,difficulty,due_day FROM quests WHERE user_id=? AND status='active' ORDER BY due_day IS NULL, due_day").all(u.id),
    next_actions: db.prepare("SELECT a.id, a.title, a.due_day, a.status, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id WHERE a.user_id=? AND a.status!='done' AND g.status='active' ORDER BY a.due_day IS NULL, a.due_day LIMIT 5").all(u.id),
    routine_today: db.prepare('SELECT * FROM routine_blocks WHERE user_id=?').all(u.id).map(X.block).filter(b => b.weekdays.includes(weekday(t))).sort((a, b) => a.start.localeCompare(b.start)),
  };
});
