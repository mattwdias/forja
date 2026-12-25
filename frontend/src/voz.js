/* ===================== VOZ: ouvir e falar no próprio aparelho ===================== */
// Ouvir: Silero VAD (detecta quando você fala) + Whisper (transcreve), no worker /voz-ouvido.js.
// Falar: Kokoro 82M em pt-BR no worker /voz-fala.js; os fonemas vêm prontos do servidor.
// Tudo roda no navegador (WebGPU, ou WebAssembly no processador): a sua IA só recebe e devolve texto.
// Modo voz como no ChatGPT: escuta o tempo todo, para de falar quando você fala e, com a palavra de
// ativação ligada, só presta atenção depois de ouvir "Sigo" (e fica acordado alguns segundos depois de cada resposta).
P.sliders = 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6';

const VZ_KEY = 'forja.voz';
const VZ_DEF = { engine: 'local', voice: 'pf_dora', speed: 1.05, wake: true, stt: 'base', device: 'auto' };
let VZC = { ...VZ_DEF }; try { Object.assign(VZC, JSON.parse(localStorage.getItem(VZ_KEY) || '{}')); } catch { }
const vzSave = () => { try { localStorage.setItem(VZ_KEY, JSON.stringify(VZC)); } catch { } };
const VZ_VOICES = EN ? [['am_michael', 'Michael'], ['af_heart', 'Heart'], ['af_bella', 'Bella']] : [['pf_dora', 'Dora'], ['pm_alex', 'Alex'], ['pm_santa', 'Santa']];
// a voz guardada tem de ser da língua do app (quem troca de idioma não fica com a voz do outro)
if (!VZ_VOICES.some(v => v[0] === VZC.voice)) VZC.voice = VZ_VOICES[0][0];
const VZ_LANG = EN ? 'en-US' : 'pt-BR';
const VZ_STT = [['tiny', 'Ultra leve'], ['base', 'Rápido'], ['small', 'Preciso']];
const VZ_FOLLOW_MS = 12000; // acordado depois de responder: dá para continuar sem repetir "Sigo"

const VOICE = { on: false, state: 'idle', heard: '', reply: '', muted: false, misses: 0, rec: null, cfg: false, lv: 0 };
const VZ = { ear: null, earState: 'off', earDev: '', earErr: '', mouth: null, mouthState: 'off', mouthDev: '', prog: {}, au: null, say: { id: 0, srcs: [], next: 0, pending: null }, ps: new Map(), turn: 0, followT: 0, dict: null, uiT: 0 };

const vzMobile = () => navigator.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const vzCan = () => isSecureContext && typeof WebAssembly === 'object' && 'AudioWorkletNode' in window && !!navigator.mediaDevices?.getUserMedia && typeof Worker !== 'undefined';
const vzLocal = () => VZC.engine === 'local' && vzCan();
function canDictate() { return (vzLocal() && VZ.earState === 'ready') || canListen(); }

/* ---------- workers ---------- */
function vzEar() {
  if (VZ.ear) return VZ.ear;
  const w = VZ.ear = new Worker(BASE + '/voz-ouvido.js', { type: 'module' });
  VZ.earState = 'loading'; VZ.earErr = '';
  w.onmessage = e => vzEarMsg(e.data);
  w.onerror = e => { VZ.earState = 'error'; VZ.earErr = e.message || 'o worker não abriu'; vzEarFail(); };
  w.postMessage({ type: 'init', stt: VZC.stt, device: VZC.device, lang: EN ? 'en' : 'pt' });
  return w;
}
function vzMouth() {
  if (VZ.mouth) return VZ.mouth;
  const w = VZ.mouth = new Worker(BASE + '/voz-fala.js', { type: 'module' });
  VZ.mouthState = 'loading';
  w.onmessage = e => vzMouthMsg(e.data);
  w.onerror = () => { VZ.mouthState = 'error'; vzUI(); };
  // no celular a voz roda no processador (92 MB); no computador, na placa de vídeo se houver
  w.postMessage({ type: 'init', device: VZC.device === 'auto' && vzMobile() ? 'wasm' : VZC.device, voice: VZC.voice });
  return w;
}
function vzRestart(which) {
  if (which !== 'mouth' && VZ.ear) { VZ.ear.terminate(); VZ.ear = null; VZ.earState = 'off'; Object.keys(VZ.prog).filter(k => !k.startsWith('tts')).forEach(k => delete VZ.prog[k]); }
  if (which !== 'ear' && VZ.mouth) { vzStopSpeaking(); VZ.mouth.terminate(); VZ.mouth = null; VZ.mouthState = 'off'; Object.keys(VZ.prog).filter(k => k.startsWith('tts')).forEach(k => delete VZ.prog[k]); }
  if (!VOICE.on) return;
  if (which !== 'mouth') { VOICE.state = 'loading'; vzEar(); if (VZ.au) vzMicLink(); }
  if (which !== 'ear') vzMouth();
  vzUI();
}
function vzProgress(m) { VZ.prog[m.who + ':' + m.file] = { loaded: m.loaded, total: m.total }; vzUISoon(); }
function vzPct() { let l = 0, t = 0; for (const p of Object.values(VZ.prog)) if (p.total) { l += Math.min(p.loaded, p.total); t += p.total; } return { pct: t ? Math.floor(l / t * 100) : 0, mb: Math.round(l / 1048576), total: Math.round(t / 1048576) }; }

