import { Component, computed, inject } from '@angular/core';
import { LOCALE } from '../../../core/i18n/language';
import { FilePick } from '../../../ui/file-pick/file-pick';
import { Icon } from '../../../ui/icon/icon';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { ModalService } from '../../../ui/modal/modal.service';
import { SearchField } from '../../../ui/search-field/search-field';
import { NotesStore } from '../notes-store.service';
import { askVaultPassword } from '../vault-dialog/vault-dialog';

const MAX_TAGS = 16;

/** Busca, pastas, tags, cofre e a lista de notas. */
@Component({ selector: 'sigo-notes-side', imports: [FilePick, Icon, LoadError, Loading, SearchField], templateUrl: './notes-side.html', host: { class: 'notes-side card', role: 'complementary' } })
export class NotesSide {
  protected readonly notes = inject(NotesStore);
  private readonly modal = inject(ModalService);
  protected readonly tags = computed(() => this.notes.folders().tags.slice(0, MAX_TAGS));
  protected dateOf(time: number | string): string { return new Date(time).toLocaleDateString(LOCALE); }

  /** Entrar sempre pede a senha, mesmo que o servidor ainda esteja com o cofre aberto. */
  protected async openVault(): Promise<void> {
    if (!this.notes.vault() && await askVaultPassword(this.modal, 'Digite a senha do login para abrir as notas ocultas.')) await this.notes.enterVault();
  }
}
