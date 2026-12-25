import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../service/auth.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Pede a troca do e-mail, que só vale depois do link mandado para o endereço novo. */
@Component({
  selector: 'sigo-email-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Trocar e-mail" sub="Mandamos um link para o endereço novo. O e-mail só muda quando você confirmar." />
    <form (ngSubmit)="save()">
      <sigo-field label="Novo e-mail"><input class="input" name="email" type="email" [(ngModel)]="email" autocomplete="email" autofocus></sigo-field>
      <sigo-field label="Sua senha"><input class="input" name="password" type="password" [(ngModel)]="password" autocomplete="current-password"></sigo-field>
      <div class="row end"><button type="button" class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" type="submit">Enviar link</button></div>
    </form>`,
})
export class EmailForm {
  protected readonly modal = inject(ModalService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected async save(): Promise<void> {
    try {
      const { pending, email } = await this.auth.changeEmail(this.email().trim(), this.password());
      this.modal.close();
      this.toast.show(pending ? `Link enviado para ${email}. Abra o e-mail para confirmar.` : 'E-mail alterado');
      if (!pending) await this.store.refresh();
    } catch (error) { this.toast.error(error); }
  }
}
