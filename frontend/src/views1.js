/* ===================== telas · parte 1 ===================== */
const UI = { ckDay: 'today', qTab: 'active', diaryMonth: null, calMonth: null, calSel: null, finMonth: null, tTab: 'fichas', evoEx: null, badgeCat: 'Todas', showHist: false, timers: {} };
const A = {}; // ações (data-a)

const NAV_MAIN = [['dashboard', 'Início', 'home'], ['checklist', 'Checklist', 'checksq'], ['goals', 'Metas', 'target'], ['diary', 'Diário', 'book'], ['quests', 'Quests', 'sword'], ['vices', 'Vícios', 'noentry'], ['routine', 'Rotina', 'clock']];
const NAV_MORE = [['vision-board', 'Vision board', 'image'], ['videos', 'Vídeos', 'film'], ['workouts', 'Treinos', 'dumbbell'], ['challenges', 'Desafios', 'flag'], ['finance', 'Finanças', 'wallet'], ['calendar', 'Calendário', 'calendar'], ['channelings', 'Canalização', 'rocket'], ['egos', 'Egos', 'mask']];
const ROUTES = {};
// endereços antigos (telas em português) continuam funcionando: #/financas vira #/finance
const ROUTE_ALIASES = { inicio: 'dashboard', metas: 'goals', rotina: 'routine', perfil: 'profile', assistente: 'assistant', diario: 'diary', notas: 'notes', vicios: 'vices', canalizacao: 'channelings', desafios: 'challenges', treinos: 'workouts', financas: 'finance', calendario: 'calendar', visao: 'vision-board' };
const route = () => {
  const r = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  if (ROUTE_ALIASES[r]) { history.replaceState(null, '', '#/' + ROUTE_ALIASES[r] + location.hash.replace(/^[^?]*/, '')); return ROUTE_ALIASES[r]; }
  return r;
};
const go = r => { location.hash = '#/' + r; };
const firstName = () => (S.user.name || 'você').split(' ')[0];
const egoName = s => S.user.egos[s] || (s === 'good' ? 'Titã' : 'Sombra');

/* ---------- peças ---------- */
function head(eyebrow, title, right = '', tip) {
  return `<div class="phead"><div><div class="eyebrow">${eyebrow}</div><h1 class="ptitle">${title}${tip && TIPS[tip] ? ` <button class="helpbtn" data-a="tips" data-k="${tip}" aria-label="Dicas desta tela">?</button>` : ''}</h1></div><div class="row">${right}</div></div>`;
}
function lvChip() { const L = levelInfo(); const tr = tierOf(L.level); return `<a class="lvchip" href="#/profile" title="${tr[1]}"><span style="color:${tr[2]}">${ic('bolt', 16)}</span>Nível ${L.level}${S.user.prestige ? ` <span class="acc">${'★'.repeat(S.user.prestige)}</span>` : ''}</a>`; }
function ring(pct, inner, size = 118, w = 9) {
  const r = (size - w) / 2, c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px;flex-basis:${size}px"><svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="rgba(255,255,255,.08)" stroke-width="${w}" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--accent)" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - clamp(pct, 0, 1))}" style="transition:stroke-dashoffset .6s"/></svg><div class="in">${inner}</div></div>`;
}
function prog(pct) { return `<div class="prog"><i style="width:${clamp(pct, 0, 100)}%"></i></div>`; }
function loadingBox(text = 'Carregando…') { return `<div class="ld" role="status"><span class="spin"></span>${text}</div>`; }
function empty(icon, title, text, btn = '') { return `<div class="empty"><div class="ico">${ic(icon, 24)}</div><h3>${title}</h3><p>${text}</p>${btn ? `<div class="mt16">${btn}</div>` : ''}</div>`; }
// módulos: núcleo sempre ligado; extensões seguem S.modules (id = chave da rota)
const CORE_MODULES = ['dashboard', 'checklist', 'goals', 'routine', 'profile'];
function modOn(id) { return CORE_MODULES.includes(id) || !S || !S.modules || S.modules[id] !== false; }
const navOn = x => modOn(x[0]);
function sw(on, a, attrs = '') { return `<button class="switch ${on ? 'on' : ''}" data-a="${a}" ${attrs} role="switch" aria-checked="${on}"></button>`; }
function seg(name, opts, val, multi) { return `<div class="seg" data-seg="${name}" ${multi ? 'data-multi="1"' : ''}>${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${(multi ? (val || []).map(String).includes(String(v)) : String(val) === String(v)) ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function segVal(root, name) { const s = root.querySelector(`[data-seg="${name}"]`); if (!s) return null; const on = [...s.querySelectorAll('button.on')].map(b => b.dataset.v); return s.dataset.multi ? on : on[0]; }
function fval(root, n) { const el = root.querySelector(`[name="${n}"]`); return el ? el.value.trim() : ''; }

/* ---------- modal ---------- */
function openModal(html, opt = {}) {
  closeModal();
  const o = document.createElement('div'); o.className = 'overlay'; o.id = 'overlay';
  o.innerHTML = `<div class="modal ${opt.wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  o.addEventListener('mousedown', e => { if (e.target === o && !opt.sticky) closeModal(); });
  document.body.appendChild(o);
  const f = o.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  if (opt.mount) opt.mount(o.querySelector('.modal'));
  return o.querySelector('.modal');
}
function closeModal() { const o = $('#overlay'); if (o) o.remove(); Object.values(UI.timers).forEach(clearInterval); UI.timers = {}; }
function mhead(title, sub = '') { return `<div class="mhead"><div><h2>${title}</h2>${sub ? `<p class="muted small">${sub}</p>` : ''}</div><button class="iconbtn" data-a="close" aria-label="Fechar">${ic('x')}</button></div>`; }
function confirmBox(title, text, okLabel, onOk, danger = true) {
  const m = openModal(`${mhead(title)}<p class="muted">${text}</p><div class="row mt24" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn ${danger ? 'danger' : 'pri'}" id="okb">${okLabel}</button></div>`);
  m.querySelector('#okb').onclick = () => { closeModal(); onOk(); };
}

