// Motor de regras: XP, níveis, fechamento de dias, escudos, medalhas, votos dos egos.
// Tudo que dá ou tira XP passa por aqui, venha do app ou de um agente via API.
const { db } = require('./db');
const { uid, dayKey, nowHM, parseDay, addDays, diffDays, weekday, weekStart, stepDate, sum, daysSince, J } = require('./util');

const RULES = {
  habit_checked: 5, daily_combo: 10, diary_written: 10, first_channeling_of_day: 20, ego_reflection: 10,
  relapse_reviewed: 10, workout_logged: 15, challenge_day_completed: 10, challenge_completed: 60,
  quest_completed: { easy: 10, normal: 20, hard: 40, legendary: 100 },
  relapse: -20, checklist_incomplete: -15, streak_lost: -20, diary_missed: -5, quest_abandoned: -10,
  daily_loss_cap: 40, shield_every_days: 7, shield_max: 2, relapse_review_window_hours: 24, diary_backfill_days: 3,
  prestige_level: 30, prestige_max: 3, action_completed: 10, goal_achieved: 50, weekly_review: 20, max_weekly_priorities: 3,
};
const LIFE_AREAS = { health: 'Saúde', career: 'Carreira', finance: 'Finanças', relationships: 'Relacionamentos', mind: 'Mente', learning: 'Aprendizado', leisure: 'Lazer', spirituality: 'Espiritualidade', personal: 'Pessoal' };
const TIERS = [{ level: 1, name: 'Bronze' }, { level: 10, name: 'Silver' }, { level: 20, name: 'Gold' }, { level: 30, name: 'Platinum' }];
const xpNeeded = L => 50 + (L - 1) * 25;

const CHALLENGES = [
  { slug: 'monk-mode', name: 'Modo Monge', days: 30, description: 'Foco total: manhãs sem tela, corpo e mente em dia.', rules: ['Nada de redes sociais até o meio-dia', 'Sem conteúdo adulto', 'Treino ou caminhada', '20 páginas de leitura', 'Dormir antes da meia-noite'] },
  { slug: 'screen-fast', name: 'Jejum de Telas', days: 14, description: 'Recupere a atenção cortando o excesso de estímulo.', rules: ['Sem redes e jogos depois das 20h', 'Celular fora do quarto', '30 min de caminhada', 'Escrever no diário'] },
  { slug: 'gym-month', name: 'Mês de Treino', days: 30, description: 'Criar o hábito da academia de verdade.', rules: ['Treino do dia (ou descanso planejado)', 'Proteína na meta', 'Dormir 7h ou mais'] },
  { slug: 'money-reset', name: 'Faxina Financeira', days: 30, description: 'Saber para onde vai cada real.', rules: ['Anotar todos os gastos', 'Guardar algo na caixinha', 'Zero aposta', 'Nenhuma compra por impulso'] },
];
const CHANNELING_ACTIONS = ['Treino rápido (flexões, agachamentos)', 'Banho gelado', 'Caminhada de 10 minutos', 'Ler algumas páginas', 'Escrever no diário', 'Ligar para alguém', 'Arrumar algo da casa', 'Estudar 15 minutos'];
// categorias de quest: [nome, do que se trata] (a descrição vai para a IA em "Gerar quest")
const QUEST_CATEGORIES = {
  social: ['Social', 'conexão com pessoas: puxar conversa, convidar, fazer e manter amigos'],
  coragem: ['Coragem', 'desconforto de propósito: pedir, ouvir não, falar em público, dizer o que pensa'],
  corpo: ['Corpo', 'esforço físico e saúde: esporte novo, trilha, frio, resistência'],
  mente: ['Mente', 'foco e aprendizado: ler, aprender algo, ficar sem tela, refletir'],
  aventura: ['Aventura', 'novidade: lugar, comida, caminho ou programa que a pessoa nunca fez'],
  gentileza: ['Gentileza', 'servir e agradecer: ajudar, voluntariado, elogiar, ensinar'],
  responsa: ['Responsa', 'maturidade e autonomia: resolver pendência, cozinhar, consertar, cuidar do dinheiro e da saúde'],
  evento: ['Evento', 'ir a um evento presencial: feira, meetup, show, corrida de rua, workshop, jogo'],
};
const FINANCE_CATEGORIES = ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Educação', 'Lazer', 'Roupas', 'Assinaturas', 'Contas', 'Salário', 'Freela', 'Outros'];
const ROUTINE_CATEGORIES = ['work', 'exercise', 'study', 'leisure', 'routine', 'other'];

