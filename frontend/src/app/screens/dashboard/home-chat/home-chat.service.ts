import { Injectable, computed, inject, signal } from '@angular/core';
import { today } from '../../../core/dates';
import type { AttachmentDto, ConversationDto, MessageDto, PersonaBrief } from '../../../model/api.types';
import { toolStatus } from '../../../model/assistant-labels';
import { AssistantService, isTooBig } from '../../../service/assistant.service';
import { ConnectionService } from '../../../service/connection.service';
import { PersonaService } from '../../../service/persona.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';

/** `fresh`: acabou de chegar, entra palavra por palavra. */
export interface ChatMessage extends MessageDto { fresh?: boolean }
export interface PendingFile {
  id: number; name: string; mime: string; preview: string | null;
  status: 'uploading' | 'ready' | 'failed'; uploaded?: AttachmentDto;
}

const MAX_FILES = 10;
/** a mensagem que ainda não voltou do servidor */
const SENDING = 'sending';
/** ferramentas que só leem não mudam nada na tela */
const CHANGES_DATA = /complete_|append_|create_|^criar$|^marcar_feito$/;

/** A conversa do Início. Continua aqui enquanto a pessoa anda pelas outras telas. */
@Injectable({ providedIn: 'root' })
export class HomeChatService {
  private readonly assistant = inject(AssistantService);
  private readonly connection = inject(ConnectionService);
  private readonly personas = inject(PersonaService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);

  readonly open = signal(false);
  /** o link pediu para já entrar no modo voz (atalho do app instalado) */
  readonly voiceRequested = signal(false);
  readonly messages = signal<ChatMessage[]>([]);
  readonly files = signal<PendingFile[]>([]);
  readonly busy = signal(false);
  /** o que a IA está fazendo agora ("consultou metas") */
  readonly status = signal('');
  /** null: ainda não sabemos */
  readonly aiConnected = signal<boolean | null>(null);
  private readonly conversationId = signal<string | null>(null);
  private readonly conversations = signal<ConversationDto[]>([]);
  private readonly chosenPersona = signal<string | null>(null);

  private readonly conversation = computed(() => this.conversations().find(({ id }) => id === this.conversationId()));
  readonly title = computed(() => this.conversation()?.title ?? '');
  /** Com quem é a conversa; null = o Sigo. Numa conversa nova, vale a escolhida. */
  readonly persona = computed<PersonaBrief | null>(() =>
    this.conversationId() ? this.conversation()?.persona ?? null : this.personas.list().find(({ id }) => id === this.chosenPersona()) ?? null);

  /** sobe quando a pessoa começa ou abre outra conversa: a resposta que ainda vinha para a anterior não volta para a tela */
  visit = 0;
  /** a pergunta falada que está sendo respondida, e a conversa dela (null: nova, e o servidor ainda não disse qual) */
  private asking: { stop: AbortController; conversation: string | null } | null = null;
  /** a conversa cuja resposta foi largada no meio: a próxima mensagem avisa o Sigo, que para de fazê-la */
  private interrupted: string | null = null;
  private account = '';
  private nextFileId = 0;
  private dayStart: { day: string; opening: Promise<MessageDto | null> } | null = null;
  /** até quando a resposta nova ainda está entrando na tela */
  animatingUntil = 0;

  constructor() { this.connection.whenBack(() => { if (this.account) this.loadLists(); }); }

  /** Chamado ao abrir o Início. Outra conta começa do zero. */
  load(): void {
    const { id } = this.store.life().user;
    if (this.account === id) return;
    if (this.account) { this.startNew(); this.chosenPersona.set(null); this.files.set([]); this.personas.list.set([]); this.dayStart = null; }
    this.account = id;
    this.loadLists();
  }
  private loadLists(): void {
    // PERSONAS DESLIGADAS: this.personas.load().catch(() => undefined);
    this.assistant.info().then(info => this.aiConnected.set(info.ai_connected)).catch(() => undefined);
    void this.loadConversations();
  }

  openFromLink(voice: boolean): void { this.open.set(true); this.voiceRequested.set(voice); }
  /** Conversa nova com a persona (null = Sigo), a partir da tela Personas. */
  talkTo(persona: string | null): void { this.startNew(); this.chosenPersona.set(persona); this.open.set(true); }
  /** A conversa nova continua com a mesma persona. */
  startNew(): void {
    // PERSONAS DESLIGADAS: const persona = this.persona();
    this.leave();
    this.chosenPersona.set(null); // persona && !persona.deleted ? persona.id : null
    this.conversationId.set(null);
    this.messages.set([]);
  }
  /** Sai da conversa sem esperar a resposta: o Sigo termina e guarda nela. */
  private leave(): void { this.visit++; this.asking = null; this.busy.set(false); this.status.set(''); }
  choosePersona(id: string | null): void { this.chosenPersona.set(id); }
  async openConversation(id: string): Promise<void> {
    await this.loadConversations();
    const messages = await this.assistant.messages(id);
    this.leave();
    this.messages.set(messages);
    this.conversationId.set(id);
    this.open.set(true);
  }

