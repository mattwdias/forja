import { booleanAttribute, Component, computed, inject, input, output } from '@angular/core';
import type { NoteLink } from '../../../model/api.types';
import { LINK_KIND } from '../../../model/note-links';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';
import { NotesStore } from '../notes-store.service';

/** Algo ligado a uma nota. Tocar abre; com `removable`, um x desfaz a ligação. */
@Component({
  selector: 'sigo-link-chip',
  imports: [Icon],
  host: { class: 'lchip', '[style.--c]': 'kind().color' },
  template: `
    <button class="go" (click)="notes.follow(link())"><sigo-icon [name]="kind().icon" [size]="12" /> <small>{{ life().named(kind().label) }}</small> {{ link().label }}</button>
    @if (removable()) { <button class="x" (click)="removed.emit()" aria-label="Remover ligação"><sigo-icon name="x" [size]="11" /></button> }`,
})
export class LinkChip {
  readonly link = input.required<NoteLink>();
  readonly removable = input(false, { transform: booleanAttribute });
  readonly removed = output<void>();
  protected readonly notes = inject(NotesStore);
  protected readonly life = inject(StateService).life;
  protected readonly kind = computed(() => LINK_KIND[this.link().type]);
}
