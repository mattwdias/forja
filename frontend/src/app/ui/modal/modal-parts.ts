import { Component, inject, input } from '@angular/core';
import { Icon } from '../icon/icon';
import { ModalService } from './modal.service';

/** Título da janela, com o botão de fechar. */
@Component({
  selector: 'sigo-modal-head',
  imports: [Icon],
  host: { class: 'mhead' },
  template: `
    <div><h2>{{ heading() }}</h2>@if (sub()) { <p class="muted small">{{ sub() }}</p> }</div>
    <button class="iconbtn" (click)="modal.close()" aria-label="Fechar"><sigo-icon name="x" /></button>`,
})
export class ModalHead {
  readonly heading = input.required<string>();
  readonly sub = input('');
  protected readonly modal = inject(ModalService);
}

/** Botões no pé da janela, à direita. */
@Component({ selector: 'sigo-modal-actions', host: { class: 'row mt24 end' }, template: `<ng-content />` })
export class ModalActions {}