const BADGES = [
  ['first-combo', 'Primeiro Fogo', 'Completou o checklist do dia pela primeira vez', 'basics', 'common', s => s.combos >= 1],
  ['streak-7', 'Sete Brasas', '7 dias seguidos de checklist completo', 'basics', 'common', s => s.best_streak >= 7],
  ['streak-30', 'Forjado em Ferro', '30 dias seguidos de checklist completo', 'basics', 'rare', s => s.best_streak >= 30],
  ['streak-100', 'Aço Temperado', '100 dias seguidos de checklist completo', 'basics', 'epic', s => s.best_streak >= 100],
  ['clean-7', 'Uma Semana Livre', '7 dias limpo de um vício', 'basics', 'common', s => s.best_clean >= 7],
  ['clean-30', 'Um Mês Livre', '30 dias limpo de um vício', 'basics', 'rare', s => s.best_clean >= 30],
  ['clean-100', 'Cem Dias Livre', '100 dias limpo de um vício', 'basics', 'legendary', s => s.best_clean >= 100],
  ['combo-7', 'Combo Sete', '7 dias com combo completo', 'basics', 'rare', s => s.combos >= 7],
  ['diary-1', 'Primeira Linha', 'Escreveu no diário pela primeira vez', 'mind', 'common', s => s.diary_entries >= 1],
  ['diary-streak-30', 'Pena Constante', '30 dias seguidos escrevendo', 'mind', 'rare', s => s.diary_best_streak >= 30],
  ['milestones-10', 'Cronista', 'Registrou 10 marcos de vida', 'mind', 'common', s => s.milestones >= 10],
  ['milestones-50', 'Lenda Escrita', 'Registrou 50 marcos de vida', 'mind', 'epic', s => s.milestones >= 50],
  ['gratitude-30', 'Grato x30', '30 dias seguidos com gratidão', 'mind', 'rare', s => s.gratitude_best_streak >= 30],
  ['diary-100', 'Cem Páginas', '100 entradas no diário', 'mind', 'epic', s => s.diary_entries >= 100],
  ['quest-1', 'Primeira Missão', 'Concluiu a primeira quest', 'quests', 'common', s => s.quests_completed >= 1],
  ['quest-10', 'Explorador', '10 quests concluídas', 'quests', 'rare', s => s.quests_completed >= 10],
  ['quest-50', 'Lenda da Ação', '50 quests concluídas', 'quests', 'epic', s => s.quests_completed >= 50],
  ['quest-created', 'Primeiro Plano', 'Criou a primeira quest', 'quests', 'common', s => s.quests_created >= 1],
  ['steps-10', 'Dez Passos', 'Completou 10 passos de quests', 'quests', 'common', s => s.quest_steps_done >= 10],
  ['channel-1', 'Impulso Domado', 'Fez a primeira canalização', 'quests', 'common', s => s.channelings >= 1],
  ['channel-30', 'Alquimista', '30 canalizações', 'quests', 'rare', s => s.channelings >= 30],
  ['quest-legendary', 'Lendário', 'Concluiu uma quest lendária', 'quests', 'legendary', s => s.legendary_quests >= 1],
  ['challenge-monk-mode', 'Monge', 'Concluiu o Modo Monge', 'challenges', 'epic', s => s.challenges_completed.includes('monk-mode')],
  ['challenge-screen-fast', 'Silêncio Digital', 'Concluiu o Jejum de Telas', 'challenges', 'rare', s => s.challenges_completed.includes('screen-fast')],
  ['challenge-gym-month', 'Corpo em Obra', 'Concluiu o Mês de Treino', 'challenges', 'epic', s => s.challenges_completed.includes('gym-month')],
  ['challenge-money-reset', 'Caixa Arrumado', 'Concluiu a Faxina Financeira', 'challenges', 'epic', s => s.challenges_completed.includes('money-reset')],
  ['reflection-1', 'Espelho', 'Fez a primeira reflexão', 'egos', 'common', s => s.reflections >= 1],
  ['good-streak-7', 'Semana do Lado Forte', '7 dias seguidos com o lado forte no comando', 'egos', 'rare', s => s.good_best_streak >= 7],
  ['good-streak-30', 'Mês do Lado Forte', '30 dias seguidos com o lado forte no comando', 'egos', 'epic', s => s.good_best_streak >= 30],
  ['reflection-30', 'Consciência', '30 reflexões registradas', 'egos', 'rare', s => s.reflections >= 30],
  ['identity', 'Nova Identidade', '90 dias com mais de 70% de vitórias do lado forte', 'egos', 'legendary', s => s.good_ratio_90d >= 0.7],
  ['level-5', 'Nível 5', 'Alcançou o nível 5', 'system', 'common', s => s.level >= 5 || s.prestige > 0],
  ['level-10', 'Nível 10', 'Alcançou o nível 10', 'system', 'rare', s => s.level >= 10 || s.prestige > 0],
  ['level-20', 'Nível 20', 'Alcançou o nível 20', 'system', 'epic', s => s.level >= 20 || s.prestige > 0],
  ['prestige-1', 'Ascensão I', 'Fez o primeiro prestígio', 'system', 'epic', s => s.prestige >= 1],
  ['prestige-3', 'Ascensão III', 'Chegou ao terceiro prestígio', 'system', 'legendary', s => s.prestige >= 3],
  ['no-loss-7', 'Sem Perdas x7', '7 dias ativos seguidos sem perder XP', 'system', 'common', s => s.no_loss_best_streak >= 7],
  ['active-30', 'Um Mês Aqui', '30 dias usando o app', 'system', 'rare', s => s.active_days >= 30],
  ['workouts-20', 'Atleta', '20 treinos registrados', 'system', 'rare', s => s.workouts >= 20],
  ['goal-1', 'Alvo Atingido', 'Concluiu a primeira meta', 'goals', 'rare', s => s.goals_achieved >= 1],
  ['review-4', 'Olhar para Trás', 'Fez 4 revisões semanais', 'goals', 'common', s => s.weekly_reviews >= 4],
  ['actions-25', 'Plano em Marcha', 'Concluiu 25 ações de planos', 'goals', 'rare', s => s.actions_done >= 25],
  ['savings-goal', 'Meta Batida', 'Completou uma caixinha de poupança', 'system', 'rare', s => s.savings_goals_reached >= 1],
].map(([id, name, description, category, rarity, test]) => ({ id, name, description, category, rarity, test }));

