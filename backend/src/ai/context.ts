// O que cabe na conversa com a IA: no máximo config.llm.contextTokens por mensagem.
// Quando instruções + histórico + mensagem passariam do limite, as falas mais antigas viram um resumo feito pela própria IA,
// guardado na conversa. Daí em diante vão o resumo e as falas depois dele. No app a conversa continua inteira.
import type { AttachmentDto, ToolUse } from '../../../shared/api.types.ts';
import { config } from '../config.ts';
import { all, one, update } from '../db/db.ts';
import type { ConversationRow, MessageRow } from '../db/tables.ts';
import { today, type User } from '../game/user.ts';
import { MINUTE } from '../lib/dates.ts';
import { isEn } from '../lib/lang.ts';
import { messageOf, sum } from '../lib/util.ts';
import type { ChatMessage, Part, ToolCall } from './llm.ts';

export const TOKEN_LIMIT = config.llm.contextTokens;
const KEEP = 0.35; // depois de resumir, as falas recentes ocupam até 35% do espaço do histórico
const IMAGE_TOKENS = 1500, PDF_TOKENS = 6000;
const CHARS_PER_TOKEN = 3.2; // português e JSON; conta para mais, por segurança

/* ---------- tokens ---------- */
export const textTokens = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN);
/** Imagem e PDF vão em base64, que não vira texto para o modelo: contam por um valor fixo. */
const partTokens = (part: Part): number => part.type === 'image_url' ? IMAGE_TOKENS : part.type === 'file' ? PDF_TOKENS : textTokens(part.text);
export function messageTokens(message: ChatMessage): number {
  const content = typeof message.content === 'string' ? textTokens(message.content) : sum(message.content.map(partTokens));
  return 4 + content + ('tool_calls' in message && message.tool_calls ? textTokens(JSON.stringify(message.tool_calls)) : 0);
}
export const totalTokens = (messages: ChatMessage[]): number => sum(messages.map(messageTokens));

/* ---------- data e hora ---------- */
// Sem data nas falas antigas, uma conversa de ontem à noite retomada de manhã fazia a IA repetir "já é 1h, vai dormir".
// Só as falas da pessoa levam o carimbo: nas da IA, ela passaria a escrever a data nas respostas.
const clock = (user: User, time: number): string => new Date(time).toLocaleString(isEn() ? 'en-US' : 'pt-BR', {
  timeZone: user.settings.timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
export const stamp = (user: User, time: number): string => `[${clock(user, time)}]\n`;
/** Se a IA imitar o carimbo no começo da resposta, ele sai. */
export const unstamp = (text: string): string => text.replace(/^\s*\[[^\]\n]*\b20\d\d\b[^\]\n]*\]\s*/, '');
/** A linha da hora nas instruções. */
export const nowLine = (user: User): string =>
  `Agora: ${clock(user, Date.now())} (fuso ${user.settings.timezone}). Hoje na API: ${today(user)}. A hora certa é só esta. Na conversa, as falas entre colchetes [dia e hora] mostram quando foram ditas: se a conversa parou e voltou, não repita a hora, o cumprimento nem o conselho de antes ("é tarde", "vai dormir"). Não escreva esses colchetes na resposta.`;

/* ---------- histórico ---------- */
interface Meta { attachments?: AttachmentDto[]; tools?: ToolUse[]; intent?: string; ai_error?: string }
interface Entry { row: MessageRow; meta: Meta; messages: ChatMessage[]; tokens: number }
export interface History { summary: string; messages: ChatMessage[]; compacted: boolean }
export type Summarize = (previous: string, conversation: string) => Promise<string>;

/** O resumo e as falas que cabem em `budget` tokens. Se o resumo falhar, as mais antigas só ficam de fora. */
export async function historyOf(user: User, conversationId: string, exceptMessageId: string, budget: number, summarize: Summarize): Promise<History> {
  const saved = one<ConversationRow>('SELECT * FROM chat_conversations WHERE id=?', conversationId);
  const entries = loadEntries(user, conversationId, saved?.summary_until ?? 0, exceptMessageId);
  let summary = saved?.summary ?? '', recent = entries, compacted = false;
  const size = () => (summary ? textTokens(summary) : 0) + sum(recent.map(entry => entry.tokens));
  if (size() > budget) {
    const cut = firstToKeep(entries, budget * KEEP), old = entries.slice(0, cut);
    recent = entries.slice(cut);
    if (old.length) {
      try {
        summary = await summarize(summary, transcript(old));
        if (!summary) throw new Error('resumo vazio');
        update('chat_conversations', conversationId, { summary, summary_until: old.at(-1)!.row.created_at });
        compacted = true;
      } catch (error) {
        summary = saved?.summary ?? '';
        console.warn('  não deu para resumir a conversa; as mensagens antigas ficam de fora:', messageOf(error));
      }
    }
    while (recent.length && size() > budget) recent = recent.slice(1); // ainda não coube (mensagem enorme, resumo falhou)
  }
  const messages = recent.flatMap(entry => entry.messages);
  while (messages[0]?.role === 'tool') messages.shift();
  return { summary, messages, compacted };
}

