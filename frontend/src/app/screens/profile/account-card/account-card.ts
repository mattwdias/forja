import { Component, computed, inject } from '@angular/core';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { Biometrics } from './biometrics';
import { EmailForm } from './email-form';
import { PasswordForm } from './password-form';

/** E-mail, senha e biometria da conta. */
@Component({
  selector: 'sigo-account-card',
  imports: [Icon],
  host: { class: 'card' },
  template: `
    <div class="ctitle"><span>E-mail e senha</span><sigo-icon name="lock" [size]="16" /></div>
    <div class="mb12"><div class="lbl pf-email" translate="no">{{ email() }}</div><div class="small muted">É com ele que você entra e recebe os avisos da conta.</div></div>
    <div class="col">
      <button class="btn block" (click)="changeEmail()"><sigo-icon name="edit" [size]="14" /> Trocar e-mail</button>
      <button class="btn block" (click)="changePassword()"><sigo-icon name="key" [size]="14" /> Trocar senha</button>
      <button class="btn block" (click)="openBiometrics()"><sigo-icon name="fingerprint" [size]="14" /> Entrar com biometria</button>
    </div>`,
})
export class AccountCard {
  private readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  protected readonly email = computed(() => this.life().user.email);
  protected changeEmail(): void { this.modal.open(EmailForm); }
  protected changePassword(): void { this.modal.open(PasswordForm); }
  protected openBiometrics(): void { this.modal.open(Biometrics); }
}
