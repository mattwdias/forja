import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { today } from '../../../core/dates';
import { CURRENCY_SIGN, money, parseMoney } from '../../../core/format';
import type { Day, EntryType } from '../../../model/api.types';
import type { Option } from '../../../model/labels';
import { FinanceService, type Repeat } from '../../../service/finance.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Segment } from '../../../ui/segment/segment';

/** Lança uma receita ou despesa, que pode se repetir. */
@Component({
  selector: 'sigo-entry-form',
  imports: [Field, FormsModule, ModalHead, Segment],
  template: `
    <sigo-modal-head heading="Nova entrada" />
    <sigo-field label="Receita ou despesa"><sigo-segment [options]="types" [(value)]="type" /></sigo-field>
    <sigo-field [label]="'Valor (' + currency + ')'"><input #amountField class="input" inputmode="decimal" [placeholder]="zero" [(ngModel)]="amount" autofocus></sigo-field>
    <sigo-field label="Categoria"><sigo-segment [options]="categories" [(value)]="category" /></sigo-field>
    <sigo-field label="Descrição" note="(opcional)"><input class="input" [(ngModel)]="description" placeholder="Mercado, gasolina, cliente…"></sigo-field>
    <sigo-field label="Repete"><sigo-segment [options]="repeats" [(value)]="repeat" /></sigo-field>
    <sigo-field label="Data"><input class="input date" type="date" [(ngModel)]="day"></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Adicionar</button></div>`,
})
export class EntryForm {
  readonly added = input.required<(day: Day) => void>();
  protected readonly modal = inject(ModalService);
  private readonly finance = inject(FinanceService);
  private readonly amountField = viewChild.required<ElementRef<HTMLInputElement>>('amountField');
  protected readonly currency = CURRENCY_SIGN;
  protected readonly zero = money(0).replace(/[^\d.,]/g, '');
  protected readonly types: Option<EntryType>[] = [['expense', 'Despesa'], ['income', 'Receita']];
  protected readonly categories = inject(StateService).life().catalog.finance_categories.map((category): Option => [category, category]);
  protected readonly repeats: Option<Repeat>[] = [['none', 'Não repete'], ['week', 'Toda semana'], ['month', 'Todo mês'], ['year', 'Todo ano']];
  protected readonly type = signal<EntryType>('expense');
  protected readonly amount = signal('');
  protected readonly category = signal('Alimentação');
  protected readonly description = signal('');
  protected readonly repeat = signal<Repeat>('none');
  protected readonly day = signal(today());

  protected async save(): Promise<void> {
    const amount = parseMoney(this.amount()), day = this.day() || today();
    if (!(amount > 0)) return this.amountField().nativeElement.focus();
    const input = { type: this.type(), amount, category: this.category(), description: this.description().trim(), day, repeat: this.repeat() };
    if (await this.modal.closeAfter(this.finance.addEntry(input))) this.added()(day);
  }
}
