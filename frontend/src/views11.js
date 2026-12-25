/* ===================== visual: peças de destaque, Início e Checklist ===================== */
// Cada tela tem um cartão de destaque (.card.hero) com um número ou desenho principal, como a de Vícios.
const HX = { prev: {}, entering: false, pop: null };

/* ---------- anel grande, com marcas em volta; anima do valor anterior para o novo ---------- */
function heroRing(key, pct, inner, size = 220) {
  const c = size / 2, w = Math.round(size * .065), r = c - w / 2 - Math.round(size * .08), C = 2 * Math.PI * r, p = clamp(pct || 0, 0, 1);
  const from = HX.entering || !(key in HX.prev) ? 0 : HX.prev[key]; HX.prev[key] = p;
  const ang = p * 2 * Math.PI - Math.PI / 2, tx = c + r * Math.cos(ang), ty = c + r * Math.sin(ang);
  const r1 = r + w / 2 + size * .025, ticks = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * 2 * Math.PI - Math.PI / 2, big = i % 4 === 0, r2 = r1 + (big ? size * .04 : size * .022); return `<line x1="${(c + r1 * Math.cos(a)).toFixed(1)}" y1="${(c + r1 * Math.sin(a)).toFixed(1)}" x2="${(c + r2 * Math.cos(a)).toFixed(1)}" y2="${(c + r2 * Math.sin(a)).toFixed(1)}" stroke="rgba(255,255,255,${big ? .26 : .11})" stroke-width="${big ? 2 : 1.2}" stroke-linecap="round"/>`; }).join('');
  return `<div class="hx-ring ${from !== p ? 'anim' : ''}" style="width:${size}px;--C:${C.toFixed(1)};--from:${(C * (1 - from)).toFixed(1)};--off:${(C * (1 - p)).toFixed(1)}">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${ticks}
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${w}"/>
      <circle class="hx-arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#hxGrad)" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>
      ${p > 0 && p < 1 ? `<circle class="hx-tip" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${w * .55}" fill="#fff"/>` : ''}
      <defs><linearGradient id="hxGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--accent-2)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
    </svg><div class="hx-ringin">${inner}</div></div>`;
}
// anéis concêntricos, um por item (ex.: uma meta por anel, na cor da área)
function multiRing(key, rings, inner, size = 210) {
  const c = size / 2, w = Math.round(size * .075), gap = Math.round(w * .5);
  const arcs = rings.slice(0, 4).map((g, i) => {
    const r = c - w / 2 - Math.round(size * .03) - i * (w + gap), C = 2 * Math.PI * r, p = clamp(g.pct || 0, 0, 1), k = key + i;
    const from = HX.entering || !(k in HX.prev) ? 0 : HX.prev[k]; HX.prev[k] = p;
    return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${g.color}" stroke-opacity=".14" stroke-width="${w}"/>
      <circle class="mr-arc ${from !== p ? 'anim' : ''}" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${g.color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 ${c} ${c})" style="--C:${C.toFixed(1)};--from:${(C * (1 - from)).toFixed(1)};--off:${(C * (1 - p)).toFixed(1)};filter:drop-shadow(0 0 6px ${g.color}88)"><title>${esc(g.label || '')}</title></circle>`;
  }).join('');
  return `<div class="hx-ring" style="width:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${arcs || `<circle cx="${c}" cy="${c}" r="${c - w}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${w}"/>`}</svg><div class="hx-ringin">${inner}</div></div>`;
}
// rosca com fatias coloridas (ex.: gastos por categoria)
function donut(segs, inner, size = 210) {
  const c = size / 2, w = Math.round(size * .11), r = c - w / 2 - 4, C = 2 * Math.PI * r, tot = sum(segs.map(x => x.v)) || 1, gap = segs.length > 1 ? 3 : 0;
  let acc = 0;
  const arcs = segs.map(x => { const len = x.v / tot * C, el = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${x.color}" stroke-width="${w}" stroke-dasharray="${Math.max(0, len - gap).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-acc).toFixed(1)}" transform="rotate(-90 ${c} ${c})"><title>${esc(x.label)}</title></circle>`; acc += len; return el; }).join('');
  return `<div class="hx-ring dn ${HX.entering ? 'anim' : ''}" style="width:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${w}"/>${arcs}</svg><div class="hx-ringin">${inner}</div></div>`;
}
// anel pequeno, sem animação entre renders
function miniRing(pct, color = 'var(--accent)', size = 52, inner = '') {
  const w = 5, r = (size - w) / 2, C = 2 * Math.PI * r, p = clamp(pct || 0, 0, 1);
  return `<span class="mini-ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${w}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})" style="filter:drop-shadow(0 0 4px ${color})"/></svg><b>${inner}</b></span>`;
}
const fmtH = m => `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}`;
// número que sobe ao entrar na tela
const countUp = (n, cls = '') => `<span class="${cls}" ${HX.entering && n > 0 ? `data-count="${n}"` : ''}>${HX.entering && n > 0 ? 0 : n}</span>`;
// linha de estatística com ícone colorido
function statRow(href, icon, color, value, label, sub = '') {
  const tag = !href ? 'div' : href.startsWith('#') ? `a href="${href}"` : `button data-a="${href}"`;
  return `<${tag} class="stat ${href ? '' : 'static'}" style="--c:${color}"><span class="si">${ic(icon, 19)}</span><span class="sx"><b>${value}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</span>${href ? ic('chev', 15) : ''}</${tag.split(' ')[0]}>`;
}
// "+5 XP" subindo de onde a pessoa tocou
function xpFloat(el, text, bad) {
  const r = el.getBoundingClientRect(), f = document.createElement('div');
  f.className = 'xp-float' + (bad ? ' bad' : ''); f.textContent = text;
  f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top - 6) + 'px';
  document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
}
const hmMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

