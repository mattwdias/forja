import { Injectable, inject, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { appName } from '../../model/extensions';
import { ApiService } from '../../service/api.service';

/** O pedido de outro app do ecossistema: quem é, o desafio do segredo dele e o texto que ele confere na volta. */
interface ConnectRequest { app: string; name: string; challenge: string; state: string }

/** Entrar em outro app com a conta do Sigo (#/connect?app=…): confere quem é e devolve a pessoa a ele. O caminho inteiro está no servidor, em app-login.service.ts. */
@Injectable({ providedIn: 'root' })
export class ConnectService {
  private readonly api = inject(ApiService);
  readonly request = signal<ConnectRequest | null>(null);
  /** por que não deu para voltar ao app */
  readonly problem = signal('');

  open(request: ConnectRequest): void {
    this.request.set(request);
    this.problem.set('');
    if (this.api.token()) void this.goBack();
  }
  /** Já entrou: volta para o app. `replace`: o botão Voltar do navegador não cai aqui de novo. */
  async goBack(): Promise<void> {
    const { app, challenge, state } = this.request()!;
    try { location.replace((await this.api.request<{ data: { url: string } }>('POST', '/api/auth/apps/code', { app, challenge, state })).data.url); }
    catch (error) { if (this.api.token()) this.problem.set((error as Error).message); } // sem token, a sessão venceu: a tela já pede para entrar
  }
  /** Desiste do app e fica no Sigo. */
  cancel(): void { this.request.set(null); }
}

export const connectGuard: CanActivateFn = route => {
  const { app = '', challenge = '', state = '' } = route.queryParams as Record<string, string | undefined>, name = appName(app);
  if (name) inject(ConnectService).open({ app, name, challenge, state });
  return inject(Router).parseUrl('/dashboard');
};
