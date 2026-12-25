import type { ConversationDto, CreatedItem, MessageDto, RoteiroStart, ToolUse } from '../../../../shared/api.types.ts';
import { opening } from '../../ai/day-plan.ts';
import { all, fromJson, insert, owned, remove, rowsOf, update, value } from '../../db/db.ts';
import type { ConversationRow, MessageRow } from '../../db/tables.ts';
import { saveUser, today, type User } from '../../game/user.ts';
import { iso } from '../../lib/dates.ts';
import { uid } from '../../lib/util.ts';
import { personaBrief } from '../personas/personas.service.ts';
import * as attachments from './attachments.service.ts';

/** O que fica guardado junto do texto (chat_messages.meta) e volta na mensagem. */
export type MessageMeta = Omit<MessageDto, 'id' | 'role' | 'content' | 'created_at' | 'speech'> & {
  voice?: boolean; intent?: string; brain?: 'ai' | 'local'; model?: string; ai_error?: string; tools?: ToolUse[]; created?: CreatedItem[]; links?: { type: string; id: string; title: string }[];
};
const messageDto = ({ id, role, content, created_at, meta }: MessageRow): MessageDto => ({ id, role, content, created_at: iso(created_at), ...fromJson<MessageMeta>(meta, {}) });
const conversationDto = (row: ConversationRow): ConversationDto => ({
  id: row.id, title: row.title, persona: row.persona_id ? personaBrief(row.persona_id) : null, created_at: iso(row.created_at), updated_at: iso(row.updated_at),
  last_message: value<string>('SELECT content FROM chat_messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 1', row.id)?.slice(0, 120) ?? '',
});
const messagesOf = (conversationId: string): MessageDto[] => all<MessageRow>('SELECT * FROM chat_messages WHERE conversation_id=? ORDER BY created_at', conversationId).map(messageDto);

export const conversations = (user: User): ConversationDto[] => rowsOf('chat_conversations', user, 'ORDER BY updated_at DESC').map(conversationDto);
export const conversation = (user: User, id: string): ConversationDto => conversationDto(owned('chat_conversations', id, user));
export const withMessages = (user: User, id: string) => ({ ...conversation(user, id), messages: messagesOf(id) });

const MAX_TITLE = 80;
export function open(user: User, title = 'Nova conversa', persona_id: string | null = null): ConversationDto {
  const id = uid(), now = Date.now();
  if (persona_id) owned('personas', persona_id, user);
  insert('chat_conversations', { id, user_id: user.id, title, persona_id, created_at: now, updated_at: now });
  return conversation(user, id);
}
export function rename(user: User, id: string, title: string): ConversationDto {
  update('chat_conversations', owned('chat_conversations', id, user).id, { title: title.slice(0, MAX_TITLE) });
  return conversation(user, id);
}
export function destroy(user: User, id: string) {
  owned('chat_conversations', id, user);
  attachments.remove(user, messagesOf(id).flatMap(message => message.attachments ?? []));
  remove('chat_conversations', id);
  return { deleted: id };
}

export function addMessage(user: User, conversationId: string, role: MessageRow['role'], content: string, meta: MessageMeta, created_at = Date.now()): MessageDto {
  const row: MessageRow = { id: uid(), user_id: user.id, conversation_id: conversationId, role, content, meta: JSON.stringify(meta), created_at };
  insert('chat_messages', row);
  if (role === 'assistant') update('chat_conversations', conversationId, { updated_at: created_at });
  return messageDto(row);
}

/** Na primeira vez do dia, uma conversa que já começa pelo roteiro. */
export function startDay(user: User): RoteiroStart {
  const day = today(user);
  if (user.settings.roteiro_day === day) return { started: false };
  user.settings.roteiro_day = day;
  saveUser(user);
  const { text, suggestions } = opening(user), { id } = open(user, 'Roteiro de hoje');
  const message = addMessage(user, id, 'assistant', text, { intent: 'roteiro', brain: 'local', tools: [], suggestions, created: [], links: [] });
  return { started: true, conversation: conversation(user, id), message };
}
