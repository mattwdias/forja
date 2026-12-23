/* ===================== menu personalizável e atalho do modo voz ===================== */
// A barra lateral mostra as telas que a pessoa escolheu, na ordem dela; o resto fica no menu "…".
// Arrastar e soltar: na barra reordena, do "…" para a barra coloca, da barra para o botão "…" tira.
// Também dá para organizar pela janela "Organizar menu" (setas e botões, funciona no celular e no teclado).
// A escolha fica neste aparelho (localStorage), separada por conta, como as configurações da voz.

const NAV_ALL = () => { const seen = new Set(); return [...NAV_MAIN, ...NAV_MORE].filter(x => !seen.has(x[0]) && seen.add(x[0])); };
// padrão: todas as telas na barra (o Assistente por último: o atalho de todo dia é o botão do modo voz)
const NAV_DEF = () => [...NAV_ALL().map(x => x[0]).filter(k => k !== 'assistant'), 'assistant'];
const navKey = () => 'forja.nav.' + ((S && S.apiUser && S.apiUser.id) || 'local');
// telas que viraram abas (quests, egos…) contam como a tela que as contém, sem repetir
function navRaw() { try { const v = JSON.parse(localStorage.getItem(navKey()) || 'null'); return Array.isArray(v) ? [...new Set(v.filter(k => typeof k === 'string').map(navKeyOf))] : NAV_DEF(); } catch { return NAV_DEF(); } }
// uma vez por aparelho: depois que as telas viraram abas, tudo cabe na barra. A ordem salva ganha no fim as telas que estavam no "…"
function navUpgrade() {
  try {
    const f = navKey() + '.v2'; if (localStorage.getItem(f)) return; localStorage.setItem(f, '1');
    const v = JSON.parse(localStorage.getItem(navKey()) || 'null'); if (!Array.isArray(v)) return;
    const have = navRaw(); localStorage.setItem(navKey(), JSON.stringify([...have, ...NAV_DEF().filter(k => !have.includes(k))]));
  } catch { }
}
function navSave(list) { try { if (list) localStorage.setItem(navKey(), JSON.stringify(list)); else localStorage.removeItem(navKey()); } catch { } render(); }
const navItem = k => NAV_ALL().find(x => x[0] === k);
function navLists() {
  const side = navRaw().map(navItem).filter(x => x && navOn(x));
  return { side, rest: NAV_ALL().filter(x => navOn(x) && !side.includes(x)) };
}
/* ---------- cores por frequência: todo dia, regularmente, raramente ---------- */
// Opção desligada por padrão. Cada tela tem um nível (a pessoa muda em "Organizar menu"); o ícone ganha a cor do nível.
// Fica na conta (settings.nav_tiers e nav_colors, por PATCH /api/profile): a Forja monta o roteiro do dia com as telas
// de "todo dia" (agent/guia.js, que tem o mesmo padrão em TIER_DEF: mudou aqui, mude lá).
// Com a barra em ordem de nível, uma divisória separa os grupos. Telas "todo dia" mostram um ponto quando há algo pendente hoje.
const NAV_TIERS = [['daily', 'Todo dia'], ['regular', 'Regularmente'], ['rare', 'Raramente']];
const NAV_TIER_ORD = { daily: 0, regular: 1, rare: 2 };
const NAV_TIER_DEF = { dashboard: 'daily', checklist: 'daily', diary: 'daily', routine: 'daily', assistant: 'daily', goals: 'regular', notes: 'regular', vices: 'regular', challenges: 'regular', workouts: 'regular', finance: 'regular' };
const navUid = () => (S && S.apiUser && S.apiUser.id) || 'local';
// versão antiga guardava neste aparelho: lida só para levar para a conta uma vez (navMigrate)
function navLocal() { try { const v = JSON.parse(localStorage.getItem('forja.navtier.' + navUid()) || 'null'); return { colors: localStorage.getItem('forja.navcolors.' + navUid()) === '1', tiers: v && typeof v === 'object' ? v : null }; } catch { return { colors: false, tiers: null }; } }
const navColors = () => !!(S && S.user && S.user.navColors);
function navTiers() { const v = S && S.user && S.user.navTiers; return v && typeof v === 'object' ? v : {}; }
function navSync(patch) { api('PATCH', '/api/profile', patch, { quiet: true }).catch(e => toast('Não salvou o menu: ' + esc(e.message), 'bad')); }
function navColorsSet(on) { S.user.navColors = on; render(); navSync({ nav_colors: on }); }
let navMigrated = false;
function navMigrate() {
  if (navMigrated || !S || !S.user || !S.apiUser) return; navMigrated = true;
  const l = navLocal(); if (S.user.navTiers || (!l.tiers && !l.colors)) return;
  S.user.navTiers = l.tiers || {}; if (l.colors) S.user.navColors = true;
  navSync({ nav_tiers: S.user.navTiers, ...(l.colors ? { nav_colors: true } : {}) });
  try { localStorage.removeItem('forja.navtier.' + navUid()); localStorage.removeItem('forja.navcolors.' + navUid()); } catch { }
}
// a tela de abas herda o nível que a pessoa tinha dado a uma das partes (quests de todo dia → Desafios de todo dia)
const navTier = k => { k = navKeyOf(k); const v = navTiers(), t = [k, ...Object.keys(TAB_PARENT).filter(c => TAB_PARENT[c] === k)].map(x => v[x]).find(x => NAV_TIER_ORD[x] !== undefined); return t || NAV_TIER_DEF[k] || 'rare'; };
function navTierSet(k, t) { const v = { ...navTiers(), [k]: t }; S.user.navTiers = v; render(); navSync({ nav_tiers: v }); }
const navTierName = k => NAV_TIERS.find(x => x[0] === navTier(k))[1];
// ordena a barra por nível, mantendo a ordem da pessoa dentro de cada nível
const navSort = () => navSave(navRaw().map((k, i) => [k, i]).sort((a, b) => NAV_TIER_ORD[navTier(a[0])] - NAV_TIER_ORD[navTier(b[0])] || a[1] - b[1]).map(x => x[0]));
// algo para fazer hoje nesta tela (só as que dá para saber sem perguntar ao servidor)
function navPending(k) {
  try {
    if (k === 'checklist') { const s = dayStatus(today()); return s.total > 0 && !s.complete; }
    if (k === 'diary') return modOn('diary') && !S.user.paperDiary && !S.diary[today()];
  } catch { }
  return false;
}

