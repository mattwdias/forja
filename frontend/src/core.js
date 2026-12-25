/* ===================== FORJA · núcleo ===================== */
'use strict';
const APP = 'Sigo';
const KEY = 'forja.v1';
// prefixo do endereço do app: '' no computador e no CDN; '/prod' quando o site vem direto do API Gateway
const BASE = location.pathname.replace(/\/[^/]*$/, '');
// endereço que a API devolve (/media/…) com o prefixo do app; links de fora (https://…) ficam como estão
const mu = u => typeof u === 'string' && /^\/(?!\/)/.test(u) ? BASE + u : u;

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((s, v) => s + v, 0);
// moeda: real em português, dólar em inglês (só a exibição; os valores guardados são números)
const CURRENCY = EN ? 'USD' : 'BRL';
const brl = v => (v || 0).toLocaleString(LOCALE, { style: 'currency', currency: CURRENCY });
// valor digitado → número: o último separador é o decimal; com um só tipo, vale o costume da língua (12.50 em inglês, 12,50 em português)
function parseMoney(s) {
  s = String(s || '').replace(/[^\d.,-]/g, '');
  const d = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (s.includes('.') && s.includes(',')) return parseFloat(s.slice(0, d).replace(/[.,]/g, '') + '.' + s.slice(d + 1));
  const sep = s.includes(',') ? ',' : s.includes('.') ? '.' : '';
  if (!sep) return parseFloat(s);
  const parts = s.split(sep), decimal = EN ? sep === '.' : sep === ',';
  if (decimal || (parts.length === 2 && parts[1].length !== 3)) return parseFloat(parts.slice(0, -1).join('') + '.' + parts[parts.length - 1]);
  return parseFloat(parts.join(''));
}
const pad = n => String(n).padStart(2, '0');