function vzEarMsg(m) {
  if (m.type === 'progress') return vzProgress(m);
  if (m.type === 'warn') return console.warn('voz:', m.message);
  if (m.type === 'ready') { VZ.earState = 'ready'; VZ.earDev = m.device; if (VOICE.on && VOICE.state === 'loading') vzEnter(); else vzUI(); return; }
  if (m.type === 'error') { if (m.where === 'load') { VZ.earState = 'error'; VZ.earErr = m.message; vzEarFail(); } else console.warn('voz:', m.where, m.message); return; }
  if (m.type === 'level') { VOICE.lv = m.v; const o = $('#asVoice .av-orb'); if (o) o.style.setProperty('--lv', VOICE.state === 'hearing' || VOICE.state === 'listening' ? m.v.toFixed(2) : 0); return; }
  if (m.type === 'start') return vzOnStart();
  if (m.type === 'misfire') return vzOnMisfire();
  if (m.type === 'text') return vzOnText(m.text);
}
function vzEarFail() {
  console.warn('voz: ouvido local falhou:', VZ.earErr);
  if (VOICE.on) { toast(`Reconhecimento no aparelho falhou${VZ.earErr ? ': ' + esc(VZ.earErr) : ''}. ${canListen() ? 'Usando o do navegador.' : ''}`, 'bad'); vzMicOff(); if (canListen()) vzBrowserStart(); else A.asVoiceStop(); }
}
function vzMouthMsg(m) {
  if (m.type === 'progress') return vzProgress(m);
  if (m.type === 'warn') return console.warn('voz:', m.message);
  if (m.type === 'ready') { VZ.mouthState = 'ready'; VZ.mouthDev = m.device; vzUI(); return; }
  if (m.type === 'device') { VZ.mouthDev = m.device; vzUI(); return; }
  if (m.type === 'error') { VZ.mouthState = 'error'; console.warn('voz: fala local falhou:', m.message); vzUI(); return; }
  const p = VZ.say.pending; if (!p || p.id !== m.id) return;
  if (m.type === 'sayError') console.warn('voz: frase não saiu:', m.message);
  if (m.type === 'audio') {
    const ctx = VZ.au && VZ.au.ctx; if (!ctx) return;
    p.got++; clearTimeout(p.watch);
    const buf = ctx.createBuffer(1, m.audio.length, m.sr); buf.copyToChannel(m.audio, 0);
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(VZ.au.voice);
    const t = Math.max(ctx.currentTime + 0.03, VZ.say.next); s.start(t); VZ.say.next = t + buf.duration;
    VZ.say.srcs.push(s);
    if (m.i === p.n - 1) s.onended = () => vzSayDone(p, true);
  } else if (m.type === 'sayError' && m.i === p.n - 1) {
    if (!p.got) return vzSayFallback(p); // nenhuma frase saiu: fala com a voz do navegador
    const ctx = VZ.au && VZ.au.ctx; setTimeout(() => vzSayDone(p, true), ctx ? Math.max(0, (VZ.say.next - ctx.currentTime) * 1000) : 0);
  }
}

/* ---------- áudio: microfone → ouvido, voz → alto-falante (com cancelamento de eco) ---------- */
// A AudioWorklet reduz o microfone para 16 kHz e manda quadros de 512 amostras direto para o worker.
const VZ_WORKLET = `class ForjaMic extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.acc = 0; this.sum = 0; this.cnt = 0; this.buf = new Float32Array(512); this.n = 0; this.out = null;
    this.port.onmessage = e => { if (e.data && e.data.port) this.out = e.data.port; }; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]; if (!ch || !this.out) return true;
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.cnt++; this.acc += 1;
      if (this.acc >= this.ratio) { this.acc -= this.ratio; this.buf[this.n++] = this.sum / this.cnt; this.sum = 0; this.cnt = 0;
        if (this.n === 512) { this.out.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(512); this.n = 0; } }
    }
    return true;
  }
}
registerProcessor('forja-mic', ForjaMic);`;

