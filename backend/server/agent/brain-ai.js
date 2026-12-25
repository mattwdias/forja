// Cérebro com IA: um modelo com "tool use" numa API no formato OpenAI (/chat/completions).
// Hoje é o OpenRouter (meta/muse-glimmer-1.5); depois, o servidor de IA próprio: só muda FORJA_LLM_URL.
// Três ferramentas (consultar, criar, marcar_feito: agent/essenciais.js) e o guia do app no prompt (agent/guia.js).
// Tudo o que vai para a IA cabe em FORJA_LLM_CONTEXT tokens (padrão 32 mil); a conversa longa vira resumo (agent/contexto.js).
// Se a IA falhar, quem responde é o cérebro local.
// Conversa com uma persona (agent/personas.js): o prompt e as notas dela no lugar do guia, sem as ferramentas do app
// (só consultar_notas, quando as notas não cabem inteiras) e sem cérebro local (ele só sabe ser o Sigo).
const { db } = require('../db');
const E = require('../engine');
const { isEn } = require('../lang');
const ess = require('./essenciais');
const guia = require('./guia');
const contexto = require('./contexto');
const local = require('./brain-local');
const personas = require('./personas');

const OPENROUTER = 'https://openrouter.ai/api/v1';
const MAX_ROUNDS = 6;          // rodadas de ferramentas por mensagem (consultar e depois criar conta duas)
const TURN = 5000;             // tokens guardados para as ferramentas desta mensagem (consultas e respostas)
const OUT = 2000, OUT_VOICE = 400, OUT_FILES = 6000; // tamanho máximo da resposta; com anexo cabe um extrato inteiro numa chamada
// "pensar" antes de responder (OpenRouter): off desliga; o Muse Glimmer não deixa desligar, então o padrão é o mínimo.
// Os tokens do raciocínio contam dentro de max_tokens: com ele ligado, a resposta ganha essa folga.
const REASONING = (process.env.FORJA_LLM_REASONING || 'minimal').trim().toLowerCase(), REASON_ROOM = 1024;
const TEXT_FILE = 40000;       // caracteres de um anexo de texto (~12 mil tokens)

// lido na hora (não no require), para o .env valer mesmo carregado depois
function config() {
  const url = (process.env.FORJA_LLM_URL || OPENROUTER).replace(/\/+$/, ''), key = process.env.FORJA_LLM_KEY || '';
  return { url, key, model: process.env.FORJA_LLM_MODEL || 'meta/muse-glimmer-1.5', openrouter: url.startsWith(OPENROUTER), on: !!(key || process.env.FORJA_LLM_URL) };
}
const status = () => { const c = config(); return { connected: c.on, model: c.on ? c.model : null, provider: c.on ? (c.openrouter ? 'openrouter' : c.url) : null }; };

// ferramentas → formato "function" da API (o "required" fica só na lista do objeto)
const asFunction = t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(t.input_schema.properties).map(([k, { required, ...p }]) => [k, p])), required: t.input_schema.required } } });

