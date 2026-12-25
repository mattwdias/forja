import { Component, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ViceDto } from '../../../model/api.types';
import { ViceService } from '../../../service/vice.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** O que fazer quando a vontade vier. */
@Component({
  selector: 'sigo-plan-dialog',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Seu plano pra essa hora" sub="Quando a vontade vier, o que você vai fazer? Curto e concreto funciona melhor." />
    <sigo-field><textarea class="input" rows="3" autofocus [(ngModel)]="plan" placeholder="Ex.: Quando a vontade vier, não vou levar o celular pro banheiro."></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar plano</button></div>`,
})
export class PlanDialog {
  readonly vice = input.required<ViceDto>();
  protected readonly modal = inject(ModalService);
  private readonly vices = inject(ViceService);
  protected readonly plan = linkedSignal(() => this.vice().plan || '');
  protected save(): void { void this.modal.closeAfter(this.vices.savePlan(this.vice(), this.plan().trim())); }
}
