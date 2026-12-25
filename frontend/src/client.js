/* ===================== cliente da API ===================== */
// O app não guarda mais nada no navegador além do token: tudo vem de /api/state e cada ação é uma chamada REST.
const TOKEN_KEY = 'forja.token';
let TOKEN = (() => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } })();
const setToken = t => { TOKEN = t || ''; try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { } };

/* ---------- carregando: barra no topo para qualquer chamada e spinner no botão que a disparou ---------- */
const NET = { n: 0, t: 0, tap: null };
// guarda o último toque; quem fizer a chamada logo depois "pega" esse elemento para mostrar o spinner
document.addEventListener('click', e => { const el = e.target.closest('button, label, a.btn, a.chip, [data-a]'); NET.tap = el ? { el, at: performance.now() } : null; }, true);
document.addEventListener('change', e => { const l = e.target.type === 'file' && e.target.closest('label'); if (l) NET.tap = { el: l, at: performance.now() }; }, true);
function netClaim() {
  const t = NET.tap; NET.tap = null;
  if (!t || performance.now() - t.at > 800 || !t.el.isConnected || t.el.matches('.switch, [data-seg] button')) return null;
  t.el.classList.add('is-loading'); t.el.setAttribute('aria-busy', 'true');
  return t.el;
}
function netRelease(el) { if (el) { el.classList.remove('is-loading'); el.removeAttribute('aria-busy'); } }
function netStart() { if (++NET.n === 1) { clearTimeout(NET.t); NET.t = setTimeout(() => document.body.classList.add('net-busy'), 120); } }
function netEnd() { if (--NET.n <= 0) { NET.n = 0; clearTimeout(NET.t); document.body.classList.remove('net-busy'); } }