/* ---------- datas no fuso do usuário ---------- */
function tz() { return (S && S.user && S.user.tz) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'; }
function dayKey(d = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
  catch { return d.toISOString().slice(0, 10); }
}
function nowHM(d = new Date()) {
  try { return new Intl.DateTimeFormat(LOCALE, { timeZone: tz(), hour: '2-digit', minute: '2-digit', hour12: false }).format(d); }
  catch { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
}
const today = () => dayKey();
function parseDay(k) { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); }
function addDays(k, n) { const d = parseDay(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 864e5); }
function weekday(k) { return parseDay(k).getUTCDay(); } // 0=dom
function weekStart(k) { const wd = weekday(k); return addDays(k, -((wd + 6) % 7)); } // segunda
const DOW = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const DOW_S = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MES = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function fmtDay(k, opt = { weekday: 'long', day: 'numeric', month: 'long' }) { return parseDay(k).toLocaleDateString(LOCALE, { ...opt, timeZone: 'UTC' }); }
function fmtShort(k) { return parseDay(k).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function tsDay(ts) { return dayKey(new Date(ts)); }
function tsHM(ts) { return nowHM(new Date(ts)); }
function daysSinceTs(ts) { return Math.max(0, Math.floor((Date.now() - ts) / 864e5)); }

/* ---------- ícones (traço, 24x24) ---------- */
const P = {
  next: 'M6 5l9 7-9 7V5zM18 5v14', prev: 'M18 5l-9 7 9 7V5zM6 5v14',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  check: 'M20 6 9 17l-5-5',
  checksq: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
  sword: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  noentry: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  sigo: 'M7.0 18.48H14.03A2.97 2.97 0 0 0 14.03 12.54H10.24A2.97 2.97 0 0 1 10.24 6.6H16.45M14.84 4.57L17.0 6.6L14.84 8.62M5.9 18.48a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0', // a marca do app: ponto (ver) -> caminho em S -> seta (ir)
  flame: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.5 1 1.5 1.8 2.5 1.8z',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9z',
  rocket: 'M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5',
  dumbbell: 'M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11',
  wallet: 'M20 12V8H6a2 2 0 0 1 0-4h12v4M4 6v12a2 2 0 0 0 2 2h14v-4M18 12a2 2 0 0 0 0 4h4v-4z',
  calendar: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  mask: 'M2 9c3-2 7-2 10 0 3-2 7-2 10 0-1 6-4 9-7 9-1.5 0-2.3-1-3-2-.7 1-1.5 2-3 2-3 0-6-3-7-9zM7 11h2M15 11h2',
  plus: 'M12 5v14M5 12h14',
  x: 'M18 6 6 18M6 6l12 12',
  chev: 'M9 18l6-6-6-6',
  chevl: 'M15 18l-6-6 6-6',
  chevd: 'M6 9l6 6 6-6',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  play: 'M6 4l14 8-14 8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  volume: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  image: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z',
  wind: 'M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  history: 'M3 3v5h5M3.05 13A9 9 0 1 0 6 5.3L3 8M12 7v5l4 2',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  film: 'M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM10 9l5 3-5 3z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zM15.5 7.5l3 3L22 7l-3-3',
  piggy: 'M19 9c-.5-1.5-2-3-5-3H9C6 6 4 8 4 11c0 2 1 3.4 2 4.2V19h3v-2h5v2h3v-3.5c1-.6 1.6-1.4 2-2.5h2v-4zM16 10h.01M2 9.5c0 .8.7 1.5 1.5 1.5',
};
const ic = (n, s = 20, w = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n] || ''}"/></svg>`;

/* ---------- regras do jogo ---------- */
const RULES = {
  habit: 5, combo: 10, diary: 10, channelFirst: 20, reflection: 10, relapseReview: 10, workout: 15, challengeDay: 10, challengeDone: 60,
  quest: { facil: 10, normal: 20, dificil: 40, lendario: 100 },
  relapse: -20, incomplete: -15, streakLost: -20, noDiary: -5, questAbandon: -10,
  dailyLossCap: 40, shieldEvery: 7, shieldMax: 2,
};
const QUEST_DIFF = [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil'], ['lendario', 'Lendário']];
const QUEST_CATS = [['social', 'Social'], ['coragem', 'Coragem'], ['corpo', 'Corpo'], ['mente', 'Mente'], ['aventura', 'Aventura'], ['gentileza', 'Gentileza'], ['responsa', 'Responsa'], ['evento', 'Evento']]; // engine.QUEST_CATEGORIES
const TIERS = [[1, 'Bronze', '#c48a5a'], [10, 'Prata', '#c9ced6'], [20, 'Ouro', '#f2c14e'], [30, 'Platina', '#9be7ff']];
const PRESTIGE_LEVEL = 30, PRESTIGE_MAX = 3;
const xpNeed = L => 50 + (L - 1) * 25; // XP para ir do nível L ao L+1

/* ---------- estado ---------- */
let S = null;
function blank() {
  return {
    v: 1, created: Date.now(), onboarded: false,
    user: { name: '', tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo', accent: '#ffffff', bg: '', avatar: '', sounds: true, paperDiary: false, notif: true, prestige: 0, xpOffset: 0, egos: { good: 'Titã', bad: 'Sombra' }, start: today() },
    xp: [], habits: [], done: {}, diary: {}, quests: [], vices: [], blocks: [],
    challenge: null, challengesDone: [], channel: [],
    workouts: { sheets: [], sessions: [] },
    fin: { entries: [], recurring: [], boxes: [] },
    egos: { refl: {}, sheets: { good: '', bad: '' } },
    streak: { cur: 0, best: 0, shields: 0, shieldLog: [] },
    combos: {}, badges: {}, tipsSeen: {}, lastClose: today(),
  };
}
function load() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch { return null; } }
let saveT = 0;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('Não deu para salvar: o armazenamento do navegador está cheio. Tente remover a foto de fundo.', 'bad'); }
  }, 120);
}

