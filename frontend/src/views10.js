/* ===================== VÍCIOS: "O que você está vencendo" ===================== */
P.link = 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71';
P.medal = 'M7.2 2h9.6l-3 6h-3.6zM12 22a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 12l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z';
P.crown = 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14';
P.gem = 'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21 8 9l4-6 4 6z';
P.alert = 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01';
P.undo = 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7L3 8';

const MARCOS = [[7, 'link', '7'], [30, 'flame', '30'], [60, 'medal', '60'], [100, 'crown', '100'], [180, 'gem', '180'], [365, 'trophy', '1 ano']];
const GATILHOS = ['Ansiedade', 'Tédio', 'Frustração', 'Solidão', 'Estresse', 'Cansaço', 'Ambiente', 'Outro'];
const VC = { hist: false, animFor: null };
const goodName = () => (S.user.egos && S.user.egos.good) || 'Seu lado forte';
const badName = () => (S.user.egos && S.user.egos.bad) || 'Seu lado fraco';
const egoAv = (side, size = 34) => `<span class="vc-av ${side}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .42)}px">${side === 'good' && S.user.avatar ? `<img src="${esc(S.user.avatar)}" alt="">` : esc((side === 'good' ? goodName() : badName()).trim()[0] || '?').toUpperCase()}</span>`;
const vcDate = k => parseDay(k).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(' de ', ' de ');
const hmBR = ts => tsHM(ts).replace(':', 'h');
function viceStats(v) {
  const d = daysSinceTs(v.since), best = Math.max(v.best, d);
  const next = MARCOS.find(m => m[0] > d), prev = [...MARCOS].reverse().find(m => m[0] <= d);
  return { d, best, next, prev, atRecord: d >= v.best };
}
function liveText(v) {
  const ms = Math.max(0, Date.now() - v.since) % 864e5, h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
  return `mais ${h} h ${pad(m)} min ${pad(s)} s`;
}

/* ---------- anel com os dias ---------- */
function viceRing(v, st, anim) {
  const size = 300, c = size / 2, r = 118, C = 2 * Math.PI * r, p = st.next ? Math.min(1, st.d / st.next[0]) : 1;
  const ang = p * 2 * Math.PI - Math.PI / 2, tx = c + r * Math.cos(ang), ty = c + r * Math.sin(ang);
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = i / 60 * 2 * Math.PI - Math.PI / 2, big = i % 5 === 0, r1 = 140, r2 = big ? 150 : 145; return `<line x1="${c + r1 * Math.cos(a)}" y1="${c + r1 * Math.sin(a)}" x2="${c + r2 * Math.cos(a)}" y2="${c + r2 * Math.sin(a)}" stroke="rgba(255,255,255,${big ? .28 : .12})" stroke-width="${big ? 2 : 1.2}" stroke-linecap="round"/>`; }).join('');
  return `<div class="vc-ring ${anim ? 'anim' : ''}" style="--C:${C};--off:${C * (1 - p)}">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${ticks}
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="14"/>
      <circle class="vc-arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#vcGrad)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}" transform="rotate(-90 ${c} ${c})"/>
      <circle class="vc-tip" cx="${tx}" cy="${ty}" r="8" fill="#fff"/>
      <defs><linearGradient id="vcGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--accent-2)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
    </svg>
    ${st.next ? `<span class="vc-ringbadge" title="Próximo marco: ${st.next[2]}">${ic(st.next[1], 17)}</span>` : ''}
    <div class="vc-ringin"><div class="vc-num" data-to="${st.d}">${anim ? 0 : st.d}</div><div class="vc-dias">${st.d === 1 ? 'dia' : 'dias'}</div><div class="vc-live" id="vcLive">${liveText(v)}</div></div>
  </div>`;
}
function marcosTrack(st) {
  return `<div class="vc-marcos">${MARCOS.map(([n, icon, label], i) => {
    const on = st.best >= n, nxt = st.next && st.next[0] === n;
    return `${i ? `<i class="vc-mline ${on ? 'on' : ''}"></i>` : ''}<div class="vc-marco ${on ? 'on' : ''} ${nxt ? 'next' : ''}" title="${label === '1 ano' ? '1 ano' : label + ' dias'}${on ? ' · conquistado' : ''}"><span>${ic(icon, 17)}</span><b>${label}</b></div>`;
  }).join('')}</div>`;
}

