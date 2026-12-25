import { Component, computed, inject, input, signal } from '@angular/core';
import { t } from '../../core/i18n/translator';
import { ModalActions, ModalHead } from '../../ui/modal/modal-parts';
import { ModalService } from '../../ui/modal/modal.service';

/** As dicas têm um pouco de HTML (<b>), então são traduzidas inteiras antes de ir para a tela. */
@Component({
  selector: 'sigo-tips-list',
  imports: [ModalActions, ModalHead],
  template: `
    <sigo-modal-head heading="Dicas desta tela" />
    <ol class="col list">@for (tip of texts(); track $index) { <li class="muted" [innerHTML]="tip"></li> }</ol>
    <sigo-modal-actions><button class="btn white" (click)="modal.close()">Entendi</button></sigo-modal-actions>`,
})
export class TipsList {
  readonly tips = input.required<string[]>();
  protected readonly texts = computed(() => this.tips().map(t));
  protected readonly modal = inject(ModalService);
}

/** Uma dica por vez, na primeira visita à tela. */
@Component({
  selector: 'sigo-tips-walkthrough',
  template: `
    <div class="eyebrow">Dica {{ step() + 1 }} de {{ tips().length }}</div>
    <p class="mt12 lead-text" [innerHTML]="text()"></p>
    <div class="row mt24 between">
      <button class="btn" (click)="modal.close()">Agora não</button>
      <button class="btn white" (click)="next()">{{ last() ? 'Entendi' : 'Próxima' }}</button>
    </div>`,
})
export class TipsWalkthrough {
  readonly tips = input.required<string[]>();
  protected readonly step = signal(0);
  protected readonly text = computed(() => t(this.tips()[this.step()]));
  protected readonly last = computed(() => this.step() === this.tips().length - 1);
  protected readonly modal = inject(ModalService);

  protected next(): void { if (this.last()) this.modal.close(); else this.step.update(step => step + 1); }
}
