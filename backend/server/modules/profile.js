// Módulo profile. Tela Perfil: nome, foto, fundo, configurações, progresso, XP, medalhas, regras e módulos ligados.
const route = require('../app').moduleRoute('profile');
const crypto = require('crypto');
const { db } = require('../db');
const E = require('../engine');
const guia = require('../agent/guia');
const X = require('../serialize');
const { limit } = require('../ratelimit');
const { uid, pick, bad, notFound, HttpError, addDays } = require('../util');

/* ================= PERFIL ================= */
route('GET', '/api/profile', { tag: 'Profile', summary: 'Nome, email e todas as configurações (fuso, cor, fundo, sons, egos).' }, ({ u }) => ({ user: X.userPublic(u), settings: X.settings(u) }));
route('PATCH', '/api/profile', { tag: 'Profile', summary: 'Altera nome e configurações. Mande só os campos que mudam. city é a cidade da pessoa (usada em Gerar quest, para eventos). nav_tiers dá o nível de cada tela na barra lateral (daily, regular ou rare; o roteiro do dia usa as daily) e nav_colors liga as cores por frequência.', body: { name: 'Matheus', timezone: 'America/Sao_Paulo', city: 'São Paulo', accent_color: '#38bdf8', background_preset: 'aurora', background_dim: 0.6, sounds_enabled: true, paper_diary: false, notifications: true, nav_colors: true, nav_tiers: { checklist: 'daily', workouts: 'daily', videos: 'rare' } } }, ({ u, body }) => {
  const b = pick(body, { name: 'string', timezone: 'string', city: 'string', accent_color: 'string', background_preset: 'string', background_dim: 'number', sounds_enabled: 'bool', paper_diary: 'bool', notifications: 'bool', good_ego_name: 'string', bad_ego_name: 'string', good_ego_profile: 'string', bad_ego_profile: 'string' });
  if (b.timezone) { try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { throw bad('Unknown timezone (use an IANA name like America/Sao_Paulo)'); } }
  if (b.accent_color && !/^#[0-9a-fA-F]{6}$/.test(b.accent_color)) throw bad('accent_color must be #RRGGBB');
  if (b.city != null) b.city = b.city.slice(0, 80);
  if (b.background_dim != null) b.background_dim = Math.max(0.2, Math.min(0.95, b.background_dim));
  if (b.name) u.name = b.name;
  for (const k of Object.keys(b)) if (k !== 'name') u.settings[k] = b[k];
  // níveis das telas na barra lateral (todo dia / regularmente / raramente): a Forja monta o roteiro do dia com os de "todo dia"
  if (body && body.nav_tiers !== undefined) {
    const v = body.nav_tiers;
    if (v !== null && (typeof v !== 'object' || Array.isArray(v))) throw bad('nav_tiers must be an object like {"checklist":"daily"}');
    const out = {};
    for (const [k, t] of Object.entries(v || {})) { if (!/^[a-z][a-z-]{0,30}$/.test(k) || !guia.TIERS.includes(t)) throw bad('nav_tiers: each key is a screen (checklist, diary…) and each value is daily, regular or rare'); out[k] = t; }
    u.settings.nav_tiers = out;
  }
  if (body && body.nav_colors !== undefined) { if (typeof body.nav_colors !== 'boolean') throw bad('Field "nav_colors" must be bool'); u.settings.nav_colors = body.nav_colors; }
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

/* ---------- módulos ---------- */
const modulesView = u => ({ modules: E.moduleList(u), presets: Object.entries(E.MODULE_PRESETS).map(([id, p]) => ({ id, name: p.name, description: p.description, modules: p.on })) });
route('GET', '/api/modules', { tag: 'Modules', summary: 'Módulos do app: núcleo (core, sempre ligado) e extensões que podem ser desligadas. Desligar só esconde do app e pausa as regras do módulo; os dados ficam guardados e as rotas da API continuam respondendo.' }, ({ u }) => modulesView(u));
route('PATCH', '/api/modules', { tag: 'Modules', summary: 'Liga e desliga extensões. Mande "modules" com {id: true|false} ou "preset" (essential, balanced, complete). Módulos do núcleo são ignorados.', body: { modules: { challenges: false, finance: true } } }, ({ u, body }) => {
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
  const m = E.MODULES.find(x => x.id === E.modOf(params.id)); if (!m) throw notFound('Module');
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
