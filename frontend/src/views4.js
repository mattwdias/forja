/* ===================== telas · parte 4: metas, vision board, vídeos, acesso por API ===================== */
const AREA_COLORS = { health: '#f87171', career: '#60a5fa', finance: '#34d399', relationships: '#f472b6', mind: '#a78bfa', learning: '#fbbf24', leisure: '#2dd4bf', spirituality: '#c4b5fd', personal: '#94a3b8' };
const areaName = a => (S.lifeAreas || {})[a] || a;
const areaTag = a => `<span class="tag" style="background:${AREA_COLORS[a]}22;color:${AREA_COLORS[a]}">${esc(areaName(a))}</span>`;
Object.assign(TIPS, {
  goals: ['O sistema funciona em cadeia: a identidade orienta as metas, cada meta ganha um plano de ação, e as ações viram blocos na rotina ou hábitos no checklist.', 'Escolha no máximo 3 metas prioritárias por semana. No fim da semana, revise: o que avançou, o que travou, o que ajustar (+20 XP).', 'Cada ação concluída vale +10 XP e alcançar a meta vale +50.'],
  'vision-board': ['O vision board ilustra metas que você já tem. Cada imagem pede uma legenda: o que ela representa para você?', 'Um quadro por ano. Ligue cada item a uma meta para lembrar o porquê.'],
  videos: ['Só os vídeos mais recentes dos canais que você escolheu, sem recomendação e sem rolagem infinita.', 'Vídeo aberto some do feed. Use a estrela para guardar nos favoritos.', 'Atualizar busca os feeds do YouTube a partir do seu computador, sem chave de API.'],
});