/* ---------- XP ---------- */
function rawXP() { return sum(S.xp.map(e => e.amount)); }
function totalXP() { return Math.max(0, rawXP() - (S.user.xpOffset || 0)); }
function levelInfo(t = totalXP()) {
  let L = 1, rest = t;
  while (rest >= xpNeed(L)) { rest -= xpNeed(L); L++; }
  return { level: L, cur: rest, need: xpNeed(L), pct: Math.round(rest / xpNeed(L) * 100), total: t };
}
function tierOf(L) { let t = TIERS[0]; for (const x of TIERS) if (L >= x[0]) t = x; return t; }
function dayXP(k) {
  const ev = S.xp.filter(e => e.day === k);
  const gained = sum(ev.filter(e => e.amount > 0).map(e => e.amount));
  const lost = -sum(ev.filter(e => e.amount < 0).map(e => e.amount));
  return { gained, lost, net: gained - lost, events: ev };
}
/* adiciona um evento de XP. Perdas respeitam o teto diário. */
function addXP(amount, reason, pilar, opt = {}) {
  const day = opt.day || today();
  if (amount < 0) {
    const lost = dayXP(day).lost;
    const room = RULES.dailyLossCap - lost;
    if (room <= 0) return null;
    amount = -Math.min(-amount, room);
  }
  const before = levelInfo().level;
  const e = { id: uid(), ts: opt.ts || Date.now(), day, amount, reason, pilar, ref: opt.ref || null };
  S.xp.push(e);
  if (!opt.silent) {
    const after = levelInfo().level;
    toast(`<b class="${amount > 0 ? 'plus' : 'minus'}">${amount > 0 ? '+' : ''}${amount} XP</b> ${esc(reason)}`);
    if (after > before) { sound('levelup'); setTimeout(() => toast(`<b class="plus">Nível ${after}!</b> Você subiu de nível.`), 400); }
    else sound(amount > 0 ? 'gain' : 'lose');
  }
  return e;
}
function removeXPRef(ref) {
  const i = S.xp.findIndex(e => e.ref === ref);
  if (i >= 0) S.xp.splice(i, 1);
}

/* ---------- hábitos ---------- */
const FREQ = [['daily', 'Todo dia'], ['xweek', 'X por semana'], ['days', 'Dias fixos'], ['every', 'A cada N dias'], ['once', 'Só hoje'], ['date', 'Em uma data']];
function isDue(h, k) {
  if (h.archived) return false;
  if (diffDays(h.start || tsDay(h.created), k) < 0) return false;
  switch (h.freq) {
    case 'daily': return true;
    case 'days': return (h.days || []).includes(weekday(k));
    case 'every': return diffDays(h.start || tsDay(h.created), k) % (h.every || 1) === 0;
    case 'once': return (h.start || tsDay(h.created)) === k;
    case 'date': return h.date === k;
    default: return false; // xweek não "vence" num dia específico
  }
}
function doneVal(h, k) { return (S.done[k] || {})[h.id]; }
function isDone(h, k) {
  const v = doneVal(h, k);
  if (h.type === 'number' || h.type === 'timer') return typeof v === 'number' && v >= (h.goal || 1);
  return !!v;
}
function weekCount(h, k) {
  const ws = weekStart(k); let n = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (diffDays(d, k) >= 0 && isDone(h, d)) n++; }
  return n;
}
function dayStatus(k) {
  const due = S.habits.filter(h => isDue(h, k));
  const done = due.filter(h => isDone(h, k));
  return { due, done, total: due.length, n: done.length, complete: due.length > 0 && done.length === due.length, rest: due.length === 0 };
}
function overdue(h, k = today()) { return h.until && isDue(h, k) && !isDone(h, k) && nowHM() > h.until; }

