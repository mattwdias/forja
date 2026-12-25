/* ===================== MAPA DO SISTEMA: o fim do Início mostra como os módulos se conectam ===================== */
// Um diagrama da escada: Vision board → Metas → Rotina → Checklist → XP e nível; Notas e Diário ajustam as metas;
// Autocontrole, Desafios e Treinos também somam XP; a IA é o anel em volta de tudo. Só entram os módulos ligados.
// Anima uma vez quando aparece na tela (IntersectionObserver); com "reduzir movimento" fica parado, já completo.
// Cada caixa leva à sua tela. Duas posições por caixa: d (computador, 1000×300) e m (celular, 360×600).
const FMAP_NODES = [
  // id, rótulo, ícone, rota, módulo, passo da animação, posição no computador, no celular
  ['vision', 'Vision board', 'image', 'vision-board', 'vision-board', 0, [100, 78], [100, 58]],
  ['goals', 'Metas', 'target', 'goals', 'goals', 1, [280, 78], [100, 148]],
  ['routine', 'Rotina', 'clock', 'routine', 'routine', 2, [460, 78], [100, 238]],
  ['checklist', 'Checklist', 'checksq', 'checklist', 'checklist', 3, [640, 78], [100, 328]],
  ['xp', 'XP e nível', 'bolt', 'profile', null, 4, [880, 78], [100, 448]],
  ['notes', 'Notas', 'note', 'notes', 'notes', 5, [160, 218], [265, 103]],
  ['diary', 'Diário', 'book', 'diary', 'diary', 5, [340, 218], [265, 193]],
  ['workouts', 'Treinos', 'dumbbell', 'workouts', 'workouts', 6, [580, 218], [265, 358]],
  ['challenges', 'Desafios', 'flag', 'challenges', 'challenges', 6, [740, 218], [265, 448]],
  ['vices', 'Autocontrole', 'shield', 'vices', 'vices', 6, [900, 218], [265, 538]],
];
const FMAP_EDGES = [ // de, para, rótulo
  ['vision', 'goals', 'dá o porquê'], ['goals', 'routine', 'vira ações'], ['routine', 'checklist', 'hábitos do dia'], ['checklist', 'xp', '+XP'],
  ['notes', 'goals', 'ideias'], ['diary', 'goals', 'reflexão'],
  ['workouts', 'xp', '+XP'], ['challenges', 'xp', '+XP'], ['vices', 'xp', 'canalizar'],
];
const FMAP = { done: false };
const FMAP_STEP = 360; // ms entre um passo e o próximo

function fmapSvg(mobile) {
  const W = mobile ? 360 : 1000, H = mobile ? 600 : 300, bw = mobile ? 124 : 136, bh = mobile ? 40 : 44, ai = modOn('assistant');
  const nodes = FMAP_NODES.filter(n => !n[4] || modOn(n[4])), at = Object.fromEntries(nodes.map(n => [n[0], n]));
  const pos = n => mobile ? n[7] : n[6];
  // corta a linha na borda da caixa, para a seta encostar nela
  const clip = ([x, y], [tx, ty]) => {
    const dx = tx - x, dy = ty - y, k = Math.min(dx ? (bw / 2 + 4) / Math.abs(dx) : 1e9, dy ? (bh / 2 + 4) / Math.abs(dy) : 1e9);
    return [x + dx * k, y + dy * k];
  };
  const edges = FMAP_EDGES.filter(([a, b]) => at[a] && at[b]).map(([a, b, l], i) => {
    const p = pos(at[a]), q = pos(at[b]), s = clip(p, q), e = clip(q, p), t = Math.max(at[a][5], at[b][5]);
    const d = `M${s[0].toFixed(1)} ${s[1].toFixed(1)} L${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
    const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2, vert = Math.abs(e[0] - s[0]) < Math.abs(e[1] - s[1]);
    // rótulo: nas linhas retas na horizontal, acima das caixas (o vão entre elas é curto); nas verticais, à direita;
    // nas diagonais, abaixo e à direita do meio. No celular as ligações laterais são curtas e ficam sem rótulo (o texto embaixo explica)
    const flat = Math.abs(e[1] - s[1]) < 2, lx = flat ? mx : mx + (vert ? 8 : 12), ly = flat ? my - bh / 2 - 9 : my + (vert ? 4 : 16);
    const label = mobile && i >= 4 ? '' : `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${flat ? 'middle' : 'start'}">${l}</text>`;
    return `<g class="fm-e" style="--t:${t}">
      <path id="fmE${mobile ? 'm' : 'd'}${i}" d="${d}" pathLength="1" marker-end="url(#fmArrow${mobile ? 'm' : 'd'})"/>
      ${label}
      <circle class="fm-p" r="4" data-t="${t}" opacity="0"><animateMotion begin="indefinite" dur="0.9s" fill="freeze" path="${d}"/><animate attributeName="opacity" begin="indefinite" dur="0.9s" values="0;1;1;0" fill="freeze"/></circle>
    </g>`;
  }).join('');
  const boxes = nodes.map(n => {
    const [x, y] = pos(n);
    return `<a href="#/${n[3]}" class="fm-n${n[0] === 'xp' ? ' xp' : ''}" style="--t:${n[5]}" aria-label="${n[1]}">
      <rect x="${x - bw / 2}" y="${y - bh / 2}" width="${bw}" height="${bh}" rx="12"/>
      <svg x="${x - bw / 2 + 12}" y="${y - 9}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n[2]] || ''}"/></svg>
      <text x="${x - bw / 2 + 38}" y="${y + 5}">${n[1]}</text>
    </a>`;
  }).join('');
  // a IA: um anel tracejado em volta de tudo, com o nome em cima
  const ring = ai ? `<g class="fm-ai" style="--t:7"><rect x="10" y="14" width="${W - 20}" height="${H - 26}" rx="24" pathLength="1"/>
      <a href="#/assistant" aria-label="Assistente"><rect class="fm-ail" x="${W / 2 - (mobile ? 118 : 150)}" y="3" width="${mobile ? 236 : 300}" height="22" rx="11"/><text x="${W / 2}" y="18" text-anchor="middle">${mobile ? 'Forja IA · chat e voz em tudo' : 'Forja IA · lê e mexe em tudo, por chat e voz'}</text></a></g>` : '';
  return `<svg class="fm-svg ${mobile ? 'fm-m' : 'fm-d'}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Como os módulos do Forja se conectam">
    <defs><marker id="fmArrow${mobile ? 'm' : 'd'}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 L9 5 L0 9z" fill="currentColor"/></marker></defs>
    ${ring}${edges}${boxes}</svg>`;
}