/* ---------- dicas ---------- */
const TIPS = {
  dashboard: ['O anel mostra o seu nível e quanto falta para o próximo. Ao lado, o XP do dia e a barra do checklist, um tracinho por item.', 'O chip "Próximo" marca o próximo item do checklist sem sair daqui. Sequência, vício, egos e diário ficam à direita e levam para cada tela.', 'Bateu a vontade de fazer besteira? O botão Canalizar está sempre à mão.'],
  checklist: ['Cada item marcado vale +5 XP. Completar todos os itens do dia dá mais +10 de combo.', 'Dia que fecha incompleto tira 15 XP. Se você tiver escudo, ele protege a sequência; sem escudo, a sequência zera e saem mais 20.', 'Você ganha 1 escudo a cada 7 dias seguidos e guarda no máximo 2.', 'Hábitos "X por semana" não vencem num dia específico: aparecem em Na semana.'],
  diary: ['Escrever no dia vale +10 XP. Dia sem diário tira 5 (dá para desligar no Perfil se você escreve no papel).', 'Dá para escrever até 3 dias para trás, mas aí não pontua.', 'O Marco do dia vira sua "história": conquistas que você quer lembrar.'],
  quests: ['Quest é desafio que tira da zona de conforto. O XP depende da dificuldade: 10, 20, 40 ou 100.', 'Quebre em passos, um por linha. Abandonar uma quest tira 10 XP.', 'Quests que repetem voltam sozinhas depois de concluídas.'],
  vices: ['O contador sobe sozinho, até os segundos. Você só mexe nele quando registra uma recaída, e o recorde fica guardado.', 'Registrar recaída pede o que puxou e que você segure o botão até a barra encher. Errou? Dá para desfazer por 10 segundos.', '"O que te derruba" junta os gatilhos e o relógio mostra a que horas você cai. Escreva o seu plano pra essa hora.', '"Estou com vontade agora" abre a canalização ligada a este vício: cada vontade vencida conta aqui.'],
  routine: ['Monte a semana em blocos de tempo. Toque num bloco para editar.', 'A linha colorida marca a hora atual.'],
  challenges: ['Um desafio por vez, com começo e fim. Cada dia com todas as regras cumpridas vale +10 XP.', 'Ao completar o número de dias, você ganha +60 XP e uma medalha.'],
  channelings: ['Quando o impulso bater, respire primeiro: a vontade costuma baixar em poucos minutos.', 'Depois escolha para onde a energia vai e faça. A primeira canalização do dia vale +20 XP.'],
  workouts: ['Monte fichas com séries, repetições, carga e RIR. Comece o treino pela ficha e marque cada série.', 'Cada treino finalizado vale +15 XP. A aba Evolução mostra a carga subindo ao longo do tempo.'],
  finance: ['Lance receitas e despesas. Contas que se repetem entram sozinhas.', 'Caixinhas são metas de poupança: guarde aos poucos e acompanhe quanto falta.'],
  calendar: ['Cada quadrado mostra a intensidade do dia pelo XP ganho. O pontinho mostra quem venceu: seu lado forte ou o fraco.', 'Toque num dia para ver tudo que aconteceu nele.'],
  egos: ['Cada coisa boa que você faz hoje é um voto para o seu lado forte. Recaídas e tarefas atrasadas votam no lado fraco.', 'No fim do dia, registre quem dominou: vale +10 XP.', 'Dê nomes e escreva a ficha de cada lado: conhecer o inimigo ajuda.'],
  profile: ['Aqui você muda cor, fotos, sons, fuso e exporta seus dados.', 'No nível 30 dá para fazer prestígio: volta ao nível 1 com uma estrela.'],
};
A.tips = el => { const k = el.dataset.k; openModal(`${mhead('Dicas desta tela')}<ol class="col" style="padding-left:18px">${(TIPS[k] || []).map(t => `<li class="muted">${t}</li>`).join('')}</ol><div class="row mt24" style="justify-content:flex-end"><button class="btn white" data-a="close">Entendi</button></div>`); };

