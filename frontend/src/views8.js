/* ===================== ASSISTENTE: chat, modo voz e lembretes ===================== */
P.chat = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';
P.mic = 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8';
P.send = 'M22 2L11 13M22 2l-7 20-4-9-9-4z';
P.bell = 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0';
P.clip = 'M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48';
P.stop = 'M6 6h12v12H6z';
P.volume = 'M11 5L6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14';
P.mute = 'M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6';
NAV_MAIN.splice(2, 0, ['assistente', 'Assistente', 'chat']);
TIPS.assistente = ['O assistente consulta seus dados (metas, checklist, rotina, notas, finanças) e responde. Diga "ajuda" para ver exemplos.', 'Peça lembretes do jeito que você fala: "me lembra de pagar a fatura dia 15 às 9h". Eles avisam com som e notificação enquanto o app está aberto.', 'Toque em <b>Modo voz</b> para conversar andando: ele ouve, responde em voz alta e volta a ouvir sozinho.', 'Anexe fotos, PDFs ou áudios pelo clipe, arrastando para o chat ou colando uma imagem. Por enquanto eles ficam guardados na conversa; a leitura vem quando a IA for plugada.', 'Conversas e Lembretes ficam nos botões dos cantos, de lado, para o chat ter a tela toda.'];

const AS = { convs: null, cid: null, msgs: [], busy: false, drawer: null, loadedFor: null, files: [] };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canListen = () => !!SR && isSecureContext, canSpeak = () => 'speechSynthesis' in window;

