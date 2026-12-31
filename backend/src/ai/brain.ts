// O cérebro: conduz uma mensagem. Manda as instruções, a conversa e as ferramentas para o modelo, roda as ferramentas que ele
// pede e devolve a resposta. Tudo o que vai cabe em config.llm.contextTokens; a conversa longa vira resumo (context.ts).
// Se a IA falhar, quem responde é o cérebro local (local/local-brain.ts). Persona não tem cérebro local: ele só sabe ser o Sigo.
import type { AttachmentDto, CreatedItem } from '../../../shared/api.types.ts';
import { config } from '../config.ts';
import { all } from '../db/db.ts';
import { redoable } from '../game/xp.ts';
import { saveLate } from '../http/store.ts';
import { isEn, tr } from '../lib/lang.ts';
import { isObject, messageOf } from '../lib/util.ts';
import type { LoadedPersona } from '../modules/personas/personas.service.ts';
import type { AppContext } from './app-tools.ts';
import { careAnswer, careNotice, inDanger, maybeUnwell, withHelp } from './care.ts';
import { historyOf, messageTokens, stamp, textTokens, TOKEN_LIMIT, totalTokens, type Summarize } from './context.ts';
import { aiEnabled, chat, complete, OutOfCredit, withAttachments, type ChatMessage, type FunctionTool, type Reply, type ToolCall, type ToolMessage } from './llm.ts';
import { answerLocally } from './local/local-brain.ts';
import { personaRole } from './roles/persona-role.ts';
import { system, type Role, type UsedTool } from './roles/role.ts';
import { changesMade, sigoRole } from './roles/sigo-role.ts';
import { WEB_SEARCH } from './web-search.ts';

const MAX_ROUNDS = 6; // rodadas de ferramentas por mensagem (consultar e depois criar conta duas)
const TOOLS_ROOM = 5000; // tokens guardados para as ferramentas desta mensagem
const ANSWER = { normal: 2000, files: 6000 }; // tamanho máximo da resposta e do que o modelo pensa antes dela (com 1000, a voz às vezes vinha cortada ou vazia); com anexo cabe um extrato inteiro numa chamada

export interface Turn {
  context: AppContext;
  text: string;
  attachments: AttachmentDto[];
  conversationId: string;
  /** a mensagem que está sendo respondida: já está gravada e não entra de novo no histórico */
  messageId: string;
  persona: LoadedPersona | null;
  /** a tela mostra o que a IA está fazendo */
  onTool?: (name: string, args: Record<string, unknown>) => void;
  /** dispara quando a pessoa fala por cima: larga o modelo e não começa mais nada */
  signal?: AbortSignal;
}
export interface Answer {
  /** o que a resposta foi: 'ai', 'persona', 'care' (ajuda, sem a IA) ou a intenção que o cérebro local reconheceu */
  intent: string;
  text: string;
  tools: UsedTool[];
  suggestions: string[];
  created: CreatedItem[];
  links: { type: string; id: string; title: string }[];
  brain: 'ai' | 'local';
  model?: string;
  context?: { limit: number; prompt_tokens?: number; compacted: boolean };
  ai_error?: string;
}
const answered = (intent: string, text: string, brain: Answer['brain']): Answer => ({ intent, text, brain, tools: [], suggestions: [], created: [], links: [] });

