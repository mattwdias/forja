import { NgComponentOutlet } from '@angular/common';
import { Component, ElementRef, ViewEncapsulation, effect, inject } from '@angular/core';
import { ModalService } from './modal.service';

/** Desenha a janela aberta por ModalService. Esc fecha; clicar fora também, menos nas que são `sticky`. */
@Component({
  selector: 'sigo-modal-host',
  imports: [NgComponentOutlet],
  styleUrl: './modal.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:keydown.escape)': 'service.close()' },
  template: `@for (modal of open(); track modal.id) {
    <div class="overlay" (mousedown)="onBackdrop($event)">
      <div class="modal" [class.wide]="modal.wide" role="dialog" aria-modal="true"><ng-container *ngComponentOutlet="modal.component; inputs: modal.inputs" /></div>
    </div>
  }`,
})
export class ModalHost {
  protected readonly service = inject(ModalService);
  protected readonly open = () => { const modal = this.service.current(); return modal ? [modal] : []; };
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => { if (this.service.current()) setTimeout(() => this.element.querySelector<HTMLElement>('[autofocus]')?.focus(), 30); });
  }
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.service.current()?.sticky) this.service.close();
  }
}
