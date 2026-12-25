/* ===================== visual 2: Diário, Quests, Desafios, Treinos, Calendário e Egos ===================== */
// Mesmo padrão das telas de Vícios, Início e Metas: um cartão de destaque com anel e números, depois o resto.
const capFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const monthName = (y, mo) => `${capFirst(MES[mo - 1])} ${y}`;

// faixa de dias em bolinhas (mesmo desenho do checklist); fn(dia) devolve { cls, p, tip }
function dayDots(days, fn) {
  const t = today();
  return `<div class="ck-strip dd" style="--n:${days.length}">${days.map(k => {
    const d = parseDay(k), o = fn(k) || {};
    return `<span class="ck-d ${o.cls || 'none'} ${k === t ? 'today' : ''}" style="--p:${o.p || 0}" title="${esc(fmtDay(k))}${o.tip ? ' · ' + esc(o.tip) : ''}"><i>${d.getUTCDate()}</i><b>${DOW_S[d.getUTCDay()][0]}</b></span>`;
  }).join('')}</div>`;
}
const lastDays = n => Array.from({ length: n }, (_, i) => addDays(today(), i - n + 1));
// bloco de data grande à esquerda de uma linha (dia, mês e dia da semana)
const dateBlock = k => { const d = parseDay(k); return `<span class="dblk"><b>${d.getUTCDate()}</b><small>${MES[d.getUTCMonth()].slice(0, 3)}</small><em>${DOW_S[d.getUTCDay()]}</em></span>`; };
const agoDays = k => { const n = diffDays(k, today()); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };

