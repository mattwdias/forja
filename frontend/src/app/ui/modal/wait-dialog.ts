import { Component, input } from '@angular/core';
import { ModalHead } from './modal-parts';

/** Janela de espera de um trabalho longo (a IA lendo um arquivo). */
@Component({
  selector: 'sigo-wait-dialog',
  imports: [ModalHead],
  template: `<sigo-modal-head [heading]="heading()" [sub]="sub()" /><div class="row mt8 gap12"><i class="spin"></i><span class="muted">{{ text() }}</span></div>`,
})
export class WaitDialog {
  readonly heading = input.required<string>();
  readonly sub = input('');
  readonly text = input.required<string>();
}
/** "extrato.pdf" ou "3 páginas". */
export const describeFiles = (files: File[], plural: string) => (files.length > 1 ? `${files.length} ${plural}` : files[0].name);