// a parte fixa vem primeiro (regras e guia): servidores com cache de prefixo não reprocessam
// quem usa o app em inglês: as instruções abaixo seguem em português (é a base testada), mas a resposta sai em inglês
// e com os nomes de tela e botão que a pessoa vê (os mesmos do frontend/src/app/core/i18n/en.dictionary.ts)
const EN_RULES = [
  '# LANGUAGE: ENGLISH',
  'The person uses Sigo in American English. Always reply in natural American English, even though the instructions below are written in Portuguese and some app data may be in Portuguese. Never answer in Portuguese unless the person writes to you in Portuguese.',
  'When you create things with tools (habits, goals, notes, reminders...), write their titles and text in English.',
  'The app screens and buttons appear in English. When you mention them, use these names: Início = Home (tabs Today, History) · Vision board · Metas = Goals (Identity, Action plan, Action, New goal) · Rotina = Routine (New block) · Checklist (New habit) · Diário = Journal (Scan page) · Notas = Notes (Read, Edit, Map, Scan) · Autocontrole = Self-control (tabs Vices, Channel, Egos; New vice) · Desafios = Challenges (tabs 30 days, Quests; New quest, Generate quest) · Treinos = Workouts (New plan) · Finanças = Finances (New entry, Import statement, Jars) · Vídeos = Videos · Perfil = Profile (Modules) · Assistente = Assistant (the "Talk to Sigo…" bar, Voice mode) · XP, badges, shields.',
  'Dates: say them the American way (e.g. "Tuesday, March 3"), times in 12-hour format (e.g. 7:30 PM). Tool arguments still use YYYY-MM-DD and HH:MM.',
  '',
].join('\n');
function system(u, voice, summary) {
  const tz = u.settings.timezone || 'America/Sao_Paulo';
  const now = new Date().toLocaleString(isEn() ? 'en-US' : 'pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [
    ...(isEn() ? [EN_RULES] : []),
    `Você é o assistente e guia do Sigo, um app de vida gamificado. A pessoa fala com você por texto ou por voz. ${isEn() ? 'Responda em inglês americano (veja o topo)' : 'Responda em português do Brasil'}, de um jeito direto e caloroso.`,
    'O que você faz:',
    '- Consulta os dados da pessoa (consultar), cria coisas no app (criar) e marca como feito (marcar_feito).',
    '- Guia a pessoa: explica como o app funciona, o que dá para fazer, o que fazer agora e por onde começar (veja "Como guiar" e a "Situação").',
    '- Editar, mover e apagar a pessoa faz nas telas: diga em que tela e como.',
    'Regras:',
    '- Para qualquer coisa sobre os dados da pessoa, consulte antes. Nunca invente dados.',
    '- Cada pedido de criar ou marcar precisa de uma chamada de ferramenta NESTA mensagem. Nunca diga que criou ou marcou algo sem ter chamado a ferramenta agora e visto a resposta dela.',
    '- Antes de criar algo que talvez já exista (hábito, meta, bloco da rotina), consulte; se já existir parecido, pergunte se é para criar outro.',
    '- Se faltar um dado obrigatório para criar, pergunte só o que falta. Se der para supor com bom senso (ex.: hábito diário), suponha e diga.',
    '- Lembretes: passe "when" do jeito que a pessoa falou ("daqui a 10 minutos", "amanhã às 9h"), sem calcular datas. O "text" é só a ação, sem emoji.',
    '- Datas em YYYY-MM-DD, no fuso da pessoa; horários HH:MM.',
    '- Depois de criar ou marcar, confirme em uma frase o que foi feito e, se ajudar, diga o próximo passo.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele. Se a pessoa pedir para guardar, crie uma nota com o texto.',
    ...(E.moduleOn(u, 'finance') ? ['- Extrato do banco (print ou PDF) para lançar: todas as linhas numa chamada só, com criar tipo extrato (nunca um lancamento por linha). Confira valor, sinal e data de cada linha. Depois diga quantos entraram, quantos já estavam, o que ficou de fora e os totais, para a pessoa conferir com o banco.'] : []),
    '- Notas com a tag "privada" não aparecem nas buscas. Não tente contornar.',
    '- Se algo é de uma tela desligada, diga que dá para ligar em Perfil → Módulos.',
    voice ? '- Esta conversa é por voz: responda em 1 a 3 frases curtas, sem Markdown, listas, emojis ou links. Escreva como se fala.' : '- Pode usar Markdown simples (negrito, listas curtas). Seja breve.',
    '', guia.text(u), '',
    ...(summary ? ['# Resumo da conversa até aqui', 'As mensagens antigas viraram este resumo. É só a memória do que foi conversado, não os dados do app: para responder sobre dados, consulte de novo; para criar ou marcar, chame a ferramenta.', summary, ''] : []),
    guia.situacao(u),
    `Agora: ${now} (fuso ${tz}). Hoje na API: ${E.today(u)}.`,
  ].join('\n');
}