/* ---------- últimos 35 dias ---------- */
function viceCalendar(v) {
  const t = today(), wd = parseDay(t).getUTCDay(), mon = addDays(t, -((wd + 6) % 7)), start = addDays(mon, -28);
  const startTrack = tsDay(Math.min(v.created || v.since, v.since)), streakStart = tsDay(v.since);
  const bad = new Set(v.relapses.map(r => tsDay(r.ts)));
  let tracked = 0, clean = 0;
  const cells = Array.from({ length: 35 }, (_, i) => {
    const k = addDays(start, i), dd = parseDay(k).getUTCDate();
    let cls = 'none';
    if (k > t) cls = 'fut';
    else if (k < startTrack) cls = 'none';
    else if (bad.has(k)) cls = 'bad';
    else if (k >= streakStart) cls = 'cur';
    else cls = 'ok';
    if (k <= t && k >= startTrack) { tracked++; if (cls !== 'bad') clean++; }
    return { k, dd, cls, today: k === t, col: i % 7 };
  });
  cells.forEach((c, i) => { const p = cells[i - 1]; c.join = c.col > 0 && p && ['cur', 'ok'].includes(c.cls) && p.cls === c.cls; });
  return { tracked, clean, html: `<div class="vc-cal">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span class="vc-dow">${x}</span>`).join('')}${cells.map(c => `<span class="vc-day ${c.cls} ${c.join ? 'join' : ''} ${c.today ? 'today' : ''}" title="${fmtDay(c.k)}${c.cls === 'bad' ? ' · recaída' : c.cls === 'cur' || c.cls === 'ok' ? ' · limpo' : ''}"><i>${c.dd}</i></span>`).join('')}</div>` };
}

/* ---------- relógio de 24h das recaídas ---------- */
function viceDial(v) {
  const S2 = 230, c = S2 / 2, r = 86, hrs = v.relapses.map(x => { const [h, m] = tsHM(x.ts).split(':').map(Number); return h + m / 60; });
  const pos = (h, rr) => { const a = h / 24 * 2 * Math.PI - Math.PI / 2; return [c + rr * Math.cos(a), c + rr * Math.sin(a)]; };
  const ticks = Array.from({ length: 48 }, (_, i) => { const big = i % 12 === 0, mid = i % 2 === 0, [x1, y1] = pos(i / 2, r - (big ? 10 : mid ? 6 : 3)), [x2, y2] = pos(i / 2, r); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,${big ? .4 : .16})" stroke-width="${big ? 2 : 1}"/>`; }).join('');
  const [nh, nm] = nowHM().split(':').map(Number), [nx, ny] = pos(nh + nm / 60, r);
  let pattern = 'Sem padrão ainda';
  if (hrs.length >= 3) {
    let bestW = 0, bestC = 0; for (let w = 0; w < 24; w++) { const n = hrs.filter(h => ((h - w + 24) % 24) < 3).length; if (n > bestC) { bestC = n; bestW = w; } }
    if (bestC >= 2) pattern = `Mais recaídas entre ${bestW}h e ${(bestW + 3) % 24}h`;
  }
  return `<div class="vc-dial"><svg viewBox="-16 0 ${S2 + 32} ${S2}" aria-label="Horários das recaídas">
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.14)"/>
      <circle cx="${c}" cy="${c}" r="${r - 26}" fill="rgba(255,255,255,.02)" stroke="rgba(255,255,255,.05)"/>
      ${ticks}
      <text x="${c}" y="14" class="vc-dl" text-anchor="middle">0h</text><text x="${S2 + 12}" y="${c + 4}" class="vc-dl" text-anchor="end">6h</text><text x="${c}" y="${S2 - 2}" class="vc-dl" text-anchor="middle">12h</text><text x="-12" y="${c + 4}" class="vc-dl" text-anchor="start">18h</text>
      ${hrs.map(h => { const [x, y] = pos(h, r); return `<circle cx="${x}" cy="${y}" r="5" class="vc-dot-bad"/>`; }).join('')}
      <circle cx="${nx}" cy="${ny}" r="11" class="vc-now-pulse"/><circle cx="${nx}" cy="${ny}" r="6" class="vc-now"/>
    </svg><div class="vc-dialin"><span class="small muted">${pattern}</span><b class="small">agora ${nh}h</b></div></div>`;
}