/* ---------- linha de hábito ---------- */
function habitRow(h, k, compact) {
  const done = isDone(h, k), v = doneVal(h, k), ro = k !== today(), late = !ro && overdue(h, k);
  const num = h.type === 'number' || h.type === 'timer', cur = typeof v === 'number' ? v : 0;
  let ctl = '';
  if (num) {
    const step = h.type === 'timer' ? 5 : Math.max(1, Math.round((h.goal || 10) / 10)), unit = esc(h.type === 'timer' ? 'min' : h.unit || '');
    ctl = ro ? `<span class="small muted">${cur}/${h.goal} ${unit}</span>` : `<div class="hb-step"><button class="iconbtn" data-a="hstep" data-id="${h.id}" data-d="-${step}" aria-label="Menos">−</button><span><b>${cur}</b>/${h.goal} ${unit}</span><button class="iconbtn" data-a="hstep" data-id="${h.id}" data-d="${step}" aria-label="Mais">+</button></div>`;
  }
  const meta = compact ? '' : [freqText(h), h.until ? 'até ' + h.until : '', h.desc ? esc(h.desc) : ''].filter(Boolean).join(' · ');
  return `<div class="item hb ${done ? 'done' : ''} ${late ? 'late' : ''}">
    <button class="check ${done ? 'on' : ''}" data-id="${h.id}" ${ro ? 'disabled' : `data-a="htoggle"`} aria-label="${done ? 'Desmarcar' : 'Marcar'} ${esc(h.label)}">${ic('check', 17, 3)}</button>
    <div class="hb-txt"><div class="lbl">${esc(h.label)}</div>${meta ? `<div class="tiny muted">${meta}</div>` : ''}${late ? `<div class="tiny bad">Passou do horário (${h.until})</div>` : ''}${num ? `<div class="hb-bar"><i style="width:${clamp(cur / (h.goal || 1) * 100, 0, 100)}%"></i></div>` : ''}</div>
    ${ctl}${compact ? '' : `<span class="tag ${done ? 'good' : ''}">+${RULES.habit}</span>`}
  </div>`;
}
A.htoggle = el => {
  const h = S.habits.find(x => x.id === el.dataset.id); if (!h) return;
  const was = isDone(h, today());
  if (!was) { HX.pop = h.id; xpFloat(el, `+${RULES.habit} XP`); if (navigator.vibrate) navigator.vibrate(12); }
  act('POST', `/api/habits/${h.id}/${was ? 'uncheck' : 'check'}`).catch(() => { HX.pop = null; });
};
A.hstep = el => {
  const h = S.habits.find(x => x.id === el.dataset.id), d = Number(el.dataset.d);
  if (h && !isDone(h, today()) && (doneVal(h, today()) || 0) + d >= (h.goal || 1)) { HX.pop = h.id; xpFloat(el, `+${RULES.habit} XP`); }
  act('POST', `/api/habits/${el.dataset.id}/increment`, { amount: d }).catch(() => { HX.pop = null; });
};

