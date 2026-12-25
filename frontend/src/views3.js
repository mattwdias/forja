/* ===================== telas · parte 3 ===================== */

/* ============ FINANÇAS ============ */
const FIN_COLORS = { 'Alimentação': '#fb923c', Transporte: '#60a5fa', Moradia: '#a78bfa', 'Saúde': '#f87171', 'Educação': '#fbbf24', Lazer: '#34d399', Roupas: '#f472b6', Assinaturas: '#2dd4bf', Contas: '#94a3b8', 'Salário': '#4ade80', Freela: '#22d3ee', Outros: '#a8a29e' };
const finColor = c => FIN_COLORS[c] || '#a8a29e';
ROUTES.finance = () => {
  const mk = UI.finMonth || today().slice(0, 7); const [y, mo] = mk.split('-').map(Number);
  const es = S.fin.entries.filter(e => e.date.startsWith(mk)).sort((a, b) => b.date.localeCompare(a.date));
  const inc = sum(es.filter(e => e.type === 'in').map(e => e.amount)), out = sum(es.filter(e => e.type === 'out').map(e => e.amount)), bal = inc - out;
  const byCat = {}; es.filter(e => e.type === 'out').forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.amount);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]), mxIO = Math.max(inc, out, 1);
  const top = cats.slice(0, 6), rest = sum(cats.slice(6).map(c => c[1]));
  const segs = [...top.map(([c, v]) => ({ v, color: finColor(c), label: `${c}: ${brl(v)}` })), ...(rest ? [{ v: rest, color: '#57534e', label: `Outras: ${brl(rest)}` }] : [])];
  const nIn = es.filter(e => e.type === 'in').length, nOut = es.filter(e => e.type === 'out').length;
  return `
  ${head('Controle simples de receitas e despesas', 'Suas finanças', `<label class="btn" title="Mande o print ou PDF do extrato do banco: a IA lança tudo">${ic('image', 16)} Lançar extrato<input type="file" accept="image/*,application/pdf" multiple data-c="finStatement" hidden></label><button class="btn pri" data-a="finNew">${ic('plus', 16)} Nova entrada</button>`, 'finance')}
  <div class="card hero">
    <div class="row between fn-month"><button class="iconbtn" data-a="finMonth" data-d="-1" aria-label="Mês anterior">${ic('chevl')}</button><b>${MES[mo - 1][0].toUpperCase() + MES[mo - 1].slice(1)} de ${y}</b><button class="iconbtn" data-a="finMonth" data-d="1" aria-label="Próximo mês">${ic('chev')}</button></div>
    <div class="hx">
      ${donut(segs, out ? `<div class="hx-cap" style="margin:0 0 4px">gastos no mês</div><div class="fn-total">${brl(out)}</div><div class="tiny muted" style="margin-top:4px">${nOut} lançamento${nOut === 1 ? '' : 's'}</div>` : `<div class="hx-cap">sem gastos<br>neste mês</div>`, 210)}
      <div class="hx-body">
        <div class="eyebrow">Saldo do mês</div>
        <div class="hx-title ${bal < 0 ? 'bad' : 'good'}">${bal < 0 ? '−' : ''}${brl(Math.abs(bal))}</div>
        <div class="small muted mt8">${inc ? out <= inc ? `Você gastou ${Math.round(out / inc * 100)}% do que entrou.` : `Saiu ${brl(out - inc)} a mais do que entrou.` : out ? 'Nenhuma receita lançada neste mês.' : 'Nenhum lançamento neste mês. Use "Nova entrada" ou mande o extrato.'}</div>
        <div class="fn-io mt16">
          <div class="fn-iorow"><span class="small">${ic('download', 14)} Receitas</span><div class="fn-bar"><i style="width:${inc / mxIO * 100}%;background:linear-gradient(90deg,#16a34a,#4ade80)"></i></div><b class="good">${brl(inc)}</b></div>
          <div class="fn-iorow"><span class="small">${ic('upload', 14)} Despesas</span><div class="fn-bar"><i style="width:${out / mxIO * 100}%;background:linear-gradient(90deg,#b91c1c,#f87171)"></i></div><b class="bad">${brl(out)}</b></div>
        </div>
        <div class="tiny muted mt8">${nIn} receita${nIn === 1 ? '' : 's'} · ${nOut} despesa${nOut === 1 ? '' : 's'}</div>
      </div>
      <div class="gl-week">
        <div class="eyebrow mb8">Para onde foi</div>
        ${cats.length ? cats.slice(0, 7).map(([c, v]) => `<div class="rt-cat" style="--c:${finColor(c)}"><i></i><span>${esc(c)}</span><b>${Math.round(v / out * 100)}%</b><div class="tiny muted" style="grid-column:2/-1;margin-top:-2px">${brl(v)}</div></div>`).join('') : '<p class="small muted">Sem despesas no mês.</p>'}
      </div>
    </div>
  </div>
  <div class="grid g2 mt16" style="align-items:start">
    <div class="card"><div class="ctitle"><span>Lançamentos</span><span>${es.length} no mês</span></div>${es.length ? es.map(e => `<div class="item fn-item"><span class="fn-ic" style="--c:${e.type === 'in' ? '#4ade80' : finColor(e.cat)}">${ic(e.type === 'in' ? 'download' : 'upload', 15)}</span><div style="flex:1;min-width:0"><div class="lbl small">${esc(e.desc || e.cat)}</div><div class="tiny muted">${fmtShort(e.date)} · ${esc(e.cat)}${e.recurId ? ' · recorrente' : ''}</div></div><b class="small ${e.type === 'in' ? 'good' : ''}">${e.type === 'in' ? '+' : '−'}${brl(e.amount)}</b><button class="iconbtn" data-a="finDel" data-id="${e.id}" aria-label="Excluir">${ic('trash', 14)}</button></div>`).join('') : '<div class="muted small">Nenhuma entrada neste mês. Use "Nova entrada" para começar.</div>'}</div>
    <div class="col" style="gap:16px">
      <div class="card"><div class="ctitle"><span>Caixinhas</span><button class="btn sm" data-a="boxNew">${ic('plus', 13)} Nova</button></div>${S.fin.boxes.length ? S.fin.boxes.map(b => { const p = b.goal ? b.saved / b.goal : 0; return `<div class="fn-box">${miniRing(p, p >= 1 ? 'var(--good)' : 'var(--accent)', 58, `${Math.min(999, Math.round(p * 100))}%`)}<div style="flex:1;min-width:0"><div class="row between small" style="gap:8px"><b>${esc(b.name)}</b><span class="muted">${brl(b.saved)} de ${brl(b.goal)}</span></div><div class="tiny mt8 ${p >= 1 ? 'good' : 'muted'}">${p >= 1 ? 'Meta batida!' : `faltam ${brl(b.goal - b.saved)}`}</div><div class="row mt8" style="gap:6px"><button class="btn sm" data-a="boxMove" data-id="${b.id}" data-d="1">Guardar</button><button class="btn sm" data-a="boxMove" data-id="${b.id}" data-d="-1">Retirar</button><button class="iconbtn" style="margin-left:auto" data-a="boxDel" data-id="${b.id}" aria-label="Apagar caixinha">${ic('trash', 13)}</button></div></div></div>`; }).join('') : '<div class="muted small">Guarde para um objetivo, tipo viagem ou notebook, e acompanhe quanto falta.</div>'}</div>
      <div class="card"><div class="ctitle">Recorrentes</div>${S.fin.recurring.length ? S.fin.recurring.map(r => `<div class="row between small" style="padding:6px 0;gap:8px"><span class="row" style="gap:8px;min-width:0"><span class="dot" style="background:${r.type === 'in' ? '#4ade80' : finColor(r.cat)}"></span><span>${esc(r.desc)} <span class="muted">· ${{ week: 'toda semana', month: 'todo mês', year: 'todo ano' }[r.every]}</span></span></span><span class="row"><b class="${r.type === 'in' ? 'good' : ''}">${r.type === 'in' ? '+' : '−'}${brl(r.amount)}</b><button class="iconbtn" data-a="recDel" data-id="${r.id}" aria-label="Parar">${ic('x', 14)}</button></span></div>`).join('') : '<div class="muted small">Conta que se repete, tipo academia ou salário: cadastre uma vez em Nova entrada e ela entra sozinha.</div>'}</div>
    </div>
  </div>`;
};
A.finMonth = el => { const mk = UI.finMonth || today().slice(0, 7); const [y, m] = mk.split('-').map(Number); UI.finMonth = new Date(Date.UTC(y, m - 1 + Number(el.dataset.d), 1)).toISOString().slice(0, 7); render(); };
A.finDel = el => act('DELETE', `/api/finance/entries/${el.dataset.id}`);
A.recDel = el => { const r = S.fin.recurring.find(x => x.id === el.dataset.id); confirmBox('Parar recorrência?', `"${esc(r.desc)}" para de entrar sozinha. Lançamentos antigos continuam.`, 'Parar', () => act('DELETE', `/api/finance/recurring/${r.id}`)); };
A.finNew = () => {
  const m = openModal(`${mhead('Nova entrada')}
    <div class="field"><label>Receita ou despesa</label>${seg('type', [['out', 'Despesa'], ['in', 'Receita']], 'out')}</div>
    <div class="field"><label>Valor (${EN ? '$' : 'R$'})</label><input class="input" name="amount" inputmode="decimal" placeholder="${EN ? '0.00' : '0,00'}" autofocus></div>
    <div class="field"><label>Categoria</label>${seg('cat', FIN_CATS.map(c => [c, c]), 'Alimentação')}</div>
    <div class="field"><label>Descrição <span class="dim">(opcional)</span></label><input class="input" name="desc" placeholder="Mercado, gasolina, cliente…"></div>
    <div class="field"><label>Repete</label>${seg('rep', [['no', 'Não repete'], ['week', 'Toda semana'], ['month', 'Todo mês'], ['year', 'Todo ano']], 'no')}</div>
    <div class="field"><label>Data</label><input class="input" type="date" name="date" value="${today()}" style="max-width:200px"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Adicionar</button></div>`);
  m.querySelector('#sv').onclick = () => {
    const amount = parseMoney(fval(m, 'amount'));
    if (!(amount > 0)) return m.querySelector('[name=amount]').focus();
    const day = fval(m, 'date') || today(), rep = segVal(m, 'rep');
    UI.finMonth = day.slice(0, 7);
    act('POST', '/api/finance/entries', { type: segVal(m, 'type') === 'in' ? 'income' : 'expense', amount, category: segVal(m, 'cat'), description: fval(m, 'desc'), day, repeat: rep === 'no' ? 'none' : rep }, 'Lançamento adicionado').then(closeModal).catch(() => {});
  };
};
A.boxNew = () => {
  const m = openModal(`${mhead('Nova caixinha')}<div class="field"><label>Objetivo</label><input class="input" name="name" placeholder="Ex: viagem, notebook" autofocus></div><div class="field"><label>Meta (R$)</label><input class="input" name="goal" inputmode="decimal" placeholder="3000"></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Criar</button></div>`);
  m.querySelector('#sv').onclick = () => { const name = fval(m, 'name'), goal = parseMoney(fval(m, 'goal')); if (!name || !(goal > 0)) return; act('POST', '/api/finance/savings-goals', { name, target: goal }).then(closeModal).catch(() => {}); };
};
A.boxMove = el => {
  const b = S.fin.boxes.find(x => x.id === el.dataset.id), dir = +el.dataset.d;
  const m = openModal(`${mhead(dir > 0 ? 'Guardar na caixinha' : 'Retirar da caixinha', esc(b.name))}<div class="field"><label>Valor (${EN ? '$' : 'R$'})</label><input class="input" name="v" inputmode="decimal" autofocus></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${dir > 0 ? 'Guardar' : 'Retirar'}</button></div>`);
  m.querySelector('#sv').onclick = () => { const v = parseMoney(fval(m, 'v')); if (!(v > 0)) return; act('POST', `/api/finance/savings-goals/${b.id}/${dir > 0 ? 'deposit' : 'withdraw'}`, { amount: v }).then(() => { closeModal(); }).catch(() => {}); };
};
A.boxDel = el => { const b = S.fin.boxes.find(x => x.id === el.dataset.id); confirmBox('Apagar caixinha?', `"${esc(b.name)}" será removida.`, 'Apagar', () => act('DELETE', `/api/finance/savings-goals/${b.id}`)); };