/* ---------------- usuário ---------------- */
/* ---------- módulos: núcleo fixo + extensões que o usuário liga e desliga ---------- */
// O id de cada módulo é a mesma chave da tela no app (#/diary, #/quests…), do prefixo da API e do arquivo em modules/.
// Ids antigos em português (antes da tradução) continuam aceitos: MODULE_ALIASES converte.
const MODULE_ALIASES = {'inicio': 'dashboard', 'metas': 'goals', 'rotina': 'routine', 'perfil': 'profile', 'assistente': 'assistant', 'diario': 'diary', 'notas': 'notes', 'vicios': 'vices', 'canalizacao': 'channelings', 'desafios': 'challenges', 'treinos': 'workouts', 'financas': 'finance', 'calendario': 'calendar', 'visao': 'vision-board'};
const modId = id => MODULE_ALIASES[id] || id;
const MODULES = [
  { id: 'dashboard', name: 'Início', description: 'Painel do dia: XP, checklist, rotina e estado.', core: true },
  { id: 'checklist', name: 'Checklist', description: 'Hábitos do dia, sequência e escudos.', core: true },
  { id: 'vision-board', name: 'Vision board', description: 'Imagens e frases do que você quer viver, ligadas às metas.', core: true },
  { id: 'goals', name: 'Metas', description: 'Identidade, metas, planos de ação e a semana.', core: true },
  { id: 'routine', name: 'Rotina', description: 'Blocos do dia ligados às metas.', core: true },
  { id: 'profile', name: 'Perfil', description: 'Conta, personalização, módulos e dados.', core: true },
  { id: 'assistant', name: 'Assistente', description: 'Chat e voz que consulta seus dados, cria lembretes e anota ideias.' },
  { id: 'diary', name: 'Diário', description: 'Escrita do dia, gratidão e emoções. Desligado, para de tirar XP por dia sem diário.' },
  { id: 'notes', name: 'Notas', description: 'Notas livres em Markdown, ligadas a metas e hábitos, com mapa.' },
  { id: 'vices', name: 'Autocontrole', description: 'Vícios (dias limpo, recaídas e revisão), Canalização do impulso e Egos (seu lado forte contra o fraco).' },
  { id: 'challenges', name: 'Desafios', description: 'Desafios de 30 dias com regras fixas e Quests com etapas e dificuldade.' },
  { id: 'workouts', name: 'Treinos', description: 'Fichas, sessões e volume.' },
  { id: 'finance', name: 'Finanças', description: 'Entradas, saídas, recorrentes e caixinhas.' },
  { id: 'videos', name: 'Vídeos', description: 'Curadoria de canais e Shorts com tempo limitado.' },
];
// Telas que viraram abas de outra (as rotas e a API continuam as mesmas): ligam e desligam junto com a tela que as contém.
// Mesmo padrão de PARENT em frontend/src/app/model/navigation.ts: mudou aqui, mude lá.
const MODULE_PARENT = { channelings: 'vices', egos: 'vices', quests: 'challenges', calendar: 'dashboard' };
const modOf = id => MODULE_PARENT[modId(id)] || modId(id);
const modParts = id => [id, ...Object.keys(MODULE_PARENT).filter(k => MODULE_PARENT[k] === id)];
const MODULE_PRESETS = {
  essential: { name: 'Essencial', description: 'O núcleo (vision board, metas, rotina e hábitos) mais diário, treinos, finanças e assistente.', on: ['diary', 'workouts', 'finance', 'assistant'] },
  balanced: { name: 'Equilibrado', description: 'Núcleo + assistente, diário, notas, autocontrole, desafios, treinos e finanças.', on: ['assistant', 'diary', 'notes', 'vices', 'challenges', 'workouts', 'finance'] },
  complete: { name: 'Completo', description: 'Tudo ligado.', on: MODULES.filter(m => !m.core).map(m => m.id) },
};
const isModule = id => MODULES.some(m => m.id === modOf(id));
// ligado se alguma das partes estava ligada (quem usava só Quests continua vendo Desafios); sem escolha, fica ligado
function moduleOn(u, id) { id = modOf(id); const m = MODULES.find(x => x.id === id); if (!m || m.core) return true; const s = u.settings.modules || {}; return s[id] !== false || modParts(id).some(k => s[k] === true); }
function moduleList(u) { return MODULES.map(m => ({ ...m, core: !!m.core, enabled: moduleOn(u, m.id) })); }
// estado de cada id, incluindo as telas que viraram abas (o app esconde e mostra por aqui)
const moduleStates = u => Object.fromEntries([...MODULES.map(m => m.id), ...Object.keys(MODULE_PARENT)].map(id => [id, moduleOn(u, id)]));
function setModules(u, map) { const cur = { ...(u.settings.modules || {}) }; for (let [k, v] of Object.entries(map)) { k = modOf(k); const m = MODULES.find(x => x.id === k); if (m && !m.core) modParts(k).forEach(p => { cur[p] = !!v; }); } u.settings.modules = cur; }
function applyPreset(u, name) { const p = MODULE_PRESETS[name]; if (!p) return false; u.settings.modules = Object.fromEntries(MODULES.filter(m => !m.core).flatMap(m => modParts(m.id).map(k => [k, p.on.includes(m.id)]))); return true; }

