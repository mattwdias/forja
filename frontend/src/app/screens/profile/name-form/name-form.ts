import { Component, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileService } from '../../../service/profile.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

@Component({
  selector: 'sigo-name-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Seu nome" />
    <sigo-field><input class="input" [(ngModel)]="name" aria-label="Seu nome" autofocus></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class NameForm {
  protected readonly modal = inject(ModalService);
  private readonly profile = inject(ProfileService);
  private readonly current = inject(StateService).life().user.name;
  protected readonly name = linkedSignal(() => this.current);
  protected save(): void { void this.modal.closeAfter(this.profile.save({ name: this.name().trim() || this.current })); }
}