// substitui a da estrutura (views3): o que não couber na altura da janela vai para o "…"
// em janela baixa os ícones ficam compactos (40 px em vez de 52) antes de mandar telas para o "…"
function sideNav() {
  navUpgrade();
  const { side, rest } = navLists(), sep = navColors() ? 1 : 0; // as divisórias dos grupos ocupam espaço
  const dense = side.length > sideCapacity() - sep, cap = Math.max(0, (dense ? sideCapacity(40) : sideCapacity()) - sep);
  return { side: side.slice(0, cap), rest: [...side.slice(cap), ...rest], dense };
}
// coloca k na barra antes de "antes" (sem "antes": no fim); a lista guardada mantém telas de módulos desligados
function navPut(k, antes) {
  const raw = navRaw().filter(x => x !== k), i = antes ? raw.indexOf(antes) : -1;
  raw.splice(i < 0 ? raw.length : i, 0, k); navSave(raw);
}
const navOut = k => navSave(navRaw().filter(x => x !== k));

/* ---------- menu "…" (computador) e "Mais" (celular) ---------- */
A.more = el => {
  const old = $('#more'); if (old) { old.remove(); $('#moreBg')?.remove(); return; }
  const mobile = innerWidth <= 760, { side, rest } = navLists();
  // no celular a barra de baixo já mostra Início, Checklist, Metas (sem Canalização) e Diário (ou Rotina)
  const bottom = ['dashboard', 'checklist', modOn('channelings') ? '' : 'goals', modOn('diary') ? 'diary' : 'routine'];
  const items = mobile ? [...side, ...rest].filter(x => !bottom.includes(x[0])).concat([['profile', 'Perfil', 'user']]) : sideNav().rest;
  const d = document.createElement('div'); d.className = 'moremenu' + (mobile ? ' sheet' : ''); d.id = 'more';
  const tc = navColors(), r0 = route(), nk = navKeyOf(r0);
  const acts = `<button data-a="navEdit">${ic('list', 17)} Organizar menu</button><button data-a="tour">${ic('compass', 17)} Tour pelo app</button>${TIPS[r0] ? `<button data-a="tips" data-k="${r0}">${ic('help', 17)} Dicas desta tela</button>` : ''}<button data-a="about">${ic('compass', 17)} Sobre o app</button>${pwaInstalled() ? '' : `<button data-a="installApp">${ic('download', 17)} Instalar como app</button>`}<button data-a="logout">${ic('logout', 17)} Sair da conta</button>`;
  if (mobile) {
    // celular: folha que sobe de baixo, telas em grade de 4 (cabe tudo sem rolar no iPhone SE)
    d.innerHTML = `<div class="mm-grab"></div><div class="mm-grid">${items.map(([k, l, i]) => `<a href="#/${k}" class="${nk === k ? 'on' : ''} ${tc && k !== 'profile' ? `tier-${navTier(k)}` : ''}">${ic(i, 22)}<span>${l}</span></a>`).join('')}</div><hr><div class="mm-acts">${acts}</div>`;
    const bg = document.createElement('div'); bg.id = 'moreBg';
    document.body.append(bg, d);
    const esc = e => { if (e.key === 'Escape') close(); };
    const close = () => { d.remove(); bg.remove(); removeEventListener('hashchange', close); removeEventListener('keydown', esc); };
    bg.addEventListener('click', close); addEventListener('hashchange', close); addEventListener('keydown', esc);
    d.addEventListener('click', e => { if (e.target.closest('a,button')) setTimeout(close, 0); });
    return;
  }
  d.innerHTML = items.map(([k, l, i]) => `<a href="#/${k}" ${tc && k !== 'profile' ? `class="tier-${navTier(k)}"` : ''} ${k === 'profile' ? '' : `draggable="true" data-k="${k}" title="Arraste para a barra lateral"`}>${ic(i, 17)} ${l}</a>`).join('') + `<hr>${acts}`;
  document.body.appendChild(d);
  const r = el.getBoundingClientRect();
  d.style.left = (r.right + 10) + 'px'; d.style.top = Math.max(10, Math.min(r.top - 40, innerHeight - d.offsetHeight - 10)) + 'px';
  setTimeout(() => document.addEventListener('click', function off(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('click', off); } }), 0);
};