function setHabit(h, val) {
  const k = today();
  S.done[k] = S.done[k] || {};
  const was = isDone(h, k);
  if (val === null || val === false || val === 0) delete S.done[k][h.id]; else S.done[k][h.id] = val;
  const now = isDone(h, k);
  const ref = 'h:' + h.id + ':' + k;
  if (!was && now) { addXP(RULES.habit, h.label, 'basico', { ref }); }
  if (was && !now) { removeXPRef(ref); toast(`<b class="minus">−${RULES.habit} XP</b> desmarcou ${esc(h.label)}`); }
  // combo
  const st = dayStatus(k);
  if (st.complete && !S.combos[k]) { S.combos[k] = true; sound('complete'); addXP(RULES.combo, 'Combo do dia: checklist completo', 'basico', { ref: 'combo:' + k }); }
  if (!st.complete && S.combos[k]) { delete S.combos[k]; removeXPRef('combo:' + k); }
  commit();
}

/* ---------- fechamento de dias (penalidades + sequência) ---------- */
function closeDays() {
  const t = today();
  let k = addDays(S.lastClose, 1);
  let changed = false;
  while (diffDays(k, t) > 0) { closeDay(k); S.lastClose = k; k = addDays(k, 1); changed = true; }
  if (changed) commit(true);
}
function closeDay(k) {
  const st = dayStatus(k);
  const o = { day: k, ts: parseDay(k).getTime() + 22 * 3600e3, silent: true };
  if (!st.rest) {
    if (st.complete) {
      S.streak.cur++; S.streak.best = Math.max(S.streak.best, S.streak.cur);
      if (S.streak.cur % RULES.shieldEvery === 0 && S.streak.shields < RULES.shieldMax) { S.streak.shields++; S.streak.shieldLog.push({ day: k, type: 'ganho' }); }
    } else {
      addXP(RULES.incomplete, 'Checklist incompleto', 'basico', o);
      if (S.streak.shields > 0) { S.streak.shields--; S.streak.shieldLog.push({ day: k, type: 'usado' }); }
      else if (S.streak.cur > 0) { addXP(RULES.streakLost, 'Sequência zerada', 'basico', o); S.streak.cur = 0; }
    }
  }
  if (!S.user.paperDiary && !S.diary[k] && diffDays(S.user.start, k) >= 0) addXP(RULES.noDiary, 'Diário não escrito', 'mente', o);
}

/* ---------- votos dos egos ---------- */
function egoVotes(k = today()) {
  const v = [];
  S.xp.filter(e => e.day === k && e.amount > 0 && ['basico', 'mente', 'quests', 'canal', 'treino', 'desafio'].includes(e.pilar) && !/Combo/.test(e.reason))
    .forEach(e => v.push({ side: 'good', ts: e.ts, what: e.reason }));
  S.vices.forEach(x => x.relapses.filter(r => tsDay(r.ts) === k).forEach(r => v.push({ side: 'bad', ts: r.ts, what: 'Recaída: ' + x.name })));
  if (k === today()) S.habits.filter(h => overdue(h, k)).forEach(h => v.push({ side: 'bad', ts: Date.now(), what: 'Passou do horário: ' + h.label }));
  v.sort((a, b) => a.ts - b.ts);
  return { list: v, good: v.filter(x => x.side === 'good').length, bad: v.filter(x => x.side === 'bad').length };
}