  /** A pessoa falou por cima enquanto a IA pensava: larga a resposta. A pergunta fica, e a conversa continua dela. */
  interrupt(): void {
    const { asking } = this;
    if (!asking) return;
    asking.stop.abort();
    this.asking = null;
    this.interrupted = asking.conversation;
    this.busy.set(false);
    this.status.set('');
    this.messages.update(messages => messages.map(message => (message.id === SENDING ? { ...message, id: `${SENDING}-${messages.length}` } : message)));
    if (asking.conversation === this.conversationId()) return;
    this.conversationId.set(asking.conversation);
    void this.loadConversations();
  }

  /** Devolve a resposta, ou null se a interromperam ou se não deu (o motivo já apareceu num aviso, se a pessoa ainda está na conversa). */
  async send(text: string, { voice = false } = {}): Promise<MessageDto | null> {
    const content = text.trim(), files = voice ? [] : this.files(), attachments = files.flatMap(file => file.uploaded ?? []);
    if (this.busy() || (!content && !attachments.length)) return null;
    if (!voice && this.files().some(file => file.status === 'uploading')) { this.toast.show('Espere os anexos terminarem de subir.'); return null; }
    if (!voice) this.files.set([]);
    const before = this.messages(), conversation = this.conversationId(), { visit } = this, isHere = () => visit === this.visit;
    const stop = new AbortController(), asking = { stop, conversation }, interrupt = !!conversation && conversation === this.interrupted;
    this.asking = voice ? asking : null;
    this.interrupted = null;
    this.busy.set(true);
    this.status.set('');
    this.messages.set([...before, { id: SENDING, role: 'user', content, attachments }]);
    try {
      const question = { content, conversation_id: conversation, voice, attachment_ids: attachments.map(({ id }) => id), persona_id: conversation ? undefined : this.chosenPersona() ?? undefined, ...(interrupt && { interrupt }) };
      const { data, effects } = await this.assistant.ask(question, {
        signal: stop.signal, onAsked: id => { asking.conversation = id; }, onTool: tool => { if (isHere()) this.status.set(toolStatus(tool)); },
      });
      if (this.asking === asking) this.asking = null;
      this.store.celebrate(effects);
      if (isHere()) {
        this.conversationId.set(data.conversation_id);
        this.messages.set([...before, data.message, { ...data.reply, fresh: !voice }]);
      }
      if (interrupt || data.reply.created?.length || data.reply.tools?.some(({ name }) => CHANGES_DATA.test(name))) void this.refreshState();
      if (data.conversation_id !== conversation) void this.loadConversations();
      return data.reply;
    } catch (error) {
      if (!isHere() || stop.signal.aborted) return null;
      this.asking = null;
      this.messages.set(before);
      if (!voice) this.files.update(added => [...files, ...added]);
      this.toast.error(error);
      return null;
    } finally { if (isHere() && !stop.signal.aborted) this.busy.set(false); }
  }

  /**
   * Na primeira vez do dia em que a pessoa abre o chat ou o modo voz, o Sigo puxa o roteiro de hoje.
   * Devolve a mensagem de abertura (o modo voz fala), ou null se o dia já foi aberto.
   */
  openDay(): Promise<MessageDto | null> {
    const day = today();
    if (this.chosenPersona()) return Promise.resolve(null);
    if (this.dayStart?.day !== day) this.dayStart = { day, opening: this.startDay().catch(() => { this.dayStart = null; return null; }) };
    return this.dayStart.opening;
  }
  private async startDay(): Promise<MessageDto | null> {
    const start = await this.assistant.startDay();
    if (!start.started) return null;
    this.conversations.update(list => [start.conversation, ...list.filter(({ id }) => id !== start.conversation.id)]);
    // só toma a tela se a pessoa ainda não começou outra conversa
    if (!this.conversationId() && !this.messages().length) { this.conversationId.set(start.conversation.id); this.messages.set([start.message]); }
    return start.message;
  }

  async addFiles(list: Iterable<File>): Promise<void> {
    for (const file of [...list].slice(0, MAX_FILES - this.files().length)) {
      if (isTooBig(file)) { this.toast.error(`${file.name} passa de 4 MB.`); continue; }
      const id = this.nextFileId++, isImage = file.type.startsWith('image/');
      this.files.update(files => [...files, { id, name: file.name || 'arquivo', mime: file.type, preview: isImage ? URL.createObjectURL(file) : null, status: 'uploading' }]);
      try { this.updateFile(id, { uploaded: await this.assistant.upload(file), status: 'ready' }); }
      catch (error) {
        this.updateFile(id, { status: 'failed' });
        this.toast.error(`Não consegui subir ${file.name}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
  removeFile(id: number): void { this.files.update(files => files.filter(file => file.id !== id)); }
  private updateFile(id: number, changes: Partial<PendingFile>): void { this.files.update(files => files.map(file => (file.id === id ? { ...file, ...changes } : file))); }

  private async loadConversations(): Promise<void> { try { this.conversations.set(await this.assistant.conversations()); } catch { /* sem o título: a conversa funciona igual */ } }
  /** A IA mexeu nos dados: atualiza a tela depois que a resposta terminar de entrar. */
  private async refreshState(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve)); // deixa a animação começar e dizer quanto dura
    setTimeout(() => this.store.refresh({ quiet: true }).catch(() => undefined), Math.max(0, this.animatingUntil - Date.now()));
  }
}
