// Módulo calendar. Tela Calendário: o mês e cada dia.
const route = require('../app').moduleRoute('calendar');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { bad, dayKey, isMonth, isDay } = require('../util');
const tsDay = (u, ts) => dayKey(u.settings.timezone, new Date(ts));

/* ================= CALENDÁRIO ================= */
route('GET', '/api/calendar', { tag: 'Calendar', summary: 'Mapa do mês: XP ganho e perdido por dia, dia ativo, dia forte (100+ XP) e quem venceu (egos).', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => {
  const m = isMonth(query.month) ? query.month : E.today(u).slice(0, 7);
  const xp = Object.fromEntries(db.prepare("SELECT day, SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) g, -SUM(CASE WHEN amount<0 THEN amount ELSE 0 END) l, COUNT(*) n FROM xp_events WHERE user_id=? AND day LIKE ? GROUP BY day").all(u.id, m + '%').map(r => [r.day, r]));
  const refl = Object.fromEntries(db.prepare('SELECT day, winner FROM ego_reflections WHERE user_id=? AND day LIKE ?').all(u.id, m + '%').map(r => [r.day, r.winner]));
  const diary = new Set(db.prepare('SELECT day FROM diary_entries WHERE user_id=? AND day LIKE ?').all(u.id, m + '%').map(r => r.day));
  const [y, mo] = m.split('-').map(Number), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const days = Array.from({ length: n }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, '0')}`, x = xp[d] || { g: 0, l: 0, n: 0 }; return { day: d, xp_gained: x.g, xp_lost: x.l, active: x.n > 0 || diary.has(d), strong_day: x.g >= 100, ego_winner: refl[d] || null, diary: diary.has(d) }; });
  return { month: m, xp_net: days.reduce((s, d) => s + d.xp_gained - d.xp_lost, 0), active_days: days.filter(d => d.active).length, good_days: days.filter(d => d.ego_winner === 'good').length, days };
});
route('GET', '/api/calendar/:day', { tag: 'Calendar', summary: 'Tudo que aconteceu num dia: eventos de XP, checklist, diário, canalizações, reflexão.' }, ({ u, params }) => {
  const d = params.day; if (!isDay(d)) throw bad('day must be YYYY-MM-DD');
  const st = E.dayStatus(u, d), dr = db.prepare('SELECT * FROM diary_entries WHERE user_id=? AND day=?').get(u.id, d);
  return { day: d, xp: E.dayXP(u, d), xp_events: db.prepare('SELECT * FROM xp_events WHERE user_id=? AND day=? ORDER BY ts').all(u.id, d).map(X.xpEvent),
    checklist: { total: st.total, completed: st.completed }, diary: dr ? X.diary(dr) : null,
    channelings: db.prepare('SELECT * FROM channelings WHERE user_id=?').all(u.id).filter(r => tsDay(u, r.ts) === d).map(X.channeling),
    ego_winner: db.prepare('SELECT winner FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, d)?.winner || null };
});
