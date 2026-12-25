import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../service/auth.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

@Component({
  selector: 'sigo-password-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Trocar senha" sub="Mínimo de 8 caracteres." />
    <form (ngSubmit)="save()">
      <sigo-field label="Senha atual"><input class="input" name="current" type="password" [(ngModel)]="current" autocomplete="current-password" autofocus></sigo-field>
      <sigo-field label="Senha nova"><input class="input" name="next" type="password" [(ngModel)]="next" autocomplete="new-password" minlength="8"></sigo-field>
      <div class="row end"><button type="button" class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" type="submit">Trocar</button></div>
    </form>`,
})
export class PasswordForm {
  protected readonly modal = inject(ModalService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected async save(): Promise<void> {
    try {
      await this.auth.changePassword(this.current(), this.next());
      this.modal.close();
      this.toast.show('Senha alterada');
    } catch (error) { this.toast.error(error); }
  }
}
