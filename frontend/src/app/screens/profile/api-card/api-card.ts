import { Component, inject } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { TokenForm } from './token-form';
import { TokenList } from './token-list';

/** Tokens para um agente de IA ou script usar a API. */
@Component({
  selector: 'sigo-api-card',
  imports: [Icon],
  host: { class: 'card' },
  template: `
    <div class="ctitle"><span>Acesso por API</span><sigo-icon name="key" [size]="16" /></div>
    <p class="small muted mb12">Para um agente de IA ou script usar o Sigo: crie um token sem validade e envie como <code>Authorization: Bearer …</code>. A lista de rotas está em <a class="acc" href="api" target="_blank">/api</a>.</p>
    <div class="row wrap"><button class="btn sm pri" (click)="create()"><sigo-icon name="plus" [size]="13" /> Criar token de API</button><button class="btn sm" (click)="list()">Ver tokens</button></div>`,
})
export class ApiCard {
  private readonly modal = inject(ModalService);
  protected create(): void { this.modal.open(TokenForm); }
  protected list(): void { this.modal.open(TokenList); }
}
