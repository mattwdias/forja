/* ===================== telas · parte 2 ===================== */

/* ============ VÍCIOS ============ */
ROUTES.vices = () => {
  const vf = S.vices.find(v => v.focus) || S.vices[0];
  const others = S.vices.filter(v => v !== vf);
  const totalClean = sum(S.vices.map(v => daysSinceTs(v.since)));
  return `
  ${head('Monitore e vença seus vícios', 'Seus vícios', `<span class="chip">${ic('trend', 14)} ${totalClean} dias limpos no total</span><button class="btn pri" data-a="viceNew">${ic('plus', 16)} Rastrear vício</button>`, 'vices')}
  ${vf ? viceFocus(vf) : `<div class="card">${empty('noentry', 'Nenhum vício rastreado', 'Dê um nome ao que você quer largar. O contador começa hoje e sobe sozinho.', `<button class="btn pri" data-a="viceNew">${ic('plus', 16)} Rastrear vício</button>`)}</div>`}
  ${others.length ? `<div class="section-label">Outros vícios rastreados</div><div class="grid g3">${others.map(v => { const d = daysSinceTs(v.since); return `<div class="card hl"><div class="ctitle"><span>${esc(v.name)}</span><button class="iconbtn" data-a="viceDel" data-id="${v.id}" aria-label="Excluir">${ic('trash', 15)}</button></div><div class="big">${d}</div><div class="small muted mt8">dias limpo · recorde ${Math.max(v.best, d)} · ${v.relapses.length} recaída${v.relapses.length === 1 ? '' : 's'}</div><div class="row mt12"><button class="btn sm" data-a="viceFocus" data-id="${v.id}">Colocar em foco</button><button class="btn sm danger" data-a="relapse" data-id="${v.id}">Recaída</button></div></div>`; }).join('')}</div>` : ''}`;
};
function viceFocus(v) {
  const d = daysSinceTs(v.since), best = Math.max(v.best, d);
  const pending = v.relapses.filter(r => !r.reviewed && Date.now() - r.ts < 864e5);
  return `<div class="card hl">
    <div class="row between"><span class="eyebrow">Em foco</span><div class="row"><span class="tag good">Limpo · dia ${d}</span><button class="iconbtn" data-a="viceDel" data-id="${v.id}" aria-label="Excluir">${ic('trash', 15)}</button></div></div>
    <div class="grid g2 mt12">
      <div>
        <h2 style="font-size:24px">${esc(v.name)}</h2>
        <div style="font-size:84px;font-weight:850;letter-spacing:-.05em;line-height:1;margin-top:6px">${d}</div>
        <div class="eyebrow">dias limpo</div>
        <div class="row wrap mt12"><span class="chip">${ic('trophy', 13)} Melhor sequência · ${best} dias</span><span class="chip">${v.relapses.length} recaída${v.relapses.length === 1 ? '' : 's'}</span></div>
        ${pending.length ? `<div class="card mt12" style="border-color:rgba(var(--accent-rgb),.4)"><div class="small"><b>Revise a recaída</b> de ${tsHM(pending[0].ts)}: entender o que aconteceu devolve +${RULES.relapseReview} XP.</div><button class="btn sm pri mt8" data-a="review" data-id="${v.id}" data-r="${pending[0].id}">Revisar agora</button></div>` : ''}
        <div class="col mt16"><button class="btn danger block" data-a="relapse" data-id="${v.id}">${ic('noentry', 16)} Registrar recaída</button><button class="btn block" data-a="viceHist">${ic(UI.showHist ? 'chevd' : 'chev', 15)} ${UI.showHist ? 'Esconder' : 'Ver'} histórico</button></div>
      </div>
      <div><div class="flabel mb8">Marcos</div>${[7, 30, 100].map(n => `<div class="item"><span style="color:${best >= n ? 'var(--good)' : 'var(--dim)'}">${ic(best >= n ? 'trophy' : 'lock', 18)}</span><div style="flex:1"><div class="lbl">${n} dias</div><div class="tiny muted">${best >= n ? 'Conquistado' : `faltam ${n - d} dias`}</div></div>${best < n ? `<div style="width:90px">${prog(d / n * 100)}</div>` : ''}</div>`).join('')}</div>
    </div>
    ${UI.showHist ? `<div class="section-label">Histórico de recaídas</div>${v.relapses.length ? [...v.relapses].reverse().map(r => `<div class="item"><div style="flex:1"><div class="lbl small">${fmtDay(tsDay(r.ts))} · ${tsHM(r.ts)}</div><div class="tiny muted">Gatilho: ${esc(r.trigger || '—')}${r.note ? ' · ' + esc(r.note) : ''}</div>${r.lesson ? `<div class="tiny good">Aprendizado: ${esc(r.lesson)}</div>` : ''}</div>${r.reviewed ? '<span class="tag good">revisada</span>' : Date.now() - r.ts < 864e5 ? `<button class="btn sm" data-a="review" data-id="${v.id}" data-r="${r.id}">Revisar</button>` : '<span class="tag">sem revisão</span>'}</div>`).join('') : '<div class="muted small">Nenhuma recaída registrada. Segue firme.</div>'}` : ''}
  </div>`;
}
A.viceHist = () => { UI.showHist = !UI.showHist; render(); };
A.viceFocus = el => act('PATCH', `/api/vices/${el.dataset.id}`, { focus: true });
A.viceDel = el => { const v = S.vices.find(x => x.id === el.dataset.id); confirmBox('Parar de rastrear?', `"${esc(v.name)}" e o histórico de recaídas serão apagados.`, 'Apagar', () => act('DELETE', `/api/vices/${v.id}`)); };
A.viceNew = () => {
  const m = openModal(`${mhead('Rastrear novo vício', 'Só o nome. O contador começa hoje e sobe sozinho.')}<div class="field"><label>Nome do vício</label><input class="input" name="name" placeholder="Ex: cafeína depois das 18h" autofocus></div><div class="field"><label>Já está limpo há quantos dias? <span class="dim">(opcional)</span></label><input class="input" type="number" min="0" name="days" value="0" style="max-width:140px"></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${ic('plus', 16)} Adicionar</button></div>`);
  m.querySelector('#sv').onclick = () => { const name = fval(m, 'name'); if (!name) return; act('POST', '/api/vices', { name, clean_days: +fval(m, 'days') || 0 }, `Rastreando <b>${esc(name)}</b>`).then(closeModal).catch(() => {}); };
};
A.relapse = el => {
  const v = S.vices.find(x => x.id === el.dataset.id);
  const m = openModal(`${mhead('Registrar recaída', `Acontece. O importante é entender o gatilho. Tira ${-RULES.relapse} XP; revisar em até 24h devolve ${RULES.relapseReview}.`)}
    <div class="field"><label>O que puxou?</label>${seg('trig', [['Tédio', 'Tédio'], ['Ansiedade', 'Ansiedade'], ['Cansaço', 'Cansaço'], ['Solidão', 'Solidão'], ['Estresse', 'Estresse'], ['Ambiente', 'Ambiente'], ['Outro', 'Outro']], 'Tédio')}</div>
    <div class="field"><label>Nota <span class="dim">(opcional)</span></label><textarea class="input" name="note" rows="2" style="min-height:70px" placeholder="Onde estava, que horas, o que sentiu"></textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn danger" id="sv">Registrar</button></div>`);
  m.querySelector('#sv').onclick = () => {
    act('POST', `/api/vices/${v.id}/relapses`, { trigger: segVal(m, 'trig'), note: fval(m, 'note') }, 'Recaída registrada. Seu recorde ficou guardado.').then(() => { closeModal(); sound('relapse'); }).catch(() => {});
  };
};
A.review = el => {
  const v = S.vices.find(x => x.id === el.dataset.id), r = v.relapses.find(x => x.id === el.dataset.r);
  const m = openModal(`${mhead('Revisar a recaída', 'Sem julgamento: o que dá para fazer diferente da próxima vez?')}<div class="field"><label>O que aprendi</label><textarea class="input" name="lesson" rows="3" autofocus placeholder="Ex: deixar o celular carregando fora do quarto"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar · +${RULES.relapseReview} XP</button></div>`);
  m.querySelector('#sv').onclick = () => { const l = fval(m, 'lesson'); if (!l) return; act('POST', `/api/vices/${v.id}/relapses/${r.id}/review`, { lesson: l }).then(closeModal).catch(() => {}); };
};

