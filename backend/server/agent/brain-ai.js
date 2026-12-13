// Cérebro com IA: um modelo com "tool use" numa API no formato OpenAI (/chat/completions).
// Hoje é o OpenRouter (qwen/qwen4-35b-a3b); depois, o servidor de IA próprio: só muda FORJA_LLM_URL.
// Usa as mesmas ferramentas do cérebro local. Se a IA falhar, quem responde é o cérebro local.
const { db } = require('../db');
const tools = require('./tools');
const local = require('./brain-local');

const OPENROUTER = 'https://openrouter.ai/api/v1';
const MAX_ROUNDS = 6;          // rodadas de ferramentas por mensagem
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

function system(u, voice) {
  const tz = u.settings.timezone || 'America/Sao_Paulo';
  const now = new Date().toLocaleString('pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [
    `Você é o assistente do Forja, um app de vida gamificado (checklist de hábitos, metas, rotina, lembretes, notas, diário, finanças, treinos). Você fala com ${(u.name || '').split(' ')[0] || 'a pessoa'}, em português do Brasil, de um jeito direto e caloroso.`,
    `Agora: ${now} (fuso ${tz}).`,
    'Regras:',
    '- Para qualquer coisa sobre os dados da pessoa, use as ferramentas. Nunca invente dados.',
    '- Lembretes: passe "when" do jeito que a pessoa falou ("daqui a 10 minutos", "amanhã às 9h"), sem calcular datas. O "text" é só a ação, sem emoji.',
    '- Depois de criar ou mudar algo, confirme em uma frase o que foi feito.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele. Se a pessoa pedir para guardar, crie uma nota com o texto (create_note).',
    '- Notas com a tag "privada" não aparecem nas buscas. Não tente contornar.',
    '- Se faltar a ferramenta para um pedido, talvez o módulo esteja desligado: diga que dá para ligar em Perfil → Módulos.',
    voice ? '- Esta conversa é por voz: responda em 1 a 3 frases curtas, sem Markdown, listas, emojis ou links. Escreva como se fala.' : '- Pode usar Markdown simples (negrito, listas curtas). Seja breve.',
  ].join('\n');
}

const J = s => { try { return JSON.parse(s); } catch { return {}; } };
function history(cid, skipId) {
  if (!cid) return [];
  return db.prepare('SELECT id, role, content, meta FROM chat_messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT ?').all(cid, HISTORY + 1)
    .filter(r => r.id !== skipId).slice(0, HISTORY).reverse()
    .map(r => { const names = (J(r.meta).attachments || []).map(a => a.name); return { role: r.role === 'assistant' ? 'assistant' : 'user', content: (r.content || '') + (names.length ? `\n[anexos: ${names.join(', ')}]` : '') }; })
    .filter(m => m.content.trim());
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
const CREATED = { create_reminder: 'reminder', create_note: 'note' };

async function respond(args) {
  const cfg = config(); if (!cfg.on) return local.respond(args);
  const { u, ctx, voice, source, attachments = [] } = args, text = String(args.text || '');
  const defs = tools.available(u).map(asFunction);
  const messages = [{ role: 'system', content: system(u, voice) }, ...history(args.conversation_id, args.message_id), { role: 'user', content: userContent(u, text, attachments, cfg) }];
  const used = [], created = [], t0 = Date.now();
  const done = m => ({ intent: 'ai', text: clean(m.content) || 'Pronto.', tools: used, created, suggestions: [], links: [], brain: 'ai', model: cfg.model, ms: Date.now() - t0 });
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const m = await chat(cfg, { messages, tools: defs }, voice);
      if (!m.tool_calls?.length) return done(m);
      messages.push({ role: 'assistant', content: m.content || '', tool_calls: m.tool_calls });
      for (const call of m.tool_calls) {
        const name = call.function?.name, a = J(call.function?.arguments || '{}');
        let result;
        try { result = db.transaction(() => tools.run({ u, ctx, source }, name, a))(); used.push({ name, args: a, result }); if (CREATED[name] && result?.created) created.push({ type: CREATED[name], id: result.id }); }
        catch (e) { result = { error: e.message }; }
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result ?? null).slice(0, 12000) });
      }
    }
    return done(await chat(cfg, { messages, tools: defs, tool_choice: 'none' }, voice)); // chega de ferramentas: só responder
  } catch (e) {
    console.warn('  IA falhou, respondeu o cérebro local:', e.message);
    // se a IA já mudou algo, não repetir pelo cérebro local (criaria o lembrete duas vezes)
    if (used.some(t => tools.available(u).find(x => x.name === t.name)?.mutates)) return { intent: 'ai', text: `Feito (${used.map(t => t.name).join(', ')}), mas a IA parou de responder antes de terminar.`, tools: used, created, suggestions: [], links: [], brain: 'ai', ai_error: e.message };
    return { ...local.respond(args), brain: 'local', ai_error: e.message };
  }
}

module.exports = { respond, status, get name() { return config().on ? 'ai' : local.name; } };