// argumentos de uma chamada de ferramenta: objeto, ou null se o JSON veio quebrado
const toolArgs = s => { if (!s || !String(s).trim()) return {}; try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : null; } catch { return null; } };
// a mensagem da pessoa, com os anexos: imagem vai como imagem, PDF como arquivo, texto como texto
function userContent(u, text, atts, cfg = config()) {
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

async function chat(cfg, body, voice, timeout) {
  const res = await fetch(cfg.url + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(timeout || (voice ? 30000 : 90000)),
    headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}), ...(cfg.openrouter ? { 'x-title': 'Sigo' } : {}) },
    body: JSON.stringify({
      model: cfg.model, temperature: 0.4, ...body,
      max_tokens: (body.max_tokens || (voice ? OUT_VOICE : OUT)) + (cfg.openrouter && REASONING !== 'off' ? REASON_ROOM : 0),
      // OpenRouter: raciocínio mínimo (ou nenhum) e sem devolver o texto dele, só provedores que não guardam os dados, e PDF lido como texto (grátis)
      ...(cfg.openrouter ? { reasoning: REASONING === 'off' ? { enabled: false } : { effort: REASONING, exclude: true }, provider: { data_collection: 'deny' }, plugins: [{ id: 'file-parser', pdf: { engine: process.env.FORJA_LLM_PDF || 'pdf-text' } }] } : {}),
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`IA ${res.status}: ${j.error?.message || res.statusText}`);
  const m = j.choices?.[0]?.message; if (!m) throw new Error('IA respondeu sem mensagem');
  if (j.usage?.prompt_tokens) m.prompt_tokens = j.usage.prompt_tokens; // quanto a conversa ocupou de verdade
  m.cut = j.choices[0].finish_reason === 'length'; // passou de max_tokens: a última chamada de ferramenta pode ter vindo pela metade
  return m;
}
const clean = s => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
// pedido de ação + resposta dizendo que fez, sem nenhuma ferramenta que muda dados nesta mensagem = resposta inventada
const ASKED = /\b(cri[ae]r?|adicion[ae]r?|p[oõ]e|coloc[ae]r?|registr[ae]r?|anot[ae]r?|marc[ae]r?|desmarc[ae]r?|apag[ae]r?|remov[ae]r?|delet[ae]r?|tir[ae]r?|deslig[ae]r?|lig[ae]r?|mud[ae]r?|troc[ae]r?|alter[ae]r?|atualiz[ae]r?|edit[ae]r?|renomei[ae]|renomear|mov[ae]r?|agend[ae]r?|lembr[ae]r?|conclu[ií]r?|complet[ae]r?|arquiv[ae]r?|paus[ae]r?|come[cç][ae]r?|inici[ae]r?|termin[ae]r?|salv[ae]r?|faz|fa[cç]a|fazer|sim|pode|confirm[oa])\b/i;
const CLAIMED = /\b(criei|criad[oa]s?|adicionei|adicionad[oa]s?|registrei|registrad[oa]s?|anotei|anotad[oa]s?|marquei|marcad[oa]s?|desmarquei|apaguei|apagad[oa]s?|removi|removid[oa]s?|deletei|deletad[oa]s?|desliguei|desligad[oa]s?|liguei|mudei|troquei|trocad[oa]s?|alterei|alterad[oa]s?|atualizei|atualizad[oa]s?|editei|renomeei|movi|agendei|agendad[oa]s?|conclu[ií]d[oa]s?|arquivei|arquivad[oa]s?|salvei|salv[oa]s?|coloquei|lancei|lan[cç]ad[oa]s?|inclu[ií]|inclu[ií]d[oa]s?|guardei|guardad[oa]s?|defini|definid[oa]s?|pronto|feito)\b/i;
// frases que dizem que algo foi feito agora (ignora "não foi criado", "já estava marcado", "no passo anterior")
const claims = s => s.split(/(?<=[.!?])\s+/).some(f => CLAIMED.test(f) && !/\bn[aã]o\b|\bj[aá]\b|anterior|antes\b|quer que|posso\b|\?$/i.test(f));
const changed = used => used.some(t => ess.mutates(t.name));
// pergunta sobre dados que não estão na Situação do prompt: a resposta precisa de uma consulta
const DATA_Q = /\b(rotina|agenda|a[cç][aã]o|a[cç][oõ]es|lembretes?|notas?|escrevi|anotei|di[aá]rio|quests?|v[ií]cios?|limpo|reca[ií]das?|treinos?|treinei|fichas?|gast\w*|financ\w*|saldo|dinheiro|receitas?|despesas?|caixinhas?|desafios?|egos?|progresso|prazo)\b/i;
const CREATED = { lembrete: 'reminder', nota: 'note' };
// se as consultas desta mensagem encherem o espaço, as respostas mais longas das ferramentas encolhem
function fit(messages, defsT, max, from) {
  let total = contexto.tokens(messages) + defsT;
  for (let i = from; i < messages.length && total > max; i++) {
    const m = messages[i]; if (m.role !== 'tool' || m.content.length <= 1500) continue;
    total -= contexto.tokens(m.content); m.content = m.content.slice(0, 1500) + '… (cortado para caber)'; total += contexto.tokens(m.content);
  }
  return total;
}