/* ---------- estatísticas e medalhas ---------- */
function stats() {
  const days = new Set(S.xp.map(e => e.day));
  Object.keys(S.diary).forEach(d => days.add(d));
  const diaryDays = Object.keys(S.diary).sort();
  let diaryRun = 0, best = 0, prev = null;
  diaryDays.forEach(d => { diaryRun = prev && diffDays(prev, d) === 1 ? diaryRun + 1 : 1; best = Math.max(best, diaryRun); prev = d; });
  let gratRun = 0, gBest = 0; prev = null;
  diaryDays.filter(d => (S.diary[d].grat || []).some(Boolean)).forEach(d => { gratRun = prev && diffDays(prev, d) === 1 ? gratRun + 1 : 1; gBest = Math.max(gBest, gratRun); prev = d; });
  const refl = Object.entries(S.egos.refl).sort();
  let goodRun = 0, goodBest = 0; prev = null;
  refl.forEach(([d, s]) => { if (s === 'good') { goodRun = prev && diffDays(prev, d) === 1 ? goodRun + 1 : 1; goodBest = Math.max(goodBest, goodRun); prev = d; } else { goodRun = 0; prev = null; } });
  const last90 = refl.filter(([d]) => diffDays(d, today()) < 90);
  const goodPct90 = last90.length >= 90 ? last90.filter(r => r[1] === 'good').length / last90.length : 0;
  const bestClean = Math.max(0, ...S.vices.map(v => Math.max(v.best || 0, daysSinceTs(v.since))));
  let noLossRun = 0, nlBest = 0;
  for (let i = 1; i <= 60; i++) { const d = addDays(today(), -i); if (!days.has(d)) { noLossRun = 0; continue; } if (dayXP(d).lost === 0) { noLossRun++; nlBest = Math.max(nlBest, noLossRun); } else noLossRun = 0; }
  const allHabitsDays = Object.keys(S.combos).length;
  return {
    activeDays: days.size, diaryCount: diaryDays.length, diaryBest: best, gratBest: gBest,
    lore: sum(diaryDays.map(d => S.diary[d].lore ? 1 : 0)),
    questsDone: S.quests.filter(q => q.status === 'done').length,
    legend: S.quests.filter(q => q.status === 'done' && q.diff === 'lendario').length,
    questsCreated: S.quests.length,
    stepsDone: sum(S.quests.map(q => (q.steps || []).filter(s => s.done).length)),
    channels: S.channel.length, reflections: refl.length, goodBest, goodPct90,
    bestClean, level: levelInfo().level, prestige: S.user.prestige, noLossBest: nlBest,
    streakBest: S.streak.best, combos: allHabitsDays, workouts: S.workouts.sessions.length,
    challengesDone: S.challengesDone, finEntries: S.fin.entries.length, boxesDone: S.fin.boxes.filter(b => b.saved >= b.goal && b.goal > 0).length,
  };
}
const BADGES = [
  // Base
  ['b1', 'Primeiro Fogo', 'Completou o checklist do dia pela primeira vez', 'Base', 'comum', s => s.combos >= 1],
  ['b2', 'Sete Brasas', '7 dias seguidos de checklist completo', 'Base', 'comum', s => s.streakBest >= 7],
  ['b3', 'Forjado em Ferro', '30 dias seguidos de checklist completo', 'Base', 'raro', s => s.streakBest >= 30],
  ['b4', 'Aço Temperado', '100 dias seguidos de checklist completo', 'Base', 'epico', s => s.streakBest >= 100],
  ['b5', 'Uma Semana Livre', '7 dias limpo de um vício', 'Base', 'comum', s => s.bestClean >= 7],
  ['b6', 'Um Mês Livre', '30 dias limpo de um vício', 'Base', 'raro', s => s.bestClean >= 30],
  ['b7', 'Cem Dias Livre', '100 dias limpo de um vício', 'Base', 'lendario', s => s.bestClean >= 100],
  ['b8', 'Combo Sete', '7 dias com combo completo', 'Base', 'raro', s => s.combos >= 7],
  // Mente
  ['m1', 'Primeira Linha', 'Escreveu no diário pela primeira vez', 'Mente', 'comum', s => s.diaryCount >= 1],
  ['m2', 'Pena Constante', '30 dias seguidos escrevendo', 'Mente', 'raro', s => s.diaryBest >= 30],
  ['m3', 'Cronista', 'Registrou 10 marcos de vida', 'Mente', 'comum', s => s.lore >= 10],
  ['m4', 'Lenda Escrita', 'Registrou 50 marcos de vida', 'Mente', 'epico', s => s.lore >= 50],
  ['m5', 'Grato x30', '30 dias seguidos com gratidão', 'Mente', 'raro', s => s.gratBest >= 30],
  ['m6', 'Cem Páginas', '100 entradas no diário', 'Mente', 'epico', s => s.diaryCount >= 100],
  // Missões
  ['q1', 'Primeira Missão', 'Concluiu a primeira quest', 'Missões', 'comum', s => s.questsDone >= 1],
  ['q2', 'Explorador', '10 quests concluídas', 'Missões', 'raro', s => s.questsDone >= 10],
  ['q3', 'Lenda da Ação', '50 quests concluídas', 'Missões', 'epico', s => s.questsDone >= 50],
  ['q4', 'Primeiro Plano', 'Criou a primeira quest', 'Missões', 'comum', s => s.questsCreated >= 1],
  ['q5', 'Dez Passos', 'Completou 10 passos de quests', 'Missões', 'comum', s => s.stepsDone >= 10],
  ['q6', 'Impulso Domado', 'Fez a primeira canalização', 'Missões', 'comum', s => s.channels >= 1],
  ['q7', 'Alquimista', '30 canalizações', 'Missões', 'raro', s => s.channels >= 30],
  ['q8', 'Lendário', 'Concluiu uma quest lendária', 'Missões', 'lendario', s => s.legend >= 1],
  // Desafios
  ['d1', 'Monge', 'Concluiu o Modo Monge', 'Desafios', 'epico', s => s.challengesDone.includes('monge')],
  ['d2', 'Silêncio Digital', 'Concluiu o Jejum de Telas', 'Desafios', 'raro', s => s.challengesDone.includes('telas')],
  ['d3', 'Corpo em Obra', 'Concluiu o Mês de Treino', 'Desafios', 'epico', s => s.challengesDone.includes('treino')],
  ['d4', 'Caixa Arrumado', 'Concluiu a Faxina Financeira', 'Desafios', 'epico', s => s.challengesDone.includes('financas')],
  // Egos
  ['e1', 'Espelho', 'Fez a primeira reflexão', 'Egos', 'comum', s => s.reflections >= 1],
  ['e2', 'Semana do Titã', '7 dias seguidos com o lado forte no comando', 'Egos', 'raro', s => s.goodBest >= 7],
  ['e3', 'Mês do Titã', '30 dias seguidos com o lado forte no comando', 'Egos', 'epico', s => s.goodBest >= 30],
  ['e4', 'Consciência', '30 reflexões registradas', 'Egos', 'raro', s => s.reflections >= 30],
  ['e5', 'Nova Identidade', '90 dias com mais de 70% de vitórias do lado forte', 'Egos', 'lendario', s => s.goodPct90 >= .7],
  // Sistema
  ['s1', 'Nível 5', 'Alcançou o nível 5', 'Sistema', 'comum', s => s.level >= 5 || s.prestige > 0],
  ['s2', 'Nível 10', 'Alcançou o nível 10', 'Sistema', 'raro', s => s.level >= 10 || s.prestige > 0],
  ['s3', 'Nível 20', 'Alcançou o nível 20', 'Sistema', 'epico', s => s.level >= 20 || s.prestige > 0],
  ['s4', 'Ascensão I', 'Fez o primeiro prestígio', 'Sistema', 'epico', s => s.prestige >= 1],
  ['s5', 'Ascensão III', 'Chegou ao terceiro prestígio', 'Sistema', 'lendario', s => s.prestige >= 3],
  ['s6', 'Sem Perdas x7', '7 dias ativos seguidos sem perder XP', 'Sistema', 'comum', s => s.noLossBest >= 7],
  ['s7', 'Um Mês Aqui', '30 dias usando o app', 'Sistema', 'raro', s => s.activeDays >= 30],
  ['s8', 'Atleta', '20 treinos registrados', 'Sistema', 'raro', s => s.workouts >= 20],
  ['s9', 'Meta Batida', 'Completou uma caixinha de poupança', 'Sistema', 'raro', s => s.boxesDone >= 1],
];
const BADGE_CATS = ['Base', 'Mente', 'Missões', 'Desafios', 'Egos', 'Sistema'];
function checkBadges(silent) {
  const s = stats(); const fresh = [];
  BADGES.forEach(b => { if (!S.badges[b[0]] && b[5](s)) { S.badges[b[0]] = Date.now(); fresh.push(b); } });
  if (!silent) fresh.forEach((b, i) => setTimeout(() => { sound('badge'); toast(`${ic('trophy', 18)} <span>Medalha nova: <b>${esc(b[1])}</b></span>`); }, 600 + i * 500));
}

