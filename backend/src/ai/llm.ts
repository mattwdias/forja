// O modelo de linguagem, numa API no formato da OpenAI (/chat/completions): OpenRouter por padrão, ou um servidor próprio (config.llm).
import type { AttachmentDto } from '../../../shared/api.types.ts';
import { config } from '../config.ts';
import { rowOf } from '../db/db.ts';
import type { User } from '../game/user.ts';
import { unstamp } from './context.ts';

const { llm } = config;
/** O raciocínio conta dentro de max_tokens: com ele ligado, a resposta ganha esta folga. */
const REASONING_ROOM = 1024;
const TEXT_FILE_MAX = 40000; // caracteres de um anexo de texto (~12 mil tokens)

export const aiEnabled = llm.enabled;
export const aiStatus = () => ({ connected: llm.enabled, model: llm.enabled ? llm.model : null, provider: llm.enabled ? (llm.openrouter ? 'openrouter' : llm.url) : null });

/* ---------- mensagens ---------- */
export type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } } | { type: 'file'; file: { filename: string; file_data: string } };
export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export interface UserMessage { role: 'system' | 'user'; content: string | Part[] }
export interface ToolMessage { role: 'tool'; tool_call_id: string; content: string }
export type ChatMessage = UserMessage | ToolMessage | { role: 'assistant'; content: string; tool_calls?: ToolCall[] };
export interface FunctionTool { type: 'function'; function: { name: string; description: string; parameters: object } }
/** Ferramenta que o próprio OpenRouter roda. */
export interface ServerTool { type: `openrouter:${string}`; parameters: object }

/** O texto da pessoa com os anexos: imagem vai como imagem, PDF como arquivo, texto como texto. */
export function withAttachments(user: User, text: string, attachments: AttachmentDto[]): string | Part[] {
  if (!attachments.length) return text;
  const files = attachments.map(({ id }) => rowOf('media', user, "AND id=? AND kind='chat'", id)).filter(file => file !== undefined);
  return [...files.map(({ mime, name, data }) => attachmentPart(mime, name || 'arquivo', data)), { type: 'text', text }];
}
function attachmentPart(mime: string, name: string, data: Buffer): Part {
  if (/^image\/(png|jpe?g|webp|gif)$/.test(mime)) return { type: 'image_url', image_url: { url: `data:${mime};base64,${data.toString('base64')}` } };
  if (mime === 'application/pdf' && llm.openrouter) return { type: 'file', file: { filename: name, file_data: `data:application/pdf;base64,${data.toString('base64')}` } };
  if (/^text\/|json|xml|csv|markdown/.test(mime) || /\.(md|txt|csv|json)$/i.test(name)) return { type: 'text', text: `Arquivo ${name}:\n${data.toString('utf8').slice(0, TEXT_FILE_MAX)}` };
  return { type: 'text', text: `[Anexo ${name} (${mime}): este tipo de arquivo ainda não dá para ler.]` };
}

/* ---------- chamada ---------- */
export interface ChatOptions { max_tokens: number; temperature?: number; tools?: (FunctionTool | ServerTool)[]; tool_choice?: 'none' | 'required'; timeout?: number; signal?: AbortSignal }
export interface Reply {
  /** já sem o raciocínio e sem o carimbo de hora */
  content: string;
  raw: string;
  toolCalls: ToolCall[];
  /** as páginas que a pesquisa na web achou */
  sources: Source[];
  /** quanto a conversa ocupou de verdade */
  promptTokens: number;
  /** passou do tamanho máximo: a última chamada de ferramenta pode ter vindo pela metade */
  cut: boolean;
}
export interface Source { title: string; url: string; content: string }
/** Acabou o crédito no provedor: tentar de novo não resolve, só recarregar. */
export class OutOfCredit extends Error {}
interface Completion {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[]; annotations?: { url_citation?: Partial<Source> }[] }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number };
  error?: { message?: string; code?: number | string };
}

/** Sem devolver o texto do raciocínio, e só provedores que não guardam os dados. */
const openRouterOptions = {
  reasoning: { exclude: true },
  provider: { data_collection: 'deny' }, plugins: [{ id: 'file-parser', pdf: { engine: llm.pdfEngine } }],
};

export async function chat(messages: ChatMessage[], { max_tokens, temperature = 0.4, tools, tool_choice, timeout = 90000, signal }: ChatOptions): Promise<Reply> {
  if (!llm.enabled) throw new Error('IA desligada');
  const response = await fetch(`${llm.url}/chat/completions`, {
    method: 'POST', signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]),
    headers: { 'content-type': 'application/json', ...(llm.key ? { authorization: `Bearer ${llm.key}` } : {}), ...(llm.openrouter ? { 'x-title': 'Sigo' } : {}) },
    body: JSON.stringify({
      model: llm.model, reasoning_effort: llm.reasoning, temperature, messages, tools, tool_choice,
      max_tokens: max_tokens + (llm.reasoning === 'none' ? 0 : REASONING_ROOM),
      ...(llm.openrouter ? openRouterOptions : {}),
    }),
  });
  const { choices, usage, error } = await response.json().catch(() => ({})) as Completion, [choice] = choices ?? [];
  if (!response.ok || error) {
    const Failure = response.status === 402 || Number(error?.code) === 402 ? OutOfCredit : Error;
    throw new Failure(`IA ${response.status}: ${error?.message || response.statusText}`);
  }
  if (!choice?.message) throw new Error('IA respondeu sem mensagem');
  const raw = choice.message.content || '';
  const sources = (choice.message.annotations ?? []).flatMap(({ url_citation: { title = '', url = '', content = '' } = {} }) => url && content ? [{ title, url, content }] : []);
  return { content: clean(raw), raw, toolCalls: choice.message.tool_calls ?? [], sources, promptTokens: usage?.prompt_tokens ?? 0, cut: choice.finish_reason === 'length' };
}
const clean = (text: string): string => unstamp(text.replace(/<think>[\s\S]*?<\/think>/g, '')).trim();

/** Um pedido avulso, sem ferramentas nem conversa (Gerar quest, Escanear, resumo). */
export const complete = async (messages: ChatMessage[], options: ChatOptions): Promise<string> => (await chat(messages, { timeout: 30000, ...options })).content;