/* ============ METAS → PLANOS → ROTINA ============ */
UI.gTab = UI.gTab || 'active';
const fmtD = d => d ? fmtShort(d) : '';
ROUTES.goals = () => {
  const id = S.user.identity || { who_i_am: '', i_sustain: [], i_reject: [] };
  const ws = weekStart(today()), wk = (S.weeks || []).find(w => w.week_start === ws) || { priorities: [], focus: '', review: {} };
  const last = (S.weeks || []).find(w => w.week_start === addDays(ws, -7));
  const goals = S.goals.filter(g => UI.gTab === 'all' || g.status === UI.gTab);
  const prio = wk.priorities.map(id => S.goals.find(g => g.id === id)).filter(Boolean);
  const actv = S.goals.filter(g => g.status === 'active'), avg = actv.length ? Math.round(sum(actv.map(g => g.progress_percent)) / actv.length) : 0;
  const ringsG = (prio.length ? prio : actv).slice(0, 3);
  return `
  ${head('Identidade → metas → planos → rotina', 'Suas metas', `<button class="btn pri" data-a="goalNew">${ic('plus', 16)} Nova meta</button>`, 'goals')}
  <div class="card hero">
    <div class="hx gl-hx">
      <div class="gl-rings">${multiRing('goals', ringsG.map(g => ({ pct: g.progress_percent / 100, color: AREA_COLORS[g.area] || '#94a3b8', label: g.title })), `<div class="hx-num" style="font-size:38px">${countUp(avg)}<small>%</small></div><div class="hx-cap">${actv.length ? 'média' : 'sem metas'}</div>`, 200)}
        ${ringsG.length ? `<div class="gl-legend">${ringsG.map(g => `<span style="--c:${AREA_COLORS[g.area] || '#94a3b8'}"><i></i><em>${esc(g.title)}</em><b>${g.progress_percent}%</b></span>`).join('')}</div>` : ''}</div>
      <div class="hx-body">
        <div class="row between"><span class="eyebrow">Identidade · o critério de tudo</span><button class="btn sm" data-a="identityEdit">${ic('edit', 13)} Editar</button></div>
        <p class="gl-who">${id.who_i_am ? esc(id.who_i_am) : '<span class="muted">Quem você é? Escreva em uma frase.</span>'}</p>
        <div class="gl-id"><div><div class="flabel mb8 good">O que eu sustento</div><div class="row wrap" style="gap:6px">${id.i_sustain.map(x => `<span class="chip gl-sus">${ic('check', 12, 2.6)} ${esc(x)}</span>`).join('') || '<span class="small dim">—</span>'}</div></div>
          <div><div class="flabel mb8 bad">O que eu rejeito</div><div class="row wrap" style="gap:6px">${id.i_reject.map(x => `<span class="chip gl-rej">${ic('x', 12, 2.6)} ${esc(x)}</span>`).join('') || '<span class="small dim">—</span>'}</div></div></div>
      </div>
      <div class="gl-week">
        <div class="row between"><span class="eyebrow">Semana de ${fmtShort(ws)}</span><button class="iconbtn" data-a="weekEdit" aria-label="Editar prioridades da semana">${ic('edit', 14)}</button></div>
        ${prio.length ? prio.map((g, i) => `<div class="gl-prio" style="--c:${AREA_COLORS[g.area] || '#94a3b8'}"><b>${i + 1}</b><div style="flex:1;min-width:0"><div class="small lbl gl-t">${esc(g.title)}</div><div class="hb-bar" style="max-width:none"><i style="width:${g.progress_percent}%;background:var(--c)"></i></div></div><span class="small muted">${g.progress_percent}%</span></div>`).join('') : `<p class="small muted mt8">Escolha até ${RULES.maxWeeklyPriorities || 3} metas para focar esta semana.</p>`}
        ${wk.focus ? `<div class="bar-accent small mt12">${esc(wk.focus)}</div>` : ''}
        ${wk.review && wk.review.reviewed_at ? `<div class="small good mt12">${ic('check', 13, 2.6)} Semana revisada</div>` : `<button class="btn sm pri mt12" data-a="weekReview" data-w="${ws}">Revisar esta semana · +20 XP</button>`}
        ${last && !last.review.reviewed_at ? `<button class="btn sm mt8" data-a="weekReview" data-w="${last.week_start}">Revisar semana passada</button>` : ''}
      </div>
    </div>
  </div>
  <div class="tabs mt16" style="max-width:420px">${[['active', 'Ativas'], ['achieved', 'Alcançadas'], ['all', 'Todas']].map(([k, l]) => `<button class="${UI.gTab === k ? 'on' : ''}" data-a="gTab" data-v="${k}">${l} · ${k === 'all' ? S.goals.length : S.goals.filter(g => g.status === k).length}</button>`).join('')}</div>
  ${goals.length ? `<div class="col" style="gap:16px">${goals.map(goalCard).join('')}</div>` : `<div class="card">${empty('target', 'Nenhuma meta aqui', 'Comece por uma meta específica e observável, com prazo. Depois quebre em ações.', `<button class="btn pri" data-a="goalNew">${ic('plus', 16)} Nova meta</button>`)}</div>`}`;
};
// onde a meta deveria estar hoje, pelo tempo entre a criação e o prazo
function goalPace(g) {
  if (g.status !== 'active' || !g.target_date || !g.created_at) return null;
  const s0 = tsDay(Date.parse(g.created_at)), tot = diffDays(s0, g.target_date);
  if (tot <= 0) return null;
  const t = clamp(diffDays(s0, today()) / tot * 100, 0, 100);
  return { t, ok: g.progress_percent >= t - 5 };
}
function goalCard(g) {
  const days = g.target_date ? diffDays(today(), g.target_date) : null, m = g.metric;
  const st = { todo: 'A fazer', doing: 'Fazendo', done: 'Feita' };
  const pace = goalPace(g);
  return `<div class="card hl gl-card" style="--c:${AREA_COLORS[g.area] || '#94a3b8'}">
    <div class="row between wrap"><div class="row wrap" style="gap:6px">${areaTag(g.area)}${g.status === 'achieved' ? '<span class="tag good">alcançada</span>' : g.status === 'dropped' ? '<span class="tag">deixada de lado</span>' : ''}${days !== null && g.status === 'active' ? `<span class="tag ${days < 0 ? 'bad' : ''}">${days < 0 ? `prazo passou há ${-days}d` : `faltam ${days}d · ${fmtD(g.target_date)}`}</span>` : ''}</div>
      <div class="row"><button class="btn sm" data-a="goalPlan" data-id="${g.id}">${ic('list', 13)} Plano de ação</button><button class="iconbtn" data-a="goalEdit" data-id="${g.id}" aria-label="Editar">${ic('edit', 15)}</button><button class="iconbtn" data-a="goalDel" data-id="${g.id}" aria-label="Apagar">${ic('trash', 15)}</button></div></div>
    <div class="gl-head"><div style="min-width:0"><h3>${esc(g.title)}</h3>${g.why ? `<p class="small muted">Por quê: ${esc(g.why)}</p>` : ''}</div><div class="gl-pct">${countUp(g.progress_percent)}<small>%</small></div></div>
    <div class="gl-track"><i style="width:${g.progress_percent}%"></i>${pace ? `<b style="left:${pace.t}%" title="Pelo prazo, o esperado hoje é ${Math.round(pace.t)}%"><span>hoje</span></b>` : ''}</div>
    <div class="row wrap small mt12" style="gap:8px">${m.target != null ? `<span class="muted">Métrica:</span><b>${m.current ?? m.start ?? 0}</b><span class="muted">de ${m.target} ${esc(m.unit)}</span>${g.status === 'active' ? `<button class="btn sm" data-a="goalMetric" data-id="${g.id}">Atualizar</button>` : ''}` : `<span class="muted">${g.actions_done} de ${g.actions_total} ações feitas</span>`}${pace ? `<span class="tag ${pace.ok ? 'good' : 'bad'}" style="margin-left:auto">${pace.ok ? 'no ritmo' : 'atrás do ritmo'}</span>` : ''}</div>
    <div class="section-label" style="margin-top:16px">Ações do plano</div>
    ${g.actions.length ? g.actions.map(a => `<div class="item ga-item ${a.status === 'done' ? 'done' : ''}">
      <button class="check ${a.status === 'done' ? 'on' : ''}" data-a="actToggle" data-g="${g.id}" data-id="${a.id}" data-s="${a.status}">${ic('check', 16, 3)}</button>
      <div style="flex:1;min-width:0"><div class="lbl">${esc(a.title)}</div><div class="tiny muted">${a.how ? esc(a.how) + ' · ' : ''}${a.due_day ? fmtD(a.due_day) : 'sem data'}${S.blocks.some(b => b.actionId === a.id) ? ' · na rotina' : ''}</div></div>
      ${a.status !== 'done' ? `<button class="chip ${a.status === 'doing' ? 'acc' : ''}" data-a="actDoing" data-g="${g.id}" data-id="${a.id}" data-s="${a.status}">${st[a.status]}</button><button class="iconbtn" title="Levar para a rotina" data-a="actSchedule" data-g="${g.id}" data-id="${a.id}">${ic('clock', 15)}</button>` : ''}
      <button class="iconbtn" data-a="actDel" data-g="${g.id}" data-id="${a.id}" aria-label="Remover">${ic('x', 14)}</button></div>`).join('') : '<div class="small muted">Nenhuma ação ainda. O que é o próximo passo concreto?</div>'}
    ${g.status === 'active' ? `<div class="row wrap mt12"><button class="btn sm" data-a="actNew" data-g="${g.id}">${ic('plus', 13)} Ação</button><button class="btn sm" data-a="goalHabit" data-g="${g.id}">${ic('checksq', 13)} Hábito que sustenta</button><button class="btn sm pri" data-a="goalAchieve" data-id="${g.id}">${ic('trophy', 13)} Alcancei</button><button class="btn sm" data-a="goalDrop" data-id="${g.id}">Deixar de lado</button></div>` : `<button class="btn sm mt12" data-a="goalReopen" data-id="${g.id}">Reabrir</button>`}
    ${(g.habits.length || g.routine_blocks.length) ? `<div class="row wrap mt12" style="gap:6px">${g.habits.map(h => `<a class="chip" href="#/checklist">${ic('checksq', 12)} ${esc(h.label)}</a>`).join('')}${g.routine_blocks.map(b => `<a class="chip" href="#/routine">${ic('clock', 12)} ${esc(b.name)} · ${b.weekdays.map(d => DOW_S[d]).join(', ')} ${b.start}</a>`).join('')}</div>` : ''}
  </div>`;
}
A.gTab = el => { UI.gTab = el.dataset.v; render(); };
const goalById = id => S.goals.find(g => g.id === id);
A.goalNew = () => goalForm();
A.goalEdit = el => goalForm(goalById(el.dataset.id));
function goalForm(g) {
  const e = g || { title: '', area: 'personal', why: '', target_date: '', metric: {}, action_plan: {} };
  const ap = e.action_plan || {};
  const m = openModal(`${mhead(g ? 'Editar meta' : 'Nova meta', 'Específica, observável e com prazo.')}
    <div class="field"><label>Meta</label><input class="input" name="title" value="${esc(e.title)}" placeholder="Ex: correr uma meia maratona" autofocus></div>
    <div class="field"><label>Área da vida</label>${seg('area', Object.entries(S.lifeAreas), e.area)}</div>
    <div class="field"><label>Por quê</label><input class="input" name="why" value="${esc(e.why)}" placeholder="O motivo que vai te segurar nos dias difíceis"></div>
    <div class="grid g2"><div class="field"><label>Prazo</label><input class="input" type="date" name="target_date" value="${e.target_date || ''}"></div><div class="field"><label>Unidade da métrica <span class="dim">(opcional)</span></label><input class="input" name="metric_unit" value="${esc(e.metric.unit || '')}" placeholder="km, R$, livros…"></div></div>
    <div class="grid g3"><div class="field"><label>Começo</label><input class="input" type="number" step="any" name="metric_start" value="${e.metric.start ?? ''}"></div><div class="field"><label>Alvo</label><input class="input" type="number" step="any" name="metric_target" value="${e.metric.target ?? ''}"></div><div class="field"><label>Atual</label><input class="input" type="number" step="any" name="metric_current" value="${e.metric.current ?? ''}"></div></div>
    <details ${g ? '' : 'open'} class="card" style="padding:14px;margin-bottom:14px"><summary class="lbl" style="cursor:pointer">Plano de ação <span class="small muted">(os 6 campos)</span></summary><div class="mt12">${planFields(ap)}</div></details>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${g ? 'Salvar' : 'Criar meta'}</button></div>`, { wide: true, sticky: true });
  m.querySelector('#sv').onclick = () => {
    const title = fval(m, 'title'); if (!title) return m.querySelector('[name=title]').focus();
    const num = n => { const v = fval(m, n); return v === '' ? undefined : Number(v); };
    const body = { title, area: segVal(m, 'area'), why: fval(m, 'why'), target_date: fval(m, 'target_date') || undefined, metric_unit: fval(m, 'metric_unit'), metric_start: num('metric_start'), metric_target: num('metric_target'), metric_current: num('metric_current'), ...planValues(m) };
    act(g ? 'PATCH' : 'POST', g ? `/api/goals/${g.id}` : '/api/goals', body, g ? 'Meta atualizada' : `Meta criada: <b>${esc(title)}</b>`).then(closeModal).catch(() => {});
  };
}
const PLAN_FIELDS = [['obstacles', 'Possíveis dificuldades', 'O que pode atrapalhar'], ['short_term_benefits', 'Benefícios a curto prazo', 'Ganho imediato'], ['mid_term_benefits', 'Benefícios a médio prazo', 'Ganho acumulado'], ['if_then_plan', 'Se acontecer X, farei Y', 'Como vou lidar comigo mesmo diante do obstáculo, sem autocrítica'], ['expected_feeling', 'Como vou me sentir ao concluir?', 'Emoção ou sensação esperada']];
const planFields = ap => PLAN_FIELDS.map(([k, l, p]) => `<div class="field"><label>${l}</label><textarea class="input" name="${k}" rows="2" style="min-height:58px" placeholder="${p}">${esc(ap[k] || '')}</textarea></div>`).join('');
const planValues = m => Object.fromEntries(PLAN_FIELDS.map(([k]) => [k, fval(m, k)]));
A.goalPlan = el => {
  const g = goalById(el.dataset.id), ap = g.action_plan;
  const m = openModal(`${mhead('Plano de ação', esc(g.title))}
    <div class="grid g2">${PLAN_FIELDS.map(([k, l]) => `<div class="card" style="padding:12px"><div class="flabel mb8">${l}</div><div class="small" style="white-space:pre-wrap">${ap[k] ? esc(ap[k]) : '<span class="dim">—</span>'}</div></div>`).join('')}<div class="card" style="padding:12px"><div class="flabel mb8">Ações</div>${g.actions.map(a => `<div class="small ${a.status === 'done' ? 'muted' : ''}">${a.status === 'done' ? '✓' : '•'} ${esc(a.title)}${a.due_day ? ` · ${fmtD(a.due_day)}` : ''}</div>`).join('') || '<span class="dim small">—</span>'}</div></div>
    <div class="row mt16" style="justify-content:flex-end"><button class="btn" id="pr">Imprimir</button><button class="btn pri" id="ed">${ic('edit', 14)} Editar plano</button></div>`, { wide: true });
  m.querySelector('#ed').onclick = () => { closeModal(); goalForm(g); };
  m.querySelector('#pr').onclick = () => window.print();
};
A.goalDel = el => { const g = goalById(el.dataset.id); confirmBox('Apagar meta?', `"${esc(g.title)}" e suas ações serão apagadas. Hábitos e blocos de rotina ligados continuam, só perdem o vínculo.`, 'Apagar', () => act('DELETE', `/api/goals/${g.id}`)); };
A.goalAchieve = el => act('POST', `/api/goals/${el.dataset.id}/achieve`).then(() => sound('prestige'));
A.goalDrop = el => confirmBox('Deixar a meta de lado?', 'Sem perder XP: metas mudam, e tudo bem. Dá para reabrir depois.', 'Deixar de lado', () => act('POST', `/api/goals/${el.dataset.id}/drop`), false);
A.goalReopen = el => act('POST', `/api/goals/${el.dataset.id}/reopen`);
A.goalMetric = el => {
  const g = goalById(el.dataset.id);
  const m = openModal(`${mhead('Atualizar métrica', esc(g.title))}<div class="field"><label>Valor atual (${esc(g.metric.unit)})</label><input class="input" type="number" step="any" name="v" value="${g.metric.current ?? ''}" autofocus></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`);
  m.querySelector('#sv').onclick = () => act('PATCH', `/api/goals/${g.id}`, { metric_current: Number(fval(m, 'v')) }, 'Métrica atualizada').then(closeModal).catch(() => {});
};
A.actNew = el => {
  const m = openModal(`${mhead('Nova ação', esc(goalById(el.dataset.g).title))}<div class="field"><label>O quê</label><input class="input" name="title" placeholder="Próximo passo concreto" autofocus></div><div class="field"><label>Como <span class="dim">(opcional)</span></label><input class="input" name="how" placeholder="Onde, com o quê, quanto"></div><div class="field"><label>Quando</label><input class="input" type="date" name="due" style="max-width:200px"></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Adicionar</button></div>`);
  m.querySelector('#sv').onclick = () => { const title = fval(m, 'title'); if (!title) return; act('POST', `/api/goals/${el.dataset.g}/actions`, { title, how: fval(m, 'how'), due_day: fval(m, 'due') || undefined }).then(closeModal).catch(() => {}); };
};
A.actToggle = el => act('PATCH', `/api/goals/${el.dataset.g}/actions/${el.dataset.id}`, { status: el.dataset.s === 'done' ? 'todo' : 'done' });
A.actDoing = el => act('PATCH', `/api/goals/${el.dataset.g}/actions/${el.dataset.id}`, { status: el.dataset.s === 'doing' ? 'todo' : 'doing' });
A.actDel = el => act('DELETE', `/api/goals/${el.dataset.g}/actions/${el.dataset.id}`);
A.actSchedule = el => {
  const g = goalById(el.dataset.g), a = g.actions.find(x => x.id === el.dataset.id);
  const m = openModal(`${mhead('Levar para a rotina', `${esc(a.title)} · ${esc(g.title)}`)}
    <div class="field"><label>Em quais dias</label>${seg('days', [1, 2, 3, 4, 5, 6, 0].map(d => [d, DOW_S[d]]), [], true)}</div>
    <div class="row"><div class="field" style="flex:1"><label>Começa</label><input class="input" type="time" name="start" value="19:00"></div><div class="field" style="flex:1"><label>Termina</label><input class="input" type="time" name="end" value="20:00"></div></div>
    <div class="field"><label>Categoria</label>${seg('cat', CATS, 'estudo')}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${ic('clock', 14)} Criar bloco</button></div>`);
  m.querySelector('#sv').onclick = () => { const days = segVal(m, 'days').map(Number); if (!days.length) return toast('Escolha pelo menos um dia.'); act('POST', `/api/goals/${g.id}/actions/${a.id}/schedule`, { weekdays: days, start: fval(m, 'start'), end: fval(m, 'end'), category: CAT_API[segVal(m, 'cat')] }, 'Bloco criado na rotina').then(closeModal).catch(() => {}); };
};
A.goalHabit = el => {
  const g = goalById(el.dataset.g);
  const m = openModal(`${mhead('Hábito que sustenta a meta', esc(g.title))}<div class="field"><label>Hábito</label><input class="input" name="label" placeholder="Ex: correr 30 min" autofocus></div><div class="field"><label>Frequência</label>${seg('freq', [['daily', 'Todo dia'], ['xweek', 'X por semana'], ['days', 'Dias fixos']], 'daily')}</div><div class="field"><label>Dias <span class="dim">(para dias fixos)</span></label>${seg('days', DOW_S.map((d, i) => [i, d]), [1, 3, 5], true)}</div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Criar hábito</button></div>`);
  m.querySelector('#sv').onclick = () => { const label = fval(m, 'label'); if (!label) return; const f = segVal(m, 'freq'); act('POST', `/api/goals/${g.id}/habits`, { label, frequency: FREQ_API[f], weekdays: f === 'days' ? segVal(m, 'days').map(Number) : undefined, times_per_week: f === 'xweek' ? 3 : undefined }, 'Hábito criado no checklist').then(closeModal).catch(() => {}); };
};
A.identityEdit = () => {
  const id = S.user.identity;
  const m = openModal(`${mhead('Identidade', 'Quem eu sou, o que eu sustento e o que eu rejeito. É o critério das metas.')}<div class="field"><label>Quem eu sou</label><textarea class="input" name="who" rows="2" style="min-height:60px">${esc(id.who_i_am)}</textarea></div><div class="field"><label>O que eu sustento <span class="dim">(um por linha)</span></label><textarea class="input" name="sus" rows="4">${esc(id.i_sustain.join('\n'))}</textarea></div><div class="field"><label>O que eu rejeito <span class="dim">(um por linha)</span></label><textarea class="input" name="rej" rows="4">${esc(id.i_reject.join('\n'))}</textarea></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`);
  const lines = n => fval(m, n).split('\n').map(x => x.trim()).filter(Boolean);
  m.querySelector('#sv').onclick = () => act('PUT', '/api/identity', { who_i_am: fval(m, 'who'), i_sustain: lines('sus'), i_reject: lines('rej') }, 'Identidade salva').then(closeModal).catch(() => {});
};
A.weekEdit = () => {
  const ws = weekStart(today()), wk = (S.weeks || []).find(w => w.week_start === ws) || { priorities: [], focus: '' };
  const act_ = S.goals.filter(g => g.status === 'active');
  const m = openModal(`${mhead('Prioridades da semana', 'No máximo 3 metas. Menos é mais.')}<div class="col">${act_.map(g => `<label class="item" style="cursor:pointer"><input type="checkbox" value="${g.id}" ${wk.priorities.includes(g.id) ? 'checked' : ''} style="accent-color:var(--accent);width:18px;height:18px"><span class="lbl" style="flex:1">${esc(g.title)}</span>${areaTag(g.area)}</label>`).join('') || '<p class="muted">Crie uma meta primeiro.</p>'}</div><div class="field mt16"><label>Foco da semana <span class="dim">(opcional)</span></label><input class="input" name="focus" value="${esc(wk.focus)}" placeholder="Uma frase que guia a semana"></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`);
  m.querySelector('#sv').onclick = () => { const p = [...m.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value); if (p.length > 3) return toast('No máximo 3 prioridades.'); act('PUT', `/api/weeks/${ws}`, { priorities: p, focus: fval(m, 'focus') }, 'Semana definida').then(closeModal).catch(() => {}); };
};
A.weekReview = el => {
  const w = el.dataset.w;
  const m = openModal(`${mhead('Revisão semanal', `Semana de ${fmtShort(w)} · vale +20 XP`)}<div class="field"><label>O que avançou</label><textarea class="input" name="a" rows="3" autofocus></textarea></div><div class="field"><label>O que travou</label><textarea class="input" name="b" rows="3"></textarea></div><div class="field"><label>O que ajustar</label><textarea class="input" name="c" rows="3"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar revisão</button></div>`, { sticky: true });
  m.querySelector('#sv').onclick = () => act('POST', `/api/weeks/${w}/review`, { went_well: fval(m, 'a'), got_stuck: fval(m, 'b'), adjust: fval(m, 'c') }, 'Revisão salva').then(closeModal).catch(() => {});
};