/* ---------- desafios ---------- */
const CHALLENGES = [
  { slug: 'monge', name: 'Modo Monge', days: 30, desc: 'Foco total: manhãs sem tela, corpo e mente em dia.', rules: ['Nada de redes sociais até o meio-dia', 'Sem conteúdo adulto', 'Treino ou caminhada', '20 páginas de leitura', 'Dormir antes da meia-noite'] },
  { slug: 'telas', name: 'Jejum de Telas', days: 14, desc: 'Recupere a atenção cortando o excesso de estímulo.', rules: ['Sem redes e jogos depois das 20h', 'Celular fora do quarto', '30 min de caminhada', 'Escrever no diário'] },
  { slug: 'treino', name: 'Mês de Treino', days: 30, desc: 'Criar o hábito da academia de verdade.', rules: ['Treino do dia (ou descanso planejado)', 'Proteína na meta', 'Dormir 7h ou mais'] },
  { slug: 'financas', name: 'Faxina Financeira', days: 30, desc: 'Saber para onde vai cada real.', rules: ['Anotar todos os gastos', 'Guardar algo na caixinha', 'Zero aposta', 'Nenhuma compra por impulso'] },
];

/* ---------- canalização ---------- */
const CHANNEL_ACTIONS = ['Treino rápido (flexões, agachamentos)', 'Banho gelado', 'Caminhada de 10 minutos', 'Ler algumas páginas', 'Escrever no diário', 'Ligar para alguém', 'Arrumar algo da casa', 'Estudar 15 minutos'];

