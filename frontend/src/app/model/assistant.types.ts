import type { SpokenSentence } from '../../voice/protocol';
import type { Effects } from './api.types';

/** Formato do JSON de /api/assistant e /api/personas. */

export interface PersonaBrief { id: string; name: string; icon: string; deleted?: boolean }
export interface ConversationDto { id: string; title: string; persona: PersonaBrief | null; updated_at: string }
export interface AttachmentDto { id: string; name: string; mime: string; size: number; url: string }
export interface ToolUse { name: string; args?: { o_que?: string; tipo?: string } }
export interface MessageDto {
  id: string; role: 'user' | 'assistant'; content: string; created_at?: string;
  attachments?: AttachmentDto[]; tools?: ToolUse[]; suggestions?: string[]; created?: unknown[];
  /** a conversa ficou longa e o começo virou um resumo */
  context?: { compacted?: boolean };
  /** resposta por voz: as frases com os fonemas */
  speech?: SpokenSentence[];
}
export interface AssistantInfo { ai_connected: boolean; model: string | null }
export interface AnswerDto { conversation_id: string; message: MessageDto; reply: MessageDto }
export interface Question { content: string; conversation_id?: string | null; persona_id?: string; voice?: boolean; attachment_ids?: string[] }
export type AnswerEvent =
  | { type: 'start' } | { type: 'ping' }
  | ({ type: 'tool' } & ToolUse)
  | { type: 'done'; data: AnswerDto; effects: Effects }
  | { type: 'error'; error: { code: string; message: string } };
export type RoteiroStart = { started: false } | { started: true; conversation: ConversationDto; message: MessageDto };

export interface PersonaSource { kind: 'note' | 'folder' | 'tag'; value: string; label?: string; folder?: string; missing?: boolean }
export interface PersonaKnowledge { notes: number; tokens: number; mode: 'inline' | 'search'; private_skipped: number }
export interface PersonaDto extends PersonaBrief { template: string | null; prompt_preview: string; prompt?: string; sources: PersonaSource[]; knowledge: PersonaKnowledge }
export interface PersonaTemplate { key: string; name: string; icon: string; description: string; prompt: string; suggested_sources: PersonaSource[] }
export interface PersonaPreview { notes: { title: string }[]; tokens: number; budget: number; mode: 'inline' | 'search'; private_skipped: number }
export interface PersonaInput { name: string; icon: string; prompt: string; sources: Pick<PersonaSource, 'kind' | 'value'>[]; template?: string | null }