async function vzAudio() {
  if (VZ.au) { if (VZ.au.ctx.state === 'suspended') await VZ.au.ctx.resume().catch(() => {}); return VZ.au; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); // criado ainda dentro do toque (iPhone)
  const au = VZ.au = { ctx, voice: ctx.createGain(), out: ctx.destination, mic: null };
  au.voice.connect(au.out);
  au.out = await vzEchoSafeOut(ctx);
  au.voice.disconnect(); au.voice.connect(au.out);
  return au;
}
// No Chrome, o cancelamento de eco do microfone só "enxerga" o som que sai por WebRTC.
// Passamos a voz do Sigo por uma conexão WebRTC local (uma ponta fala com a outra, no mesmo aparelho):
// assim o eco dela some do microfone e dá para interromper falando, mesmo sem fone.
// Safari e Firefox já cancelam o eco de tudo que a página toca.
async function vzEchoSafeOut(ctx) {
  const chromium = !!navigator.userAgentData?.brands?.some(b => /Chromium/i.test(b.brand));
  if (!chromium || !window.RTCPeerConnection) return ctx.destination;
  try {
    const dest = ctx.createMediaStreamDestination(), a = new RTCPeerConnection(), b = new RTCPeerConnection();
    a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => {});
    b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
    const el = new Audio(); el.autoplay = true;
    let played = null; b.ontrack = e => { el.srcObject = e.streams[0]; played = el.play().then(() => true, err => { console.warn('voz: o player da conexão local não tocou:', err.message); return false; }); };
    dest.stream.getTracks().forEach(t => a.addTrack(t, dest.stream));
    const offer = await a.createOffer(); await a.setLocalDescription(offer); await b.setRemoteDescription(offer);
    const ans = await b.createAnswer();
    const pt = (ans.sdp.match(/a=rtpmap:(\d+) opus\/48000/i) || [])[1];
    if (pt) ans.sdp = ans.sdp.replace(new RegExp(`(a=fmtp:${pt} [^\\r\\n]*)`), '$1;maxaveragebitrate=128000;usedtx=0');
    await b.setLocalDescription(ans); await a.setRemoteDescription(ans);
    // se a conexão local não abrir (rede, VPN, firewall), a voz sairia muda: toca direto
    const up = await new Promise(res => {
      const t = setTimeout(() => res(false), 4000);
      const chk = () => { const s = a.iceConnectionState; if (s === 'connected' || s === 'completed') { clearTimeout(t); res(true); } else if (s === 'failed' || s === 'closed') { clearTimeout(t); res(false); } };
      a.oniceconnectionstatechange = chk; chk();
    });
    if (!up || (played && !(await played))) { console.warn('voz: a conexão local de áudio não abriu (' + a.iceConnectionState + '). Tocando direto, sem o truque do eco.'); a.close(); b.close(); return ctx.destination; }
    a.oniceconnectionstatechange = () => { if (/failed|disconnected|closed/.test(a.iceConnectionState)) vzOutDirect('conexão local ' + a.iceConnectionState); };
    VZ.loop = { a, b, el };
    return dest;
  } catch (e) { console.warn('voz: saída com cancelamento de eco indisponível', e); return ctx.destination; }
}
// a conexão local caiu no meio: passa a tocar direto no alto-falante
function vzOutDirect(why) {
  const au = VZ.au; if (!au || au.out === au.ctx.destination) return;
  console.warn('voz: ' + why + '. Tocando direto, sem o truque do eco.');
  try { au.voice.disconnect(); } catch { }
  au.out = au.ctx.destination; au.voice.connect(au.out); vzUI();
}
async function vzMicOn() {
  const au = await vzAudio(); if (au.mic) return;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  if (!VZ.workletOk) { await au.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([VZ_WORKLET], { type: 'text/javascript' }))); VZ.workletOk = true; }
  const src = au.ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(au.ctx, 'forja-mic', { numberOfOutputs: 1 }), mute = au.ctx.createGain();
  mute.gain.value = 0; src.connect(node); node.connect(mute).connect(au.ctx.destination); // ligado ao destino para o navegador processar
  au.mic = { stream, src, node, mute };
  vzMicLink();
}
function vzMicLink() { // canal direto microfone → worker, sem passar pela página
  const mic = VZ.au && VZ.au.mic; if (!mic || !VZ.ear) return;
  const ch = new MessageChannel();
  mic.node.port.postMessage({ port: ch.port1 }, [ch.port1]);
  VZ.ear.postMessage({ type: 'mic', port: ch.port2 }, [ch.port2]);
}
function vzMicOff() {
  const mic = VZ.au && VZ.au.mic; if (!mic) return;
  mic.stream.getTracks().forEach(t => t.stop()); try { mic.src.disconnect(); mic.node.disconnect(); mic.mute.disconnect(); } catch { }
  VZ.au.mic = null;
  if (VZ.ear) VZ.ear.postMessage({ type: 'listen', on: false });
}
function vzTone(kind) {
  const au = VZ.au; if (!au || VOICE.muted) return;
  const t0 = au.ctx.currentTime + 0.01, notes = kind === 'wake' ? [[660, 0], [990, 0.09]] : [[700, 0], [470, 0.1]];
  notes.forEach(([f, dt]) => { const o = au.ctx.createOscillator(), g = au.ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.12, t0 + dt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.16); o.connect(g).connect(au.out); o.start(t0 + dt); o.stop(t0 + dt + 0.2); });
}

