import { Injectable, inject } from '@angular/core';
import { lightPhoto } from '../core/images';
import type {
  AnswerDto, AnswerEvent, AssistantInfo, AttachmentDto, ConversationDto, Effects, MessageDto, Question, RoteiroStart, SpokenSentence, ToolUse,
  WriteResult,
} from '../model/api.types';
import { ApiError, ApiService } from './api.service';

/** A AWS recebe até ~6 MB por chamada; as fotos são reduzidas antes, então podem ser maiores. */
const MAX_FILE = 4 * 1048576, MAX_PHOTO = 25 * 1048576;
const isPhoto = (file: File) => file.type.startsWith('image/');
export const isTooBig = (file: File) => file.size > (isPhoto(file) ? MAX_PHOTO : MAX_FILE);

export interface AskOptions {
  /** a pergunta já está guardada, nesta conversa */
  onAsked?(conversation: string): void;
  /** o que a IA está consultando */
  onTool?(tool: ToolUse): void;
  /** larga a resposta. O Sigo só para de fazê-la quando a próxima mensagem da conversa leva `interrupt` */
  signal?: AbortSignal;
}
export interface Transcription { title?: string; text: string }

/** Chat com o Sigo e com as personas: /api/assistant. */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly api = inject(ApiService);

  info() { return this.api.get<AssistantInfo>('/api/assistant'); }
  conversations() { return this.api.get<ConversationDto[]>('/api/assistant/conversations'); }
  async messages(conversation: string) { return (await this.api.get<{ messages: MessageDto[] }>('/api/assistant/conversations/' + conversation)).messages; }

  /** Manda uma mensagem. A resposta pode levar um minuto. */
  async ask(question: Question, { onAsked, onTool, signal }: AskOptions = {}): Promise<{ data: AnswerDto; effects: Effects }> {
    let answer: { data: AnswerDto; effects: Effects } | null = null;
    await this.api.stream<AnswerEvent>('/api/assistant/messages', { ...question, stream: true }, event => {
      signal?.throwIfAborted();
      if (event.type === 'asked') onAsked?.(event.conversation_id);
      else if (event.type === 'tool') onTool?.(event);
      else if (event.type === 'done') answer = event;
      else if (event.type === 'error') throw new ApiError(event.error.message, event.error.code);
    }, signal);
    if (!answer) throw new ApiError('A resposta foi interrompida. Tente de novo.');
    return answer;
  }

  /** Na primeira chamada do dia, o servidor cria uma conversa que começa pelo roteiro de hoje. */
  async startDay() { return (await this.api.request<WriteResult<RoteiroStart>>('POST', '/api/assistant/roteiro/start', {}, { quiet: true })).data; }

  async upload(file: File): Promise<AttachmentDto> {
    const light = await lightPhoto(file);
    if (light.size > MAX_FILE) throw new ApiError('o arquivo passa de 4 MB');
    return this.api.upload<AttachmentDto>('/api/assistant/attachments', light, light.type || 'application/octet-stream');
  }
  async uploadAll(files: File[]): Promise<string[]> {
    const ids: string[] = [];
    for (const file of files) ids.push((await this.upload(file)).id);
    return ids;
  }
  /** A IA lê as páginas e devolve só o texto: nada é gravado. */
  async transcribe(attachments: string[], kind: 'note' | 'diary') {
    return (await this.api.request<WriteResult<Transcription>>('POST', '/api/assistant/transcribe', { attachment_ids: attachments, kind })).data;
  }

  /** Frases com fonemas, para a voz do aparelho. */
  async phonemes(text: string) {
    return (await this.api.request<WriteResult<{ sentences: SpokenSentence[] }>>('POST', '/api/voice/phonemize', { text }, { quiet: true })).data.sentences;
  }
}
