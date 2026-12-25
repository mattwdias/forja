/* ===================== FAÍSCA: o companion da Forja (companion.html) ===================== */
// Um app à parte, instalável com nome e ícone próprios (companion.webmanifest), focado em conversar: o cartão de
// hoje (nível, XP, checklist e o bloco da rotina) e o chat com o modo voz. Mesmo login (o token fica no mesmo
// navegador), mesma API e mesmos dados. O código é o mesmo do app: build.sh monta companion.html com todos os
// arquivos e este por último, antes do client.js. Aqui só muda a casca (shell) e a tela fica presa no chat.
// Links para outras telas abrem a Forja completa (index.html) na mesma janela.
const CP_NAME = 'Faísca';
window.FORJA_CP = true; // o chat é a tela do Faísca: #/assistant não vira Início (views15.js)

// a casca: no lugar da barra lateral, um topo enxuto e o cartão de hoje em cima do chat
function shell(content) {
  return `<div class="cp">
    <header class="cp-top">
      <span class="cp-logo" aria-hidden="true">${cpIcon(22)}</span>
      <div class="cp-name"><b>${CP_NAME}</b><span>companion da Forja</span></div>
      <a class="btn sm" href="./#/inicio" title="Abrir a Forja completa">${ic('expand', 14)} <span class="hide-sm">Abrir a </span>Forja</a>
      <button class="iconbtn" data-a="logout" title="Sair da conta" aria-label="Sair da conta">${ic('logout', 17)}</button>
    </header>
    ${cpToday()}
    <main class="cp-main">${content}</main>
  </div>`;
}
const cpIcon = (s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 20.5l1.6-5.1A8.4 8.4 0 1 1 21 11.5z"/><path d="M12.6 7.2l-2.2 4.3h3.2l-2.2 4.3" /></svg>`;

// o bloco da rotina que importa agora: o atual (até que horas) ou o próximo de hoje
function cpBlock(k) {
  const now = hmMin(nowHM()), bs = S.blocks.filter(b => b.days.includes(weekday(k))).sort((a, b) => a.start.localeCompare(b.start));
  const on = bs.find(b => hmMin(b.start) <= now && now < hmMin(b.end));
  if (on) return { b: on, txt: `Agora · até ${on.end}` };
  const nx = bs.find(b => hmMin(b.start) > now);
  return nx ? { b: nx, txt: `Às ${nx.start}` } : bs.length ? { b: null, txt: 'Rotina de hoje concluída' } : null;
}
function cpToday() {
  const k = today(), st = dayStatus(k), dx = dayXP(k), L = levelInfo(), tr = tierOf(L.level), next = st.due.find(h => !isDone(h, k)), rb = modOn('routine') ? cpBlock(k) : null;
  return `<section class="cp-today" aria-label="Hoje">
    <a class="cp-t" href="./#/profile" title="${tr[1]}"><span class="cp-l">Nível ${L.level}</span><b>${dx.net < 0 ? '−' : '+'}${Math.abs(dx.net)} <small>XP hoje</small></b><i class="cp-bar"><i style="width:${Math.round(L.cur / L.need * 100)}%"></i></i></a>
    <a class="cp-t" href="./#/checklist"><span class="cp-l">Checklist</span><b>${st.rest ? 'Livre' : `${st.n}/${st.total}`}</b><i class="cp-seg">${st.due.map(h => `<i class="${isDone(h, k) ? 'on' : ''}"></i>`).join('') || '<i class="on"></i>'}</i></a>
    ${rb ? `<a class="cp-t" href="./#/routine"><span class="cp-l">${rb.txt}</span><b class="cp-ell">${rb.b ? esc(rb.b.name) : 'Tudo feito'}</b>${rb.b ? `<i class="cp-bar"><i style="width:${rb.txt.startsWith('Agora') ? Math.round((hmMin(nowHM()) - hmMin(rb.b.start)) / Math.max(1, hmMin(rb.b.end) - hmMin(rb.b.start)) * 100) : 0}%;background:${CAT_COLORS[rb.b.cat] || '#94a3b8'}"></i></i>` : ''}</a>` : ''}
    ${next ? `<button class="chip acc cp-next" data-a="htoggle" data-id="${next.id}">${ic('check', 13, 2.6)} ${esc(next.label)}</button>` : ''}
  </section>`;
}

// a tela fica sempre no chat; outro endereço (de um botão ou da IA) volta para ele
const _renderCp = render;
render = function () {
  if (S && S.onboarded && /voz=1/.test(location.hash)) setTimeout(() => A.asVoice(), 300); // atalho "Modo voz"
  if (S && S.onboarded && (route() !== 'assistant' || location.hash.includes('?'))) history.replaceState(null, '', '#/assistant');
  _renderCp();
  if (S && S.onboarded) document.title = CP_NAME;
};
// link para outra tela (resposta da IA, cartão de hoje): abre a Forja completa nessa tela
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]'); if (!a || e.defaultPrevented) return;
  const r = a.getAttribute('href').replace(/^#\/?/, '').split('?')[0];
  if (r === 'assistant' || r === 'assistente') return;
  e.preventDefault(); location.href = './' + a.getAttribute('href');
}, true);
