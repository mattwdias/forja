import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EgoSide } from '../../../model/api.types';
import { EgoService } from '../../../service/ego.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Nome e ficha de um dos egos. */
@Component({
  selector: 'sigo-ego-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head [heading]="good() ? 'Seu melhor lado' : 'Seu pior lado'" />
    <sigo-field label="Nome"><input class="input" [(ngModel)]="name"></sigo-field>
    <sigo-field label="Ficha"><textarea class="input" rows="5" [(ngModel)]="profile" [placeholder]="good() ? 'O que ele faz, as regras que não quebra' : 'Quando aparece, o que fala para te convencer'"></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class EgoForm {
  readonly side = input.required<EgoSide>();
  protected readonly modal = inject(ModalService);
  private readonly egos = inject(EgoService);
  private readonly life = inject(StateService).life;
  protected readonly good = computed(() => this.side() === 'good');
  protected readonly name = linkedSignal(() => this.life().egoName(this.side()));
  protected readonly profile = linkedSignal(() => this.life().egoProfile(this.side()));
  protected save(): void {
    void this.modal.closeAfter(this.egos.save(this.side(), this.name().trim() || this.life().egoName(this.side()), this.profile().trim()));
  }
}