/* ---------- tela ---------- */
ROUTES.vices = () => {
  const egosOn = modOn('egos'), ev = egosOn ? egoVotes() : null;
  const header = `<div class="phead"><div><div class="eyebrow">${esc(fmtDay(today(), { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', ''))}</div><h1 class="ptitle"><span>O que você está <span class="acc">vencendo</span></span></h1></div>
    <div class="row">${ev ? `<a class="vc-score" href="#/egos" title="${esc(goodName())} × ${esc(badName())} hoje">${ic('shield', 15)} <b>${ev.good}</b> × <b>${ev.bad}</b></a>` : ''}<button class="helpbtn" data-a="tips" data-k="vices" aria-label="Dicas desta tela">?</button></div></div>`;
  if (!S.vices.length) return `${header}<div class="card vc-in">${empty('shield', 'Nada sendo vencido ainda', 'Dê um nome ao que você quer largar. O contador começa agora e sobe sozinho, até em segundos.', `<button class="btn pri" data-a="viceNew">${ic('plus', 16)} Novo vício</button>`)}</div>`;
  const v = S.vices.find(x => x.focus) || S.vices[0], st = viceStats(v), anim = VC.animFor !== v.id;
  VC.animFor = v.id;
  const cal = viceCalendar(v), last = v.relapses[v.relapses.length - 1];
  const trig = {}; v.relapses.forEach(r => { const k = r.trigger || 'Sem gatilho'; trig[k] = (trig[k] || 0) + 1; });
  const trigs = Object.entries(trig).sort((a, b) => b[1] - a[1]), nR = v.relapses.length;
  const since30 = Date.now() - 30 * 864e5, single = S.vices.length === 1;
  const wins = S.channel.filter(c => c.ts >= since30 && (c.viceId === v.id || (single && !c.viceId)));
  const losses = v.relapses.filter(r => r.ts >= since30).length;
  const pending = v.relapses.filter(r => !r.reviewed && Date.now() - r.ts < 864e5);
  return `${header}
  <div class="vc-tabs">${S.vices.map(x => `<button class="vc-tab ${x === v ? 'on' : ''}" data-a="viceFocus" data-id="${x.id}"><span>${esc(x.name)}</span><b>${daysSinceTs(x.since)} d</b></button>`).join('')}<button class="vc-tab add" data-a="viceNew">${ic('plus', 15)} Novo vício</button></div>
  <div class="vc-grid">
    <div class="card vc-main vc-in">
      <div class="row between"><div class="row" style="gap:10px">${egosOn ? egoAv('good') : `<span class="vc-av good" style="width:34px;height:34px">${ic('shield', 16)}</span>`}<span class="eyebrow vc-holds" style="letter-spacing:.16em">${egosOn ? `${esc(goodName())} segura há` : 'Limpo há'}</span></div>
        <div class="row" style="gap:8px"><span class="chip vc-rec">${ic('trophy', 14)} ${st.atRecord ? 'No seu recorde' : `Recorde: ${st.best} dias`}</span><button class="iconbtn" data-a="viceDel" data-id="${v.id}" aria-label="Excluir vício ${esc(v.name)}">${ic('trash', 16)}</button></div></div>
      <div class="vc-mainbody">
        ${viceRing(v, st, anim)}
        <div class="vc-side">
          ${st.next ? `<div class="vc-next"><span class="vc-nextic">${ic(st.next[1], 26)}<i></i></span><div><div class="eyebrow">Próximo marco · ${st.next[2] === '1 ano' ? '1 ano' : st.next[0] + ' dias'}</div>
            <div class="vc-faltam">Faltam <span class="acc">${st.next[0] - st.d} ${st.next[0] - st.d === 1 ? 'dia' : 'dias'}</span></div>
            <span class="chip mt8">${ic('calendar', 14)} Você chega lá em ${esc(vcDate(addDays(today(), st.next[0] - st.d)))}</span></div></div>`
            : `<div class="vc-next"><span class="vc-nextic on">${ic('trophy', 26)}</span><div><div class="eyebrow">Todos os marcos</div><div class="vc-faltam">Mais de <span class="acc">1 ano</span></div><span class="chip mt8">Você venceu este.</span></div></div>`}
          <hr class="vc-hr">${marcosTrack(st)}
        </div>
      </div>
    </div>
    <div class="card vc-in">
      <div class="row between"><span class="eyebrow">Últimos 35 dias</span><span class="small"><b class="vc-big">${cal.clean}</b> de ${cal.tracked} limpos</span></div>
      ${cal.html}
      <div class="vc-legend"><span><i class="cur"></i>Sequência atual</span><span><i class="ok"></i>Limpo</span><span><i class="bad"></i>Recaída</span><span><i class="today"></i>Hoje</span></div>
      <hr class="vc-hr">
      <div class="vc-lastrow"><div class="small" style="flex:1;min-width:0">${last ? `<div class="row" style="gap:8px;align-items:flex-start"><i class="vc-reddot"></i><div><div>Última recaída: ${esc(vcDate(tsDay(last.ts)))}, ${hmBR(last.ts)}</div>${last.trigger ? `<div class="muted">O que puxou: ${esc(last.trigger)}</div>` : ''}</div></div>` : `<div class="muted">Nenhuma recaída desde que você começou. Segue assim.</div>`}</div>
        <button class="btn vc-relapse" data-a="relapse" data-id="${v.id}">${ic('alert', 16)} Registrar recaída</button></div>
      ${pending.length ? `<div class="vc-review mt12"><div class="small"><b>Revise a recaída</b> de hoje: entender o que puxou devolve +${RULES.relapseReview} XP e vira o seu plano.</div><button class="btn sm pri" data-a="review" data-id="${v.id}" data-r="${pending[0].id}">Revisar</button></div>` : ''}
    </div>
    <div class="card vc-in">
      <div class="row between"><span class="eyebrow">O que te derruba</span>${nR ? `<button class="linkbtn vc-histbtn" data-a="vcHist">${ic(VC.hist ? 'chevd' : 'chev', 14)} ${VC.hist ? 'Fechar histórico' : 'Ver histórico'}</button>` : ''}</div>
      ${VC.hist ? `<div class="vc-hist">${[...v.relapses].reverse().map(r => `<div class="vc-histrow"><span class="chip">${esc(r.trigger || 'Sem gatilho')}</span><span class="tiny muted">${esc(vcDate(tsDay(r.ts)))} de ${parseDay(tsDay(r.ts)).getUTCFullYear()}, ${hmBR(r.ts)}</span>${r.note ? `<div class="small muted" style="flex-basis:100%">${esc(r.note)}</div>` : ''}${r.lesson ? `<div class="small" style="flex-basis:100%">${ic('book', 12)} ${esc(r.lesson)}</div>` : ''}</div>`).join('')}</div>` : ''}
      <div class="vc-derruba">
        <div style="flex:1;min-width:0">
          ${nR ? `<div class="small muted mt12">Das ${nR} recaída${nR === 1 ? '' : 's'} de ${esc(v.name)}</div>${trigs.map(([k, n], i) => `<div class="vc-trig"><div class="row between"><b>${esc(k)}</b><span class="bad small">${n} de ${nR}</span></div><div class="vc-bar"><i style="width:${n / nR * 100}%;animation-delay:${i * .08}s"></i></div></div>`).join('')}`
            : `<div class="small muted mt12">Nenhuma recaída registrada. Se acontecer, o que puxou aparece aqui, para você ver o padrão.</div>`}
          <button class="vc-plan mt16" data-a="vcPlan" data-id="${v.id}"><span class="eyebrow">Seu plano pra essa hora ${ic('edit', 12)}</span><span>${v.plan ? esc(v.plan) : '<span class="muted">Ainda sem plano. Toque para escrever o que você vai fazer quando a vontade vier, ou escreva na revisão de uma recaída.</span>'}</span></button>
        </div>
        ${viceDial(v)}
      </div>
    </div>
    <div class="card vc-in">
      <span class="eyebrow">Vontades vencidas</span>
      ${wins.length || losses ? `<div class="vc-wins"><b class="vc-winsn">${wins.length}</b><span>de ${wins.length + losses} vontade${wins.length + losses === 1 ? '' : 's'} vencida${wins.length === 1 ? '' : 's'} nos últimos 30 dias</span></div>
        ${wins.slice(-3).reverse().map(c => `<div class="tiny muted" style="padding:2px 0">${esc(vcDate(tsDay(c.ts)))}, ${hmBR(c.ts)} · vontade ${c.before} → ${c.after} · ${esc(c.action)}</div>`).join('')}`
        : `<p class="muted small mt12">Nenhuma vontade registrada nos últimos 30 dias. Quando ela vier, toque no botão.</p>`}
      <p class="small mt12">${egosOn ? `Vencer e canalizar vale um voto do ${esc(goodName())}.` : 'Vencer e canalizar conta no seu dia.'}</p>
      <button class="vc-cta mt12" data-a="viceUrge" data-id="${v.id}">${ic('bolt', 18)} Estou com vontade agora</button>
    </div>
  </div>`;
};
A.vcHist = () => { VC.hist = !VC.hist; render(); };
A.viceUrge = el => channelFlow(el.dataset.id);
A.vcPlan = el => {
  const v = S.vices.find(x => x.id === el.dataset.id);
  const m = openModal(`${mhead('Seu plano pra essa hora', 'Quando a vontade vier, o que você vai fazer? Curto e concreto funciona melhor.')}
    <div class="field"><textarea class="input" name="plan" rows="3" autofocus placeholder="Ex.: Quando a vontade vier, não vou levar o celular pro banheiro.">${esc(v.plan || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar plano</button></div>`);
  m.querySelector('#sv').onclick = () => act('PATCH', `/api/vices/${v.id}`, { plan: fval(m, 'plan') }, 'Plano salvo').then(closeModal).catch(() => {});
};

