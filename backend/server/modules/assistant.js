// Módulo assistant. Assistente (chat e voz) e lembretes.
// Com FORJA_LLM_KEY (ou FORJA_LLM_URL), quem responde é a IA (agent/brain-ai.js), com três ferramentas: consultar,
// criar e marcar_feito (agent/essenciais.js). Sem ela, o cérebro local, com as ferramentas de /api/assistant/tools,
// que também servem para agentes externos via curl.
const route = require('../app').moduleRoute('assistant');
const { db } = require('../db');
const { langNow } = require('../lang');
const E = require('../engine');
const { uid, pick, bad, notFound, HttpError } = require('../util');
const tools = require('../agent/tools');
const { parseWhen, describeWhen } = require('../agent/when');
const brain = require('../agent/brain-ai');
const personas = require('../agent/personas');
const guia = require('../agent/guia');
const fonemas = require('../voz/fonemas');
const crypto = require('crypto');
const { saveNow, loadMedia } = require('../app');
const MAX_FILE = 4 * 1024 * 1024; // leve de propósito: na AWS cada chamada aceita até ~6 MB (o app reduz as fotos antes)
const attachmentOf = r => ({ id: r.id, name: r.name || 'arquivo', mime: r.mime, size: r.size, url: `/media/${r.id}` });

const J = s => { try { return JSON.parse(s); } catch { return {}; } };
const short = v => { const s = JSON.stringify(v ?? null); return s.length > 600 ? s.slice(0, 600) + '…' : s; }; // resultado da ferramenta guardado na conversa (a IA relê no histórico)
const iso = t => t ? new Date(t).toISOString() : null;
const msg = r => ({ id: r.id, role: r.role, content: r.content, created_at: iso(r.created_at), ...J(r.meta) });
const personaOf = r => r.persona_id ? personas.brief(db.prepare('SELECT id, name, icon FROM personas WHERE id=?').get(r.persona_id)) || { id: r.persona_id, name: 'Persona apagada', icon: '', deleted: true } : null;
const conv = r => ({ id: r.id, title: r.title, persona: personaOf(r), created_at: iso(r.created_at), updated_at: iso(r.updated_at), last_message: db.prepare('SELECT content FROM chat_messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 1').get(r.id)?.content?.slice(0, 120) || '' });
const ownConv = (u, id) => { const r = db.prepare('SELECT * FROM chat_conversations WHERE id=? AND user_id=?').get(id, u.id); if (!r) throw notFound('Conversation'); return r; };
const reminder = (u, r) => ({ id: r.id, text: r.text, due_at: iso(r.due_at), due_ts: r.due_at, when: describeWhen(r.due_at, u.settings.timezone), overdue: !!r.due_at && !r.done_at && r.due_at < Date.now(), source: r.source, notified_at: iso(r.notified_at), done_at: iso(r.done_at), created_at: iso(r.created_at) });
const ownRem = (u, id) => { const r = db.prepare('SELECT * FROM reminders WHERE id=? AND user_id=?').get(id, u.id); if (!r) throw notFound('Reminder'); return r; };
const needModule = u => { if (!E.moduleOn(u, 'assistant')) throw new HttpError(409, 'module_disabled', 'The "assistant" module is turned off. Turn it on with PUT /api/modules/assistente {"enabled":true}'); };