/* ============ CALENDÁRIO ============ */
function dayDetail(d) {
  const x = dayXP(d), st = dayStatus(d), ch = S.channel.filter(c => tsDay(c.ts) === d).length;
  return `<div class="ctitle">${fmtDay(d)}</div>
    <div class="row wrap" style="gap:6px"><span class="tag good">+${x.gained}</span><span class="tag bad">−${x.lost}</span>${st.total ? `<span class="tag">checklist ${st.n}/${st.total}</span>` : ''}${ch ? `<span class="tag">${ch} canalização</span>` : ''}${S.egos.refl[d] ? `<span class="tag ${S.egos.refl[d] === 'good' ? 'good' : 'bad'}">${esc(egoName(S.egos.refl[d]))}</span>` : ''}</div>
    <div class="feed mt12">${x.events.sort((a, b) => a.ts - b.ts).map(e => `<div class="fi"><span class="small">${esc(e.reason)}</span><b class="small ${e.amount > 0 ? 'good' : 'bad'}">${e.amount > 0 ? '+' : ''}${e.amount}</b></div>`).join('') || '<div class="muted small">Nada registrado.</div>'}</div>
    ${S.diary[d] ? `<div class="flabel mt16 mb8">Diário</div><p class="small muted" style="display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${esc(S.diary[d].text)}</p><button class="btn sm mt8" data-a="diaryDay" data-d="${d}">Ler inteiro</button>` : ''}`;
}
A.calMonth = el => { const mk = UI.calMonth || today().slice(0, 7); const [y, m] = mk.split('-').map(Number); UI.calMonth = new Date(Date.UTC(y, m - 1 + Number(el.dataset.d), 1)).toISOString().slice(0, 7); render(); };
A.calSel = el => { UI.calSel = el.dataset.d; render(); };

