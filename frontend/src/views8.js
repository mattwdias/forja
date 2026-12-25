/* ===================== ASSISTENTE: chat, modo voz e lembretes ===================== */
P.chat = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';
P.mic = 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8';
P.send = 'M22 2L11 13M22 2l-7 20-4-9-9-4z';
P.bell = 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0';
P.clip = 'M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48';
P.stop = 'M6 6h12v12H6z';
P.volume = 'M11 5L6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14';
P.mute = 'M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6';
TIPS.assistant = ['Roteiro do dia: na primeira vez que você abre o chat ou o modo voz no dia, a Forja diz o que falta hoje em Checklist, Metas, Rotina e Diário. Diga "bora" e ela te guia um item por vez, marcando o que você fizer. Depois, é só pedir "me guia no dia". O chat abre pela barra Fale com o Forja ou pelo botão ao lado do mic, no Início.', 'Não sabe por onde começar? Pergunte "por onde eu começo?" ou "o que faço agora?": o assistente olha o que você já montou e sugere o próximo passo.', 'O assistente consulta seus dados, cria metas, hábitos, lembretes e o resto, e marca o que você fez. Editar e apagar ficam nas telas, e ele diz onde.', 'Peça lembretes do jeito que você fala: "me lembra de pagar a fatura dia 15 às 9h". Eles avisam com som e notificação enquanto o app está aberto.', 'Toque em <b>Modo voz</b> para conversar sem as mãos: ele ouve o tempo todo, para de falar quando você fala e, com a palavra de ativação ligada, acorda quando você diz "Forja". Ouvir e falar rodam no seu aparelho.', 'Anexe fotos, PDFs ou arquivos de texto pelo clipe, arrastando para o chat ou colando uma imagem. Com a IA ligada, ela lê o anexo e pode transformar em nota; sem IA, eles ficam guardados na conversa.', 'Conversas e Lembretes ficam nos botões dos cantos, de lado, para o chat ter a tela toda.'];

const AS = { convs: null, cid: null, msgs: [], busy: false, drawer: null, loadedFor: null, files: [], ai: null, personas: null, persona: null, pending: null };
// persona da conversa aberta (ou a escolhida para a próxima conversa nova); null = Forja
const asPersona = () => AS.cid ? ((AS.convs || []).find(c => c.id === AS.cid) || {}).persona || null : (AS.persona && (AS.personas || []).find(p => p.id === AS.persona)) || null;
const asAv = () => { const p = asPersona(); return `<div class="as-av">${p && p.icon ? `<span style="font-size:15px">${esc(p.icon)}</span>` : ic('sparkle', 15)}</div>`; };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canListen = () => !!SR && isSecureContext, canSpeak = () => 'speechSynthesis' in window;