// celular: ao rolar para baixo o botão do modo voz sai da frente; volta ao rolar para cima
let scrollY0 = 0;
addEventListener('scroll', () => {
  const y = scrollY, dy = y - scrollY0;
  if (Math.abs(dy) < 8) return;
  document.body.classList.toggle('scroll-down', dy > 0 && y > 60);
  scrollY0 = y;
}, { passive: true });
addEventListener('hashchange', () => { document.body.classList.remove('scroll-down'); scrollY0 = 0; });

/* ---------- arrastar e soltar na barra lateral ---------- */
const DND = { k: null };
const dndClear = () => document.querySelectorAll('.drop-before,.drop-after,.drop-out,.drop-in,.dragging').forEach(e => e.classList.remove('drop-before', 'drop-after', 'drop-out', 'drop-in', 'dragging'));
// o botão da barra mais perto do ponteiro e se a soltura é antes ou depois dele
function dndTarget(y, sel) {
  const els = [...document.querySelectorAll(sel)].filter(e => e.dataset.k !== DND.k);
  for (const e of els) { const r = e.getBoundingClientRect(); if (y < r.top + r.height / 2) return { el: e, before: true }; }
  return els.length ? { el: els[els.length - 1], before: false } : null;
}
document.addEventListener('dragstart', e => {
  const a = e.target.closest && e.target.closest('.side a.navbtn[data-k], #more a[data-k], .nv-row[data-k]'); if (!a) return;
  DND.k = a.dataset.k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', DND.k);
  document.body.classList.add('nav-dragging'); setTimeout(() => a.classList.add('dragging'), 0);
});
document.addEventListener('dragend', () => { DND.k = null; document.body.classList.remove('nav-dragging'); dndClear(); });
document.addEventListener('dragover', e => {
  if (!DND.k) return;
  const side = e.target.closest('.side'), more = e.target.closest('#more'), list = e.target.closest('.nv-list');
  if (!side && !more && !list) return;
  e.preventDefault(); dndClear();
  if (list) { list.classList.add('drop-in'); if (list.dataset.list === 'side') { const t = dndTarget(e.clientY, '.nv-list[data-list=side] .nv-row[data-k]'); if (t) t.el.classList.add(t.before ? 'drop-before' : 'drop-after'); } return; }
  const out = more || e.target.closest('[data-a=more]');
  if (out) { (more || out).classList.add('drop-out'); return; }
  const t = dndTarget(e.clientY, '.side a.navbtn[data-k]'); if (t) t.el.classList.add(t.before ? 'drop-before' : 'drop-after');
});
document.addEventListener('drop', e => {
  const k = DND.k; if (!k) return;
  const side = e.target.closest('.side'), more = e.target.closest('#more'), list = e.target.closest('.nv-list');
  if (!side && !more && !list) return;
  e.preventDefault(); dndClear();
  if (list && list.dataset.list === 'rest') return navOut(k);
  if (more || (side && e.target.closest('[data-a=more]'))) { $('#more')?.remove(); return navOut(k); }
  const t = dndTarget(e.clientY, list ? '.nv-list[data-list=side] .nv-row[data-k]' : '.side a.navbtn[data-k]');
  $('#more')?.remove();
  // depois do último visível: entra logo atrás dele (a lista pode ter telas que não couberam)
  if (!t) return navPut(k);
  if (t.before) return navPut(k, t.el.dataset.k);
  const raw = navRaw().filter(x => x !== k), next = raw[raw.indexOf(t.el.dataset.k) + 1];
  navPut(k, next);
});

