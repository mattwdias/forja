import { Injectable, inject, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../service/auth.service';
import { ApiService } from '../../service/api.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';

/** sent: confirme o e-mail · reset: senha nova · busy: conferindo um link · info: aviso com o botão Entrar */
export type AuthMode = 'login' | 'register' | 'forgot' | 'sent' | 'reset' | 'busy' | 'info';
export interface AuthScreenState { mode: AuthMode; title?: string; text?: string; /** token do link de senha nova */ token?: string }
type EmailLink = 'confirm-email' | 'reset-password' | 'confirm-new-email';

/** Em que ponto a pessoa está ao entrar: qual formulário mostrar e o que os links do e-mail fazem. */
@Injectable({ providedIn: 'root' })
export class AuthFlowService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);
  readonly screen = signal<AuthScreenState>({ mode: 'login' });
  readonly email = signal('');

  show(mode: AuthMode, extra: Omit<AuthScreenState, 'mode'> = {}): void { this.screen.set({ mode, ...extra }); }

  async openEmailLink(kind: EmailLink, token: string): Promise<void> {
    if (kind === 'reset-password') { this.auth.forget(); return this.show('reset', { token }); }
    if (kind === 'confirm-email') {
      this.auth.forget();
      this.show('busy', { title: 'Confirmando seu e-mail…' });
      try {
        await this.auth.verifyEmail(token);
        this.show('login');
        this.toast.show('E-mail confirmado. Bem-vindo!');
      } catch (error) { this.showBrokenLink(error); }
      return;
    }
    try {
      const email = await this.auth.confirmNewEmail(token);
      this.toast.show(`E-mail alterado para ${email}`);
      if (this.api.token()) await this.store.refresh();
      else this.show('info', { title: 'E-mail alterado', text: 'Entre com o endereço novo.' });
    } catch (error) { if (this.api.token()) this.toast.error(error); else this.showBrokenLink(error); }
  }

  private showBrokenLink(error: unknown): void { this.show('info', { title: 'Link não funcionou', text: (error as Error).message }); }
}

/** Links que chegam por e-mail (#/confirm-email?token=…): faz o que o link pede e tira o token da barra de endereço. */
export const emailLinkGuard: CanActivateFn = route => {
  const token = route.queryParamMap.get('token');
  if (token) void inject(AuthFlowService).openEmailLink(route.routeConfig!.path as EmailLink, token);
  return inject(Router).parseUrl('/dashboard');
};
