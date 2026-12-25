import { Component, inject, resource } from '@angular/core';
import { LOCALE } from '../../../core/i18n/language';
import type { ApiTokenDto } from '../../../model/api.types';
import { AuthService } from '../../../service/auth.service';
import { ConnectionService } from '../../../service/connection.service';
import { ToastService } from '../../../service/toast.service';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { ModalHead } from '../../../ui/modal/modal-parts';

/** Sessões e tokens da conta. Revogar vale na hora. */
@Component({
  selector: 'sigo-token-list',
  imports: [LoadError, Loading, ModalHead],
  template: `
    <sigo-modal-head heading="Tokens ativos" />
    @if (tokens.hasValue()) {
      @for (token of tokens.value(); track token.id) {
        <div class="item">
          <div class="fill"><div class="lbl small">{{ token.name }} @if (token.current) { <span class="tag acc">este navegador</span> }</div><div class="tiny muted">{{ describe(token) }}</div></div>
          @if (!token.current) { <button class="btn sm danger" (click)="revoke(token)">Revogar</button> }
        </div>
      }
    } @else if (tokens.error()) { <sigo-load-error (again)="tokens.reload()" /> }
    @else { <sigo-loading /> }`,
})
export class TokenList {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly tokens = resource({ loader: () => this.auth.tokens() });
  constructor() { inject(ConnectionService).reloadWhenBack(this.tokens); }

  protected describe({ kind, created_at, last_used_at }: ApiTokenDto): string {
    return `${kind === 'api' ? 'API, sem validade' : 'sessão'} · criado ${new Date(created_at).toLocaleDateString(LOCALE)}${last_used_at ? ` · usado ${new Date(last_used_at).toLocaleString(LOCALE)}` : ''}`;
  }
  protected async revoke(token: ApiTokenDto): Promise<void> {
    try { await this.auth.revokeToken(token.id); this.toast.show('Token revogado'); this.tokens.reload(); } catch (error) { this.toast.error(error); }
  }
}
