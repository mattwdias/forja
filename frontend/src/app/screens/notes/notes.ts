import { Component, DestroyRef, ViewEncapsulation, inject } from '@angular/core';
import { t } from '../../core/i18n/translator';
import type { Option } from '../../model/labels';
import { ScanService } from '../../service/scan.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { Empty } from '../../ui/empty/empty';
// import { FilePick } from '../../ui/file-pick/file-pick';
import { Icon } from '../../ui/icon/icon';
import { LoadError } from '../../ui/load-error/load-error';
import { Loading } from '../../ui/loading/loading';
import { ModalService } from '../../ui/modal/modal.service';
import { describeFiles, WaitDialog } from '../../ui/modal/wait-dialog';
import { PageHead } from '../../ui/page-head/page-head';
import { Tabs } from '../../ui/tabs/tabs';
import { NoteEditor } from './note-editor/note-editor';
import { NotesMap } from './notes-map/notes-map';
import { NotesSide } from './notes-side/notes-side';
import { NotesStore } from './notes-store.service';

/** Anotações em Markdown, ligadas entre si e ao resto do sistema, com lista, editor e mapa. */
@Component({
  selector: 'sigo-notes',
  imports: [LoadError, Empty, /* FilePick, */ Icon, Loading, NoteEditor, NotesMap, NotesSide, PageHead, Tabs],
  templateUrl: './notes.html',
  styleUrl: './notes.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Notes {
  protected readonly notes = inject(NotesStore);
  protected readonly life = inject(StateService).life;
  private readonly scanner = inject(ScanService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  protected readonly views: Option<'list' | 'map'>[] = [['list', 'Notas'], ['map', 'Mapa']];

  constructor() {
    void this.notes.enter();
    inject(DestroyRef).onDestroy(() => void this.notes.leave());
  }

  /** Tocou num [[Título]]: abre a nota ou pergunta se é para criar. */
  protected async openTitle(title: string): Promise<void> {
    const found = await this.notes.findByTitle(title);
    if (found) return this.notes.open(found.id);
    if (await this.modal.confirm({ title: 'Criar nota?', text: `Ainda não existe uma nota chamada "${title}".`, ok: 'Criar', danger: false })) await this.notes.create(title);
  }

  /** A IA lê a foto da página, e o texto vira uma nota para a pessoa conferir. */
  protected async scan(files: File[]): Promise<void> {
    const close = this.modal.open(WaitDialog, { inputs: { heading: 'Escaneando', sub: describeFiles(files, 'páginas'), text: 'A IA está lendo a página. Leva alguns segundos.' } });
    try {
      const page = await this.scanner.readPages(files, 'note');
      if (!page) return;
      await this.notes.create(page.title || t('Página escaneada'), page.text);
      this.toast.show('Nota criada a partir da página. Confira o texto.');
    } catch (error) { this.toast.error(error); } finally { close(); }
  }
}