/* ---------- dados ---------- */
async function asLoadConvs() { AS.convs = await api('GET', '/api/assistant/conversations').catch(() => []); }
async function asOpen(id) {
  AS.cid = id; AS.msgs = id ? (await api('GET', '/api/assistant/conversations/' + id)).messages : [];
  if (route() === 'assistant') { render(); asScroll(); }
}
async function asSend(text, voice) {
  text = String(text || '').trim();
  const files = voice ? [] : AS.files.filter(f => f.id);
  if ((!text && !files.length) || AS.busy) return null;
  if (!voice && AS.files.some(f => f.status === 'up')) { toast('Espere os anexos terminarem de subir.'); return null; }
  if (!voice) { AS.files = []; drawFiles(); }
  AS.busy = true; AS.msgs.push({ role: 'user', content: text, pending: true, attachments: files.map(f => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, url: f.url })) }); drawMsgs();
  try {
    AS.status = '';
    const r = await apiStream('/api/assistant/messages', { content: text, conversation_id: AS.cid, ...(!AS.cid && AS.persona ? { persona_id: AS.persona } : {}), voice: !!voice, attachment_ids: files.map(f => f.id) }, ev => {
      if (ev.type === 'tool') { AS.status = toolLabel(ev); const st = $('#asStatus'); if (st) st.textContent = AS.status + '…'; }
    });
    showEffects(r.effects);
    const d = r.data, isNew = AS.cid !== d.conversation_id; AS.cid = d.conversation_id;
    AS.msgs.pop(); d.reply._anim = !voice; AS.msgs.push(d.message, d.reply);
    AS.busy = false;
    if ((d.reply.created || []).length || (d.reply.tools || []).some(t => /complete_|append_|create_|^criar$|^marcar_feito$/.test(t.name))) refreshQuiet();
    if (isNew) { await asLoadConvs(); if (route() === 'assistant') { render(); asScroll(); } } else drawMsgs();
    return d.reply;
  } catch (e) { AS.msgs.pop(); AS.busy = false; drawMsgs(); toast(esc(e.message), 'bad'); return null; }
}
// POST com stream=true: lê a resposta linha a linha (NDJSON) e devolve o evento "done" ({ data, effects })
async function apiStream(path, body, onEvent) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) }, body: JSON.stringify({ ...body, stream: true }) });
  if (!r.ok || !r.body) {
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && TOKEN) { setToken(''); S = null; render(); throw new Error('Sessão expirada. Entre de novo.'); }
    throw new Error((j.error && j.error.message) || `Erro ${r.status}`);
  }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', done = null;
  for (;;) {
    const { value, done: end } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      const ev = JSON.parse(line);
      if (ev.type === 'done') done = ev;
      else if (ev.type === 'error') { const e = new Error(ev.error.message); e.code = ev.error.code; throw e; }
      else onEvent && onEvent(ev);
    }
    if (end) break;
  }
  if (!done) throw new Error('A resposta foi interrompida. Tente de novo.');
  return done;
}
// a resposta nova entra palavra por palavra, com um fade suave (só uma vez; sem animação se o sistema pede menos movimento)
function animateWords(root) {
  const els = root.querySelectorAll('[data-anim]');
  if (!els.length) return;
  AS.msgs.forEach(m => { m._anim = false; });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  els.forEach(el => {
    el.removeAttribute('data-anim');
    if (calm) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
    const total = nodes.reduce((n, t) => n + t.nodeValue.split(/\s+/).filter(Boolean).length, 0);
    const step = Math.max(12, Math.min(45, 2600 / Math.max(1, total))); let i = 0;
    for (const t of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of t.nodeValue.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
        const w = document.createElement('span'); w.className = 'w-in'; w.style.animationDelay = Math.round(i++ * step) + 'ms'; w.textContent = part; frag.appendChild(w);
      }
      t.parentNode.replaceChild(frag, t);
    }
  });
}
async function refreshQuiet() { try { const st = await api('GET', '/api/state', null, { quiet: true }); S = toS(st); if (route() !== 'assistant') render(); else drawSide(); } catch { } }