/* ---------- finanças ---------- */
const FIN_CATS = ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Educação', 'Lazer', 'Roupas', 'Assinaturas', 'Contas', 'Salário', 'Freela', 'Outros'];
function runRecurring() {
  const t = today();
  S.fin.recurring.forEach(r => {
    let next = r.last ? stepDate(r.last, r.every) : r.start;
    let guard = 0;
    while (diffDays(next, t) >= 0 && guard++ < 400) {
      S.fin.entries.push({ id: uid(), type: r.type, amount: r.amount, cat: r.cat, desc: r.desc, date: next, recurId: r.id });
      r.last = next; next = stepDate(next, r.every);
    }
  });
}
function stepDate(k, every) {
  const d = parseDay(k);
  if (every === 'week') d.setUTCDate(d.getUTCDate() + 7);
  else if (every === 'month') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/* ---------- sons (WebAudio, sem arquivos) ---------- */
let AC = null;
function sound(kind, force) {
  if (!force && !(S && S.user.sounds)) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const seqs = {
      gain: [[660, .07], [880, .09]], complete: [[523, .09], [659, .09], [784, .14]],
      levelup: [[392, .1], [523, .1], [659, .1], [784, .1], [1047, .28]], channel: [[300, .08], [450, .08], [700, .2]],
      streak: [[600, .06], [700, .06], [800, .06], [950, .12]], lose: [[300, .1], [200, .18]],
      relapse: [[440, .3]], prestige: [[262, .15], [392, .15], [523, .15], [784, .15], [1047, .4]],
      badge: [[880, .08], [1175, .08], [1568, .2]], reflection: [[784, .5]],
    };
    let t = AC.currentTime;
    (seqs[kind] || seqs.gain).forEach(([f, d]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = kind === 'lose' ? 'sawtooth' : kind === 'reflection' || kind === 'relapse' ? 'sine' : 'triangle';
      o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .12);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .15); t += d;
    });
  } catch { }
}

