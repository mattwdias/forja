// Limite do que vai para a IA a cada mensagem (FORJA_LLM_CONTEXT, padrão 32 mil tokens) e compactação da conversa.
// Quando instruções + histórico + mensagem passariam do limite, as mensagens mais antigas viram um resumo feito
// pela própria IA, guardado na conversa (chat_conversations.summary). Daí em diante vão o resumo e as mensagens
// depois dele. A conversa inteira continua no app; só o que a IA relê fica menor.
const { db } = require('../db');
const { isEn } = require('../lang');
const { today } = require('../engine');

const limit = () => Math.max(4000, +process.env.FORJA_LLM_CONTEXT || 32000);
const KEEP = 0.35;          // depois de compactar, as mensagens recentes ocupam até 35% do espaço do histórico
const IMAGE = 1500, PDF = 6000; // tokens estimados de uma imagem e de um PDF anexado
const PAUSE = 30 * 60000;   // parou de conversar por mais tempo que isto? A fala seguinte leva a data e a hora

// tokens estimados: ~3,2 caracteres por token em português e JSON (conta para mais, por segurança).
// Imagem e PDF vão em base64, que não vira texto para o modelo: contam por um valor fixo.
function tokens(v) {
  if (v == null) return 0;
  if (typeof v === 'string') return Math.ceil(v.length / 3.2);
  if (Array.isArray(v)) return v.reduce((s, x) => s + tokens(x), 0);
  if (v.type === 'image_url') return IMAGE;
  if (v.type === 'file') return PDF;
  if (v.type === 'text') return tokens(v.text);
  if (v.role) return 4 + tokens(v.content) + (v.tool_calls ? tokens(JSON.stringify(v.tool_calls)) : 0);
  return tokens(JSON.stringify(v));
}

const J = s => { try { return JSON.parse(s); } catch { return {}; } };
// uma mensagem guardada → mensagens no formato da API. As respostas levam as ferramentas que usaram: sem elas,
// o modelo vê "Meta criada" sem nenhuma chamada e passa a imitar, dizendo que fez sem fazer.
function asApi(r, when = '') {
  const m = J(r.meta), names = (m.attachments || []).map(a => a.name), out = [];
  if (r.role !== 'assistant') { const c = (r.content || '') + (names.length ? `\n[anexos: ${names.join(', ')}]` : ''); if (c.trim()) out.push({ role: 'user', content: when + c }); return out; }
  const used = (m.tools || []).filter(t => t && t.name), k = String(r.id).slice(0, 8);
  if (used.length) {
    out.push({ role: 'assistant', content: '', tool_calls: used.map((t, i) => ({ id: `h${k}_${i}`, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } })) });
    used.forEach((t, i) => out.push({ role: 'tool', tool_call_id: `h${k}_${i}`, content: typeof t.result === 'string' ? t.result : '{"ok":true}' }));
  }
  if ((r.content || '').trim()) out.push({ role: 'assistant', content: r.content });
  return out;
}
// Sem data nas falas antigas, uma conversa de ontem à noite retomada de manhã fazia a IA repetir "já é 1h, vai dormir".
// Só as falas da pessoa levam o carimbo: nas da IA, ela passaria a escrever a data nas respostas.
const timeZone = u => u.settings.timezone || 'America/Sao_Paulo';
const clock = (u, ts = Date.now()) => new Date(ts).toLocaleString(isEn() ? 'en-US' : 'pt-BR', { timeZone: timeZone(u), weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const stamp = (u, ts) => `[${clock(u, ts)}]\n`;
// se a IA imitar o carimbo no começo da resposta, ele sai
const unstamp = s => s.replace(/^\s*\[[^\]\n]*\b20\d\d\b[^\]\n]*\]\s*/, '');
function stamps(u) {
  let last = -Infinity;
  return r => { if (r.role === 'assistant' || r.created_at - last < PAUSE) return ''; last = r.created_at; return stamp(u, r.created_at); };
}
// a conversa em texto corrido, para resumir
function transcript(rows) {
  return rows.map(r => {
    const m = J(r.meta);
    if (r.role !== 'assistant') return `Pessoa: ${r.content}${(m.attachments || []).length ? ` [anexos: ${m.attachments.map(a => a.name).join(', ')}]` : ''}`;
    const t = (m.tools || []).filter(x => x && x.name).map(x => `${x.name} ${JSON.stringify(x.args || {}).slice(0, 200)} → ${String(x.result || '').slice(0, 160)}`);
    return `Assistente: ${r.content}${t.length ? `\n  (ferramentas: ${t.join(' | ')})` : ''}`;
  }).join('\n');
}