// a música de fundo do app (a única faixa do player, desde a versão 2)
const MUSIC_TRACK = { video_id: 'iDyWWtY-Xaw', title: 'A classical mix for a prince building his empire', artist: 'Resonance Reverie' }, MUSIC_V = 2;
function defaultSettings(tz) {
  return {
    timezone: tz || 'America/Sao_Paulo', modules: {}, accent_color: '#ffffff', background_preset: 'estacao', background_dim: 0.6,
    avatar_media_id: null, background_media_id: null, sounds_enabled: true, paper_diary: false, notifications: true,
    prestige: 0, xp_offset: 0, good_ego_name: 'Titã', bad_ego_name: 'Sombra', good_ego_profile: '', bad_ego_profile: '',
    start_day: null, last_closed_day: null, city: '',
    shorts: { enabled: true, minutes: 5, cooldown_hours: 1, deck_size: 200 },
    shorts_state: { remaining_ms: null, locked_until: 0, deck: [], seen: [] },
    music: { enabled: false, volume: 40, tracks: [MUSIC_TRACK], v: MUSIC_V },
    identity: { who_i_am: '', i_sustain: [], i_reject: [] },
    emotions: { cultivate: ['Calma', 'Gratidão', 'Confiança', 'Alegria', 'Foco'], observe: ['Ansiedade', 'Tédio', 'Cansaço', 'Solidão'], reduce: ['Raiva', 'Culpa', 'Vergonha', 'Inveja'] }, streak: { current: 0, best: 0, shields: 0 }, shield_log: [], tips_seen: {}, onboarded: false,
  };
}
function loadUser(id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!row) return null;
  row.settings = { ...defaultSettings(), ...(J(row.settings) || {}) };
  // telas e módulos passaram a ter nome em inglês: converte o que foi salvo com os nomes antigos
  const en = o => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [modId(k), v]));
  row.settings.modules = en(row.settings.modules) || {};
  row.settings.tips_seen = en(row.settings.tips_seen) || {};
  row.settings.music = musicOf(row.settings.music);
  return row;
}
// música de fundo: lista de faixas (antes era uma só, em video_id/title/artist).
// MUSIC_V sobe quando a faixa padrão muda para todo mundo: a lista de cada conta vira só a faixa nova, uma vez.
function musicOf(m) {
  m = { enabled: false, volume: 40, ...(m || {}) };
  if (!Array.isArray(m.tracks)) m.tracks = m.video_id ? [{ video_id: m.video_id, title: m.title || '', artist: m.artist || '' }] : defaultSettings().music.tracks;
  if ((m.v || 0) < MUSIC_V) { m.tracks = [{ ...MUSIC_TRACK }]; m.v = MUSIC_V; }
  delete m.video_id; delete m.title; delete m.artist;
  return m;
}
function saveSettings(u) { db.prepare('UPDATE users SET settings = ?, name = ? WHERE id = ?').run(JSON.stringify(u.settings), u.name, u.id); }
const today = u => dayKey(u.settings.timezone);