/* ---------- recaída: escolher o gatilho e segurar para confirmar ---------- */
A.relapse = el => {
  const v = S.vices.find(x => x.id === el.dataset.id), st = viceStats(v), egosOn = modOn('egos');
  let trig = '';
  const m = openModal(`<div class="vc-rmodal">
    <div class="row" style="gap:12px;align-items:center">${egosOn ? egoAv('bad', 42) : `<span class="vc-av bad" style="width:42px;height:42px">${ic('alert', 18)}</span>`}<div><h2 style="font-size:19px;margin:0">Registrar recaída</h2><div class="small muted">${esc(v.name)} · agora, ${hmBR(Date.now())}</div></div></div>
    <div class="lbl mt16">O que puxou dessa vez?</div>
    <div class="vc-trigs">${GATILHOS.map(g => `<button class="chip" data-g="${g}">${g}</button>`).join('')}</div>
    <button class="linkbtn tiny mt8" id="vcNoteBtn">+ adicionar uma nota</button>
    <textarea class="input mt8" name="note" rows="2" style="display:none;min-height:64px" placeholder="Onde estava, o que sentiu (opcional)"></textarea>
    <p class="small muted mt12">O contador volta pra zero. Seu recorde de ${st.best} dia${st.best === 1 ? '' : 's'} fica guardado${egosOn ? `, e a recaída conta como voto do ${esc(badName())} hoje` : ''}.</p>
    <button class="vc-hold" id="vcHold"><i></i><span>Segure para registrar · ${RULES.relapse} XP</span></button>
    <div class="tiny muted" style="text-align:center;margin-top:6px">Segure até a barra encher. Soltar antes cancela.</div>
    <button class="btn block mt12" data-a="close">Cancelar</button></div>`);
  m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { trig = trig === b.dataset.g ? '' : b.dataset.g; m.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x.dataset.g === trig)); });
  m.querySelector('#vcNoteBtn').onclick = e => { e.target.remove(); const t = m.querySelector('[name=note]'); t.style.display = ''; t.focus(); };
  const hold = m.querySelector('#vcHold'); let timer = null, done = false;
  const start = e => { if (done) return; e.preventDefault(); hold.classList.add('holding'); timer = setTimeout(fire, 1300); if (navigator.vibrate) navigator.vibrate(10); };
  const stop = () => { if (done) return; hold.classList.remove('holding'); clearTimeout(timer); };
  const fire = async () => {
    done = true; hold.classList.add('done'); if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    try {
      const r = await act('POST', `/api/vices/${v.id}/relapses`, { trigger: trig, note: fval(m, 'note') });
      closeModal(); sound('relapse'); undoBar(v, r && r.relapse_id);
    } catch { done = false; hold.classList.remove('holding', 'done'); }
  };
  hold.addEventListener('pointerdown', start); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => hold.addEventListener(ev, stop));
  hold.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
  hold.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  hold.addEventListener('contextmenu', e => e.preventDefault());
};
function undoBar(v, rid) {
  $('#vcUndo')?.remove(); if (!rid) return;
  const el = document.createElement('div'); el.id = 'vcUndo';
  el.innerHTML = `<div class="row between" style="gap:14px"><span class="small">Recaída registrada. O recorde ficou guardado.</span><button class="btn sm" id="vcUndoBtn">${ic('undo', 14)} Desfazer</button></div><div class="vc-undobar"><i></i></div>`;
  document.body.appendChild(el);
  const kill = setTimeout(() => el.remove(), 10000);
  el.querySelector('#vcUndoBtn').onclick = async () => { clearTimeout(kill); el.remove(); await act('DELETE', `/api/vices/${v.id}/relapses/${rid}`, null, 'Recaída desfeita. O contador voltou.'); };
}
// revisão: além do aprendizado, pode virar o plano da hora difícil
A.review = el => {
  const v = S.vices.find(x => x.id === el.dataset.id), r = v.relapses.find(x => x.id === el.dataset.r);
  const m = openModal(`${mhead('Revisar a recaída', 'Sem julgamento. Entender o que puxou é o que muda a próxima vez.')}
    <div class="field"><label>O que aconteceu e o que aprendi</label><textarea class="input" name="lesson" rows="3" autofocus placeholder="Ex.: Domingo à noite, sozinho, com o celular na cama."></textarea></div>
    <div class="field"><label>Meu plano pra essa hora <span class="dim">(aparece na tela de vícios)</span></label><textarea class="input" name="plan" rows="2" placeholder="Quando a vontade vier, eu vou…">${esc(v.plan || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar revisão</button></div>`);
  m.querySelector('#sv').onclick = async () => {
    const l = fval(m, 'lesson'); if (!l) return; const plan = fval(m, 'plan');
    try { if (plan !== (v.plan || '')) await api('PATCH', `/api/vices/${v.id}`, { plan }); await act('POST', `/api/vices/${v.id}/relapses/${r.id}/review`, { lesson: l }); closeModal(); } catch { }
  };
};

