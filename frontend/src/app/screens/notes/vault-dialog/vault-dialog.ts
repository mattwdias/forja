import { Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NoteService } from '../../../service/note.service';
import { ToastService } from '../../../service/toast.service';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Pede a senha do login e abre o cofre no servidor. Responde se abriu; fechar a janela conta como não. */
@Component({
  selector: 'sigo-vault-dialog',
  imports: [FormsModule, Icon, ModalHead],
  template: `
    <sigo-modal-head heading="Cofre" [sub]="reason()" />
    <form (ngSubmit)="unlock()">
      <input class="input" type="password" name="password" [(ngModel)]="password" autocomplete="current-password" placeholder="Senha do login" autofocus #field>
      <div class="row mt16 end gap8">
        <button type="button" class="btn" (click)="modal.close()">Cancelar</button>
        <button class="btn pri" type="submit"><sigo-icon name="lock" [size]="14" /> Abrir</button>
      </div>
    </form>`,
})
export class VaultDialog {
  readonly reason = input.required<string>();
  readonly answer = input.required<(opened: boolean) => void>();
  protected readonly modal = inject(ModalService);
  private readonly notes = inject(NoteService);
  private readonly toast = inject(ToastService);
  protected readonly password = signal('');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  constructor() { inject(DestroyRef).onDestroy(() => this.answer()(false)); }

  protected async unlock(): Promise<void> {
    try {
      await this.notes.unlockVault(this.password());
      this.answer()(true);
      this.modal.close();
    } catch (error) {
      this.toast.error(error);
      this.password.set('');
      this.field().nativeElement.focus();
    }
  }
}

export const askVaultPassword = (modal: ModalService, reason: string) =>
  new Promise<boolean>(answer => modal.open(VaultDialog, { inputs: { reason, answer } }));