/* ---------- toasts ---------- */
function toast(html, kind) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = html;
  if (kind === 'bad') el.style.borderColor = 'rgba(248,113,113,.5)';
  box.appendChild(el);
  setTimeout(() => { el.style.transition = '.3s'; el.style.opacity = '0'; el.style.transform = 'translateY(-6px)'; setTimeout(() => el.remove(), 300); }, 2600);
  while (box.children.length > 4) box.firstChild.remove();
}

/* ---------- commit ---------- */
function commit(silent) { checkBadges(silent); save(); if (typeof render === 'function') render(); }

/* ---------- imagens (reduz antes de guardar) ---------- */
function readImage(file, max = 1400, q = .82) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; img.onerror = rej; img.src = fr.result; };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}

/* ---------- cor de destaque ---------- */
function hexRgb(h) { const m = h.replace('#', '').match(/.{2}/g); return m ? m.map(x => parseInt(x, 16)) : [255, 255, 255]; }
function applyTheme() {
  const [r, g, b] = hexRgb(S.user.accent || '#ffffff');
  const light = `rgb(${Math.min(255, r + 50)},${Math.min(255, g + 55)},${Math.min(255, b + 45)})`;
  const root = document.documentElement.style;
  root.setProperty('--accent', S.user.accent); root.setProperty('--accent-rgb', `${r},${g},${b}`); root.setProperty('--accent-2', light);
  const mode = S.user.bgMode || (S.user.bg ? 'photo' : 'none');
  const img = mode === 'photo' && S.user.bg ? `url(${S.user.bg})` : (BG_PRESETS.find(p => p[0] === mode) || [])[2] || '';
  const bg = $('#bgimg'); if (bg) { bg.style.backgroundImage = img; bg.classList.toggle('on', !!img); }
  const dim = S.user.bgDim ?? .6;
  const sh = $('#bgshade'); if (sh) sh.style.background = img ? `radial-gradient(1200px 600px at 80% -10%,rgba(${r},${g},${b},.10),transparent 60%),linear-gradient(180deg,rgba(11,11,13,${Math.max(0, dim - .25)}),rgba(11,11,13,${dim}))` : '';
}
const BG_DEFAULT = 'estacao'; // foto que vem com o app (frontend/public/fundo-estacao.jpg)
const BG_PRESETS = [
  ['estacao', 'Estação', 'url(fundo-estacao.jpg)'],
  ['aurora', 'Aurora', 'radial-gradient(900px 500px at 15% 10%,rgba(56,189,248,.55),transparent 60%),radial-gradient(800px 500px at 85% 30%,rgba(167,139,250,.5),transparent 60%),radial-gradient(900px 600px at 50% 100%,rgba(52,211,153,.35),transparent 60%),linear-gradient(#07080c,#07080c)'],
  ['brasa', 'Brasa', 'radial-gradient(1000px 600px at 80% 0%,rgba(255,122,61,.65),transparent 60%),radial-gradient(800px 500px at 0% 100%,rgba(244,63,94,.4),transparent 60%),linear-gradient(#0c0807,#0c0807)'],
  ['oceano', 'Oceano', 'linear-gradient(160deg,#0b1f3a 0%,#06101f 55%,#030712 100%),radial-gradient(800px 400px at 70% 20%,rgba(56,189,248,.35),transparent 60%)'],
  ['floresta', 'Floresta', 'radial-gradient(1000px 600px at 20% 0%,rgba(52,211,153,.45),transparent 60%),linear-gradient(180deg,#06120d,#030806)'],
  ['crepusculo', 'Crepúsculo', 'linear-gradient(180deg,#2a1745 0%,#5b2149 45%,#c2410c 100%)'],
  ['grafite', 'Grafite', 'repeating-linear-gradient(45deg,rgba(255,255,255,.035) 0 2px,transparent 2px 14px),linear-gradient(180deg,#17171b,#0b0b0d)'],
];
const ACCENTS = [['Branco', '#ffffff'], ['Brasa', '#ff7a3d'], ['Ouro', '#f5b942'], ['Gelo', '#38bdf8'], ['Ametista', '#a78bfa'], ['Jade', '#34d399'], ['Carmim', '#f43f5e']];