/* ---------------- contexto da requisição (coleta efeitos) ---------------- */
function ctxFor(u) { return { u, xp: [], badges: [], levelBefore: levelInfo(totalXP(u)).level, silent: false }; }
function effects(ctx) {
  checkBadges(ctx);
  const after = levelInfo(totalXP(ctx.u));
  return {
    xp_events: ctx.xp.map(e => ({ amount: e.amount, reason: e.reason, pillar: e.pillar })),
    xp_delta: sum(ctx.xp.map(e => e.amount)),
    new_badges: ctx.badges.map(b => ({ id: b.id, name: b.name, rarity: b.rarity })),
    level: after.level, total_xp: after.total,
    level_up: after.level > ctx.levelBefore ? { from: ctx.levelBefore, to: after.level } : null,
  };
}

/* ---------------- XP ---------------- */
const rawXP = u => db.prepare('SELECT COALESCE(SUM(amount),0) s FROM xp_events WHERE user_id = ?').get(u.id).s;
const totalXP = u => Math.max(0, rawXP(u) - (u.settings.xp_offset || 0));
function levelInfo(total) {
  let level = 1, rest = total;
  while (rest >= xpNeeded(level)) { rest -= xpNeeded(level); level++; }
  return { level, xp_in_level: rest, xp_for_next_level: xpNeeded(level), percent: Math.round(rest / xpNeeded(level) * 100), total };
}
const tierOf = L => [...TIERS].reverse().find(t => L >= t.level);
function dayXP(u, day) {
  const r = db.prepare('SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount END),0) g, COALESCE(-SUM(CASE WHEN amount<0 THEN amount END),0) l FROM xp_events WHERE user_id=? AND day=?').get(u.id, day);
  return { gained: r.g, lost: r.l, net: r.g - r.l };
}
function addXP(ctx, amount, reason, pillar, opt = {}) {
  const u = ctx.u, day = opt.day || today(u);
  if (amount < 0) {
    const room = RULES.daily_loss_cap - dayXP(u, day).lost;
    if (room <= 0) return null;
    amount = -Math.min(-amount, room);
  }
  const e = { id: uid(), user_id: u.id, ts: opt.ts || Date.now(), day, amount, reason, pillar, ref: opt.ref || null };
  db.prepare('INSERT INTO xp_events (id,user_id,ts,day,amount,reason,pillar,ref) VALUES (@id,@user_id,@ts,@day,@amount,@reason,@pillar,@ref)').run(e);
  if (!opt.silent) ctx.xp.push(e);
  return e;
}
function removeXPRef(ctx, ref) {
  const e = db.prepare('SELECT * FROM xp_events WHERE user_id=? AND ref=?').get(ctx.u.id, ref);
  if (!e) return null;
  db.prepare('DELETE FROM xp_events WHERE id=?').run(e.id);
  ctx.xp.push({ ...e, amount: -e.amount, reason: 'Desfeito: ' + e.reason });
  return e;
}
const hasRef = (u, ref) => !!db.prepare('SELECT 1 FROM xp_events WHERE user_id=? AND ref=?').get(u.id, ref);