/* ============ VISION BOARD ============ */
UI.vYear = UI.vYear || null;
ROUTES['vision-board'] = () => {
  const cur = +today().slice(0, 4), y = UI.vYear || cur;
  const years = [...new Set([cur, cur + 1, ...S.vision.map(v => v.year)])].sort();
  const items = S.vision.filter(v => v.year === y).sort((a, b) => a.position - b.position);
  return `
  ${head('Meus objetivos', 'Vision board', `<button class="btn pri" data-a="visNew">${ic('plus', 16)} Adicionar</button>`, 'vision-board')}
  <div class="row wrap mb12">${years.map(x => `<button class="chip ${x === y ? 'on' : ''}" data-a="vYear" data-v="${x}">${x}</button>`).join('')}</div>
  ${items.length ? vbWrap(items) : `<div class="card">${empty('image', `Quadro de ${y} em branco`, 'Adicione imagens, frases e textos que representam suas metas. Cada imagem pede uma legenda: o que ela significa para você?', `<button class="btn pri" data-a="visNew">${ic('plus', 16)} Adicionar</button>`)}</div>`}`;
};
// tudo ou nada: o quadro só aparece quando todas as fotos carregaram (ou desistiram depois das tentativas).
// Enquanto isso, um carregando só, com a contagem. Fotos já vistas (VB_OK) não fazem o carregando voltar a cada render.
const VB_OK = new Set();
function vbWrap(items) {
  const srcs = items.filter(v => v.kind === 'image').map(v => mu(v.image)), wait = srcs.some(x => !VB_OK.has(x));
  const sk = [62, 40, 52, 46, 58, 38].map(h => `<i style="height:${h * 3}px"></i>`).join('');
  return `<div class="vb-wrap${wait ? ' wait' : ''}">${wait ? `<div class="vb-load" role="status" aria-live="polite"><div class="vb-sk">${sk}</div><div class="vb-pill"><span class="vb-spin"></span>Carregando o quadro <b id="vbN">0 de ${srcs.length}</b></div></div>` : ''}<div class="vboard">${items.map(visCard).join('')}</div></div>`;
}
function vbCheck() {
  const w = $('.vb-wrap.wait'); if (!w) return;
  const imgs = [...w.querySelectorAll('.vboard img')], done = imgs.filter(i => i.classList.contains('img-ok') || i.classList.contains('img-fail'));
  const n = $('#vbN'); if (n) n.textContent = `${done.length} de ${imgs.length}`;
  if (done.length < imgs.length) return;
  imgs.forEach(i => { if (i.classList.contains('img-ok')) VB_OK.add(i.getAttribute('src').replace(/[?&]r=\d+$/, '')); });
  vbShow(w);
}
const vbShow = w => { w.classList.remove('wait'); w.classList.add('vb-in'); w.querySelector('.vb-load')?.remove(); };
['load', 'error'].forEach(ev => document.addEventListener(ev, e => { if (e.target.tagName === 'IMG' && e.target.closest('.vb-wrap.wait')) setTimeout(vbCheck, 0); }, true));
// rede ruim: depois de 40 s mostra o que tiver (as que falharam ficam com "Tentar de novo")
const _renderVb = render;
render = function () { _renderVb(); const w = $('.vb-wrap.wait'); if (w) { vbCheck(); setTimeout(() => { if (w.isConnected && w.classList.contains('wait')) vbShow(w); }, 40000); } };