async function respond(args) {
  const cfg = config(), P = args.persona;
  if (!cfg.on) return P ? { intent: 'persona', text: `A persona ${P.name} precisa da IA, que está desligada neste servidor. Para falar com o app sem IA, abra uma conversa com o Sigo.`, tools: [], created: [], suggestions: [], links: [], brain: 'local' } : local.respond(args);
  const { u, ctx, voice, source, attachments = [] } = args, text = String(args.text || '');
  // Sigo: guia + 3 ferramentas do app. Persona: prompt e notas dela, e só consultar_notas (quando as notas não cabem)
  const sys = summary => P ? personas.system(u, P, voice, summary) : system(u, voice, summary);
  const runTool = (name, a) => P ? personas.run(P, name, a) : ess.run({ u, ctx, source, api: args.api }, name, a);
  const trimOut = P ? personas.trim : ess.trim;
  const defs = (P ? personas.definitions(P) : ess.definitions(u)).map(asFunction), defsT = contexto.tokens(JSON.stringify(defs));
  const out = attachments.length ? OUT_FILES : voice ? OUT_VOICE : OUT, LIMIT = contexto.limit();
  const cur = { role: 'user', content: userContent(u, text, attachments, cfg) };
  const used = [], created = [], t0 = Date.now(); let nudged = false, peak = 0, compacted = false;
  // o histórico fica com o que sobra do limite depois das instruções, das ferramentas, da mensagem e da resposta
  const fixed = contexto.tokens(sys('')) + defsT + contexto.tokens(cur) + out + TURN;
  const summarize = async (prev, convo) => clean((await chat(cfg, { messages: [{ role: 'system', content: P ? personas.SUMMARY_PROMPT : contexto.SUMMARY_PROMPT }, { role: 'user', content: `${prev ? `Resumo anterior:\n${prev}\n\n` : ''}Conversa para resumir:\n${convo}` }], max_tokens: 700, temperature: 0.2 }, false)).content);
  const done = m => ({ intent: P ? 'persona' : 'ai', text: clean(m.content) || 'Pronto.', tools: used, created, suggestions: [], links: [], brain: 'ai', model: cfg.model, ms: Date.now() - t0, context: { limit: LIMIT, prompt_tokens: peak || undefined, compacted } });
  try {
    const h = await contexto.history({ cid: args.conversation_id, skipId: args.message_id, budget: Math.max(0, LIMIT - fixed), summarize });
    compacted = h.compacted;
    // sem ferramentas nesta chamada (persona com as notas inteiras), o histórico vai sem as chamadas antigas: há provedor que recusa
    const past = defs.length ? h.messages : h.messages.filter(m => m.role !== 'tool' && !m.tool_calls);
    const messages = [{ role: 'system', content: sys(h.summary) }, ...past, cur], turnStart = messages.length;
    const ask = async body => { fit(messages, defsT, LIMIT - out, turnStart); const m = await chat(cfg, { messages, max_tokens: out, ...(defs.length ? body : { ...body, tools: undefined, tool_choice: undefined }) }, voice); peak = Math.max(peak, m.prompt_tokens || 0); return m; };
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const m = await ask({ tools: defs });
      if (!m.tool_calls?.length) {
        if (P) {
          if (!nudged && personas.unread(P, text, clean(m.content), used)) {
            console.warn(`  persona ${P.name} respondeu sem ler as notas; pedindo para consultar:`, clean(m.content).slice(0, 80));
            messages.push({ role: 'user', content: personas.UNREAD });
            nudged = true; continue;
          }
          return done(m); // as conferências abaixo são das ferramentas do app
        }
        if (!nudged && ASKED.test(text) && claims(clean(m.content)) && !changed(used)) {
          // disse que fez sem fazer: devolve para o modelo e pede a ferramenta
          console.warn('  IA disse que fez sem chamar ferramenta; pedindo de novo:', clean(m.content).slice(0, 80));
          messages.push({ role: 'assistant', content: m.content || '' }, { role: 'user', content: '[sistema] Nesta mensagem nenhuma ferramenta foi chamada, então nada foi feito ainda. Se a pessoa pediu para criar ou marcar algo, faça agora com a ferramenta (criar ou marcar_feito) e só depois confirme. Se pediu para editar ou apagar, você não faz isso: diga em que tela ela faz. Se não pediu ação nenhuma, responda.' });
          nudged = true; continue;
        }
        if (!nudged && !used.length && !attachments.length && DATA_Q.test(text)) {
          // respondeu sobre dados sem consultar: pode ter tirado da memória (ou inventado)
          console.warn('  IA respondeu sobre dados sem consultar; pedindo para conferir:', clean(m.content).slice(0, 80));
          messages.push({ role: 'assistant', content: m.content || '' }, { role: 'user', content: '[sistema] Você respondeu sem consultar nada nesta mensagem. Se a resposta usa dados do app (rotina, ações, lembretes, notas, finanças, vícios, quests, treinos…), consulte agora com consultar e responda com os dados de verdade. Se a pessoa pediu para criar ou marcar, chame a ferramenta. Se a resposta só usa a conversa ou a Situação, repita a resposta igual.' });
          nudged = true; continue;
        }
        return done(m);
      }
      // argumentos que não são JSON (em geral, cortados no fim da resposta) não rodam: viram '{}' no histórico, que alguns provedores recusam JSON quebrado
      const calls = m.tool_calls.map(call => ({ call, a: toolArgs(call.function?.arguments) }));
      messages.push({ role: 'assistant', content: m.content || '', tool_calls: calls.map(({ call, a }) => a ? call : { ...call, function: { ...call.function, arguments: '{}' } }) });
      for (const { call, a } of calls) {
        const name = call.function?.name;
        let result;
        if (!a) {
          result = { error: m.cut ? 'Esta chamada veio cortada (a resposta passou do tamanho máximo) e NÃO foi feita. Mande de novo em partes menores (no extrato, até 30 lançamentos por chamada).' : 'Os argumentos não vieram em JSON válido e a chamada NÃO foi feita. Tente de novo.' };
          messages.push({ role: 'tool', tool_call_id: call.id, content: trimOut(result) }); continue;
        }
        try {
          result = await runTool(name, a);
          used.push({ name, args: a, result });
          if (args.onEvent) args.onEvent({ type: 'tool', name, args: a }); // a tela mostra o que a IA está fazendo
          if (name === 'criar' && result?.created && CREATED[a.tipo] && result.item?.id) created.push({ type: CREATED[a.tipo], id: result.item.id });
        } catch (e) { result = { error: e.message }; }
        messages.push({ role: 'tool', tool_call_id: call.id, content: trimOut(result) });
      }
    }
    // chega de ferramentas: só responder, sem prometer o que não foi feito
    messages.push({ role: 'user', content: '[sistema] Acabaram as chamadas de ferramenta desta mensagem. Responda só com o que as respostas das ferramentas confirmaram. Se ficou algo por fazer, diga o quê e que a pessoa pode pedir para continuar.' });
    return done(await ask({ tools: defs, tool_choice: 'none' }));
  } catch (e) {
    if (P) { console.warn(`  IA falhou na persona ${P.name}:`, e.message); return { intent: 'persona', text: 'A IA não respondeu agora. Tente de novo daqui a pouco.', tools: used, created, suggestions: [], links: [], brain: 'ai', ai_error: e.message }; }
    console.warn('  IA falhou, respondeu o cérebro local:', e.message);
    // se a IA já mudou algo, não repetir pelo cérebro local (criaria o lembrete duas vezes)
    if (changed(used)) return { intent: 'ai', text: `Feito (${used.filter(t => ess.mutates(t.name)).map(t => t.args.tipo || t.name).join(', ')}), mas a IA parou de responder antes de terminar.`, tools: used, created, suggestions: [], links: [], brain: 'ai', ai_error: e.message };
    return { ...local.respond(args), brain: 'local', ai_error: e.message };
  }
}

const toolCount = u => ess.definitions(u).length;
// um pedido avulso, sem ferramentas nem conversa (ex.: Gerar quest); devolve o texto ou lança erro se a IA estiver desligada ou falhar
async function complete(messages, { max_tokens = 800, temperature = 0.7, timeout = 30000 } = {}) {
  const cfg = config(); if (!cfg.on) throw new Error('IA desligada');
  return clean((await chat(cfg, { messages, max_tokens, temperature }, false, timeout)).content);
}
module.exports = { respond, status, toolCount, complete, userContent, get name() { return config().on ? 'ai' : local.name; } };