/* ---------- conversa ---------- */
route('GET', '/api/assistant', { tag: 'Assistant', summary: 'Como o assistente funciona agora: se a IA está ligada (e qual modelo) ou se responde o cérebro local, quantas ferramentas ele tem e o limite de tokens da conversa.' }, ({ u }) => {
  const ai = brain.status();
  return { brain: brain.name, ai_connected: ai.connected, model: ai.model, provider: ai.provider, tools: ai.connected ? brain.toolCount(u) : tools.definitions(u).length, context_limit: ai.connected ? require('../agent/contexto').limit() : null, enabled: E.moduleOn(u, 'assistant'), note: ai.connected ? 'A IA entende o pedido, lê fotos e PDFs anexados, consulta seus dados, cria e marca como feito, e explica como usar o app. Editar e apagar ficam nas telas. Conversas longas viram resumo para caber no limite. Se ela falhar, responde o cérebro local.' : 'Sem IA plugada: o cérebro local entende frases comuns em português e usa as ferramentas para consultar e mudar seus dados.' };
});
route('GET', '/api/assistant/conversations', { tag: 'Assistant', summary: 'Conversas, da mais recente para a mais antiga.' }, ({ u }) => db.prepare('SELECT * FROM chat_conversations WHERE user_id=? ORDER BY updated_at DESC').all(u.id).map(conv));
route('POST', '/api/assistant/conversations', { tag: 'Assistant', summary: 'Abre uma conversa nova (vazia). persona_id (de GET /api/personas) faz a conversa ser com essa persona; sem ele, é com o Sigo, o assistente do app. A persona não muda depois.', body: { title: 'Planejamento da semana', persona_id: null }, status: 201 }, ({ u, body }) => {
  const b = pick(body, { title: 'string', persona_id: 'string' }), id = uid(), now = Date.now();
  if (b.persona_id) personas.own(u, b.persona_id);
  db.prepare('INSERT INTO chat_conversations (id,user_id,title,persona_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(id, u.id, b.title || 'Nova conversa', b.persona_id || null, now, now);
  return conv(ownConv(u, id));
});
// roteiro do dia: o que se faz todo dia, com o que está feito e o que falta (agent/guia.js)
route('GET', '/api/assistant/roteiro', { tag: 'Assistant', summary: 'Roteiro de hoje: o que se faz todo dia (checklist, ações de metas com prazo até hoje, diário, rotina e revisão de recaída), em ordem de horário, com done true (feito), false (falta) ou null (sem como conferir), o próximo item e o bloco da rotina de agora. É o mesmo roteiro que o Sigo usa para guiar.' }, ({ u }) => guia.roteiro(u));
route('POST', '/api/assistant/roteiro/start', { tag: 'Assistant', summary: 'Abre o dia: na primeira chamada do dia, cria uma conversa com o Sigo que começa pela mensagem do roteiro (sem chamar a IA) e devolve a conversa e a mensagem. Nas outras chamadas do mesmo dia, devolve {"started": false}. O app chama ao abrir o Assistente ou o modo voz.', body: {}, status: 200 }, ({ u }) => {
  needModule(u);
  const t = E.today(u);
  if (u.settings.roteiro_day === t) return { started: false };
  u.settings.roteiro_day = t; E.saveSettings(u);
  const a = guia.abertura(u), id = uid(), mid = uid(), now = Date.now();
  db.prepare('INSERT INTO chat_conversations (id,user_id,title,persona_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(id, u.id, 'Roteiro de hoje', null, now, now);
  db.prepare('INSERT INTO chat_messages (id,user_id,conversation_id,role,content,meta,created_at) VALUES (?,?,?,?,?,?,?)').run(mid, u.id, id, 'assistant', a.text, JSON.stringify({ intent: 'roteiro', brain: 'local', tools: [], suggestions: a.suggestions, created: [], links: [] }), now);
  return { started: true, conversation: conv(ownConv(u, id)), message: msg(db.prepare('SELECT * FROM chat_messages WHERE id=?').get(mid)) };
});
route('GET', '/api/assistant/conversations/:id', { tag: 'Assistant', summary: 'Uma conversa com todas as mensagens.' }, ({ u, params }) => ({ ...conv(ownConv(u, params.id)), messages: db.prepare('SELECT * FROM chat_messages WHERE conversation_id=? ORDER BY created_at').all(params.id).map(msg) }));
route('PATCH', '/api/assistant/conversations/:id', { tag: 'Assistant', summary: 'Renomeia a conversa.', body: { title: 'Ideias de carreira' } }, ({ u, params, body }) => {
  ownConv(u, params.id); const b = pick(body, { title: 'string!' });
  db.prepare('UPDATE chat_conversations SET title=? WHERE id=?').run(b.title.slice(0, 80), params.id); return conv(ownConv(u, params.id));
});
route('DELETE', '/api/assistant/conversations/:id', { tag: 'Assistant', summary: 'Apaga a conversa, as mensagens e os anexos dela.' }, ({ u, params }) => {
  ownConv(u, params.id);
  db.prepare('SELECT meta FROM chat_messages WHERE conversation_id=?').all(params.id).forEach(m => (J(m.meta).attachments || []).forEach(a => db.prepare("DELETE FROM media WHERE id=? AND user_id=? AND kind='chat'").run(a.id, u.id)));
  db.prepare('DELETE FROM chat_conversations WHERE id=?').run(params.id); return { deleted: params.id };
});

route('POST', '/api/assistant/messages', { tag: 'Assistant', async: true, summary: 'Manda uma mensagem e recebe a resposta. Com stream=true a resposta vem em NDJSON, uma linha por evento: start, tool (cada ferramenta que a IA usa), ping (a cada 10 s), done (o mesmo { data, effects } do modo normal) ou error. Sem conversation_id, abre uma conversa nova, com o Sigo ou com a persona de persona_id (GET /api/personas). voice=true pede resposta curta, boa para ouvir, e a resposta traz reply.speech (frases com fonemas para a voz do aparelho). attachment_ids anexa arquivos enviados antes em /api/assistant/attachments (content pode ficar vazio); com a IA ligada, ela lê fotos, PDFs e arquivos de texto. A resposta diz quem respondeu (brain: ai ou local), quais ferramentas foram usadas e o que foi criado (lembretes, notas).', body: { content: 'Me lembra de ligar pro dentista amanhã às 10h', conversation_id: null, persona_id: null, voice: false, attachment_ids: [] } }, async ({ u, ctx, body, req, res }) => {
  needModule(u);
  await loadMedia(body.attachment_ids);
  if (!body.stream) return answer(u, ctx, body, req);
  // streaming: a resposta da IA pode passar de 60 s, e o CloudFront só espera 60 s sem receber nada
  res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const ev = o => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
  ev({ type: 'start' });
  const ping = setInterval(() => ev({ type: 'ping' }), 10000);
  try {
    const data = await answer(u, ctx, body, req, ev);
    await saveNow();
    ev({ type: 'done', data, effects: E.effects(ctx) });
  } catch (e) {
    ev({ type: 'error', error: { code: e.code || 'internal_error', message: e.message } });
    throw e;
  } finally { clearInterval(ping); res.end(); }
});
async function answer(u, ctx, body, req, onEvent) {
  const b = pick(body, { content: 'string', conversation_id: 'string', persona_id: 'string', voice: 'bool', attachment_ids: 'array', stream: 'bool' }), now = Date.now();
  const atts = loadAttachments(u, b.attachment_ids); b.content = b.content || '';
  if (!b.content.trim() && !atts.length) throw bad('Send content or attachment_ids');
  let cid = b.conversation_id;
  // a persona vem da conversa (ou de persona_id, na conversa nova); apagada, a conversa fica só para leitura
  const pid = cid ? ownConv(u, cid).persona_id : b.persona_id || null;
  const persona = pid ? personas.load(u, pid) : null;
  if (pid && !persona) throw cid ? new HttpError(409, 'persona_deleted', 'The persona of this conversation was deleted. Start a new conversation.') : notFound('Persona');
  const userMsg = { id: uid(), role: 'user', content: b.content.slice(0, 4000) };
  db.transaction(() => {
    if (!cid) { const t = b.content.trim() || atts.map(a => a.name).join(', '); cid = uid(); db.prepare('INSERT INTO chat_conversations (id,user_id,title,persona_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(cid, u.id, t.slice(0, 48) + (t.length > 48 ? '…' : ''), pid, now, now); }
    db.prepare('INSERT INTO chat_messages (id,user_id,conversation_id,role,content,meta,created_at) VALUES (?,?,?,?,?,?,?)').run(userMsg.id, u.id, cid, 'user', userMsg.content, JSON.stringify({ voice: !!b.voice, ...(atts.length ? { attachments: atts } : {}) }), now);
  })();
  await saveNow(); // na AWS, grava já a mensagem da pessoa: se a IA demorar, ela não se perde
  // a IA pode levar alguns segundos: as ferramentas que ela chama gravam cada uma na sua transação
  // a IA chama a própria API com o token da pessoa (call_api), no endereço em que esta requisição chegou
  const host = String(req.socket.localAddress || '127.0.0.1').replace(/^::ffff:/, ''), api = { auth: req.headers.authorization, base: `http://${host.includes(':') ? `[${host}]` : host}:${req.socket.localPort}`, ctx: require('../db').als.getStore()?.key };
  const out = await brain.respond({ onEvent, u, ctx, text: b.content, voice: !!b.voice, source: b.voice ? 'voice' : 'chat', attachments: atts, conversation_id: cid, message_id: userMsg.id, api, persona });
  const meta = { intent: out.intent, brain: out.brain || 'local', ...(out.model ? { model: out.model } : {}), ...(out.ai_error ? { ai_error: out.ai_error } : {}), ...(out.context ? { context: out.context } : {}), tools: (out.tools || []).map(t => ({ name: t.name, args: t.args, result: short(t.result) })), suggestions: out.suggestions || [], created: out.created || [], links: out.links || [] };
  const aId = uid(), at = Math.max(Date.now(), now + 1);
  db.transaction(() => {
    db.prepare('INSERT INTO chat_messages (id,user_id,conversation_id,role,content,meta,created_at) VALUES (?,?,?,?,?,?,?)').run(aId, u.id, cid, 'assistant', out.text, JSON.stringify(meta), at);
    db.prepare('UPDATE chat_conversations SET updated_at=? WHERE id=?').run(at, cid);
  })();
  const reply = msg(db.prepare('SELECT * FROM chat_messages WHERE id=?').get(aId));
  if (b.voice && fonemas.ready()) reply.speech = fonemas.speech(out.text, langNow()); // frases + fonemas: o aparelho já começa a falar
  return { conversation_id: cid, message: msg(db.prepare('SELECT * FROM chat_messages WHERE id=?').get(userMsg.id)), reply };
}

/* ---------- anexos ---------- */
route('POST', '/api/assistant/attachments', { tag: 'Assistant', raw: '6mb', status: 201, summary: 'Envia um arquivo (até 4 MB; o app reduz fotos antes de enviar) para anexar numa mensagem: corpo binário, com Content-Type do arquivo e o nome em X-Filename. Devolve o id para usar em attachment_ids. Ex.: curl --data-binary @foto.jpg -H "Content-Type: image/jpeg" -H "X-Filename: foto.jpg".' }, ({ u, req }) => {
  needModule(u);
  const buf = req.body; if (!Buffer.isBuffer(buf) || !buf.length) throw bad('Send the file as the raw request body');
  if (buf.length > MAX_FILE) throw new HttpError(413, 'too_large', 'File is larger than 4 MB');
  const mime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase() || 'application/octet-stream';
  let name = 'arquivo'; try { name = decodeURIComponent(String(req.headers['x-filename'] || 'arquivo')); } catch { }
  name = name.replace(/[\/\\\0]/g, '_').slice(0, 160);
  const id = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO media (id,user_id,kind,mime,data,created_at,name) VALUES (?,?,?,?,?,?,?)').run(id, u.id, 'chat', mime, buf, Date.now(), name);
  return { id, name, mime, size: buf.length, url: `/media/${id}` };
});
const loadAttachments = (u, ids) => (ids || []).slice(0, 10).map(id => {
  const r = db.prepare("SELECT id, name, mime, length(data) size FROM media WHERE id=? AND user_id=? AND kind='chat'").get(String(id), u.id);
  if (!r) throw bad(`Unknown attachment: ${id}`); return attachmentOf(r);
});

/* ---------- escanear (Notas e Diário) ---------- */
route('POST', '/api/assistant/transcribe', { tag: 'Assistant', async: true, summary: 'Escanear: transcreve fotos ou PDFs de páginas (caderno, papel, print), enviados antes em /api/assistant/attachments, e devolve o texto sem gravar nada. kind: note (Markdown, com título sugerido) ou diary (texto simples, sem título). Precisa da IA ligada. Os anexos são apagados depois da leitura. Para guardar: POST /api/notes ou PUT /api/diary/:day.', body: { attachment_ids: ['ID_DO_ANEXO'], kind: 'note' } }, async ({ u, body }) => {
  needModule(u);
  const b = pick(body, { attachment_ids: 'array!', kind: 'string' }), kind = b.kind === 'diary' ? 'diary' : 'note';
  if (!b.attachment_ids.length) throw bad('attachment_ids is empty');
  await loadMedia(b.attachment_ids);
  const atts = loadAttachments(u, b.attachment_ids);
  if (!brain.status().connected) throw new HttpError(409, 'ai_off', 'Escanear precisa da IA ligada.');
  try { return { kind, ...await require('../agent/transcrever').transcribe(u, atts, kind) }; }
  catch (e) { if (e.code === 'no_text') throw new HttpError(422, 'no_text', e.message); throw new HttpError(502, 'ai_failed', 'A IA não conseguiu ler agora: ' + e.message); }
  finally { db.transaction(() => atts.forEach(a => db.prepare("DELETE FROM media WHERE id=? AND user_id=? AND kind='chat'").run(a.id, u.id)))(); }
});

/* ---------- ferramentas (as mesmas da IA, para agentes externos) ---------- */
route('GET', '/api/assistant/tools', { tag: 'Assistant', summary: 'Ferramentas que o assistente usa, com parâmetros em JSON Schema (formato de "tool use"). Só aparecem as dos módulos ligados.' }, ({ u }) => tools.definitions(u));
route('POST', '/api/assistant/tools/:name', { tag: 'Assistant', summary: 'Executa uma ferramenta direto. Ex.: /api/assistant/tools/search_notes com {"query":"entrevista"}.', body: { query: 'entrevista' } }, ({ u, ctx, params, body }) => {
  try { return { tool: params.name, result: tools.run({ u, ctx, source: 'api' }, params.name, body || {}) }; }
  catch (e) { if (e.code === 'unknown_tool') throw notFound('Tool'); if (e.code === 'bad_request') throw bad(e.message); throw e; }
});

/* ---------- lembretes ---------- */
route('GET', '/api/reminders', { tag: 'Reminders', summary: 'Lembretes. status: pending (padrão), done ou all. due=1 traz só os que já venceram e ainda não foram avisados (o app usa para notificar).' }, ({ u, query }) => {
  const st = query.status || 'pending';
  let rows = db.prepare(`SELECT * FROM reminders WHERE user_id=? ${st === 'done' ? 'AND done_at IS NOT NULL' : st === 'all' ? '' : 'AND done_at IS NULL'} ORDER BY done_at IS NOT NULL, due_at IS NULL, due_at, created_at`).all(u.id);
  if (query.due) rows = rows.filter(r => r.due_at && r.due_at <= Date.now() && !r.notified_at && !r.done_at);
  return rows.map(r => reminder(u, r));
});
route('POST', '/api/reminders', { tag: 'Reminders', summary: 'Cria um lembrete. Mande due_at (ISO) ou "when" em português ("amanhã às 10h", "daqui a 20 minutos"). A data também pode vir dentro do texto.', body: { text: 'Pagar a fatura', when: 'dia 15 às 9h' }, status: 201 }, ({ u, body }) => {
  const b = pick(body, { text: 'string!', when: 'string', due_at: 'string', source: 'string' });
  let due = b.due_at ? Date.parse(b.due_at) : null, text = b.text;
  if (b.due_at && isNaN(due)) throw bad('due_at must be an ISO date');
  if (!b.due_at) { const p = parseWhen(`${b.text} ${b.when || ''}`, u.settings.timezone); due = p.due_at; text = p.text || b.text; if (b.when && !due) throw bad(`Could not understand "when": ${b.when}`); }
  const id = uid(); db.prepare('INSERT INTO reminders (id,user_id,text,due_at,source,created_at) VALUES (?,?,?,?,?,?)').run(id, u.id, text, due, b.source || 'app', Date.now());
  return reminder(u, ownRem(u, id));
});
route('PATCH', '/api/reminders/:id', { tag: 'Reminders', summary: 'Edita texto ou horário (due_at ISO, when em português, ou due_at null para tirar a hora).', body: { when: 'sexta às 18h' } }, ({ u, params, body }) => {
  const r = ownRem(u, params.id), b = pick(body, { text: 'string', when: 'string', due_at: 'any' });
  let due = r.due_at;
  if (body.due_at === null) due = null; else if (b.due_at) { due = Date.parse(b.due_at); if (isNaN(due)) throw bad('due_at must be an ISO date'); }
  else if (b.when) { due = parseWhen(b.when, u.settings.timezone).due_at; if (!due) throw bad(`Could not understand "when": ${b.when}`); }
  db.prepare('UPDATE reminders SET text=?, due_at=?, notified_at=CASE WHEN ? THEN NULL ELSE notified_at END WHERE id=?').run(b.text || r.text, due, due !== r.due_at ? 1 : 0, r.id);
  return reminder(u, ownRem(u, r.id));
});
route('POST', '/api/reminders/:id/done', { tag: 'Reminders', summary: 'Marca como feito.' }, ({ u, params }) => { ownRem(u, params.id); db.prepare('UPDATE reminders SET done_at=? WHERE id=?').run(Date.now(), params.id); return reminder(u, ownRem(u, params.id)); });
route('POST', '/api/reminders/:id/undone', { tag: 'Reminders', summary: 'Volta para pendente.' }, ({ u, params }) => { ownRem(u, params.id); db.prepare('UPDATE reminders SET done_at=NULL WHERE id=?').run(params.id); return reminder(u, ownRem(u, params.id)); });
route('POST', '/api/reminders/:id/notified', { tag: 'Reminders', summary: 'Registra que o app já avisou (evita aviso repetido em outro aparelho).' }, ({ u, params }) => { ownRem(u, params.id); db.prepare('UPDATE reminders SET notified_at=? WHERE id=?').run(Date.now(), params.id); return { id: params.id, notified: true }; });
route('POST', '/api/reminders/:id/snooze', { tag: 'Reminders', summary: 'Adia: minutes (padrão 10) a partir de agora.', body: { minutes: 10 } }, ({ u, params, body }) => {
  ownRem(u, params.id); const b = pick(body, { minutes: 'number' });
  db.prepare('UPDATE reminders SET due_at=?, notified_at=NULL WHERE id=?').run(Date.now() + (b.minutes || 10) * 60e3, params.id); return reminder(u, ownRem(u, params.id));
});
route('DELETE', '/api/reminders/:id', { tag: 'Reminders', summary: 'Apaga o lembrete.' }, ({ u, params }) => { ownRem(u, params.id); db.prepare('DELETE FROM reminders WHERE id=?').run(params.id); return { deleted: params.id }; });

module.exports = { reminder };