export async function respond(turn: Turn): Promise<Answer> {
  const { context, text, attachments, persona } = turn, danger = inDanger(text);
  const help = () => answered('care', careAnswer(context.user), 'local');
  if (!aiEnabled) return danger ? help() : orCare(turn, persona ? answered('persona', `A persona ${persona.name} precisa da IA, que está desligada neste servidor. Para falar com o app sem IA, abra uma conversa com o Sigo.`, 'local') : answerLocally(turn));
  const role = persona ? personaRole(context.user, persona, text, context.source === 'voice') : sigoRole(context, text, attachments.length > 0);
  const used: UsedTool[] = [];
  try {
    return await converse(turn, role, used);
  } catch (error) {
    const changes = changesMade(used);
    if (turn.signal?.aborted) {
      if (!changes.length) throw turn.signal.reason;
      return { ...answered('ai', interruptedAfter(changes), 'ai'), tools: used }; // o que já foi feito fica na conversa, para a IA não fazer de novo
    }
    const reason = messageOf(error), outage = error instanceof OutOfCredit ? 'credit' : 'failure';
    console.warn(`  IA falhou (${role.name}):`, reason);
    if (danger) return { ...help(), tools: used, ai_error: reason };
    if (persona) return { ...orCare(turn, answered('persona', outage === 'credit' ? NO_CREDIT() : 'A IA não respondeu agora. Tente de novo daqui a pouco.', 'ai')), tools: used, ai_error: reason };
    // se a IA já mudou algo, o cérebro local não repete (criaria o lembrete duas vezes)
    if (changes.length) return { ...answered('ai', `Feito (${changes.join(', ')}), mas a IA parou de responder antes de terminar.`, 'ai'), tools: used, ai_error: reason };
    return saveLate(redoable(context.xp, () => ({ ...orCare(turn, answerLocally(turn, outage)), ai_error: reason })));
  }
}
/** Sem a IA e sem ter entendido: se a pessoa parece não estar bem, ou disse há pouco nesta conversa que queria morrer, a resposta é ajuda. */
function orCare({ context: { user }, text, conversationId, messageId }: Turn, reply: Answer): Answer {
  if (reply.intent !== 'fallback' && reply.intent !== 'persona') return reply; // era um pedido simples, e foi atendido
  const lately = () => all<{ content: string }>("SELECT content FROM chat_messages WHERE conversation_id=? AND role='user' AND id!=? AND created_at>? ORDER BY created_at DESC LIMIT 6", conversationId, messageId, Date.now() - CARE_MS);
  return maybeUnwell(text) || lately().some(({ content }) => inDanger(content)) ? answered('care', careNotice(user), 'local') : reply;
}
const interruptedAfter = (changes: string[]) => tr(`Feito (${changes.join(', ')}). Parei aí porque você falou de novo.`, `Done (${changes.join(', ')}). I stopped there because you spoke again.`);
const CARE_MS = 12 * 3600_000;
const NO_CREDIT = () => tr('Estou sem a IA agora: acabou o crédito dela no OpenRouter. Quando recarregar, volto a conversar.', "I don't have my AI right now: its OpenRouter credit ran out. Once it's topped up, we can talk again.");

async function converse({ context: { user, source }, text, attachments, conversationId, messageId, onTool, signal }: Turn, role: Role, used: UsedTool[]): Promise<Answer> {
  const danger = inDanger(text), voice = source === 'voice', maxAnswer = attachments.length ? ANSWER.files : ANSWER.normal;
  const tools = role.tools.map(asFunction), toolTokens = textTokens(JSON.stringify(tools));
  const question: ChatMessage = { role: 'user', content: withAttachments(user, stamp(user, Date.now()) + (text.trim() || 'O que tem neste anexo?'), attachments) };

  // o histórico fica com o que sobra depois das instruções, das ferramentas, da mensagem e da resposta
  const fixed = textTokens(role.instructions('')) + toolTokens + messageTokens(question) + maxAnswer + TOOLS_ROOM;
  const history = await historyOf(user, conversationId, messageId, Math.max(0, TOKEN_LIMIT - fixed), summarizeFor(role, signal));
  // sem ferramentas nesta chamada, o histórico vai sem as chamadas antigas: há provedor que recusa
  const past = tools.length ? history.messages : history.messages.filter(message => message.role !== 'tool' && !('tool_calls' in message));
  const messages: ChatMessage[] = [system(role.instructions(history.summary)), ...past, question], turnStart = messages.length;

  let promptTokens = 0, rechecked = false, wasEmpty = false;
  const ask = async (choice?: 'none'): Promise<Reply> => {
    shrinkToolAnswers(messages, turnStart, TOKEN_LIMIT - maxAnswer - toolTokens);
    const reply = await chat(messages, { max_tokens: maxAnswer, timeout: voice ? 30000 : 90000, signal, ...(tools.length ? { tools, tool_choice: choice } : {}) });
    promptTokens = Math.max(promptTokens, reply.promptTokens);
    return reply;
  };
  const finish = ({ content }: Reply): Answer => ({
    ...answered(role.intent, danger ? withHelp(user, content) : content || emptyAnswer(used), 'ai'), tools: used, created: used.flatMap(createdItem), model: config.llm.model,
    context: { limit: TOKEN_LIMIT, prompt_tokens: promptTokens || undefined, compacted: history.compacted },
  });

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const reply = await ask();
    if (reply.toolCalls.length) {
      messages.push(...await runTools(reply, role, used, onTool, signal));
      continue;
    }
    if (!wasEmpty && (!reply.content || (voice && reply.cut))) {
      console.warn(`  resposta ${reply.content ? 'cortada' : 'vazia'}; pedindo de novo`);
      messages.push({ role: 'user', content: WAS_EMPTY });
      wasEmpty = true;
      continue;
    }
    const problem = rechecked || danger ? null : role.recheck(reply.content, used);
    if (!problem) return finish(reply);
    console.warn(`  ${problem.why}; pedindo de novo:`, reply.content.slice(0, 80));
    if (problem.keepDraft) messages.push({ role: 'assistant', content: reply.raw });
    messages.push({ role: 'user', content: problem.request });
    rechecked = true;
  }
  messages.push({ role: 'user', content: OUT_OF_ROUNDS });
  return finish(await ask('none'));
}
const WAS_EMPTY = '[sistema] Sua resposta não chegou inteira. Se a pessoa pediu para criar ou marcar algo e isso ainda não foi feito, chame a ferramenta agora. Depois responda, em poucas palavras. Se não entendeu uma palavra, pergunte.';
/** Vazia de novo: só diz que fez se fez. */
const emptyAnswer = (used: UsedTool[]): string => (changesMade(used).length ? (isEn() ? 'Done.' : 'Pronto.') : isEn() ? "I couldn't answer that. Can you say it another way?" : 'Não consegui responder. Pode falar de outro jeito?');
const OUT_OF_ROUNDS = '[sistema] Acabaram as chamadas de ferramenta desta mensagem. Responda só com o que as respostas das ferramentas confirmaram. Se ficou algo por fazer, diga o quê e que a pessoa pode pedir para continuar.';

