import { Component, DestroyRef, inject, input } from '@angular/core';
import { ModalActions, ModalHead } from './modal-parts';
import { ModalService } from './modal.service';

export interface ConfirmQuestion { title: string; text: string; ok: string; /** botão vermelho; por padrão, sim */ danger?: boolean }

@Component({
  selector: 'sigo-confirm-dialog',
  imports: [ModalActions, ModalHead],
  template: `
    <sigo-modal-head [heading]="question().title" />
    <p class="muted">{{ question().text }}</p>
    <sigo-modal-actions>
      <button class="btn" (click)="modal.close()">Cancelar</button>
      <button class="btn" [class.danger]="danger()" [class.pri]="!danger()" (click)="accept()">{{ question().ok }}</button>
    </sigo-modal-actions>`,
})
export class ConfirmDialog {
  readonly question = input.required<ConfirmQuestion>();
  readonly answer = input.required<(yes: boolean) => void>();
  protected readonly modal = inject(ModalService);
  protected readonly danger = () => this.question().danger ?? true;

  constructor() { inject(DestroyRef).onDestroy(() => this.answer()(false)); }
  protected accept(): void { this.answer()(true); this.modal.close(); }
}