/* ============ DIÁRIO ============ */
function diaryStreak() { let k = today(), n = 0; if (!S.diary[k]) k = addDays(k, -1); while (S.diary[k]) { n++; k = addDays(k, -1); } return n; }
ROUTES.diary = () => {
  const t = today(), mk = UI.diaryMonth || t.slice(0, 7), [y, mo] = mk.split('-').map(Number), tm = t.slice(0, 7);
  const first = `${mk}-01`, dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), off = weekday(first);
  const elapsed = mk === tm ? +t.slice(8) : mk < tm ? dim : 0;
  const written = Array.from({ length: dim }, (_, i) => `${mk}-${pad(i + 1)}`).filter(d => S.diary[d]).length;
  const keys = Object.keys(S.diary).sort().reverse(), lore = keys.filter(d => S.diary[d].lore).length;
  const words = keys.reduce((a, d) => a + String(S.diary[d].text || '').split(/\s+/).filter(Boolean).length, 0);
  const yearCounts = Array.from({ length: 12 }, (_, i) => keys.filter(d => d.startsWith(`${y}-${pad(i + 1)}`)).length), maxY = Math.max(1, ...yearCounts);
  const streak = diaryStreak(), mine = S.diary[t];
  return `
  ${head('Externalizar pensamento · registrar a vida', 'Seu diário', `${modOn('assistant') ? `<button class="btn" data-a="diaryScan" title="Foto de uma página do seu diário de papel: a IA transcreve no diário de hoje">${ic('image', 16)} Escanear</button>` : ''}<button class="btn pri" data-a="diaryWrite" data-d="${t}">${ic('edit', 16)} ${mine ? 'Editar hoje' : 'Escrever hoje'}</button>`, 'diary')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('dy' + mk, elapsed ? written / elapsed : 0, `<div class="hx-eb">${ic('book', 13)} ${esc(capFirst(MES[mo - 1]))}</div><div class="hx-num">${countUp(written)}<small>/${elapsed || dim}</small></div><div class="hx-cap">dias escritos</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">Hoje</div>
        <div class="hx-title">${mine ? `Hoje já está <span class="acc">escrito</span>` : `Hoje ainda está <span class="acc">em branco</span>`}</div>
        ${mine ? `<button class="dy-today mt12" data-a="diaryDay" data-d="${t}">${esc(mine.text)}</button>` : `<div class="small muted mt8">Escrever hoje vale +${RULES.diary} XP. Esqueceu? Dá para voltar até 3 dias, só que aí não pontua.</div>`}
        <hr class="vc-hr"><div class="eyebrow mb8">Últimos 7 dias</div>
        ${dayDots(lastDays(7), k => S.diary[k] ? { cls: 'full', tip: S.diary[k].lore ? 'marco' : 'escrito' } : { cls: 'rest', tip: 'em branco' })}
      </div>
      <div class="hx-stats">
        ${statRow('', 'flame', '#fb923c', `${countUp(streak)} <small>${streak === 1 ? 'dia' : 'dias'}</small>`, 'Escrevendo seguido', streak ? 'não deixe a sequência cair' : 'comece hoje')}
        ${statRow('', 'star', '#facc15', countUp(lore), 'Marcos', 'momentos que você marcou')}
        ${statRow('', 'book', '#60a5fa', countUp(keys.length), 'Entradas', `${words.toLocaleString(LOCALE)} palavras no total`)}
      </div>
    </div>
  </div>
  <div class="grid g2 mt16">
    <div class="card">
      <div class="row between mb12"><button class="iconbtn" data-a="diaryMonth" data-d="-1" aria-label="Mês anterior">${ic('chevl')}</button><b>${monthName(y, mo)}</b><button class="iconbtn" data-a="diaryMonth" data-d="1" aria-label="Próximo mês">${ic('chev')}</button></div>
      <div class="cal dy-cal">${(EN ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']).map(d => `<div class="dh">${d}</div>`).join('')}${'<div class="d out"></div>'.repeat(off)}${Array.from({ length: dim }, (_, i) => { const d = `${mk}-${pad(i + 1)}`, e = S.diary[d]; return `<div class="d ${e ? 'w' : ''} ${d > t ? 'fut' : ''} ${d === t ? 'today' : ''}" data-a="diaryDay" data-d="${d}" title="${e ? 'Ler' : ''}">${i + 1}${e && e.lore ? `<span class="dy-star">${ic('star', 10, 2.4)}</span>` : ''}</div>`; }).join('')}</div>
      <div class="small muted mt12">Escreveu ${written} de ${dim} dias. Toque num dia aceso para reler.</div>
    </div>
    <div class="card">
      <div class="row between"><span class="ctitle" style="margin:0">Ano ${y}</span><span class="small"><b class="vc-big">${sum(yearCounts)}</b> entradas</span></div>
      <div class="xw y12">${yearCounts.map((c, i) => `<div class="xw-c ${y === +t.slice(0, 4) && i === +t.slice(5, 7) - 1 ? 'today' : ''}" title="${esc(capFirst(MES[i]))}: ${c}"><span class="xw-n">${c || ''}</span><div class="xw-bar"><i style="height:${c ? Math.max(6, c / maxY * 100) : 0}%;animation-delay:${i * 40}ms"></i></div><b>${MES[i].slice(0, 3)}</b></div>`).join('')}</div>
      <div class="small muted mt16">Cada barra é um mês. Quanto mais alto, mais dias você parou para pensar no que viveu.</div>
    </div>
  </div>
  <div class="section-label">Entradas recentes</div>
  ${keys.length ? `<div class="card dy-list">${keys.slice(0, 8).map(d => { const e = S.diary[d]; return `<button class="dy-row" data-a="diaryDay" data-d="${d}">${dateBlock(d)}<span class="dy-txt"><span class="row between" style="gap:8px"><b>${esc(fmtDay(d))}</b><span class="tiny muted">${agoDays(d)}</span></span><span class="dy-ex">${esc(e.text)}</span>${e.lore ? `<span class="dy-lore">${ic('star', 12, 2.2)} ${esc(e.lore)}</span>` : ''}</span></button>`; }).join('')}</div>`
    : `<div class="card">${empty('book', 'Nada escrito ainda', 'Escreva o primeiro dia. Ele fica guardado aqui e aceso no calendário.', `<button class="btn pri" data-a="diaryWrite" data-d="${t}">${ic('edit', 16)} Escrever hoje</button>`)}</div>`}`;
};

/* ============ QUESTS ============ */
const QD_COLORS = { facil: '#4ade80', normal: '#60a5fa', dificil: '#fb923c', lendario: '#c084fc' };
function questCard(q) {
  const n = q.steps.length, d = q.steps.filter(s => s.done).length, col = QD_COLORS[q.diff] || '#94a3b8', on = q.status === 'active';
  const dl = q.due ? diffDays(today(), q.due) : null;
  const rep = { once: '', weekly: 'Semanal', monthly: 'Mensal', yearly: 'Anual' }[q.repeat];
  return `<div class="card qc ${on ? '' : 'qdone'}" style="--c:${col}">
    <div class="row between" style="gap:8px"><div class="row wrap" style="gap:6px"><span class="qc-diff">${ic(on ? 'sword' : 'trophy', 13)} ${QUEST_DIFF.find(x => x[0] === q.diff)[1]} · ${RULES.quest[q.diff]} XP</span>${q.cat ? `<span class="tag">${(QUEST_CATS.find(c => c[0] === q.cat) || [, q.cat])[1]}</span>` : ''}${rep ? `<span class="tag">${ic('refresh', 11)} ${rep}</span>` : ''}${on && dl !== null ? `<span class="tag ${dl < 0 ? 'bad' : dl <= 2 ? 'warn' : ''}">${ic('clock', 11)} ${dl < 0 ? `atrasada ${-dl}d` : dl === 0 ? 'vence hoje' : `faltam ${dl}d`}</span>` : ''}</div>
      <button class="iconbtn" data-a="questDel" data-id="${q.id}" aria-label="Excluir ${esc(q.title)}">${ic('trash', 15)}</button></div>
    <div class="qc-main"><div style="flex:1;min-width:0"><h3 class="qc-t">${esc(q.title)}</h3>${q.detail ? `<p class="small muted">${esc(q.detail)}</p>` : ''}</div>${n ? miniRing(d / n, col, 58, `${d}/${n}`) : ''}</div>
    ${n ? `<div class="qc-steps">${q.steps.map((s, i) => `<div class="qc-step ${s.done ? 'done' : ''}"><button class="check ${s.done ? 'on' : ''}" ${on ? `data-a="qStep" data-id="${q.id}" data-i="${i}"` : 'disabled'} aria-label="${s.done ? 'Desmarcar' : 'Marcar'} ${esc(s.t)}">${ic('check', 13, 3)}</button><span>${esc(s.t)}</span></div>`).join('')}</div>` : ''}
    ${on ? `<div class="row mt16" style="gap:8px"><button class="btn pri sm" data-a="qDone" data-id="${q.id}">${ic('check', 14)} Concluir · +${RULES.quest[q.diff]} XP</button><button class="btn sm" data-a="qAbandon" data-id="${q.id}">Abandonar</button></div>`
      : `<div class="qc-won mt12">${ic('trophy', 14)} Concluída em ${fmtShort(tsDay(q.doneAt))} · +${RULES.quest[q.diff]} XP</div>`}
  </div>`;
}
ROUTES.quests = () => {
  const t = today(), actv = S.quests.filter(q => q.status === 'active'), done = S.quests.filter(q => q.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
  const doneToday = done.filter(q => tsDay(q.doneAt) === t).length, monthDone = done.filter(q => tsDay(q.doneAt).startsWith(t.slice(0, 7))).length;
  const stake = sum(actv.map(q => RULES.quest[q.diff])), earned = sum(done.map(q => RULES.quest[q.diff]));
  const steps = sum(actv.map(q => q.steps.length)), stepsDone = sum(actv.map(q => q.steps.filter(s => s.done).length));
  const due = actv.filter(q => q.due).sort((a, b) => a.due.localeCompare(b.due))[0], dl = due ? diffDays(t, due.due) : 0;
  const rings = actv.slice(0, 4).map(q => ({ pct: q.steps.length ? q.steps.filter(s => s.done).length / q.steps.length : 0, color: QD_COLORS[q.diff], label: q.title }));
  const list = UI.qTab === 'active' ? actv : done;
  const btns = `<button class="btn" data-a="questGen">${ic('sparkle', 16)} Gerar quest</button><button class="btn pri" data-a="questNew">${ic('plus', 16)} Nova quest</button>`;
  return `
  ${head(`Quests · ${doneToday} feita${doneToday === 1 ? '' : 's'} hoje`, 'Saia da zona de conforto', btns, 'quests')}
  <div class="card hero">
    <div class="hx">
      ${multiRing('qs', rings, `<div class="hx-num">${countUp(actv.length)}</div><div class="hx-cap">${actv.length === 1 ? 'quest ativa' : 'quests ativas'}</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">Em jogo</div>
        <div class="hx-title">${actv.length ? `<span class="acc">${countUp(stake)}</span> XP esperando por você` : 'Nenhuma quest em andamento'}</div>
        <div class="small muted mt8">${actv.length ? 'O XP vem da dificuldade. Cada anel é uma quest ativa, na cor da dificuldade, e enche conforme os passos.' : 'Crie um desafio que te tire da zona de conforto, ou peça uma sugestão. O XP vem da dificuldade.'}</div>
        <div class="row wrap mt12" style="gap:6px">${steps ? `<span class="chip"><b class="acc">${stepsDone}/${steps}</b> passos feitos</span>` : ''}${QUEST_DIFF.map(([k, l]) => `<span class="chip"><span class="dot" style="background:${QD_COLORS[k]}"></span> ${l} ${RULES.quest[k]}</span>`).join('')}</div>
        ${actv.length ? '' : `<div class="row wrap mt16" style="gap:8px">${btns}</div>`}
      </div>
      <div class="hx-stats">
        ${statRow('', 'trophy', '#facc15', countUp(done.length), 'Concluídas', `+${earned} XP ganhos com quests`)}
        ${statRow('', 'calendar', '#60a5fa', `${countUp(monthDone)} <small>no mês</small>`, 'Ritmo', monthDone ? 'continue saindo da zona' : 'nenhuma concluída este mês')}
        ${due ? statRow('', 'clock', dl < 0 ? '#f87171' : '#fb923c', dl < 0 ? `${-dl}d <small>atrasada</small>` : dl === 0 ? 'Hoje' : `${dl} <small>${dl === 1 ? 'dia' : 'dias'}</small>`, esc(due.title), 'próxima a vencer') : statRow('', 'clock', '#a78bfa', '—', 'Sem prazo', 'nenhuma quest com data')}
      </div>
    </div>
  </div>
  <div class="tabs mt16" style="max-width:380px"><button class="${UI.qTab === 'active' ? 'on' : ''}" data-a="qTab" data-v="active">Ativas · ${actv.length}</button><button class="${UI.qTab === 'done' ? 'on' : ''}" data-a="qTab" data-v="done">Concluídas · ${done.length}</button></div>
  ${list.length ? `<div class="grid g2">${list.map(questCard).join('')}</div>` : `<div class="card">${UI.qTab === 'active' ? empty('sword', 'Nenhuma quest ativa', 'Crie um desafio que te tire da zona de conforto, ou peça uma sugestão.', `<div class="row" style="justify-content:center">${btns}</div>`) : empty('trophy', 'Nada concluído ainda', 'Suas quests concluídas ficam guardadas aqui.')}</div>`}`;
};

/* ============ DESAFIOS ============ */
ROUTES.challenges = () => {
  const c = S.challenge, def = c && CHALLENGES.find(x => x.slug === c.slug), t = today();
  const medals = S.challengesDone.length ? `<div class="section-label">Medalhas</div><div class="ch-medals">${S.challengesDone.map(s => { const d = CHALLENGES.find(x => x.slug === s); return d ? `<span class="ch-medal"><span>${ic('trophy', 18)}</span><b>${esc(d.name)}</b><small>${d.days} dias</small></span>` : ''; }).join('')}</div>` : '';
  if (!c || !def) return `${head('Desafios · um por vez', 'Um desafio com começo e fim', '', 'challenges')}
    <div class="card hero"><div class="ch-pick">
      <span class="hx-ctaic">${ic('flag', 26)}</span>
      <div style="flex:1;min-width:0"><div class="eyebrow">Nenhum desafio ativo</div><div class="hx-title">Escolha um e comece <span class="acc">hoje</span></div><div class="small muted mt8">Cada dia com todas as regras cumpridas vale +${RULES.challengeDay} XP. Ao completar: +${RULES.challengeDone} XP e uma medalha.</div></div>
      <div class="ch-pickn"><b>${S.challengesDone.length}</b><span>${S.challengesDone.length === 1 ? 'medalha' : 'medalhas'}</span></div>
    </div></div>
    <div class="section-label">Escolha um desafio</div>
    <div class="grid g2">${CHALLENGES.map(d => { const got = S.challengesDone.includes(d.slug); return `<div class="card chc ${got ? 'got' : ''}">
      <div class="chc-top"><span class="chc-days"><b>${d.days}</b><small>dias</small></span><div style="flex:1;min-width:0"><h3>${esc(d.name)}</h3><p class="small muted">${esc(d.desc)}</p></div>${got ? `<span class="tag good">${ic('trophy', 11)} concluído</span>` : ''}</div>
      <div class="chc-rules">${d.rules.map(r => `<span>${ic('check', 13, 2.6)} ${esc(r)}</span>`).join('')}</div>
      <button class="btn pri mt16" data-a="chStart" data-s="${d.slug}">${ic('play', 13)} Começar hoje</button></div>`; }).join('')}</div>${medals}`;
  const dayN = clamp(diffDays(c.start, t) + 1, 1, def.days), doneN = chDaysDone(c), left = def.days - doneN;
  const checks = c.checks[t] || def.rules.map(() => false), todayN = checks.filter(Boolean).length, allToday = todayN === def.rules.length;
  const end = addDays(c.start, def.days - 1);
  return `${head(`Desafio ativo · dia ${dayN} de ${def.days}`, esc(def.name), `<button class="btn" data-a="chQuit">Desistir</button>`, 'challenges')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('ch' + c.slug, doneN / def.days, `<div class="hx-eb">${ic('flag', 13)} dia ${dayN}</div><div class="hx-num">${countUp(doneN)}<small>/${def.days}</small></div><div class="hx-cap">dias cumpridos</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">${esc(def.desc)}</div>
        <div class="hx-title">${left ? `${left === 1 ? 'Falta' : 'Faltam'} <span class="acc">${left}</span> ${left === 1 ? 'dia' : 'dias'} para a medalha` : `Medalha <span class="acc">garantida</span>`}</div>
        <div class="row wrap mt12" style="gap:6px"><span class="chip">${ic('calendar', 13)} termina em ${fmtShort(end)}</span><span class="chip"><b class="acc">+${RULES.challengeDone}</b> XP ao completar</span></div>
        <hr class="vc-hr"><div class="eyebrow mb8">Os ${def.days} dias</div>
        <div class="ch-days" style="--n:${Math.min(def.days, 15)}">${Array.from({ length: def.days }, (_, i) => { const k = addDays(c.start, i), a = c.checks[k], ok = a && a.length && a.every(Boolean), past = diffDays(k, t) > 0; return `<span class="${ok ? 'ok' : past ? 'miss' : k === t ? 'today' : ''}" title="${esc(fmtShort(k))}${ok ? ' · cumprido' : past ? ' · não cumprido' : ''}">${i + 1}</span>`; }).join('')}</div>
        <div class="vc-legend"><span><i class="cur"></i>Cumprido</span><span><i class="bad"></i>Ficou de fora</span><span><i class="today"></i>Hoje</span></div>
      </div>
      <div class="hx-streak ch-today ${allToday ? 'on' : ''}">
        ${miniRing(todayN / def.rules.length, allToday ? 'var(--good)' : 'var(--accent)', 96, `${todayN}/${def.rules.length}`)}
        <div class="lbl mt12">Regras de hoje</div>
        <div class="tiny muted">${allToday ? `Dia cumprido · +${RULES.challengeDay} XP` : `Todas valem +${RULES.challengeDay} XP`}</div>
      </div>
    </div>
  </div>
  <div class="section-label">Regras de hoje</div>
  <div class="card">${def.rules.map((r, i) => `<div class="item hb ${checks[i] ? 'done' : ''}"><button class="check ${checks[i] ? 'on' : ''}" data-a="chCheck" data-i="${i}" data-id="ch${i}" aria-label="${checks[i] ? 'Desmarcar' : 'Marcar'} ${esc(r)}">${ic('check', 17, 3)}</button><div class="hb-txt"><div class="lbl">${esc(r)}</div></div></div>`).join('')}</div>
  ${medals}`;
};
const _chCheck = A.chCheck;
A.chCheck = el => { if (!el.classList.contains('on')) { HX.pop = el.dataset.id; if (navigator.vibrate) navigator.vibrate(12); } return _chCheck(el); };

/* ============ TREINOS ============ */
function sheetCard(s, doneW) {
  const n = doneW.filter(x => x.sheetId === s.id).length;
  return `<div class="card wk ${n ? 'did' : ''}">
    <div class="row between" style="gap:8px"><div class="row wrap" style="gap:6px"><span class="tag acc">${esc(s.goal || 'Treino')}</span>${n ? `<span class="tag good">${ic('check', 11, 3)} feita ${n > 1 ? n + '× ' : ''}na semana</span>` : ''}</div><div class="row"><button class="iconbtn" data-a="sheetEdit" data-id="${s.id}" aria-label="Editar ${esc(s.name)}">${ic('edit', 15)}</button><button class="iconbtn" data-a="sheetDel" data-id="${s.id}" aria-label="Excluir ${esc(s.name)}">${ic('trash', 15)}</button></div></div>
    <h3 class="qc-t">${esc(s.name)}</h3>
    <div class="wk-ex">${s.ex.map(e => `<div><span class="wk-ic ${e.kind === 'cardio' ? 'cardio' : ''}">${ic(e.kind === 'cardio' ? 'heart' : 'dumbbell', 13)}</span><span class="wk-n">${esc(e.name)}</span><span class="wk-v">${e.kind === 'cardio' ? `<b>${e.reps}</b> min` : `<b>${e.sets}×${e.reps}</b> · ${e.kg} kg${e.rir !== '' && e.rir != null ? ` · RIR ${e.rir}` : ''}`}</span></div>`).join('')}</div>
    <div class="row between mt16" style="gap:8px"><span class="small muted">${s.ex.length} exercício${s.ex.length === 1 ? '' : 's'}${s.dur ? ` · ~${s.dur} min` : ''}${s.rest ? ` · descanso ${fmtRest(s.rest)}` : ''}</span><button class="btn pri sm" data-a="sessionStart" data-id="${s.id}">${ic('play', 13)} Começar</button></div>
  </div>`;
}
ROUTES.workouts = () => {
  const W = S.workouts, tab = UI.tTab, t = today(), wk = weekStart(t), ses = [...W.sessions].sort((a, b) => b.ts - a.ts);
  const thisW = ses.filter(s => s.day >= wk), lastW = ses.filter(s => s.day >= addDays(wk, -7) && s.day < wk);
  const volW = sum(thisW.map(s => s.volume)), volL = sum(lastW.map(s => s.volume)), minW = sum(thisW.map(s => s.dur || 0));
  const covered = W.sheets.filter(s => thisW.some(x => x.sheetId === s.id)).length, nS = W.sheets.length;
  const daysT = new Set(ses.map(s => s.day)), lastS = ses[0];
  const delta = volL ? Math.round((volW - volL) / volL * 100) : null;
  let body = '';
  if (tab === 'fichas') body = nS ? `<div class="grid g2">${W.sheets.map(s => sheetCard(s, thisW)).join('')}</div>` : `<div class="card">${empty('dumbbell', 'Nenhuma ficha ainda', 'Crie sua primeira ficha de treino e ela aparece aqui.', `<button class="btn pri" data-a="sheetNew">${ic('plus', 16)} Nova ficha</button>`)}</div>`;
  if (tab === 'hist') body = `<div class="card dy-list">${ses.length ? ses.map(s => `<div class="dy-row static">${dateBlock(s.day)}<span class="dy-txt"><span class="row between" style="gap:8px"><b>${esc(s.name)}</b><span class="tag good">+${RULES.workout}</span></span><span class="wk-hist"><span>${ic('clock', 12)} ${s.dur} min</span><span>${ic('list', 12)} ${s.sets.filter(x => x.done).length} ${s.sets.filter(x => x.done).length === 1 ? 'série' : 'séries'}</span>${s.volume > 0 ? `<span>${ic('dumbbell', 12)} ${Math.round(s.volume).toLocaleString(LOCALE)} kg</span>` : ''}</span></span></div>`).join('') : empty('history', 'Sem treinos registrados', 'Comece um treino por uma ficha e ele aparece aqui.')}</div>`;
  if (tab === 'evo') body = evoView();
  return `
  ${head(`${nS} ficha${nS === 1 ? '' : 's'} montada${nS === 1 ? '' : 's'}`, 'Treinos e evolução', `<button class="btn pri" data-a="sheetNew">${ic('plus', 16)} Nova ficha</button>`, 'workouts')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('wk' + wk, nS ? covered / nS : 0, `<div class="hx-eb">${ic('dumbbell', 13)} semana</div><div class="hx-num">${countUp(thisW.length)}</div><div class="hx-cap">${thisW.length === 1 ? 'treino feito' : 'treinos feitos'}</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">Esta semana</div>
        <div class="hx-title">${nS ? `<span class="acc">${covered}</span> de ${nS} ${nS === 1 ? 'ficha feita' : 'fichas feitas'}` : 'Monte sua primeira ficha'}</div>
        <div class="small muted mt8">${lastS ? `Último treino: ${esc(lastS.name)}, ${agoDays(lastS.day)}. O anel fecha quando todas as fichas forem feitas na semana.` : 'Crie uma ficha e comece um treino por ela. Cada treino vale +' + RULES.workout + ' XP.'}</div>
        <hr class="vc-hr"><div class="eyebrow mb8">Últimos 7 dias</div>
        ${dayDots(lastDays(7), k => daysT.has(k) ? { cls: 'full', tip: ses.filter(s => s.day === k).map(s => s.name).join(', ') } : { cls: 'rest', tip: 'sem treino' })}
      </div>
      <div class="hx-stats">
        ${statRow('', 'trend', '#4ade80', `${Math.round(volW).toLocaleString(LOCALE)} <small>kg</small>`, 'Volume na semana', !volW && volL ? `semana passada: ${Math.round(volL).toLocaleString(LOCALE)} kg` : delta === null ? 'sem semana anterior para comparar' : `${delta >= 0 ? '+' : ''}${delta}% contra a semana passada`)}
        ${statRow('', 'clock', '#60a5fa', `${countUp(minW)} <small>min</small>`, 'Tempo treinando', 'nesta semana')}
        ${statRow('', 'trophy', '#facc15', countUp(ses.length), 'Treinos no total', `+${ses.length * RULES.workout} XP com treino`)}
      </div>
    </div>
  </div>
  <div class="tabs mt16"><button class="${tab === 'fichas' ? 'on' : ''}" data-a="tTab" data-v="fichas">Fichas</button><button class="${tab === 'hist' ? 'on' : ''}" data-a="tTab" data-v="hist">Histórico</button><button class="${tab === 'evo' ? 'on' : ''}" data-a="tTab" data-v="evo">Evolução</button></div>${body}`;
};

/* ============ CALENDÁRIO ============ */
ROUTES.calendar = () => {
  const t = today(), tm = t.slice(0, 7), mk = UI.calMonth || tm, [y, mo] = mk.split('-').map(Number);
  const first = `${mk}-01`, dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), off = weekday(first);
  const elapsed = mk === tm ? +t.slice(8) : mk < tm ? dim : 0;
  const days = Array.from({ length: dim }, (_, i) => `${mk}-${pad(i + 1)}`);
  const all = days.map(d => { const x = dayXP(d), active = x.events.length > 0 || !!S.diary[d]; return { ...x, d, active, lvl: !active ? 0 : x.gained >= 100 ? 3 : x.gained >= 40 ? 2 : 1, ego: S.egos.refl[d] }; });
  const activeN = all.filter(a => a.active).length, xpM = sum(all.map(a => a.net)), gN = all.filter(a => a.ego === 'good').length, bN = all.filter(a => a.ego === 'bad').length;
  const best = all.reduce((b, a) => a.gained > (b ? b.gained : 0) ? a : b, null), mx = Math.max(10, ...all.map(a => a.gained));
  const sel = UI.calSel && UI.calSel.startsWith(mk) ? UI.calSel : null;
  return `
  ${head('Todos os pilares, mês a mês', 'Histórico', '', 'calendar')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('cal' + mk, elapsed ? activeN / elapsed : 0, `<div class="hx-eb">${ic('calendar', 13)} ${esc(capFirst(MES[mo - 1]))}</div><div class="hx-num">${countUp(activeN)}<small>/${elapsed || dim}</small></div><div class="hx-cap">dias ativos</div>`, 210)}
      <div class="hx-body">
        <div class="row between" style="gap:8px"><span class="eyebrow">${monthName(y, mo)}</span><span class="row" style="gap:4px"><button class="iconbtn" data-a="calMonth" data-d="-1" aria-label="Mês anterior">${ic('chevl', 16)}</button><button class="iconbtn" data-a="calMonth" data-d="1" aria-label="Próximo mês">${ic('chev', 16)}</button></span></div>
        <div class="hx-title"><span class="${xpM < 0 ? 'bad' : 'acc'}">${xpM < 0 ? '−' : '+'}${countUp(Math.abs(xpM))}</span> XP no mês</div>
        <div class="cl-bars mt16" style="--n:${dim}">${all.map(a => `<button class="${a.d === t ? 'today' : ''} ${a.d === sel ? 'sel' : ''}" data-a="calSel" data-d="${a.d}" title="${esc(fmtShort(a.d))}: +${a.gained} / −${a.lost}"><i style="height:${a.gained ? Math.max(8, a.gained / mx * 100) : 0}%"></i>${a.lost ? `<em style="height:${Math.min(35, a.lost / mx * 100)}%"></em>` : ''}</button>`).join('')}</div>
        <div class="row between tiny muted mt8"><span>1</span><span>XP ganho por dia${all.some(a => a.lost) ? ' · vermelho é o que saiu' : ''}</span><span>${dim}</span></div>
      </div>
      <div class="hx-stats">
        ${statRow('', 'bolt', '#facc15', best && best.gained ? `+${best.gained} <small>XP</small>` : '—', 'Melhor dia', best && best.gained ? esc(fmtDay(best.d)) : 'nenhum XP no mês')}
        ${modOn('egos') ? statRow('', 'mask', '#a78bfa', `<span class="good">${gN}</span> <small>×</small> <span class="bad">${bN}</span>`, `${esc(egoName('good'))} × ${esc(egoName('bad'))}`, 'dias na reflexão do mês') : ''}
        ${statRow('#/checklist', 'flame', '#fb923c', `${countUp(S.streak.cur)} <small>${S.streak.cur === 1 ? 'dia' : 'dias'}</small>`, 'Sequência', `recorde ${S.streak.best}`)}
      </div>
    </div>
  </div>
  <div class="grid g3 mt16">
    <div class="card span2">
      <div class="cal cl-cal">${DOW.map(d => `<div class="dh">${d}</div>`).join('')}${'<div class="d out"></div>'.repeat(off)}${all.map((a, i) => `<div class="d l${a.lvl} ${a.d === t ? 'today' : ''} ${a.d === sel ? 'sel' : ''} ${a.d > t ? 'fut' : ''}" data-a="calSel" data-d="${a.d}"><span class="cl-n">${i + 1}</span>${a.gained ? `<span class="cl-xp">+${a.gained}</span>` : ''}${a.ego ? `<span class="eg" style="background:${a.ego === 'good' ? 'var(--good)' : 'var(--bad)'}"></span>` : ''}</div>`).join('')}</div>
      <div class="vc-legend"><span><i style="background:rgba(255,255,255,.08)"></i>Sem atividade</span><span><i style="background:rgba(var(--accent-rgb),.3)"></i>Ativo</span><span><i style="background:var(--accent)"></i>Dia forte · 100+ XP</span>${modOn('egos') ? `<span><i style="background:var(--good)"></i>${esc(egoName('good'))}</span><span><i style="background:var(--bad)"></i>${esc(egoName('bad'))}</span>` : ''}</div>
    </div>
    <div class="card">${sel ? dayDetail(sel) : `<div class="ctitle">Escolha um dia</div><p class="small muted">Toque num quadrado ou numa barra. Cada dia guarda o que você registrou: checklist, diário, canalização, egos e o XP que entrou e saiu.</p>`}</div>
  </div>`;
};

/* ============ EGOS ============ */
const egoBadge = (s, size = 56) => `<span class="vc-av ${s}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .42)}px">${s === 'good' && S.user.avatar ? `<img src="${esc(S.user.avatar)}" alt="">` : esc((egoName(s).trim()[0] || '?').toUpperCase())}</span>`;
ROUTES.egos = () => {
  const t = today(), v = egoVotes(t), r = S.egos.refl[t], tot = v.good + v.bad;
  const qi = ((diffDays('2026-01-01', t) % QUOTES.length) + QUOTES.length) % QUOTES.length, q = QUOTES[qi];
  const refl = Object.entries(S.egos.refl), g = refl.filter(x => x[1] === 'good').length, b = refl.length - g;
  const share = tot ? v.good / tot * 100 : 50, lead = v.good === v.bad ? 'empate' : v.good > v.bad ? 'good' : 'bad';
  const G = esc(egoName('good')), B = esc(egoName('bad'));
  return `
  ${head(fmtDay(t).toUpperCase(), 'Quem está no comando', '', 'egos')}
  <div class="card hero eg-hero lead-${lead}">
    <div class="eg-vs">
      <div class="eg-side sg">${egoBadge('good', 64)}<div><div class="eyebrow good">${G}</div><div class="eg-n">${countUp(v.good)}</div><div class="tiny muted">${v.good === 1 ? 'voto hoje' : 'votos hoje'}</div></div></div>
      <div class="eg-mid"><span class="eg-x">VS</span></div>
      <div class="eg-side sb"><div style="text-align:right"><div class="eyebrow bad">${B}</div><div class="eg-n">${countUp(v.bad)}</div><div class="tiny muted">${v.bad === 1 ? 'voto hoje' : 'votos hoje'}</div></div>${egoBadge('bad', 64)}</div>
    </div>
    <div class="eg-tug" style="--s:${share}%"><i class="g"></i><i class="b"></i><span class="eg-knot"></span></div>
    <div class="eg-lead">${lead === 'empate' ? 'Empate. O dia ainda está em jogo.' : lead === 'good' ? `<b class="good">${G}</b> está no comando.` : `<b class="bad">${B}</b> está ganhando. Dá tempo de virar.`}</div>
    <div class="tiny muted mt8" style="text-align:center">Checklist, diário, canalização, quests, desafio e treino votam no ${G}. Recaída e tarefa que passou do horário votam no ${B}.</div>
  </div>
  <div class="grid g3 mt16">
    <div class="card span2 eg-day"><div class="ctitle"><span>Hoje, hora a hora</span><span class="tag">${tot} ${tot === 1 ? 'voto' : 'votos'}</span></div>
      ${v.list.length ? `<div class="tl2">${v.list.map(x => `<div class="tl2-i" style="--c:${x.side === 'good' ? 'var(--good)' : 'var(--bad)'}"><span class="tl2-h">${tsHM(x.ts)}</span><span class="tl2-dot"></span><div class="tl2-b"><div class="row between" style="gap:8px"><b>${esc(x.what)}</b><span class="tiny ${x.side === 'good' ? 'good' : 'bad'}">${x.side === 'good' ? G : B}</span></div></div></div>`).join('')}</div>`
        : `<div class="muted small">Nenhum voto ainda hoje. Marque uma tarefa do checklist e ela aparece aqui.</div>`}
      <div class="eg-bal"><div class="row between"><span class="ctitle" style="margin:0">Balanço das reflexões</span><span class="small"><b class="good vc-big">${g}</b> × <b class="bad vc-big">${b}</b></span></div>
    <div class="mt12">${dayDots(lastDays(21), k => S.egos.refl[k] === 'good' ? { cls: 'eg-g', tip: egoName('good') } : S.egos.refl[k] === 'bad' ? { cls: 'eg-b', tip: egoName('bad') } : { cls: 'rest', tip: 'sem reflexão' })}</div>
    <div class="tiny muted mt8">Últimos 21 dias</div></div>
    </div>
    <div class="col" style="gap:14px">
      <div class="card"><div class="ctitle"><span>Reflexão do dia</span><span class="tag acc">+${RULES.reflection} XP</span></div><div class="lbl mb12">Quem dominou hoje?</div>
        <div class="eg-pick"><button class="sg ${r === 'good' ? 'on' : ''}" data-a="refl" data-v="good">${egoBadge('good', 38)}<b>${G}</b><small>disciplina venceu</small></button><button class="sb ${r === 'bad' ? 'on' : ''}" data-a="refl" data-v="bad">${egoBadge('bad', 38)}<b>${B}</b><small>impulso venceu</small></button></div>
        <div class="tiny muted mt8">${r ? 'Registrado. Dá para trocar até o fim do dia, sem XP extra.' : 'Um registro por dia.'}</div></div>
      <div class="card eg-quote"><span class="eg-qm">“</span><p>${q[0]}</p><div class="small muted mt8">${q[1]}</div></div>
    </div>
  </div>
  <div class="section-label">Seus egos</div>
  <div class="grid g2">${['good', 'bad'].map(s => `<div class="card eg-sheet ${s === 'good' ? 'sg' : 'sb'}"><div class="row between"><div class="row" style="gap:12px">${egoBadge(s, 44)}<div><span class="eyebrow ${s === 'good' ? 'good' : 'bad'}">${s === 'good' ? 'Seu melhor lado' : 'Seu pior lado'}</span><h3 style="font-size:21px;margin:2px 0 0">${esc(egoName(s))}</h3></div></div><button class="btn sm" data-a="egoEdit" data-s="${s}">${ic('edit', 13)} Editar</button></div><p class="small mt12 ${S.egos.sheets[s] ? '' : 'muted'}" style="white-space:pre-wrap">${esc(S.egos.sheets[s] || (s === 'good' ? `Escreva quem é o ${egoName(s)}: o que ele faz e as regras que ele não quebra.` : `Escreva quem é o ${egoName(s)}: quando ele aparece e o que ele fala para te convencer.`))}</p></div>`).join('')}</div>`;
};