/* ---------- dados ---------- */
async function asLoadConvs() { AS.convs = await api('GET', '/api/assistant/conversations').catch(() => []); }
async function asOpen(id) {
  AS.cid = id; AS.msgs = id ? (await api('GET', '/api/assistant/conversations/' + id)).messages : [];
  if (route() === 'assistente') { render(); asScroll(); }
}
async function asSend(text, voice) {
  text = String(text || '').trim();
  const files = voice ? [] : AS.files.filter(f => f.id);
  if ((!text && !files.length) || AS.busy) return null;
  if (!voice && AS.files.some(f => f.status === 'up')) { toast('Espere os anexos terminarem de subir.'); return null; }
  if (!voice) { AS.files = []; drawFiles(); }
  AS.busy = true; AS.msgs.push({ role: 'user', content: text, pending: true, attachments: files.map(f => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, url: f.url })) }); drawMsgs();
  try {
    const r = await api('POST', '/api/assistant/messages', { content: text, conversation_id: AS.cid, voice: !!voice, attachment_ids: files.map(f => f.id) });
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
const fsize = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const fileIcon = mime => /^image\//.test(mime) ? 'image' : /^audio\//.test(mime) ? 'volume' : /^video\//.test(mime) ? 'film' : /pdf/.test(mime) ? 'book' : 'note';
function attHtml(a) {
  if (/^image\//.test(a.mime) && !/svg/.test(a.mime)) return `<a class="as-att img" href="${a.url}" target="_blank" rel="noopener" title="${esc(a.name)}"><img src="${a.url}" alt="${esc(a.name)}" loading="lazy"></a>`;
  if (/^audio\//.test(a.mime)) return `<div class="as-att file"><audio controls preload="none" src="${a.url}"></audio></div>`;
  return `<a class="as-att file" href="${a.url}?download=1" title="Baixar ${esc(a.name)}">${ic(fileIcon(a.mime), 16)}<span><b>${esc(a.name)}</b><small>${fsize(a.size || 0)}</small></span></a>`;
}
function msgHtml(m) {
  if (m.role === 'user') return `<div class="as-row me"><div class="col" style="align-items:flex-end;gap:6px;min-width:0">${(m.attachments || []).length ? `<div class="as-atts">${m.attachments.map(attHtml).join('')}</div>` : ''}${m.content ? `<div class="as-b me">${esc(m.content).replace(/\n/g, '<br>')}</div>` : ''}</div></div>`;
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
  return `<div class="row" style="gap:6px"><input class="input" id="remNew" placeholder="Ex.: pagar a luz amanhã às 9h" style="flex:1;min-width:0"><button class="btn sm pri" data-a="remAdd" aria-label="Adicionar lembrete">${ic('plus', 14)}</button></div>
    <div class="col mt12" style="gap:6px">${rs.length ? rs.map(r => `<div class="item" style="align-items:center;padding:8px 10px"><button class="check" data-a="remDone" data-id="${r.id}" aria-label="Feito"></button><div style="flex:1;min-width:0"><div class="small lbl" style="overflow-wrap:anywhere">${esc(r.text)}</div><div class="tiny ${r.overdue ? 'bad' : 'muted'}">${esc(r.when)}</div></div><button class="iconbtn" data-a="remDel" data-id="${r.id}" aria-label="Apagar">${ic('trash', 14)}</button></div>`).join('') : '<div class="small muted">Nada pendente. Peça no chat: "me lembra de…"</div>'}</div>
    ${done.length ? `<div class="tiny muted mt12">Feitos nas últimas 24h: ${done.map(r => `<button class="linkbtn" data-a="remUndo" data-id="${r.id}" title="Voltar para pendente">${esc(r.text)}</button>`).join(', ')}</div>` : ''}
    ${perm === 'default' ? `<button class="btn sm block mt12" data-a="remPerm">${ic('bell', 14)} Ativar notificações</button>` : perm === 'denied' ? '<div class="tiny muted mt12">Notificações bloqueadas no navegador: os avisos aparecem só dentro do app.</div>' : ''}`;
}
function histHtml() {
  const convs = AS.convs || [];
  return `<button class="btn sm block" data-a="asNew">${ic('plus', 14)} Nova conversa</button>
    <div class="col mt12" style="gap:4px">${convs.length ? convs.map(c => `<div class="as-conv ${c.id === AS.cid ? 'on' : ''}"><button data-a="asOpen" data-id="${c.id}" style="flex:1;min-width:0;text-align:left"><div class="small lbl" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.title)}</div><div class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.last_message)}</div></button><button class="iconbtn" data-a="asDel" data-id="${c.id}" aria-label="Apagar conversa">${ic('trash', 13)}</button></div>`).join('') : '<div class="small muted">Nenhuma conversa ainda.</div>'}</div>`;
}
const pendingRem = () => (S.reminders || []).filter(r => !r.done_at);
function drawerHtml() {
  if (!AS.drawer) return '';
  const rem = AS.drawer === 'rem';
  return `<div class="as-scrim" data-a="asDrawer" data-d=""></div><aside class="as-drawer ${rem ? 'right' : 'left'}" role="dialog" aria-label="${rem ? 'Lembretes' : 'Conversas'}">
    <div class="row between mb12"><div class="lbl">${ic(rem ? 'bell' : 'history', 15)} ${rem ? 'Lembretes' : 'Conversas'}</div><button class="iconbtn" data-a="asDrawer" data-d="" aria-label="Fechar">${ic('x', 15)}</button></div>
    <div id="asDrawerBody">${rem ? remindersHtml() : histHtml()}</div></aside>`;
}
function drawSide() {
  const n = pendingRem().length, b = $('#asRemBadge'); if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
  const d = $('#asDrawerBody'); if (d) d.innerHTML = AS.drawer === 'rem' ? remindersHtml() : histHtml();
}
function drawFiles() {
  const box = $('#asFiles'); if (!box) return;
  box.innerHTML = AS.files.map((f, i) => `<div class="as-chip ${f.status}">${f.preview ? `<img src="${f.preview}" alt="">` : ic(fileIcon(f.mime), 15)}<span>${esc(f.name)}</span>${f.status === 'up' ? '<i class="spin"></i>' : f.status === 'err' ? `<b class="bad">erro</b>` : ''}<button data-a="asFileDel" data-i="${i}" aria-label="Tirar anexo">${ic('x', 12)}</button></div>`).join('');
  box.style.display = AS.files.length ? '' : 'none';
}
async function asAddFiles(list) {
  for (const file of [...list].slice(0, 10 - AS.files.length)) {
    if (file.size > 20 * 1048576) { toast(`${esc(file.name)} passa de 20 MB.`, 'bad'); continue; }
    const f = { name: file.name || 'arquivo', mime: file.type || 'application/octet-stream', size: file.size, status: 'up', preview: /^image\//.test(file.type) ? URL.createObjectURL(file) : null };
    AS.files.push(f); drawFiles();
    try {
      const res = await fetch('/api/assistant/attachments', { method: 'POST', headers: { 'Content-Type': f.mime, 'X-Filename': encodeURIComponent(f.name), Authorization: 'Bearer ' + localStorage.getItem(TOKEN_KEY) }, body: file });
      const j = await res.json(); if (!res.ok) throw new Error(j.error?.message || 'falhou');
      Object.assign(f, { id: j.data.id, url: j.data.url, status: 'ok' });
    } catch (e) { f.status = 'err'; toast('Não consegui subir ' + esc(f.name) + ': ' + esc(e.message), 'bad'); }
    drawFiles();
  }
}

ROUTES.assistente = () => {
  if (AS.loadedFor !== S.apiUser.id) { AS.loadedFor = S.apiUser.id; AS.convs = null; AS.cid = null; AS.msgs = []; AS.files = []; }
  if (AS.convs === null) { AS.convs = []; asLoadConvs().then(() => { if (route() === 'assistente') drawSide(); }); }
  if (/voz=1/.test(location.hash)) setTimeout(() => { history.replaceState(null, '', '#/assistente'); A.asVoice(); }, 300);
  const n = pendingRem().length, title = AS.cid ? ((AS.convs || []).find(c => c.id === AS.cid) || {}).title : '';
  return `<div class="as-wrap">
    <div class="as-top">
      <button class="as-corner" data-a="asDrawer" data-d="hist" title="Conversas">${ic('history', 17)}<span>Conversas</span></button>
      <div class="as-title"><span class="eyebrow">Assistente</span>${title ? `<span class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title)}</span>` : ''}</div>
      <div class="row" style="gap:6px">
        <button class="as-corner" data-a="asNew" title="Nova conversa" aria-label="Nova conversa">${ic('plus', 17)}</button>
        <button class="as-corner" data-a="asDrawer" data-d="rem" title="Lembretes">${ic('bell', 17)}<span>Lembretes</span><em id="asRemBadge" style="${n ? '' : 'display:none'}">${n}</em></button>
        <button class="btn sm pri" data-a="asVoice">${ic('mic', 15)} <span class="hide-sm">Modo voz</span></button>
      </div>
    </div>
    <div class="as-chat" id="asChat">
      <div id="asMsgs" class="as-msgs"></div>
      <div class="as-compose-wrap">
        <div id="asFiles" class="as-files" style="display:none"></div>
        <div class="as-compose">
          <button class="iconbtn as-clip" data-a="asAttach" aria-label="Anexar arquivo" title="Anexar (ou arraste e solte, ou cole uma imagem)">${ic('clip', 18)}</button>
          <input type="file" id="asFile" multiple hidden>
          <textarea id="asInput" class="input" rows="1" placeholder="${innerWidth < 760 ? 'Mensagem…' : 'Pergunte, peça um lembrete ou anexe um arquivo…'}" aria-label="Mensagem"></textarea>
          ${canListen() ? `<button class="iconbtn as-mic" data-a="asDictate" aria-label="Ditar">${ic('mic', 18)}</button>` : ''}
          <button class="btn pri as-send" data-a="asSendBtn" aria-label="Enviar">${ic('send', 16)}</button>
        </div>
      </div>
      <div class="as-drop">${ic('clip', 22)} Solte para anexar</div>
    </div>
  </div>${drawerHtml()}`;
};
// depois de desenhar a tela, preenche as mensagens e liga o campo de texto
const _render8 = render;
render = function () {
  const draft = $('#asInput')?.value;
  _render8();
  if (draft && $('#asInput')) $('#asInput').value = draft;
  document.body.classList.toggle('r-assist', route() === 'assistente');
  if (route() !== 'assistente' || !S || !S.onboarded) return;
  drawMsgs();
  const t = $('#asInput'); if (!t) return;
  t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); A.asSendBtn(); } };
  t.oninput = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 160) + 'px'; };
  t.onpaste = e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); asAddFiles(fs); } };
  const inp = $('#asFile'); if (inp) inp.onchange = () => { asAddFiles(inp.files); inp.value = ''; };
  const chat = $('#asChat'); if (chat) {
    chat.ondragover = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); chat.classList.add('drag'); } };
    chat.ondragleave = e => { if (e.target === chat || !chat.contains(e.relatedTarget)) chat.classList.remove('drag'); };
    chat.ondrop = e => { e.preventDefault(); chat.classList.remove('drag'); if (e.dataTransfer?.files?.length) asAddFiles(e.dataTransfer.files); };
  }
  drawFiles();
};
A.asSendBtn = () => { const t = $('#asInput'); if (!t) return; const v = t.value; t.value = ''; t.style.height = 'auto'; asSend(v); t.focus(); };
A.asSuggest = el => asSend(el.dataset.t);
A.asNew = () => { AS.cid = null; AS.msgs = []; AS.drawer = null; render(); $('#asInput')?.focus(); };
A.asOpen = el => { AS.drawer = null; asOpen(el.dataset.id); };
A.asDel = async el => { if (!confirm('Apagar esta conversa e os anexos dela?')) return; await api('DELETE', '/api/assistant/conversations/' + el.dataset.id); if (AS.cid === el.dataset.id) { AS.cid = null; AS.msgs = []; } await asLoadConvs(); render(); };
A.asDrawer = el => { AS.drawer = el.dataset.d || null; render(); if (AS.drawer === 'rem') setTimeout(() => $('#remNew')?.focus(), 50); };
A.asRemOpen = () => { AS.drawer = 'rem'; if (route() === 'assistente') render(); else go('assistente'); };
A.asAttach = () => $('#asFile')?.click();
A.asFileDel = el => { AS.files.splice(+el.dataset.i, 1); drawFiles(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && AS.drawer && route() === 'assistente' && !TOUR?.on) { AS.drawer = null; render(); } });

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
    <button class="card link" data-a="asRemOpen" style="text-align:left"><div class="ctitle"><span>Lembretes</span>${ic('bell', 16)}</div>
      ${rs.length ? rs.map(r => `<div class="row between small" style="padding:4px 0;gap:10px"><span class="lbl" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.text)}</span><span class="${r.overdue ? 'bad' : 'muted'}" style="white-space:nowrap">${esc(r.when)}</span></div>`).join('') : '<div class="muted small">Nada pendente. Diga ao assistente: "me lembra de…"</div>'}
    </button>
    <button class="card link" data-a="asVoice" style="text-align:left;align-self:stretch"><div class="row" style="gap:16px"><div class="as-orb sm">${ic('mic', 22)}</div><div><div class="lbl">Falar com o assistente</div><div class="small muted mt8">Pergunte sobre seu dia, metas ou notas e crie lembretes por voz.</div></div></div></button>
  </div>`;
  return h.replace('<div class="section-label">Estado</div>', card + '\n  <div class="section-label">Estado</div>');
};
