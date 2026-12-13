/* ===================== cliente da API ===================== */
// O app não guarda mais nada no navegador além do token: tudo vem de /api/state e cada ação é uma chamada REST.
const TOKEN_KEY = 'forja.token';
let TOKEN = (() => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } })();
const setToken = t => { TOKEN = t || ''; try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { } };

async function api(method, path, body) {
  const r = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && TOKEN) { setToken(''); S = null; render(); throw new Error('Sessão expirada. Entre de novo.'); }
  if (!r.ok) throw new Error((j.error && j.error.message) || `Erro ${r.status}`);
  return j;
}
function showEffects(fx) {
  if (!fx) return;
  fx.xp_events.forEach((e, i) => setTimeout(() => toast(`<b class="${e.amount > 0 ? 'plus' : 'minus'}">${e.amount > 0 ? '+' : ''}${e.amount} XP</b> ${esc(e.reason)}`), i * 250));
  if (fx.xp_events.length) sound(fx.xp_delta >= 0 ? 'gain' : 'lose');
  if (fx.level_up) setTimeout(() => { sound('levelup'); toast(`<b class="plus">Nível ${fx.level_up.to}!</b> Você subiu de nível.`); }, 500);
  fx.new_badges.forEach((b, i) => setTimeout(() => { sound('badge'); toast(`${ic('trophy', 18)} <span>Medalha nova: <b>${esc(b.name)}</b></span>`); }, 900 + i * 500));
}
// faz a chamada, mostra os efeitos (XP, medalhas, nível) e recarrega o estado
async function act(method, path, body, okMsg) {
  try {
    const r = await api(method, path, body);
    showEffects(r.effects);
    if (okMsg && !(r.effects && r.effects.xp_events.length)) toast(okMsg);
    await refresh();
    return r.data;
  } catch (e) { toast(esc(e.message), 'bad'); throw e; }
}
async function refresh() { S = toS(await api('GET', '/api/state')); applyTheme(); render(); }

/* ---------- formato da API → formato que as telas usam ---------- */
const PILLAR = { basics: 'basico', mind: 'mente', quests: 'quests', channeling: 'canal', egos: 'egos', workout: 'treino', challenge: 'desafio', goals: 'metas', system: 'sistema' };
const FREQ_UI = { daily: 'daily', times_per_week: 'xweek', weekdays: 'days', every_n_days: 'every', once: 'once', on_date: 'date' };
const FREQ_API = Object.fromEntries(Object.entries(FREQ_UI).map(([a, b]) => [b, a]));
const TYPE_API = { check: 'check', number: 'number', timer: 'minutes' };
const DIFF_UI = { easy: 'facil', normal: 'normal', hard: 'dificil', legendary: 'lendario' };
const DIFF_API = Object.fromEntries(Object.entries(DIFF_UI).map(([a, b]) => [b, a]));
const CAT_UI = { work: 'trabalho', exercise: 'exercicio', study: 'estudo', leisure: 'lazer', routine: 'rotina', other: 'outro' };
const CAT_API = Object.fromEntries(Object.entries(CAT_UI).map(([a, b]) => [b, a]));
const ms = v => v == null ? null : typeof v === 'number' ? v : Date.parse(v);

