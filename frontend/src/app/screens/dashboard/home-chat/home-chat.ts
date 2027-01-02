import { Component, DestroyRef, DOCUMENT, ElementRef, ViewEncapsulation, afterRenderEffect, effect, inject, signal, viewChild } from '@angular/core';
import { fileIcon } from '../../../core/files';
import { Fullscreen } from '../../../core/fullscreen';
import { pickedFiles } from '../../../core/images';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { VoiceMode } from '../voice-mode/voice-mode';
import { VoiceModeService } from '../voice-mode/voice-mode.service';
import { ChatAvatar } from './chat-avatar';
import { ChatMessageView } from './chat-message/chat-message';
import { ChatWelcome } from './chat-welcome/chat-welcome';
import { HomeChatService } from './home-chat.service';
// import { PersonaMenu } from './persona-menu/persona-menu';

const MAX_INPUT_HEIGHT = 140, SLIDE_MS = 520;

/**
 * O chat mora no Início: a barra "Fale com o Sigo" é o campo de mensagem. Ao mandar (ou tocar em Enviar com a barra vazia),
 * o painel desliza e abre espaço para a conversa em cima da barra. Em tela cheia, ele cobre o app.
 */
@Component({
  selector: 'sigo-home-chat',
  imports: [ChatAvatar, ChatMessageView, ChatWelcome, Icon, /* PersonaMenu, */ VoiceMode],
  templateUrl: './home-chat.html',
  styleUrl: './home-chat.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class HomeChat {
  protected readonly chat = inject(HomeChatService);
  protected readonly voice = inject(VoiceModeService);
  private readonly modal = inject(ModalService);
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');
  private readonly fullscreen = new Fullscreen(() => this.maximized.set(false));

  protected readonly maximized = signal(false);
  protected readonly dragging = signal(false);
  /** o botão do menu "Falar com", enquanto ele está aberto */
  protected readonly whoAnchor = signal<DOMRect | null>(null);
  protected readonly fileIcon = fileIcon;

  constructor() {
    const { body } = inject(DOCUMENT);
    this.chat.load();
    if (this.chat.open()) void this.chat.openDay();
    if (this.chat.voiceRequested()) { this.chat.voiceRequested.set(false); setTimeout(() => this.voice.start(), 300); }
    effect(() => { body.classList.toggle('hc-max', this.maximized()); });
    afterRenderEffect(() => {
      this.chat.messages(); this.chat.busy(); this.chat.status(); this.maximized();
      const { nativeElement } = this.list();
      nativeElement.scrollTop = nativeElement.scrollHeight;
    });
    inject(DestroyRef).onDestroy(() => { body.classList.remove('hc-max'); this.fullscreen.destroy(); });
  }

  protected submit(): void {
    const field = this.field().nativeElement, text = field.value, hasFile = this.chat.files().some(file => file.uploaded);
    field.focus();
    if (!text.trim() && !hasFile) { this.show(); void this.chat.openDay(); return; } // barra vazia: só abre a conversa
    field.value = '';
    this.grow();
    void this.send(text);
  }
  /** Não foi? O texto volta para o campo, se a pessoa ainda está na mesma conversa. */
  protected async send(text: string): Promise<void> {
    this.show();
    const { visit } = this.chat;
    if (await this.chat.send(text) || visit !== this.chat.visit) return;
    const field = this.field().nativeElement;
    if (!field.value) { field.value = text; this.grow(); }
  }
  protected toggleWho(event: Event): void {
    this.whoAnchor.update(anchor => (anchor ? null : (event.currentTarget as Element).getBoundingClientRect()));
  }
  /** Trocar de pessoa começa outra conversa: cada uma é com um só. */
  protected talkTo(persona: string | null): void {
    if (persona !== (this.chat.persona()?.id ?? null)) this.chat.talkTo(persona);
    this.focus();
  }
  protected startNew(): void { this.chat.startNew(); this.focus(); }
  protected close(): void { this.minimize(); this.chat.open.set(false); }
  protected focus(): void { this.field().nativeElement.focus(); }

  protected toggleMaximized(): void {
    if (this.maximized()) return this.minimize();
    void this.fullscreen.enter();
    this.maximized.set(true);
    this.chat.open.set(true);
    this.focus();
  }
  private minimize(): void { this.maximized.set(false); this.fullscreen.leave(); }
  protected onEscape(): void { if (this.maximized() && !this.whoAnchor() && !this.modal.current() && !this.voice.on()) this.minimize(); }

  protected grow(): void {
    const field = this.field().nativeElement;
    field.style.height = 'auto';
    field.style.height = Math.min(field.scrollHeight, MAX_INPUT_HEIGHT) + 'px';
  }
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.submit();
  }
  protected onPaste(event: ClipboardEvent): void {
    if (!event.clipboardData?.files.length) return;
    event.preventDefault();
    void this.chat.addFiles(event.clipboardData.files);
  }
  protected onPick(event: Event): void { void this.chat.addFiles(pickedFiles(event)); }
  protected onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragging.set(true);
  }
  protected onDragLeave(event: DragEvent): void { if (!this.panel().nativeElement.contains(event.relatedTarget as Node | null)) this.dragging.set(false); }
  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (event.dataTransfer?.files.length) void this.chat.addFiles(event.dataTransfer.files);
  }

  /** Depois do deslize, o campo fica à vista (no celular, acima da barra de baixo). */
  private show(): void {
    if (this.chat.open()) return;
    this.chat.open.set(true);
    setTimeout(() => { if (!this.maximized()) this.panel().nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, SLIDE_MS);
  }
}