// opt.quiet: chamadas de fundo (lembretes, tempo dos Shorts) não mostram carregando
async function api(method, path, body, opt = {}) {
  const tap = opt.quiet ? null : netClaim();
  if (!opt.quiet) netStart();
  let r;
  try { r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-lang': LANG, ...(TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) }, body: body == null ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('Sem conexão com o servidor.'); }
  finally { if (!opt.quiet) netEnd(); netRelease(tap); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && TOKEN) { setToken(''); S = null; render(); throw new Error('Sessão expirada. Entre de novo.'); }
  if (!r.ok) { const e = new Error((j.error && j.error.message) || `Erro ${r.status}`); e.code = j.error && j.error.code; throw e; }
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
  const tap = netClaim(); netStart(); // o spinner segue até o estado novo chegar
  try {
    const r = await api(method, path, body);
    showEffects(r.effects);
    if (okMsg && !(r.effects && r.effects.xp_events.length)) toast(okMsg);
    await refresh();
    return r.data;
  } catch (e) { toast(esc(e.message), 'bad'); throw e; }
  finally { netEnd(); netRelease(tap); }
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
    user: { name: st.user.name, email: st.user.email, tz: s.timezone, city: s.city || '', accent: s.accent_color, bg: mu(s.background_url) || '', avatar: mu(s.avatar_url) || '', bgMode: s.background_preset, bgDim: s.background_dim, sounds: s.sounds_enabled, paperDiary: s.paper_diary, notif: s.notifications, prestige: st.progress.prestige, xpOffset: st.progress.xp_offset, egos: { good: s.good_ego_name, bad: s.bad_ego_name }, start: s.start_day, identity: s.identity, emotions: s.emotions },
    xp: st.xp_events.map(e => ({ id: e.id, ts: e.ts, day: e.day, amount: e.amount, reason: e.reason, pilar: PILLAR[e.pillar] || e.pillar, ref: e.ref })),
    habits: st.habits.map(h => ({ id: h.id, label: h.label, desc: h.description, freq: FREQ_UI[h.frequency], times: h.times_per_week, days: h.weekdays, every: h.every_n_days, date: h.on_date, start: h.start_day, type: h.type === 'minutes' ? 'timer' : h.type, goal: h.goal, unit: h.unit, until: h.due_time || '', archived: h.archived, created: h.created_at, goalId: h.goal_id })),
    done, combos: Object.fromEntries(st.combos.map(d => [d, true])),
    diary: Object.fromEntries(st.diary.map(d => [d.day, { text: d.text, grat: d.gratitude, lore: d.milestone, emotions: d.emotions, ts: ms(d.updated_at) }])),
    quests: st.quests.map(q => ({ id: q.id, title: q.title, detail: q.detail, diff: DIFF_UI[q.difficulty], cat: q.category, repeat: q.repeat, steps: q.steps.map(x => ({ t: x.title, done: x.done })), due: q.due_day || '', status: q.status === 'completed' ? 'done' : q.status, created: ms(q.created_at), doneAt: ms(q.completed_at) })),
    vices: st.vices.map(v => ({ id: v.id, name: v.name, since: v.clean_since_ts, best: v.best_streak_days, focus: v.focus, plan: v.plan || '', created: ms(v.created_at), relapses: v.relapses.map(r => ({ id: r.id, ts: r.ts, trigger: r.trigger, note: r.note, lesson: r.lesson, reviewed: ms(r.reviewed_at) })) })),
    blocks: st.routine_blocks.map(b => ({ id: b.id, name: b.name, start: b.start, end: b.end, cat: CAT_UI[b.category] || 'outro', days: b.weekdays, goalId: b.goal_id, actionId: b.action_id })),
    challenge: active ? { slug: active.slug, start: active.start_day, checks: active.checks } : null,
    challengesDone: st.challenges.filter(c => c.status === 'completed').map(c => c.slug),
    channel: st.channelings.map(c => ({ id: c.id, viceId: c.vice_id || null, ts: c.ts, minutes: c.breathing_minutes, before: c.urge_before, after: c.urge_after, reason: c.reason, action: c.action, note: c.note })),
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

/* ---------- entrar / criar conta / senha esquecida / links do e-mail ---------- */
// UI.auth.mode: login | register | forgot | sent (confirme o e-mail) | reset (nova senha) | busy (processando link) | info (aviso com botão Entrar)
UI.auth = UI.auth || { mode: 'login' };
const AUTH_MIN_PW = 8;
function authView() {
  const a = UI.auth, m = a.mode;
  const mail = '<div class="field"><label>Email</label><input class="input" name="email" type="email" autocomplete="email" required autofocus value="' + esc(a.email || '') + '"></div>';
  const pw = (label, auto) => '<div class="field"><label>' + label + '</label><input class="input" name="password" type="password" autocomplete="' + auto + '" minlength="' + AUTH_MIN_PW + '" required></div>';
  const back = '<p class="small muted mt16" style="text-align:center"><a href="#" data-a="authMode" data-m="login" class="acc">Voltar para entrar</a></p>';
  if (m === 'busy') return { t: a.title || 'Um instante…', sub: '', body: '<div class="muted" style="text-align:center;padding:12px 0"><span class="spin"></span></div>' };
  if (m === 'info') return { t: a.title, sub: a.text, body: '<button class="btn pri block mt16" data-a="authMode" data-m="login">Entrar</button>' };
  if (m === 'sent') return { t: 'Confirme seu e-mail', sub: 'Enviamos um link para <b>' + esc(a.email || '') + '</b>. Abra a mensagem e toque em “Confirmar e-mail” para ativar a conta. Se não achar, olhe o spam.',
    body: '<button class="btn block mt16" data-a="authResend">Reenviar e-mail</button>' + back };
  if (m === 'forgot') return { t: 'Esqueci a senha', sub: 'Digite o e-mail da conta e enviamos um link para criar uma senha nova.',
    body: '<form id="authf" class="mt24">' + mail + '<button class="btn pri block" type="submit">Enviar link</button></form>' + back };
  if (m === 'reset') return { t: 'Nova senha', sub: 'Escolha uma senha com pelo menos ' + AUTH_MIN_PW + ' caracteres.',
    body: '<form id="authf" class="mt24">' + pw('Nova senha', 'new-password') + '<button class="btn pri block" type="submit">Salvar e entrar</button></form>' };
  const reg = m === 'register';
  return { t: reg ? 'Criar conta' : 'Entrar no ' + APP, sub: reg ? 'Você vai receber um e-mail para confirmar o endereço.' : 'Use o email e a senha da sua conta.',
    body: '<form id="authf" class="mt24">' + (reg ? '<div class="field"><label>Nome</label><input class="input" name="name" autocomplete="name" placeholder="Como quer ser chamado"></div>' : '') + mail + pw('Senha', reg ? 'new-password' : 'current-password')
      + '<button class="btn pri block" type="submit">' + (reg ? 'Criar conta' : 'Entrar') + '</button></form>'
      + (reg ? '' : '<p class="small muted mt16" style="text-align:center"><a href="#" data-a="authMode" data-m="forgot" class="acc">Esqueci a senha</a></p>')
      + '<p class="small muted mt16" style="text-align:center">' + (reg ? 'Já tem conta?' : 'Primeira vez?') + ' <a href="#" data-a="authMode" data-m="' + (reg ? 'login' : 'register') + '" class="acc">' + (reg ? 'Entrar' : 'Criar conta') + '</a></p>' };
}
function authScreen() {
  const v = authView();
  return `<div style="min-height:100vh;display:grid;place-items:center;padding:20px"><div class="card hl fade-in" style="max-width:420px;width:100%;padding:30px">
    <div class="logo" style="width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(145deg,var(--accent-2),var(--accent));color:#1a0d05;margin:0 auto 16px">${ic('sigo', 30, 2.4)}</div>
    <h1 style="font-size:26px;text-align:center">${v.t}</h1>
    ${v.sub ? `<p class="muted small mt8" style="text-align:center">${v.sub}</p>` : ''}
    ${v.body}
    ${langSwitch()}
  </div></div>`;
}
// seletor de idioma (login e Perfil): os nomes das línguas ficam sempre na própria língua
const langSwitch = (cls = 'mt16') => `<div class="lang-sw ${cls}" role="radiogroup" aria-label="${EN ? 'Language' : 'Idioma'}" translate="no">${[['pt', 'Português (Brasil)'], ['en', 'English (US)']].map(([l, n]) => `<button type="button" class="chip ${LANG === l ? 'on' : ''}" role="radio" aria-checked="${LANG === l}" data-a="setLang" data-l="${l}">${n}</button>`).join('')}</div>`;
A.setLang = el => { if (el.dataset.l !== LANG) setLang(el.dataset.l); };
A.authMode = el => { const m = el && el.dataset && el.dataset.m; UI.auth = { mode: m || (UI.auth.mode === 'login' ? 'register' : 'login'), email: UI.auth.email }; render(); };
A.authResend = async () => {
  try { await api('POST', '/api/auth/resend-verification', { email: UI.auth.email }); toast('E-mail reenviado. Pode levar um minuto.'); }
  catch (err) { toast(esc(err.message), 'bad'); }
};
document.addEventListener('submit', async e => {
  if (e.target.id !== 'authf') return;
  e.preventDefault();
  const f = new FormData(e.target), body = Object.fromEntries(f.entries()), m = UI.auth.mode;
  if (body.email) UI.auth.email = body.email.trim();
  try {
    if (m === 'forgot') {
      await api('POST', '/api/auth/forgot-password', { email: body.email });
      UI.auth = { mode: 'info', email: body.email, title: 'Confira seu e-mail', text: 'Se existir uma conta com <b>' + esc(body.email) + '</b>, enviamos um link para criar uma senha nova. Ele vale por 1 hora.' };
      return render();
    }
    if (m === 'reset') {
      const r = await api('POST', '/api/auth/reset-password', { token: UI.auth.token, password: body.password });
      UI.auth = { mode: 'login' }; setToken(r.token); await refresh(); return toast('Senha alterada. Você já está dentro.');
    }
    if (m === 'register') body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const r = await api('POST', m === 'register' ? '/api/auth/register' : '/api/auth/login', body);
    if (r.verification_required) { UI.auth = { mode: 'sent', email: r.email }; return render(); }
    setToken(r.token); await refresh();
    if (typeof preludeShow === 'function') preludeShow(); // ao entrar: o prelúdio "Como o Sigo se conecta" (views15.js)
  } catch (err) {
    if (err.code === 'email_not_verified') { UI.auth = { mode: 'sent', email: body.email }; render(); return toast('Confirme seu e-mail para entrar.', 'bad'); }
    toast(esc(err.message), 'bad');
  }
});
// links que chegam por e-mail: #/confirm-email?token=…, #/reset-password?token=…, #/confirm-new-email?token=…
function authLink() {
  const m = /^#\/(confirm-email|reset-password|confirm-new-email)\?token=([\w-]+)/.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search); // tira o token da barra de endereço
  return { kind: m[1], token: m[2] };
}
async function authLinkRun(lk) {
  const fail = err => { UI.auth = { mode: 'info', title: 'Link não funcionou', text: esc(err.message) }; render(); };
  if (lk.kind === 'reset-password') { setToken(''); S = null; UI.auth = { mode: 'reset', token: lk.token }; return render(); }
  if (lk.kind === 'confirm-email') {
    setToken(''); S = null; UI.auth = { mode: 'busy', title: 'Confirmando seu e-mail…' }; render();
    try { const r = await api('POST', '/api/auth/verify-email', { token: lk.token }); UI.auth = { mode: 'login' }; setToken(r.token); await refresh(); toast('E-mail confirmado. Bem-vindo!'); }
    catch (err) { fail(err); }
    return;
  }
  try { const r = await api('POST', '/api/auth/email/confirm', { token: lk.token }); toast('E-mail alterado para ' + esc(r.data ? r.data.email : r.email)); if (TOKEN) await refresh(); else { UI.auth = { mode: 'info', title: 'E-mail alterado', text: 'Entre com o endereço novo.' }; render(); } }
  catch (err) { TOKEN ? toast(esc(err.message), 'bad') : fail(err); }
}
A.logout = () => confirmBox('Sair da conta?', 'Você vai precisar entrar de novo neste navegador.', 'Sair', async () => { try { await api('POST', '/api/auth/logout'); } catch { } setToken(''); S = null; go('dashboard'); render(); }, false);

// link do e-mail aberto com o app já aberto na mesma aba (só muda o #)
window.addEventListener('hashchange', () => { const lk = authLink(); if (lk) authLinkRun(lk); });

/* ---------- primeiro acesso ---------- */
async function finishOnboarding(O) {
  try {
    if (O.name) await api('PATCH', '/api/profile', { name: O.name });
    await act('POST', '/api/onboarding', { preset: O.preset || undefined, vices: modulePresetHas(O.preset, 'vices') ? O.vices : [], habits: O.habits.map(h => ({ label: h, frequency: FREQ_API[(SUG_HABITS.find(x => x[0] === h) || [])[1]] || 'daily' })) }, `Tudo pronto. Bora!`);
    UI.ob = null; go('dashboard');
  } catch { }
}

/* ---------- início ---------- */
async function boot() {
  if (EN) for (const k in TIPS) TIPS[k] = TIPS[k].map(x => t(x)); // dicas com HTML: traduzidas inteiras (i18n.js)
  applyThemeSafe();
  const lk = authLink();
  if (lk && lk.kind !== 'confirm-new-email') { await authLinkRun(lk); return; }
  if (!TOKEN) { render(); if (lk) authLinkRun(lk); return; }
  try { await refresh(); } catch (e) { render(); }
  if (lk) authLinkRun(lk);
  setInterval(() => { if (TOKEN && S && !$('#overlay') && document.visibilityState === 'visible') refresh().catch(() => { }); }, 5 * 60 * 1000);
}
function applyThemeSafe() { if (S) applyTheme(); }
boot();