/* ============ EGOS ============ */
const QUOTES = [['A sorte é o que acontece quando a preparação encontra a oportunidade.', 'Sêneca'], ['Somos o que fazemos repetidamente.', 'Will Durant, sobre Aristóteles'], ['Você tem poder sobre sua mente, não sobre os eventos.', 'Marco Aurélio'], ['Não é porque as coisas são difíceis que não ousamos; é porque não ousamos que são difíceis.', 'Sêneca'], ['Quem conquista a si mesmo é mais forte que quem conquista mil batalhas.', 'Provérbio budista'], ['A disciplina é a ponte entre metas e realizações.', 'Jim Rohn'], ['Primeiro diga a si mesmo o que você quer ser; depois faça o que tem de fazer.', 'Epicteto'], ['A dor da disciplina pesa gramas; a do arrependimento, toneladas.', 'Jim Rohn']];
A.refl = el => { const had = S.egos.refl[today()]; act('PUT', '/api/egos/reflection', { winner: el.dataset.v }, had ? 'Reflexão atualizada' : null).then(() => { if (!had) sound('reflection'); }); };
A.egoEdit = el => {
  const s = el.dataset.s;
  const m = openModal(`${mhead(s === 'good' ? 'Seu melhor lado' : 'Seu pior lado')}<div class="field"><label>Nome</label><input class="input" name="n" value="${esc(egoName(s))}"></div><div class="field"><label>Ficha</label><textarea class="input" name="f" rows="5" placeholder="${s === 'good' ? 'O que ele faz, as regras que não quebra' : 'Quando aparece, o que fala para te convencer'}">${esc(S.egos.sheets[s])}</textarea></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`);
  m.querySelector('#sv').onclick = () => act('PATCH', '/api/egos', { [s + '_name']: fval(m, 'n') || egoName(s), [s + '_profile']: fval(m, 'f') }).then(closeModal).catch(() => {});
};

