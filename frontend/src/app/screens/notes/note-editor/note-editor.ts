import { afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { download, safeName } from '../../../core/files';
import { Fullscreen } from '../../../core/fullscreen';
import { LOCALE } from '../../../core/i18n/language';
import { t } from '../../../core/i18n/translator';
import type { Note, NoteLink } from '../../../model/api.types';
import type { Option } from '../../../model/labels';
import { ConnectionService } from '../../../service/connection.service';
import { ToastService } from '../../../service/toast.service';
import { Icon } from '../../../ui/icon/icon';
import { Markdown } from '../../../ui/markdown/markdown';
import { ModalService } from '../../../ui/modal/modal.service';
import { Tabs } from '../../../ui/tabs/tabs';
import { LinkChip } from '../link-chip/link-chip';
import { LinkDialog } from '../link-dialog/link-dialog';
import { NotesStore } from '../notes-store.service';

const INDENT = '  ';

/**
 * A nota aberta, em Ler ou Editar. Em tela cheia o próprio cartão cobre o app, então o salvamento sozinho segue igual;
 * onde o navegador deixa (no iPhone não), ele também entra em tela cheia.
 */
@Component({
  selector: 'sigo-note-editor',
  imports: [Icon, LinkChip, Markdown, Tabs],
  templateUrl: './note-editor.html',
  host: {
    class: 'card hl note-card',
    '[class.nfull]': 'full()', '[class.editing]': 'draft()',
    '[attr.role]': 'full() ? "dialog" : null', '[attr.aria-modal]': 'full() || null', '[attr.aria-label]': 'full() ? note().title : null',
    '(document:keydown.escape)': 'leaveFull()',
    '(document:keydown.control.s)': 'saveNow($event)', '(document:keydown.meta.s)': 'saveNow($event)',
  },
})
export class NoteEditor {
  readonly note = input.required<Note>();
  readonly wiki = output<string>();
  protected readonly notes = inject(NotesStore);
  protected readonly connection = inject(ConnectionService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly titleField = viewChild<ElementRef<HTMLInputElement>>('title');
  private readonly bodyField = viewChild<ElementRef<HTMLTextAreaElement>>('body');
  private readonly fullscreen = new Fullscreen(() => this.full.set(false));

  protected readonly modes: Option<'read' | 'edit'>[] = [['read', 'Ler'], ['edit', 'Editar']];
  protected readonly full = signal(false);
  protected readonly draft = this.notes.draft;
  /** o Markdown como está na tela, mesmo que ainda não tenha sido salvo */
  protected readonly text = computed(() => (this.draft() ?? this.note()).body);
  protected readonly detail = computed(() => {
    const { folder, words, updated_at, tags } = this.note();
    return `${folder ? folder + ' · ' : ''}${words} palavras · editada ${new Date(updated_at).toLocaleString(LOCALE)}${tags.length ? ' · ' + tags.map(tag => '#' + tag).join(' ') : ''}`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.fullscreen.destroy());
    // entrou em Editar: cursor no texto, ou no título de uma nota nova
    afterRenderEffect(() => {
      if (!this.notes.editing()) return;
      const { title, body } = untracked(this.note), field = this.titleField()?.nativeElement;
      if (!body && title === t('Nova nota')) { field?.focus(); field?.select(); return; }
      const text = this.bodyField()!.nativeElement;
      text.setSelectionRange(0, 0);
      text.focus();
    });
  }

  protected toggleFull(): void {
    if (this.full()) return this.leaveFull();
    void this.fullscreen.enter();
    this.full.set(true);
    this.refocus();
  }
  protected leaveFull(): void {
    if (!this.full() || this.modal.current()) return;
    this.fullscreen.leave();
    this.full.set(false);
    this.refocus();
  }
  /** Volta para o texto; em Ler, solta o botão, para a barra apagar enquanto a pessoa lê. */
  private refocus(): void { this.draft() ? this.bodyField()?.nativeElement.focus() : (document.activeElement as HTMLElement | null)?.blur(); }
  protected saveNow(event: Event): void {
    if (!this.draft()) return;
    event.preventDefault();
    void this.notes.save();
  }
  protected indent(event: Event): void {
    event.preventDefault();
    const field = event.target as HTMLTextAreaElement;
    field.setRangeText(INDENT, field.selectionStart, field.selectionEnd, 'end');
    this.notes.change({ body: field.value });
  }

  protected async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.text()); this.toast.show('Nota copiada'); }
    catch { this.toast.show({ text: 'O navegador não deixou copiar.', bad: true }); }
  }
  /** Só o texto: o título vai no nome do arquivo, de onde o Importar o lê de volta. */
  protected download(): void {
    const { title } = this.draft() ?? this.note();
    download(new Blob([this.text()], { type: 'text/markdown;charset=utf-8' }), `${safeName(title) || t('Sem título')}.md`);
  }

  protected async remove(): Promise<void> {
    if (await this.modal.confirm({ title: 'Apagar nota?', text: `"${this.note().title}" some para sempre.`, ok: 'Apagar' })) await this.notes.remove();
  }
  protected link(): void { this.modal.open(LinkDialog, { inputs: { note: this.note() }, wide: true }); }
  protected unlink(removed: NoteLink): void { void this.notes.setLinks(this.note().linked_items.filter(link => link !== removed).map(({ type, id }) => ({ type, id }))); }
}