function visCard(v) {
  const g = v.goal_id && goalById(v.goal_id), c = AREA_COLORS[v.area] || '#94a3b8';
  const foot = `<div class="vfoot">${areaTag(v.area)}${g ? `<span class="tag">${ic('target', 11)} ${esc(g.title)}</span>` : ''}</div>`;
  if (v.kind === 'image') return `<div class="vcard" data-a="visEdit" data-id="${v.id}"><img data-msrc="${esc(mu(v.image))}" alt="${esc(v.title)}"><div class="vcap">${v.title ? `<b>${esc(v.title)}</b>` : ''}${v.text ? `<p>${esc(v.text)}</p>` : ''}${foot}</div></div>`;
  if (v.kind === 'quote') return `<div class="vcard vq" data-a="visEdit" data-id="${v.id}" style="background:linear-gradient(160deg,${c}33,rgba(22,22,26,.85))"><div class="vcap"><p class="q">“${esc(v.text)}”</p>${v.author ? `<div class="small muted">${esc(v.author)}</div>` : ''}${foot}</div></div>`;
  return `<div class="vcard vt" data-a="visEdit" data-id="${v.id}" style="border-top:3px solid ${c}"><div class="vcap">${v.title ? `<b style="font-size:17px">${esc(v.title)}</b>` : ''}<p>${esc(v.text)}</p>${foot}</div></div>`;
}
A.vYear = el => { UI.vYear = +el.dataset.v; render(); };
A.visNew = () => visForm();
A.visEdit = el => visForm(S.vision.find(v => v.id === el.dataset.id));
function visForm(v) {
  const e = v || { kind: 'image', title: '', text: '', author: '', area: 'personal', goal_id: '', year: UI.vYear || +today().slice(0, 4), image: '' };
  let dataUrl = null;
  const m = openModal(`${mhead(v ? 'Editar item' : 'Novo item', 'O vision board ilustra metas que você já tem.')}
    <div class="field"><label>Tipo</label>${seg('kind', [['image', 'Imagem'], ['quote', 'Frase'], ['text', 'Texto']], e.kind)}</div>
    <div class="fk" data-k="image"><div class="field"><label>Imagem</label><div class="row"><label class="btn sm">${ic('upload', 13)} Enviar do computador<input type="file" accept="image/*" id="vf" hidden></label><span class="small muted">ou cole um link:</span></div><input class="input mt8" name="url" placeholder="https://…" value="${e.image && !String(e.image).startsWith('/media/') ? esc(e.image) : ''}"><img id="vp" src="${esc(mu(e.image) || '')}" style="max-width:100%;max-height:200px;border-radius:12px;margin-top:10px;${e.image ? '' : 'display:none'}"></div></div>
    <div class="field"><label class="fl-title">Título <span class="dim">(opcional)</span></label><input class="input" name="title" value="${esc(e.title)}"></div>
    <div class="field"><label class="fl-text">O que esta imagem representa para mim?</label><textarea class="input" name="text" rows="3">${esc(e.text)}</textarea></div>
    <div class="field fk" data-k="quote"><label>Autor</label><input class="input" name="author" value="${esc(e.author)}"></div>
    <div class="grid g2"><div class="field"><label>Ano do quadro</label><input class="input" type="number" name="year" value="${e.year}"></div><div class="field"><label>Meta ligada <span class="dim">(opcional)</span></label><select class="input" name="goal"><option value="">Nenhuma</option>${S.goals.filter(g => g.status !== 'dropped').map(g => `<option value="${g.id}" ${g.id === e.goal_id ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div></div>
    <div class="field"><label>Área</label>${seg('area', Object.entries(S.lifeAreas), e.area)}</div>
    <div class="row between">${v ? `<div class="row"><button class="btn danger" id="del">${ic('trash', 14)}</button><button class="btn" id="ml" title="Mover para trás">${ic('chevl', 14)}</button><button class="btn" id="mr" title="Mover para frente">${ic('chev', 14)}</button></div>` : '<span></span>'}<div class="row"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${v ? 'Salvar' : 'Adicionar'}</button></div></div>`, { sticky: true });
  const sync = () => { const k = segVal(m, 'kind'); m.querySelectorAll('.fk').forEach(x => x.classList.toggle('hide', x.dataset.k !== k)); m.querySelector('.fl-text').textContent = k === 'image' ? 'O que esta imagem representa para mim?' : k === 'quote' ? 'Frase' : 'Texto'; };
  m.addEventListener('click', ev => { if (ev.target.closest('[data-seg]')) setTimeout(sync); }); sync();
  m.querySelector('#vf').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; dataUrl = await readImage(f, 1400, .82); const p = m.querySelector('#vp'); p.src = dataUrl; p.style.display = ''; };
  m.querySelector('#sv').onclick = () => {
    const kind = segVal(m, 'kind'), url = fval(m, 'url');
    const body = { kind, title: fval(m, 'title'), text: fval(m, 'text'), author: fval(m, 'author'), year: +fval(m, 'year') || +today().slice(0, 4), area: segVal(m, 'area'), goal_id: fval(m, 'goal') || undefined };
    if (kind === 'image') { if (dataUrl) body.image_data_url = dataUrl; else if (url) body.image_url = url; else if (!v || !v.image) return toast('Envie uma imagem ou cole um link.'); }
    if (kind !== 'image' && !body.text) return toast('Escreva o texto.');
    UI.vYear = body.year;
    act(v ? 'PATCH' : 'POST', v ? `/api/vision-board/${v.id}` : '/api/vision-board', body).then(closeModal).catch(() => {});
  };
  if (v) {
    m.querySelector('#del').onclick = () => act('DELETE', `/api/vision-board/${v.id}`).then(closeModal).catch(() => {});
    const move = d => { const list = S.vision.filter(x => x.year === v.year).sort((a, b) => a.position - b.position).map(x => x.id); const i = list.indexOf(v.id), j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; act('PUT', '/api/vision-board/order', { ids: list }).then(closeModal).catch(() => {}); };
    m.querySelector('#ml').onclick = () => move(-1); m.querySelector('#mr').onclick = () => move(1);
  }
}

/* ============ VÍDEOS (curadoria, do projeto foco) ============ */
UI.vid = UI.vid || { tab: null, cats: null, list: null, q: '', loading: false, key: '' };
async function loadVideos(force) {
  const V = UI.vid;
  try {
    if (!V.cats || force) V.cats = await api('GET', '/api/videos/categories');
    if (!V.tab && V.cats.length) V.tab = V.cats[0].id;
    const key = V.q ? 'q:' + V.q : V.tab;
    if (V.key === key && V.list && !force) return;
    V.loading = true;
    V.list = V.q ? await api('GET', '/api/videos/search?limit=60&q=' + encodeURIComponent(V.q)) : V.tab === 'fav' ? await api('GET', '/api/videos/favorites') : V.tab ? await api('GET', '/api/videos/feed?category_id=' + V.tab) : [];
    V.key = key;
  } catch (e) { toast(esc(e.message), 'bad'); } finally { V.loading = false; if (route() === 'videos') render(); }
}
const ago = iso => { const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : d < 365 ? (Math.floor(d / 30) === 1 ? 'há 1 mês' : `há ${Math.floor(d / 30)} meses`) : (Math.floor(d / 365) === 1 ? 'há 1 ano' : `há ${Math.floor(d / 365)} anos`); };
const vidCard = (v, shelf) => `<div class="vid">
      <button class="thumb" data-a="vidPlay" data-id="${v.youtube_id}"><img src="${v.thumbnail}" alt="" loading="lazy"><span class="play">${ic('play', 22)}</span></button>
      <div class="row" style="align-items:flex-start;gap:6px"><div style="flex:1;min-width:0"><div class="lbl small vt2">${esc(v.title)}</div><div class="tiny muted mt8">${shelf ? '' : esc(v.channel) + ' · '}${ago(v.published_at)}${v.watched ? ' · visto' : ''}</div></div><button class="iconbtn" data-a="vidFav" data-id="${v.youtube_id}" data-f="${v.favorite ? 1 : 0}" style="color:${v.favorite ? 'var(--warn)' : 'var(--dim)'}" aria-label="Favoritar">${ic('star', 17)}</button></div>
    </div>`;
// feed da categoria: uma linha por canal, na ordem do vídeo mais recente de cada um
const vidShelves = list => { const by = new Map(); for (const v of list) (by.get(v.channel) || by.set(v.channel, []).get(v.channel)).push(v); return [...by].map(([ch, vs]) => `<section class="vshelf"><div class="vshelf-h"><b>${esc(ch)}</b><span class="tiny muted">${vs.length} vídeo${vs.length === 1 ? '' : 's'}</span></div><div class="vrow">${vs.map(v => vidCard(v, true)).join('')}</div></section>`).join(''); };
ROUTES.videos = () => {
  const V = UI.vid;
  if (!V.cats || V.key !== (V.q ? 'q:' + V.q : V.tab)) setTimeout(() => loadVideos(), 0);
  const tabs = (V.cats || []).map(c => [c.id, c.name]).concat([['fav', '★ Favoritos']]);
  const list = V.list || [];
  return `
  ${head('Curadoria · sem rolagem infinita', 'Vídeos', `<button class="btn" data-a="vidRefresh">${ic('refresh', 15)} Atualizar</button><button class="btn" data-a="vidManage">${ic('list', 15)} Canais</button>`, 'videos')}
  <div class="row mb12" style="gap:10px"><div style="position:relative;flex:1;max-width:420px"><span style="position:absolute;left:12px;top:11px" class="dim">${ic('search', 16)}</span><input class="input" id="vq" placeholder="Buscar em todos os vídeos guardados" value="${esc(V.q)}" style="padding-left:36px"></div>${V.q ? `<button class="btn sm" data-a="vidClear">Limpar</button>` : ''}</div>
  ${V.q ? '' : `<div class="row wrap mb12">${tabs.map(([k, l]) => `<button class="chip ${V.tab === k ? 'on' : ''}" data-a="vidTab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`}
  ${!V.cats || V.loading && !list.length ? loadingBox('Carregando vídeos…') : list.length ? (V.q || V.tab === 'fav' ? `<div class="vgrid">${list.map(v => vidCard(v)).join('')}</div>` : vidShelves(list)) : `<div class="card">${empty('film', V.q ? 'Nada encontrado' : V.tab === 'fav' ? 'Nenhum favorito' : 'Tudo visto por aqui', V.q ? 'Tente outra palavra.' : V.tab === 'fav' ? 'Toque na estrela de um vídeo para guardar aqui.' : 'Você viu tudo desta categoria. Toque em Atualizar para buscar novos vídeos dos canais.')}</div>`}`;
};
A.vidTab = el => { UI.vid.tab = el.dataset.v; UI.vid.list = null; render(); };
A.vidClear = () => { UI.vid.q = ''; UI.vid.list = null; render(); };
document.addEventListener('keydown', e => { if (e.target.id === 'vq' && e.key === 'Enter') { UI.vid.q = e.target.value.trim(); UI.vid.list = null; render(); } });
document.addEventListener('keydown', e => { if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && route() === 'videos' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); const i = $('#vq'); if (i) i.focus(); } });
A.vidPlay = async el => {
  const id = el.dataset.id, v = (UI.vid.list || []).find(x => x.youtube_id === id);
  openModal(`<div class="mhead"><div><h2 style="font-size:16px">${esc(v ? v.title : '')}</h2><p class="small muted">${esc(v ? v.channel : '')}</p></div><button class="iconbtn" data-a="close">${ic('x')}</button></div><div style="position:relative;padding-top:56.25%;border-radius:14px;overflow:hidden;background:#000"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div><div class="row mt12 between"><a class="btn sm" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener">Abrir no YouTube</a><button class="btn sm" id="unw">Não vi ainda</button></div>`, { wide: true });
  try { await api('PUT', `/api/videos/${id}/watched`); if (v) v.watched = true; } catch { }
  const b = $('#unw'); if (b) b.onclick = async () => { await api('DELETE', `/api/videos/${id}/watched`); UI.vid.list = null; closeModal(); render(); };
  const ov = $('#overlay'); if (ov) ov.addEventListener('remove', () => {});
  UI.vid.key = ''; // ao fechar, o feed recarrega sem o vídeo visto
};
A.vidFav = async el => { const id = el.dataset.id, on = el.dataset.f === '1'; try { await api(on ? 'DELETE' : 'PUT', `/api/videos/${id}/favorite`); const v = (UI.vid.list || []).find(x => x.youtube_id === id); if (v) v.favorite = !on; if (UI.vid.tab === 'fav') UI.vid.key = ''; toast(on ? 'Tirado dos favoritos' : 'Nos favoritos'); render(); } catch (e) { toast(esc(e.message), 'bad'); } };
A.vidRefresh = async () => {
  toast('Buscando vídeos novos…');
  try { const r = await api('POST', '/api/videos/refresh'); const d = r.data; toast(d.failed ? `${d.ok} canais atualizados, ${d.failed} falharam (o YouTube pode estar bloqueando este servidor)` : `${d.ok} canais atualizados`, d.failed && !d.ok ? 'bad' : undefined); await loadVideos(true); }
  catch (e) { toast(esc(e.message), 'bad'); }
};
A.vidManage = async () => {
  const cats = UI.vid.cats = await api('GET', '/api/videos/categories');
  const m = openModal(`${mhead('Canais da curadoria', 'Só o que você escolher aparece. Nada de recomendação.')}
    ${cats.map(c => `<div class="card mb12" style="padding:14px"><div class="row between"><b>${esc(c.name)}</b><button class="iconbtn" data-del-cat="${c.id}" title="Apagar categoria">${ic('trash', 14)}</button></div>${c.channels.map(ch => `<div class="row between small" style="padding:5px 0"><span>${esc(ch.name)} <span class="dim">· ${ch.videos} vídeos${ch.last_error ? ' · <span class="bad">falhou ao atualizar</span>' : ''}</span></span><button class="iconbtn" data-del-ch="${ch.id}" title="Remover canal">${ic('x', 14)}</button></div>`).join('') || '<div class="small dim">Sem canais.</div>'}</div>`).join('')}
    <div class="card" style="padding:14px"><div class="flabel mb8">Adicionar canal</div><input class="input" name="ch" placeholder="ID do canal (UC…) ou link youtube.com/channel/UC…"><input class="input mt8" name="nm" placeholder="Nome (opcional)"><div class="row mt8"><select class="input" name="cat" style="flex:1">${cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="__new">+ Nova categoria…</option></select><button class="btn pri" id="addch">Adicionar</button></div><p class="tiny dim mt8">O YouTube identifica canais por um ID que começa com UC. Na página do canal: ver código-fonte e procurar por "channelId".</p></div>`, { wide: true });
  m.querySelectorAll('[data-del-ch]').forEach(b => b.onclick = async () => { await api('DELETE', `/api/videos/channels/${b.dataset.delCh}`); UI.vid.key = ''; A.vidManage(); });
  m.querySelectorAll('[data-del-cat]').forEach(b => b.onclick = () => confirmBox('Apagar categoria?', 'Os canais e vídeos guardados dela também saem.', 'Apagar', async () => { await api('DELETE', `/api/videos/categories/${b.dataset.delCat}`); UI.vid.tab = null; UI.vid.key = ''; await loadVideos(true); }));
  m.querySelector('#addch').onclick = async () => {
    let cat = fval(m, 'cat');
    try {
      if (cat === '__new') { const n = prompt('Nome da nova categoria'); if (!n) return; cat = (await api('POST', '/api/videos/categories', { name: n })).data.id; }
      toast('Adicionando e buscando vídeos…');
      const r = await api('POST', '/api/videos/channels', { category_id: cat, youtube_channel: fval(m, 'ch'), name: fval(m, 'nm') || undefined });
      toast(r.data.ok ? `${esc(r.data.name)}: ${r.data.fetched} vídeos` : `Canal adicionado, mas o YouTube não respondeu agora. Tente Atualizar depois.`);
      UI.vid.key = ''; UI.vid.tab = cat; A.vidManage(); loadVideos(true);
    } catch (e) { toast(esc(e.message), 'bad'); }
  };
};

/* ============ CONTA: e-mail e senha (perfil) ============ */
function accountCard() {
  return `<div class="card"><div class="ctitle"><span>E-mail e senha</span>${ic('lock', 16)}</div>
    <div class="row between mb12"><div style="min-width:0"><div class="lbl" style="overflow-wrap:anywhere">${esc(S.user.email || '')}</div><div class="small muted">É com ele que você entra e recebe os avisos da conta.</div></div></div>
    <div class="col"><button class="btn block" data-a="emailChange">${ic('edit', 14)} Trocar e-mail</button><button class="btn block" data-a="passChange">${ic('key', 14)} Trocar senha</button></div></div>`;
}
A.emailChange = () => {
  const m = openModal(`${mhead('Trocar e-mail', 'Mandamos um link para o endereço novo. O e-mail só muda quando você confirmar.')}
    <div class="field"><label>Novo e-mail</label><input class="input" name="e" type="email" autocomplete="email" autofocus></div>
    <div class="field"><label>Sua senha</label><input class="input" name="p" type="password" autocomplete="current-password"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Enviar link</button></div>`);
  m.querySelector('#sv').onclick = async () => {
    try {
      const r = (await api('POST', '/api/auth/email', { new_email: fval(m, 'e'), password: fval(m, 'p') })).data;
      closeModal();
      if (r.pending) toast('Link enviado para ' + esc(r.email) + '. Abra o e-mail para confirmar.'); else { toast('E-mail alterado'); await refresh(); }
    } catch (e) { toast(esc(e.message), 'bad'); }
  };
};
A.passChange = () => {
  const m = openModal(`${mhead('Trocar senha', 'Mínimo de 8 caracteres.')}
    <div class="field"><label>Senha atual</label><input class="input" name="a" type="password" autocomplete="current-password" autofocus></div>
    <div class="field"><label>Senha nova</label><input class="input" name="n" type="password" autocomplete="new-password" minlength="8"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Trocar</button></div>`);
  m.querySelector('#sv').onclick = async () => {
    try { await api('POST', '/api/auth/password', { current_password: fval(m, 'a'), new_password: fval(m, 'n') }); closeModal(); toast('Senha alterada'); }
    catch (e) { toast(esc(e.message), 'bad'); }
  };
};

/* ============ ACESSO POR API (perfil) ============ */
function apiCard() {
  return `<div class="card"><div class="ctitle"><span>Acesso por API</span>${ic('key', 16)}</div><p class="small muted mb12">Para um agente de IA ou script usar a Forja: crie um token sem validade e envie como <code>Authorization: Bearer …</code>. A lista de rotas está em <a class="acc" href="api" target="_blank">/api</a>.</p><div class="row wrap"><button class="btn sm pri" data-a="tokenNew">${ic('plus', 13)} Criar token de API</button><button class="btn sm" data-a="tokenList">Ver tokens</button></div></div>`;
}
A.tokenNew = () => {
  const m = openModal(`${mhead('Novo token de API', 'Dê um nome para lembrar quem usa.')}<div class="field"><input class="input" name="n" placeholder="Ex: meu-agente" autofocus></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Criar</button></div>`);
  m.querySelector('#sv').onclick = async () => {
    try {
      const r = await api('POST', '/api/auth/tokens', { name: fval(m, 'n') || 'agente' }), t = r.data.token, base = location.origin + BASE;
      openModal(`${mhead('Token criado', 'Copie agora: ele não aparece de novo.')}<textarea class="input" readonly style="min-height:60px;font-family:monospace">${esc(t)}</textarea><div class="flabel mt16 mb8">Teste no terminal</div><textarea class="input" readonly style="min-height:90px;font-family:monospace;font-size:12px">curl -s ${base}/api/dashboard \\\n  -H "Authorization: Bearer ${t}"</textarea><div class="row mt16" style="justify-content:flex-end"><button class="btn" id="cp">Copiar token</button><button class="btn white" data-a="close">Pronto</button></div>`);
      $('#cp').onclick = () => navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('Token copiado'));
    } catch (e) { toast(esc(e.message), 'bad'); }
  };
};
A.tokenList = async () => {
  const list = await api('GET', '/api/auth/tokens');
  const m = openModal(`${mhead('Tokens ativos')}${list.map(t => `<div class="item"><div style="flex:1"><div class="lbl small">${esc(t.name)} ${t.current ? '<span class="tag acc">este navegador</span>' : ''}</div><div class="tiny muted">${t.kind === 'api' ? 'API, sem validade' : 'sessão'} · criado ${new Date(t.created_at).toLocaleDateString('pt-BR')}${t.last_used_at ? ' · usado ' + new Date(t.last_used_at).toLocaleString('pt-BR') : ''}</div></div>${t.current ? '' : `<button class="btn sm danger" data-rev="${t.id}">Revogar</button>`}</div>`).join('')}`);
  m.querySelectorAll('[data-rev]').forEach(b => b.onclick = async () => { await api('DELETE', `/api/auth/tokens/${b.dataset.rev}`); toast('Token revogado'); A.tokenList(); });
};

