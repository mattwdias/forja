import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EN, LOCALE } from '../../../core/i18n/language';
import { canUsePasskey } from '../../../core/passkey';
import type { PasskeyDto } from '../../../model/api.types';
import { AuthService } from '../../../service/auth.service';
import { ConnectionService } from '../../../service/connection.service';
import { isAndroid, isIos } from '../../../service/install.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { ModalHead } from '../../../ui/modal/modal-parts';

const deviceName = () => (isIos() ? (/ipad/i.test(navigator.userAgent) ? 'iPad' : 'iPhone') : isAndroid() ? 'Android' : /mac/i.test(navigator.platform) ? 'Mac' : EN ? 'Computer' : 'Computador');

/** Os aparelhos em que a pessoa entra com a digital ou o rosto, e o cadastro deste. */
@Component({
  selector: 'sigo-biometrics',
  imports: [Field, FormsModule, Icon, LoadError, Loading, ModalHead],
  template: `
    <sigo-modal-head heading="Entrar com biometria" sub="Entre no Sigo com a digital ou o rosto. Eles não saem do aparelho, e a senha continua valendo." />
    @if (devices.hasValue()) {
      @for (device of devices.value(); track device.id) {
        <div class="item">
          <div class="fill"><div class="lbl small" translate="no">{{ device.name }}</div><div class="tiny muted">{{ describe(device) }}</div></div>
          <button class="btn sm danger" (click)="remove(device)">Remover</button>
        </div>
      } @empty { <p class="small muted">Nenhum aparelho cadastrado.</p> }
    } @else if (devices.error()) { <sigo-load-error (again)="devices.reload()" /> }
    @else { <sigo-loading /> }

    @if (supported.value()) {
      <form class="mt24" (ngSubmit)="add()">
        <sigo-field label="Nome deste aparelho"><input class="input" name="name" [(ngModel)]="name" maxlength="40" autocomplete="off"></sigo-field>
        <sigo-field label="Sua senha"><input class="input" name="password" type="password" [(ngModel)]="password" autocomplete="current-password"></sigo-field>
        <button class="btn pri block" type="submit" [disabled]="busy() || !password()"><sigo-icon name="fingerprint" [size]="14" /> Cadastrar este aparelho</button>
      </form>
    } @else if (supported.hasValue()) { <p class="small muted mt16">Este navegador não oferece biometria. Abra o Sigo no celular, com a digital ou o rosto já configurados nele.</p> }`,
})
export class Biometrics {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly devices = resource({ loader: () => this.auth.passkeys() });
  protected readonly supported = resource({ loader: canUsePasskey });
  protected readonly name = signal(deviceName());
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  constructor() { inject(ConnectionService).reloadWhenBack(this.devices); }

  protected describe({ created_at, last_used_at }: PasskeyDto): string {
    return `Cadastrado em ${new Date(created_at).toLocaleDateString(LOCALE)}${last_used_at ? ` · última entrada em ${new Date(last_used_at).toLocaleDateString(LOCALE)}` : ''}`;
  }
  protected async add(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.addPasskey(this.password(), this.name().trim());
      this.password.set('');
      this.toast.show('Pronto: agora dá para entrar com a biometria.');
      this.devices.reload();
    } catch (error) { this.toast.error(error); }
    finally { this.busy.set(false); }
  }
  protected async remove({ id }: PasskeyDto): Promise<void> {
    try { await this.auth.removePasskey(id); this.toast.show('Biometria removida'); this.devices.reload(); } catch (error) { this.toast.error(error); }
  }
}
