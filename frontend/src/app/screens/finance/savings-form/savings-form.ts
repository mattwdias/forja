import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CURRENCY_SIGN, parseMoney } from '../../../core/format';
import { FinanceService } from '../../../service/finance.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Nova caixinha: um objetivo e quanto ele custa. */
@Component({
  selector: 'sigo-savings-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Nova caixinha" />
    <sigo-field label="Objetivo"><input class="input" [(ngModel)]="name" placeholder="Ex: viagem, notebook" autofocus></sigo-field>
    <sigo-field [label]="'Meta (' + currency + ')'"><input class="input" inputmode="decimal" [(ngModel)]="target" placeholder="3000"></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Criar</button></div>`,
})
export class SavingsForm {
  protected readonly modal = inject(ModalService);
  private readonly finance = inject(FinanceService);
  protected readonly currency = CURRENCY_SIGN;
  protected readonly name = signal('');
  protected readonly target = signal('');
  protected save(): void {
    const name = this.name().trim(), target = parseMoney(this.target());
    if (name && target > 0) void this.modal.closeAfter(this.finance.addSavingsGoal(name, target));
  }
}