/* ---------- últimos dias do checklist ---------- */
function ckStrip(n = 14) {
  const t = today(), start = S.user.start || t;
  return `<div class="ck-strip">${Array.from({ length: n }, (_, i) => {
    const k = addDays(t, i - n + 1), d = parseDay(k);
    let cls = 'none', p = 0, tip = '';
    if (diffDays(start, k) >= 0) {
      const st = dayStatus(k);
      if (S.combos[k]) { cls = 'full'; p = 100; tip = 'completo'; }
      else if (st.rest) { cls = 'rest'; tip = 'sem itens'; }
      else { p = Math.round(st.n / st.total * 100); cls = k === t ? 'part' : p ? 'part' : 'miss'; tip = `${st.n} de ${st.total}`; }
    }
    return `<span class="ck-d ${cls} ${k === t ? 'today' : ''}" style="--p:${p}" title="${esc(fmtDay(k))}${tip ? ' · ' + tip : ''}"><i>${d.getUTCDate()}</i><b>${DOW_S[d.getUTCDay()][0]}</b></span>`;
  }).join('')}</div>`;
}
const ckLegend = () => `<div class="vc-legend"><span><i class="cur"></i>Completo</span><span><i class="ok"></i>Em parte</span><span><i class="bad"></i>Zerado</span><span><i class="today"></i>Hoje</span></div>`;

