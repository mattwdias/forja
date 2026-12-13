// Autenticação, perfil, estado completo, painel do dia, XP, medalhas, dados.
const crypto = require('crypto');
const { route, issueToken } = require('../app');
const { db, USER_TABLES } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, HttpError, addDays, dayKey, nowHM, weekday } = require('../util');

/* ---------------- senha ---------------- */
function hashPassword(pw) { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`; }
function checkPassword(pw, stored) { const [, salt, hash] = stored.split('$'); const a = crypto.scryptSync(pw, salt, 64), b = Buffer.from(hash, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ================= AUTH ================= */
route('POST', '/api/auth/register', { auth: false, status: 201, tag: 'Auth', summary: 'Cria uma conta e devolve um token de sessão (30 dias).', body: { email: 'voce@email.com', password: 'minhasenha', name: 'Matheus', timezone: 'America/Sao_Paulo' } }, ({ body }) => {
  const b = pick(body, { email: 'string!', password: 'string!', name: 'string', timezone: 'string' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) throw bad('Invalid email');
  if (b.password.length < 6) throw bad('Password must have at least 6 characters');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(b.email)) throw new HttpError(409, 'email_taken', 'This email already has an account. Use POST /api/auth/login.');
  const id = uid(), settings = E.defaultSettings(b.timezone);
  db.prepare('INSERT INTO users (id,email,name,password_hash,settings,created_at) VALUES (?,?,?,?,?,?)').run(id, b.email.toLowerCase(), b.name || b.email.split('@')[0], hashPassword(b.password), JSON.stringify(settings), Date.now());
  return { ...issueToken(id), user: X.userPublic(E.loadUser(id)) };
});
route('POST', '/api/auth/login', { auth: false, tag: 'Auth', summary: 'Troca email e senha por um token de sessão (30 dias). Envie o token como "Authorization: Bearer <token>".', body: { email: 'voce@email.com', password: 'minhasenha' } }, ({ body }) => {
  const b = pick(body, { email: 'string!', password: 'string!' });
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(b.email);
  if (!u || !checkPassword(b.password, u.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
  return { ...issueToken(u.id), user: X.userPublic(u) };
});
route('POST', '/api/auth/logout', { tag: 'Auth', summary: 'Invalida o token usado nesta requisição.' }, ({ u }) => { db.prepare('DELETE FROM api_tokens WHERE id = ?').run(u.token.id); return { logged_out: true }; });
route('POST', '/api/auth/password', { tag: 'Auth', summary: 'Troca a senha (pede a atual). Os outros tokens de sessão continuam válidos.', body: { current_password: 'senhaatual', new_password: 'senhanova' } }, ({ u, body }) => {
  const b = pick(body, { current_password: 'string!', new_password: 'string!' });
  const row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(u.id);
  if (!checkPassword(b.current_password, row.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Current password is wrong');
  if (b.new_password.length < 6) throw bad('New password must have at least 6 characters');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.new_password), u.id);
  return { changed: true };
});
route('GET', '/api/auth/me', { tag: 'Auth', summary: 'Quem é o dono do token, e de que tipo é o token.' }, ({ u }) => ({ user: X.userPublic(u), token: { id: u.token.id, kind: u.token.kind, name: u.token.name, expires_at: X.iso(u.token.expires_at) } }));
route('POST', '/api/auth/tokens', { status: 201, tag: 'Auth', summary: 'Cria um token de API sem validade, para um agente de IA ou script. O valor só aparece nesta resposta.', body: { name: 'meu-agente' } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!' });
  return issueToken(u.id, 'api', b.name);
});
route('GET', '/api/auth/tokens', { tag: 'Auth', summary: 'Lista os tokens ativos (sem o valor).' }, ({ u }) => db.prepare('SELECT id,name,kind,created_at,last_used_at,expires_at FROM api_tokens WHERE user_id=? ORDER BY created_at DESC').all(u.id).map(t => ({ ...t, created_at: X.iso(t.created_at), last_used_at: X.iso(t.last_used_at), expires_at: X.iso(t.expires_at), current: t.id === u.token.id })));
route('DELETE', '/api/auth/tokens/:id', { tag: 'Auth', summary: 'Revoga um token.' }, ({ u, params }) => {
  const r = db.prepare('DELETE FROM api_tokens WHERE id=? AND user_id=?').run(params.id, u.id);
  if (!r.changes) throw notFound('Token'); return { revoked: params.id };
});

/* ================= PERFIL ================= */
route('GET', '/api/profile', { tag: 'Profile', summary: 'Nome, email e todas as configurações (fuso, cor, fundo, sons, egos).' }, ({ u }) => ({ user: X.userPublic(u), settings: X.settings(u) }));
route('PATCH', '/api/profile', { tag: 'Profile', summary: 'Altera nome e configurações. Mande só os campos que mudam. city é a cidade da pessoa (usada em Gerar quest, para eventos).', body: { name: 'Matheus', timezone: 'America/Sao_Paulo', city: 'São Paulo', accent_color: '#38bdf8', background_preset: 'aurora', background_dim: 0.6, sounds_enabled: true, paper_diary: false, notifications: true } }, ({ u, body }) => {
  const b = pick(body, { name: 'string', timezone: 'string', city: 'string', accent_color: 'string', background_preset: 'string', background_dim: 'number', sounds_enabled: 'bool', paper_diary: 'bool', notifications: 'bool', good_ego_name: 'string', bad_ego_name: 'string', good_ego_profile: 'string', bad_ego_profile: 'string' });
  if (b.timezone) { try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { throw bad('Unknown timezone (use an IANA name like America/Sao_Paulo)'); } }
  if (b.accent_color && !/^#[0-9a-fA-F]{6}$/.test(b.accent_color)) throw bad('accent_color must be #RRGGBB');
  if (b.city != null) b.city = b.city.slice(0, 80);
  if (b.background_dim != null) b.background_dim = Math.max(0.2, Math.min(0.95, b.background_dim));
  if (b.name) u.name = b.name;
  for (const k of Object.keys(b)) if (k !== 'name') u.settings[k] = b[k];
  E.saveSettings(u);
  return { user: X.userPublic(u), settings: X.settings(u) };
});
function saveMedia(u, kind, dataUrl) {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(dataUrl || '');
  if (!m) throw bad('data_url must be a base64 image: data:image/jpeg;base64,...');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 8 * 1024 * 1024) throw bad('Image too large (max 8 MB)');
  const id = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO media (id,user_id,kind,mime,data,created_at) VALUES (?,?,?,?,?,?)').run(id, u.id, kind, m[1], buf, Date.now());
  return id;
}
const dropMedia = id => id && db.prepare('DELETE FROM media WHERE id=?').run(id);
for (const [kind, key, label] of [['avatar', 'avatar_media_id', 'foto de perfil'], ['background', 'background_media_id', 'foto de fundo do app']]) {
  route('PUT', `/api/profile/${kind}`, { tag: 'Profile', summary: `Envia a ${label} (imagem em base64).`, body: { data_url: 'data:image/jpeg;base64,/9j/4AAQ...' } }, ({ u, body }) => {
    const id = saveMedia(u, kind, body.data_url); dropMedia(u.settings[key]); u.settings[key] = id;
    if (kind === 'background') u.settings.background_preset = 'photo';
    E.saveSettings(u); return X.settings(u);
  });
  route('DELETE', `/api/profile/${kind}`, { tag: 'Profile', summary: `Remove a ${label}.` }, ({ u }) => {
    dropMedia(u.settings[key]); u.settings[key] = null;
    if (kind === 'background' && u.settings.background_preset === 'photo') u.settings.background_preset = E.defaultSettings().background_preset; // volta para a foto que vem com o app
    E.saveSettings(u); return X.settings(u);
  });
}
route('POST', '/api/profile/tips-seen', { tag: 'Profile', summary: 'Marca que o tour de dicas de uma tela já foi visto.', body: { screen: 'checklist' } }, ({ u, body }) => { const b = pick(body, { screen: 'string!' }); u.settings.tips_seen[b.screen] = true; E.saveSettings(u); return { tips_seen: u.settings.tips_seen }; });

/* ================= PROGRESSO, XP, MEDALHAS, REGRAS ================= */
route('GET', '/api/progress', { tag: 'Progress', summary: 'Nível, XP, faixa, prestígio, sequência e escudos.' }, ({ u }) => X.progress(u));
route('POST', '/api/progress/prestige', { tag: 'Progress', summary: 'Faz prestígio (só no nível 30): volta ao nível 1 com uma estrela. Irreversível.' }, ({ u }) => {
  const p = X.progress(u);
  if (!p.can_prestige) throw new HttpError(409, 'prestige_unavailable', `Prestige needs level ${E.RULES.prestige_level} (now ${p.level}) and fewer than ${E.RULES.prestige_max} prestiges`);
  u.settings.prestige++; u.settings.xp_offset = E.rawXP(u); E.saveSettings(u);
  return X.progress(u);
});
route('GET', '/api/xp/events', { tag: 'Progress', summary: 'Histórico de XP, do mais novo para o mais velho.', query: { day: 'YYYY-MM-DD (opcional)', limit: 'padrão 50, máx. 1000' } }, ({ u, query }) => {
  const lim = Math.min(1000, +query.limit || 50);
  const rows = query.day ? db.prepare('SELECT * FROM xp_events WHERE user_id=? AND day=? ORDER BY ts DESC LIMIT ?').all(u.id, query.day, lim) : db.prepare('SELECT * FROM xp_events WHERE user_id=? ORDER BY ts DESC LIMIT ?').all(u.id, lim);
  return rows.map(X.xpEvent);
});
route('GET', '/api/badges', { tag: 'Progress', summary: 'Todas as medalhas, com as conquistadas marcadas.' }, ({ u }) => E.badgeList(u));
route('GET', '/api/stats', { tag: 'Progress', summary: 'Estatísticas gerais usadas pelas medalhas.' }, ({ u }) => E.stats(u));
route('GET', '/api/rules', { auth: false, tag: 'Meta', summary: 'Quanto XP cada ação dá ou tira, teto diário, escudos e prestígio.' }, () => ({ rules: E.RULES, life_areas: E.LIFE_AREAS, tiers: E.TIERS, xp_to_next_level: 'XP do nível L para o L+1 = 50 + (L-1) × 25' }));
route('GET', '/api/catalog', { auth: false, tag: 'Meta', summary: 'Listas fixas: desafios, ações de canalização, categorias de finanças, quests e rotina, áreas da vida, medalhas.' }, () => ({ modules: E.MODULES, module_presets: E.MODULE_PRESETS, challenges: E.CHALLENGES, channeling_actions: E.CHANNELING_ACTIONS, finance_categories: E.FINANCE_CATEGORIES, quest_categories: E.QUEST_CATEGORIES, routine_categories: E.ROUTINE_CATEGORIES, life_areas: E.LIFE_AREAS, badges: E.BADGES.map(({ test, ...b }) => b) }));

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
route('GET', '/api/export', { tag: 'Data', summary: 'Exporta todos os seus dados em JSON (backup).' }, ({ u }) => {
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
/* ---------- módulos ---------- */
const modulesView = u => ({ modules: E.moduleList(u), presets: Object.entries(E.MODULE_PRESETS).map(([id, p]) => ({ id, name: p.name, description: p.description, modules: p.on })) });
route('GET', '/api/modules', { tag: 'Modules', summary: 'Módulos do app: núcleo (core, sempre ligado) e extensões que podem ser desligadas. Desligar só esconde do app e pausa as regras do módulo; os dados ficam guardados e as rotas da API continuam respondendo.' }, ({ u }) => modulesView(u));
route('PATCH', '/api/modules', { tag: 'Modules', summary: 'Liga e desliga extensões. Mande "modules" com {id: true|false} ou "preset" (essential, balanced, complete). Módulos do núcleo são ignorados.', body: { modules: { quests: false, financas: true } } }, ({ u, body }) => {
  const b = pick(body, { modules: 'any', preset: 'string' });
  if (!b.modules && !b.preset) throw bad('Send "modules" or "preset"');
  if (b.preset && !E.applyPreset(u, b.preset)) throw bad(`Unknown preset. Use: ${Object.keys(E.MODULE_PRESETS).join(', ')}`);
  if (b.modules) {
    if (typeof b.modules !== 'object' || Array.isArray(b.modules)) throw bad('"modules" must be an object like {"quests": false}');
    const unknown = Object.keys(b.modules).filter(k => !E.isModule(k)); if (unknown.length) throw bad(`Unknown module: ${unknown.join(', ')}`);
    E.setModules(u, b.modules);
  }
  E.saveSettings(u); return modulesView(u);
});
route('PUT', '/api/modules/:id', { tag: 'Modules', summary: 'Liga ou desliga um módulo só.', body: { enabled: false } }, ({ u, params, body }) => {
  const m = E.MODULES.find(x => x.id === params.id); if (!m) throw notFound('Module');
  if (m.core) throw bad(`"${m.id}" is part of the core and is always on`);
  const b = pick(body, { enabled: 'bool!' }); E.setModules(u, { [m.id]: b.enabled }); E.saveSettings(u);
  return E.moduleList(u).find(x => x.id === m.id);
});

route('POST', '/api/onboarding', { tag: 'Data', summary: 'Configuração inicial: conjunto de módulos (preset), vícios a rastrear e hábitos para começar.', body: { preset: 'balanced', vices: ['Scroll infinito'], habits: [{ label: 'Meditar 10 min', frequency: 'daily' }] } }, ({ u, body }) => {
  const b = pick(body, { vices: 'array', habits: 'array', preset: 'string' }), t = E.today(u);
  if (b.preset && !E.applyPreset(u, b.preset)) throw bad(`Unknown preset. Use: ${Object.keys(E.MODULE_PRESETS).join(', ')}`);
  (b.vices || []).forEach((name, i) => db.prepare('INSERT INTO vices (id,user_id,name,clean_since,best_streak,focus,created_at) VALUES (?,?,?,?,0,?,?)').run(uid(), u.id, String(name), Date.now(), i === 0 ? 1 : 0, Date.now()));
  (b.habits || []).forEach(h => db.prepare('INSERT INTO habits (id,user_id,label,frequency,times_per_week,weekdays,start_day,type,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(uid(), u.id, String(h.label || h), h.frequency || 'daily', h.frequency === 'times_per_week' ? 3 : null, JSON.stringify(h.frequency === 'weekdays' ? [1, 3, 5] : []), t, 'check', Date.now()));
  u.settings.onboarded = true; u.settings.start_day = t; u.settings.last_closed_day = addDays(t, -1); E.saveSettings(u);
  return { onboarded: true };
});

module.exports = { hashPassword, checkPassword };
