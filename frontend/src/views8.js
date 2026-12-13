/* ===================== ASSISTENTE: chat, modo voz e lembretes ===================== */
P.chat = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';
P.mic = 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8';
P.send = 'M22 2L11 13M22 2l-7 20-4-9-9-4z';
P.bell = 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0';
P.stop = 'M6 6h12v12H6z';
P.volume = 'M11 5L6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14';
P.mute = 'M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6';
NAV_MAIN.splice(2, 0, ['assistente', 'Assistente', 'chat']);
TIPS.assistente = ['O assistente consulta seus dados (metas, checklist, rotina, notas, finanças) e responde. Diga "ajuda" para ver exemplos.', 'Peça lembretes do jeito que você fala: "me lembra de pagar a fatura dia 15 às 9h". Eles avisam com som e notificação enquanto o app está aberto.', 'Toque em <b>Modo voz</b> para conversar andando: ele ouve, responde em voz alta e volta a ouvir sozinho.'];

const AS = { convs: null, cid: null, msgs: [], busy: false, tab: 'chat', loadedFor: null };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canListen = () => !!SR && isSecureContext, canSpeak = () => 'speechSynthesis' in window;

/* ---------- dados ---------- */
async function asLoadConvs() { AS.convs = await api('GET', '/api/assistant/conversations').catch(() => []); }
async function asOpen(id) {
  AS.cid = id; AS.msgs = id ? (await api('GET', '/api/assistant/conversations/' + id)).messages : [];
  if (route() === 'assistente') { render(); asScroll(); }
}
async function asSend(text, voice) {
  text = String(text || '').trim(); if (!text || AS.busy) return null;
  AS.busy = true; AS.msgs.push({ role: 'user', content: text, pending: true }); drawMsgs();
  try {
    const r = await api('POST', '/api/assistant/messages', { content: text, conversation_id: AS.cid, voice: !!voice });
    showEffects(r.effects);
    const d = r.data, isNew = AS.cid !== d.conversation_id; AS.cid = d.conversation_id;
    AS.msgs.pop(); AS.msgs.push(d.message, d.reply);
    AS.busy = false;
    if ((d.reply.created || []).length || (d.reply.tools || []).some(t => /complete_|append_|create_/.test(t.name))) refreshQuiet();
    if (isNew) { await asLoadConvs(); if (route() === 'assistente') { render(); asScroll(); } } else drawMsgs();
    return d.reply;
  } catch (e) { AS.msgs.pop(); AS.busy = false; drawMsgs(); toast(esc(e.message), 'bad'); return null; }
}
async function refreshQuiet() { try { const st = await api('GET', '/api/state'); S = toS(st); if (route() !== 'assistente') render(); else drawSide(); } catch { } }