/* ============ ROTINA ============ */
const CATS = [['trabalho', 'Trabalho'], ['exercicio', 'Exercício'], ['estudo', 'Estudo'], ['lazer', 'Lazer'], ['rotina', 'Rotina'], ['outro', 'Outro']];
const CAT_COLORS = { trabalho: '#60a5fa', exercicio: '#f87171', estudo: '#a78bfa', lazer: '#34d399', rotina: '#fbbf24', outro: '#94a3b8' };
ROUTES.routine = () => {
  const t = today(), ws = weekStart(t), H0 = 5, H1 = 24, PX = 44;
  const order = [1, 2, 3, 4, 5, 6, 0];
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const nowM = toMin(nowHM()), wdT = weekday(t);
  const dayB = S.blocks.filter(b => b.days.includes(wdT)).sort((a, b) => a.start.localeCompare(b.start));
  const len = b => Math.max(0, toMin(b.end) - toMin(b.start));
  const cur = dayB.find(b => toMin(b.start) <= nowM && nowM < toMin(b.end)), nxt = dayB.find(b => toMin(b.start) > nowM);
  const planned = sum(dayB.map(len)), passed = sum(dayB.map(b => clamp(nowM - toMin(b.start), 0, len(b))));
  const weekCat = {}; S.blocks.forEach(b => { weekCat[b.cat] = (weekCat[b.cat] || 0) + len(b) * b.days.length; });
  const cats = CATS.filter(([k]) => weekCat[k]).sort((a, b) => weekCat[b[0]] - weekCat[a[0]]), mxW = Math.max(1, ...Object.values(weekCat));
  const focus = cur || nxt, fc = focus ? CAT_COLORS[focus.cat] : 'var(--accent)';
  const pctDay = m => clamp((m - H0 * 60) / ((H1 - H0) * 60) * 100, 0, 100);
  return `
  ${head('Rotina semanal', 'Organize seus blocos de tempo', `<button class="btn pri" data-a="blockNew">${ic('plus', 16)} Novo bloco</button>`, 'routine')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('routine', planned ? passed / planned : 0, planned ? `<div class="hx-num" style="font-size:${fmtH(planned).length > 3 ? 38 : 46}px">${fmtH(planned)}</div><div class="hx-cap">planejadas hoje</div><div class="tiny muted" style="margin-top:4px">${Math.round(passed / planned * 100)}% já passou</div>` : `<div class="hx-num" style="font-size:40px">${ic('moon', 40, 1.6)}</div><div class="hx-cap">dia livre</div>`, 200)}
      <div class="hx-body">
        <div class="eyebrow">${cur ? 'Agora' : nxt ? 'A seguir' : dayB.length ? 'Dia encerrado' : 'Hoje'}</div>
        <div class="hx-title rt-now" style="--c:${fc}">${focus ? `<i></i>${esc(focus.name)}` : dayB.length ? 'Tudo feito por hoje' : 'Nenhum bloco hoje'}</div>
        <div class="small muted mt8">${cur ? `${cur.start}–${cur.end} · faltam ${fmtH(toMin(cur.end) - nowM)}${nxt ? ` · depois: ${esc(nxt.name)} às ${nxt.start}` : ''}` : nxt ? `${nxt.start}–${nxt.end} · começa em ${fmtH(toMin(nxt.start) - nowM)}` : dayB.length ? 'Descanse: amanhã tem mais.' : 'Crie blocos para trabalho, treino, estudo e descanso.'}</div>
        ${cur ? `<div class="hb-bar" style="max-width:none;height:6px;margin-top:12px"><i style="width:${Math.round((nowM - toMin(cur.start)) / len(cur) * 100)}%;background:${fc}"></i></div>` : ''}
        <div class="rt-day mt16">${dayB.map(b => `<span class="${toMin(b.end) <= nowM ? 'past' : ''}" style="left:${pctDay(toMin(b.start))}%;width:${pctDay(toMin(b.end)) - pctDay(toMin(b.start))}%;--c:${CAT_COLORS[b.cat]}" title="${esc(b.name)} · ${b.start}–${b.end}"></span>`).join('')}${nowM >= H0 * 60 ? `<b style="left:${pctDay(nowM)}%"></b>` : ''}</div>
        <div class="rt-hours">${[6, 9, 12, 15, 18, 21].map(h => `<span style="left:${pctDay(h * 60)}%">${h}h</span>`).join('')}</div>
      </div>
      <div class="gl-week">
        <div class="eyebrow mb8">Horas na semana</div>
        ${cats.length ? cats.map(([k, l]) => `<div class="rt-cat" style="--c:${CAT_COLORS[k]}"><i></i><span>${l}</span><b>${fmtH(weekCat[k])}</b><div class="hb-bar"><i style="width:${weekCat[k] / mxW * 100}%;background:var(--c)"></i></div></div>`).join('') : '<p class="small muted">As horas por categoria aparecem aqui.</p>'}
      </div>
    </div>
  </div>
  <div class="week mt16">
    <div class="wh"></div>${order.map((d, i) => { const k = addDays(ws, i); return `<div class="wh ${k === t ? 'today' : ''}">${DOW[d]}<br><span style="font-size:15px">${parseDay(k).getUTCDate()}</span></div>`; }).join('')}
    <div class="hours">${Array.from({ length: H1 - H0 }, (_, i) => `<div class="hl">${pad(H0 + i)}:00</div>`).join('')}</div>
    ${order.map((d, i) => { const k = addDays(ws, i), isT = k === t; return `<div class="hcol ${isT ? 'today' : k < t ? 'pastday' : ''}">${Array.from({ length: H1 - H0 }, () => '<div class="hl"></div>').join('')}
      ${S.blocks.filter(b => b.days.includes(d)).map(b => { const s = toMin(b.start), e = Math.max(s + 15, toMin(b.end)); const top = (s - H0 * 60) / 60 * PX, hgt = (e - s) / 60 * PX - 2; if (top < 0) return ''; const c = CAT_COLORS[b.cat], on = isT && s <= nowM && nowM < e; return `<div class="blk ${on ? 'on' : ''} ${isT && e <= nowM ? 'done' : ''}" data-a="blockEdit" data-id="${b.id}" style="top:${top}px;height:${hgt}px;--c:${c}">${esc(b.name)}${hgt > 30 ? `<small>${b.start}–${b.end}</small>` : ''}</div>`; }).join('')}
      ${isT && nowM >= H0 * 60 ? `<div class="now-line" style="top:${(nowM - H0 * 60) / 60 * PX}px"></div>` : ''}</div>`; }).join('')}
  </div>
  ${!S.blocks.length ? `<div class="card mt16">${empty('clock', 'Semana em branco', 'Crie blocos para trabalho, treino, estudo e descanso. A agenda é onde o dia ganha forma.')}</div>` : ''}`;
};
A.blockNew = () => blockForm();
A.blockEdit = el => blockForm(S.blocks.find(b => b.id === el.dataset.id));
function blockForm(b) {
  const e = b || { name: '', start: '08:00', end: '09:00', cat: 'trabalho', days: [1, 2, 3, 4, 5] };
  const m = openModal(`${mhead(b ? 'Editar bloco' : 'Novo bloco')}
    <div class="field"><label>O que é</label><input class="input" name="name" value="${esc(e.name)}" placeholder="Ex: academia, bloco de foco, aula" autofocus></div>
    <div class="row"><div class="field" style="flex:1"><label>Começa</label><input class="input" type="time" name="start" value="${e.start}"></div><div class="field" style="flex:1"><label>Termina</label><input class="input" type="time" name="end" value="${e.end}"></div></div>
    <div class="field"><label>Categoria</label>${seg('cat', CATS, e.cat)}</div>
    <div class="field"><label>Em quais dias</label>${seg('days', [1, 2, 3, 4, 5, 6, 0].map(d => [d, DOW_S[d]]), e.days, true)}</div>
    <div class="row between">${b ? `<button class="btn danger" id="del">${ic('trash', 15)} Excluir</button>` : '<span></span>'}<div class="row"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${b ? 'Salvar' : 'Criar bloco'}</button></div></div>`);
  m.querySelector('#sv').onclick = () => {
    const name = fval(m, 'name'), days = segVal(m, 'days').map(Number);
    if (!name || !days.length) return toast('Dê um nome e escolha pelo menos um dia.');
    if (fval(m, 'end') <= fval(m, 'start')) return toast('O fim precisa ser depois do começo.');
    const body = { name, start: fval(m, 'start'), end: fval(m, 'end'), category: CAT_API[segVal(m, 'cat')], weekdays: days };
    act(b ? 'PATCH' : 'POST', b ? `/api/routine/blocks/${b.id}` : '/api/routine/blocks', body).then(closeModal).catch(() => {});
  };
  if (b) m.querySelector('#del').onclick = () => act('DELETE', `/api/routine/blocks/${b.id}`).then(closeModal).catch(() => {});
}

