/* ===================== menu "…"/"Mais" e atalhos do Início ===================== */
// A barra lateral é a escada fixa de NAV_LADDER (views1.js), montada em shell() (views3.js). Não tem reordenar nem níveis:
// a ordem conta a história do sistema, do porquê (Vision board, Metas) ao dia a dia (Rotina, Checklist) e ao que sustenta.

// algo para fazer hoje nesta tela (só as que dá para saber sem perguntar ao servidor): ganha um ponto na barra
function navPending(k) {
  try {
    if (k === 'checklist') { const s = dayStatus(today()); return s.total > 0 && !s.complete; }
    if (k === 'diary') return modOn('diary') && !S.user.paperDiary && !S.diary[today()];
  } catch { }
  return false;
}

/* ---------- menu "…" (computador) e "Mais" (celular) ---------- */
A.more = el => {
  const old = $('#more'); if (old) { old.remove(); $('#moreBg')?.remove(); return; }
  const mobile = innerWidth <= 760;
  // celular: todas as telas que não estão na barra de baixo, na ordem da escada; computador: só o que não coube na barra
  const items = mobile ? NAV_ALL().filter(x => navOn(x) && !bottomKeys().includes(x[0])).concat([['profile', 'Perfil', 'user']]) : sideNav().rest;
  const d = document.createElement('div'); d.className = 'moremenu' + (mobile ? ' sheet' : ''); d.id = 'more';
  const r0 = route(), nk = navKeyOf(r0);
  const acts = `<a href="companion.html" title="App só de chat e voz, instalável à parte">${ic('chat', 17)} Abrir o Faísca (companion)</a><button data-a="tour">${ic('compass', 17)} Tour pelo app</button>${TIPS[r0] ? `<button data-a="tips" data-k="${r0}">${ic('help', 17)} Dicas desta tela</button>` : ''}<button data-a="about">${ic('compass', 17)} Sobre o app</button>${pwaInstalled() ? '' : `<button data-a="installApp">${ic('download', 17)} Instalar como app</button>`}<button data-a="logout">${ic('logout', 17)} Sair da conta</button>`;
  if (mobile) {
    // celular: folha que sobe de baixo, telas em grade de 4 (cabe tudo sem rolar no iPhone SE)
    d.innerHTML = `<div class="mm-grab"></div><div class="mm-grid">${items.map(([k, l, i]) => `<a href="#/${k}" class="${nk === k ? 'on' : ''}">${ic(i, 22)}<span>${l}</span></a>`).join('')}</div><hr><div class="mm-acts">${acts}</div>`;
    const bg = document.createElement('div'); bg.id = 'moreBg';
    document.body.append(bg, d);
    const esc = e => { if (e.key === 'Escape') close(); };
    const close = () => { d.remove(); bg.remove(); removeEventListener('hashchange', close); removeEventListener('keydown', esc); };
    bg.addEventListener('click', close); addEventListener('hashchange', close); addEventListener('keydown', esc);
    d.addEventListener('click', e => { if (e.target.closest('a,button')) setTimeout(close, 0); });
    return;
  }
  d.innerHTML = items.map(([k, l, i]) => `<a href="#/${k}">${ic(i, 17)} ${l}</a>`).join('') + (items.length ? '<hr>' : '') + acts;
  document.body.appendChild(d);
  const r = el.getBoundingClientRect();
  d.style.left = (r.right + 10) + 'px'; d.style.top = Math.max(10, Math.min(r.top - 40, innerHeight - d.offsetHeight - 10)) + 'px';
  setTimeout(() => document.addEventListener('click', function off(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('click', off); } }), 0);
};

// celular: ao rolar para baixo os botões flutuantes saem da frente; voltam ao rolar para cima
let scrollY0 = 0;
addEventListener('scroll', () => {
  const y = scrollY, dy = y - scrollY0;
  if (Math.abs(dy) < 8) return;
  document.body.classList.toggle('scroll-down', dy > 0 && y > 60);
  scrollY0 = y;
}, { passive: true });
addEventListener('hashchange', () => { document.body.classList.remove('scroll-down'); scrollY0 = 0; });

/* ---------- botões flutuantes: mic (modo voz) em todas as telas; chat ao lado dele, só no Início ---------- */
function fabDraw(id, show, make) {
  let b = $('#' + id);
  if (!show) { if (b) b.remove(); return; }
  if (!b) { b = make(); b.id = id; document.body.appendChild(b); } // depois do #music: o CSS sobe o botão quando o player está aberto
}
function vzFabDraw() {
  const base = S && S.onboarded && modOn('assistant') && route() !== 'assistant' && !(typeof VOICE !== 'undefined' && VOICE.on);
  fabDraw('vzFab', base, () => { const b = document.createElement('button'); b.dataset.a = 'asVoice'; b.title = 'Modo voz'; b.setAttribute('aria-label', 'Abrir o modo voz'); b.innerHTML = ic('mic', 22); return b; });
  fabDraw('chatFab', base && route() === 'dashboard', () => { const b = document.createElement('button'); b.dataset.a = 'asChat'; b.title = 'Chat com o Forja'; b.setAttribute('aria-label', 'Abrir o chat'); b.innerHTML = ic('chat', 21); return b; });
}
A.asChat = () => go('assistant');

/* ---------- barra "Fale com o Forja" no Início: a mensagem abre uma conversa nova no chat ---------- */
document.addEventListener('submit', e => {
  if (e.target.id !== 'askf') return;
  e.preventDefault();
  const q = $('#askq'), t = q ? q.value.trim() : ''; if (!t) return go('assistant');
  AS.pending = t; go('assistant'); // ROUTES.assistant manda a mensagem depois de montar a tela
});

/* ---------- depois de cada render: os botões flutuantes ---------- */
const _render13 = render;
render = function () {
  _render13();
  vzFabDraw();
  mqPump(); // fotos em fila (views1.js)
};
