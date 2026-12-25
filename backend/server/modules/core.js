// Módulo core. Base do app: estado completo, catálogo, backup (exportar/importar), dados de exemplo e primeiro acesso.
const route = require('../app').moduleRoute('core');
const { db, USER_TABLES } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { bad, nowHM } = require('../util');

/* ================= ESTADO COMPLETO (usado pelo app web) ================= */
route('GET', '/api/state', { tag: 'Dashboard', summary: 'Tudo de uma vez (menos vídeos). É o que o app web carrega; para agentes, prefira as rotas específicas.' }, ({ u }) => {
  const all = (sql, map) => db.prepare(sql).all(u.id).map(map || (x => x));
  return {
    user: X.userPublic(u), settings: X.settings(u), progress: X.progress(u), today: E.today(u), now: nowHM(u.settings.timezone),
    rules: E.RULES, catalog: { modules: E.MODULES, module_presets: E.MODULE_PRESETS, challenges: E.CHALLENGES, channeling_actions: E.CHANNELING_ACTIONS, finance_categories: E.FINANCE_CATEGORIES, quest_categories: E.QUEST_CATEGORIES, life_areas: E.LIFE_AREAS },
    xp_events: all('SELECT * FROM xp_events WHERE user_id=? ORDER BY ts', X.xpEvent),
    habits: all('SELECT * FROM habits WHERE user_id=? ORDER BY created_at', X.habit),
    habit_logs: all('SELECT habit_id, day, value FROM habit_logs WHERE user_id=?'),
    combos: all('SELECT day FROM combos WHERE user_id=?', r => r.day),
    diary: all('SELECT * FROM diary_entries WHERE user_id=? ORDER BY day', X.diary),
    quests: all('SELECT * FROM quests WHERE user_id=? ORDER BY created_at', X.quest),
    vices: all('SELECT * FROM vices WHERE user_id=? ORDER BY focus DESC, created_at', X.vice),
    routine_blocks: all('SELECT * FROM routine_blocks WHERE user_id=?', X.block),
    reminders: all('SELECT * FROM reminders WHERE user_id=? AND (done_at IS NULL OR done_at > ' + (Date.now() - 864e5) + ') ORDER BY due_at IS NULL, due_at', r => require('./assistant').reminder(u, r)),
    challenges: all('SELECT * FROM challenges WHERE user_id=? ORDER BY start_day', X.challenge),
    channelings: all('SELECT * FROM channelings WHERE user_id=? ORDER BY ts', X.channeling),
    workout_plans: all('SELECT * FROM workout_plans WHERE user_id=?', X.plan),
    workout_sessions: all('SELECT * FROM workout_sessions WHERE user_id=? ORDER BY ts', X.session),
    finance: { entries: all('SELECT * FROM finance_entries WHERE user_id=? ORDER BY day', X.entry), recurring: all('SELECT * FROM finance_recurring WHERE user_id=?', X.recurring), savings_goals: all('SELECT * FROM savings_goals WHERE user_id=?', X.savings) },
    ego_reflections: all('SELECT day, winner FROM ego_reflections WHERE user_id=?'),
    badges: E.badgeList(u),
    goals: all('SELECT * FROM goals WHERE user_id=? ORDER BY created_at', r => X.goal(r)),
    weekly_plans: all('SELECT * FROM weekly_plans WHERE user_id=? ORDER BY week_start', X.week),
    vision_items: all('SELECT * FROM vision_items WHERE user_id=? ORDER BY position, created_at', X.vision),
  };
});

/* ================= DADOS ================= */
route('GET', '/api/export', { tag: 'Data', async: true, summary: 'Exporta todos os seus dados em JSON (backup). Se houver notas no cofre, precisa do cofre aberto (POST /api/notes/vault/unlock), porque o backup leva o conteúdo delas.' }, async ({ u }) => {
  // o backup leva as notas do cofre em texto: sem o cofre aberto, nada sai. Exportar sem elas não serve: o import substitui tudo e apagaria o cofre
  if (db.prepare('SELECT 1 FROM notes WHERE user_id=? AND hidden=1 LIMIT 1').get(u.id)) require('./notes').vaultNeed(u);
  await require('../app').loadMedia(db.prepare('SELECT id FROM media WHERE user_id=?').pluck().all(u.id));
  const out = { exported_at: new Date().toISOString(), user: X.userPublic(u), settings: u.settings, tables: {} };
  for (const t of USER_TABLES) out.tables[t] = db.prepare(`SELECT * FROM ${t} WHERE user_id=?`).all(u.id).map(r => t === 'media' ? { ...r, data: r.data.toString('base64') } : r);
  return out;
});
function wipe(u) { for (const t of USER_TABLES) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(u.id); }
route('POST', '/api/import', { tag: 'Data', summary: 'Restaura um backup gerado por GET /api/export. Substitui tudo.', body: { tables: {}, settings: {} } }, ({ u, body }) => {
  if (!body.tables) throw bad('Body must be the JSON from GET /api/export');
  wipe(u);
  for (const t of [...USER_TABLES].reverse()) for (const row of body.tables[t] || []) {
    const r = { ...row, user_id: u.id }; if (t === 'media') r.data = Buffer.from(r.data, 'base64');
    const cols = Object.keys(r); db.prepare(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(c => '@' + c).join(',')})`).run(r);
  }
  if (body.settings) { u.settings = { ...E.defaultSettings(), ...body.settings }; E.saveSettings(u); }
  return { imported: true };
});
route('DELETE', '/api/data', { tag: 'Data', summary: 'Apaga todos os seus registros (a conta continua). Sem volta.' }, ({ u }) => {
  wipe(u); u.settings = { ...E.defaultSettings(u.settings.timezone), onboarded: false }; E.saveSettings(u); return { wiped: true };
});
route('POST', '/api/demo', { tag: 'Data', summary: 'Substitui seus dados por 34 dias de dados de exemplo (para explorar o app).' }, ({ u }) => { wipe(u); require('../seed').seedDemo(u); return { seeded: true }; });
