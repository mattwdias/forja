/* ===================== TOUR PELO APP ===================== */
// Percorre as telas na ordem de uso (do porquê ao dia a dia), só com os módulos ligados,
// e destaca onde clicar para chegar em cada uma.
P.map = P.map || 'M1 6v16l7-4 8 4 7-4V2l-7 4-8-4zM8 2v16M16 6v16';
const TOUR_FLOW = [
  ['dashboard', 'Início', 'Seu painel do dia: XP, checklist, rotina e o que vem a seguir. É por aqui que o dia começa. Na aba Histórico, o mês inteiro: toque num dia para ver tudo o que aconteceu nele.'],
  ['assistant', 'Assistente', 'Não é uma tela: é a barra Fale com o Forja, aqui no Início. Mande uma mensagem e a conversa abre ali mesmo, embaixo do cabeçalho (o botão de chat ao lado do mic também abre). Pergunte sobre seus dados, marque hábitos e crie lembretes. O Modo voz é para usar andando, só falando.', '[data-a=asVoice]'],
  ['vision-board', 'Vision board', 'O primeiro degrau da escada: imagens e frases do que você quer viver, cada uma ligada a uma meta. O porquê antes do como.'],
  ['goals', 'Metas', 'Quem você quer ser, suas metas e, para cada uma, o plano de ação: o que fazer, como e quando. Toda semana, até 3 prioridades e uma revisão.'],
  ['routine', 'Rotina', 'As ações das metas viram blocos do dia. É aqui que o plano vira agenda.'],
  ['checklist', 'Checklist', 'Os hábitos de cada dia. Cada um marcado dá XP; completar o dia dá combo e mantém a sequência.'],
  ['diary', 'Diário', 'No fim do dia, escreva o que viveu, a gratidão e as emoções. Escreve no papel? Escanear página transcreve a foto. Dia sem diário tira XP.'],
  ['notes', 'Notas', 'Notas livres em Markdown, ligadas a metas e hábitos. [[Título]] conecta uma nota a outra, e o mapa mostra tudo. O botão de tela cheia deixa ler e escrever sem distração, e Escanear transforma a foto de uma página de caderno numa nota.'],
  ['vices', 'Autocontrole', 'Vícios: conte os dias limpo e, se recair, registre e revise em até 24h. Canalizar: bateu o impulso, respire e troque por uma ação boa, em 4 passos (o botão fica sempre à mão). Egos: seu lado forte contra o fraco, e no fim do dia você vê quem ganhou.'],
  ['challenges', 'Desafios', 'Desafios de 30 dias com regras fixas, para dar um empurrão. Na aba Quests, missões com etapas e dificuldade; sem ideia, Gerar quest sugere uma.'],
  ['workouts', 'Treinos', 'Suas fichas de treino e as sessões feitas, com carga e volume.'],
  ['finance', 'Finanças', 'Entradas, saídas, contas recorrentes e caixinhas para juntar dinheiro. Em Lançar extrato, mande o print do app do banco: a IA lança tudo.'],
  ['videos', 'Vídeos', 'Só os canais que você escolheu, sem algoritmo. Os Shorts têm tempo limite por sessão.'],
  ['profile', 'Perfil', 'Aparência, sons, fuso, acesso por API e os módulos: ligue só o que fizer sentido e o app se ajusta.', '#modulesCard'],
];
const TOUR = { on: false, i: 0, steps: [] };
const mobileNav = () => innerWidth <= 760;

function tourSteps() {
  // o conjunto que serve de base: o maior que está todo ligado; o que passar dele são os módulos a mais
  const base = Object.entries(S.modulePresets || {}).filter(([, p]) => p.on.every(modOn)).sort((a, b) => b[1].on.length - a[1].on.length)[0];
  const pName = base ? base[1].name : 'Personalizado';
  const extras = base ? (S.moduleCatalog || []).filter(m => !m.core && modOn(m.id) && !base[1].on.includes(m.id)).map(m => m.name) : [];
  const flow = TOUR_FLOW.filter(([r]) => modOn(r));
  return [
    { intro: true, title: 'Tour pelo app', text: `Modo <b>${esc(pName)}</b>${extras.length ? ` + ${esc(extras.join(', '))}` : ''}. São ${flow.length} paradas, na ordem em que o sistema funciona: do porquê (metas) ao dia a dia (rotina, checklist, diário).${mobileNav() ? "" : " Use as setas ← → do teclado, se preferir."}` },
    // o Assistente não tem tela no menu: a parada fica no Início, apontando a barra Fale com o Forja
    ...flow.map(([route, title, text, inner]) => route === 'assistant' ? { route: 'dashboard', title, text, inner: '#askf' } : { route, title, text, inner }),
    { outro: true, title: 'Pronto', text: 'Esse é o mapa do app. Para refazer o tour ou ver as dicas de uma tela, use este menu.' },
  ];
}
// onde clicar para chegar na tela: botão da barra lateral (ou da barra de baixo, no celular) ou o menu "Mais"
function navTarget(route) {
  if (route === 'channelings') return $(mobileNav() ? '.bottombar .center[data-a=channel]' : '.side .channel') || moreBtn();
  if (mobileNav()) return $(`.bottombar a[href="#/${route}"]`) || moreBtn();
  return $(`.side a.navbtn[href="#/${route}"]`) || moreBtn();
}
const moreBtn = () => $(mobileNav() ? '.bottombar [data-a=more]' : '.side [data-a=more]');