/* ---------- tela ---------- */
const asMd = s => typeof mdToHtml === 'function' ? mdToHtml(s) : esc(s).replace(/\n/g, '<br>');
const TOOL_LABEL = { get_today: 'hoje', get_progress: 'progresso', get_identity: 'identidade', list_habits: 'hábitos', complete_habit: 'checklist', list_goals: 'metas', get_goal: 'meta', next_actions: 'planos de ação', get_routine: 'rotina', create_reminder: 'lembretes', list_reminders: 'lembretes', complete_reminder: 'lembretes', search_notes: 'notas', read_note: 'notas', create_note: 'notas', append_diary: 'diário', vices_status: 'vícios', recent_workouts: 'treinos', finance_summary: 'finanças', search_everything: 'busca' };
function msgHtml(m) {
  if (m.role === 'user') return `<div class="as-row me"><div class="as-b me">${esc(m.content).replace(/\n/g, '<br>')}${m.pending ? '' : ''}</div></div>`;
  const used = [...new Set((m.tools || []).map(t => TOOL_LABEL[t.name] || t.name))];
  return `<div class="as-row"><div class="as-av">${ic('sparkle', 15)}</div><div style="min-width:0;max-width:100%">
    <div class="as-b md">${asMd(m.content)}</div>
    ${used.length ? `<div class="tiny muted mt8">${ic('search', 11)} consultou: ${used.join(', ')}</div>` : ''}
    ${(m.suggestions || []).length ? `<div class="row wrap mt8" style="gap:6px">${m.suggestions.map(s => `<button class="chip" data-a="asSuggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
  </div></div>`;
}
function emptyChat() {
  const ex = ['Como está meu dia?', 'O que falta no checklist?', 'Me lembra de beber água daqui a 30 minutos', 'Próximas ações', 'Minhas metas', modOn('notas') ? 'O que eu escrevi sobre carreira?' : 'Minha rotina de amanhã', 'Ajuda'];
  return `<div class="as-empty"><div class="as-orb">${ic('sparkle', 26)}</div><h2 style="font-size:22px">Oi, ${esc(firstName())}. Em que posso ajudar?</h2>
    <p class="small muted mt8" style="max-width:440px;margin-inline:auto">Eu consulto seus dados e respondo, crio lembretes e anoto ideias. Por enquanto sem IA: entendo frases comuns em português.</p>
    <div class="row wrap mt16" style="gap:8px;justify-content:center">${ex.map(s => `<button class="chip" data-a="asSuggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
}
function drawMsgs() {
  const box = $('#asMsgs'); if (!box) return;
  box.innerHTML = AS.msgs.length ? AS.msgs.map(msgHtml).join('') + (AS.busy ? `<div class="as-row"><div class="as-av">${ic('sparkle', 15)}</div><div class="as-b"><span class="as-dots"><i></i><i></i><i></i></span></div></div>` : '') : emptyChat();
  asScroll();
}
const asScroll = () => { const b = $('#asMsgs'); if (b) b.scrollTop = b.scrollHeight; };
function remindersHtml() {
  const rs = (S.reminders || []).filter(r => !r.done_at), done = (S.reminders || []).filter(r => r.done_at);
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `<div class="row between mb8"><div class="lbl">${ic('bell', 15)} Lembretes</div><span class="tag">${rs.length}</span></div>
    <div class="row" style="gap:6px"><input class="input" id="remNew" placeholder="Ex.: pagar a luz amanhã às 9h" style="flex:1;min-width:0"><button class="btn sm pri" data-a="remAdd" aria-label="Adicionar lembrete">${ic('plus', 14)}</button></div>
    <div class="col mt12" style="gap:6px">${rs.length ? rs.map(r => `<div class="item" style="align-items:center;padding:8px 10px"><button class="check" data-a="remDone" data-id="${r.id}" aria-label="Feito"></button><div style="flex:1;min-width:0"><div class="small lbl" style="overflow-wrap:anywhere">${esc(r.text)}</div><div class="tiny ${r.overdue ? 'bad' : 'muted'}">${esc(r.when)}</div></div><button class="iconbtn" data-a="remDel" data-id="${r.id}" aria-label="Apagar">${ic('trash', 14)}</button></div>`).join('') : '<div class="small muted">Nada pendente. Peça no chat: "me lembra de…"</div>'}</div>
    ${done.length ? `<div class="tiny muted mt12">Feitos nas últimas 24h: ${done.map(r => `<button class="linkbtn" data-a="remUndo" data-id="${r.id}" title="Voltar para pendente">${esc(r.text)}</button>`).join(', ')}</div>` : ''}
    ${perm === 'default' ? `<button class="btn sm block mt12" data-a="remPerm">${ic('bell', 14)} Ativar notificações</button>` : perm === 'denied' ? '<div class="tiny muted mt12">Notificações bloqueadas no navegador: os avisos aparecem só dentro do app.</div>' : ''}`;
}
function drawSide() { const s = $('#asRem'); if (s) s.innerHTML = remindersHtml(); }

ROUTES.assistente = () => {
  if (AS.loadedFor !== S.apiUser.id) { AS.loadedFor = S.apiUser.id; AS.convs = null; AS.cid = null; AS.msgs = []; }
  if (AS.convs === null) { AS.convs = []; asLoadConvs().then(() => { if (route() === 'assistente') render(); }); }
  if (/voz=1/.test(location.hash)) setTimeout(() => { history.replaceState(null, '', '#/assistente'); A.asVoice(); }, 300);
  const convs = AS.convs || [];
  return `${head('Assistente', 'Pergunte, peça, lembre', `<button class="btn pri" data-a="asVoice">${ic('mic', 16)} Modo voz</button>`, 'assistente')}
  <div class="row mb12 as-tabs" style="gap:6px"><button class="chip ${AS.tab === 'chat' ? 'on' : ''}" data-a="asTab" data-t="chat">Conversa</button><button class="chip ${AS.tab === 'rem' ? 'on' : ''}" data-a="asTab" data-t="rem">Lembretes${(S.reminders || []).filter(r => !r.done_at).length ? ` · ${(S.reminders || []).filter(r => !r.done_at).length}` : ''}</button><button class="chip ${AS.tab === 'hist' ? 'on' : ''}" data-a="asTab" data-t="hist">Histórico</button></div>
  <div class="as-grid tab-${AS.tab}">
    <div class="as-side">
      <div class="card as-hist"><div class="row between mb8"><div class="lbl">Conversas</div><button class="btn sm" data-a="asNew">${ic('plus', 14)} Nova</button></div>
        <div class="col" style="gap:4px;max-height:280px;overflow:auto">${convs.length ? convs.map(c => `<div class="as-conv ${c.id === AS.cid ? 'on' : ''}"><button data-a="asOpen" data-id="${c.id}" style="flex:1;min-width:0;text-align:left"><div class="small lbl" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.title)}</div><div class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.last_message)}</div></button><button class="iconbtn" data-a="asDel" data-id="${c.id}" aria-label="Apagar conversa">${ic('trash', 13)}</button></div>`).join('') : '<div class="small muted">Nenhuma conversa ainda.</div>'}</div></div>
      <div class="card as-remcard mt12" id="asRem">${remindersHtml()}</div>
    </div>
    <div class="card as-chat">
      <div id="asMsgs" class="as-msgs"></div>
      <div class="as-compose">
        ${canListen() ? `<button class="iconbtn as-mic" data-a="asDictate" aria-label="Ditar">${ic('mic', 18)}</button>` : ''}
        <textarea id="asInput" class="input" rows="1" placeholder="Pergunte sobre seus dados ou peça um lembrete…" aria-label="Mensagem"></textarea>
        <button class="btn pri as-send" data-a="asSendBtn" aria-label="Enviar">${ic('send', 16)}</button>
      </div>
      ${!canListen() ? `<div class="tiny muted mt8">${SR ? 'O microfone só funciona em https ou localhost.' : 'Este navegador não reconhece voz. No celular, use Chrome (Android) ou Safari (iPhone).'}</div>` : ''}
    </div>
  </div>`;
};
// depois de desenhar a tela, preenche as mensagens e liga o campo de texto
const _render8 = render;
render = function () {
  _render8();
  document.body.classList.toggle('r-assist', route() === 'assistente');
  if (route() !== 'assistente' || !S || !S.onboarded) return;
  drawMsgs();
  const t = $('#asInput'); if (!t) return;
  t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); A.asSendBtn(); } };
  t.oninput = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 140) + 'px'; };
};
A.asSendBtn = () => { const t = $('#asInput'); if (!t) return; const v = t.value; t.value = ''; t.style.height = 'auto'; asSend(v); t.focus(); };
A.asSuggest = el => asSend(el.dataset.t);
A.asNew = () => { AS.cid = null; AS.msgs = []; AS.tab = 'chat'; render(); $('#asInput')?.focus(); };
A.asOpen = el => { AS.tab = 'chat'; asOpen(el.dataset.id); };
A.asDel = async el => { if (!confirm('Apagar esta conversa?')) return; await api('DELETE', '/api/assistant/conversations/' + el.dataset.id); if (AS.cid === el.dataset.id) { AS.cid = null; AS.msgs = []; } await asLoadConvs(); render(); };
A.asTab = el => { AS.tab = el.dataset.t; render(); };