/* ---------------- hábitos ---------------- */
function habitFromRow(r) {
  return { id: r.id, label: r.label, description: r.description, frequency: r.frequency, times_per_week: r.times_per_week, weekdays: J(r.weekdays) || [], every_n_days: r.every_n_days, on_date: r.on_date, start_day: r.start_day, type: r.type, goal: r.goal, unit: r.unit, due_time: r.due_time, goal_id: r.goal_id || null, archived: !!r.archived, created_at: r.created_at };
}
const listHabits = (u, all) => db.prepare(`SELECT * FROM habits WHERE user_id=? ${all ? '' : 'AND archived=0'} ORDER BY created_at`).all(u.id).map(habitFromRow);
function isDue(h, day) {
  if (h.archived || diffDays(h.start_day, day) < 0) return false;
  switch (h.frequency) {
    case 'daily': return true;
    case 'weekdays': return h.weekdays.includes(weekday(day));
    case 'every_n_days': return diffDays(h.start_day, day) % (h.every_n_days || 1) === 0;
    case 'once': return h.start_day === day;
    case 'on_date': return h.on_date === day;
    default: return false; // times_per_week não vence num dia específico
  }
}
const logValue = (h, day) => { const r = db.prepare('SELECT value FROM habit_logs WHERE habit_id=? AND day=?').get(h.id, day); return r ? r.value : null; };
const isDoneVal = (h, v) => v != null && (h.type === 'check' ? v > 0 : v >= (h.goal || 1));
const isDone = (h, day) => isDoneVal(h, logValue(h, day));
function weekCount(h, day) { const ws = weekStart(day); return db.prepare('SELECT value FROM habit_logs WHERE habit_id=? AND day>=? AND day<=?').all(h.id, ws, day).filter(r => isDoneVal(h, r.value)).length; }
function dayStatus(u, day, habits = listHabits(u, true)) {
  const due = habits.filter(h => isDue(h, day));
  const done = due.filter(h => isDone(h, day));
  return { due, done, total: due.length, completed: done.length, all_done: due.length > 0 && done.length === due.length, rest_day: due.length === 0 };
}
const isOverdue = (u, h, day) => h.due_time && isDue(h, day) && !isDone(h, day) && nowHM(u.settings.timezone) > h.due_time;

function setHabitValue(ctx, h, value) {
  const u = ctx.u, day = today(u), was = isDone(h, day);
  if (value == null || value <= 0) db.prepare('DELETE FROM habit_logs WHERE habit_id=? AND day=?').run(h.id, day);
  else db.prepare('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?) ON CONFLICT(habit_id,day) DO UPDATE SET value=excluded.value, ts=excluded.ts').run(u.id, h.id, day, value, Date.now());
  const now = isDone(h, day), ref = `habit:${h.id}:${day}`;
  if (!was && now) addXP(ctx, RULES.habit_checked, h.label, 'basics', { ref });
  if (was && !now) removeXPRef(ctx, ref);
  const st = dayStatus(u, day), combo = !!db.prepare('SELECT 1 FROM combos WHERE user_id=? AND day=?').get(u.id, day);
  if (st.all_done && !combo) { db.prepare('INSERT INTO combos (user_id,day) VALUES (?,?)').run(u.id, day); addXP(ctx, RULES.daily_combo, 'Combo do dia: checklist completo', 'basics', { ref: 'combo:' + day }); }
  if (!st.all_done && combo) { db.prepare('DELETE FROM combos WHERE user_id=? AND day=?').run(u.id, day); removeXPRef(ctx, 'combo:' + day); }
  return { day, value: logValue(h, day), done: now };
}

