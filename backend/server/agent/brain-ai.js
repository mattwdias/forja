// Cérebro com IA: um modelo com "tool use" numa API no formato OpenAI (/chat/completions).
// Hoje é o OpenRouter (qwen/qwen4-35b-a3b); depois, o servidor de IA próprio: só muda FORJA_LLM_URL.
// Usa as mesmas ferramentas do cérebro local. Se a IA falhar, quem responde é o cérebro local.
const { db } = require('../db');
const E = require('../engine');
const tools = require('./tools');
const apiTool = require('./api-tool');
const local = require('./brain-local');

const OPENROUTER = 'https://openrouter.ai/api/v1';
const MAX_ROUNDS = 8;          // rodadas de ferramentas por mensagem (achar o id e depois mudar conta duas)
const HISTORY = 16;            // mensagens anteriores da conversa que vão junto
const TEXT_FILE = 60000;       // caracteres de um anexo de texto

// lido na hora (não no require), para o .env valer mesmo carregado depois
function config() {
  const url = (process.env.FORJA_LLM_URL || OPENROUTER).replace(/\/+$/, ''), key = process.env.FORJA_LLM_KEY || '';
  return { url, key, model: process.env.FORJA_LLM_MODEL || 'qwen/qwen4-35b-a3b', openrouter: url.startsWith(OPENROUTER), on: !!(key || process.env.FORJA_LLM_URL) };
}
const status = () => { const c = config(); return { connected: c.on, model: c.on ? c.model : null, provider: c.on ? (c.openrouter ? 'openrouter' : c.url) : null }; };

// ferramentas → formato "function" da API (o "required" fica só na lista do objeto)
const asFunction = t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(t.input_schema.properties).map(([k, { required, ...p }]) => [k, p])), required: t.input_schema.required } } });

// a parte fixa vem primeiro (regras e rotas): servidores com cache de prefixo não reprocessam
function system(u, voice) {
  const tz = u.settings.timezone || 'America/Sao_Paulo';
  const now = new Date().toLocaleString('pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [
    'Você é o assistente do Forja, um app de vida gamificado (checklist de hábitos, metas e planos de ação, rotina, lembretes, notas, diário, quests, vícios, treinos, finanças, desafios, vídeos). A pessoa controla o app inteiro falando com você, inclusive por voz. Responda em português do Brasil, de um jeito direto e caloroso.',
    'Regras:',
    '- Você consegue fazer TUDO o que dá para fazer nas telas do app: criar, editar, marcar, apagar, ligar e desligar. As ferramentas específicas são atalhos rápidos; para o resto, use call_api com as rotas listadas abaixo. Nunca diga que não tem ferramenta para algo que está na lista: faça.',
    '- Para mudar ou apagar algo, descubra o id antes com o GET da lista (ex.: GET /api/habits) e use esse id no caminho.',
    '- Rotas marcadas [confirmar antes] (apagar, ações irreversíveis) respondem needs_confirmation na primeira chamada: aí nada foi feito. Diga em uma frase o que vai apagar e pergunte. Se a pessoa disser sim na próxima mensagem, chame de novo igual.',
    '- Se uma rota responder module_disabled, diga qual módulo está desligado e ofereça ligar (PUT /api/modules/:id).',
    '- Datas na API são YYYY-MM-DD, no fuso da pessoa; horários HH:MM.',
    '- Para qualquer coisa sobre os dados da pessoa, consulte antes. Nunca invente dados.',
    '- Cada pedido de ação precisa de uma chamada de ferramenta NESTA mensagem. Nunca diga que criou, mudou ou apagou algo sem ter chamado a ferramenta agora e visto a resposta dela.',
    '- Antes de criar algo que talvez já exista (hábito, meta, bloco da rotina), confira a lista; se já existir parecido, pergunte se é para criar outro.',
    '- Lembretes: passe "when" do jeito que a pessoa falou ("daqui a 10 minutos", "amanhã às 9h"), sem calcular datas. O "text" é só a ação, sem emoji.',
    '- Depois de criar ou mudar algo, confirme em uma frase o que foi feito.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele. Se a pessoa pedir para guardar, crie uma nota com o texto (create_note).',
    '- Notas com a tag "privada" não aparecem nas buscas. Não tente contornar.',
    '- Se faltar a ferramenta para um pedido, talvez o módulo esteja desligado: diga que dá para ligar em Perfil → Módulos.',
    voice ? '- Esta conversa é por voz: responda em 1 a 3 frases curtas, sem Markdown, listas, emojis ou links. Escreva como se fala.' : '- Pode usar Markdown simples (negrito, listas curtas). Seja breve.',
    '', '# Rotas da API do app (para call_api)', apiTool.catalogText(), '',
    `Você fala com ${(u.name || '').split(' ')[0] || 'a pessoa'}. Agora: ${now} (fuso ${tz}). Hoje na API: ${E.today(u)}.`,
  ].join('\n');
}

