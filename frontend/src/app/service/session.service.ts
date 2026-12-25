import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { NavigationService } from './navigation.service';
import { ModalService } from '../ui/modal/modal.service';

/** Sair da conta, com a pergunta antes. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalService);
  private readonly navigation = inject(NavigationService);

  async leave(): Promise<void> {
    const yes = await this.modal.confirm({ title: 'Sair da conta?', text: 'Você vai precisar entrar de novo neste navegador.', ok: 'Sair', danger: false });
    if (!yes) return;
    await this.auth.logout();
    await this.navigation.go('dashboard');
  }
}