const PAUSE = 30 * MINUTE; // parou de conversar por mais tempo que isto? A fala seguinte leva a data e a hora
function loadEntries(user: User, conversationId: string, since: number, exceptId: string): Entry[] {
  let lastStamp = -Infinity;
  return all<MessageRow>('SELECT * FROM chat_messages WHERE conversation_id=? AND created_at>? AND id!=? ORDER BY created_at', conversationId, since, exceptId).map(row => {
    const meta = parseMeta(row.meta), isPause = row.role === 'user' && row.created_at - lastStamp >= PAUSE;
    if (isPause) lastStamp = row.created_at;
    const messages = row.role === 'user' ? personMessage(row, meta, isPause ? stamp(user, row.created_at) : '') : assistantMessages(row, meta);
    return { row, meta, messages, tokens: totalTokens(messages) };
  });
}
function parseMeta(meta: string): Meta {
  try { return JSON.parse(meta) as Meta; } catch { return {}; }
}
/** As mais recentes ficam inteiras até `room` tokens, começando numa fala da pessoa. */
function firstToKeep(entries: Entry[], room: number): number {
  let index = entries.length, used = 0;
  while (index > 0 && used + entries[index - 1]!.tokens <= room) used += entries[--index]!.tokens;
  while (index < entries.length && entries[index]!.row.role !== 'user') index++;
  return index;
}

const attachmentNames = ({ attachments = [] }: Meta): string => attachments.length ? `[anexos: ${attachments.map(file => file.name).join(', ')}]` : '';
function personMessage({ content }: MessageRow, meta: Meta, when: string): ChatMessage[] {
  const files = attachmentNames(meta), text = files ? `${content}\n${files}` : content;
  return text.trim() ? [{ role: 'user', content: when + text }] : [];
}
const OUTAGE_INTENTS = new Set(['fallback', 'greeting', 'persona']);
/** Vai com as ferramentas que usou: sem elas, o modelo vê "Meta criada" sem nenhuma chamada e passa a imitar, dizendo que fez sem fazer. */
function assistantMessages({ id, content }: MessageRow, { tools = [], intent = '', ai_error }: Meta): ChatMessage[] {
  if (ai_error && OUTAGE_INTENTS.has(intent)) return []; // "estou sem a IA agora": quando ela volta, não pode repetir isso
  const calls: ToolCall[] = tools.map(({ name, args = {} }, index) => ({ id: `h${id.slice(0, 8)}_${index}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }));
  return [
    ...(calls.length ? [{ role: 'assistant' as const, content: '', tool_calls: calls }] : []),
    ...calls.map((call, index) => ({ role: 'tool' as const, tool_call_id: call.id, content: tools[index]!.result ?? '{"ok":true}' })),
    ...(content.trim() ? [{ role: 'assistant' as const, content }] : []),
  ];
}

/* ---------- resumo ---------- */
/** A conversa em texto corrido, para resumir. */
function transcript(entries: Entry[]): string {
  const text = entries.map(({ row, meta }) => {
    if (row.role === 'user') return `Pessoa: ${row.content}${meta.attachments?.length ? ` ${attachmentNames(meta)}` : ''}`;
    const tools = (meta.tools ?? []).map(({ name, args = {}, result = '' }) => `${name} ${JSON.stringify(args).slice(0, 200)} → ${result.slice(0, 160)}`);
    return `Assistente: ${row.content}${tools.length ? `\n  (ferramentas: ${tools.join(' | ')})` : ''}`;
  }).join('\n');
  const max = Math.floor((TOKEN_LIMIT - 3000) * CHARS_PER_TOKEN);
  return text.length > max ? '(começo da conversa omitido)\n' + text.slice(-max) : text;
}