const J = s => { try { return JSON.parse(s); } catch { return {}; } };
// o histórico leva também as ferramentas que cada resposta usou: sem elas, o modelo vê respostas como
// "Meta criada" sem nenhuma chamada e passa a imitar, dizendo que fez sem fazer
function history(cid, skipId) {
  if (!cid) return [];
  const out = [];
  db.prepare('SELECT id, role, content, meta FROM chat_messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT ?').all(cid, HISTORY + 1)
    .filter(r => r.id !== skipId).slice(0, HISTORY).reverse()
    .forEach((r, k) => {
      const m = J(r.meta), names = (m.attachments || []).map(a => a.name);
      if (r.role !== 'assistant') { const c = (r.content || '') + (names.length ? `\n[anexos: ${names.join(', ')}]` : ''); if (c.trim()) out.push({ role: 'user', content: c }); return; }
      const used = (m.tools || []).filter(t => t && t.name);
      if (used.length) {
        out.push({ role: 'assistant', content: '', tool_calls: used.map((t, i) => ({ id: `h${k}_${i}`, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } })) });
        used.forEach((t, i) => out.push({ role: 'tool', tool_call_id: `h${k}_${i}`, content: typeof t.result === 'string' ? t.result : '{"ok":true}' }));
      }
      if ((r.content || '').trim()) out.push({ role: 'assistant', content: r.content });
    });
  while (out.length && out[0].role === 'tool') out.shift();
  return out;
}

// a mensagem da pessoa, com os anexos: imagem vai como imagem, PDF como arquivo, texto como texto
function userContent(u, text, atts, cfg) {
  if (!atts.length) return text;
  const parts = [];
  for (const a of atts) {
    const r = db.prepare("SELECT data, mime, name FROM media WHERE id=? AND user_id=? AND kind='chat'").get(a.id, u.id); if (!r) continue;
    const mime = r.mime || '', name = r.name || 'arquivo';
    if (/^image\/(png|jpe?g|webp|gif)$/.test(mime)) parts.push({ type: 'image_url', image_url: { url: `data:${mime};base64,${r.data.toString('base64')}` } });
    else if (mime === 'application/pdf' && cfg.openrouter) parts.push({ type: 'file', file: { filename: name, file_data: `data:application/pdf;base64,${r.data.toString('base64')}` } });
    else if (/^text\/|json|xml|csv|markdown/.test(mime) || /\.(md|txt|csv|json)$/i.test(name)) parts.push({ type: 'text', text: `Arquivo ${name}:\n${r.data.toString('utf8').slice(0, TEXT_FILE)}` });
    else parts.push({ type: 'text', text: `[Anexo ${name} (${mime}): este tipo de arquivo ainda não dá para ler.]` });
  }
  parts.push({ type: 'text', text: text.trim() || 'O que tem neste anexo?' });
  return parts;
}

async function chat(cfg, body, voice) {
  const res = await fetch(cfg.url + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(voice ? 30000 : 90000),
    headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}), ...(cfg.openrouter ? { 'x-title': 'Forja' } : {}) },
    body: JSON.stringify({
      model: cfg.model, temperature: 0.4, max_tokens: voice ? 400 : 2000, ...body,
      // OpenRouter: sem "pensar" antes (mais rápido), só provedores que não guardam os dados, e PDF lido como texto (grátis)
      ...(cfg.openrouter ? { reasoning: { enabled: false }, provider: { data_collection: 'deny' }, plugins: [{ id: 'file-parser', pdf: { engine: process.env.FORJA_LLM_PDF || 'pdf-text' } }] } : {}),
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`IA ${res.status}: ${j.error?.message || res.statusText}`);
  const m = j.choices?.[0]?.message; if (!m) throw new Error('IA respondeu sem mensagem');
  return m;
}
const clean = s => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
// pedido de ação + resposta dizendo que fez, sem nenhuma ferramenta que muda dados nesta mensagem = resposta inventada
const ASKED = /\b(cri[ae]r?|adicion[ae]r?|p[oõ]e|coloc[ae]r?|registr[ae]r?|anot[ae]r?|marc[ae]r?|desmarc[ae]r?|apag[ae]r?|remov[ae]r?|delet[ae]r?|tir[ae]r?|deslig[ae]r?|lig[ae]r?|mud[ae]r?|troc[ae]r?|alter[ae]r?|atualiz[ae]r?|edit[ae]r?|renomei[ae]|renomear|mov[ae]r?|agend[ae]r?|lembr[ae]r?|conclu[ií]r?|complet[ae]r?|arquiv[ae]r?|paus[ae]r?|come[cç][ae]r?|inici[ae]r?|termin[ae]r?|salv[ae]r?|faz|fa[cç]a|fazer|sim|pode|confirm[oa])\b/i;
const CLAIMED = /\b(criei|criad[oa]s?|adicionei|adicionad[oa]s?|registrei|registrad[oa]s?|anotei|anotad[oa]s?|marquei|marcad[oa]s?|desmarquei|apaguei|apagad[oa]s?|removi|removid[oa]s?|deletei|deletad[oa]s?|desliguei|desligad[oa]s?|liguei|mudei|troquei|trocad[oa]s?|alterei|alterad[oa]s?|atualizei|atualizad[oa]s?|editei|renomeei|movi|agendei|agendad[oa]s?|conclu[ií]d[oa]s?|arquivei|arquivad[oa]s?|salvei|salv[oa]s?|coloquei|pronto|feito)\b/i;
// frases que dizem que algo foi feito agora (ignora "não foi criado", "já estava marcado", "no passo anterior")
const claims = s => s.split(/(?<=[.!?])\s+/).some(f => CLAIMED.test(f) && !/\bn[aã]o\b|\bj[aá]\b|anterior|antes\b|quer que|posso\b|\?$/i.test(f));
const changed = used => used.some(t => t.name === 'call_api' ? String(t.args.method).toUpperCase() !== 'GET' : /^(create_|complete_|append_)/.test(t.name));
const CREATED = { create_reminder: 'reminder', create_note: 'note' };