/* ============ CHECKLIST (a tela fica em views11.js) ============ */
function freqText(h) {
  switch (h.freq) {
    case 'daily': return 'Todo dia'; case 'xweek': return `${h.times}x por semana`;
    case 'days': return (h.days || []).map(d => DOW_S[d]).join(', '); case 'every': return `A cada ${h.every} dias`;
    case 'once': return 'Só ' + fmtShort(h.start); case 'date': return 'Em ' + fmtShort(h.date);
  }
  return '';
}
A.ckDay = el => { UI.ckDay = el.dataset.v; render(); };
A.habitNew = () => habitForm();
A.habitEdit = el => habitForm(S.habits.find(h => h.id === el.dataset.id));
A.habitDel = el => { const h = S.habits.find(x => x.id === el.dataset.id); confirmBox('Excluir hábito?', `"${esc(h.label)}" sai do checklist. O XP que ele já deu continua com você.`, 'Excluir', () => act('DELETE', `/api/habits/${h.id}`)); };
function habitForm(h) {
  const e = h || { label: '', desc: '', freq: 'daily', times: 3, days: [1, 2, 3, 4, 5], every: 2, date: today(), type: 'check', goal: 10, unit: '', until: '' };
  const m = openModal(`${mhead(h ? 'Editar hábito' : 'Novo hábito', 'Pequeno e claro vence grande e vago.')}
    <div class="field"><label>Nome</label><input class="input" name="label" value="${esc(e.label)}" placeholder="Ex: treinar, ler, banho gelado" autofocus></div>
    <div class="field"><label>Descrição <span class="dim">(opcional)</span></label><input class="input" name="desc" value="${esc(e.desc)}" placeholder="Ex: antes do café, em jejum"></div>
    <div class="field"><label>Frequência</label>${seg('freq', FREQ, e.freq)}</div>
    <div class="field fx" data-f="xweek"><label>Quantas vezes por semana</label><input class="input" type="number" min="1" max="7" name="times" value="${e.times || 3}"></div>
    <div class="field fx" data-f="days"><label>Quais dias</label>${seg('days', DOW_S.map((d, i) => [i, d]), e.days || [], true)}</div>
    <div class="field fx" data-f="every"><label>A cada quantos dias</label><input class="input" type="number" min="2" name="every" value="${e.every || 2}"></div>
    <div class="field fx" data-f="date"><label>Data</label><input class="input" type="date" name="date" value="${e.date || today()}"></div>
    <div class="field"><label>Tipo</label>${seg('type', [['check', 'Marcar'], ['number', 'Número'], ['timer', 'Minutos']], e.type)}</div>
    <div class="row fx2" data-t="num"><div class="field" style="flex:1"><label>Meta</label><input class="input" type="number" min="1" name="goal" value="${e.goal || 10}"></div><div class="field fx3" style="flex:1"><label>Unidade</label><input class="input" name="unit" value="${esc(e.unit || '')}" placeholder="páginas, copos…"></div></div>
    <div class="field"><label>Até que horas <span class="dim">(opcional)</span></label><input class="input" type="time" name="until" value="${e.until || ''}" style="max-width:160px"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${h ? 'Salvar' : ic('plus', 16) + ' Criar'}</button></div>`);
  const sync = () => {
    const f = segVal(m, 'freq'), t = segVal(m, 'type');
    m.querySelectorAll('.fx').forEach(x => x.classList.toggle('hide', x.dataset.f !== f));
    m.querySelector('.fx2').classList.toggle('hide', t === 'check');
    m.querySelector('.fx3').classList.toggle('hide', t === 'timer');
  };
  m.addEventListener('click', ev => { if (ev.target.closest('[data-seg]')) setTimeout(sync); }); sync();
  m.querySelector('#sv').onclick = () => {
    const label = fval(m, 'label'); if (!label) { m.querySelector('[name=label]').focus(); return; }
    const freq = segVal(m, 'freq'), type = segVal(m, 'type');
    const body = { label, description: fval(m, 'desc'), frequency: FREQ_API[freq], type: TYPE_API[type], unit: fval(m, 'unit'), due_time: fval(m, 'until') || undefined };
    if (freq === 'xweek') body.times_per_week = +fval(m, 'times') || 3;
    if (freq === 'days') body.weekdays = (segVal(m, 'days') || []).map(Number);
    if (freq === 'every') body.every_n_days = +fval(m, 'every') || 2;
    if (freq === 'date') body.on_date = fval(m, 'date');
    if (type !== 'check') body.goal = +fval(m, 'goal') || 1;
    act(h ? 'PATCH' : 'POST', h ? `/api/habits/${h.id}` : '/api/habits', body, h ? 'Hábito atualizado' : `Hábito criado: <b>${esc(label)}</b>`).then(closeModal).catch(() => {});
  };
}

