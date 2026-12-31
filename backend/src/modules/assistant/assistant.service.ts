import type { AnswerDto, AttachmentDto, ToolUse } from '../../../../shared/api.types.ts';
import type { InnerApi } from '../../ai/api-client.ts';
import { respond, type Answer } from '../../ai/brain.ts';
import { TOKEN_LIMIT } from '../../ai/context.ts';
import { interrupt, interruptible } from '../../ai/interrupt.ts';
import { aiEnabled, aiStatus } from '../../ai/llm.ts';
import { sigoTools } from '../../ai/roles/sigo-role.ts';
import { toolDefinitions } from '../../ai/tools.ts';
import { transcribe, type PageKind } from '../../ai/transcribe.ts';
import { owned, transaction } from '../../db/db.ts';
import { isModuleOn } from '../../game/app-modules.ts';
import type { User } from '../../game/user.ts';
import type { XpContext } from '../../game/xp.ts';
import { loadMedia, saveLate, saveNow } from '../../http/store.ts';
import { badRequest, conflict, HttpError, notFound } from '../../lib/errors.ts';
import { isEn } from '../../lib/lang.ts';
import { messageOf } from '../../lib/util.ts';
import { phonemesStatus, speechOf } from '../../voice/phonemes.ts';
import { loadPersona, type LoadedPersona } from '../personas/personas.service.ts';
import * as files from './attachments.service.ts';
import { addMessage, open } from './conversations.service.ts';

export function requireAssistant(user: User): void {
  if (!isModuleOn(user, 'assistant')) throw conflict('module_disabled', 'The "assistant" module is turned off. Turn it on with PUT /api/modules/assistant {"enabled":true}');
}

export function status(user: User) {
  const { connected, model, provider } = aiStatus();
  return {
    brain: connected ? 'ai' : 'local', ai_connected: connected, model, provider, tools: (connected ? sigoTools(user) : toolDefinitions(user)).length,
    context_limit: connected ? TOKEN_LIMIT : null, enabled: isModuleOn(user, 'assistant'),
    note: connected
      ? 'A IA entende o pedido, lê fotos e PDFs anexados, consulta seus dados, cria e marca como feito, pesquisa na web o que não sabe, e explica como usar o app. Editar e apagar ficam nas telas. Conversas longas viram resumo para caber no limite. Se ela falhar, responde o cérebro local.'
      : 'Sem IA plugada: o cérebro local entende frases comuns em português e usa as ferramentas para consultar e mudar seus dados.',
  };
}

/* ---------- uma mensagem ---------- */
const MAX_MESSAGE = 4000, MAX_TITLE = 48;
export interface MessageInput { content?: string; conversation_id?: string; persona_id?: string; voice?: boolean; attachment_ids?: unknown[]; interrupt?: boolean }
export interface AnswerHandlers {
  /** a pergunta já está guardada */
  onAsked?(conversationId: string): void;
  onTool?(name: string, args: Record<string, unknown>): void;
}

export async function answer(xp: XpContext, input: MessageInput, api: InnerApi, { onAsked, onTool }: AnswerHandlers = {}): Promise<AnswerDto> {
  const { user } = xp, { content = '', voice = false } = input, attachments = await openAttachments(user, input.attachment_ids);
  if (!content.trim() && !attachments.length) throw badRequest('Send content or attachment_ids');
  const persona = personaFor(user, input);
  if (input.interrupt && input.conversation_id) await interrupt(user, input.conversation_id);

  const message = transaction(() => {
    const id = input.conversation_id ?? open(user, titleOf(content.trim() || attachments.map(file => file.name).join(', ')), persona?.id).id;
    return { conversationId: id, ...addMessage(user, id, 'user', content.slice(0, MAX_MESSAGE), { voice, ...(attachments.length ? { attachments } : {}) }) };
  });
  const { conversationId, ...question } = message;
  await saveNow(); // na AWS, grava já a mensagem da pessoa: se a IA demorar, ela não se perde
  onAsked?.(conversationId);

  // a IA pode levar alguns segundos, e as ferramentas que ela chama gravam cada uma na sua transação
  const reply = await interruptible(user, conversationId, Date.parse(question.created_at!), signal =>
    respond({ context: { user, xp, source: voice ? 'voice' : 'chat', api }, text: content, attachments, conversationId, messageId: question.id, persona, onTool, signal }));
  const answered = await saveLate(() => addMessage(user, conversationId, 'assistant', reply.text, metaOf(reply), Math.max(Date.now(), Date.parse(question.created_at!) + 1)));
  const speech = voice && phonemesStatus().ready ? { speech: speechOf(reply.text, isEn() ? 'en' : 'pt') } : {}; // o aparelho já começa a falar
  return { conversation_id: conversationId, message: question, reply: { ...answered, ...speech } };
}
const titleOf = (text: string): string => text.length > MAX_TITLE ? text.slice(0, MAX_TITLE) + '…' : text;

/** A persona vem da conversa, ou de persona_id na conversa nova. Se ela foi apagada, a conversa fica só para leitura. */
function personaFor(user: User, { conversation_id, persona_id }: MessageInput): LoadedPersona | null {
  const id = conversation_id ? owned('chat_conversations', conversation_id, user).persona_id : persona_id;
  if (!id) return null;
  const persona = loadPersona(user, id);
  if (!persona) throw conversation_id ? conflict('persona_deleted', 'The persona of this conversation was deleted. Start a new conversation.') : notFound('Persona');
  return persona;
}
const metaOf = ({ intent, brain, model, ai_error, context, tools, suggestions, created, links }: Answer) =>
  ({ intent, brain, model, ai_error, context, tools: tools.map(({ name, args, result }): ToolUse => ({ name, args, result: shortJson(result) })), suggestions, created, links });
/** A resposta da ferramenta, como fica na conversa: a IA relê no histórico. */
function shortJson(value: unknown): string {
  const text = JSON.stringify(value ?? null);
  return text.length > 600 ? text.slice(0, 600) + '…' : text;
}

/** Os anexos com os bytes já à mão: na AWS eles ficam fora do banco da pessoa, e só vêm quando alguém pede. */
async function openAttachments(user: User, ids?: unknown[]): Promise<AttachmentDto[]> {
  const wanted = files.attachmentIds(ids);
  await loadMedia(wanted);
  return files.attachments(user, wanted);
}

/* ---------- escanear ---------- */
/** Os anexos são apagados depois da leitura, tenha dado certo ou não. */
export async function scan(user: User, ids: unknown[], kind: PageKind) {
  if (!ids.length) throw badRequest('attachment_ids is empty');
  const pages = await openAttachments(user, ids);
  if (!aiEnabled) throw conflict('ai_off', 'Escanear precisa da IA ligada.');
  try {
    const page = await transcribe(user, pages, kind).catch(error => { throw new HttpError(502, 'ai_failed', 'A IA não conseguiu ler agora: ' + messageOf(error)); });
    if (!page) throw new HttpError(422, 'no_text', 'Não achei texto legível nessas imagens.');
    return { kind, ...page };
  } finally {
    transaction(() => files.remove(user, pages));
  }
}