/* ---------- vida da tela: contador ao vivo e número subindo ---------- */
setInterval(() => { const el = $('#vcLive'); if (!el || route() !== 'vices' || !S) return; const v = S.vices.find(x => x.focus) || S.vices[0]; if (v) el.textContent = liveText(v); }, 1000);
const _render10 = render;
render = function () {
  const prev = VC.lastRoute; VC.lastRoute = S && S.onboarded ? route() : null;
  if (VC.lastRoute === 'vices' && prev !== 'vices') VC.animFor = null; // entrou na tela: anima de novo
  _render10();
  // entrada suave dos cartões quando muda de tela
  const main = $('.main');
  if (main && VC.lastRoute && prev !== VC.lastRoute) { main.querySelectorAll('.card').forEach((c, i) => { if (i < 14) c.style.setProperty('--i', i); }); main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); setTimeout(() => main.classList.remove('enter'), 1200); }
  const num = $('.vc-ring.anim .vc-num');
  if (num) { const to = +num.dataset.to, t0 = performance.now(), dur = 900; const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); num.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
};

/* ---------- realce ao clicar (botões, chips e abas) ---------- */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn, .chip, .iconbtn, .as-corner, .vc-tab, .vc-cta, .vc-plan, .helpbtn'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2, w = document.createElement('span');
  w.className = 'ripple'; w.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.appendChild(w); setTimeout(() => w.remove(), 600);
}, { passive: true });