/* ---------- tela ---------- */
const asMd = s => typeof mdToHtml === 'function' ? mdToHtml(s) : esc(s).replace(/\n/g, '<br>');
const TOOL_LABEL = { get_today: 'hoje', get_progress: 'progresso', get_identity: 'identidade', list_habits: 'hábitos', complete_habit: 'checklist', list_goals: 'metas', get_goal: 'meta', next_actions: 'planos de ação', get_routine: 'rotina', create_reminder: 'lembretes', list_reminders: 'lembretes', complete_reminder: 'lembretes', search_notes: 'notas', read_note: 'notes', create_note: 'notas', append_diary: 'diário', vices_status: 'vícios', recent_workouts: 'treinos', finance_summary: 'finanças', finance_entries: 'lançamentos', search_everything: 'busca' };
// ferramentas da IA: consultar (o quê), criar (o quê), marcar_feito (o quê)
const PRETTY_TOOL = { acoes: 'ações', acao: 'ação', vicios: 'vícios', vicio: 'vício', financas: 'finanças', diario: 'diário', habitos: 'hábitos', habito: 'hábito', lancamento: 'lançamento', lancamentos: 'lançamentos', bloco_rotina: 'bloco da rotina', revisao_semana: 'revisão da semana', canalizacao: 'canalização', modulos: 'módulos' };
const pt = k => PRETTY_TOOL[k] || String(k || '').replace(/_/g, ' ');
const toolLabel = t => t.name === 'consultar' ? `consultou ${pt(t.args?.o_que || 'dados')}` : t.name === 'criar' ? `criou ${pt(t.args?.tipo)}` : t.name === 'marcar_feito' ? `marcou ${pt(t.args?.tipo)}` : `consultou ${TOOL_LABEL[t.name] || t.name}`;
const fsize = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const fileIcon = mime => /^image\//.test(mime) ? 'image' : /^audio\//.test(mime) ? 'volume' : /^video\//.test(mime) ? 'film' : /pdf/.test(mime) ? 'book' : 'note';
function attHtml(a) {
  a = { ...a, url: mu(a.url) };
  if (/^image\//.test(a.mime) && !/svg/.test(a.mime)) return `<a class="as-att img" href="${a.url}" target="_blank" rel="noopener" title="${esc(a.name)}"><img src="${a.url}" alt="${esc(a.name)}" loading="lazy"></a>`;
  if (/^audio\//.test(a.mime)) return `<div class="as-att file"><audio controls preload="none" src="${a.url}"></audio></div>`;
  return `<a class="as-att file" href="${a.url}?download=1" title="Baixar ${esc(a.name)}">${ic(fileIcon(a.mime), 16)}<span><b>${esc(a.name)}</b><small>${fsize(a.size || 0)}</small></span></a>`;
}
function msgHtml(m) {
  if (m.role === 'user') return `<div class="as-row me"><div class="col" style="align-items:flex-end;gap:6px;min-width:0">${(m.attachments || []).length ? `<div class="as-atts">${m.attachments.map(attHtml).join('')}</div>` : ''}${m.content ? `<div class="as-b me">${esc(m.content).replace(/\n/g, '<br>')}</div>` : ''}</div></div>`;
  const used = [...new Set((m.tools || []).map(toolLabel))];
  return `<div class="as-row">${asAv()}<div style="min-width:0;max-width:100%">
    <div class="as-b md"${m._anim ? ' data-anim' : ''}>${asMd(m.content)}</div>
    ${used.length ? `<div class="tiny muted mt8">${ic('search', 11)} ${used.join(' · ')}</div>` : ''}
    ${m.context?.compacted ? `<div class="tiny muted mt8">As mensagens mais antigas desta conversa viraram um resumo, para caber no limite da IA.</div>` : ''}
    ${(m.suggestions || []).length ? `<div class="row wrap mt8" style="gap:6px">${m.suggestions.map(s => `<button class="chip" data-a="asSuggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
  </div></div>`;
}
// conversa nova: escolher com quem falar (Forja ou uma persona)
function personaPicker() {
  const ps = AS.personas || [];
  return `<div class="as-pick" role="radiogroup" aria-label="Falar com"><span class="tiny muted">Falar com</span>
    <button class="chip ${!AS.persona ? 'on' : ''}" data-a="asPersona" data-id="" role="radio" aria-checked="${!AS.persona}">${ic('sparkle', 13)} Forja</button>
    ${ps.map(p => `<button class="chip ${AS.persona === p.id ? 'on' : ''}" data-a="asPersona" data-id="${p.id}" role="radio" aria-checked="${AS.persona === p.id}">${p.icon ? esc(p.icon) + ' ' : ''}${esc(p.name)}</button>`).join('')}
    <a class="chip" href="#/personas" title="Criar e editar personas">${ps.length ? ic('edit', 13) : ic('plus', 13)} ${ps.length ? 'Personas' : 'Criar persona'}</a></div>`;
}
function emptyChat() {
  const p = asPersona();
  if (p) {
    const full = (AS.personas || []).find(x => x.id === p.id) || {}, k = full.knowledge, ex = PS_STARTERS[full.template] || [];
    return `<div class="as-empty">${personaPicker()}<div class="as-orb" style="font-size:28px">${p.icon ? esc(p.icon) : ic('sparkle', 26)}</div><h2 style="font-size:22px">${esc(p.name)}</h2>
      <p class="small muted mt8" style="max-width:440px;margin-inline:auto">${k && k.notes ? `Responde com base em ${k.notes} ${k.notes === 1 ? 'nota sua' : 'notas suas'}.` : 'Sem notas ligadas: responde só com o prompt dela.'} Não mexe nos dados do app: para isso, fale com a Forja.</p>
      ${ex.length ? `<div class="row wrap mt16" style="gap:8px;justify-content:center">${ex.map(s => `<button class="chip" data-a="asSuggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}</div>`;
  }
  const ex = ['Me guia no dia', 'Por onde eu começo?', 'Como está meu dia?', 'O que falta no checklist?', 'Me lembra de beber água daqui a 30 minutos', 'Próximas ações', 'Minhas metas', modOn('notes') ? 'O que eu escrevi sobre carreira?' : 'Minha rotina de amanhã', 'Ajuda'];
  return `<div class="as-empty">${modOn('assistant') ? personaPicker() : ''}<div class="as-orb">${ic('sparkle', 26)}</div><h2 style="font-size:22px">Oi, ${esc(firstName())}. Em que posso ajudar?</h2>
    <p class="small muted mt8" style="max-width:440px;margin-inline:auto">${AS.ai && AS.ai.ai_connected ? 'Eu te mostro como o app funciona e o que fazer agora, consulto seus dados, crio metas, hábitos, lembretes e o resto, e marco o que você fez. Pode pedir do seu jeito e mandar fotos e PDFs.' : 'Eu consulto seus dados e respondo, crio lembretes e anoto ideias. Por enquanto sem IA: entendo frases comuns em português.'}</p>
    <div class="row wrap mt16" style="gap:8px;justify-content:center">${ex.map(s => `<button class="chip" data-a="asSuggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
}
function drawMsgs() {
  const box = $('#asMsgs'); if (!box) return;
  box.innerHTML = AS.msgs.length ? AS.msgs.map(msgHtml).join('') + (AS.busy ? `<div class="as-row">${asAv()}<div class="as-b"><span class="as-dots"><i></i><i></i><i></i></span> <small id="asStatus" class="muted">${AS.status ? esc(AS.status) + '…' : ''}</small></div></div>` : '') : emptyChat();
  animateWords(box);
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
    <div class="col mt12" style="gap:4px">${convs.length ? convs.map(c => `<div class="as-conv ${c.id === AS.cid ? 'on' : ''}"><button data-a="asOpen" data-id="${c.id}" style="flex:1;min-width:0;text-align:left"><div class="small lbl" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.persona ? `<span title="${esc(c.persona.name)}">${c.persona.icon ? esc(c.persona.icon) : ic('sparkle', 12)}</span> ` : ''}${esc(c.title)}</div><div class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.last_message)}</div></button><button class="iconbtn" data-a="asDel" data-id="${c.id}" aria-label="Apagar conversa">${ic('trash', 13)}</button></div>`).join('') : '<div class="small muted">Nenhuma conversa ainda.</div>'}</div>`;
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
// fotos e prints ficam leves antes de subir (o servidor na AWS recebe até ~6 MB por chamada)
const MAX_UP = 4 * 1048576;
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp|bmp)$/.test(file.type) || file.size < 450 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
const tooBig = f => !/^image\//.test(f.type) ? f.size > MAX_UP : f.size > 25 * 1048576;
async function asUpload(file, mime = file.type || 'application/octet-stream', name = file.name || 'arquivo') {
  if (/^image\//.test(mime)) { file = await shrinkImage(file); mime = file.type || mime; name = file.name || name; }
  if (file.size > MAX_UP) throw new Error('o arquivo passa de 4 MB');
  const res = await fetch(BASE + '/api/assistant/attachments', { method: 'POST', headers: { 'Content-Type': mime, 'X-Filename': encodeURIComponent(name), Authorization: 'Bearer ' + localStorage.getItem(TOKEN_KEY) }, body: file });
  const j = await res.json(); if (!res.ok) throw new Error(j.error?.message || 'falhou');
  return j.data;
}
/* Finanças → Lançar extrato: sobe o print e manda para a IA numa conversa nova, o mesmo caminho do chat */
document.addEventListener('change', async e => {
  if (e.target.dataset.c !== 'finStatement' || !e.target.files.length) return;
  const files = [...e.target.files].slice(0, 10); e.target.value = '';
  if (!modOn('assistant')) return toast('Ligue o Assistente em Perfil → Módulos: é a IA dele que lê o extrato.', 'bad');
  if (files.some(tooBig)) return toast('Cada PDF ou arquivo pode ter até 4 MB (fotos são reduzidas sozinhas).', 'bad');
  const ai = await api('GET', '/api/assistant').catch(() => null);
  if (!ai || !ai.ai_connected) return toast('Ler o extrato precisa da IA ligada. Sem ela, use Nova entrada.', 'bad');
  const m = openModal(`${mhead('Lançando o extrato', files.length > 1 ? `${files.length} arquivos` : esc(files[0].name))}<div class="row mt8" style="gap:12px"><i class="spin"></i><span class="muted">Lendo cada linha e lançando. Pode levar um minuto.</span></div>`);
  try {
    const ids = []; for (const f of files) ids.push((await asUpload(f)).id);
    const r = await api('POST', '/api/assistant/messages', { content: 'Lança esse extrato nas minhas finanças.', attachment_ids: ids });
    showEffects(r.effects); AS.convs = null; refreshQuiet();
    if (m.isConnected) m.innerHTML = `${mhead('Extrato lido')}<div class="md as-b" style="max-height:55vh;overflow:auto">${asMd(r.data.reply.content)}</div><div class="row mt16" style="justify-content:flex-end;gap:8px"><button class="btn" data-a="finStmtChat" data-id="${r.data.conversation_id}">Continuar no Assistente</button><button class="btn pri" data-a="close">Fechar</button></div>`;
    else toast('Extrato lido. A conversa está no Assistente.');
  } catch (err) { if (m.isConnected) closeModal(); toast(esc(err.message), 'bad'); }
});
/* Escanear (Notas e Diário): sobe as fotos e a IA devolve só o texto; nada é gravado até a pessoa guardar */
async function scanPages(fileList, kind) {
  const files = [...fileList].slice(0, 10);
  if (!files.length) return null;
  if (!modOn('assistant')) { toast('Ligue o Assistente em Perfil → Módulos: é a IA dele que lê a página.', 'bad'); return null; }
  if (files.some(tooBig)) { toast('Cada PDF pode ter até 4 MB (fotos são reduzidas sozinhas).', 'bad'); return null; }
  const ai = await api('GET', '/api/assistant').catch(() => null);
  if (!ai || !ai.ai_connected) { toast('Escanear precisa da IA ligada.', 'bad'); return null; }
  const ids = []; for (const f of files) ids.push((await asUpload(f)).id);
  return (await api('POST', '/api/assistant/transcribe', { attachment_ids: ids, kind })).data;
}
const scanBtn = (c, label = 'Escanear', cls = 'btn') => modOn('assistant') ? `<label class="${cls}" title="Foto ou PDF de uma página: a IA transcreve o texto">${ic('image', 16)} ${label}<input type="file" accept="image/*,application/pdf" multiple data-c="${c}" hidden></label>` : '';
document.addEventListener('change', async e => {
  if (e.target.dataset.c !== 'noteScan' || !e.target.files.length) return;
  const files = [...e.target.files]; e.target.value = '';
  const m = openModal(`${mhead('Escaneando', files.length > 1 ? `${files.length} páginas` : esc(files[0].name))}<div class="row mt8" style="gap:12px"><i class="spin"></i><span class="muted">A IA está lendo a página. Leva alguns segundos.</span></div>`);
  try {
    const r = await scanPages(files, 'note'); if (!r) { if (m.isConnected) closeModal(); return; }
    const n = await api('POST', '/api/notes', { title: r.title || 'Página escaneada', body: r.text, folder: UI.n.folder || '' });
    if (m.isConnected) closeModal();
    Object.assign(UI.n, { sel: n.data.id, note: n.data, mode: 'edit', view: 'list', list: null }); await notesLoad(true); go('notes');
    toast('Nota criada a partir da página. Confira o texto.');
  } catch (err) { if (m.isConnected) closeModal(); toast(esc(err.message), 'bad'); }
});
// Diário → Escanear página: a transcrição entra no fim do texto do editor aberto, e a pessoa revisa antes de salvar
document.addEventListener('change', async e => {
  if (e.target.dataset.c !== 'diaryScan' || !e.target.files.length) return;
  const files = [...e.target.files], m = e.target.closest('.modal'), box = e.target.closest('#dscan'); e.target.value = '';
  const ta = m && m.querySelector('[name=text]'); if (!ta || !box) return;
  box.style.display = 'none'; box.insertAdjacentHTML('afterend', '<span id="dscanBusy" class="row small muted" style="gap:8px"><i class="spin"></i> Lendo a página…</span>');
  try { const r = await scanPages(files, 'diary'); if (r && ta.isConnected) { ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + r.text; ta.focus(); toast('Página transcrita. Confira o texto antes de salvar.'); } }
  catch (err) { toast(esc(err.message), 'bad'); }
  finally { box.style.display = ''; m.querySelector('#dscanBusy')?.remove(); }
});
A.finStmtChat = async el => { closeModal(); Object.assign(AS, { loadedFor: S.apiUser.id, convs: null, drawer: null, files: [] }); await asOpen(el.dataset.id); go('assistant'); setTimeout(asScroll, 80); };
async function asAddFiles(list) {
  for (const file of [...list].slice(0, 10 - AS.files.length)) {
    if (tooBig(file)) { toast(`${esc(file.name)} passa de 4 MB.`, 'bad'); continue; }
    const f = { name: file.name || 'arquivo', mime: file.type || 'application/octet-stream', size: file.size, status: 'up', preview: /^image\//.test(file.type) ? URL.createObjectURL(file) : null };
    AS.files.push(f); drawFiles();
    try {
      const d = await asUpload(file, f.mime, f.name);
      Object.assign(f, { id: d.id, url: d.url, status: 'ok' });
    } catch (e) { f.status = 'err'; toast('Não consegui subir ' + esc(f.name) + ': ' + esc(e.message), 'bad'); }
    drawFiles();
  }
}

ROUTES.assistant = () => {
  // outra conta: zera tudo (a persona escolhida em Personas → Conversar vale só na primeira vez desta conta)
  if (AS.loadedFor !== S.apiUser.id) { const keep = AS.loadedFor === null ? AS.persona : null; AS.loadedFor = S.apiUser.id; AS.convs = null; AS.cid = null; AS.msgs = []; AS.files = []; AS.personas = null; AS.persona = keep; }
  if (AS.personas === null) { AS.personas = []; api('GET', '/api/personas').then(r => { AS.personas = r; if (route() === 'assistant') { render(); } }).catch(() => { }); }
  if (AS.convs === null) { AS.convs = []; asLoadConvs().then(() => { if (route() === 'assistant') drawSide(); }); }
  if (!AS.ai) { AS.ai = {}; api('GET', '/api/assistant').then(r => { AS.ai = r; if (route() === 'assistant' && !AS.msgs.length) drawMsgs(); }).catch(() => { }); }
  if (/voz=1/.test(location.hash)) setTimeout(() => { history.replaceState(null, '', '#/assistant'); A.asVoice(); }, 300);
  if (AS.pending) { const t = AS.pending; AS.pending = null; setTimeout(() => { AS.cid = null; AS.msgs = []; drawMsgs(); asSend(t); }, 0); } // veio da barra "Fale com o Forja" do Início: conversa nova
  else if (modOn('assistant') && !AS.persona && !AS.cid && !AS.msgs.length) rtKick();
  const n = pendingRem().length, title = AS.cid ? ((AS.convs || []).find(c => c.id === AS.cid) || {}).title : '', per = asPersona();
  const full = AS.full;
  return `<div class="as-wrap${full ? ' as-full' : ''}">
    <div class="as-top">
      <button class="as-corner" data-a="asDrawer" data-d="hist" title="Conversas">${ic('history', 17)}<span>Conversas</span></button>
      <div class="as-title"><span class="eyebrow">${per ? `${per.icon ? esc(per.icon) + ' ' : ''}${esc(per.name)}` : 'Assistente'}</span>${title ? `<span class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title)}</span>` : ''}</div>
      <div class="row" style="gap:6px">
        <button class="as-corner" data-a="asFull" title="${full ? 'Sair da tela cheia (Esc)' : 'Tela cheia'}" aria-label="${full ? 'Sair da tela cheia' : 'Tela cheia'}" aria-pressed="${!!full}">${ic(full ? 'shrink' : 'expand', 17)}</button>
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
          <textarea id="asInput" class="input" rows="1" placeholder="${innerWidth < 760 ? 'Mensagem…' : per ? `Mensagem para ${esc(per.name)}…` : 'Pergunte, peça um lembrete ou anexe um arquivo…'}" aria-label="Mensagem"></textarea>
          ${canDictate() ? `<button class="iconbtn as-mic" data-a="asDictate" aria-label="Ditar">${ic('mic', 18)}</button>` : ''}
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
  document.body.classList.toggle('r-assist', route() === 'assistant');
  if (route() !== 'assistant' || !S || !S.onboarded) return;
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
A.asNew = () => { const p = asPersona(); AS.persona = p && !p.deleted ? p.id : null; AS.cid = null; AS.msgs = []; AS.drawer = null; render(); $('#asInput')?.focus(); }; // a conversa nova continua com a mesma persona
A.asPersona = el => { AS.persona = el.dataset.id || null; render(); $('#asInput')?.focus(); };
A.asOpen = el => { AS.drawer = null; asOpen(el.dataset.id); };
A.asDel = async el => { if (!confirm('Apagar esta conversa e os anexos dela?')) return; await api('DELETE', '/api/assistant/conversations/' + el.dataset.id); if (AS.cid === el.dataset.id) { AS.cid = null; AS.msgs = []; } await asLoadConvs(); render(); };
A.asDrawer = el => { AS.drawer = el.dataset.d || null; render(); if (AS.drawer === 'rem') setTimeout(() => $('#remNew')?.focus(), 50); };
A.asRemOpen = () => { AS.drawer = 'rem'; if (route() === 'assistant') render(); else go('assistant'); };
A.asAttach = () => $('#asFile')?.click();
A.asFileDel = el => { AS.files.splice(+el.dataset.i, 1); drawFiles(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && AS.drawer && route() === 'assistant' && !TOUR?.on) { AS.drawer = null; render(); } });

/* ---------- lembretes ---------- */
A.remAdd = async () => { const i = $('#remNew'); const v = i && i.value.trim(); if (!v) return; await act('POST', '/api/reminders', { text: v }, 'Lembrete criado'); };
A.remDone = el => act('POST', `/api/reminders/${el.dataset.id}/done`, null, 'Feito');
A.remUndo = el => act('POST', `/api/reminders/${el.dataset.id}/undone`, null, 'Voltou para pendente');
A.remDel = el => act('DELETE', `/api/reminders/${el.dataset.id}`, null, 'Lembrete apagado');
A.remPerm = async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificações ativadas' : 'Notificações não permitidas'); render(); };
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'remNew') { e.preventDefault(); A.remAdd(); } });

// aviso dos lembretes que venceram (enquanto o app está aberto)
async function notifyDue() {
  if (!S || !S.reminders || !modOn('assistant')) return;
  const due = S.reminders.filter(r => !r.done_at && !r.notified_at && r.due_ts && r.due_ts <= Date.now());
  for (const r of due) {
    r.notified_at = new Date().toISOString();
    sound('badge', true);
    toast(`${ic('bell', 16)} <span><b>Lembrete:</b> ${esc(r.text)}</span>`);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { const reg = await navigator.serviceWorker?.getRegistration(); reg ? reg.showNotification('Forja · Lembrete', { body: r.text, icon: '/icon-192.png', tag: r.id }) : new Notification('Forja · Lembrete', { body: r.text, icon: '/icon-192.png' }); } catch { }
    }
    if (VOICE.on) speak(`Lembrete: ${r.text}`);
    api('POST', `/api/reminders/${r.id}/notified`, null, { quiet: true }).catch(() => {});
  }
  if (due.length && route() === 'assistant') drawSide();
}
setInterval(notifyDue, 15000);
setInterval(() => { if (S && modOn('assistant') && document.visibilityState === 'visible') api('GET', '/api/reminders?status=all', null, { quiet: true }).then(rs => { const keep = (S.reminders || []).filter(x => x.done_at && Date.now() - Date.parse(x.done_at) < 864e5); S.reminders = rs.filter(r => !r.done_at).concat(keep); notifyDue(); }).catch(() => {}); }, 60000);

/* ---------- voz: ouvir e falar ficam em voz.js ---------- */


/* ---------- roteiro do dia: a Forja abre o dia sozinha, uma vez ----------
   Na primeira vez do dia que a pessoa abre o Assistente ou o modo voz, o servidor cria uma conversa que começa pelo
   roteiro (POST /api/assistant/roteiro/start; nas outras vezes do dia ele devolve started: false). Uma promessa por dia:
   o chat mostra a mensagem e o modo voz, se foi ele que abriu agora, fala. */
const RT = { day: null, p: null, at: 0, spoken: false };
function rtKick() {
  const d = today();
  if (RT.day === d) return RT.p;
  RT.day = d; RT.spoken = false;
  RT.p = api('POST', '/api/assistant/roteiro/start', {}, { quiet: true }).then(j => {
    const r = j && j.data !== undefined && j.effects ? j.data : j;
    if (!r || !r.started) return null;
    RT.at = Date.now();
    AS.convs = [r.conversation, ...(AS.convs || []).filter(c => c.id !== r.conversation.id)];
    // só toma a tela se a pessoa ainda não começou outra conversa
    if (!AS.cid && !AS.msgs.length && !AS.persona) { AS.cid = r.conversation.id; AS.msgs = [r.message]; if (route() === 'assistant') render(); }
    return r.message;
  }).catch(() => null);
  return RT.p;
}
/* ---------- tela cheia do chat ----------
   O chat cobre o app (classe as-full): sem barra lateral, sem barra de baixo, só a conversa.
   Também pede a tela cheia do navegador quando há suporte, como as Notas (views6.js). Esc sai. */
function asFullRender() {
  const i = $('#asInput'), had = i && document.activeElement === i, txt = i ? i.value : '';
  render();
  const n = $('#asInput'); if (n) { n.value = txt; if (had || AS.full) n.focus(); }
}
function asFsExit() {
  if (!AS.fs) return; AS.fs = false;
  if (fsEl()) { const ex = document.exitFullscreen || document.webkitExitFullscreen, p = ex && ex.call(document); if (p && p.catch) p.catch(() => {}); }
}
A.asFull = () => {
  if (AS.full) { AS.full = false; asFsExit(); return asFullRender(); }
  const d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen; // pedido ainda dentro do toque
  if (req && !fsEl()) { AS.fs = true; try { const p = req.call(d); if (p && p.catch) p.catch(() => { AS.fs = false; }); } catch { AS.fs = false; } }
  AS.full = true; asFullRender();
};
// Esc do navegador sai da tela cheia dele: o chat sai junto
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { if (!fsEl() && AS.fs) { AS.fs = false; if (AS.full && route() === 'assistant') { AS.full = false; asFullRender(); } } }));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && AS.full && route() === 'assistant' && !AS.drawer && !$('#overlay') && !$('#more') && !(typeof VOICE !== 'undefined' && VOICE.on)) A.asFull(); });
window.addEventListener('hashchange', () => { if (AS.full && route() !== 'assistant') { AS.full = false; asFsExit(); } });