/* ============ INÍCIO ============ */
function homeRoutine(k) {
  const blocks = S.blocks.filter(b => b.days.includes(weekday(k))).sort((a, b) => a.start.localeCompare(b.start));
  const now = hmMin(nowHM());
  if (!blocks.length) return `<div class="muted small">Nenhum bloco hoje. A rotina é onde o dia ganha forma.</div>`;
  // até 6 blocos: os que faltam e, para completar, os que já passaram
  const nx = blocks.findIndex(b => hmMin(b.end) > now), first = Math.max(0, Math.min(nx < 0 ? blocks.length : Math.max(0, nx - 1), blocks.length - 6));
  return `<div class="tl2">${blocks.slice(first, first + 6).map(b => {
    const s = hmMin(b.start), e = hmMin(b.end), on = now >= s && now < e, past = now >= e, pct = on ? Math.round((now - s) / Math.max(1, e - s) * 100) : 0;
    return `<div class="tl2-i ${on ? 'on' : past ? 'past' : ''}" style="--c:${CAT_COLORS[b.cat] || '#94a3b8'}"><span class="tl2-h">${b.start}</span><span class="tl2-dot"></span><div class="tl2-b"><div class="row between" style="gap:8px"><b>${esc(b.name)}</b><span class="tiny muted">${on ? `agora · faltam ${e - now} min` : `${b.start}–${b.end}`}</span></div>${on ? `<div class="hb-bar"><i style="width:${pct}%;background:var(--c)"></i></div>` : ''}</div></div>`;
  }).join('')}</div>`;
}
function homeGoals() {
  const gs = (S.goals || []).filter(g => g.status === 'active').slice(0, 3);
  if (!gs.length) return `<div class="muted small">Nenhuma meta ativa. É o porquê de todo o resto: comece por uma.</div>`;
  return gs.map(g => {
    const a = (g.actions || []).filter(x => x.status !== 'done').sort((x, y) => (x.due_day || '9999').localeCompare(y.due_day || '9999'))[0], late = a && a.due_day && diffDays(today(), a.due_day) < 0;
    return `<div class="hg"><div class="row between small" style="gap:10px"><span class="lbl hg-t">${esc(g.title)}</span><b>${g.progress_percent || 0}%</b></div>${prog(g.progress_percent || 0)}${a ? `<div class="tiny muted mt8">${ic('chev', 11)} ${esc(a.title)}${a.due_day ? ` · <span class="${late ? 'bad' : ''}">${fmtShort(a.due_day)}</span>` : ''}${a.status === 'doing' ? ' · fazendo' : ''}</div>` : ''}</div>`;
  }).join('');
}
function xpWeek() {
  const t = today(), days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)), vals = days.map(k => dayXP(k)), mx = Math.max(10, ...vals.map(v => v.gained));
  const total = sum(vals.map(v => v.net));
  return `<div class="row between"><span class="ctitle" style="margin:0">Últimos 7 dias</span><span class="small"><b class="vc-big">${total >= 0 ? '+' : '−'}${Math.abs(total)}</b> XP</span></div>
    <div class="xw">${days.map((k, i) => { const v = vals[i]; return `<div class="xw-c ${k === t ? 'today' : ''}" title="${esc(fmtDay(k))}: +${v.gained} / −${v.lost}"><span class="xw-n">${v.gained || ''}</span><div class="xw-bar"><i style="height:${Math.max(v.gained ? 6 : 0, v.gained / mx * 100)}%;animation-delay:${i * 50}ms"></i>${v.lost ? `<em style="height:${Math.min(30, v.lost / mx * 100)}%"></em>` : ''}</div><b>${DOW_S[weekday(k)][0]}</b></div>`; }).join('')}</div>`;
}
// bom dia das 5h às 12h, boa tarde até as 18h, boa noite no resto (no fuso da pessoa)
const greeting = () => { const h = +nowHM().slice(0, 2); return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; };
ROUTES.dashboard = () => {
  const k = today(), st = dayStatus(k), dx = dayXP(k), L = levelInfo(), tr = tierOf(L.level);
  const vf = S.vices.find(v => v.focus) || S.vices[0], ev = modOn('egos') ? egoVotes(k) : null;
  const next = st.due.find(h => !isDone(h, k));
  const nowB = S.blocks.find(b => b.days.includes(weekday(k)) && hmMin(b.start) <= hmMin(nowHM()) && hmMin(nowHM()) < hmMin(b.end));
  const weekH = S.habits.filter(h => h.freq === 'xweek' && !h.archived);
  const recent = [...S.xp].sort((a, b) => b.ts - a.ts).slice(0, 4);
  const qa = S.quests.filter(q => q.status === 'active');
  const rs = (S.reminders || []).filter(r => !r.done_at).slice(0, 4);
  const left = st.total - st.n;
  const stats = [
    statRow('#/checklist', 'flame', '#fb923c', `${countUp(S.streak.cur)} <small>${S.streak.cur === 1 ? 'dia' : 'dias'}</small>`, 'Sequência', `recorde ${S.streak.best} · ${S.streak.shields} escudo${S.streak.shields === 1 ? '' : 's'}`),
    modOn('vices') ? (vf ? statRow('#/vices', 'shield', '#4ade80', `${countUp(daysSinceTs(vf.since))} <small>dias</small>`, esc(vf.name), 'limpo') : statRow('#/vices', 'shield', '#4ade80', '—', 'Vícios', 'rastreie um para ver aqui')) : '',
    ev ? statRow('#/egos', 'mask', '#a78bfa', `${ev.good} <small>×</small> ${ev.bad}`, `${esc(egoName('good'))} × ${esc(egoName('bad'))}`, S.egos.refl[k] ? 'reflexão feita' : 'registrar a reflexão') : '',
    modOn('diary') ? statRow('#/diary', 'book', '#60a5fa', S.diary[k] ? 'Escrito' : 'Escrever', 'Diário de hoje', S.diary[k] ? `+${RULES.diary} XP garantido` : `vale +${RULES.diary} XP`) : '',
  ].filter(Boolean);
  return `
  ${head(fmtDay(k).toUpperCase(), `${greeting()}, ${esc(firstName())}`, '', 'dashboard')}
  ${modOn('assistant') ? `<form class="askbar" id="askf" role="search" aria-label="Fale com o Forja"><span class="askbar-ic">${ic('sparkle', 17)}</span><input id="askq" class="askbar-in" autocomplete="off" enterkeyhint="send" placeholder="Fale com o Forja…" title="Marque um hábito, crie um lembrete, pergunte o que falta hoje"><button type="submit" class="btn pri sm">${ic('chat', 15)} <span class="hide-sm">Enviar</span></button></form>` : ''}
  <div class="card hero">
    <div class="hx">
      <a href="#/profile" class="hx-ringlink" title="Nível ${L.level} · ${tr[1]}">${heroRing('level', L.cur / L.need, `<div class="hx-eb" style="color:${tr[2]}">${ic('bolt', 13)} ${tr[1]}</div><div class="hx-num">${L.level}</div><div class="hx-cap">nível${S.user.prestige ? ` <span class="acc">${'★'.repeat(S.user.prestige)}</span>` : ''}</div>`, 210)}</a>
      <div class="hx-body">
        <div class="eyebrow">Hoje</div>
        <div class="hx-title"><span class="${dx.net < 0 ? 'bad' : 'acc'}">${dx.net < 0 ? '−' : '+'}${countUp(Math.abs(dx.net))}</span> XP</div>
        <div class="row wrap mt8" style="gap:6px"><span class="chip"><b class="good">+${dx.gained}</b> ganhos</span>${dx.lost ? `<span class="chip"><b class="bad">−${dx.lost}</b> perdidos</span>` : ''}<span class="chip">${ic('bolt', 13)} faltam ${L.need - L.cur} para o nível ${L.level + 1}</span></div>
        <a class="hx-ck mt16" href="#/checklist">
          <div class="row between small"><b>Checklist ${st.rest ? '' : `${st.n}/${st.total}`}</b><span class="${S.combos[k] ? 'good' : 'muted'}">${st.rest ? 'Dia sem itens programados' : S.combos[k] ? `Combo garantido · +${RULES.combo} XP` : `${left === 1 ? 'Falta 1' : `Faltam ${left}`} para o combo`}</span></div>
          <div class="hx-seg">${st.due.map(h => `<i class="${isDone(h, k) ? 'on' : ''}"></i>`).join('') || '<i class="on"></i>'}</div>
        </a>
        <div class="row wrap mt12" style="gap:6px">${next ? `<button class="chip acc" data-a="htoggle" data-id="${next.id}">${ic('check', 13, 2.6)} Próximo: ${esc(next.label)}</button>` : ''}${nowB ? `<a class="chip" href="#/routine"><span class="dot" style="background:${CAT_COLORS[nowB.cat]}"></span> Agora: ${esc(nowB.name)} até ${nowB.end}</a>` : ''}${weekH.map(h => `<span class="chip">${esc(h.label)} ${weekCount(h, k)}/${h.times} na semana</span>`).join('')}</div>
      </div>
      <div class="hx-stats">${stats.join('')}</div>
    </div>
  </div>
  <div class="grid g2 mt16">
    <div class="card"><div class="ctitle"><span>Checklist de hoje</span><span class="tag acc">+${RULES.habit} XP por item</span></div>
      ${st.due.length ? st.due.slice(0, 6).map(h => habitRow(h, k, true)).join('') : `<div class="bar-accent muted">Nada programado para hoje. Hábitos da semana continuam valendo.</div>`}
      <a class="btn sm mt12" href="#/checklist">Abrir checklist ${ic('chev', 14)}</a></div>
    <a class="card link" href="#/routine"><div class="ctitle"><span>Rotina de hoje</span>${ic('clock', 16)}</div>${homeRoutine(k)}</a>
  </div>
  <div class="grid g2 mt16">
    <a class="card link" href="#/goals"><div class="ctitle"><span>Metas e próximas ações</span>${ic('target', 16)}</div>${homeGoals()}</a>
    ${modOn('quests') ? `<a class="card link" href="#/quests"><div class="ctitle"><span>Quests ativas</span>${ic('sword', 16)}</div>
      ${qa.length ? qa.slice(0, 3).map(q => { const n = q.steps.length, d = q.steps.filter(s => s.done).length; return `<div class="hg"><div class="row between small" style="gap:10px"><span class="lbl hg-t">${esc(q.title)}</span><span class="tag">${RULES.quest[q.diff]} XP</span></div>${n ? `<div class="mt8">${prog(d / n * 100)}</div><div class="tiny muted mt8">${d} de ${n} passos</div>` : ''}</div>`; }).join('') : '<div class="muted small">Nenhuma quest em andamento. É o desafio que te faz crescer.</div>'}</a>`
      : `<div class="card">${xpWeek()}</div>`}
  </div>
  ${modOn('assistant') ? `<div class="mt16">
    <button class="card link" data-a="asRemOpen" style="text-align:left"><div class="ctitle"><span>Lembretes</span>${ic('bell', 16)}</div>
      ${rs.length ? rs.map(r => `<div class="row between small" style="padding:4px 0;gap:10px"><span class="lbl" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.text)}</span><span class="${r.overdue ? 'bad' : 'muted'}" style="white-space:nowrap">${esc(r.when)}</span></div>`).join('') : '<div class="muted small">Nada pendente. Diga ao assistente: "me lembra de…"</div>'}</button>
  </div>` : ''}
  <div class="grid g2 mt16">
    <div class="card">${modOn('quests') ? xpWeek() : '<div class="ctitle">Recente</div>'}
      <div class="feed mt12">${recent.length ? recent.map(e => `<div class="fi"><div><div class="small lbl">${esc(e.reason)}</div><div class="tiny muted">${fmtShort(e.day)} · ${tsHM(e.ts)}</div></div><b class="${e.amount > 0 ? 'good' : 'bad'}">${e.amount > 0 ? '+' : ''}${e.amount}</b></div>`).join('') : '<div class="muted small">Seu histórico de XP aparece aqui.</div>'}</div></div>
    ${modOn('channelings') ? `<button class="card link hx-cta" data-a="channel"><span class="hx-ctaic">${ic('rocket', 26)}</span><div><div class="mid">Canalizar</div><div class="muted small">Bateu o impulso? Transforme em ação agora. +${RULES.channelFirst} XP na primeira do dia.</div></div></button>` : ''}
  </div>
  ${homeMap()}`;
};