/* ---------- janela "Organizar menu" ---------- */
A.navEdit = () => {
  $('#more')?.remove();
  const m = openModal('');
  const tiers = x => !navColors() ? '' : `<span class="nv-tiers" role="group" aria-label="Frequência de ${esc(x[1])}">${NAV_TIERS.map(([t, l]) => `<button class="nv-t t-${t} ${navTier(x[0]) === t ? 'on' : ''}" data-nv="tier" data-t="${t}" data-k="${x[0]}" aria-pressed="${navTier(x[0]) === t}" aria-label="${l}" title="${l}"></button>`).join('')}</span>`;
  const row = (x, where, i, n) => `<div class="nv-row" draggable="true" data-k="${x[0]}"><span class="nv-ic ${navColors() ? 'tier-' + navTier(x[0]) : ''}">${ic(x[2], 16)}</span><span>${esc(x[1])}</span>${tiers(x)}${where === 'side'
    ? `<button class="iconbtn" data-nv="up" data-k="${x[0]}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(x[1])}">${ic('chevd', 15)}</button><button class="iconbtn" data-nv="down" data-k="${x[0]}" ${i === n - 1 ? 'disabled' : ''} aria-label="Descer ${esc(x[1])}">${ic('chevd', 15)}</button><button class="iconbtn" data-nv="out" data-k="${x[0]}" aria-label="Tirar ${esc(x[1])} da barra" title="Mandar para o …">${ic('x', 15)}</button>`
    : `<button class="iconbtn" data-nv="in" data-k="${x[0]}" aria-label="Colocar ${esc(x[1])} na barra" title="Colocar na barra">${ic('plus', 15)}</button>`}</div>`;
  const draw = () => {
    const { side, rest } = navLists();
    const tc = navColors();
    m.classList.toggle('wide', tc); // as bolinhas de cada tela precisam de espaço
    m.innerHTML = `${mhead('Organizar menu', 'Arraste para mudar a ordem, ou use os botões. O que sai da barra lateral fica no menu “…”. A ordem fica neste aparelho; as cores e os níveis, na sua conta.')}
      <label class="nv-opt"><input type="checkbox" data-nv="colors" ${tc ? 'checked' : ''}> <span><b>Cores por frequência</b><span class="tiny muted"> · pinta os ícones conforme o quanto você usa cada tela</span></span></label>
      ${tc ? `<div class="nv-legend">${NAV_TIERS.map(([t, l]) => `<span><i class="nv-t t-${t} on"></i>${l}</span>`).join('')}<button class="btn sm" data-nv="sort">Ordenar a barra por frequência</button></div>
      <div class="tiny muted mb8">Toque nas bolinhas de cada tela para escolher. A Forja monta o <b>roteiro do dia</b> com as telas de “Todo dia” e te guia por elas. Essas telas mostram um ponto quando há algo pendente hoje (Checklist e Diário).</div>` : ''}
      <div class="nv-cols">
        <div><div class="flabel mb8">Na barra lateral</div><div class="nv-list" data-list="side">${side.map((x, i) => row(x, 'side', i, side.length)).join('') || '<div class="tiny muted" style="padding:8px">Vazia: tudo fica no “…”.</div>'}</div></div>
        <div><div class="flabel mb8">No menu “…”</div><div class="nv-list" data-list="rest">${rest.map(x => row(x, 'rest')).join('') || '<div class="tiny muted" style="padding:8px">Nada aqui.</div>'}</div></div>
      </div>
      <div class="tiny muted mt12">Se a barra não couber na altura da janela, o que sobrar aparece no “…”. Telas de módulos desligados não aparecem; ligue em Perfil → Módulos.</div>
      <div class="row between mt16"><button class="btn" data-nv="reset">Voltar ao padrão</button><button class="btn pri" data-a="close">Pronto</button></div>`;
  };
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-nv]'); if (!b) return;
    const k = b.dataset.k, raw = navRaw(), vis = navLists().side.map(x => x[0]);
    if (b.dataset.nv === 'colors') navColorsSet(b.checked);
    if (b.dataset.nv === 'tier') navTierSet(k, b.dataset.t);
    if (b.dataset.nv === 'sort') navSort();
    if (b.dataset.nv === 'reset') navSave(null);
    if (b.dataset.nv === 'in') navPut(k);
    if (b.dataset.nv === 'out') navOut(k);
    if (b.dataset.nv === 'up' || b.dataset.nv === 'down') {
      const i = vis.indexOf(k), j = b.dataset.nv === 'up' ? i - 1 : i + 1; if (j < 0 || j >= vis.length) return;
      const other = vis[j], a = raw.indexOf(k), c = raw.indexOf(other); raw[a] = other; raw[c] = k; navSave(raw);
    }
    draw();
  });
  m.addEventListener('drop', () => setTimeout(draw, 0));
  draw();
};

