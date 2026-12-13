/* ===================== música de fundo + Shorts (ideias do projeto foco) ===================== */

/* ---------- YouTube IFrame API (carrega uma vez) ---------- */
const YTQ = [];
function ytReady(cb) {
  if (window.YT && YT.Player) return cb();
  YTQ.push(cb);
  if (!document.querySelector('script[src*="iframe_api"]')) {
    window.onYouTubeIframeAPIReady = () => { while (YTQ.length) YTQ.shift()(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  }
}
const ytVars = extra => Object.assign({ rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3 }, location.protocol.startsWith('http') ? { origin: location.origin } : {}, extra);

/* ---------- MÚSICA ---------- */
// Player discreto no canto. Começa pausado: navegadores só liberam som depois de um clique.
const MU = { player: null, ready: false, playing: false, loadedId: null, mode: (() => { try { return localStorage.getItem('forja.music') || (innerWidth < 760 ? 'min' : 'on'); } catch { return 'min'; } })(), want: false };
const muSetMode = m => { MU.mode = m; try { localStorage.setItem('forja.music', m); } catch { } drawMusic(); };
function drawMusic() {
  const root = $('#music'); if (!root) return;
  const cfg = S && S.music;
  if (!cfg || !cfg.enabled || !S.onboarded) { root.className = 'off'; if (MU.ready && MU.playing) MU.player.pauseVideo(); return; }
  if (MU.player && MU.loadedId !== cfg.video_id && MU.ready) { MU.player.cueVideoById({ videoId: cfg.video_id }); MU.loadedId = cfg.video_id; }
  if (MU.ready) MU.player.setVolume(cfg.volume ?? 40);
  const t = cfg.title || 'Música de fundo', a = cfg.artist || '';
  root.className = MU.mode === 'min' ? 'min' : 'on';
  root.querySelector('.mu-ui').innerHTML = MU.mode === 'min'
    ? `<button class="mu-pill" data-mu="open" title="${esc(t)}">${MU.playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ic('volume', 16)}<span>${esc(t)}</span></button>`
    : `<div class="mu-card"><button class="mu-btn" data-mu="toggle" aria-label="${MU.playing ? 'Pausar' : 'Tocar'}">${ic(MU.playing ? 'pause' : 'play', 16)}</button>
        <div class="mu-txt"><b>${esc(t)}</b><span>${esc(a)}</span></div>
        <input type="range" min="0" max="100" value="${cfg.volume ?? 40}" class="mu-vol" aria-label="Volume">
        <button class="iconbtn" data-mu="edit" title="Trocar música">${ic('edit', 14)}</button>
        <button class="iconbtn" data-mu="min" title="Minimizar">${ic('chevd', 15)}</button></div>`;
  const vol = root.querySelector('.mu-vol');
  if (vol) { vol.oninput = () => { if (MU.ready) MU.player.setVolume(+vol.value); }; vol.onchange = () => api('PATCH', '/api/music', { volume: +vol.value }).then(r => { S.music = r.data; }).catch(() => {}); }
}
function ensureMusicPlayer() {
  if (MU.player || !S || !S.music || !S.music.enabled) return;
  MU.player = 'loading';
  ytReady(() => {
    MU.player = new YT.Player('muPlayer', {
      width: 200, height: 200, videoId: S.music.video_id, playerVars: ytVars({ controls: 0, disablekb: 1, fs: 0, loop: 1, playlist: S.music.video_id }),
      events: {
        onReady: () => { MU.ready = true; MU.loadedId = S.music.video_id; MU.player.setVolume(S.music.volume ?? 40); if (MU.want) MU.player.playVideo(); drawMusic(); },
        onStateChange: e => { MU.playing = e.data === 1; if (e.data === 0) MU.player.playVideo(); drawMusic(); },
        onError: () => { toast('Essa música não pode tocar fora do YouTube. Troque por outra no Perfil ou no lápis do player.', 'bad'); MU.playing = false; drawMusic(); },
      },
    });
  });
}
const muPlay = () => { MU.want = true; ensureMusicPlayer(); if (MU.ready) MU.player.playVideo(); };
const muPause = () => { MU.want = false; if (MU.ready) MU.player.pauseVideo(); };
// quando um vídeo ou Short abre, a música pausa e depois volta
const Musica = { suspend() { const was = MU.playing; if (was) MU.player.pauseVideo(); return was; }, resume(was) { if (was && MU.ready && MU.mode !== 'off') MU.player.playVideo(); } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-mu]'); if (!b) return;
  const k = b.dataset.mu;
  if (k === 'toggle') MU.playing ? muPause() : muPlay();
  if (k === 'open') { muSetMode('on'); muPlay(); }
  if (k === 'min') { muPause(); muSetMode('min'); }
  if (k === 'edit') musicForm();
});
function musicForm() {
  const c = S.music;
  const m = openModal(`${mhead('Música de fundo', 'Cole o link de qualquer vídeo do YouTube que permita tocar fora do site.')}
    <div class="field"><label>Link ou ID do vídeo</label><input class="input" name="v" value="https://www.youtube.com/watch?v=${esc(c.video_id)}" autofocus></div>
    <div class="grid g2"><div class="field"><label>Título</label><input class="input" name="t" value="${esc(c.title)}"></div><div class="field"><label>Artista</label><input class="input" name="a" value="${esc(c.artist)}"></div></div>
    <div class="row between"><div class="row">${sw(c.enabled, 'musicEnabled')} <span class="small muted">Player ligado</span></div><div class="row"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar</button></div></div>`);
  m.querySelector('#sv').onclick = () => act('PATCH', '/api/music', { video: fval(m, 'v'), title: fval(m, 't'), artist: fval(m, 'a') }, 'Música trocada').then(closeModal).catch(() => {});
}
A.musicEnabled = el => act('PATCH', '/api/music', { enabled: !S.music.enabled }).then(() => { closeModal(); if (!S.music.enabled) muPause(); });
A.musicEdit = () => musicForm();