/* ---------------- fechamento de dias ---------------- */
// Roda no começo de cada requisição autenticada: fecha os dias que passaram desde a última visita.
function closeDays(u) {
  const t = today(u), s = u.settings;
  if (!s.last_closed_day) { s.last_closed_day = addDays(t, -1); s.start_day = s.start_day || t; saveSettings(u); return; }
  let d = addDays(s.last_closed_day, 1), changed = false;
  const ctx = { u, xp: [], badges: [] };
  const habits = listHabits(u, true);
  db.transaction(() => {
    while (diffDays(d, t) > 0) { closeDay(ctx, d, habits); s.last_closed_day = d; d = addDays(d, 1); changed = true; }
    if (changed) saveSettings(u);
  })();
  runRecurring(u);
}
function closeDay(ctx, day, habits) {
  const u = ctx.u, s = u.settings, st = dayStatus(u, day, habits);
  const o = { day, ts: parseDay(day).getTime() + 10 * 3600e3, silent: true };
  if (!st.rest_day) {
    if (st.all_done) {
      s.streak.current++; s.streak.best = Math.max(s.streak.best, s.streak.current);
      if (s.streak.current % RULES.shield_every_days === 0 && s.streak.shields < RULES.shield_max) { s.streak.shields++; s.shield_log.push({ day, type: 'earned' }); }
    } else {
      addXP(ctx, RULES.checklist_incomplete, 'Checklist incompleto', 'basics', o);
      if (s.streak.shields > 0) { s.streak.shields--; s.shield_log.push({ day, type: 'used' }); }
      else if (s.streak.current > 0) { addXP(ctx, RULES.streak_lost, 'Sequência zerada', 'basics', o); s.streak.current = 0; }
    }
  }
  const wrote = db.prepare('SELECT 1 FROM diary_entries WHERE user_id=? AND day=?').get(u.id, day);
  if (moduleOn(u, 'diary') && !s.paper_diary && !wrote && s.start_day && diffDays(s.start_day, day) >= 0) addXP(ctx, RULES.diary_missed, 'Diário não escrito', 'mind', o);
  s.shield_log = s.shield_log.slice(-60);
}

/* ---------------- finanças recorrentes ---------------- */
function runRecurring(u) {
  const t = today(u);
  for (const r of db.prepare('SELECT * FROM finance_recurring WHERE user_id=?').all(u.id)) {
    let next = r.last_day ? stepDate(r.last_day, r.every) : r.start_day, guard = 0, last = r.last_day;
    while (diffDays(next, t) >= 0 && guard++ < 500) {
      db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day,recurring_id) VALUES (?,?,?,?,?,?,?,?)').run(uid(), u.id, r.type, r.amount, r.category, r.description, next, r.id);
      last = next; next = stepDate(next, r.every);
    }
    if (last !== r.last_day) db.prepare('UPDATE finance_recurring SET last_day=? WHERE id=?').run(last, r.id);
  }
}

/* ---------------- egos ---------------- */
function egoVotes(u, day) {
  const votes = db.prepare(`SELECT ts, reason FROM xp_events WHERE user_id=? AND day=? AND amount>0 AND pillar IN ('basics','mind','quests','channeling','workout','challenge') AND reason NOT LIKE 'Combo%' AND reason NOT LIKE 'Revisou%'`).all(u.id, day).map(e => ({ side: 'good', ts: e.ts, what: e.reason }));
  db.prepare('SELECT r.ts, v.name FROM relapses r JOIN vices v ON v.id=r.vice_id WHERE r.user_id=?').all(u.id).filter(r => dayKey(u.settings.timezone, new Date(r.ts)) === day).forEach(r => votes.push({ side: 'bad', ts: r.ts, what: 'Recaída: ' + r.name }));
  if (day === today(u)) listHabits(u).filter(h => isOverdue(u, h, day)).forEach(h => votes.push({ side: 'bad', ts: Date.now(), what: 'Passou do horário: ' + h.label }));
  votes.sort((a, b) => a.ts - b.ts);
  return { good: votes.filter(v => v.side === 'good').length, bad: votes.filter(v => v.side === 'bad').length, votes };
}