/* ---------- lembretes ---------- */
A.remAdd = async () => { const i = $('#remNew'); const v = i && i.value.trim(); if (!v) return; await act('POST', '/api/reminders', { text: v }, 'Lembrete criado'); };
A.remDone = el => act('POST', `/api/reminders/${el.dataset.id}/done`, null, 'Feito');
A.remUndo = el => act('POST', `/api/reminders/${el.dataset.id}/undone`, null, 'Voltou para pendente');
A.remDel = el => act('DELETE', `/api/reminders/${el.dataset.id}`, null, 'Lembrete apagado');
A.remPerm = async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificações ativadas' : 'Notificações não permitidas'); render(); };
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'remNew') { e.preventDefault(); A.remAdd(); } });

// aviso dos lembretes que venceram (enquanto o app está aberto)
async function notifyDue() {
  if (!S || !S.reminders || !modOn('assistente')) return;
  const due = S.reminders.filter(r => !r.done_at && !r.notified_at && r.due_ts && r.due_ts <= Date.now());
  for (const r of due) {
    r.notified_at = new Date().toISOString();
    sound('badge', true);
    toast(`${ic('bell', 16)} <span><b>Lembrete:</b> ${esc(r.text)}</span>`);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { const reg = await navigator.serviceWorker?.getRegistration(); reg ? reg.showNotification('Forja · Lembrete', { body: r.text, icon: '/icon-192.png', tag: r.id }) : new Notification('Forja · Lembrete', { body: r.text, icon: '/icon-192.png' }); } catch { }
    }
    if (VOICE.on) speak(`Lembrete: ${r.text}`);
    api('POST', `/api/reminders/${r.id}/notified`).catch(() => {});
  }
  if (due.length && route() === 'assistente') drawSide();
}
setInterval(notifyDue, 15000);
setInterval(() => { if (S && modOn('assistente') && document.visibilityState === 'visible') api('GET', '/api/reminders?status=all').then(rs => { const keep = (S.reminders || []).filter(x => x.done_at && Date.now() - Date.parse(x.done_at) < 864e5); S.reminders = rs.filter(r => !r.done_at).concat(keep); notifyDue(); }).catch(() => {}); }, 60000);

