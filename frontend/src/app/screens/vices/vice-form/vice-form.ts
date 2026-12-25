import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ViceService } from '../../../service/vice.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

@Component({
  selector: 'sigo-vice-form',
  imports: [Field, FormsModule, Icon, ModalHead],
  template: `
    <sigo-modal-head heading="Rastrear novo vício" sub="Só o nome. O contador começa hoje e sobe sozinho." />
    <sigo-field label="Nome do vício"><input class="input" [(ngModel)]="name" placeholder="Ex: cafeína depois das 18h" autofocus></sigo-field>
    <sigo-field label="Já está limpo há quantos dias?" note="(opcional)"><input class="input vc-days" type="number" min="0" [(ngModel)]="cleanDays"></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()"><sigo-icon name="plus" [size]="16" /> Adicionar</button></div>`,
})
export class ViceForm {
  protected readonly modal = inject(ModalService);
  private readonly vices = inject(ViceService);
  protected readonly name = signal('');
  protected readonly cleanDays = signal<number | null>(0);
  protected save(): void {
    const name = this.name().trim();
    if (name) void this.modal.closeAfter(this.vices.create(name, this.cleanDays() || 0));
  }
}
