// Companion do Sigo (companion.html): só login, chat e voz, em cima da mesma API do app.
// Página própria, sem o código do app principal. A conta é a mesma (o token fica em forja.token, compartilhado).
// Voz: o reconhecimento e a fala do próprio navegador (nada para baixar). No modo voz a conversa segue sozinha:
// ouve, manda, fala a resposta e volta a ouvir, até tocar em parar.
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const ROOT = location.pathname.replace(/\/[^/]*$/, ''); // '' ou '/prod'
  const K = { token: 'forja.token', lang: 'forja.lang', conv: 'sigo.cp.conv' };
  const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { } } };

  /* ---------- idioma (o mesmo do app: forja.lang, ou o do aparelho) ---------- */
  const LANG = store.get(K.lang) || (/^pt/i.test(navigator.language || '') ? 'pt' : 'en');
  const EN = LANG === 'en', LOCALE = EN ? 'en-US' : 'pt-BR';
  document.documentElement.lang = LOCALE;
  const T = EN ? {
    sub: 'Talk to your system.', email: 'Email', pass: 'Password', go: 'Sign in', create: 'Create account', other: 'Português',
    ph: 'Talk to Sigo…', hi: n => `Hi${n ? ', ' + n : ''}.`, ask: 'What do you want to know today?', fresh: 'New chat', out: 'Sign out',
    listen: 'Listening…', prep: 'Getting the voice ready…', think: 'Thinking…', speak: 'Speaking…', tool: 'Checking your data…', mic: 'Talk', stop: 'Stop', send: 'Send',
    net: 'No connection to the server.', bad: 'Wrong email or password.', verify: 'Confirm your email before signing in (check your inbox).',
    many: 'Too many attempts. Try again in a few minutes.', nosr: "This browser can't recognize speech. Use Chrome, Edge or Safari.", deny: 'Allow the microphone to talk.',
    off: 'The assistant is turned off. Turn it on in the app: Profile → Modules.',
  } : {
    sub: 'Converse com o seu sistema.', email: 'E-mail', pass: 'Senha', go: 'Entrar', create: 'Criar conta', other: 'English',
    ph: 'Fale com o Sigo…', hi: n => `Oi${n ? ', ' + n : ''}.`, ask: 'O que você quer saber hoje?', fresh: 'Nova conversa', out: 'Sair',
    listen: 'Ouvindo…', prep: 'Preparando a voz…', think: 'Pensando…', speak: 'Falando…', tool: 'Consultando seus dados…', mic: 'Falar', stop: 'Parar', send: 'Enviar',
    net: 'Sem conexão com o servidor.', bad: 'E-mail ou senha incorretos.', verify: 'Confirme seu e-mail antes de entrar (veja a caixa de entrada).',
    many: 'Muitas tentativas. Tente de novo em alguns minutos.', nosr: 'Este navegador não reconhece fala. Use o Chrome, o Edge ou o Safari.', deny: 'Libere o microfone para falar.',
    off: 'O assistente está desligado. Ligue no app: Perfil → Módulos.',
  };

  /* ---------- ícones ---------- */
  const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 2.2),
    stop: svg('<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    out: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
  };
  // o símbolo do Sigo (o mesmo traço de core.js, P.sigo), no degradê laranja da marca
  const MARK = `<svg class="mark" viewBox="0 0 24 24" fill="none" stroke="url(#sg)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="sg" gradientUnits="userSpaceOnUse" x1="6" y1="19" x2="17" y2="5"><stop offset="0" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ffb26b"/></linearGradient></defs><path d="M7.0 18.48H14.03A2.97 2.97 0 0 0 14.03 12.54H10.24A2.97 2.97 0 0 1 10.24 6.6H16.45M14.84 4.57L17.0 6.6L14.84 8.62M5.9 18.48a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0"/></svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- API ---------- */
  let TOKEN = store.get(K.token), USER = null, CONV = store.get(K.conv);
  const headers = () => ({ 'content-type': 'application/json', 'x-lang': LANG, ...(TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) });
  async function api(method, path, body) {
    let r;
    try { r = await fetch(ROOT + path, { method, headers: headers(), body: body == null ? undefined : JSON.stringify(body) }); }
    catch { throw Object.assign(new Error(T.net), { code: 'network' }); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && TOKEN && !path.startsWith('/api/auth/login')) { signOut(true); throw Object.assign(new Error(''), { code: 'unauthorized' }); }
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || `Erro ${r.status}`), { code: j.error && j.error.code });
    return j;
  }
  // resposta em stream (NDJSON): start, tool, ping, done ou error
  async function ask(content, voice, onTool) {
    let r;
    try { r = await fetch(ROOT + '/api/assistant/messages', { method: 'POST', headers: headers(), body: JSON.stringify({ content, voice, stream: true, ...(CONV ? { conversation_id: CONV } : {}) }) }); }
    catch { throw new Error(T.net); }
    if (r.status === 401) { signOut(true); throw new Error(''); }
    if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error((j.error && j.error.message) || `Erro ${r.status}`), { code: j.error && j.error.code }); }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', done = null;
    for (;;) {
      const { value, done: end } = await rd.read(); if (end) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
        let ev; try { ev = JSON.parse(line); } catch { continue; }
        if (ev.type === 'tool') onTool && onTool(ev.name);
        else if (ev.type === 'done') done = ev.data;
        else if (ev.type === 'error') throw Object.assign(new Error(ev.error && ev.error.message || 'Erro'), { code: ev.error && ev.error.code });
      }
    }
    if (!done) throw new Error(T.net);
    if (done.conversation_id && done.conversation_id !== CONV) { CONV = done.conversation_id; store.set(K.conv, CONV); }
    return done.reply;
  }

  /* ---------- Markdown curto: negrito, itálico, código, links e listas (o texto vem escapado) ---------- */
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
        const href = /^#\//.test(u) ? './' + u : /^https?:\/\//.test(u) ? u : null; // #/metas abre a tela no app principal
        return href ? `<a href="${href}"${href[0] === 'h' ? ' target="_blank" rel="noopener"' : ''}>${t}</a>` : t;
      });
  }
  function md(text) {
    const out = []; let list = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const raw of String(text || '').split('\n')) {
      const l = raw.trimEnd(), ul = /^\s*[-*•]\s+(.*)/.exec(l), ol = /^\s*\d+[.)]\s+(.*)/.exec(l);
      if (ul || ol) { const k = ul ? 'ul' : 'ol'; if (list !== k) { close(); out.push(`<${k}>`); list = k; } out.push(`<li>${inline((ul || ol)[1])}</li>`); continue; }
      close();
      if (!l.trim()) continue;
      out.push(`<p>${inline(l.replace(/^#{1,6}\s+(.*)$/, '**$1**').replace(/^>\s?/, ''))}</p>`);
    }
    close(); return out.join('');
  }

  /* ---------- telas ---------- */
  const app = $('#cp');
  function loginView(err = '') {
    stopVoice();
    app.innerHTML = `<main class="login">
      <div>${MARK}<h1>Sigo</h1><p>${T.sub}</p></div>
      <form id="lf" novalidate>
        <input name="email" type="email" autocomplete="username" placeholder="${T.email}" required autofocus>
        <input name="password" type="password" autocomplete="current-password" placeholder="${T.pass}" required>
        <div class="err" role="alert">${esc(err)}</div>
        <button class="go" type="submit">${T.go}</button>
      </form>
      <div class="foot"><a href="./">${T.create}</a><button type="button" id="lang" translate="no">${T.other}</button></div>
    </main>`;
    $('#lang').onclick = () => { store.set(K.lang, EN ? 'pt' : 'en'); location.reload(); };
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('.go'), email = f.email.value.trim(), password = f.password.value;
      if (!email || !password) return;
      btn.disabled = true;
      try {
        const r = await api('POST', '/api/auth/login', { email, password });
        TOKEN = r.token; USER = r.user; store.set(K.token, TOKEN); chatView();
      } catch (er) {
        btn.disabled = false;
        f.querySelector('.err').textContent = er.code === 'invalid_credentials' ? T.bad : er.code === 'email_not_verified' ? T.verify : er.code === 'too_many_requests' ? T.many : er.message;
      }
    };
  }

  const firstName = () => String((USER && USER.name) || '').trim().split(/\s+/)[0];
  function chatView() {
    app.innerHTML = `<header>${MARK}<b>Sigo</b>
      <button class="ib" id="fresh" title="${T.fresh}" aria-label="${T.fresh}">${I.plus}</button>
      <button class="ib" id="out" title="${T.out}" aria-label="${T.out}">${I.out}</button></header>
      <div id="log" aria-live="polite"></div>
      <footer><div class="status" id="st"></div><div id="bar"></div></footer>`;
    $('#fresh').onclick = () => { stopVoice(); CONV = ''; store.set(K.conv, ''); hello(); };
    $('#out').onclick = () => signOut();
    composer();
    hello();
    if (CONV) api('GET', `/api/assistant/conversations/${encodeURIComponent(CONV)}`).then(c => {
      const ms = (c.messages || []).filter(m => m.role === 'user' || m.role === 'assistant');
      if (!ms.length) return; $('#log').innerHTML = ''; ms.slice(-40).forEach(m => add(m.role === 'user' ? 'me' : 'ai', m.content, true)); bottom();
    }).catch(() => { CONV = ''; store.set(K.conv, ''); });
    if (/voz=1/.test(location.hash)) setTimeout(startVoice, 300);
  }
  function hello() { $('#log').innerHTML = `<div class="hello"><h2>${esc(T.hi(firstName()))}</h2><p>${T.ask}</p></div>`; }
  const bottom = () => { const l = $('#log'); if (l) l.scrollTop = l.scrollHeight; };
  function add(who, text, quiet) {
    const log = $('#log'); log.querySelector('.hello')?.remove();
    const el = document.createElement('div'); el.className = 'm ' + who;
    if (who === 'ai') el.innerHTML = md(text); else el.textContent = text;
    log.appendChild(el); if (!quiet) bottom(); return el;
  }
  const status = s => { const el = $('#st'); if (el) el.textContent = s || ''; };

  function composer() {
    if (VOICE.on) return voiceBar();
    $('#bar').innerHTML = `<form class="box" id="cf"><textarea id="q" rows="1" placeholder="${T.ph}" aria-label="${T.ph}" enterkeyhint="send"></textarea><button class="act" id="act" type="button"></button></form>`;
    const q = $('#q'), act = $('#act');
    const sync = () => {
      q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 160) + 'px';
      const has = !!q.value.trim();
      act.className = 'act ' + (has ? 'send' : 'mic'); act.innerHTML = has ? I.send : I.mic;
      act.title = has ? T.send : T.mic; act.setAttribute('aria-label', act.title);
    };
    q.oninput = sync; sync();
    q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } };
    act.onclick = () => (q.value.trim() ? submit() : startVoice());
    $('#cf').onsubmit = e => { e.preventDefault(); submit(); };
    function submit() { const t = q.value.trim(); if (!t || BUSY) return; q.value = ''; sync(); send(t, false); }
    if (matchMedia('(pointer:fine)').matches) q.focus();
  }

  /* ---------- conversa ---------- */
  let BUSY = false;
  async function send(text, voice) {
    BUSY = true; add('me', text);
    const wait = add('ai', ''); wait.innerHTML = '<div class="typing"><i></i><i></i><i></i></div>';
    if (voice) phase('think'); else status('');
    let reply = null;
    try {
      reply = await ask(text, voice, () => voice ? phase('think', T.tool) : status(T.tool));
      wait.innerHTML = md(reply.content);
    } catch (e) {
      if (!e.message) { wait.remove(); BUSY = false; return; }
      if (voice && VOICE.on) phase('listen');
      wait.className = 'm err'; wait.textContent = e.code === 'module_off' ? T.off : e.message;
    }
    BUSY = false; status(''); bottom();
    if (voice && VOICE.on) { if (reply) speak(reply.content, reply.speech); else spoke(); }
  }

  /* ---------- voz ----------
     Ouvir: o mesmo motor do modo voz do app (worker voz-ouvido.js: detecção de fala Silero + Whisper), que escuta sem
     parar enquanto o modo voz está ligado; cada fala vira uma mensagem. Na primeira vez o Whisper baixa (uma vez só) e,
     enquanto isso, quem ouve é o reconhecimento do navegador.
     Falar: Kokoro (worker voz-fala.js). Em inglês, voz masculina americana (Michael); em português, a Dora. Até o
     modelo baixar, a voz do navegador.
     Interromper: falou por cima, ele para. Enquanto ele fala, o detector fica rígido (só voz clara e contínua) e, no
     Chrome, a voz sai por uma conexão WebRTC local, que o cancelamento de eco do microfone enxerga (o mesmo do app). */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const VOICE = { on: false, phase: '', rec: null, idle: null, lock: null, last: '' };
  const IDLE_MS = 3 * 60e3; // 3 min sem ninguém falar: desliga o modo voz (bateria)
  const KV = EN ? 'am_michael' : 'pf_dora';
  const VCFG = (() => { try { return JSON.parse(store.get('forja.voz') || '{}'); } catch { return {}; } })(); // o que a pessoa escolheu no app
  const mobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const device = () => (VCFG.device && VCFG.device !== 'auto') ? VCFG.device : mobile() ? 'wasm' : 'auto';

  let TTS = null; // voz do navegador (reserva)
  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices(), re = EN ? /^en[-_]US/i : /^pt[-_]BR/i, base = EN ? /^en/i : /^pt/i;
    return vs.find(v => re.test(v.lang) && /natural|neural|premium|enhanced|google|samantha|luciana|felipe|aria|jenny/i.test(v.name)) || vs.find(v => re.test(v.lang)) || vs.find(v => base.test(v.lang)) || null;
  }
  if ('speechSynthesis' in window) { TTS = pickVoice(); speechSynthesis.onvoiceschanged = () => { TTS = pickVoice(); }; }

  function voiceBar() {
    $('#bar').innerHTML = `<div class="voice" id="vb" data-s="listen"><div class="orb" aria-hidden="true"></div><button class="stop" id="vs" title="${T.stop}" aria-label="${T.stop}">${I.stop}</button></div>`;
    $('#vs').onclick = () => { stopVoice(); composer(); };
  }
  function phase(s, label) {
    VOICE.phase = s;
    const vb = $('#vb'); if (vb) vb.dataset.s = s;
    status(label || T[s] || '');
    if (EAR.w) EAR.w.postMessage({ type: 'strict', on: s === 'speak' });
    clearTimeout(VOICE.idle);
    if (s === 'listen') VOICE.idle = setTimeout(() => { stopVoice(); composer(); }, IDLE_MS);
  }

  /* ---------- áudio: um AudioContext, criado dentro do toque (iPhone) ---------- */
  const AU = { ctx: null, voice: null, out: null, mic: null, loop: null, worklet: false };
  async function audio() {
    if (AU.ctx) { if (AU.ctx.state === 'suspended') await AU.ctx.resume().catch(() => { }); return AU; }
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    AU.voice = AU.ctx.createGain(); AU.out = AU.ctx.destination; AU.voice.connect(AU.out);
    echoSafeOut().then(out => { if (out !== AU.out) { AU.voice.disconnect(); AU.out = out; AU.voice.connect(out); } });
    return AU;
  }
  async function echoSafeOut() {
    const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands || []).some(b => /Chromium/i.test(b.brand));
    if (!chromium || !window.RTCPeerConnection) return AU.ctx.destination;
    try {
      const dest = AU.ctx.createMediaStreamDestination(), a = new RTCPeerConnection(), b = new RTCPeerConnection(), el = new Audio(); el.autoplay = true;
      a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => { });
      b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => { });
      let played = null; b.ontrack = e => { el.srcObject = e.streams[0]; played = el.play().then(() => true, () => false); };
      dest.stream.getTracks().forEach(t => a.addTrack(t, dest.stream));
      const offer = await a.createOffer(); await a.setLocalDescription(offer); await b.setRemoteDescription(offer);
      const ans = await b.createAnswer(); const pt = (ans.sdp.match(/a=rtpmap:(\d+) opus\/48000/i) || [])[1];
      if (pt) ans.sdp = ans.sdp.replace(new RegExp(`(a=fmtp:${pt} [^\\r\\n]*)`), '$1;maxaveragebitrate=128000;usedtx=0');
      await b.setLocalDescription(ans); await a.setRemoteDescription(ans);
      const up = await new Promise(res => { const t = setTimeout(() => res(false), 4000), chk = () => { const s = a.iceConnectionState; if (s === 'connected' || s === 'completed') { clearTimeout(t); res(true); } else if (s === 'failed' || s === 'closed') { clearTimeout(t); res(false); } }; a.oniceconnectionstatechange = chk; chk(); });
      if (!up || (played && !(await played))) { a.close(); b.close(); return AU.ctx.destination; }
      a.oniceconnectionstatechange = () => { if (/failed|disconnected|closed/.test(a.iceConnectionState) && AU.out !== AU.ctx.destination) { try { AU.voice.disconnect(); } catch { } AU.out = AU.ctx.destination; AU.voice.connect(AU.out); } };
      AU.loop = { a, b, el };
      return dest;
    } catch { return AU.ctx.destination; }
  }
  const WORKLET = `class SigoMic extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.acc = 0; this.sum = 0; this.cnt = 0; this.buf = new Float32Array(512); this.n = 0; this.out = null;
    this.port.onmessage = e => { if (e.data && e.data.port) this.out = e.data.port; }; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]; if (!ch || !this.out) return true;
    for (let i = 0; i < ch.length; i++) { this.sum += ch[i]; this.cnt++; this.acc += 1;
      if (this.acc >= this.ratio) { this.acc -= this.ratio; this.buf[this.n++] = this.sum / this.cnt; this.sum = 0; this.cnt = 0;
        if (this.n === 512) { this.out.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(512); this.n = 0; } } }
    return true; } }
registerProcessor('sigo-mic', SigoMic);`;
  async function micOn() {
    await audio(); if (AU.mic) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (!AU.worklet) { await AU.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))); AU.worklet = true; }
    const src = AU.ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(AU.ctx, 'sigo-mic', { numberOfOutputs: 1 }), mute = AU.ctx.createGain();
    mute.gain.value = 0; src.connect(node); node.connect(mute).connect(AU.ctx.destination);
    AU.mic = { stream, src, node, mute };
    const ch = new MessageChannel(); node.port.postMessage({ port: ch.port1 }, [ch.port1]); EAR.w.postMessage({ type: 'mic', port: ch.port2 }, [ch.port2]);
  }
  function micOff() {
    const m = AU.mic; if (!m) return;
    m.stream.getTracks().forEach(t => t.stop()); try { m.src.disconnect(); m.node.disconnect(); m.mute.disconnect(); } catch { }
    AU.mic = null;
  }

  /* ---------- ouvido: detecção de fala + Whisper ---------- */
  const EAR = { w: null, state: 'off', pct: 0 };
  function ear() {
    if (EAR.w || EAR.state === 'error') return EAR.w;
    try { EAR.w = new Worker(ROOT + '/voz-ouvido.js', { type: 'module' }); } catch { EAR.state = 'error'; return null; }
    EAR.state = 'loading';
    EAR.w.onmessage = e => earMsg(e.data);
    EAR.w.onerror = () => { EAR.state = 'error'; };
    EAR.w.postMessage({ type: 'init', stt: VCFG.stt || 'base', device: device(), lang: EN ? 'en' : 'pt' });
    return EAR.w;
  }
  function earMsg(m) {
    if (m.type === 'ready') { EAR.state = 'ready'; if (VOICE.on) useEar(); }
    else if (m.type === 'error' && m.where === 'load') { EAR.state = 'error'; }
    else if (m.type === 'level') { const o = $('#vb .orb'); if (o && VOICE.phase === 'listen') o.style.transform = `scale(${(0.92 + Math.min(1, m.v) * 0.18).toFixed(3)})`; }
    if (!VOICE.on || !AU.mic) return;
    if (m.type === 'start' && VOICE.phase === 'speak') { hush(); phase('listen'); } // falou por cima: ele para e escuta
    else if (m.type === 'start' && VOICE.phase === 'listen') phase('listen'); // alguém falando: zera o contador de inatividade
    else if (m.type === 'text' && m.text && VOICE.phase === 'listen') send(m.text, true);
  }
  // o Whisper ficou pronto: troca o reconhecimento do navegador pelo microfone contínuo
  async function useEar() {
    if (!VOICE.on || AU.mic) return;
    try { VOICE.rec && VOICE.rec.abort(); } catch { } VOICE.rec = null;
    try { await micOn(); EAR.w.postMessage({ type: 'listen', on: true }); if (VOICE.phase !== 'speak' && VOICE.phase !== 'think') phase('listen'); }
    catch (e) { micOff(); if (/NotAllowed|Permission/i.test(e && e.name || '')) { stopVoice(); composer(); status(T.deny); } else srListen(); }
  }

  /* ---------- reserva: reconhecimento do navegador, enquanto o Whisper baixa ---------- */
  function srListen() {
    if (!VOICE.on || AU.mic || VOICE.phase === 'think' || VOICE.phase === 'speak') return;
    if (!SR) { status(EAR.state === 'loading' ? T.prep : T.nosr); return; }
    phase('listen');
    const rec = VOICE.rec = new SR();
    rec.lang = LOCALE; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let text = '', err = '';
    rec.onresult = e => { text = Array.from(e.results).map(r => r[0].transcript).join(' ').trim(); if (text) status(text); };
    rec.onerror = e => { err = e.error; };
    rec.onend = () => {
      if (VOICE.rec !== rec || !VOICE.on) return;
      VOICE.rec = null;
      if (err === 'not-allowed' || err === 'service-not-allowed') { stopVoice(); composer(); status(T.deny); return; }
      if (text) send(text, true); else setTimeout(srListen, 150); // silêncio: continua ouvindo (o modo voz só sai no parar)
    };
    try { rec.start(); } catch { setTimeout(srListen, 300); }
  }

  /* ---------- boca: Kokoro ---------- */
  const KO = { w: null, state: 'off', job: null, srcs: [], id: 0 };
  function kokoro() {
    if (KO.w || KO.state === 'error') return KO.w;
    try { KO.w = new Worker(ROOT + '/voz-fala.js', { type: 'module' }); } catch { KO.state = 'error'; return null; }
    KO.state = 'loading';
    KO.w.onmessage = e => koMsg(e.data);
    KO.w.onerror = () => { KO.state = 'error'; };
    KO.w.postMessage({ type: 'init', device: device(), voice: KV });
    return KO.w;
  }
  function koMsg(m) {
    if (m.type === 'ready') KO.state = 'ready';
    else if (m.type === 'error') KO.state = 'error';
    const j = KO.job; if (!j || m.id !== j.id) return;
    if (m.type === 'audio') { j.got[m.i] = m; koPump(j); }
    else if (m.type === 'sayError') { j.got[m.i] = { skip: true }; koPump(j); }
  }
  // as frases tocam em ordem, emendadas, conforme o worker devolve
  function koPump(j) {
    clearTimeout(j.watch);
    while (j.got[j.next]) {
      const a = j.got[j.next]; j.next++;
      if (a.skip) continue;
      const buf = AU.ctx.createBuffer(1, a.audio.length, a.sr); buf.copyToChannel(a.audio, 0);
      const src = AU.ctx.createBufferSource(); src.buffer = buf; src.connect(AU.voice);
      const at = Math.max(AU.ctx.currentTime + 0.03, j.t); src.start(at); j.t = at + buf.duration;
      KO.srcs.push(src); j.last = src; j.played = true;
    }
    if (j.next >= j.n) {
      if (!j.played) { KO.job = null; return browserSpeak(j.text); }
      j.last.onended = () => { if (KO.job === j) { KO.job = null; KO.srcs = []; spoke(); } };
    } else j.watch = setTimeout(() => { if (KO.job === j) { hush(); browserSpeak(j.text); } }, 25000); // travou: a voz do navegador assume
  }
  // para de falar agora (parar, ou a pessoa falou por cima)
  function hush() {
    const j = KO.job; KO.job = null;
    if (j) { clearTimeout(j.watch); try { KO.w.postMessage({ type: 'cancel', id: j.id }); } catch { } }
    KO.srcs.forEach(s => { try { s.onended = null; s.stop(); } catch { } }); KO.srcs = [];
    try { 'speechSynthesis' in window && speechSynthesis.cancel(); } catch { }
  }
  function spoke() { if (!VOICE.on) return; phase('listen'); if (!AU.mic) srListen(); }

  const plain = s => String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#>]+/g, '')
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, '').replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '').replace(/\n+/g, '. ').replace(/\s+/g, ' ').trim();
  async function speak(text, speech) {
    if (!VOICE.on) return;
    phase('speak');
    if (KO.state === 'ready' && AU.ctx) {
      let items = Array.isArray(speech) && speech.length && speech.every(x => x.ps) ? speech : null;
      if (!items) try { items = (await api('POST', '/api/voice/phonemize', { text })).sentences; } catch { }
      items = (items || []).filter(x => x.ps);
      if (items.length && VOICE.on && VOICE.phase === 'speak') {
        await audio();
        const j = KO.job = { id: ++KO.id, n: items.length, next: 0, got: {}, t: 0, last: null, played: false, text, watch: null };
        items.forEach((x, i) => KO.w.postMessage({ type: 'say', id: j.id, i, ps: x.ps, voice: KV, speed: VCFG.speed || 1.05 }));
        j.watch = setTimeout(() => { if (KO.job === j && !j.played) { hush(); browserSpeak(text); } }, 25000);
        return;
      }
    }
    browserSpeak(text);
  }
  function browserSpeak(text) {
    if (!VOICE.on || VOICE.phase !== 'speak') return;
    if (!('speechSynthesis' in window)) return spoke();
    const u = new SpeechSynthesisUtterance(plain(text));
    u.lang = LOCALE; if (TTS) u.voice = TTS; u.rate = 1.05;
    u.onend = u.onerror = () => { if (VOICE.phase === 'speak') spoke(); };
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  /* ---------- ligar e desligar ---------- */
  async function wakeLock() { try { if ('wakeLock' in navigator && VOICE.on && !VOICE.lock) { VOICE.lock = await navigator.wakeLock.request('screen'); VOICE.lock.addEventListener('release', () => { VOICE.lock = null; }); } } catch { } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wakeLock(); if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => { }); } });
  function startVoice() {
    if (BUSY) return;
    if (!SR && !window.AudioWorkletNode) { status(T.nosr); return; }
    VOICE.on = true;
    // dentro do toque: o áudio e uma fala vazia destravam o som no iPhone
    audio();
    try { if ('speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance('')); } } catch { }
    voiceBar(); phase('listen'); wakeLock();
    ear(); kokoro();
    if (EAR.state === 'ready') useEar(); else srListen();
  }
  function stopVoice() {
    VOICE.on = false; VOICE.phase = '';
    clearTimeout(VOICE.idle);
    try { VOICE.rec && VOICE.rec.abort(); } catch { } VOICE.rec = null;
    hush();
    if (EAR.w) EAR.w.postMessage({ type: 'listen', on: false });
    micOff();
    try { VOICE.lock && VOICE.lock.release(); } catch { } VOICE.lock = null;
    status('');
  }

  /* ---------- sessão ---------- */
  function signOut(expired) {
    stopVoice();
    if (!expired && TOKEN) fetch(ROOT + '/api/auth/logout', { method: 'POST', headers: headers() }).catch(() => { });
    TOKEN = ''; USER = null; CONV = ''; store.set(K.token, ''); store.set(K.conv, '');
    loginView();
  }
  async function boot() {
    if (!TOKEN) return loginView();
    chatView(); // abre já; o nome chega logo depois
    try { USER = (await api('GET', '/api/auth/me')).user; const h = $('.hello h2'); if (h) h.textContent = T.hi(firstName()); } catch { }
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  boot();
})();