/* ============ PERFIL ============ */
const BADGE_CAT_LABEL = { basics: 'Base', mind: 'Mente', quests: 'Missões', challenges: 'Desafios', egos: 'Egos', goals: 'Metas', system: 'Sistema' };
const RARITY = { common: ['Comum', 'comum'], rare: ['Raro', 'raro'], epic: ['Épico', 'epico'], legendary: ['Lendário', 'lendario'] };
const TZS = [['America/Sao_Paulo', 'Brasília (GMT−3)'], ['America/Manaus', 'Manaus (GMT−4)'], ['America/Belem', 'Belém (GMT−3)'], ['America/Rio_Branco', 'Rio Branco (GMT−5)'], ['America/Noronha', 'Noronha (GMT−2)'], ['UTC', 'UTC'], ['America/New_York', 'Nova York'], ['America/Chicago', 'Chicago'], ['America/Denver', 'Denver'], ['America/Phoenix', 'Phoenix'], ['America/Los_Angeles', 'Los Angeles'], ['America/Anchorage', 'Anchorage'], ['Pacific/Honolulu', 'Honolulu'], ['Europe/Lisbon', 'Lisboa'], ['Europe/London', 'Londres'], ['Europe/Paris', 'Paris'], ['Asia/Tokyo', 'Tóquio'], ['Australia/Sydney', 'Sydney']];
const SOUNDS = [['complete', 'Checklist completo', 'vitória curta'], ['levelup', 'Subiu de nível', 'fanfarra'], ['channel', 'Canalização', 'impulso'], ['streak', 'Sequência', 'combo'], ['lose', 'XP perdido', 'baque'], ['relapse', 'Recaída', 'tom neutro'], ['prestige', 'Prestígio', 'ascensão'], ['badge', 'Medalha nova', 'conquista'], ['reflection', 'Reflexão', 'sino suave']];
ROUTES.profile = () => {
  const L = levelInfo(), tr = tierOf(L.level), st = stats();
  const wk = Array.from({ length: 7 }, (_, i) => dayXP(addDays(today(), -i)));
  const wg = sum(wk.map(x => x.gained)), wl = sum(wk.map(x => x.lost));
  const totalH = Object.values(S.done).reduce((n, d) => n + Object.keys(d).length, 0);
  const cat = UI.badgeCat, BL = S.badgeList, earned = BL.filter(b => b.earned).length;
  const list = BL.filter(b => cat === 'Todas' || b.category === cat);
  const canPrestige = L.level >= PRESTIGE_LEVEL && S.user.prestige < PRESTIGE_MAX;
  return `
  ${head('Sua conta', 'Perfil e ajustes', '', 'profile')}
  <div class="card hero">
    <div class="hx">
      ${heroRing('profile', L.cur / L.need, `<label class="avatar pf-av" title="Trocar foto de perfil" style="${S.user.avatar ? `background-image:url(${S.user.avatar})` : ''}">${S.user.avatar ? '' : esc((S.user.name || '?')[0].toUpperCase())}<input type="file" accept="image/*" data-c="avatarUp" hidden><span class="lv" style="padding:3px;line-height:0">${ic('edit', 11, 2.4)}</span></label>`, 210)}
      <div class="hx-body">
        <div class="eyebrow" style="color:${tr[2]}">${ic('bolt', 12)} ${tr[1]}${S.user.prestige ? ` · ${'★'.repeat(S.user.prestige)}` : ''}</div>
        <div class="row" style="gap:6px"><div class="hx-title">${esc(S.user.name || 'Sem nome')}</div><button class="iconbtn" data-a="nameEdit" aria-label="Editar nome">${ic('edit', 16)}</button></div>
        <div class="row wrap mt8" style="gap:6px"><span class="chip"><b>Nível ${L.level}</b></span><span class="chip">${L.cur} / ${L.need} XP</span><span class="chip">faltam ${L.need - L.cur} para o ${L.level + 1}</span></div>
        <hr class="vc-hr">
        <div class="vc-marcos pf-tiers">${TIERS.map(([lv, name, color], i) => { const on = L.level >= lv, nx = !on && (i === 0 || L.level >= TIERS[i - 1][0]); return `${i ? `<i class="vc-mline ${on ? 'on' : ''}"></i>` : ''}<div class="vc-marco ${on ? 'on' : ''} ${nx ? 'next' : ''}" style="--tc:${color}" title="${name} · nível ${lv}"><span>${ic(on ? 'star' : 'lock', 17)}</span><b>${name}</b><small class="tiny muted">nv ${lv}</small></div>`; }).join('')}</div>
        <div class="row mt16"><button class="btn sm" data-a="share">${ic('share', 14)} Compartilhar progresso</button></div>
      </div>
      <div class="hx-stats">
        <div class="eyebrow">Esta semana</div>
        ${statRow('', 'trend', '#4ade80', `+${countUp(wg)}`, 'XP ganho', '7 dias')}
        ${statRow('', 'alert', '#f87171', `−${wl}`, 'XP perdido', `saldo ${wg - wl >= 0 ? '+' : ''}${wg - wl}`)}
        ${statRow('', 'bolt', 'var(--accent)', countUp(L.total), 'XP total', `${earned} de ${BL.length} medalhas`)}
      </div>
    </div>
  </div>
  <div class="section-label">Estatísticas gerais</div>
  <div class="grid g6">${[['Dias ativos', st.activeDays, 'calendar', '#60a5fa'], ['XP total', L.total, 'bolt', '#fbbf24'], ['Hábitos feitos', totalH, 'checksq', '#4ade80'], ['Melhor sequência limpa', st.bestClean, 'noentry', '#34d399'], ['Canalizações', st.channels, 'rocket', '#fb923c'], ['Reflexões', st.reflections, 'mask', '#a78bfa']].map(([l, v, i, c]) => `<div class="card pf-stat" style="--c:${c}"><span class="si">${ic(i, 18)}</span><div class="mid mt12">${countUp(v)}</div><div class="tiny muted">${l}</div></div>`).join('')}</div>
  <div class="section-label">Personalização</div>
  ${personalizeCard()}
  <div class="section-label">Módulos</div>
  ${modulesCard()}
  <div class="grid g2 mt16" style="align-items:start">
    <div class="col" style="gap:14px">
${modOn('diary') ? `<div class="card"><div class="row between"><div><div class="lbl">Diário de papel</div><div class="small muted">Ligue se você escreve num caderno. O diário do app para de dar e de tirar XP.</div></div>${sw(S.user.paperDiary, 'paper')}</div></div>` : ''}
      <div class="card"><div class="row between mb12"><div><div class="lbl">Sons do app</div><div class="small muted">Toque num som para ouvir.</div></div>${sw(S.user.sounds, 'sounds')}</div><div class="grid g3">${SOUNDS.map(([k, l, d]) => `<button class="card link" style="padding:10px;text-align:left" data-a="hear" data-k="${k}"><div class="small lbl">${l}</div><div class="tiny muted">${d}</div></button>`).join('')}</div></div>
      <div class="card"><div class="ctitle">Prestígio</div><p class="small muted">No nível ${PRESTIGE_LEVEL} dá para voltar ao 1 com uma estrela. É irreversível, e é a prova de que você dominou o ciclo inteiro.</p><div class="row mt12">${[1, 2, 3].map(i => `<span class="chip ${S.user.prestige >= i ? 'acc' : ''}">${'★'.repeat(i)} Prestígio ${'I'.repeat(i)}</span>`).join('')}</div><button class="btn ${canPrestige ? 'pri' : ''} mt12" data-a="prestige" ${canPrestige ? '' : 'disabled'}>${canPrestige ? 'Fazer prestígio' : S.user.prestige >= PRESTIGE_MAX ? 'Prestígio máximo' : `Disponível no nível ${PRESTIGE_LEVEL}`}</button></div>
    </div>
    <div class="col" style="gap:14px">
      <div class="card"><div class="ctitle">Como se perde XP</div>${[['Recaída', 'por recaída registrada; revisar em até 24h devolve +' + RULES.relapseReview, RULES.relapse], ['Checklist incompleto', 'por dia que fecha incompleto', RULES.incomplete], ['Sequência zerada', 'dia incompleto sem escudo; o escudo segura a sequência e evita essa perda', RULES.streakLost], ['Diário não escrito', 'por dia sem escrever', RULES.noDiary], ['Quest abandonada', 'por quest abandonada', RULES.questAbandon]].map(([a, b, c]) => `<div class="item"><div style="flex:1"><div class="lbl small">${a}</div><div class="tiny muted">${b}</div></div><b class="bad">${c}</b></div>`).join('')}<div class="small muted mt12">No máximo ${RULES.dailyLossCap} XP a menos por dia. Desmarcar um item só devolve o que ele deu.</div></div>
      <div class="card"><div class="ctitle">Fuso horário</div><p class="small muted mb12">É o fuso que decide o que é "hoje": quando o checklist zera e quando o XP entra e sai. Agora são ${nowHM()}.</p><div class="row"><select class="input" data-c="tz">${TZS.map(([v, l]) => `<option value="${v}" ${S.user.tz === v ? 'selected' : ''}>${l}</option>`).join('')}${TZS.some(z => z[0] === S.user.tz) ? '' : `<option selected value="${S.user.tz}">${S.user.tz}</option>`}</select><button class="btn sm" data-a="tzDevice">Usar o do aparelho</button></div></div>
      <div class="card"><div class="ctitle">Sua cidade</div><p class="small muted mb12">Usada em Gerar quest, para sugerir eventos e lugares perto de você.</p><input class="input" data-c="city" value="${esc(S.user.city)}" placeholder="Ex.: São Paulo" maxlength="80"></div>
      ${apiCard()}
      <div class="card"><div class="ctitle">Idioma</div><p class="small muted mb12">O app inteiro troca de língua. Conversas, notas e o que você escreveu ficam como estão.</p>${langSwitch('')}</div>
      <div class="card"><div class="ctitle">Seus dados</div><p class="small muted mb12">Tudo fica no banco SQLite do servidor (arquivo data/forja.db). Exportar gera um .zip com todos os dados (backup.json) e as notas em .md, por pasta.</p><div class="col"><button class="btn block" data-a="export">${ic('download', 15)} Exportar tudo (.zip)</button><label class="btn block">${ic('upload', 15)} Importar backup (.zip ou .json)<input type="file" accept=".zip,.json,application/zip,application/json" data-c="import" hidden></label><button class="btn block" data-a="demo">${ic('sparkle', 15)} Recarregar dados de exemplo</button><button class="btn block" data-a="logout">${ic('logout', 15)} Sair da conta</button><button class="btn danger block" data-a="wipe">${ic('trash', 15)} Apagar tudo e começar do zero</button></div></div>
    </div>
  </div>
  <div class="section-label">Conquistas · ${earned} de ${BL.length} medalhas</div>
  <div class="card"><div class="row wrap mb12">${['Todas', ...Object.keys(BADGE_CAT_LABEL)].map(c => { const n = BL.filter(b => c === 'Todas' || b.category === c); if (!n.length) return ''; return `<button class="chip ${cat === c ? 'on' : ''}" data-a="badgeCat" data-v="${c}">${c === 'Todas' ? 'Todas' : BADGE_CAT_LABEL[c]}${c === 'Todas' ? '' : ` ${n.filter(b => b.earned).length}/${n.length}`}</button>`; }).join('')}</div>
    <div class="badges">${list.map(b => { const rar = RARITY[b.rarity] || [b.rarity, 'comum']; return `<div class="badge rar-${rar[1]} ${b.earned ? 'got' : ''}" title="${esc(b.name)} · ${rar[0]} · ${b.earned ? 'conquistada' : 'fechada'}. ${esc(b.description)}"><div class="bi">${ic(b.earned ? 'trophy' : 'lock', 20)}</div><div class="bn">${esc(b.name)}</div><div class="tiny dim" style="margin-top:3px">${rar[0]}</div></div>`; }).join('')}</div>
    <div class="small muted mt12">As medalhas atualizam sozinhas conforme você usa o app.</div></div>`;
};
function personalizeCard() {
  const mode = S.user.bgMode || (S.user.bg ? 'photo' : 'none');
  const tile = (on, inner, label, attrs) => `<div class="ptile ${on ? 'on' : ''}" ${attrs}><div class="pv">${inner}</div><span>${label}</span></div>`;
  return `<div class="card hl"><div class="row between wrap"><div><div class="lbl">Deixe o app com a sua cara</div><div class="small muted">A cor de destaque vale para o app inteiro. Para o fundo, qualquer foto serve: o app corta no centro, em pé ou deitada.</div></div><button class="btn sm" data-a="themeReset">Voltar tudo ao padrão</button></div>
    <div class="flabel mt16 mb8">Cor de destaque</div><div class="row wrap">${ACCENTS.map(([n, c]) => `<button class="swl ${S.user.accent === c ? 'on' : ''}" data-a="accent" data-c="${c}"><i style="background:${c}"></i>${n}</button>`).join('')}<label class="swl ${ACCENTS.some(a => a[1] === S.user.accent) ? '' : 'on'}" title="Qualquer cor"><i style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)"></i>Outra<input type="color" data-c="accentPick" value="${S.user.accent}" style="position:absolute;opacity:0;width:1px;height:1px"></label></div>
    <div class="flabel mt24 mb8">Foto de perfil</div>
    <div class="ptiles">
      ${tile(!S.user.avatar, `<span style="font-size:22px;font-weight:800">${esc((S.user.name || '?')[0].toUpperCase())}</span>`, 'Inicial', 'data-a="avatarDel"')}
      ${S.user.avatar ? tile(true, `<span style="display:block;width:54px;height:54px;border-radius:50%;background:url(${S.user.avatar}) center/cover"></span>`, 'A sua', '') : ''}
      <label class="ptile up"><div class="pv">${ic('upload', 22)}</div><span>${S.user.avatar ? 'Trocar' : 'Enviar foto'}</span><input type="file" accept="image/*" data-c="avatarUp" hidden></label>
    </div>
    <div class="flabel mt24 mb8">Fundo do app</div>
    <div class="ptiles">
      ${tile(mode === 'none', `<span class="ph" style="background:#0b0b0d"></span><b class="aa">Aa</b>`, 'Nenhum', 'data-a="bgMode" data-v="none"')}
      ${BG_PRESETS.map(([k, n, css]) => tile(mode === k, `<span class="ph" style="background:${css};background-size:cover;background-position:center"></span><b class="aa">Aa</b>`, n, `data-a="bgMode" data-v="${k}"`)).join('')}
      ${S.user.bg ? tile(mode === 'photo', `<span class="ph" style="background-image:url(${S.user.bg})"></span><b class="aa">Aa</b>`, 'A sua', 'data-a="bgMode" data-v="photo"') : ''}
      <label class="ptile up"><div class="pv">${ic('image', 22)}</div><span>${S.user.bg ? 'Trocar foto' : 'Enviar foto'}</span><input type="file" accept="image/*" data-c="bgUp" hidden></label>
    </div>
    ${mode !== 'none' ? `<div class="row mt16" style="gap:14px;max-width:460px"><span class="small muted" style="white-space:nowrap">Escurecer o fundo</span><input type="range" min="0.3" max="0.92" step="0.02" value="${S.user.bgDim ?? .6}" data-c="bgDim"><span class="small muted">${Math.round((S.user.bgDim ?? .6) * 100)}%</span></div>` : ''}
    ${S.user.bg ? `<button class="btn sm mt12" data-a="bgDel">${ic('trash', 13)} Apagar minha foto de fundo</button>` : ''}
  </div>`;
}
A.bgMode = el => act('PATCH', '/api/profile', { background_preset: el.dataset.v });
A.badgeCat = el => { UI.badgeCat = el.dataset.v; render(); };
A.nameEdit = () => { const m = openModal(`${mhead('Seu nome')}<div class="field"><input class="input" name="n" value="${esc(S.user.name)}" autofocus></div><div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`); m.querySelector('#sv').onclick = () => act('PATCH', '/api/profile', { name: fval(m, 'n') || S.user.name }).then(closeModal).catch(() => {}); };
A.accent = el => act('PATCH', '/api/profile', { accent_color: el.dataset.c });
A.themeReset = () => act('PATCH', '/api/profile', { accent_color: '#ffffff', background_preset: BG_DEFAULT, background_dim: 0.6 }, 'Visual voltou ao padrão. Suas fotos continuam salvas.');
A.avatarDel = () => act('DELETE', '/api/profile/avatar');
A.bgDel = () => act('DELETE', '/api/profile/background');
A.paper = () => act('PATCH', '/api/profile', { paper_diary: !S.user.paperDiary });
A.sounds = () => act('PATCH', '/api/profile', { sounds_enabled: !S.user.sounds });
A.hear = el => sound(el.dataset.k, true);
A.tzDevice = () => act('PATCH', '/api/profile', { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, 'Fuso atualizado');
A.prestige = () => confirmBox('Fazer prestígio?', 'Você volta ao nível 1 com uma estrela. É irreversível. Medalhas, histórico e sequências continuam.', 'Fazer prestígio', () => act('POST', '/api/progress/prestige', null, '<b class="plus">Prestígio!</b> Nível 1 com uma estrela.').then(() => sound('prestige', true)), false);
A.share = () => { const L = levelInfo(); const txt = `${APP}: nível ${L.level}, ${L.total} XP, ${S.streak.cur} dias de sequência e ${S.badgeList.filter(b => b.earned).length} medalhas.`; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Resumo copiado')).catch(() => openModal(`${mhead('Copie o resumo')}<textarea class="input">${esc(txt)}</textarea>`)); };
/* ---------- backup em .zip: backup.json (restaura tudo) + notas em .md (para ler e usar em outros apps) ---------- */
// O zip é montado no navegador, a partir do mesmo JSON de GET /api/export (sem biblioteca: deflate pelo CompressionStream,
// ou sem compressão onde ele não existe). Importar aceita o .zip ou o .json; a restauração sai sempre do backup.json.
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const zStream = (u8, s) => new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer().then(b => new Uint8Array(b));
async function zDeflate(u8) { if (typeof CompressionStream === 'undefined') return null; try { return await zStream(u8, new CompressionStream('deflate-raw')); } catch { return null; } }
async function zipMake(files) { // [{ name, data: texto ou Uint8Array }] -> Blob
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(raw);
    const def = raw.length > 64 ? await zDeflate(raw) : null, z = !!def && def.length < raw.length, body = z ? def : raw;
    const h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, z ? 8 : 0, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, body.length, 4], [22, raw.length, 4], [26, name.length, 2]].forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, z ? 8 : 0, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, body.length, 4], [24, raw.length, 4], [28, name.length, 2], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
    parts.push(new Uint8Array(h.buffer), name, body); central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + body.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