/* ============ CHECKLIST ============ */
ROUTES.checklist = () => {
  const isToday = UI.ckDay === 'today', k = isToday ? today() : addDays(today(), -1);
  const st = dayStatus(k), dx = dayXP(k), left = st.total - st.n;
  const weekH = S.habits.filter(h => h.freq === 'xweek' && !h.archived), mine = S.habits.filter(h => !h.archived);
  const items = S.xp.filter(e => e.day === k && e.pilar === 'basico' && e.amount > 0).length;
  // no celular os hábitos de hoje vêm primeiro e o resumo do dia desce para baixo da lista
  const sm = mobileNav(), hero = `  <div class="card hero">
    <div class="hx">
      ${heroRing('ck' + k, st.rest ? 1 : st.n / st.total, st.rest ? `<div class="hx-num" style="font-size:44px">${ic('moon', 44, 1.6)}</div><div class="hx-cap">dia livre</div>` : `<div class="hx-num">${countUp(st.n)}<small>/${st.total}</small></div><div class="hx-cap">feitos ${isToday ? 'hoje' : 'ontem'}</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">Combo do dia</div>
        <div class="hx-title">${st.rest ? 'Dia sem itens' : S.combos[k] ? `Combo <span class="acc">garantido</span>` : isToday ? `${left === 1 ? 'Falta' : 'Faltam'} <span class="acc">${left}</span> para o combo` : `Ficaram <span class="bad">${left}</span> de fora`}</div>
        <div class="small muted mt8">${st.rest ? `Nada vence ${isToday ? 'hoje' : 'ontem'}. O que você marcar ainda vale +${RULES.habit} XP.` : S.combos[k] ? `Tudo feito: +${RULES.combo} XP de combo e a sequência segue.` : isToday ? `Completar tudo dá +${RULES.combo} XP e mantém a sequência. Dia incompleto tira ${-RULES.incomplete}.` : 'Ontem já fechou: aqui é só para conferir.'}</div>
        <div class="row wrap mt12" style="gap:6px"><span class="chip"><b class="acc">+${dx.gained}</b> XP ${isToday ? 'hoje' : 'ontem'}</span><span class="chip">${items} ${items === 1 ? 'item pontuou' : 'itens pontuaram'}</span>${dx.lost ? `<span class="chip"><b class="bad">−${dx.lost}</b> perdidos</span>` : ''}</div>
        <hr class="vc-hr"><div class="eyebrow mb8">Últimos <span class="ck-n14">14</span><span class="ck-n7">7</span> dias</div>${ckStrip()}${ckLegend()}
      </div>
      <a class="hx-streak" href="#/calendar" title="Ver no calendário">
        <span class="hx-flame ${S.streak.cur ? 'on' : ''}">${ic('flame', 34, 1.7)}</span>
        <div class="hx-num" style="font-size:56px">${countUp(S.streak.cur)}</div><div class="hx-cap">${S.streak.cur === 1 ? 'dia seguido' : 'dias seguidos'}</div>
        <span class="chip mt12">${ic('trophy', 13)} recorde ${S.streak.best}</span>
        <div class="hx-shields mt12">${Array.from({ length: RULES.shieldMax }, (_, i) => `<span class="${i < S.streak.shields ? 'on' : ''}">${ic('shield', 18)}</span>`).join('')}</div>
        <div class="tiny muted">1 escudo a cada ${RULES.shieldEvery} dias, até ${RULES.shieldMax}</div>
      </a>
    </div>
  </div>`;
  return `
  ${head(isToday ? fmtDay(k).toUpperCase() : 'Checklist de ontem', 'O inegociável', `<button class="btn pri" data-a="habitNew">${ic('plus', 16)} Novo hábito</button>`, 'checklist')}
  ${sm ? '' : hero}
  <div class="tabs mt16" style="max-width:320px"><button class="${isToday ? 'on' : ''}" data-a="ckDay" data-v="today">Hoje</button><button class="${!isToday ? 'on' : ''}" data-a="ckDay" data-v="yest">Ontem</button></div>
  <div class="section-label" style="margin-top:6px">${isToday ? 'Para hoje' : fmtDay(k)}</div>
  <div class="card">${st.due.length ? st.due.map(h => habitRow(h, k)).join('') : empty('checksq', 'Nada que vença ' + (isToday ? 'hoje' : 'ontem'), 'Os hábitos da semana estão logo abaixo, e marcar qualquer um conta.')}</div>
  ${sm ? `<div class="mt16">${hero}</div>` : ''}
  ${weekH.length ? `<div class="section-label">Na semana</div><div class="card">${weekH.map(h => { const c = weekCount(h, k), dn = isDone(h, k); return `<div class="item hb ${dn ? 'done' : ''}"><button class="check ${dn ? 'on' : ''}" data-id="${h.id}" ${isToday ? `data-a="htoggle"` : 'disabled'} aria-label="${dn ? 'Desmarcar' : 'Marcar'} ${esc(h.label)}">${ic('check', 17, 3)}</button><div class="hb-txt"><div class="lbl">${esc(h.label)}</div><div class="tiny muted">${c} de ${h.times} na semana${c >= h.times ? ' · meta batida' : ''}</div></div><span class="hb-pips">${Array.from({ length: h.times }, (_, i) => `<i class="${i < c ? 'on' : ''}"></i>`).join('')}</span><span class="tag ${dn ? 'good' : ''}">+${RULES.habit}</span></div>`; }).join('')}</div>` : ''}
  <div class="section-label">Seus hábitos</div>
  ${mine.length ? `<div class="hb-mine">${mine.map(h => `<div class="item"><div class="hb-txt"><div class="lbl">${esc(h.label)}</div><div class="tiny muted">${freqText(h)} · ${h.type === 'check' ? 'marcar' : h.type === 'number' ? `meta ${h.goal} ${esc(h.unit || '')}` : `${h.goal} min`}${h.until ? ` · até ${h.until}` : ''}</div></div><button class="iconbtn" data-a="habitEdit" data-id="${h.id}" aria-label="Editar ${esc(h.label)}">${ic('edit', 16)}</button><button class="iconbtn" data-a="habitDel" data-id="${h.id}" aria-label="Excluir ${esc(h.label)}">${ic('trash', 16)}</button></div>`).join('')}</div>`
    : `<div class="card">${empty('checksq', 'Nenhum hábito ainda', 'Crie o primeiro: pequeno e que dê para fazer todo dia.', `<button class="btn pri" data-a="habitNew">${ic('plus', 16)} Novo hábito</button>`)}</div>`}`;
};

/* ---------- vida das telas: anéis animam ao entrar, números sobem, o check estoura ---------- */
const _render11 = render;
render = function () {
  const r = S && S.onboarded ? route() : null;
  HX.entering = r !== HX.route; HX.route = r;
  if (HX.entering) HX.prev = {};
  _render11();
  HX.entering = false;
  document.querySelectorAll('[data-count]').forEach(el => { const to = +el.dataset.count, t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
  if (HX.pop) { document.querySelectorAll(`.check[data-id="${HX.pop}"].on`).forEach(c => { c.classList.add('pop'); c.closest('.item')?.classList.add('just'); }); HX.pop = null; }
};
