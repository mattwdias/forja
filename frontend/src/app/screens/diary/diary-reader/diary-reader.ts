import { Component, computed, inject, input } from '@angular/core';
import { longDay } from '../../../core/format';
import type { Day } from '../../../model/api.types';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';
import { ModalActions, ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { DiaryEditor } from '../diary-editor/diary-editor';
import { canWriteOn } from '../diary-window';

/** Reler um dia do diário. */
@Component({
  selector: 'sigo-diary-reader',
  imports: [Icon, ModalActions, ModalHead],
  template: `
    <sigo-modal-head [heading]="title()" sub="Entrada do diário" />
    @if (entry(); as entry) {
      <p class="dy-read" translate="no">{{ entry.text }}</p>
      @if (gratitude().length) {
        <div class="flabel mt24 mb8">Gratidão</div>
        <ul class="col list gap4">@for (item of gratitude(); track $index) { <li translate="no">{{ item }}</li> }</ul>
      }
      @if (entry.milestone) { <div class="flabel mt24 mb8">Marco do dia</div><div class="bar-accent" translate="no">{{ entry.milestone }}</div> }
    }
    <sigo-modal-actions>
      @if (editable()) { <button class="btn" (click)="edit()"><sigo-icon name="edit" [size]="15" /> Editar</button> }
      <button class="btn white" (click)="modal.close()">Fechar</button>
    </sigo-modal-actions>`,
})
export class DiaryReader {
  readonly day = input.required<Day>();
  protected readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  protected readonly title = computed(() => longDay(this.day()));
  protected readonly entry = computed(() => this.life().diary.get(this.day()));
  protected readonly gratitude = computed(() => (this.entry()?.gratitude ?? []).filter(Boolean));
  protected readonly editable = computed(() => canWriteOn(this.day()));
  protected edit(): void { this.modal.open(DiaryEditor, { inputs: { day: this.day() }, sticky: true }); }
}