/* ---------------- estatísticas e medalhas ---------------- */
function runs(days, ok = () => true) { let best = 0, cur = 0, prev = null; for (const d of days) { if (!ok(d)) { cur = 0; prev = null; continue; } cur = prev && diffDays(prev, d) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; } return best; }
function stats(u) {
  const t = today(u), q = (sql, ...a) => db.prepare(sql).get(u.id, ...a);
  const diary = db.prepare('SELECT day, gratitude, milestone FROM diary_entries WHERE user_id=? ORDER BY day').all(u.id);
  const refl = db.prepare('SELECT day, winner FROM ego_reflections WHERE user_id=? ORDER BY day').all(u.id);
  const r90 = refl.filter(r => diffDays(r.day, t) < 90);
  const activeDays = new Set([...db.prepare('SELECT DISTINCT day FROM xp_events WHERE user_id=?').all(u.id).map(r => r.day), ...diary.map(d => d.day)]);
  const quests = db.prepare('SELECT status, difficulty, steps FROM quests WHERE user_id=?').all(u.id);
  const vices = db.prepare('SELECT clean_since, best_streak FROM vices WHERE user_id=?').all(u.id);
  let nl = 0, nlBest = 0; for (let i = 60; i >= 1; i--) { const d = addDays(t, -i); if (!activeDays.has(d)) { nl = 0; continue; } if (dayXP(u, d).lost === 0) { nl++; nlBest = Math.max(nlBest, nl); } else nl = 0; }
  const L = levelInfo(totalXP(u));
  return {
    level: L.level, total_xp: L.total, prestige: u.settings.prestige, active_days: activeDays.size,
    current_streak: u.settings.streak.current, best_streak: u.settings.streak.best, shields: u.settings.streak.shields,
    combos: q('SELECT COUNT(*) n FROM combos WHERE user_id=?').n,
    habits_completed: q('SELECT COUNT(*) n FROM habit_logs WHERE user_id=?').n,
    diary_entries: diary.length, diary_best_streak: runs(diary.map(d => d.day)),
    gratitude_best_streak: runs(diary.filter(d => (J(d.gratitude) || []).some(Boolean)).map(d => d.day)),
    milestones: diary.filter(d => d.milestone).length,
    quests_completed: quests.filter(x => x.status === 'completed').length, quests_created: quests.length,
    legendary_quests: quests.filter(x => x.status === 'completed' && x.difficulty === 'legendary').length,
    quest_steps_done: sum(quests.map(x => (J(x.steps) || []).filter(s => s.done).length)),
    channelings: q('SELECT COUNT(*) n FROM channelings WHERE user_id=?').n,
    reflections: refl.length, good_best_streak: runs(refl.map(r => r.day), d => refl.find(r => r.day === d).winner === 'good'),
    good_ratio_90d: r90.length >= 90 ? r90.filter(r => r.winner === 'good').length / r90.length : 0,
    best_clean: Math.max(0, ...vices.map(v => Math.max(v.best_streak, daysSince(v.clean_since)))),
    no_loss_best_streak: nlBest, workouts: q('SELECT COUNT(*) n FROM workout_sessions WHERE user_id=?').n,
    challenges_completed: db.prepare("SELECT slug FROM challenges WHERE user_id=? AND status='completed'").all(u.id).map(r => r.slug),
    goals_achieved: q("SELECT COUNT(*) n FROM goals WHERE user_id=? AND status='achieved'").n,
    weekly_reviews: q('SELECT COUNT(*) n FROM weekly_plans WHERE user_id=? AND reviewed_at IS NOT NULL').n,
    actions_done: q("SELECT COUNT(*) n FROM goal_actions WHERE user_id=? AND status='done'").n,
    savings_goals_reached: q('SELECT COUNT(*) n FROM savings_goals WHERE user_id=? AND saved>=target AND target>0').n,
  };
}
function checkBadges(ctx) {
  const s = stats(ctx.u), have = new Set(db.prepare('SELECT badge_id FROM badges WHERE user_id=?').all(ctx.u.id).map(r => r.badge_id));
  for (const b of BADGES) if (!have.has(b.id) && b.test(s)) { db.prepare('INSERT INTO badges (user_id,badge_id,earned_at) VALUES (?,?,?)').run(ctx.u.id, b.id, Date.now()); ctx.badges.push(b); }
}
function badgeList(u) {
  const got = Object.fromEntries(db.prepare('SELECT badge_id, earned_at FROM badges WHERE user_id=?').all(u.id).map(r => [r.badge_id, r.earned_at]));
  return BADGES.map(({ test, ...b }) => ({ ...b, earned: !!got[b.id], earned_at: got[b.id] || null }));
}

module.exports = {
  RULES, LIFE_AREAS, TIERS, CHALLENGES, CHANNELING_ACTIONS, FINANCE_CATEGORIES, QUEST_CATEGORIES, ROUTINE_CATEGORIES, BADGES,
  MODULES, MODULE_PRESETS, MODULE_PARENT, isModule, modId, modOf, moduleOn, moduleList, moduleStates, setModules, applyPreset,
  defaultSettings, loadUser, saveSettings, today, ctxFor, effects,
  rawXP, totalXP, levelInfo, tierOf, dayXP, addXP, removeXPRef, hasRef, xpNeeded,
  habitFromRow, listHabits, isDue, isDone, isDoneVal, logValue, weekCount, dayStatus, isOverdue, setHabitValue,
  closeDays, closeDay, runRecurring, egoVotes, stats, checkBadges, badgeList,
};