/* ---------- falar ---------- */
let PT_VOICE = null;
function pickVoice() { if (!canSpeak()) return null; const vs = speechSynthesis.getVoices(); if (EN) return vs.find(v => /en[-_]US/i.test(v.lang) && /google|samantha|natural|aria|jenny/i.test(v.name)) || vs.find(v => /en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  return vs.find(v => /pt[-_]BR/i.test(v.lang) && /google|luciana|felipe|natural/i.test(v.name)) || vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null; }
if (canSpeak()) { PT_VOICE = pickVoice(); speechSynthesis.onvoiceschanged = () => { PT_VOICE = pickVoice(); }; }
const plain = s => String(s).replace(/\*\*|__|`|#+ /g, '').replace(/^\s*[-•]\s*/gm, '').replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '').replace(/\n+/g, '. ').replace(/\s+/g, ' ').replace(/\.\s*\./g, '.').trim();

async function vzPhonemes(text) {
  const key = String(text).slice(0, 2000);
  if (VZ.ps.has(key)) return VZ.ps.get(key);
  try { const r = await api('POST', '/api/voice/phonemize', { text: key }); const s = r.data.sentences; if (VZ.ps.size > 200) VZ.ps.clear(); VZ.ps.set(key, s); return s; } catch { return null; }
}
// fala um texto (ou frases já com fonemas, vindas da resposta do assistente). Resolve quando termina ou é interrompida.
async function vzSay(x) {
  if (VOICE.muted) return false;
  let items = Array.isArray(x) ? x : null;
  const text = typeof x === 'string' ? x : (items || []).map(i => i.text).join(' ');
  if (VZ.mouthState === 'ready' && vzLocal()) {
    if (!items || !items.length || items.some(i => !i.ps)) items = await vzPhonemes(text);
    const au = items && items.length && items.every(i => i.ps) ? await vzAudio().catch(() => null) : null;
    if (au && au.ctx.state === 'running') return vzPlay(items);
    console.warn('voz: usando a voz do navegador:', !items || !items.every(i => i.ps) ? 'o servidor não devolveu os fonemas' : `o áudio não está liberado (${au ? au.ctx.state : 'sem AudioContext'})`);
  } else if (vzLocal()) console.warn('voz: usando a voz do navegador: o Kokoro está', VZ.mouthState === 'error' ? 'com erro' : 'carregando');
  return vzBrowserSay(text);
}
function vzPlay(items) {
  vzStopSpeaking(true);
  const id = ++VZ.say.id, text = items.map(i => i.text).join(' ');
  return new Promise(resolve => {
    const p = VZ.say.pending = { id, n: items.length, resolve, text, got: 0 }; VZ.say.next = 0;
    // se nenhuma frase chegar em 25 s (worker travado), fala com a voz do navegador
    p.watch = setTimeout(() => { if (VZ.say.pending === p && !p.got) { console.warn('voz: o Kokoro não respondeu em 25 s'); if (VZ.mouth) VZ.mouth.postMessage({ type: 'cancel', id }); vzSayFallback(p); } }, 25000);
    items.forEach((it, i) => VZ.mouth.postMessage({ type: 'say', id, i, ps: it.ps, voice: VZC.voice, speed: VZC.speed }));
  });
}
function vzSayDone(p, ok) { if (VZ.say.pending !== p) return; clearTimeout(p.watch); VZ.say.pending = null; VZ.say.srcs = []; p.resolve(ok); }
function vzSayFallback(p) { if (VZ.say.pending !== p) return; clearTimeout(p.watch); VZ.say.pending = null; VZ.say.srcs = []; vzBrowserSay(p.text).then(p.resolve); }
function vzBrowserSay(text) {
  return new Promise(res => {
    if (!canSpeak() || VOICE.muted || !text) return res(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(text)); u.lang = VZ_LANG; if (PT_VOICE) u.voice = PT_VOICE; u.rate = 1.05;
    VZ.bsay = res; u.onend = u.onerror = () => { if (VZ.bsay === res) VZ.bsay = null; res(true); };
    speechSynthesis.speak(u);
  });
}
// para de falar na hora (com um fade curtinho para não estalar)
function vzStopSpeaking(quiet) {
  const au = VZ.au, srcs = VZ.say.srcs;
  if (au && srcs.length) {
    const t = au.ctx.currentTime; au.voice.gain.cancelScheduledValues(t); au.voice.gain.setTargetAtTime(0, t, 0.015);
    srcs.forEach(s => { try { s.onended = null; s.stop(t + 0.07); } catch { } });
    au.voice.gain.setValueAtTime(1, t + 0.09);
  }
  VZ.say.srcs = [];
  if (VZ.mouth && VZ.say.pending) VZ.mouth.postMessage({ type: 'cancel', id: VZ.say.id });
  const p = VZ.say.pending; VZ.say.pending = null; if (p) { clearTimeout(p.watch); p.resolve(false); }
  if (canSpeak() && (VZ.bsay || speechSynthesis.speaking)) { speechSynthesis.cancel(); const r = VZ.bsay; VZ.bsay = null; r && r(false); }
  if (!quiet) vzStrict(false);
}
const vzStrict = on => { if (VZ.ear) VZ.ear.postMessage({ type: 'strict', on }); };
// usado pelos lembretes e por outras telas
function speak(text, done) { vzSay(text).then(() => done && done()); }

/* ---------- modo voz ---------- */
const vzIdleState = () => (VZC.wake ? 'sleeping' : 'listening');
function vzEnter() {
  if (VZ.ear) VZ.ear.postMessage({ type: 'listen', on: true });
  VOICE.state = vzIdleState(); vzUI();
  if (VOICE.state === 'listening') { vzTone('wake'); vzFollow(); }
  rtVoice();
}
// abertura do dia falada: só se foi esta abertura do modo voz que criou o roteiro (no chat, ele já está escrito)
function rtVoice() {
  if (AS.persona || typeof rtKick !== 'function') return;
  rtKick().then(async m => {
    if (!m || RT.spoken || Date.now() - RT.at > 60000 || !VOICE.on || !['listening', 'sleeping'].includes(VOICE.state)) return; // dormindo (esperando "Sigo") também: a abertura acorda
    RT.spoken = true; const my = ++VZ.turn; clearTimeout(VZ.followT);
    VOICE.heard = ''; VOICE.reply = m.content; VOICE.state = 'speaking'; vzUI(); vzStrict(true);
    await vzSay(m.content);
    if (my !== VZ.turn || !VOICE.on || VOICE.state !== 'speaking') return;
    vzStrict(false); VOICE.state = 'listening'; vzUI(); vzFollow();
  });
}
function vzFollow() { clearTimeout(VZ.followT); if (!VZC.wake) return; VZ.followT = setTimeout(() => { if (VOICE.on && VOICE.state === 'listening') vzSleep(); }, VZ_FOLLOW_MS); }
function vzSleep() { clearTimeout(VZ.followT); VOICE.state = 'sleeping'; VOICE.heard = ''; vzUI(); vzTone('sleep'); }
function vzWakeUp() { VOICE.state = 'listening'; VOICE.heard = ''; VOICE.reply = ''; vzUI(); vzTone('wake'); vzFollow(); }

// "Sigo" no começo da frase (aceita "ei/ok/oi Sigo" e o que o Whisper costuma ouvir no lugar: cigo, sego, "see go"…)
const vzNorm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const VZ_WAKE = new Set(['sigo', 'sigu', 'cigo', 'sego', 'segu', 'sigou', 'seego', 'seago']), VZ_WAKE2 = new Set(['see', 'si', 'ci', 'sea']);
const VZ_FILLER = new Set(['ei', 'ey', 'hey', 'oi', 'ok', 'okay', 'ola', 'e', 'ai', 'fala', 'alo', 'o', 'a']);
function vzWake(text) {
  const toks = String(text).split(/\s+/).filter(Boolean);
  for (let i = 0; i < Math.min(toks.length, 3); i++) {
    const n = vzNorm(toks[i]);
    const two = VZ_WAKE2.has(n) && vzNorm(toks[i + 1] || '') === 'go'; // "see go", "si go"
    if (VZ_WAKE.has(n) || two) return { rest: toks.slice(i + (two ? 2 : 1)).join(' ').replace(/^[\s,.:;!?-]+/, '').trim() };
    if (!VZ_FILLER.has(n)) return null;
  }
  return null;
}

function vzOnStart() {
  if (VZ.dict) { VZ.dict.heard = true; const i = $('#asInput'); if (i && !i.value) i.placeholder = 'Ouvindo…'; return; }
  if (!VOICE.on) return;
  if (VOICE.state === 'sleeping') { VOICE.sleepHear = true; return vzUI(); } // ainda não é com o Sigo: só um sinal discreto
  clearTimeout(VZ.followT);
  if (VOICE.state === 'speaking') vzStopSpeaking(); // interrompe: você falou por cima
  VOICE.state = 'hearing'; vzUI();
}
function vzOnMisfire() {
  if (!VOICE.on) return;
  if (VOICE.sleepHear) { VOICE.sleepHear = false; return vzUI(); }
  if (VOICE.state === 'hearing') { VOICE.state = 'listening'; vzUI(); vzFollow(); }
}
function vzOnText(text) {
  if (VZ.dict) return vzDictText(text);
  if (!VOICE.on) return;
  text = String(text || '').trim();
  if (VOICE.state === 'sleeping') {
    VOICE.sleepHear = false;
    const w = text && vzWake(text);
    if (!w) return vzUI();
    if (!w.rest) return vzWakeUp();
    return vzTurn(w.rest);
  }
  if (VOICE.state !== 'hearing' && VOICE.state !== 'listening' && VOICE.state !== 'thinking') return;
  if (!text) { if (VOICE.state === 'hearing') { VOICE.state = 'listening'; vzUI(); vzFollow(); } return; }
  const w = vzWake(text);
  if (w && !w.rest) return vzWakeUp();
  vzTurn(w ? w.rest : text);
}
async function vzTurn(text) {
  const my = ++VZ.turn;
  clearTimeout(VZ.followT);
  VOICE.heard = text; VOICE.reply = '';
  if (/^(encerrar|encerra|parar|para tudo|tchau|sair|at[eé] mais|desligar)[.!]?$/i.test(text)) { VOICE.state = 'speaking'; vzUI(); await vzSay('Até mais!'); return A.asVoiceStop(); }
  if (VZC.wake && /^(pode )?(dormir|descansar)[.!]?$|^(obrigad[oa]|valeu|beleza|s[oó] isso)[.!]?$/i.test(text)) { VOICE.state = 'speaking'; vzUI(); await vzSay('Tá bom.'); if (my === VZ.turn && VOICE.on) vzSleep(); return; }
  VOICE.state = 'thinking'; vzUI();
  while (AS.busy) await new Promise(r => setTimeout(r, 80));
  if (my !== VZ.turn || !VOICE.on) return;
  const r = await asSend(text, true);
  if (my !== VZ.turn || !VOICE.on) return; // você falou de novo enquanto eu pensava: vale a fala mais nova
  VOICE.reply = r ? r.content : 'Não consegui responder agora.';
  if (VOICE.state === 'hearing') { vzUI(); return; } // você já está falando de novo: a resposta fica no chat, sem voz por cima
  VOICE.state = 'speaking'; vzUI(); vzStrict(true);
  await vzSay(r ? (r.speech && r.speech.length ? r.speech : r.content) : VOICE.reply);
  if (my !== VZ.turn || !VOICE.on || VOICE.state !== 'speaking') return;
  vzStrict(false); VOICE.state = 'listening'; vzUI(); vzFollow();
}

A.asVoice = async () => {
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) { toast('O modo voz precisa de https (ou localhost) para usar o microfone.', 'bad'); return; }
  VOICE.on = true; VOICE.reply = ''; VOICE.heard = ''; VOICE.misses = 0; VOICE.cfg = false;
  if (!vzLocal()) return vzBrowserStart();
  const audio = vzAudio(); // cria o áudio ainda dentro do toque
  if (canSpeak()) try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { } // libera a voz do navegador (reserva) ainda no toque (iPhone)
  VOICE.state = VZ.earState === 'ready' ? vzIdleState() : 'loading'; vzUI();
  try { await audio; vzEar(); vzMouth(); await vzMicOn(); }
  catch (e) { toast(e && e.name === 'NotAllowedError' ? 'Permita o microfone para usar o modo voz.' : 'Microfone: ' + esc(e.message || e), 'bad'); return A.asVoiceStop(); }
  if (VZ.earState === 'ready') vzEnter();
};
A.asVoiceTap = () => {
  if (VOICE.engine === 'browser') return vzBrowserTap();
  if (VOICE.state === 'sleeping') return vzWakeUp();
  if (VOICE.state === 'speaking') { ++VZ.turn; vzStopSpeaking(); VOICE.state = 'listening'; vzUI(); return vzFollow(); }
  if (VOICE.state === 'listening' && VZC.wake) return vzSleep();
};
A.asVoiceMute = () => { VOICE.muted = !VOICE.muted; if (VOICE.muted) vzStopSpeaking(); vzUI(); };
A.asVoiceStop = () => {
  VOICE.on = false; VOICE.state = 'idle'; VOICE.engine = ''; VOICE.cfg = false; clearTimeout(VZ.followT); ++VZ.turn;
  vzStopSpeaking(); try { VOICE.rec && VOICE.rec.abort(); } catch { }
  if (!VZ.dict) vzMicOff();
  vzUI(); if ($('#hc')) { if (AS.msgs.length) AS.open = true; render(); } // a conversa falada fica no painel do Início
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && VOICE.on) { if (VOICE.cfg) { VOICE.cfg = false; vzUI(); } else A.asVoiceStop(); } });

/* ---------- tela do modo voz ---------- */
const vzUISoon = () => { if (!VZ.uiT) VZ.uiT = requestAnimationFrame(() => { VZ.uiT = 0; vzUI(); }); };
function vzEngineLabel() {
  if (VOICE.engine === 'browser') return 'reconhecimento do navegador';
  const d = x => (x === 'webgpu' ? 'placa de vídeo' : x === 'wasm' ? 'processador' : '…');
  const out = VZ.au ? (VZ.au.out === VZ.au.ctx.destination ? ' · saída direta' : ' · saída sem eco') : '';
  return `no aparelho · ouvido: ${d(VZ.earDev)} · voz: ${VZ.mouthState === 'ready' ? d(VZ.mouthDev) : VZ.mouthState === 'error' ? 'do navegador' : 'carregando'}${out}`;
}
function vzUI() {
  let o = $('#asVoice');
  if (!VOICE.on) { o && o.remove(); return; }
  if (!o) { o = document.createElement('div'); o.id = 'asVoice'; document.body.appendChild(o); }
  const st = VOICE.state, pr = vzPct();
  const label = {
    loading: `Preparando a voz${pr.total ? ` · ${pr.pct}%` : '…'}`,
    sleeping: VOICE.sleepHear ? 'Ouvi alguém…' : 'Diga “Sigo” para me chamar',
    listening: 'Pode falar', hearing: 'Ouvindo…', thinking: 'Pensando…',
    speaking: 'Falando · fale para interromper', idle: 'Toque no círculo para falar',
  }[st] || '';
  const sub = st === 'loading'
    ? `Baixando os modelos uma vez só${pr.total ? ` (${pr.mb} de ${pr.total} MB)` : ''}. Depois abre na hora, mesmo sem internet no servidor.`
    : st === 'sleeping' ? 'Escutando no aparelho. Nada sai daqui até você chamar.' : '';
  const icon = st === 'speaking' ? 'volume' : st === 'sleeping' ? 'moon' : 'mic';
  o.className = 'st-' + st;
  o.innerHTML = `<div class="av-top"><span class="tiny muted">Modo voz · ${esc(vzEngineLabel())}</span><div class="row" style="gap:4px">
      ${VOICE.engine !== 'browser' ? `<button class="iconbtn" data-a="vzCfg" aria-label="Ajustes da voz" title="Ajustes da voz">${ic('sliders', 18)}</button>` : ''}
      <button class="iconbtn" data-a="asVoiceMute" aria-label="${VOICE.muted ? 'Ligar som' : 'Silenciar'}">${ic(VOICE.muted ? 'mute' : 'volume', 18)}</button></div></div>
    <button class="av-orb ${st}" data-a="asVoiceTap" aria-label="${esc(label)}" style="${st === 'loading' ? `--pct:${pr.pct}` : ''}">${ic(icon, 40)}</button>
    <div class="av-state">${esc(label)}</div>
    ${sub ? `<div class="small muted" style="max-width:440px">${esc(sub)}</div>` : ''}
    <div class="av-heard">${VOICE.heard ? `“${esc(VOICE.heard)}”` : ''}</div>
    <div class="av-reply">${VOICE.reply ? esc(plain(VOICE.reply)).slice(0, 600) : st === 'loading' || st === 'sleeping' ? '' : '<span class="muted">Fale normalmente: "como está meu dia", "me lembra de…", "fiz o treino". Diga "pode dormir" para eu esperar o "Sigo" de novo.</span>'}</div>
    <button class="btn av-stop" data-a="asVoiceStop">${ic('stop', 14)} Encerrar</button>
    ${VOICE.cfg ? vzCfgHtml() : ''}`;
  if (VOICE.cfg) { const r = $('#vzSpeed'); if (r) r.oninput = () => { VZC.speed = +r.value; vzSave(); const l = $('#vzSpeedL'); if (l) l.textContent = VZC.speed.toFixed(2).replace('.', ',') + '×'; }; }
}
function vzCfgHtml() {
  const opt = (k, list) => `<div class="seg">${list.map(([v, l]) => `<button type="button" class="${String(VZC[k]) === String(v) ? 'on' : ''}" data-a="vzSet" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  return `<div class="av-cfg card" role="dialog" aria-label="Ajustes da voz">
    <div class="row between mb12"><b>Ajustes da voz</b><button class="iconbtn" data-a="vzCfg" aria-label="Fechar">${ic('x', 16)}</button></div>
    <div class="field"><label>Voz (Kokoro, ${VZ_LANG})</label>${opt('voice', VZ_VOICES)}</div>
    <div class="field"><label>Velocidade · <span id="vzSpeedL">${VZC.speed.toFixed(2).replace('.', ',')}×</span></label><input type="range" id="vzSpeed" min="0.8" max="1.4" step="0.05" value="${VZC.speed}"></div>
    <div class="row between field" style="flex-direction:row;align-items:center"><div><div class="lbl small">Palavra de ativação “Sigo”</div><div class="tiny muted">Desligada: ouve tudo, como uma ligação.</div></div>${sw(VZC.wake, 'vzWake')}</div>
    <div class="field"><label>Reconhecimento (Whisper)</label>${opt('stt', VZ_STT)}<div class="tiny muted">Ultra leve 39M · Rápido 74M · Preciso 244M (baixa mais na 1ª vez).</div></div>
    <div class="field"><label>Onde processar</label>${opt('device', [['auto', 'Automático'], ['webgpu', 'Placa de vídeo'], ['wasm', 'Processador']])}</div>
    <div class="field"><label>Motor</label>${opt('engine', [['local', 'No aparelho'], ['browser', 'Do navegador']])}<div class="tiny muted">O do navegador manda o áudio para o Google ou a Apple.</div></div>
    <button class="btn sm block" data-a="vzTest">${ic('volume', 14)} Testar a voz</button>
  </div>`;
}
A.vzCfg = () => { VOICE.cfg = !VOICE.cfg; vzUI(); };
A.vzWake = () => { VZC.wake = !VZC.wake; vzSave(); if (VOICE.on && VOICE.engine !== 'browser') { if (!VZC.wake && VOICE.state === 'sleeping') vzWakeUp(); else if (VZC.wake && VOICE.state === 'listening') vzFollow(); } vzUI(); };
A.vzSet = el => {
  const k = el.dataset.k, v = el.dataset.v; if (String(VZC[k]) === v) return;
  VZC[k] = v; vzSave();
  if (k === 'voice') { if (VZ.mouth) VZ.mouth.postMessage({ type: 'voice', voice: v }); setTimeout(() => A.vzTest(), 50); }
  else if (k === 'stt') vzRestart('ear');
  else if (k === 'device') vzRestart();
  else if (k === 'engine') { const on = VOICE.on; if (on) { A.asVoiceStop(); setTimeout(() => A.asVoice(), 100); return; } }
  vzUI();
};
A.vzTest = () => { const was = VOICE.state; if (was !== 'listening' && was !== 'sleeping') return; vzStrict(true); vzSay('Oi! Eu sou a voz do Sigo. É assim que eu falo.').then(() => vzStrict(false)); };

/* ---------- ditado no campo do chat ---------- */
A.asDictate = async el => {
  if (VZ.dict) return vzDictStop();
  if (vzLocal() && VZ.earState === 'ready') {
    VZ.dict = { el, t: 0 }; el.classList.add('rec');
    try { await vzMicOn(); VZ.ear.postMessage({ type: 'listen', on: true }); }
    catch (e) { vzDictStop(); return toast('Microfone: ' + esc(e.message || e), 'bad'); }
    VZ.dict.t = setTimeout(vzDictStop, 25000);
    return;
  }
  if (canListen()) return vzBrowserDictate(el);
  toast(vzCan() ? 'Abra o Modo voz uma vez para baixar o reconhecimento de voz no aparelho.' : 'Ditado indisponível aqui (precisa de https).', 'bad');
};
function vzDictText(text) {
  const d = VZ.dict; vzDictStop();
  if (!text) return;
  const i = $('#asInput'); if (i) i.value = '';
  asSend(text);
  if (d && d.el) d.el.classList.remove('rec');
}
function vzDictStop() {
  const d = VZ.dict; if (!d) return; VZ.dict = null; clearTimeout(d.t);
  d.el && d.el.classList.remove('rec');
  const i = $('#asInput'); if (i) i.placeholder = innerWidth < 760 ? 'Mensagem…' : 'Pergunte, peça um lembrete ou anexe um arquivo…';
  if (!VOICE.on) vzMicOff();
}

/* ---------- reserva: reconhecimento e voz do navegador (quando o aparelho não roda os modelos) ---------- */
function listen(onFinal, onInterim) {
  if (!canListen()) { toast('Reconhecimento de voz indisponível aqui (precisa de https e Chrome/Safari).', 'bad'); return null; }
  const rec = new SR(); rec.lang = VZ_LANG; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  let final = '';
  rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) final += t; else interim += t; } onInterim && onInterim(final + interim); };
  rec.onerror = e => { rec._err = e.error; };
  rec.onend = () => onFinal(final.trim(), rec._err);
  try { rec.start(); } catch { return null; }
  return rec;
}
function vzBrowserDictate(el) {
  if (VOICE.dict) { VOICE.dict.stop(); return; }
  el.classList.add('rec');
  VOICE.dict = listen((t, err) => { VOICE.dict = null; el.classList.remove('rec'); if (t) asSend(t); else if (err && err !== 'no-speech' && err !== 'aborted') toast('Microfone: ' + err, 'bad'); }, t => { const i = $('#asInput'); if (i) i.value = t; });
  if (!VOICE.dict) el.classList.remove('rec');
}
function vzBrowserStart() {
  if (!canListen()) { toast(SR ? 'O modo voz precisa de https (ou localhost) para usar o microfone.' : 'Este navegador não reconhece voz. Use Chrome no Android ou Safari no iPhone.', 'bad'); VOICE.on = false; return vzUI(); }
  VOICE.engine = 'browser'; VOICE.state = 'speaking'; vzUI();
  vzBrowserSay('Pode falar.').then(() => vzBrowserLoop()); // o primeiro som precisa do toque (iPhone)
}
function vzBrowserLoop() {
  if (!VOICE.on || VOICE.engine !== 'browser') return;
  VOICE.state = 'listening'; VOICE.heard = ''; vzUI();
  VOICE.rec = listen(async (t, err) => {
    VOICE.rec = null; if (!VOICE.on) return;
    if (!t) {
      if (err === 'not-allowed' || err === 'service-not-allowed') { toast('Permita o microfone para usar o modo voz.', 'bad'); VOICE.state = 'idle'; vzUI(); return; }
      if (++VOICE.misses >= 3) { VOICE.state = 'idle'; vzUI(); return; }
      return vzBrowserLoop();
    }
    VOICE.misses = 0; VOICE.heard = t; VOICE.state = 'thinking'; vzUI();
    if (/^(encerrar|parar|tchau|sair|ate mais|até mais)\.?$/i.test(t.trim())) { vzBrowserSay('Até mais!'); return A.asVoiceStop(); }
    const r = await asSend(t, true); if (!VOICE.on) return;
    VOICE.reply = r ? r.content : 'Não consegui responder agora.'; VOICE.state = 'speaking'; vzUI();
    await vzBrowserSay(VOICE.reply); if (VOICE.on) setTimeout(vzBrowserLoop, 250);
  }, t => { VOICE.heard = t; const h = $('#asVoice .av-heard'); if (h) h.textContent = `“${t}”`; });
  if (!VOICE.rec) { VOICE.state = 'idle'; vzUI(); }
}
function vzBrowserTap() { if (VOICE.state === 'listening') { VOICE.rec && VOICE.rec.stop(); return; } if (canSpeak()) speechSynthesis.cancel(); VOICE.misses = 0; vzBrowserLoop(); }