/* ---------- SHORTS ---------- */
// Baralho finito, canais intercalados; o relógio só anda enquanto o Short toca. O saldo e o bloqueio
// ficam no servidor: valem em qualquer aparelho e não somem limpando o navegador.
const SH = { open: false, deck: [], i: 0, player: null, left: 0, pending: 0, tick: null, flushT: null, musicWas: false, session: null };
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.max(0, s) % 60)}`;
async function openShorts() {
  SH.open = true; SH.musicWas = Musica.suspend();
  const root = $('#shorts'); root.className = 'on'; document.body.style.overflow = 'hidden';
  root.innerHTML = `<div class="sh-top"><button class="iconbtn" data-sh="close" aria-label="Fechar">${ic('chevl', 20)}</button><b>Shorts</b><span class="sh-clock" id="shClock"></span></div><div class="sh-body" id="shBody"><div class="muted">Carregando…</div></div>`;
  try { SH.session = await api('GET', '/api/shorts/session'); } catch (e) { return shMsg('Não deu para abrir', esc(e.message)); }
  const s = SH.session;
  if (!s.enabled) return shMsg('Shorts desligados', 'Ligue de novo em Perfil → Shorts.');
  if (s.locked) return shMsg('Por hoje já deu.', `Os ${s.budget_minutes} min acabaram. Volta a abrir em ${s.unlock_in_minutes} min.`);
  SH.deck = s.deck || []; SH.left = s.remaining_seconds; SH.i = Math.max(0, SH.deck.findIndex(v => !v.seen));
  if (!SH.deck.length) return shMsg('Nenhum Short guardado ainda.', 'Toque em Atualizar na tela de Vídeos para buscar os Shorts dos seus canais.');
  shClock(); shShow();
}
function shMsg(t, d) { const b = $('#shBody'); if (b) b.innerHTML = `<div class="sh-msg"><div class="empty"><div class="ico">${ic('clock', 24)}</div><h3>${t}</h3><p>${d}</p><button class="btn white mt16" data-sh="close">Voltar</button></div></div>`; }
function shClock() { const c = $('#shClock'); if (c) { c.textContent = mmss(SH.left); c.classList.toggle('low', SH.left <= 30); } }
function shShow() {
  const v = SH.deck[SH.i], b = $('#shBody');
  if (!v) return shMsg('Acabou o baralho.', 'Por hoje são esses. É finito de propósito.');
  b.innerHTML = `<div class="sh-stage"><div class="sh-frame"><div id="shPlayer"></div></div><div class="sh-cap"><b>${esc(v.title)}</b><span>${esc(v.channel)} · ${SH.i + 1} de ${SH.deck.length}</span></div></div>
    <div class="sh-nav"><button class="iconbtn" data-sh="prev" ${SH.i ? '' : 'disabled'} aria-label="Anterior">${ic('chevl', 22)}</button><button class="iconbtn" data-sh="next" aria-label="Próximo">${ic('chev', 22)}</button></div>`;
  if (SH.player && SH.player.destroy) { try { SH.player.destroy(); } catch { } }
  SH.player = null;
  ytReady(() => {
    if (!SH.open || SH.deck[SH.i] !== v) return;
    SH.player = new YT.Player('shPlayer', {
      videoId: v.youtube_id, playerVars: ytVars({ autoplay: 1, fs: 0 }),
      events: {
        onReady: e => e.target.playVideo(),
        onStateChange: e => {
          if (e.data === 1) { shRun(true); if (!v.seen) { v.seen = true; api('PUT', `/api/shorts/${v.youtube_id}/seen`).catch(() => {}); } }
          else shRun(false);
          if (e.data === 0) shGo(1);
        },
      },
    });
  });
}
function shRun(on) {
  clearInterval(SH.tick); SH.tick = null;
  if (!on) { shFlush(); return; }
  SH.tick = setInterval(() => {
    SH.left = Math.max(0, SH.left - 1); SH.pending++; shClock();
    if (SH.pending >= 5) shFlush();
    if (SH.left <= 0) { clearInterval(SH.tick); SH.tick = null; try { SH.player.pauseVideo(); } catch { } shFlush().then(() => shMsg('Por hoje já deu.', `Os ${SH.session.budget_minutes} min acabaram. Volta em ${Math.round(SH.session.cooldown_hours * 60)} min.`)); }
  }, 1000);
}
async function shFlush() {
  if (!SH.pending) return;
  const s = SH.pending; SH.pending = 0;
  try { const r = await api('POST', '/api/shorts/session/consume', { seconds: s }); SH.left = Math.min(SH.left, r.data.remaining_seconds); shClock(); } catch { SH.pending += s; }
}
function shGo(d) { const j = SH.i + d; if (j < 0) return; shRun(false); SH.i = j; shShow(); }
function closeShorts() {
  shRun(false); SH.open = false;
  if (SH.player && SH.player.destroy) { try { SH.player.destroy(); } catch { } }
  SH.player = null; const root = $('#shorts'); root.className = ''; root.innerHTML = ''; document.body.style.overflow = '';
  Musica.resume(SH.musicWas);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-sh]'); if (!b) return; const k = b.dataset.sh; if (k === 'close') closeShorts(); if (k === 'next') shGo(1); if (k === 'prev') shGo(-1); });
document.addEventListener('keydown', e => { if (!SH.open) return; if (e.key === 'Escape') closeShorts(); if (e.key === 'ArrowDown' || e.key === 'ArrowRight') shGo(1); if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') shGo(-1); });
let shWheelT = 0;
document.addEventListener('wheel', e => { if (!SH.open || Math.abs(e.deltaY) < 30 || Date.now() - shWheelT < 700) return; shWheelT = Date.now(); shGo(e.deltaY > 0 ? 1 : -1); }, { passive: true });
let shTouchY = null;
document.addEventListener('touchstart', e => { if (SH.open) shTouchY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', e => { if (!SH.open || shTouchY == null) return; const dy = e.changedTouches[0].clientY - shTouchY; shTouchY = null; if (Math.abs(dy) > 60) shGo(dy < 0 ? 1 : -1); }, { passive: true });
window.addEventListener('pagehide', () => { if (SH.open) shFlush(); });
A.shorts = () => openShorts();

/* ---------- ganchos: vídeos pausam a música; aba Shorts; ajustes no perfil ---------- */
const _vidPlay = A.vidPlay;
A.vidPlay = async el => { const was = Musica.suspend(); await _vidPlay(el); const ov = $('#overlay'); if (!ov) return Musica.resume(was); new MutationObserver((_, obs) => { if (!document.body.contains(ov)) { obs.disconnect(); Musica.resume(was); } }).observe(document.body, { childList: true }); };
const _videos = ROUTES.videos;
ROUTES.videos = () => {
  const html = _videos(), cfg = S.shortsCfg || {};
  if (!cfg.enabled) return html;
  const btn = `<button class="btn sh-chip" data-a="shorts">${ic('play', 14)} Shorts · ${cfg.minutes} min</button>`;
  return html.replace('<button class="btn" data-a="vidRefresh">', btn + '<button class="btn" data-a="vidRefresh">');
};
Object.assign(TIPS.videos, TIPS.videos.concat(['Shorts é um baralho finito: o tempo só conta enquanto toca e, quando acaba, a aba bloqueia por um tempo.']));
const _perfil = ROUTES.perfil;
ROUTES.perfil = () => {
  const html = _perfil(), c = S.shortsCfg || {}, mu = S.music || {};
  const card = `<div class="card"><div class="ctitle">Shorts e música</div>
    <div class="row between"><div><div class="lbl">Aba Shorts</div><div class="small muted">Baralho finito com orçamento de tempo.</div></div>${sw(c.enabled, 'shortsToggle')}</div>
    ${c.enabled ? `<div class="grid g3 mt12"><div class="field" style="margin:0"><label>Minutos</label><input class="input" type="number" min="1" max="120" value="${c.minutes}" data-c="shMin"></div><div class="field" style="margin:0"><label>Espera (h)</label><input class="input" type="number" min="0" max="48" step="0.5" value="${c.cooldown_hours}" data-c="shWait"></div><div class="field" style="margin:0"><label>Baralho</label><input class="input" type="number" min="1" max="500" value="${c.deck_size}" data-c="shDeck"></div></div>` : ''}
    <div class="row between mt16"><div style="min-width:0"><div class="lbl">Música de fundo</div><div class="small muted">${esc(mu.title || 'Sem título')}${mu.artist ? ' · ' + esc(mu.artist) : ''}</div></div><div class="row"><button class="btn sm" data-a="musicEdit">Trocar</button>${sw(mu.enabled, 'musicToggle')}</div></div></div>`;
  return html.replace('<div class="card"><div class="ctitle">Prestígio</div>', card + '<div class="card"><div class="ctitle">Prestígio</div>');
};
A.shortsToggle = () => act('PATCH', '/api/shorts/settings', { enabled: !S.shortsCfg.enabled });
A.musicToggle = () => act('PATCH', '/api/music', { enabled: !S.music.enabled }).then(() => { if (!S.music.enabled) muPause(); });
document.addEventListener('change', e => {
  const c = e.target.dataset.c, v = Number(e.target.value);
  if (c === 'shMin') act('PATCH', '/api/shorts/settings', { minutes: v }, 'Orçamento atualizado');
  if (c === 'shWait') act('PATCH', '/api/shorts/settings', { cooldown_hours: v }, 'Espera atualizada');
  if (c === 'shDeck') act('PATCH', '/api/shorts/settings', { deck_size: v }, 'Baralho atualizado');
});
// redesenha o player sempre que o estado muda
const _render = render;
render = function () { _render(); drawMusic(); if (S && S.music && S.music.enabled && S.onboarded) ensureMusicPlayer(); };