// monta o histórico que cabe em "budget" tokens (resumo + mensagens), compactando se precisar.
// summarize(resumoAnterior, textoDaConversa) → novo resumo (string); se falhar, as mais antigas só ficam de fora.
async function history({ u, cid, skipId, budget, summarize }) {
  if (!cid) return { summary: '', messages: [], compacted: false };
  const conv = db.prepare('SELECT summary, summary_until FROM chat_conversations WHERE id=?').get(cid) || {};
  let summary = conv.summary || '';
  const when = stamps(u);
  const rows = db.prepare('SELECT id, role, content, meta, created_at FROM chat_messages WHERE conversation_id=? AND created_at>? AND id!=? ORDER BY created_at').all(cid, conv.summary_until || 0, skipId || '')
    .map(r => { const msgs = asApi(r, when(r)); return { r, msgs, t: tokens(msgs) }; });
  const total = tokens(summary) + rows.reduce((s, x) => s + x.t, 0);
  let keep = rows, compacted = false;
  if (total > budget) {
    // as mais recentes ficam inteiras; o resto vira resumo. A parte que fica começa numa fala da pessoa.
    let i = rows.length, used = 0;
    while (i > 0 && used + rows[i - 1].t <= budget * KEEP) used += rows[--i].t;
    while (i < rows.length && rows[i].r.role !== 'user') i++;
    const old = rows.slice(0, i); keep = rows.slice(i);
    if (old.length) {
      let text = transcript(old.map(x => x.r)); const max = Math.floor((limit() - 3000) * 3.2);
      if (text.length > max) text = '(começo da conversa omitido)\n' + text.slice(-max);
      try {
        const s = String(await summarize(summary, text) || '').trim();
        if (!s) throw new Error('resumo vazio');
        summary = s; compacted = true;
        db.prepare('UPDATE chat_conversations SET summary=?, summary_until=? WHERE id=?').run(summary, old[old.length - 1].r.created_at, cid);
      } catch (e) { console.warn('  não deu para resumir a conversa; as mensagens antigas ficam de fora:', e.message); }
    }
    // ainda não coube (mensagem enorme, resumo falhou): corta das mais antigas
    while (keep.length && tokens(summary) + keep.reduce((s, x) => s + x.t, 0) > budget) keep = keep.slice(1);
  }
  const messages = keep.flatMap(x => x.msgs);
  while (messages.length && messages[0].role === 'tool') messages.shift();
  return { summary, messages, compacted };
}

const SUMMARY_PROMPT = 'Você resume conversas entre uma pessoa e o assistente do app Sigo (hábitos, metas, rotina, lembretes, notas). O resumo substitui as mensagens antigas para o assistente continuar a conversa. Guarde só: o que a pessoa contou de si (preferências, objetivos, fatos), o que ela pediu e decidiu, o que o assistente criou ou marcou (nome e data), e o que ficou combinado ou pendente. NÃO copie dados do app que o assistente só consultou (listas de metas, rotina, hábitos, quests, saldos, contagens): eles mudam, e o assistente consulta de novo quando precisar. Se houver um resumo anterior, junte tudo num só. Não invente nada. Português do Brasil, tópicos curtos, no máximo 200 palavras.';

// a linha da hora nas instruções (Sigo e personas)
const now = u => `Agora: ${clock(u)} (fuso ${timeZone(u)}). Hoje na API: ${today(u)}. A hora certa é só esta. Na conversa, as falas entre colchetes [dia e hora] mostram quando foram ditas: se a conversa parou e voltou, não repita a hora, o cumprimento nem o conselho de antes ("é tarde", "vai dormir"). Não escreva esses colchetes na resposta.`;

module.exports = { now, unstamp, limit, tokens, history, stamp, SUMMARY_PROMPT };