function toS(st) {
  const s = st.settings, done = {};
  st.habit_logs.forEach(l => { (done[l.day] = done[l.day] || {})[l.habit_id] = l.value; });
  CHALLENGES.length = 0; st.catalog.challenges.forEach(c => CHALLENGES.push({ ...c, desc: c.description }));
  const active = st.challenges.find(c => c.status === 'active');
  return {
    onboarded: s.onboarded, apiUser: st.user, today: st.today,
    user: { name: st.user.name, email: st.user.email, tz: s.timezone, city: s.city || '', accent: s.accent_color, bg: s.background_url || '', avatar: s.avatar_url || '', bgMode: s.background_preset, bgDim: s.background_dim, sounds: s.sounds_enabled, paperDiary: s.paper_diary, notif: s.notifications, prestige: st.progress.prestige, xpOffset: st.progress.xp_offset, egos: { good: s.good_ego_name, bad: s.bad_ego_name }, start: s.start_day, identity: s.identity, emotions: s.emotions },
    xp: st.xp_events.map(e => ({ id: e.id, ts: e.ts, day: e.day, amount: e.amount, reason: e.reason, pilar: PILLAR[e.pillar] || e.pillar, ref: e.ref })),
    habits: st.habits.map(h => ({ id: h.id, label: h.label, desc: h.description, freq: FREQ_UI[h.frequency], times: h.times_per_week, days: h.weekdays, every: h.every_n_days, date: h.on_date, start: h.start_day, type: h.type === 'minutes' ? 'timer' : h.type, goal: h.goal, unit: h.unit, until: h.due_time || '', archived: h.archived, created: h.created_at, goalId: h.goal_id })),
    done, combos: Object.fromEntries(st.combos.map(d => [d, true])),
    diary: Object.fromEntries(st.diary.map(d => [d.day, { text: d.text, grat: d.gratitude, lore: d.milestone, emotions: d.emotions, ts: ms(d.updated_at) }])),
    quests: st.quests.map(q => ({ id: q.id, title: q.title, detail: q.detail, diff: DIFF_UI[q.difficulty], cat: q.category, repeat: q.repeat, steps: q.steps.map(x => ({ t: x.title, done: x.done })), due: q.due_day || '', status: q.status === 'completed' ? 'done' : q.status, created: ms(q.created_at), doneAt: ms(q.completed_at) })),
    vices: st.vices.map(v => ({ id: v.id, name: v.name, since: v.clean_since_ts, best: v.best_streak_days, focus: v.focus, created: ms(v.created_at), relapses: v.relapses.map(r => ({ id: r.id, ts: r.ts, trigger: r.trigger, note: r.note, lesson: r.lesson, reviewed: ms(r.reviewed_at) })) })),
    blocks: st.routine_blocks.map(b => ({ id: b.id, name: b.name, start: b.start, end: b.end, cat: CAT_UI[b.category] || 'outro', days: b.weekdays, goalId: b.goal_id, actionId: b.action_id })),
    challenge: active ? { slug: active.slug, start: active.start_day, checks: active.checks } : null,
    challengesDone: st.challenges.filter(c => c.status === 'completed').map(c => c.slug),
    channel: st.channelings.map(c => ({ id: c.id, ts: c.ts, minutes: c.breathing_minutes, before: c.urge_before, after: c.urge_after, reason: c.reason, action: c.action, note: c.note })),
    workouts: {
      sheets: st.workout_plans.map(p => ({ id: p.id, name: p.name, goal: p.goal, dur: p.duration_minutes || '', rest: p.rest_seconds, ex: p.exercises.map(e => ({ name: e.name, kind: e.kind === 'cardio' ? 'cardio' : 'peso', sets: e.sets, reps: e.reps, kg: e.weight_kg, rir: e.rir })) })),
      sessions: st.workout_sessions.map(x => ({ id: x.id, sheetId: x.plan_id, name: x.name, ts: x.ts, day: x.day, dur: x.duration_minutes, sets: x.sets.map(z => ({ ex: z.exercise, kg: z.weight_kg, reps: z.reps, done: z.done })), volume: x.volume_kg })),
    },
    fin: {
      entries: st.finance.entries.map(e => ({ id: e.id, type: e.type === 'income' ? 'in' : 'out', amount: e.amount, cat: e.category, desc: e.description, date: e.day, recurId: e.recurring_id })),
      recurring: st.finance.recurring.map(r => ({ id: r.id, type: r.type === 'income' ? 'in' : 'out', amount: r.amount, cat: r.category, desc: r.description, every: r.every, start: r.start_day, last: r.last_day })),
      boxes: st.finance.savings_goals.map(b => ({ id: b.id, name: b.name, goal: b.target, saved: b.saved })),
    },
    egos: { refl: Object.fromEntries(st.ego_reflections.map(r => [r.day, r.winner])), sheets: { good: s.good_ego_profile, bad: s.bad_ego_profile } },
    streak: { cur: st.progress.streak.current, best: st.progress.streak.best, shields: st.progress.streak.shields },
    badgeList: st.badges, tipsSeen: s.tips_seen || {}, lastClose: s.last_closed_day,
    music: s.music, shortsCfg: s.shorts, modules: s.modules || {}, reminders: st.reminders || [], moduleCatalog: st.catalog.modules || [], modulePresets: st.catalog.module_presets || {},
    goals: st.goals, weeks: st.weekly_plans, vision: st.vision_items, lifeAreas: st.catalog.life_areas,
  };
}
// o servidor é quem aplica regras; estes viram no-ops no cliente
function save() { } function load() { return null; } function commit() { render(); } function checkBadges() { } function closeDays() { } function runRecurring() { }