/* ---------- atalho do modo voz, flutuando como o player de música ---------- */
function vzFabDraw() {
  let b = $('#vzFab');
  const show = S && S.onboarded && modOn('assistant') && route() !== 'assistant' && !(typeof VOICE !== 'undefined' && VOICE.on);
  if (!show) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement('button'); b.id = 'vzFab'; b.dataset.a = 'asVoice'; b.title = 'Modo voz'; b.setAttribute('aria-label', 'Abrir o modo voz');
    b.innerHTML = ic('mic', 22);
    document.body.appendChild(b); // depois do #music: o CSS sobe o botão quando o player está aberto
  }
}

/* ---------- cores na barra lateral ---------- */
function navPaint() {
  if (!navColors()) return;
  const links = [...document.querySelectorAll('.side a.navbtn[data-k]')], t = links.map(a => navTier(a.dataset.k));
  const grouped = t.every((x, i) => !i || NAV_TIER_ORD[t[i - 1]] <= NAV_TIER_ORD[x]); // divisórias só com a barra em ordem de nível
  links.forEach((a, i) => {
    a.classList.add('tier-' + t[i]);
    const tip = a.querySelector('.tip'); if (tip) tip.textContent += ' · ' + navTierName(a.dataset.k);
    if (grouped && i && t[i] !== t[i - 1]) { const s = document.createElement('div'); s.className = 'sep tier-sep'; a.before(s); }
    if (t[i] === 'daily' && navPending(a.dataset.k)) { const d = document.createElement('span'); d.className = 'nv-dot'; d.title = 'Pendente hoje'; a.appendChild(d); a.setAttribute('aria-label', a.getAttribute('aria-label') + ' (pendente hoje)'); }
  });
}

/* ---------- depois de cada render: botões da barra arrastáveis e o atalho da voz ---------- */
const _render13 = render;
render = function () {
  _render13();
  document.querySelectorAll('.side a.navbtn[href^="#/"]').forEach(a => { const k = a.getAttribute('href').slice(2); if (k === 'profile') return; a.dataset.k = k; a.draggable = true; });
  navMigrate();
  navPaint();
  vzFabDraw();
};
