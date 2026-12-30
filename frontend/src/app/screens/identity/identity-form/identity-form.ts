import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ValueGroup } from '../../../model/api.types';
import { lines } from '../../../core/format';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Um grupo em edição: o título e os itens, um por linha. A chave só existe para a tela não recriar o campo ao digitar. */
interface GroupDraft { key: number; title: string; text: string }

/** Os três grupos que servem de ponto de partida para quem ainda não tem nenhum. Podem ser renomeados ou apagados. */
const STARTER_GROUPS = ['Para mim mesmo', 'Para com os outros', 'Para minha companheira'];

/** Quem a pessoa é e os seus valores e princípios: o que sustenta (em grupos) e o que rejeita. */
@Component({
  selector: 'sigo-identity-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Identidade e valores" sub="Quem eu sou, meus valores e princípios. É o critério das metas." />
    <sigo-field label="Quem eu sou"><textarea class="input short" rows="2" [(ngModel)]="whoIAm"></textarea></sigo-field>
    <h3 class="mt24 mb12">Valores e princípios</h3>
    <p class="small muted mb12">O que eu sustento, em grupos. Dê um nome a cada grupo (por exemplo, "Para mim mesmo") ou deixe sem nome.</p>
    @for (group of groups(); track group.key; let i = $index) {
      <div class="group-edit mb16">
        <div class="row gap6 end">
          <div class="fill"><sigo-field label="Nome do grupo"><input class="input" [ngModel]="group.title" (ngModelChange)="patch(i, { title: $event })" /></sigo-field></div>
          <button class="btn sm" (click)="remove(i)">Apagar grupo</button>
        </div>
        <sigo-field label="Itens" note="(um por linha)"><textarea class="input" rows="3" [ngModel]="group.text" (ngModelChange)="patch(i, { text: $event })"></textarea></sigo-field>
      </div>
    } @empty {
      <p class="small muted mb12">Nenhum grupo ainda. Adicione um para começar.</p>
    }
    <button class="btn sm mb16" (click)="add()">Adicionar grupo</button>
    <sigo-field label="O que eu rejeito" note="(um por linha)"><textarea class="input" rows="4" [(ngModel)]="reject"></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class IdentityForm {
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  private readonly life = inject(StateService).life;
  protected readonly whoIAm = signal(this.life().settings.identity.who_i_am);
  protected readonly reject = signal(this.life().settings.identity.i_reject.join('\n'));
  private nextKey = 0;
  protected readonly groups = signal<GroupDraft[]>(this.start());

  private start(): GroupDraft[] {
    const saved = this.life().settings.identity.i_sustain;
    if (!saved.length) return STARTER_GROUPS.map(title => this.draft({ title, items: [] }));
    return saved.map(group => this.draft(group));
  }
  private draft({ title, items }: ValueGroup): GroupDraft {
    return { key: this.nextKey++, title, text: items.join('\n') };
  }
  protected patch(i: number, change: Partial<Pick<GroupDraft, 'title' | 'text'>>): void {
    this.groups.update(list => list.map((group, j) => j === i ? { ...group, ...change } : group));
  }
  protected remove(i: number): void {
    this.groups.update(list => list.filter((_, j) => j !== i));
  }
  protected add(): void {
    this.groups.update(list => [...list, this.draft({ title: '', items: [] })]);
  }
  protected save(): void {
    const i_sustain: ValueGroup[] = this.groups().map(({ title, text }) => ({ title: title.trim(), items: lines(text) }));
    void this.modal.closeAfter(this.goals.saveIdentity({ who_i_am: this.whoIAm().trim(), i_sustain, i_reject: lines(this.reject()) }));
  }
}