/* ============ DESAFIOS ============ */
function chDaysDone(c) { return Object.values(c.checks).filter(a => a.length && a.every(Boolean)).length; }
ROUTES.challenges = () => {
  const c = S.challenge, def = c && CHALLENGES.find(x => x.slug === c.slug);
  let body;
  if (c) {
    const t = today(), dayN = diffDays(c.start, t) + 1, doneN = chDaysDone(c);
    const checks = c.checks[t] || def.rules.map(() => false);
    body = `<div class="card hl">
      <div class="row between"><span class="eyebrow">Desafio ativo · dia ${dayN}</span><button class="btn sm" data-a="chQuit">Desistir</button></div>
      <h2 style="font-size:26px;margin-top:6px">${def.name}</h2><p class="muted">${def.desc}</p>
      <div class="row between small mt16 mb8"><b>${doneN} de ${def.days} dias cumpridos</b><span class="muted">faltam ${def.days - doneN}</span></div>${prog(doneN / def.days * 100)}
      <div class="row wrap mt12" style="gap:4px">${Array.from({ length: def.days }, (_, i) => { const k = addDays(c.start, i); const a = c.checks[k]; const ok = a && a.length && a.every(Boolean); const past = diffDays(k, t) > 0; return `<span title="${fmtShort(k)}" style="width:14px;height:14px;border-radius:4px;background:${ok ? 'var(--accent)' : past ? 'rgba(248,113,113,.35)' : k === t ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.07)'}"></span>`; }).join('')}</div>
      <div class="section-label">Regras de hoje</div>
      ${def.rules.map((r, i) => `<div class="item ${checks[i] ? 'done' : ''}"><button class="check ${checks[i] ? 'on' : ''}" data-a="chCheck" data-i="${i}">${ic('check', 16, 3)}</button><div class="lbl" style="flex:1">${esc(r)}</div></div>`).join('')}
      <div class="small muted mt12">Cumprir todas as regras do dia vale +${RULES.challengeDay} XP. Ao completar ${def.days} dias: +${RULES.challengeDone} XP e medalha.</div>
    </div>`;
  } else {
    body = `<div class="section-label" style="margin-top:0">Escolha um desafio</div><div class="grid g2">${CHALLENGES.map(d => `<div class="card hl"><div class="row between"><span class="tag acc">${d.days} dias</span>${S.challengesDone.includes(d.slug) ? '<span class="tag good">concluído</span>' : ''}</div><h3 style="font-size:19px;margin:10px 0 4px">${d.name}</h3><p class="small muted">${d.desc}</p><ul class="small mt12 col" style="gap:4px;padding-left:16px">${d.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul><button class="btn pri mt16" data-a="chStart" data-s="${d.slug}">Começar hoje</button></div>`).join('')}</div>`;
  }
  return `${head('Desafios · um por vez', 'Um desafio com começo e fim', '', 'challenges')}${body}
  ${S.challengesDone.length ? `<div class="section-label">Concluídos</div><div class="row wrap">${S.challengesDone.map(s => `<span class="chip acc">${ic('trophy', 13)} ${CHALLENGES.find(c => c.slug === s).name}</span>`).join('')}</div>` : ''}`;
};
A.chStart = el => { const d = CHALLENGES.find(x => x.slug === el.dataset.s); confirmBox(`Começar ${d.name}?`, `São ${d.days} dias cumprindo todas as regras. Dá para ter só um desafio ativo por vez.`, 'Começar', () => act('POST', `/api/challenges/${d.slug}/start`, null, `Desafio iniciado: <b>${d.name}</b>`), false); };
A.chQuit = () => confirmBox('Desistir do desafio?', 'O progresso deste desafio será perdido. O XP dos dias cumpridos continua.', 'Desistir', () => act('POST', '/api/challenges/active/quit'));
A.chCheck = el => act('POST', `/api/challenges/active/rules/${el.dataset.i}/toggle`);

/* ============ CANALIZAÇÃO ============ */
ROUTES.channelings = () => {
  const t = today(), td = S.channel.filter(c => tsDay(c.ts) === t);
  const rec = [...S.channel].sort((a, b) => b.ts - a.ts).slice(0, 8);
  const avgDrop = S.channel.length ? (sum(S.channel.map(c => c.before - c.after)) / S.channel.length).toFixed(1) : 0;
  return `
  ${head(`${td.length} canalizaç${td.length === 1 ? 'ão' : 'ões'} hoje`, 'Transforme o impulso', '', 'channelings')}
  <div class="grid g3">
    <button class="card link span2" data-a="channel" style="text-align:left;padding:28px;background:linear-gradient(135deg,rgba(var(--accent-rgb),.25),rgba(22,22,26,.8))"><div class="row" style="gap:20px"><div style="width:74px;height:74px;border-radius:22px;display:grid;place-items:center;background:var(--accent);color:#1b0c03;box-shadow:0 12px 30px rgba(var(--accent-rgb),.4)">${ic('rocket', 34)}</div><div><div class="ptitle" style="margin:0">Canalizar agora</div><div class="muted">4 passos: respirar, escolher, agir, registrar. ${td.length ? 'Já pontuou hoje.' : `+${RULES.channelFirst} XP na primeira do dia.`}</div></div></div></button>
    <div class="card hl"><div class="ctitle">Seus números</div><div class="row between"><span class="muted small">Total</span><b>${S.channel.length}</b></div><div class="row between mt8"><span class="muted small">Hoje</span><b>${td.length}</b></div><div class="row between mt8"><span class="muted small">Queda média da vontade</span><b class="good">−${avgDrop}</b></div></div>
  </div>
  <div class="section-label">Recentes</div>
  <div class="card">${rec.length ? rec.map(c => `<div class="item"><div style="width:42px;text-align:center"><div class="lbl">${c.before}→${c.after}</div><div class="tiny dim">vontade</div></div><div style="flex:1"><div class="lbl small">${esc(c.action)}</div><div class="tiny muted">${fmtShort(tsDay(c.ts))} · ${tsHM(c.ts)} · ${c.minutes} min respirando${c.note ? ' · ' + esc(c.note) : ''}</div></div></div>`).join('') : empty('rocket', 'Nenhuma ainda', 'Toda vez que o impulso bater, você escolhe para onde ele vai, e o registro fica aqui.')}</div>`;
};
A.channel = () => channelFlow();
function channelFlow(viceId) {
  const F = { step: 1, minutes: 5, left: 300, running: false, started: false, elapsed: 0, t0: 0, raf: 0, phase: 0, before: 7, reason: localStorage.getItem('forja.reason') || '', action: '', custom: '', actStart: 0, after: 3, note: '' };
  const PH = [['Inspira', 4, 1], ['Segura', 2, 1], ['Solta', 6, .6]];
  const m = openModal('', { sticky: true });
  const dots = () => `<div class="steps-dots">${[1, 2, 3, 4].map(i => `<i class="${i <= F.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const draw = () => {
    let h = `<div class="mhead"><div><div class="eyebrow">Canalizar · passo ${F.step} de 4</div>${dots()}</div><button class="iconbtn" data-a="close">${ic('x')}</button></div>`;
    if (F.step === 1) h += `<h2>Respira e deixa a vontade passar</h2><p class="muted small">Impulso é uma onda: sobe, chega no pico e desce.</p>
      <div class="seg mt12" id="mins">${[3, 5, 10].map(n => `<button class="${F.minutes === n ? 'on' : ''}" data-m="${n}">${n} min</button>`).join('')}</div>
      <div class="cf-breath" id="br" role="button" tabindex="0" aria-label="Respiração guiada: toque para pausar ou continuar"><div class="cf-ring"></div><div class="cf-orb" id="orb"></div><div class="cf-txt"><div class="cf-clk" id="clk">${Math.floor(F.left / 60)}:${pad(F.left % 60)}</div><div class="cf-ph" id="ph">${F.left === 0 ? 'Pronto' : F.running || !F.started ? 'Inspira' : 'Pausado'}</div></div></div>
      <div class="tiny dim" style="text-align:center;margin-top:-6px">Toque no círculo para pausar. Com a tela apagada o tempo continua contando.</div>
      <div class="flabel mt24 mb8">Vontade agora</div><div class="scale" id="sc">${Array.from({ length: 11 }, (_, i) => `<button class="${F.before === i ? 'on' : ''}" data-v="${i}">${i}</button>`).join('')}</div>
      <div class="field mt16"><label>Seu motivo pra parar</label><input class="input" id="rs" value="${esc(F.reason)}" placeholder="Ex: quero chegar nos 90 dias"><span class="tiny dim">Fica guardado só neste navegador.</span></div>
      <div class="row between"><button class="btn" id="skip">Pular</button><button class="btn pri" id="nx">Passou um pouco ${ic('chev', 15)}</button></div>`;
    if (F.step === 2) h += `<h2>Para onde vai essa energia?</h2><p class="muted small">Escolha algo que dê para fazer agora, em poucos minutos.</p><div class="col mt16" id="acts">${CHANNEL_ACTIONS.map(a => `<button class="item" style="text-align:left;${F.action === a ? 'border-color:var(--accent);background:rgba(var(--accent-rgb),.1)' : ''}" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div><div class="field mt12"><label>Ou escreva a sua</label><input class="input" id="cu" value="${esc(F.custom)}" placeholder="Ex: tocar violão"></div><div class="row between"><button class="btn" id="bk">${ic('chevl', 15)} Voltar</button><button class="btn pri" id="nx">Vou fazer isso ${ic('chev', 15)}</button></div>`;
    if (F.step === 3) h += `<h2>Vai lá</h2><div class="card mt12 bar-accent" style="font-size:18px;font-weight:700">${esc(F.action)}</div><div class="breath" style="--s:.8"><div class="t"><div class="mid" id="clk2">0:00</div><div class="small muted">fazendo</div></div></div><div class="row between"><button class="btn" id="bk">${ic('chevl', 15)} Voltar</button><button class="btn pri" id="nx">${ic('check', 15)} Fiz</button></div>`;
    if (F.step === 4) h += `<h2>E agora, como está?</h2><p class="muted small">Antes você estava em ${F.before}.</p><div class="flabel mt16 mb8">Vontade agora</div><div class="scale" id="sc">${Array.from({ length: 11 }, (_, i) => `<button class="${F.after === i ? 'on' : ''}" data-v="${i}">${i}</button>`).join('')}</div><div class="field mt16"><label>Observação <span class="dim">(opcional)</span></label><textarea class="input" id="nt" rows="2" style="min-height:70px" placeholder="O que você sentiu antes de canalizar">${esc(F.note)}</textarea></div><div class="row between"><button class="btn" id="bk">${ic('chevl', 15)} Voltar</button><button class="btn pri" id="fin">Registrar</button></div>`;
    m.innerHTML = h; bind();
  };
  const stopT = () => { if (F.running) F.elapsed = (Date.now() - F.t0) / 1000; F.running = false; cancelAnimationFrame(F.raf); clearInterval(UI.timers.br); clearInterval(UI.timers.act); };
  // ciclo de 12 s: inspira 4 s (a bola cresce até encher o anel), segura 2 s, solta 6 s (encolhe)
  const ease = x => .5 - Math.cos(Math.PI * x) / 2, MIN = .62;
  const frame = () => {
    const orb = m.querySelector('#orb');
    if (!orb || !m.isConnected) { cancelAnimationFrame(F.raf); return; }
    const el = (Date.now() - F.t0) / 1000, total = F.minutes * 60;
    F.left = Math.max(0, Math.ceil(total - el));
    const c = el % 12; let sc, ph;
    if (c < 4) { sc = MIN + (1 - MIN) * ease(c / 4); ph = 0; } else if (c < 6) { sc = 1; ph = 1; } else { sc = 1 - (1 - MIN) * ease((c - 6) / 6); ph = 2; }
    orb.style.setProperty('--s', sc.toFixed(4));
    const clk = m.querySelector('#clk'); if (clk) clk.textContent = `${Math.floor(F.left / 60)}:${pad(F.left % 60)}`;
    if (ph !== F.phase) { F.phase = ph; const p = m.querySelector('#ph'); if (p) p.textContent = PH[ph][0]; }
    if (F.left === 0) { stopT(); F.elapsed = total; orb.style.setProperty('--s', 1); const p = m.querySelector('#ph'); if (p) p.textContent = 'Pronto'; sound('reflection'); toast('Respiração concluída'); return; }
    F.raf = requestAnimationFrame(frame);
  };
  const tickBreath = () => {
    if (F.elapsed >= F.minutes * 60) F.elapsed = 0;
    F.running = true; F.started = true; F.t0 = Date.now() - F.elapsed * 1000; F.phase = -1;
    cancelAnimationFrame(F.raf); F.raf = requestAnimationFrame(frame);
  };
  // a aba escondida não desenha, mas o tempo segue pelo relógio; ao voltar, retoma o desenho
  const onVis = () => { if (!m.isConnected) return document.removeEventListener('visibilitychange', onVis); if (!document.hidden && F.running) { cancelAnimationFrame(F.raf); F.raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', onVis);
  const bind = () => {
    const q = s => m.querySelector(s);
    if (F.step === 1) {
      q('#mins').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; stopT(); F.minutes = +b.dataset.m; F.elapsed = 0; F.left = F.minutes * 60; F.started = false; draw(); };
      const br = q('#br'), toggle = () => { if (F.running) { stopT(); q('#ph').textContent = 'Pausado'; br.classList.add('paused'); } else { br.classList.remove('paused'); tickBreath(); } };
      br.onclick = toggle; br.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } };
      if (F.running || !F.started) tickBreath(); else { br.classList.add('paused'); q('#orb').style.setProperty('--s', MIN); }
      if (F.running) tickBreath();
      q('#sc').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; F.before = +b.dataset.v; q('#sc').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
      const keep = () => { F.reason = q('#rs').value; try { localStorage.setItem('forja.reason', F.reason); } catch { } };
      q('#skip').onclick = () => { keep(); stopT(); F.step = 2; draw(); };
      q('#nx').onclick = () => { keep(); stopT(); F.step = 2; draw(); };
    }
    if (F.step === 2) {
      q('#acts').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; F.action = b.dataset.v; F.custom = ''; draw(); };
      q('#cu').oninput = e => { F.custom = e.target.value; };
      q('#bk').onclick = () => { F.step = 1; draw(); };
      q('#nx').onclick = () => { if (F.custom.trim()) F.action = F.custom.trim(); if (!F.action) return toast('Escolha uma ação.'); F.step = 3; F.actStart = Date.now(); draw(); };
    }
    if (F.step === 3) {
      UI.timers.act = setInterval(() => { const s = Math.floor((Date.now() - F.actStart) / 1000); const c = q('#clk2'); if (c) c.textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; }, 1000);
      q('#bk').onclick = () => { stopT(); F.step = 2; draw(); };
      q('#nx').onclick = () => { stopT(); F.step = 4; draw(); };
    }
    if (F.step === 4) {
      q('#sc').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; F.after = +b.dataset.v; q('#sc').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
      q('#nt').oninput = e => { F.note = e.target.value; };
      q('#bk').onclick = () => { F.step = 3; F.actStart = Date.now(); draw(); };
      q('#fin').onclick = () => {
        act('POST', '/api/channelings', { vice_id: viceId || undefined, urge_before: F.before, urge_after: F.after, action: F.action, breathing_minutes: F.minutes, reason: F.reason, note: F.note.trim() }, `Canalização registrada. Vontade de ${F.before} para ${F.after}.`).then(() => { closeModal(); sound('channel'); }).catch(() => {});
      };
    }
  };
  draw();
}

/* ============ TREINOS ============ */
ROUTES.workouts = () => {
  const W = S.workouts, tab = UI.tTab;
  let body = '';
  if (tab === 'fichas') body = W.sheets.length ? `<div class="grid g2">${W.sheets.map(s => `<div class="card hl"><div class="row between"><span class="tag acc">${esc(s.goal || 'Treino')}</span><div class="row"><button class="iconbtn" data-a="sheetEdit" data-id="${s.id}" aria-label="Editar">${ic('edit', 15)}</button><button class="iconbtn" data-a="sheetDel" data-id="${s.id}" aria-label="Excluir">${ic('trash', 15)}</button></div></div><h3 style="font-size:18px;margin:8px 0">${esc(s.name)}</h3><div class="col" style="gap:4px">${s.ex.map(e => `<div class="row between small"><span>${esc(e.name)}</span><span class="muted">${e.kind === 'cardio' ? `${e.reps} min` : `${e.sets}×${e.reps} · ${e.kg} kg${e.rir !== '' && e.rir != null ? ` · RIR ${e.rir}` : ''}`}</span></div>`).join('')}</div><div class="row between mt16"><span class="small muted">${s.dur ? `~${s.dur} min` : ''}${s.rest ? ` · descanso ${fmtRest(s.rest)}` : ''}</span><button class="btn pri sm" data-a="sessionStart" data-id="${s.id}">${ic('play', 13)} Começar treino</button></div></div>`).join('')}</div>` : `<div class="card">${empty('dumbbell', 'Nenhuma ficha ainda', 'Crie sua primeira ficha de treino e ela aparece aqui.', `<button class="btn pri" data-a="sheetNew">${ic('plus', 16)} Nova ficha</button>`)}</div>`;
  if (tab === 'hist') { const ss = [...W.sessions].sort((a, b) => b.ts - a.ts); body = `<div class="card">${ss.length ? ss.map(s => `<div class="item"><div style="width:46px;text-align:center"><div class="lbl">${parseDay(s.day).getUTCDate()}</div><div class="tiny dim">${MES[parseDay(s.day).getUTCMonth()].slice(0, 3)}</div></div><div style="flex:1"><div class="lbl">${esc(s.name)}</div><div class="tiny muted">${s.dur} min · ${s.sets.filter(x => x.done).length} séries · volume ${Math.round(s.volume).toLocaleString('pt-BR')} kg</div></div><span class="tag good">+${RULES.workout}</span></div>`).join('') : empty('history', 'Sem treinos registrados', 'Comece um treino por uma ficha e ele aparece aqui.')}</div>`; }
  if (tab === 'evo') body = evoView();
  return `
  ${head(`${W.sheets.length} ficha${W.sheets.length === 1 ? '' : 's'} montada${W.sheets.length === 1 ? '' : 's'}`, 'Treinos e evolução', `<button class="btn pri" data-a="sheetNew">${ic('plus', 16)} Nova ficha</button>`, 'workouts')}
  <div class="tabs"><button class="${tab === 'fichas' ? 'on' : ''}" data-a="tTab" data-v="fichas">Fichas</button><button class="${tab === 'hist' ? 'on' : ''}" data-a="tTab" data-v="hist">Histórico</button><button class="${tab === 'evo' ? 'on' : ''}" data-a="tTab" data-v="evo">Evolução</button></div>${body}`;
};
const fmtRest = s => s ? `${Math.floor(s / 60)}:${pad(s % 60)}` : 'sem';
A.tTab = el => { UI.tTab = el.dataset.v; render(); };
function evoView() {
  const ses = [...S.workouts.sessions].sort((a, b) => a.ts - b.ts);
  const exNames = [...new Set(ses.flatMap(s => s.sets.filter(x => x.kg > 0).map(x => x.ex)))];
  if (!exNames.length) return `<div class="card">${empty('trend', 'Sem dados ainda', 'Registre treinos com carga para ver sua evolução.')}</div>`;
  const ex = exNames.includes(UI.evoEx) ? UI.evoEx : exNames[0];
  const pts = ses.map(s => ({ d: s.day, kg: Math.max(0, ...s.sets.filter(x => x.ex === ex && x.done).map(x => x.kg)) })).filter(p => p.kg > 0);
  const weeks = {}; ses.forEach(s => { const w = weekStart(s.day); weeks[w] = (weeks[w] || 0) + s.volume; });
  const wk = Object.entries(weeks).sort().slice(-8);
  return `<div class="grid g2">
    <div class="card hl"><div class="ctitle"><span>Carga máxima</span><select class="input" style="width:auto;padding:6px 10px" data-c="evoEx">${exNames.map(n => `<option ${n === ex ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>${lineChart(pts.map(p => [fmtShort(p.d), p.kg]), 'kg')}${pts.length ? `<div class="small muted mt8">De ${pts[0].kg} kg para ${pts[pts.length - 1].kg} kg em ${pts.length} treinos</div>` : ''}</div>
    <div class="card hl"><div class="ctitle">Volume por semana (kg)</div>${barChart(wk.map(([w, v]) => [fmtShort(w), Math.round(v)]))}</div>
  </div>`;
}
function lineChart(data, unit) {
  if (data.length < 2) return '<div class="muted small">Precisa de pelo menos 2 treinos com esse exercício.</div>';
  const W = 460, H = 180, p = 30, vs = data.map(d => d[1]), mn = Math.min(...vs) * .95, mx = Math.max(...vs) * 1.05 || 1;
  const x = i => p + i * (W - p * 2) / (data.length - 1), y = v => H - p - (v - mn) / (mx - mn || 1) * (H - p * 2);
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[1]).toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%"><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>${data.map((d, i) => `<circle cx="${x(i)}" cy="${y(d[1])}" r="3.5" fill="var(--accent)"><title>${d[0]}: ${d[1]} ${unit}</title></circle>`).join('')}<text x="${p}" y="${H - 8}">${data[0][0]}</text><text x="${W - p}" y="${H - 8}" text-anchor="end">${data[data.length - 1][0]}</text><text x="4" y="${y(Math.max(...vs)) + 4}">${Math.max(...vs)}</text><text x="4" y="${y(Math.min(...vs)) + 4}">${Math.min(...vs)}</text></svg>`;
}
function barChart(data) {
  if (!data.length) return '<div class="muted small">Sem dados.</div>';
  const W = 460, H = 180, p = 24, mx = Math.max(...data.map(d => d[1])) || 1, bw = (W - p * 2) / data.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%">${data.map((d, i) => { const h = d[1] / mx * (H - p * 2 - 10); return `<rect x="${p + i * bw + 6}" y="${H - p - h}" width="${bw - 12}" height="${h}" rx="5" fill="var(--accent)" opacity="${.45 + .55 * d[1] / mx}"><title>${d[0]}: ${d[1].toLocaleString('pt-BR')}</title></rect><text x="${p + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${d[0]}</text>`; }).join('')}</svg>`;
}
A.sheetNew = () => sheetForm();
A.sheetEdit = el => sheetForm(S.workouts.sheets.find(s => s.id === el.dataset.id));
A.sheetDel = el => { const s = S.workouts.sheets.find(x => x.id === el.dataset.id); confirmBox('Excluir ficha?', `"${esc(s.name)}" será apagada. O histórico de treinos continua.`, 'Excluir', () => act('DELETE', `/api/workouts/plans/${s.id}`)); };
function sheetForm(sh) {
  const e = sh ? JSON.parse(JSON.stringify(sh)) : { name: '', goal: '', dur: '', rest: 120, ex: [{ name: '', kind: 'peso', sets: 3, reps: 10, kg: 0, rir: 2 }] };
  const m = openModal('', { wide: true, sticky: true });
  const exRow = (x, i) => `<div class="card" style="padding:12px;margin-bottom:8px" data-i="${i}"><div class="row"><input class="input" data-k="name" value="${esc(x.name)}" placeholder="Exercício ${i + 1} (ex: supino reto)" style="flex:1">${seg('kind' + i, [['peso', 'Peso'], ['cardio', 'Cardio']], x.kind)}<button class="iconbtn" data-del="${i}" aria-label="Remover">${ic('x', 16)}</button></div>
    <div class="grid g4 mt8">${x.kind === 'cardio' ? `<div class="field" style="margin:0"><label>Minutos</label><input class="input" type="number" data-k="reps" value="${x.reps}"></div>` : `<div class="field" style="margin:0"><label>Séries</label><input class="input" type="number" data-k="sets" value="${x.sets}"></div><div class="field" style="margin:0"><label>Reps</label><input class="input" type="number" data-k="reps" value="${x.reps}"></div><div class="field" style="margin:0"><label>Carga kg</label><input class="input" type="number" step="0.5" data-k="kg" value="${x.kg}"></div><div class="field" style="margin:0"><label>RIR</label><input class="input" type="number" data-k="rir" value="${x.rir}"></div>`}</div></div>`;
  const read = () => { m.querySelectorAll('[data-i]').forEach(c => { const i = +c.dataset.i, x = e.ex[i]; c.querySelectorAll('[data-k]').forEach(inp => { x[inp.dataset.k] = inp.dataset.k === 'name' ? inp.value : +inp.value; }); x.kind = segVal(c, 'kind' + i) || x.kind; }); e.name = fval(m, 'name'); e.goal = fval(m, 'goal'); e.dur = +fval(m, 'dur') || ''; e.rest = +m.querySelector('[name=rest]').value; };
  const draw = () => {
    m.innerHTML = `${mhead(sh ? 'Editar ficha' : 'Nova ficha')}
      <div class="grid g3"><div class="field span2"><label>Nome da ficha</label><input class="input" name="name" value="${esc(e.name)}" placeholder="Ex: Treino A, Peito e tríceps"></div><div class="field"><label>Duração (min)</label><input class="input" type="number" name="dur" value="${e.dur}"></div></div>
      <div class="grid g2"><div class="field"><label>Objetivo <span class="dim">(opcional)</span></label><input class="input" name="goal" value="${esc(e.goal)}" placeholder="Ex: hipertrofia"></div><div class="field"><label>Descanso entre séries</label><select class="input" name="rest">${[0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map(s => `<option value="${s}" ${+e.rest === s ? 'selected' : ''}>${s ? fmtRest(s) : 'Sem descanso'}</option>`).join('')}</select></div></div>
      <div class="flabel mb8">Exercícios</div><div id="exs">${e.ex.map(exRow).join('')}</div>
      <button class="btn sm" id="add">${ic('plus', 14)} Adicionar exercício</button>
      <div class="row mt24" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${sh ? 'Salvar' : 'Criar ficha'}</button></div>`;
    m.querySelector('#add').onclick = () => { read(); e.ex.push({ name: '', kind: 'peso', sets: 3, reps: 10, kg: 0, rir: 2 }); draw(); };
    m.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { read(); e.ex.splice(+b.dataset.del, 1); draw(); });
    m.querySelectorAll('[data-seg^=kind]').forEach(s => s.addEventListener('click', () => setTimeout(() => { read(); draw(); })));
    m.querySelector('#sv').onclick = () => {
      read(); e.ex = e.ex.filter(x => x.name.trim());
      if (!e.name || !e.ex.length) return toast('Dê um nome e adicione pelo menos um exercício.');
      const body = { name: e.name, goal: e.goal, duration_minutes: e.dur || undefined, rest_seconds: +e.rest || 0, exercises: e.ex.map(x => ({ name: x.name, kind: x.kind === 'cardio' ? 'cardio' : 'weight', sets: x.sets, reps: x.reps, weight_kg: x.kg, rir: x.rir })) };
      act(sh ? 'PATCH' : 'POST', sh ? `/api/workouts/plans/${sh.id}` : '/api/workouts/plans', body).then(closeModal).catch(() => {});
    };
  };
  draw();
}
A.sessionStart = el => {
  const sh = S.workouts.sheets.find(s => s.id === el.dataset.id);
  const lastKg = name => { const ss = [...S.workouts.sessions].sort((a, b) => b.ts - a.ts); for (const s of ss) { const m = s.sets.filter(x => x.ex === name && x.done && x.kg > 0); if (m.length) return Math.max(...m.map(x => x.kg)); } return null; };
  const sets = []; sh.ex.forEach(e => { const kg = e.kind === 'peso' ? (lastKg(e.name) ?? e.kg) : 0; for (let i = 0; i < (e.kind === 'cardio' ? 1 : e.sets); i++) sets.push({ ex: e.name, kind: e.kind, kg, reps: e.reps, done: false }); });
  const start = Date.now(); let restEnd = 0;
  const m = openModal('', { wide: true, sticky: true });
  const draw = () => {
    m.innerHTML = `${mhead(esc(sh.name), 'Marque cada série. O descanso começa sozinho. A carga já vem da última vez.')}
      <div class="row between card mb12" style="padding:12px"><span class="small muted">Tempo <b id="el" style="color:var(--txt)">0:00</b></span><span class="small" id="rest"></span></div>
      ${sh.ex.map(e => `<div class="flabel mt12 mb8">${esc(e.name)}</div>${sets.map((s, i) => s.ex === e.name ? `<div class="item ${s.done ? 'done' : ''}"><button class="check ${s.done ? 'on' : ''}" data-s="${i}">${ic('check', 16, 3)}</button>${s.kind === 'cardio' ? `<span class="small" style="flex:1">Cardio · <input class="input" type="number" data-r="${i}" value="${s.reps}" style="width:70px;padding:6px"> min</span>` : `<span class="small" style="flex:1">Série ${sets.slice(0, i + 1).filter(x => x.ex === e.name).length}</span><input class="input" type="number" step="0.5" data-k="${i}" value="${s.kg}" style="width:80px;padding:6px"><span class="tiny muted">kg</span><input class="input" type="number" data-r="${i}" value="${s.reps}" style="width:64px;padding:6px"><span class="tiny muted">reps</span>`}</div>` : '').join('')}`).join('')}
      <div class="row mt24" style="justify-content:flex-end"><button class="btn" data-a="close">Descartar</button><button class="btn pri" id="fin">${ic('check', 15)} Finalizar treino</button></div>`;
    m.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s = sets[+b.dataset.s]; s.done = !s.done; if (s.done) { sound('gain'); if (sh.rest) restEnd = Date.now() + sh.rest * 1000; } draw(); });
    m.querySelectorAll('[data-k]').forEach(i => i.onchange = () => sets[+i.dataset.k].kg = +i.value);
    m.querySelectorAll('[data-r]').forEach(i => i.onchange = () => sets[+i.dataset.r].reps = +i.value);
    m.querySelector('#fin').onclick = () => {
      const done = sets.filter(s => s.done); if (!done.length) return toast('Marque pelo menos uma série.');
      const dur = Math.max(1, Math.round((Date.now() - start) / 60000));
      act('POST', '/api/workouts/sessions', { plan_id: sh.id, duration_minutes: dur, sets: sets.map(s => ({ exercise: s.ex, weight_kg: s.kg || 0, reps: s.reps, done: s.done })) }).then(() => { closeModal(); sound('complete'); }).catch(() => {});
    };
  };
  draw();
  UI.timers.ses = setInterval(() => { const s = Math.floor((Date.now() - start) / 1000); const el = m.querySelector('#el'); if (el) el.textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; const r = m.querySelector('#rest'); if (r) { const left = Math.ceil((restEnd - Date.now()) / 1000); r.innerHTML = left > 0 ? `<span class="acc">Descanso ${Math.floor(left / 60)}:${pad(left % 60)}</span>` : restEnd ? '<span class="good">Bora, próxima série</span>' : ''; if (left === 0) sound('streak'); } }, 1000);
};
