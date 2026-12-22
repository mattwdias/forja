// Converte linhas do banco no formato da API (snake_case, JSON já aberto, datas ISO quando úteis).
const { db } = require('./db');
const E = require('./engine');
const { J, daysSince, dayKey } = require('./util');

const iso = ts => ts ? new Date(ts).toISOString() : null;
const mediaUrl = id => id ? `/media/${id}` : null;

const habit = E.habitFromRow;
const diary = r => ({ day: r.day, text: r.text, gratitude: J(r.gratitude) || [], milestone: r.milestone, emotions: J(r.emotions) || [], updated_at: iso(r.updated_at) });
const quest = r => ({ id: r.id, title: r.title, detail: r.detail, difficulty: r.difficulty, category: r.category || null, xp_reward: E.RULES.quest_completed[r.difficulty], repeat: r.repeat, steps: J(r.steps) || [], due_day: r.due_day, status: r.status, created_at: iso(r.created_at), completed_at: iso(r.completed_at) });
const relapse = r => ({ id: r.id, vice_id: r.vice_id, at: iso(r.ts), ts: r.ts, trigger: r.trigger, note: r.note, lesson: r.lesson, reviewed_at: iso(r.reviewed_at) });
function vice(r) {
  const clean = daysSince(r.clean_since);
  return { id: r.id, name: r.name, clean_since: iso(r.clean_since), clean_since_ts: r.clean_since, clean_days: clean, best_streak_days: Math.max(r.best_streak, clean), focus: !!r.focus, plan: r.plan || '', created_at: iso(r.created_at),
    relapses: db.prepare('SELECT * FROM relapses WHERE vice_id=? ORDER BY ts').all(r.id).map(relapse) };
}
const block = r => ({ id: r.id, name: r.name, start: r.start, end: r.end, category: r.category, weekdays: J(r.weekdays) || [], goal_id: r.goal_id, action_id: r.action_id });
function challenge(r) {
  const def = E.CHALLENGES.find(c => c.slug === r.slug) || {};
  const checks = J(r.checks) || {};
  const done = Object.values(checks).filter(a => a.length && a.every(Boolean)).length;
  return { id: r.id, slug: r.slug, name: def.name, total_days: def.days, rules: def.rules, start_day: r.start_day, status: r.status, days_completed: done, checks, finished_at: iso(r.finished_at) };
}
const channeling = r => ({ id: r.id, vice_id: r.vice_id || null, at: iso(r.ts), ts: r.ts, breathing_minutes: r.breathing_minutes, urge_before: r.urge_before, urge_after: r.urge_after, reason: r.reason, action: r.action, note: r.note });
const plan = r => ({ id: r.id, name: r.name, goal: r.goal, duration_minutes: r.duration_minutes, rest_seconds: r.rest_seconds, exercises: J(r.exercises) || [] });
const session = r => ({ id: r.id, plan_id: r.plan_id, name: r.name, at: iso(r.ts), ts: r.ts, day: r.day, duration_minutes: r.duration_minutes, sets: J(r.sets) || [], volume_kg: r.volume_kg });
const entry = r => ({ id: r.id, type: r.type, amount: r.amount, category: r.category, description: r.description, day: r.day, recurring_id: r.recurring_id });
const recurring = r => ({ id: r.id, type: r.type, amount: r.amount, category: r.category, description: r.description, every: r.every, start_day: r.start_day, last_day: r.last_day });
const savings = r => ({ id: r.id, name: r.name, target: r.target, saved: r.saved, remaining: Math.max(0, r.target - r.saved), reached: r.saved >= r.target });
const xpEvent = r => ({ id: r.id, at: iso(r.ts), ts: r.ts, day: r.day, amount: r.amount, reason: r.reason, pillar: r.pillar, ref: r.ref });
const action = r => ({ id: r.id, goal_id: r.goal_id, title: r.title, how: r.how, due_day: r.due_day, status: r.status, position: r.position, created_at: iso(r.created_at), done_at: iso(r.done_at) });
function goal(r, withChildren = true) {
  const acts = db.prepare('SELECT * FROM goal_actions WHERE goal_id=? ORDER BY position, created_at').all(r.id).map(action);
  const habits = db.prepare('SELECT id, label, archived FROM habits WHERE goal_id=? AND archived=0').all(r.id).map(h => ({ id: h.id, label: h.label }));
  const blocks = db.prepare('SELECT * FROM routine_blocks WHERE goal_id=?').all(r.id).map(block);
  const done = acts.filter(a => a.status === 'done').length;
  let metricPct = null;
  if (r.metric_target != null && r.metric_current != null) { const s = r.metric_start ?? 0; metricPct = r.metric_target === s ? 100 : Math.max(0, Math.min(100, Math.round((r.metric_current - s) / (r.metric_target - s) * 100))); }
  const actionPct = acts.length ? Math.round(done / acts.length * 100) : null;
  const progress = r.status === 'achieved' ? 100 : metricPct ?? actionPct ?? 0;
  return { id: r.id, title: r.title, area: r.area, area_label: E.LIFE_AREAS[r.area] || r.area, why: r.why, target_date: r.target_date, status: r.status,
    metric: { unit: r.metric_unit, start: r.metric_start, target: r.metric_target, current: r.metric_current, percent: metricPct },
    action_plan: { obstacles: r.obstacles, short_term_benefits: r.short_term_benefits, mid_term_benefits: r.mid_term_benefits, if_then_plan: r.if_then_plan, expected_feeling: r.expected_feeling },
    progress_percent: progress, actions_done: done, actions_total: acts.length,
    ...(withChildren ? { actions: acts, habits, routine_blocks: blocks, notes: db.prepare("SELECT n.id, n.title FROM note_links l JOIN notes n ON n.id=l.note_id WHERE l.target_type='goal' AND l.target_id=?").all(r.id) } : {}), created_at: iso(r.created_at), achieved_at: iso(r.achieved_at) };
}
const vision = r => ({ id: r.id, kind: r.kind, year: r.year, title: r.title, text: r.text, author: r.author, image: r.media_id ? mediaUrl(r.media_id) : r.image_url || null, area: r.area, goal_id: r.goal_id, position: r.position, created_at: iso(r.created_at) });
const video = r => ({ youtube_id: r.youtube_id, title: r.title, channel: r.channel_name, channel_id: r.channel_id, published_at: r.published_at, url: `https://www.youtube.com/watch?v=${r.youtube_id}`, thumbnail: `https://i.ytimg.com/vi/${r.youtube_id}/mqdefault.jpg`, is_short: !!r.is_short, watched: !!r.watched_at, watched_at: iso(r.watched_at), favorite: !!r.favorite_at, category: r.category_name || undefined });

