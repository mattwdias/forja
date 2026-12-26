import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { canUsePasskey } from '../../core/passkey';
import { PreludeService } from '../../layout/prelude/prelude.service';
import { ApiError, ApiService } from '../../service/api.service';
import { AuthService } from '../../service/auth.service';
import { ToastService } from '../../service/toast.service';
import { Field } from '../../ui/field/field';
import { Icon } from '../../ui/icon/icon';
import { LanguageSwitch } from '../../ui/language-switch/language-switch';
import { AuthFlowService, type AuthMode } from './auth-flow.service';
import { ConnectService } from './connect.service';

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
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly prelude = inject(PreludeService);
  private readonly toast = inject(ToastService);

  protected readonly connect = inject(ConnectService);

  /** Já com a conta aberta e a caminho de outro app, não há o que preencher. */
  protected readonly mode = computed((): AuthMode => !this.connect.request() || !this.api.token() ? this.flow.screen().mode : this.connect.problem() ? 'info' : 'busy');
  protected readonly title = computed(() => {
    const app = this.connect.request()?.name;
    if (app && this.api.token()) return this.connect.problem() ? `Não deu para abrir o ${app}` : `Abrindo o ${app}…`;
    return this.flow.screen().title ?? (app && this.mode() === 'login' ? `Entrar no ${app}` : TITLES[this.mode()]);
  });
  protected readonly subtitle = computed(() => this.connect.problem() || (this.flow.screen().text ?? (this.connect.request() && this.mode() === 'login' ? 'Com a sua conta do Sigo.' : SUBTITLES[this.mode()])));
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
        if (await this.auth.register({ email, password, name: this.name() })) this.flow.show('sent'); else this.enter();
      } else {
        await this.auth.login({ email, password });
        this.enter();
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
    try { await this.auth.loginWithPasskey(); this.enter(); } catch (error) { this.toast.error(error); }
    finally { this.waiting.set(false); }
  }
  /** Entrou: volta para o app que pediu a conta ou abre o Sigo. */
  private enter(): void { if (this.connect.request()) void this.connect.goBack(); else this.prelude.show(); }
  /** O botão do aviso: fica no Sigo, se não deu para voltar ao app, ou vai para o formulário de entrar. */
  protected leaveNotice(): void { if (this.connect.problem()) this.connect.cancel(); else this.flow.show('login'); }
  protected async resend(): Promise<void> {
    try {
      await this.auth.resendVerification(this.flow.email());
      this.toast.show('E-mail reenviado. Pode levar um minuto.');
    } catch (error) { this.toast.error(error); }
  }
  protected go(event: Event, mode: AuthMode): void { event.preventDefault(); this.flow.show(mode); }
}
