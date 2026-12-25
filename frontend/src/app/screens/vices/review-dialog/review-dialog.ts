import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RelapseDto, ViceDto } from '../../../model/api.types';
import { ToastService } from '../../../service/toast.service';
import { ViceService } from '../../../service/vice.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Revisar uma recaída: o que a pessoa aprendeu, que também pode virar o plano da hora difícil. */
@Component({
  selector: 'sigo-review-dialog',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Revisar a recaída" sub="Sem julgamento. Entender o que puxou é o que muda a próxima vez." />
    <sigo-field label="O que aconteceu e o que aprendi"><textarea class="input" rows="3" autofocus [(ngModel)]="lesson" placeholder="Ex.: Domingo à noite, sozinho, com o celular na cama."></textarea></sigo-field>
    <sigo-field label="Meu plano pra essa hora" note="(aparece na tela de vícios)"><textarea class="input" rows="2" [(ngModel)]="plan" placeholder="Quando a vontade vier, eu vou…"></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar revisão</button></div>`,
})
export class ReviewDialog {
  readonly vice = input.required<ViceDto>();
  readonly relapse = input.required<RelapseDto>();
  protected readonly modal = inject(ModalService);
  private readonly vices = inject(ViceService);
  private readonly toast = inject(ToastService);
  protected readonly lesson = signal('');
  protected readonly plan = linkedSignal(() => this.vice().plan || '');
  protected save(): void {
    const lesson = this.lesson().trim();
    if (lesson) this.modal.closeAfter(this.vices.review(this.vice(), this.relapse(), lesson, this.plan().trim())).catch(error => this.toast.error(error));
  }
}
