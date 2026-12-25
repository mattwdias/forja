import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { canUsePasskey } from '../../core/passkey';
import { PreludeService } from '../../layout/prelude/prelude.service';
import { ApiError } from '../../service/api.service';
import { AuthService } from '../../service/auth.service';
import { ToastService } from '../../service/toast.service';
import { Field } from '../../ui/field/field';
import { Icon } from '../../ui/icon/icon';
import { LanguageSwitch } from '../../ui/language-switch/language-switch';
import { AuthFlowService, type AuthMode } from './auth-flow.service';

const TITLES: Record<AuthMode, string> = {
  login: 'Entrar no Sigo', register: 'Criar conta', forgot: 'Esqueci a senha', sent: 'Confirme seu e-mail', reset: 'Nova senha', busy: 'Um instante…', info: '',
};
const SUBTITLES: Partial<Record<AuthMode, string>> = {
  login: 'Use o email e a senha da sua conta.', register: 'Você vai receber um e-mail para confirmar o endereço.',
  forgot: 'Digite o e-mail da conta e enviamos um link para criar uma senha nova.', reset: 'Escolha uma senha com pelo menos 8 caracteres.',
};
const SUBMIT: Partial<Record<AuthMode, string>> = { login: 'Entrar', register: 'Criar conta', forgot: 'Enviar link', reset: 'Salvar e entrar' };

/** Entrar, criar conta e senha esquecida. */
@Component({
  selector: 'sigo-auth',
  imports: [Field, FormsModule, Icon, LanguageSwitch],
  templateUrl: './auth.html',
  styleUrl: './auth.scss',
})
export class Auth {
  protected readonly flow = inject(AuthFlowService);
  private readonly auth = inject(AuthService);
  private readonly prelude = inject(PreludeService);
  private readonly toast = inject(ToastService);

  protected readonly mode = computed(() => this.flow.screen().mode);
  protected readonly title = computed(() => this.flow.screen().title ?? TITLES[this.mode()]);
  protected readonly subtitle = computed(() => this.flow.screen().text ?? SUBTITLES[this.mode()]);
  protected readonly submitLabel = computed(() => SUBMIT[this.mode()]);
  protected readonly asksEmail = computed(() => this.mode() !== 'reset');
  protected readonly asksPassword = computed(() => this.mode() !== 'forgot');

  protected readonly name = signal('');
  protected readonly password = signal('');
  protected readonly biometrics = resource({ loader: canUsePasskey });
  protected readonly waiting = signal(false);

  protected async submit(): Promise<void> {
    const mode = this.mode(), email = this.flow.email().trim(), password = this.password();
    try {
      if (mode === 'forgot') {
        await this.auth.forgotPassword(email);
        this.flow.show('info', { title: 'Confira seu e-mail', text: `Se existir uma conta com ${email}, enviamos um link para criar uma senha nova. Ele vale por 1 hora.` });
      } else if (mode === 'reset') {
        await this.auth.resetPassword(this.flow.screen().token!, password);
        this.flow.show('login');
        this.toast.show('Senha alterada. Você já está dentro.');
      } else if (mode === 'register') {
        if (await this.auth.register({ email, password, name: this.name() })) this.flow.show('sent'); else this.prelude.show();
      } else {
        await this.auth.login({ email, password });
        this.prelude.show();
      }
      this.password.set('');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'email_not_verified') {
        this.flow.show('sent');
        return this.toast.show({ text: 'Confirme seu e-mail para entrar.', bad: true });
      }
      this.toast.error(error);
    }
  }

  protected async enterWithBiometrics(): Promise<void> {
    this.waiting.set(true);
    try { await this.auth.loginWithPasskey(); this.prelude.show(); } catch (error) { this.toast.error(error); }
    finally { this.waiting.set(false); }
  }
  protected async resend(): Promise<void> {
    try {
      await this.auth.resendVerification(this.flow.email());
      this.toast.show('E-mail reenviado. Pode levar um minuto.');
    } catch (error) { this.toast.error(error); }
  }
  protected go(event: Event, mode: AuthMode): void { event.preventDefault(); this.flow.show(mode); }
}