/* ============ DIÁRIO ============ */
ROUTES.diary = () => {
  const t = today(); const mk = UI.diaryMonth || t.slice(0, 7);
  const [y, mo] = mk.split('-').map(Number);
  const first = `${mk}-01`, dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), off = weekday(first);
  const written = Array.from({ length: dim }, (_, i) => `${mk}-${pad(i + 1)}`).filter(d => S.diary[d]).length;
  const yearCounts = Array.from({ length: 12 }, (_, i) => Object.keys(S.diary).filter(d => d.startsWith(`${y}-${pad(i + 1)}`)).length);
  const maxY = Math.max(1, ...yearCounts);
  const recent = Object.keys(S.diary).sort().reverse().slice(0, 6);
  return `
  ${head('Externalizar pensamento · registrar a vida', 'Seu diário', `${modOn('assistant') ? `<button class="btn" data-a="diaryScan" title="Foto de uma página do seu diário de papel: a IA transcreve no diário de hoje">${ic('image', 16)} Escanear</button>` : ''}<button class="btn pri" data-a="diaryWrite" data-d="${t}">${ic('edit', 16)} ${S.diary[t] ? 'Editar hoje' : 'Escrever hoje'}</button>`, 'diary')}
  <div class="grid g2">
    <div class="card hl">
      <div class="row between mb12"><button class="iconbtn" data-a="diaryMonth" data-d="-1">${ic('chevl')}</button><b style="text-transform:capitalize">${MES[mo - 1]} ${y}</b><button class="iconbtn" data-a="diaryMonth" data-d="1">${ic('chev')}</button></div>
      <div class="cal">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => `<div class="dh">${d}</div>`).join('')}${'<div class="d out"></div>'.repeat(off)}${Array.from({ length: dim }, (_, i) => { const d = `${mk}-${pad(i + 1)}`; const has = S.diary[d]; return `<div class="d ${has ? 'l2' : ''} ${d === t ? 'today' : ''}" data-a="diaryDay" data-d="${d}" title="${has ? 'Ler' : ''}">${i + 1}</div>`; }).join('')}</div>
      <div class="small muted mt12">Escreveu ${written} de ${dim} dias</div>
    </div>
    <div class="card hl">
      <div class="ctitle"><span>Ano ${y}</span><span>${Object.keys(S.diary).filter(d => d.startsWith(String(y))).length} entradas</span></div>
      <div class="row" style="align-items:flex-end;gap:6px;height:150px">${yearCounts.map((c, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end"><div style="width:100%;border-radius:6px;background:${c ? 'var(--accent)' : 'rgba(255,255,255,.06)'};height:${Math.max(4, c / maxY * 110)}px;opacity:${c ? .35 + .65 * c / maxY : 1}"></div><span class="tiny dim">${MES[i].slice(0, 3).toUpperCase()}</span></div>`).join('')}</div>
      <div class="small muted mt16">Esqueceu de escrever? Dá para voltar até 3 dias, só que aí não pontua.</div>
    </div>
  </div>
  <div class="section-label">Entradas recentes</div>
  ${recent.length ? `<div class="grid g2">${recent.map(d => { const e = S.diary[d]; return `<div class="card link" data-a="diaryDay" data-d="${d}"><div class="ctitle"><span>${fmtDay(d)}</span>${e.lore ? `<span class="tag acc">Marco</span>` : ''}</div><div class="muted small" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(e.text)}</div>${e.lore ? `<div class="small mt8">${ic('star', 13)} ${esc(e.lore)}</div>` : ''}</div>`; }).join('')}</div>` : `<div class="card">${empty('book', 'Nada escrito ainda', 'Escreva o primeiro dia ou toque num dia aceso do calendário para reler.')}</div>`}`;
};
A.diaryMonth = el => { const mk = UI.diaryMonth || today().slice(0, 7); const [y, m] = mk.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(el.dataset.d), 1)); UI.diaryMonth = d.toISOString().slice(0, 7); render(); };
A.diaryDay = el => { const d = el.dataset.d; if (S.diary[d]) diaryRead(d); else if (diffDays(d, today()) <= 3 && diffDays(d, today()) >= 0) diaryEditor(d); else toast('Só dá para escrever até 3 dias para trás.'); };
A.diaryWrite = el => diaryEditor(el.dataset.d);
A.diaryScan = () => { diaryEditor(today()); $('#dscan input')?.click(); };
function diaryRead(d) {
  const e = S.diary[d];
  openModal(`${mhead(fmtDay(d), 'Entrada do diário')}<p style="white-space:pre-wrap;line-height:1.65">${esc(e.text)}</p>${(e.grat || []).some(Boolean) ? `<div class="flabel mt24 mb8">Gratidão</div><ul class="col" style="padding-left:18px;gap:4px">${e.grat.filter(Boolean).map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}${e.lore ? `<div class="flabel mt24 mb8">Marco do dia</div><div class="bar-accent">${esc(e.lore)}</div>` : ''}<div class="row mt24" style="justify-content:flex-end">${diffDays(d, today()) <= 3 ? `<button class="btn" data-a="diaryWrite" data-d="${d}">${ic('edit', 15)} Editar</button>` : ''}<button class="btn white" data-a="close">Fechar</button></div>`);
}
function diaryEditor(d) {
  const e = S.diary[d] || { text: '', grat: ['', '', ''], lore: '' };
  const isToday = d === today();
  const m = openModal(`${mhead(isToday ? 'Escrever hoje' : fmtDay(d), isToday ? (S.user.paperDiary ? 'Modo diário de papel: não dá nem tira XP.' : (S.diary[d] ? 'Editando a entrada de hoje.' : `Vale +${RULES.diary} XP.`)) : 'Escrevendo atrasado: não pontua.')}
    <div class="field"><div class="row between" style="align-items:flex-end;gap:8px"><label>O que você viveu, o que sentiu</label><span id="dscan">${scanBtn('diaryScan', 'Escanear página', 'btn sm')}</span></div><textarea class="input" name="text" rows="7" placeholder="Descarregue aqui…" autofocus>${esc(e.text)}</textarea></div>
    <div class="field"><label>Três coisas pelas quais você é grato</label><div class="col" style="gap:6px">${[0, 1, 2].map(i => `<input class="input" name="g${i}" value="${esc((e.grat || [])[i] || '')}" placeholder="${i + 1}.">`).join('')}</div></div>
    <div class="field"><label>Marco do dia <span class="dim">(opcional)</span></label><input class="input" name="lore" value="${esc(e.lore || '')}" placeholder="Uma conquista ou momento que você quer lembrar"></div>
    <div class="field"><label>Emoções do dia <span class="dim">(toque para marcar)</span></label>${emotionPicker(e.emotions || [])}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div>`, { sticky: true });
  m.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => b.classList.toggle('on'));
  m.querySelector('#sv').onclick = () => {
    const text = fval(m, 'text'); if (!text) { m.querySelector('[name=text]').focus(); return; }
    const emotions = [...m.querySelectorAll('[data-emo].on')].map(b => b.dataset.emo);
    act('PUT', `/api/diary/${d}`, { text, gratitude: [0, 1, 2].map(i => fval(m, 'g' + i)), milestone: fval(m, 'lore'), emotions }, 'Diário salvo').then(closeModal).catch(() => {});
  };
}

