import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Note, NoteLink } from '../../../model/api.types';
import { LINK_KIND, LINK_TYPES } from '../../../model/note-links';
import { ConnectionService } from '../../../service/connection.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { Icon } from '../../../ui/icon/icon';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { NotesStore } from '../notes-store.service';

const keyOf = ({ type, id }: Pick<NoteLink, 'type' | 'id'>) => `${type}:${id}`;

/** Escolhe a que a nota se refere: metas, hábitos, rotina, outras notas… */
@Component({
  selector: 'sigo-link-dialog',
  imports: [FormsModule, Icon, LoadError, Loading, ModalHead],
  template: `
    <sigo-modal-head heading="Ligar a…" sub="Escolha a que esta nota se refere. Dá para marcar vários." />
    <input class="input" [(ngModel)]="query" placeholder="Filtrar" autofocus>
    <div class="mt12 nlinks">
      @if (targets.isLoading()) { <sigo-loading /> } @else if (targets.error()) { <sigo-load-error (again)="targets.reload()" /> } @else {
        @for (group of groups(); track group.type) {
          <div class="flabel mt12 mb8" [style.color]="group.color"><sigo-icon [name]="group.icon" [size]="12" /> {{ group.plural }}</div>
          <div class="row wrap gap6">@for (target of group.items; track target.id) { <button class="chip" [class.on]="chosen().has(keyOf(target))" (click)="toggle(target)">{{ target.label }}</button> }</div>
        } @empty { <div class="muted small">Nada encontrado.</div> }
      }
    </div>
    <div class="row mt16 end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar ligações</button></div>`,
})
export class LinkDialog {
  readonly note = input.required<Note>();
  protected readonly modal = inject(ModalService);
  private readonly notes = inject(NotesStore);
  private readonly life = inject(StateService).life;
  private readonly toast = inject(ToastService);
  protected readonly keyOf = keyOf;
  protected readonly query = signal('');
  protected readonly targets = resource({ loader: () => this.notes.linkTargets(), defaultValue: [] });
  private readonly found = computed(() => (this.targets.hasValue() ? this.targets.value() : []));
  protected readonly chosen = linkedSignal(() => new Set(this.note().linked_items.map(keyOf)));
  protected readonly groups = computed(() => {
    const query = this.query().toLowerCase(), found = this.found().filter(target => target.label.toLowerCase().includes(query));
    return LINK_TYPES.map(type => ({ type, ...LINK_KIND[type], plural: this.life().named(LINK_KIND[type].label).replace(/ão$/, 'õe') + 's', items: found.filter(target => target.type === type) })).filter(group => group.items.length);
  });

  constructor() { inject(ConnectionService).reloadWhenBack(this.targets); }

  protected toggle(target: NoteLink): void {
    const chosen = new Set(this.chosen());
    if (!chosen.delete(keyOf(target))) chosen.add(keyOf(target));
    this.chosen.set(chosen);
  }
  protected async save(): Promise<void> {
    const everything = new Map([...this.note().linked_items, ...this.found()].map(target => [keyOf(target), target]));
    const links = [...this.chosen()].map(key => everything.get(key)!).map(({ type, id }) => ({ type, id }));
    if (!(await this.notes.setLinks(links))) return;
    this.modal.close();
    this.toast.show('Ligações salvas');
  }
}