function settings(u) {
  const s = u.settings;
  return { timezone: s.timezone, accent_color: s.accent_color, background_preset: s.background_preset, background_dim: s.background_dim, avatar_url: mediaUrl(s.avatar_media_id), background_url: mediaUrl(s.background_media_id),
    sounds_enabled: s.sounds_enabled, paper_diary: s.paper_diary, notifications: s.notifications, good_ego_name: s.good_ego_name, bad_ego_name: s.bad_ego_name, good_ego_profile: s.good_ego_profile, bad_ego_profile: s.bad_ego_profile,
    city: s.city || '', identity: s.identity, emotions: s.emotions, modules: Object.fromEntries(E.moduleList(u).map(m => [m.id, m.enabled])), music: s.music, shorts: s.shorts, tips_seen: s.tips_seen, onboarded: !!s.onboarded, start_day: s.start_day, last_closed_day: s.last_closed_day, nav_colors: !!s.nav_colors, nav_tiers: s.nav_tiers || null };
}
function progress(u) {
  const L = E.levelInfo(E.totalXP(u));
  return { ...L, tier: E.tierOf(L.level).name, prestige: u.settings.prestige, can_prestige: L.level >= E.RULES.prestige_level && u.settings.prestige < E.RULES.prestige_max,
    streak: { current: u.settings.streak.current, best: u.settings.streak.best, shields: u.settings.streak.shields, shield_max: E.RULES.shield_max }, xp_offset: u.settings.xp_offset };
}
const week = r => ({ week_start: r.week_start, priorities: J(r.priorities) || [], focus: r.focus, review: { went_well: r.went_well, got_stuck: r.got_stuck, adjust: r.adjust, reviewed_at: iso(r.reviewed_at) } });
const userPublic = u => ({ id: u.id, email: u.email, name: u.name, email_verified: !!u.email_verified_at, created_at: iso(u.created_at) });

module.exports = { iso, mediaUrl, habit, diary, quest, relapse, vice, block, challenge, channeling, plan, session, entry, recurring, savings, xpEvent, action, goal, vision, video, settings, progress, userPublic, week };