const summarizeFor = (role: Role, signal?: AbortSignal): Summarize => (previous, conversation) => complete([
  system(role.summaryPrompt), { role: 'user', content: `${previous ? `Resumo anterior:\n${previous}\n\n` : ''}Conversa para resumir:\n${conversation}` },
], { max_tokens: 700, temperature: 0.2, timeout: 90000, signal });

/* ---------- ferramentas ---------- */
const asFunction = ({ name, description, input_schema }: Role['tools'][number]): FunctionTool => ({ type: 'function', function: { name, description, parameters: input_schema } });

/** Roda as ferramentas pedidas e devolve as mensagens que entram na conversa: o pedido e a resposta de cada uma. */
async function runTools({ raw, toolCalls, cut }: Reply, role: Role, used: UsedTool[], onTool: Turn['onTool'], signal: Turn['signal']): Promise<ChatMessage[]> {
  const answers: ToolMessage[] = [], sent: ToolCall[] = [];
  for (const call of toolCalls) {
    signal?.throwIfAborted(); // a que já começou termina; as outras, não
    const { name } = call.function, args = parseArgs(call.function.arguments);
    let result: unknown;
    if (args) {
      const slow = name === WEB_SEARCH.name; // a pesquisa leva uns segundos: a tela avisa antes
      try {
        if (slow) onTool?.(name, args);
        result = await role.run(name, args);
        used.push({ name, args, result });
        if (!slow) onTool?.(name, args);
      } catch (error) { result = { error: messageOf(error) }; }
    } else result = { error: cut ? CALL_CUT : CALL_BROKEN };
    // há provedor que recusa JSON quebrado no histórico
    sent.push(args ? call : { ...call, function: { name, arguments: '{}' } });
    answers.push({ role: 'tool', tool_call_id: call.id, content: shortJson(result, role.maxResult) });
  }
  return [{ role: 'assistant', content: raw, tool_calls: sent }, ...answers];
}
const CALL_CUT = 'Esta chamada veio cortada (a resposta passou do tamanho máximo) e NÃO foi feita. Mande de novo em partes menores (no extrato, até 30 lançamentos por chamada).';
const CALL_BROKEN = 'Os argumentos não vieram em JSON válido e a chamada NÃO foi feita. Tente de novo.';

/** null = JSON quebrado, em geral cortado no fim da resposta. */
function parseArgs(json: string | undefined): Record<string, unknown> | null {
  if (!json?.trim()) return {};
  try {
    const args: unknown = JSON.parse(json);
    return isObject(args) ? args : null;
  } catch { return null; }
}
function shortJson(value: unknown, max: number): string {
  const text = JSON.stringify(value ?? null);
  return text.length > max ? text.slice(0, max) + '… (cortado)' : text;
}

/** Lembrete e nota ganham um atalho na resposta. */
function createdItem({ name, args, result }: UsedTool): CreatedItem[] {
  const type = args.tipo === 'lembrete' ? 'reminder' : args.tipo === 'nota' ? 'note' : null;
  return name === 'criar' && type && isObject(result) && result.created && isObject(result.item) && result.item.id ? [{ type, id: String(result.item.id) }] : [];
}

const SHORT_ANSWER = 1500;
/** Se as consultas desta mensagem encherem o espaço, as respostas mais longas encolhem, da mais antiga para a mais nova. */
function shrinkToolAnswers(messages: ChatMessage[], from: number, max: number): void {
  let total = totalTokens(messages);
  for (const message of messages.slice(from)) {
    if (total <= max) return;
    if (message.role !== 'tool' || message.content.length <= SHORT_ANSWER) continue;
    total -= messageTokens(message);
    message.content = message.content.slice(0, SHORT_ANSWER) + '… (cortado para caber)';
    total += messageTokens(message);
  }
}