/* ---------- voz ---------- */
const VOICE = { on: false, rec: null, state: 'idle', heard: '', reply: '', muted: false, misses: 0 };
let PT_VOICE = null;
function pickVoice() { if (!canSpeak()) return null; const vs = speechSynthesis.getVoices(); return vs.find(v => /pt[-_]BR/i.test(v.lang) && /google|luciana|felipe|natural/i.test(v.name)) || vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null; }
if (canSpeak()) { PT_VOICE = pickVoice(); speechSynthesis.onvoiceschanged = () => { PT_VOICE = pickVoice(); }; }
const plain = s => String(s).replace(/\*\*|__|`|#+ /g, '').replace(/^\s*[-•]\s*/gm, '').replace(/⚠️|🔥/g, '').replace(/\n+/g, '. ').replace(/\s+/g, ' ').replace(/\.\s*\./g, '.').trim();
function speak(text, done) {
  if (!canSpeak() || VOICE.muted) { done && done(); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(plain(text)); u.lang = 'pt-BR'; if (PT_VOICE) u.voice = PT_VOICE; u.rate = 1.05;
  u.onend = u.onerror = () => done && done();
  speechSynthesis.speak(u);
}
function listen(onFinal, onInterim) {
  if (!canListen()) { toast('Reconhecimento de voz indisponível aqui (precisa de https e Chrome/Safari).', 'bad'); return null; }
  const rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  let final = '';
  rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) final += t; else interim += t; } onInterim && onInterim(final + interim); };
  rec.onerror = e => { rec._err = e.error; };
  rec.onend = () => onFinal(final.trim(), rec._err);
  try { rec.start(); } catch { return null; }
  return rec;
}
// ditado: preenche o campo e envia
A.asDictate = el => {
  if (VOICE.dict) { VOICE.dict.stop(); return; }
  el.classList.add('rec');
  VOICE.dict = listen((t, err) => { VOICE.dict = null; el.classList.remove('rec'); if (t) asSend(t); else if (err && err !== 'no-speech' && err !== 'aborted') toast('Microfone: ' + err, 'bad'); }, t => { const i = $('#asInput'); if (i) i.value = t; });
  if (!VOICE.dict) el.classList.remove('rec');
};
// modo voz: ouvir → responder em voz alta → ouvir de novo
function voiceUI() {
  let o = $('#asVoice');
  if (!VOICE.on) { o && o.remove(); return; }
  if (!o) { o = document.createElement('div'); o.id = 'asVoice'; document.body.appendChild(o); }
  const label = { listening: 'Ouvindo…', thinking: 'Pensando…', speaking: 'Falando…', idle: 'Toque no círculo para falar' }[VOICE.state];
  o.innerHTML = `<div class="av-top"><span class="tiny muted">Modo voz · ${esc(APP)}</span><button class="iconbtn" data-a="asVoiceMute" aria-label="${VOICE.muted ? 'Ligar som' : 'Silenciar'}">${ic(VOICE.muted ? 'mute' : 'volume', 18)}</button></div>
    <button class="av-orb ${VOICE.state}" data-a="asVoiceTap" aria-label="${label}">${ic(VOICE.state === 'speaking' ? 'volume' : 'mic', 40)}</button>
    <div class="av-state">${label}</div>
    <div class="av-heard">${VOICE.heard ? `“${esc(VOICE.heard)}”` : ''}</div>
    <div class="av-reply">${VOICE.reply ? esc(plain(VOICE.reply)).slice(0, 600) : '<span class="muted">Fale normalmente: "como está meu dia", "me lembra de…", "fiz o treino".</span>'}</div>
    <button class="btn av-stop" data-a="asVoiceStop">${ic('stop', 14)} Encerrar</button>`;
}
function voiceLoop() {
  if (!VOICE.on) return;
  VOICE.state = 'listening'; VOICE.heard = ''; voiceUI();
  VOICE.rec = listen(async (t, err) => {
    VOICE.rec = null; if (!VOICE.on) return;
    if (!t) {
      if (err === 'not-allowed' || err === 'service-not-allowed') { toast('Permita o microfone para usar o modo voz.', 'bad'); VOICE.state = 'idle'; voiceUI(); return; }
      if (++VOICE.misses >= 3) { VOICE.state = 'idle'; voiceUI(); return; } // fica esperando um toque
      return voiceLoop();
    }
    VOICE.misses = 0; VOICE.heard = t; VOICE.state = 'thinking'; voiceUI();
    if (/^(encerrar|parar|tchau|sair|ate mais|até mais|obrigad[oa],? (e )?tchau)\.?$/i.test(t.trim())) { speak('Até mais!'); return A.asVoiceStop(); }
    const r = await asSend(t, true); if (!VOICE.on) return;
    VOICE.reply = r ? r.content : 'Não consegui responder agora.'; VOICE.state = 'speaking'; voiceUI();
    speak(VOICE.reply, () => { if (VOICE.on) setTimeout(voiceLoop, 250); });
  }, t => { VOICE.heard = t; const h = $('#asVoice .av-heard'); if (h) h.textContent = `“${t}”`; });
  if (!VOICE.rec) { VOICE.state = 'idle'; voiceUI(); }
}
A.asVoice = () => {
  if (!canListen()) { toast(SR ? 'O modo voz precisa de https (ou localhost) para usar o microfone.' : 'Este navegador não reconhece voz. Use Chrome no Android ou Safari no iPhone.', 'bad'); return; }
  VOICE.on = true; VOICE.reply = ''; VOICE.misses = 0;
  if (route() !== 'assistente') go('assistente');
  speak('Pode falar.', () => voiceLoop()); // o primeiro som precisa do toque (iPhone)
  VOICE.state = 'speaking'; voiceUI();
};
A.asVoiceTap = () => { if (VOICE.state === 'listening') { VOICE.rec && VOICE.rec.stop(); return; } if (canSpeak()) speechSynthesis.cancel(); VOICE.misses = 0; voiceLoop(); };
A.asVoiceMute = () => { VOICE.muted = !VOICE.muted; if (VOICE.muted && canSpeak()) speechSynthesis.cancel(); voiceUI(); };
A.asVoiceStop = () => { VOICE.on = false; VOICE.state = 'idle'; try { VOICE.rec && VOICE.rec.abort(); } catch { } if (canSpeak()) speechSynthesis.cancel(); voiceUI(); if (route() === 'assistente') render(); };

/* ---------- Início: lembretes e atalho de voz ---------- */
const _inicio8 = ROUTES.inicio;
ROUTES.inicio = () => {
  const h = _inicio8(); if (!modOn('assistente')) return h;
  const rs = (S.reminders || []).filter(r => !r.done_at).slice(0, 4);
  const card = `<div class="grid g2 mt16">
    <a class="card link" href="#/assistente" data-tab="rem"><div class="ctitle"><span>Lembretes</span>${ic('bell', 16)}</div>
      ${rs.length ? rs.map(r => `<div class="row between small" style="padding:4px 0;gap:10px"><span class="lbl" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.text)}</span><span class="${r.overdue ? 'bad' : 'muted'}" style="white-space:nowrap">${esc(r.when)}</span></div>`).join('') : '<div class="muted small">Nada pendente. Diga ao assistente: "me lembra de…"</div>'}
    </a>
    <button class="card link" data-a="asVoice" style="text-align:left;align-self:stretch"><div class="row" style="gap:16px"><div class="as-orb sm">${ic('mic', 22)}</div><div><div class="lbl">Falar com o assistente</div><div class="small muted mt8">Pergunte sobre seu dia, metas ou notas e crie lembretes por voz.</div></div></div></button>
  </div>`;
  return h.replace('<div class="section-label">Estado</div>', card + '\n  <div class="section-label">Estado</div>');
};