A.tour = () => { $('#more')?.remove(); closeModal?.(); TOUR.steps = tourSteps(); TOUR.i = 0; TOUR.on = true; tourShow(); };
A.tourNext = () => { if (TOUR.i >= TOUR.steps.length - 1) return A.tourEnd(); TOUR.i++; tourShow(); };
A.tourPrev = () => { if (TOUR.i > 0) { TOUR.i--; tourShow(); } };
A.tourEnd = () => { TOUR.on = false; $('#tour')?.remove(); };
document.addEventListener('keydown', e => { if (!TOUR.on) return; if (e.key === 'ArrowRight') A.tourNext(); else if (e.key === 'ArrowLeft') A.tourPrev(); else if (e.key === 'Escape') A.tourEnd(); });
addEventListener('resize', () => { if (TOUR.on) setTimeout(tourDraw, 250); });

// durante o tour, as dicas automáticas de cada tela ficam quietas
const _maybeTour9 = maybeTour;
maybeTour = function (r) { if (TOUR.on) return; return _maybeTour9(r); };

function tourShow() {
  const st = TOUR.steps[TOUR.i];
  const target = st.route || (st.outro ? null : 'dashboard');
  if (target && route() !== target) go(target);
  setTimeout(() => {
    if (st.inner) { const el = $(st.inner); if (el) el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.45 ? 'start' : 'center', behavior: 'instant' }); }
    else scrollTo(0, 0);
    tourDraw();
  }, 180);
}
function tourDraw() {
  if (!TOUR.on) return;
  const st = TOUR.steps[TOUR.i], n = TOUR.steps.length;
  let el = null, where = '';
  if (st.inner) el = $(st.inner);
  if (!el && st.route) {
    el = navTarget(st.route);
    if (el && el.matches('[data-a=more]')) where = `<div class="tiny acc mt8">${ic('dots', 12)} Fica no menu ${mobileNav() ? '<b>Mais</b>' : '<b>Mais telas</b>'}, aqui embaixo do destaque.</div>`;
    else if (el) where = `<div class="tiny muted mt8">Destacado: onde tocar para abrir esta tela.</div>`;
  }
  if (st.outro) el = moreBtn();
  if (st.inner && el) where = `<div class="tiny muted mt8">Para abrir: ${mobileNav() ? 'barra de baixo ou menu Mais' : 'ícone na barra lateral'}.</div>`;
  let o = $('#tour');
  if (!o) { o = document.createElement('div'); o.id = 'tour'; document.body.appendChild(o); }
  const r = el ? el.getBoundingClientRect() : null, pad = 6;
  const spot = r ? `<div class="tour-spot" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div>` : '<div class="tour-dim"></div>';
  o.innerHTML = `<div class="tour-block"></div>${spot}
    <div class="tour-card" role="dialog" aria-label="Tour pelo app">
      <div class="row between"><div class="eyebrow">${st.intro || st.outro ? 'Tour pelo app' : `Parada ${TOUR.i} de ${n - 2}`}</div><button class="iconbtn" data-a="tourEnd" aria-label="Sair do tour">${ic('x', 14)}</button></div>
      <h3 style="font-size:19px;margin:6px 0 6px">${esc(st.title)}</h3>
      <p class="small" style="line-height:1.55;margin:0">${st.text}</p>${where}
      <div class="tour-dots">${TOUR.steps.map((_, i) => `<i class="${i === TOUR.i ? 'on' : i < TOUR.i ? 'done' : ''}"></i>`).join('')}</div>
      <div class="row between mt12"><button class="btn sm" data-a="tourPrev" ${TOUR.i ? '' : 'disabled style="visibility:hidden"'}>Voltar</button><button class="btn sm pri" data-a="tourNext">${st.intro ? 'Começar' : TOUR.i === n - 1 ? 'Concluir' : 'Próximo'}</button></div>
    </div>`;
  placeCard($('#tour .tour-card'), r);
}
function placeCard(card, r) {
  const W = Math.min(340, innerWidth - 24); card.style.width = W + 'px';
  const H = card.offsetHeight, m = 14;
  let left, top;
  if (!r) { left = (innerWidth - W) / 2; top = (innerHeight - H) / 2; }
  else if (r.height > innerHeight * 0.45) { left = (innerWidth - W) / 2; top = innerHeight - H - (mobileNav() ? 96 : 24); } // alvo grande: cartão embaixo
  else if (r.top > innerHeight - 140) { left = Math.min(Math.max(12, r.left + r.width / 2 - W / 2), innerWidth - W - 12); top = r.top - H - m - 6; } // barra de baixo
  else if (r.right < 120) { left = r.right + m + 8; top = Math.min(Math.max(12, r.top + r.height / 2 - H / 2), innerHeight - H - 12); } // barra lateral
  else if (r.top > innerHeight - 140) { left = Math.min(Math.max(12, r.left + r.width / 2 - W / 2), innerWidth - W - 12); top = r.top - H - m - 6; } // barra de baixo
  else { left = Math.min(Math.max(12, r.left + r.width / 2 - W / 2), innerWidth - W - 12); top = r.bottom + m + 6; if (top + H > innerHeight - 12) top = Math.max(12, r.top - H - m - 6); }
  card.style.left = left + 'px'; card.style.top = top + 'px';
}
