import { Component, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { lines } from '../../../core/format';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Quem a pessoa é e os seus valores e princípios: o que sustenta e o que rejeita. */
@Component({
  selector: 'sigo-identity-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Identidade e valores" sub="Quem eu sou, meus valores e princípios. É o critério das metas." />
    <sigo-field label="Quem eu sou"><textarea class="input short" rows="2" [(ngModel)]="whoIAm"></textarea></sigo-field>
    <h3 class="mt24 mb12">Valores e princípios</h3>
    <sigo-field label="O que eu sustento" note="(um por linha)"><textarea class="input" rows="4" [(ngModel)]="sustain"></textarea></sigo-field>
    <sigo-field label="O que eu rejeito" note="(um por linha)"><textarea class="input" rows="4" [(ngModel)]="reject"></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class IdentityForm {
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  private readonly life = inject(StateService).life;
  protected readonly whoIAm = linkedSignal(() => this.life().settings.identity.who_i_am);
  protected readonly sustain = linkedSignal(() => this.life().settings.identity.i_sustain.join('\n'));
  protected readonly reject = linkedSignal(() => this.life().settings.identity.i_reject.join('\n'));
  protected save(): void {
    void this.modal.closeAfter(this.goals.saveIdentity({ who_i_am: this.whoIAm().trim(), i_sustain: lines(this.sustain()), i_reject: lines(this.reject()) }));
  }
}