/* ---------- emoções (diário) ---------- */
function emotionPicker(sel) {
  const g = (S.user.emotions || {}), lab = { cultivate: 'Quero cultivar', observe: 'Observar', reduce: 'Reduzir' }, col = { cultivate: 'var(--good)', observe: 'var(--warn)', reduce: 'var(--bad)' };
  return Object.keys(lab).map(k => `<div class="mt8"><div class="tiny" style="color:${col[k]};font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px">${lab[k]}</div><div class="row wrap" style="gap:6px">${(g[k] || []).map(e => `<button type="button" class="chip emo ${sel.includes(e) ? 'on' : ''}" data-emo="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>`).join('');
}

/* ---------- entrar / criar conta ---------- */
UI.auth = UI.auth || { mode: 'login' };
function authScreen() {
  const reg = UI.auth.mode === 'register';
  return `<div style="min-height:100vh;display:grid;place-items:center;padding:20px"><div class="card hl fade-in" style="max-width:420px;width:100%;padding:30px">
    <div class="logo" style="width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(145deg,var(--accent-2),var(--accent));color:#1a0d05;margin:0 auto 16px">${ic('flame', 28)}</div>
    <h1 style="font-size:26px;text-align:center">${reg ? 'Criar conta' : 'Entrar na ' + APP}</h1>
    <p class="muted small mt8" style="text-align:center">${reg ? 'Seus dados ficam no banco SQLite deste servidor.' : 'Use o email e a senha da sua conta.'}</p>
    <form id="authf" class="mt24">
      ${reg ? '<div class="field"><label>Nome</label><input class="input" name="name" autocomplete="name" placeholder="Como quer ser chamado"></div>' : ''}
      <div class="field"><label>Email</label><input class="input" name="email" type="email" autocomplete="email" required autofocus></div>
      <div class="field"><label>Senha</label><input class="input" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required></div>
      <button class="btn pri block" type="submit">${reg ? 'Criar conta' : 'Entrar'}</button>
    </form>
    <p class="small muted mt16" style="text-align:center">${reg ? 'Já tem conta?' : 'Primeira vez?'} <a href="#" data-a="authMode" class="acc">${reg ? 'Entrar' : 'Criar conta'}</a></p>
  </div></div>`;
}
A.authMode = () => { UI.auth.mode = UI.auth.mode === 'login' ? 'register' : 'login'; render(); };
document.addEventListener('submit', async e => {
  if (e.target.id !== 'authf') return;
  e.preventDefault();
  const f = new FormData(e.target), body = Object.fromEntries(f.entries());
  if (UI.auth.mode === 'register') body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try { const r = await api('POST', UI.auth.mode === 'register' ? '/api/auth/register' : '/api/auth/login', body); setToken(r.token); await refresh(); }
  catch (err) { toast(esc(err.message), 'bad'); }
});
A.logout = () => confirmBox('Sair da conta?', 'Você vai precisar entrar de novo neste navegador.', 'Sair', async () => { try { await api('POST', '/api/auth/logout'); } catch { } setToken(''); S = null; go('inicio'); render(); }, false);

/* ---------- primeiro acesso ---------- */
async function finishOnboarding(O) {
  try {
    if (O.name) await api('PATCH', '/api/profile', { name: O.name });
    await act('POST', '/api/onboarding', { preset: O.preset || undefined, vices: modulePresetHas(O.preset, 'vicios') ? O.vices : [], habits: O.habits.map(h => ({ label: h, frequency: FREQ_API[(SUG_HABITS.find(x => x[0] === h) || [])[1]] || 'daily' })) }, `Tudo pronto. Bora!`);
    UI.ob = null; go('inicio');
  } catch { }
}

/* ---------- início ---------- */
async function boot() {
  applyThemeSafe();
  if (!TOKEN) { render(); return; }
  try { await refresh(); } catch (e) { render(); }
  setInterval(() => { if (TOKEN && S && !$('#overlay') && document.visibilityState === 'visible') refresh().catch(() => { }); }, 5 * 60 * 1000);
}
function applyThemeSafe() { if (S) applyTheme(); }
boot();