function fmapPlay(el) {
  el.classList.remove('go', 'done'); void el.offsetWidth; el.classList.add('go');
  FMAP.done = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // as bolinhas correm pelas linhas depois que cada linha se desenha
  el.querySelectorAll('.fm-svg').forEach(svg => {
    if (!svg.getBoundingClientRect().width) return; // só o desenho visível (computador ou celular)
    svg.querySelectorAll('.fm-p').forEach(c => setTimeout(() => { if (!c.isConnected) return; c.querySelectorAll('animateMotion,animate').forEach(a => { try { a.beginElement(); } catch { } }); }, (+c.dataset.t + 1) * FMAP_STEP + 250));
  });
}
const fmapText = () => {
  const extra = [modOn('notes') || modOn('diary') ? 'Notas e Diário ajustam as metas' : '', ['vices', 'challenges', 'workouts'].some(modOn) ? 'Autocontrole, Desafios e Treinos também somam XP' : '', modOn('assistant') ? 'a IA atravessa tudo, por chat e voz' : ''].filter(Boolean);
  return `Do porquê ao dia a dia: o Vision board dá sentido às Metas, que viram blocos na Rotina e hábitos no Checklist. Cada item feito vale XP, que sobe o seu nível.${extra.length ? ' ' + extra.join('; ').replace(/^./, c => c.toUpperCase()) + '.' : ''}`;
};

/* ---------- prelúdio: logo depois de entrar na conta, o mapa ocupa a tela e se desenha; depois, o Início ----------
   Toque em qualquer lugar, Enter, Esc ou "Entrar" pulam; tocar numa caixa abre a tela dela. A barra de baixo mostra
   quanto falta e, quando enche, o prelúdio sai sozinho. Mais → "Como o Forja se conecta" mostra de novo. */
const PL_MS = 6200;
function preludeShow() {
  if (!S || !S.onboarded || window.FORJA_CP || $('#prelude')) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.body.insertAdjacentHTML('beforeend', `<div id="prelude" class="pl" role="dialog" aria-modal="true" aria-label="Como o ${APP} se conecta">
    <div class="pl-in">
      <div class="eyebrow">${greeting()}, ${esc(firstName())}</div>
      <h1 class="pl-h">Como o ${APP} se conecta</h1>
      <div class="fmap pl-map" id="plMap">${fmapSvg(false)}${fmapSvg(true)}</div>
      <p class="pl-sub">${fmapText()}</p>
      <button class="btn pri pl-go" data-a="plEnter">Entrar ${ic('chev', 15)}</button>
      <div class="tiny dim pl-skip">toque em qualquer lugar para pular</div>
    </div>
    <i class="pl-bar"><i style="animation-duration:${calm ? 2500 : PL_MS}ms"></i></i>
  </div>`);
  const pl = $('#prelude');
  pl.querySelector('.pl-bar i').addEventListener('animationend', () => preludeEnd());
  pl.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); preludeEnd(); if (a) { e.preventDefault(); go(a.getAttribute('href').slice(2)); } });
  requestAnimationFrame(() => { pl.classList.add('on'); setTimeout(() => fmapPlay($('#plMap')), 250); });
  pl.querySelector('.pl-go').focus({ preventScroll: true });
}
function preludeEnd() {
  const pl = $('#prelude'); if (!pl || pl.classList.contains('out')) return;
  pl.classList.add('out'); setTimeout(() => pl.remove(), 520);
}
A.plEnter = () => preludeEnd();
A.prelude = () => { $('#more')?.remove(); preludeShow(); };
document.addEventListener('keydown', e => { if ($('#prelude') && ['Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); preludeEnd(); } }, true);

/* ---------- o chat não é mais uma tela: #/assistant abre o Início com o painel da conversa aberto ----------
   Links antigos (mapa, Personas, respostas da IA) e o atalho "Assistente por voz" do app instalado (?voz=1).
   Fica aqui, no último render do app, para rodar antes de qualquer outro olhar a rota. O Faísca fica no chat. */
const _render16 = render;
render = function () {
  if (S && S.onboarded && !window.FORJA_CP && /^#\/(assistant|assistente)(\?|$)/.test(location.hash)) {
    const voz = /voz=1/.test(location.hash); AS.open = true; history.replaceState(null, '', '#/dashboard');
    if (voz) setTimeout(() => A.asVoice(), 300);
  }
  _render16();
};