async function zipRead(buf, want) { // conteúdo do arquivo `want` (na raiz ou numa pasta do zip), ou null
  const u = new Uint8Array(buf), v = new DataView(buf), dec = new TextDecoder();
  let e = -1; for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('não é um .zip');
  for (let k = 0, n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip corrompido');
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u.subarray(p + 46, p + 46 + nl));
    if ((name === want || name.endsWith('/' + want)) && !name.startsWith('__MACOSX/')) {
      const at = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), body = u.subarray(at, at + size);
      if (method === 0) return body;
      if (method === 8) return zStream(body, new DecompressionStream('deflate-raw'));
      throw new Error('compressão do zip não suportada');
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return null;
}
// nome de arquivo seguro em Windows, Mac e Linux (sem / \ : * ? " < > |, sem começar com ponto)
const fsName = s => String(s || '').replace(/[\/\\:*?"<>|\x00-\x1f]/g, '-').replace(/^[.\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 80);
// cada nota vira notas/<pasta>/<título>.md com front-matter (título, id, pasta, tags, fixada, datas); as do cofre vão em notas/Cofre/
function notesMd(rows) {
  const used = new Set(), y = s => JSON.stringify(String(s));
  return rows.map(n => {
    const dir = ['notas', ...(n.hidden ? ['Cofre'] : []), ...String(n.folder || '').split('/').map(fsName).filter(Boolean)].join('/');
    const base = fsName(n.title) || 'Sem título'; let name = `${dir}/${base}.md`;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${dir}/${base} (${i}).md`;
    used.add(name.toLowerCase());
    let tags = []; try { tags = JSON.parse(n.tags || '[]'); } catch { }
    const fm = ['---', `title: ${y(n.title)}`, `id: ${y(n.id)}`, n.folder ? `folder: ${y(n.folder)}` : '', tags.length ? `tags: [${tags.map(y).join(', ')}]` : '', n.pinned ? 'pinned: true' : '', n.hidden ? 'cofre: true' : '', `created: ${new Date(n.created_at).toISOString()}`, `updated: ${new Date(n.updated_at).toISOString()}`, '---'];
    return { name, data: fm.filter(Boolean).join('\n') + '\n\n' + (n.body || '') + '\n' };
  });
}
const ZIP_README = d => `Backup do ${APP} · ${new Date(d.exported_at).toLocaleString(LOCALE)}

backup.json   todos os seus dados (hábitos, metas, rotina, diário, notas, fotos e o resto). Para restaurar,
              use Perfil → Importar backup e escolha este .zip (ou só o backup.json). Importar SUBSTITUI tudo.
notas/        cada nota em Markdown, por pasta, com título, tags e datas no topo (front-matter).
              Abrem em qualquer editor e no Obsidian. As do cofre ficam em notas/Cofre/.
              Mudar um .md aqui não muda o backup: a restauração sai do backup.json.
              Para trazer notas soltas, use Notas → Importar arquivos .md.
`;
A.export = async () => {
  let d;
  try { d = await api('GET', '/api/export'); }
  catch (e) { // tem nota no cofre: o backup leva o conteúdo dela, então pede a senha, exporta e tranca de novo
    if (e.code !== 'vault_locked') return toast(esc(e.message), 'bad');
    if (!(await vaultAsk('O backup leva as notas do cofre. Digite a senha do login para exportar.'))) return;
    try { d = await api('GET', '/api/export'); } catch (e2) { return toast(esc(e2.message), 'bad'); } finally { if (!UI.n.vault) api('POST', '/api/notes/vault/lock', null, { quiet: true }).catch(() => {}); }
  }
  const notes = notesMd(d.tables.notes || []);
  const b = await zipMake([{ name: 'backup.json', data: JSON.stringify(d, null, 2) }, ...notes, { name: 'LEIA-ME.txt', data: ZIP_README(d) }]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `sigo-backup-${today()}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`Backup salvo: todos os dados${notes.length ? ` e ${notes.length} ${notes.length === 1 ? 'nota' : 'notas'} em .md` : ''}`);
};
// lê o backup de um .zip (o backup.json de dentro) ou de um .json; pede confirmação, porque importar substitui tudo
async function importBackup(f) {
  let d;
  try {
    const zip = /\.zip$/i.test(f.name) || /zip/.test(f.type);
    const txt = zip ? new TextDecoder().decode(await zipRead(await f.arrayBuffer(), 'backup.json') || new Uint8Array()) : await f.text();
    d = JSON.parse(txt); if (!d || !d.tables) throw 0;
  } catch { return toast('Arquivo inválido: escolha o .zip ou o .json gerado por Exportar', 'bad'); }
  const n = (d.tables.notes || []).length, when = d.exported_at ? new Date(d.exported_at).toLocaleString(LOCALE) : 'data desconhecida';
  confirmBox('Importar este backup?', `Backup de ${esc(when)}${n ? `, com ${n} ${n === 1 ? 'nota' : 'notas'}` : ''}. Ele substitui todos os seus dados atuais. Exporte antes se quiser guardar o que tem agora.`, 'Importar e substituir', () => act('POST', '/api/import', d, 'Backup importado'));
}

A.demo = () => confirmBox('Recarregar dados de exemplo?', 'Seus dados atuais serão substituídos por dados fictícios. Exporte antes se quiser guardar.', 'Recarregar', () => act('POST', '/api/demo', null, 'Dados de exemplo carregados').then(() => go('dashboard')));
A.wipe = () => confirmBox('Apagar tudo?', 'Todos os seus registros somem do banco. A conta continua. Não tem volta.', 'Apagar tudo', () => act('DELETE', '/api/data').then(() => go('dashboard')));

/* ============ PRIMEIRO ACESSO ============ */
const SUG_VICES = ['Redes sociais de manhã', 'Pornografia', 'Scroll infinito', 'Apostas', 'Cigarro', 'Álcool', 'Doce', 'Apps de namoro'];
const SUG_HABITS = [['Meditar 10 min', 'daily'], ['Treinar', 'days'], ['Ler 20 páginas', 'daily'], ['Beber 2L de água', 'daily'], ['Banho gelado', 'daily'], ['Dormir antes das 23h', 'daily'], ['Estudar 1h', 'xweek'], ['Arrumar a cama', 'daily']];
function onboarding() {
  const O = UI.ob || (UI.ob = { step: 0, name: '', vices: [], habits: [] });
  const pillars = [['checksq', 'Base', 'Checklist e vícios'], ['book', 'Mente', 'Diário e gratidão'], ['sword', 'Quests', 'Metas e desafios'], ['rocket', 'Canalização', 'Transformar o impulso'], ['mask', 'Egos', 'Seu lado forte contra o fraco']];
  let body;
  if (O.step === 0) body = `<div class="logo" style="width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:linear-gradient(145deg,var(--accent-2),var(--accent));color:#1a0d05;margin:0 auto 18px">${ic('sigo', 34, 2.4)}</div>
    <h1 style="font-size:30px;letter-spacing:-.02em">Bem-vindo ao ${APP}</h1><p class="muted mt8">Seu sistema para construir disciplina, um dia de cada vez.</p>
    <div class="grid mt24" style="gap:8px;text-align:left">${pillars.map(([i, a, b]) => `<div class="item"><span class="acc">${ic(i, 18)}</span><div><div class="lbl">${a}</div><div class="tiny muted">${b}</div></div></div>`).join('')}</div>
    <div class="field mt24" style="text-align:left"><label>Como você quer ser chamado?</label><input class="input" id="obn" value="${esc(O.name)}" placeholder="Seu nome" autofocus></div>
    <div class="col"><button class="btn pri block" data-a="obDemo">${ic('sparkle', 16)} Explorar com dados de exemplo</button><button class="btn block" data-a="obNext">Começar do zero</button></div>
    <label class="small muted" style="display:inline-flex;gap:6px;align-items:center;margin-top:16px;cursor:pointer">${ic('upload', 14)} Já usa o ${APP}? <u>Restaurar um backup (.zip)</u><input type="file" accept=".zip,.json,application/zip,application/json" data-c="import" hidden></label>`;
  if (O.step === 1) body = `<h1 style="font-size:24px">O que você quer vencer?</h1><p class="muted mt8">Escolha os vícios que quer rastrear. Dá para mudar depois.</p><div class="row wrap mt16" style="justify-content:center">${SUG_VICES.map(v => `<button class="chip ${O.vices.includes(v) ? 'on' : ''}" data-a="obVice" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div><div class="row mt24" style="justify-content:space-between"><button class="btn" data-a="obBack">Voltar</button><button class="btn pri" data-a="obNext">Continuar</button></div>`;
  if (O.step === 2) body = `<h1 style="font-size:24px">O que você quer construir?</h1><p class="muted mt8">Escolha alguns hábitos para começar. Poucos e certeiros.</p><div class="row wrap mt16" style="justify-content:center">${SUG_HABITS.map(([h]) => `<button class="chip ${O.habits.includes(h) ? 'on' : ''}" data-a="obHabit" data-v="${esc(h)}">${esc(h)}</button>`).join('')}</div><div class="row mt24" style="justify-content:space-between"><button class="btn" data-a="obBack">Voltar</button><button class="btn pri" data-a="obFinish">Configurar meu sistema</button></div>`;
  return `<div style="min-height:100vh;display:grid;place-items:center;padding:20px"><div class="card hl fade-in" style="max-width:480px;width:100%;text-align:center;padding:30px">${body}</div></div>`;
}
const obName = () => { const i = $('#obn'); if (i) UI.ob.name = i.value.trim(); };
A.obDemo = async () => { obName(); if (UI.ob.name) await api('PATCH', '/api/profile', { name: UI.ob.name }); await act('POST', '/api/demo', null, 'Dados de exemplo carregados. Explore à vontade!'); UI.ob = null; go('dashboard'); };
A.obNext = () => { obName(); UI.ob.step++; render(); };
A.obBack = () => { UI.ob.step--; render(); };
A.obVice = el => { const v = el.dataset.v, a = UI.ob.vices; a.includes(v) ? a.splice(a.indexOf(v), 1) : a.push(v); render(); };
A.obHabit = el => { const v = el.dataset.v, a = UI.ob.habits; a.includes(v) ? a.splice(a.indexOf(v), 1) : a.push(v); render(); };
A.obFinish = () => {
  const O = UI.ob; finishOnboarding(O); return;
  O.vices.forEach((v, i) => S.vices.push({ id: uid(), name: v, since: Date.now(), best: 0, created: Date.now(), focus: i === 0, relapses: [] }));
  O.habits.forEach(h => { const f = SUG_HABITS.find(x => x[0] === h)[1]; S.habits.push({ id: uid(), label: h, desc: '', freq: f, times: 3, days: [1, 3, 5], created: Date.now(), start: today(), type: 'check' }); });
  UI.ob = null; save(); applyTheme(); go('dashboard'); render(); toast(`Tudo pronto, ${esc(firstName())}. Bora!`);
};

/* ============ ESTRUTURA E NAVEGAÇÃO ============ */
// barra lateral: a escada inteira (NAV_LADDER). Não cabendo na altura, os ícones ficam compactos (40 px em vez de 52);
// só se nem assim couber, o fim da escada vai para o menu "…"
function sideCapacity(step = 52) {
  const fixed = 90 + (modOn('channelings') ? step : 0) + step + 110; // topo (logo e divisória), canalizar, botão Mais, perfil e avatar
  return Math.max(0, Math.floor((innerHeight - fixed) / step));
}
function sideNav() {
  const groups = NAV_LADDER.map(([g, xs]) => [g, xs.filter(navOn)]).filter(([, xs]) => xs.length);
  // altura que sobra para a escada: a janela menos Canalizar, divisória, "…", o avatar (que é o Perfil) e margens
  // (medido no navegador: 155 px no tamanho normal e 111 no compacto, mais o Canalizar)
  const fits = (step, sep, fixed) => { // quantos ícones cabem, contando as divisórias entre os degraus
    let room = innerHeight - fixed - (modOn('channelings') ? step : 0), n = 0;
    for (const [i, [, xs]] of groups.entries()) { if (i) room -= sep; for (const _ of xs) { if (room < step) return n; room -= step; n++; } }
    return n;
  };
  const total = groups.reduce((a, [, xs]) => a + xs.length, 0), dense = fits(52, 13, 155) < total, cap = dense ? fits(40, 9, 111) : total;
  let left = cap; const shown = [], rest = [];
  for (const [g, xs] of groups) { const take = xs.slice(0, Math.max(0, left)); left -= take.length; if (take.length) shown.push([g, take]); rest.push(...xs.slice(take.length)); }
  return { groups: shown, rest, dense };
}
let lastCap = null;
addEventListener('resize', () => { clearTimeout(window._rsz); window._rsz = setTimeout(() => { const c = JSON.stringify(sideNav()); if (c !== lastCap && S && S.onboarded && innerWidth > 760) render(); }, 200); });
function shell(content) {
  const r = route(), L = levelInfo();
  const nk = navKeyOf(r), nb = g => ([k, l, i]) => { const p = navPending(k); return `<a class="navbtn ${nk === k ? 'on' : ''}" href="#/${k}" aria-label="${l}${p ? ' · pendente hoje' : ''}">${ic(i)}<span class="tip">${l}${g ? ` <small>${g}</small>` : ''}</span>${p ? '<span class="nv-dot" title="Pendente hoje"></span>' : ''}</a>`; };
  const nav = sideNav(), moreOn = nav.rest.some(x => x[0] === nk), moreList = nav.rest, ch = modOn('channelings'); lastCap = JSON.stringify(nav);
  return `<div class="layout">
    <aside class="side${nav.dense ? ' dense' : ''}" aria-label="Navegação principal">
      ${ch ? `<button class="navbtn channel" data-a="channel" aria-label="Canalizar">${ic('rocket')}<span class="tip">Canalizar</span></button>` : ''}
      <div class="sep"></div>
      ${nav.groups.map(([g, xs], i) => (i ? '<div class="sep nsep"></div>' : '') + xs.map(nb(g)).join('')).join('')}
      <button class="navbtn ${moreOn ? 'on' : ''}" data-a="more" aria-label="Mais telas">${ic('dots')}<span class="tip">${moreList.length ? 'Mais telas' : 'Mais'}</span></button>
      <div class="grow"></div>
      <a class="navbtn side-me ${r === 'profile' ? 'on' : ''}" href="#/profile" aria-label="Perfil · ${esc(S.user.name)} · Nível ${L.level}"><span class="avatar" style="${S.user.avatar ? `background-image:url(${S.user.avatar})` : ''}">${S.user.avatar ? '' : esc((S.user.name || '?')[0].toUpperCase())}<span class="lv">${L.level}</span></span><span class="tip">Perfil <small>Nível ${L.level}</small></span></a>
    </aside>
    <main class="main fade-in">${content}</main>
    <nav class="bottombar" aria-label="Navegação">
      <a href="#/dashboard" class="${nk === 'dashboard' ? 'on' : ''}">${ic('home', 21)}Início</a>
      <a href="#/checklist" class="${r === 'checklist' ? 'on' : ''}">${ic('checksq', 21)}Checklist</a>
      ${ch ? `<button class="center" data-a="channel" aria-label="Canalizar">${ic('rocket', 24)}</button>` : `<a href="#/goals" class="${nk === 'goals' ? 'on' : ''}">${ic('target', 21)}Metas</a>`}
      ${modOn('diary') ? `<a href="#/diary" class="${r === 'diary' ? 'on' : ''}">${ic('book', 21)}Diário</a>` : `<a href="#/routine" class="${r === 'routine' ? 'on' : ''}">${ic('clock', 21)}Rotina</a>`}
      <button data-a="more" class="${bottomKeys().includes(nk) ? '' : 'on'}">${ic('grid', 21)}Mais</button>
    </nav>
  </div>`;
}
// o menu "…"/"Mais" fica em views13.js
// no celular a barra de baixo mostra Início, Checklist, Canalizar (ou Metas) e Diário (ou Rotina); o resto fica no "Mais"
const bottomKeys = () => ['dashboard', 'checklist', modOn('channelings') ? '' : 'goals', modOn('diary') ? 'diary' : 'routine'];
A.about = () => openModal(`${mhead(APP, 'Sistema de vida gamificado · funciona offline')}<p class="muted">Seus dados ficam no banco SQLite deste servidor. Toda ação do app é uma chamada à API REST, a mesma que um agente de IA pode usar (veja /api).</p><div class="flabel mt16 mb8">Como o XP funciona</div><ul class="col small" style="padding-left:18px;gap:4px"><li>Hábito marcado: +${RULES.habit} · combo do dia: +${RULES.combo}</li><li>Diário: +${RULES.diary} · reflexão: +${RULES.reflection} · treino: +${RULES.workout}</li><li>Primeira canalização do dia: +${RULES.channelFirst}</li><li>Quest: +10 a +100 conforme a dificuldade</li><li>Perdas limitadas a ${RULES.dailyLossCap} XP por dia</li></ul><div class="row mt24" style="justify-content:flex-end"><button class="btn white" data-a="close">Fechar</button></div>`);
A.close = () => closeModal();

/* ---------- render ---------- */
let lastRoute = null;
function render() {
  const app = $('#app'); if (!app) return;
  if (!S) { const bg = $('#bgimg'); if (bg && !TOKEN) { bg.style.backgroundImage = (BG_PRESETS.find(p => p[0] === BG_DEFAULT) || [])[2]; bg.classList.add('on'); } app.innerHTML = TOKEN ? `<div style="min-height:100vh;display:grid;place-items:center">${loadingBox()}</div>` : authScreen(); return; }
  if (!S.onboarded) { app.innerHTML = onboarding(); return; }
  const r = route(); const fn = (modOn(r) && ROUTES[r]) || ROUTES.dashboard;
  const y = r === lastRoute ? scrollY : 0;
  const keep = [...app.querySelectorAll('[data-keep]')].map(e => [e.dataset.keep, e.scrollTop]); // rolagem interna (ex.: nota em tela cheia) sobrevive ao render
  app.innerHTML = shell(tabBar(r) + fn());
  keep.forEach(([k, t]) => { const e = app.querySelector(`[data-keep="${k}"]`); if (e) e.scrollTop = t; });
  if (r !== lastRoute) { scrollTo(0, 0); maybeTour(r); } else scrollTo(0, y);
  lastRoute = r;
  document.title = `${APP} · ${(NAV_ALL().concat([['profile', 'Perfil'], ['assistant', 'Assistente'], ['personas', 'Personas']], Object.entries(TAB_TITLES)).find(x => x[0] === r) || [, r[0].toUpperCase() + r.slice(1)])[1]}`;
}
function maybeTour(r) {
  const antigo = Object.keys(ROUTE_ALIASES).find(k => ROUTE_ALIASES[k] === r); // quem viu as dicas quando a tela tinha nome em português
  if (S.tipsSeen[r] || (antigo && S.tipsSeen[antigo]) || !TIPS[r]) return;
  S.tipsSeen[r] = true; api('POST', '/api/profile/tips-seen', { screen: r }).catch(() => {});
  setTimeout(() => { if ($('#overlay')) return; const t = TIPS[r]; let i = 0; const m = openModal(''); const draw = () => { m.innerHTML = `<div class="eyebrow">Dica ${i + 1} de ${t.length}</div><p class="mt12" style="font-size:16px;line-height:1.55">${t[i]}</p><div class="row mt24 between"><button class="btn" data-a="close">Agora não</button><button class="btn white" id="nx">${i < t.length - 1 ? 'Próxima' : 'Entendi'}</button></div>`; m.querySelector('#nx').onclick = () => { if (++i >= t.length) closeModal(); else draw(); }; }; draw(); }, 350);
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const segBtn = e.target.closest('[data-seg] button');
  if (segBtn) { const s = segBtn.parentElement; if (s.dataset.multi) segBtn.classList.toggle('on'); else s.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === segBtn)); return; }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const fn = A[el.dataset.a]; if (!fn) return;
  if (el.tagName === 'A' || el.tagName === 'BUTTON' || el.dataset.a) e.preventDefault();
  const mm = $('#more'); if (mm && el.closest('#more')) mm.remove();
  fn(el, e);
});
document.addEventListener('click', e => { const a = e.target.closest('#more a'); if (a) $('#more').remove(); });
document.addEventListener('change', async e => {
  const el = e.target, c = el.dataset.c; if (!c) return;
  if (c === 'tz') act('PATCH', '/api/profile', { timezone: el.value });
  if (c === 'city') act('PATCH', '/api/profile', { city: el.value.trim() }, 'Cidade salva');
  if (c === 'evoEx') { UI.evoEx = el.value; render(); }
  if (c === 'accentPick') act('PATCH', '/api/profile', { accent_color: el.value });
  if (c === 'avatarUp' && el.files[0]) act('PUT', '/api/profile/avatar', { data_url: await readImage(el.files[0], 320, .85) }, 'Foto de perfil atualizada');
  if (c === 'bgDim') act('PATCH', '/api/profile', { background_dim: +el.value });
  if (c === 'bgUp' && el.files[0]) act('PUT', '/api/profile/background', { data_url: await readImage(el.files[0], 1600, .78) }, 'Fundo atualizado');
  if (c === 'import' && el.files[0]) { const f = el.files[0]; el.value = ''; importBackup(f); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#more')) $('#more').remove(); else if ($('#overlay')) closeModal(); } });
window.addEventListener('hashchange', () => { closeModal(); render(); });

/* ---------- início ---------- */
function boot() {
  S = load() || blank();
  const b = blank(); for (const k in b) if (!(k in S)) S[k] = b[k]; // migração simples
  if (S.onboarded) { closeDays(); runRecurring(); }
  applyTheme(); render();
  setInterval(() => { if (!S.onboarded) return; if (diffDays(S.lastClose, today()) > 1) { closeDays(); runRecurring(); } }, 60000);
}