/* ============ QUESTS ============ */
ROUTES.quests = () => {
  const act = S.quests.filter(q => q.status === 'active'), done = S.quests.filter(q => q.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
  const doneToday = done.filter(q => tsDay(q.doneAt) === today()).length;
  const list = UI.qTab === 'active' ? act : done;
  return `
  ${head(`Quests · ${doneToday} feita${doneToday === 1 ? '' : 's'} hoje`, 'Saia da zona de conforto', `<button class="btn" data-a="questGen">${ic('sparkle', 16)} Gerar quest</button><button class="btn pri" data-a="questNew">${ic('plus', 16)} Nova quest</button>`, 'quests')}
  <div class="tabs" style="max-width:380px"><button class="${UI.qTab === 'active' ? 'on' : ''}" data-a="qTab" data-v="active">Ativas · ${act.length}</button><button class="${UI.qTab === 'done' ? 'on' : ''}" data-a="qTab" data-v="done">Concluídas · ${done.length}</button></div>
  ${list.length ? `<div class="grid g2">${list.map(questCard).join('')}</div>` : `<div class="card">${UI.qTab === 'active' ? empty('sword', 'Nenhuma quest ativa', 'Crie um desafio que te tire da zona de conforto, ou peça uma sugestão. O XP vem da dificuldade.', `<div class="row" style="justify-content:center"><button class="btn" data-a="questGen">${ic('sparkle', 16)} Gerar quest</button><button class="btn pri" data-a="questNew">${ic('plus', 16)} Nova quest</button></div>`) : empty('trophy', 'Nada concluído ainda', 'Suas quests concluídas ficam guardadas aqui.')}</div>`}`;
};
function questCard(q) {
  const n = q.steps.length, d = q.steps.filter(s => s.done).length;
  const dl = q.due ? diffDays(today(), q.due) : null;
  const rep = { once: '', weekly: 'Semanal', monthly: 'Mensal', yearly: 'Anual' }[q.repeat];
  return `<div class="card hl">
    <div class="row between"><div class="row wrap" style="gap:6px"><span class="tag acc">${QUEST_DIFF.find(x => x[0] === q.diff)[1]} · ${RULES.quest[q.diff]} XP</span>${q.cat ? `<span class="tag">${(QUEST_CATS.find(c => c[0] === q.cat) || [, q.cat])[1]}</span>` : ''}${rep ? `<span class="tag">${rep}</span>` : ''}${q.status === 'active' && dl !== null ? `<span class="tag ${dl < 0 ? 'bad' : ''}">${dl < 0 ? `atrasada ${-dl}d` : dl === 0 ? 'vence hoje' : `faltam ${dl}d`}</span>` : ''}</div>
    <button class="iconbtn" data-a="questDel" data-id="${q.id}" aria-label="Excluir">${ic('trash', 15)}</button></div>
    <h3 style="font-size:17px;margin:10px 0 4px">${esc(q.title)}</h3>
    ${q.detail ? `<p class="small muted">${esc(q.detail)}</p>` : ''}
    ${n ? `<div class="mt12">${q.steps.map((s, i) => `<label class="row small" style="padding:4px 0;cursor:pointer"><button class="check ${s.done ? 'on' : ''}" style="width:20px;height:20px;flex-basis:20px;border-radius:6px" ${q.status === 'active' ? `data-a="qStep" data-id="${q.id}" data-i="${i}"` : 'disabled'}>${ic('check', 12, 3)}</button><span class="${s.done ? 'muted' : ''}" style="${s.done ? 'text-decoration:line-through' : ''}">${esc(s.t)}</span></label>`).join('')}<div class="mt8">${prog(d / n * 100)}</div></div>` : ''}
    ${q.status === 'active' ? `<div class="row mt16"><button class="btn pri sm" data-a="qDone" data-id="${q.id}">${ic('check', 14)} Concluir</button><button class="btn sm" data-a="qAbandon" data-id="${q.id}">Abandonar</button></div>` : `<div class="small good mt12">Concluída em ${fmtShort(tsDay(q.doneAt))} · +${RULES.quest[q.diff]} XP</div>`}
  </div>`;
}
A.qTab = el => { UI.qTab = el.dataset.v; render(); };
A.qStep = el => act('POST', `/api/quests/${el.dataset.id}/steps/${el.dataset.i}/toggle`);
A.qDone = el => act('POST', `/api/quests/${el.dataset.id}/complete`).then(d => { sound('complete'); if (d && d.next_round) toast('A próxima rodada da quest já está nas ativas.'); });
A.qAbandon = el => confirmBox('Abandonar quest?', `Abandonar tira ${-RULES.questAbandon} XP. Se o plano só mudou de tamanho, talvez valha ajustar os passos em vez de desistir.`, 'Abandonar', () => act('POST', `/api/quests/${el.dataset.id}/abandon`));
A.questDel = el => { const q = S.quests.find(x => x.id === el.dataset.id); confirmBox('Excluir quest?', q.status === 'active' ? 'Excluir uma quest ativa conta como abandonar e tira 10 XP.' : 'Ela sai da lista de concluídas. O XP ganho continua.', 'Excluir', () => act('DELETE', `/api/quests/${q.id}`)); };
// Gerar quest: rascunho da IA (ou da lista pronta, sem IA); só vira quest ao aceitar
A.questGen = () => {
  const G = { cat: '', shown: [], cats: [], draft: null, busy: false };
  const m = openModal(`${mhead('Gerar quest', 'Uma sugestão para sair da zona de conforto. Nada é salvo até você aceitar.')}
    <div class="field"><label>Tema</label><div class="row wrap" style="gap:6px" id="qgCats">${[['', 'Surpresa'], ...QUEST_CATS].map(([v, l]) => `<button type="button" class="chip ${v ? '' : 'on'}" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div id="qgBody"></div>
    <div class="row mt16" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn" id="qgAgain">${ic('refresh', 15)} Outra</button><button class="btn pri" id="qgOk" disabled>${ic('check', 15)} Aceitar</button></div>`);
  const body = m.querySelector('#qgBody'), ok = m.querySelector('#qgOk'), again = m.querySelector('#qgAgain');
  const show = q => {
    const d = DIFF_UI[q.difficulty], cat = QUEST_CATS.find(c => c[0] === q.category);
    const from = q.source === 'ai' ? 'Sugerida pela IA.' : q.ai_error ? 'A IA não respondeu agora; esta veio da lista de quests prontas.' : 'Da lista de quests prontas (a IA está desligada).';
    body.innerHTML = `<div class="card hl">
      <div class="row wrap" style="gap:6px">${cat ? `<span class="tag">${cat[1]}</span>` : ''}<span class="tag acc">${QUEST_DIFF.find(x => x[0] === d)[1]} · ${RULES.quest[d]} XP</span><span class="tag">até ${fmtShort(q.due_day)}</span></div>
      <h3 style="font-size:17px;margin:10px 0 4px">${esc(q.title)}</h3>
      ${q.detail ? `<p class="small muted">${esc(q.detail)}</p>` : ''}
      <ol class="small mt12" style="padding-left:20px">${q.steps.map(s => `<li style="padding:2px 0">${esc(s)}</li>`).join('')}</ol>
      <div class="tiny dim mt12">${from}</div></div>`;
  };
  const gen = async () => {
    if (G.busy) return; G.busy = true; ok.disabled = again.disabled = true;
    body.innerHTML = `<div class="card muted small" style="text-align:center;padding:28px">${ic('sparkle', 18)} Pensando numa quest…</div>`;
    try { const r = await api('POST', '/api/quests/generate', { category: G.cat || undefined, exclude: G.shown, avoid_categories: G.cat ? undefined : G.cats.slice(-3) }); G.draft = r.data; G.shown.push(r.data.title); G.cats.push(r.data.category); show(r.data); ok.disabled = false; }
    catch (e) { G.draft = null; body.innerHTML = `<div class="card small bad">${esc(e.message)}</div>`; }
    G.busy = false; again.disabled = false;
  };
  m.querySelectorAll('#qgCats .chip').forEach(b => b.onclick = () => { m.querySelectorAll('#qgCats .chip').forEach(x => x.classList.toggle('on', x === b)); G.cat = b.dataset.v; gen(); });
  again.onclick = gen;
  ok.onclick = () => {
    const q = G.draft; if (!q) return; UI.qTab = 'active';
    act('POST', '/api/quests', { title: q.title, detail: q.detail, difficulty: q.difficulty, category: q.category, repeat: q.repeat, steps: q.steps, due_day: q.due_day }, `Quest aceita: <b>${esc(q.title)}</b>`).then(closeModal).catch(() => {});
  };
  gen();
};
A.questNew = () => {
  const m = openModal(`${mhead('Nova quest', 'O XP vem da dificuldade.')}
    <div class="field"><label>O desafio</label><input class="input" name="title" placeholder="Ex: puxar assunto com um estranho" autofocus></div>
    <div class="field"><label>Detalhe <span class="dim">(opcional)</span></label><textarea class="input" name="detail" rows="2" style="min-height:60px" placeholder="Onde, quando, o que conta como feito"></textarea></div>
    <div class="field"><label>Dificuldade</label>${seg('diff', QUEST_DIFF.map(([v, l]) => [v, `${l} · ${RULES.quest[v]} XP`]), 'normal')}</div>
    <div class="field"><label>Repete</label>${seg('repeat', [['once', 'Pontual'], ['weekly', 'Semanal'], ['monthly', 'Mensal'], ['yearly', 'Anual']], 'once')}</div>
    <div class="field"><label>Passos <span class="dim">(um por linha, opcional)</span></label><textarea class="input" name="steps" rows="3" style="min-height:80px" placeholder="Escolher o lugar&#10;Ir sozinho&#10;Puxar assunto"></textarea></div>
    <div class="field"><label>Prazo <span class="dim">(opcional)</span></label><input class="input" type="date" name="due" style="max-width:200px"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">${ic('plus', 16)} Criar quest</button></div>`);
  m.querySelector('#sv').onclick = () => {
    const title = fval(m, 'title'); if (!title) return m.querySelector('[name=title]').focus();
    UI.qTab = 'active';
    act('POST', '/api/quests', { title, detail: fval(m, 'detail'), difficulty: DIFF_API[segVal(m, 'diff')], repeat: segVal(m, 'repeat'), steps: fval(m, 'steps').split('\n').map(s => s.trim()).filter(Boolean), due_day: fval(m, 'due') || undefined }, `Quest criada: <b>${esc(title)}</b>`).then(closeModal).catch(() => {});
  };
};
