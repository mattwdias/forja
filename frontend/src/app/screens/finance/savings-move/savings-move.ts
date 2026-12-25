import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CURRENCY_SIGN, parseMoney } from '../../../core/format';
import type { SavingsGoalDto } from '../../../model/api.types';
import { FinanceService } from '../../../service/finance.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Guarda ou retira dinheiro de uma caixinha. */
@Component({
  selector: 'sigo-savings-move',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head [heading]="direction() === 'deposit' ? 'Guardar na caixinha' : 'Retirar da caixinha'" [sub]="goal().name" />
    <sigo-field [label]="'Valor (' + currency + ')'"><input class="input" inputmode="decimal" [(ngModel)]="amount" autofocus></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">{{ direction() === 'deposit' ? 'Guardar' : 'Retirar' }}</button></div>`,
})
export class SavingsMove {
  readonly goal = input.required<SavingsGoalDto>();
  readonly direction = input.required<'deposit' | 'withdraw'>();
  protected readonly modal = inject(ModalService);
  private readonly finance = inject(FinanceService);
  protected readonly currency = CURRENCY_SIGN;
  protected readonly amount = signal('');
  protected save(): void {
    const amount = parseMoney(this.amount());
    if (amount > 0) void this.modal.closeAfter(this.finance.moveSavings(this.goal(), this.direction(), amount));
  }
}