async function respond(args) {
  const cfg = config(); if (!cfg.on) return local.respond(args);
  const { u, ctx, voice, source, attachments = [] } = args, text = String(args.text || '');
  const defs = [...tools.available(u), apiTool.definition].map(asFunction);
  const messages = [{ role: 'system', content: system(u, voice) }, ...history(args.conversation_id, args.message_id), { role: 'user', content: userContent(u, text, attachments, cfg) }];
  const used = [], created = [], t0 = Date.now(); let nudged = false;
  const done = m => ({ intent: 'ai', text: clean(m.content) || 'Pronto.', tools: used, created, suggestions: [], links: [], brain: 'ai', model: cfg.model, ms: Date.now() - t0 });
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const m = await chat(cfg, { messages, tools: defs }, voice);
      if (!m.tool_calls?.length) {
        if (!nudged && ASKED.test(text) && claims(clean(m.content)) && !changed(used)) {
          // disse que fez sem fazer: devolve para o modelo e exige uma ferramenta
          console.warn('  IA disse que fez sem chamar ferramenta; pedindo de novo:', clean(m.content).slice(0, 80));
          messages.push({ role: 'assistant', content: m.content || '' }, { role: 'user', content: '[sistema] Nesta mensagem nenhuma ferramenta foi chamada, então nada foi feito ainda. Se a pessoa pediu uma ação, execute agora com a ferramenta certa (call_api ou outra) e só depois confirme. Se não pediu ação nenhuma, consulte os dados com um GET e responda.' });
          nudged = true; continue;
        }
        return done(m);
      }
      messages.push({ role: 'assistant', content: m.content || '', tool_calls: m.tool_calls });
      for (const call of m.tool_calls) {
        const name = call.function?.name, a = J(call.function?.arguments || '{}');
        let result;
        try {
          result = name === 'call_api' ? await apiTool.call({ api: args.api, ctx, u, turn: args.message_id }, a) : db.transaction(() => tools.run({ u, ctx, source }, name, a))();
          used.push({ name, args: a, result }); if (CREATED[name] && result?.created) created.push({ type: CREATED[name], id: result.id });
        } catch (e) { result = { error: e.message }; }
        messages.push({ role: 'tool', tool_call_id: call.id, content: apiTool.trim(result) });
      }
    }
    return done(await chat(cfg, { messages, tools: defs, tool_choice: 'none' }, voice)); // chega de ferramentas: só responder
  } catch (e) {
    console.warn('  IA falhou, respondeu o cérebro local:', e.message);
    // se a IA já mudou algo, não repetir pelo cérebro local (criaria o lembrete duas vezes)
    if (used.some(t => t.name === 'call_api' ? String(t.args.method).toUpperCase() !== 'GET' : tools.available(u).find(x => x.name === t.name)?.mutates)) return { intent: 'ai', text: `Feito (${used.map(t => t.name).join(', ')}), mas a IA parou de responder antes de terminar.`, tools: used, created, suggestions: [], links: [], brain: 'ai', ai_error: e.message };
    return { ...local.respond(args), brain: 'local', ai_error: e.message };
  }
}

module.exports = { respond, status, get name() { return config().on ? 'ai' : local.name; } };
