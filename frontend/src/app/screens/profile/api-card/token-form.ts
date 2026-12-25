import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BASE_PATH } from '../../../core/base-path';
import { AuthService } from '../../../service/auth.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Cria um token de API. Ele só aparece uma vez, com um exemplo pronto para o terminal. */
@Component({
  selector: 'sigo-token-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    @if (token(); as token) {
      <sigo-modal-head heading="Token criado" sub="Copie agora: ele não aparece de novo." />
      <textarea class="input short mono" readonly [value]="token"></textarea>
      <div class="flabel mt16 mb8">Teste no terminal</div>
      <textarea class="input mono pf-curl" readonly [value]="example()"></textarea>
      <div class="row mt16 end"><button class="btn" (click)="copy()">Copiar token</button><button class="btn white" (click)="modal.close()">Pronto</button></div>
    } @else {
      <sigo-modal-head heading="Novo token de API" sub="Dê um nome para lembrar quem usa." />
      <sigo-field><input class="input" [(ngModel)]="name" placeholder="Ex: meu-agente" aria-label="Nome do token" autofocus></sigo-field>
      <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="create()">Criar</button></div>
    }`,
})
export class TokenForm {
  protected readonly modal = inject(ModalService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly name = signal('');
  protected readonly token = signal('');
  protected readonly example = computed(() => `curl -s ${location.origin}${BASE_PATH}/api/dashboard \\\n  -H "Authorization: Bearer ${this.token()}"`);

  protected async create(): Promise<void> {
    try { this.token.set(await this.auth.createToken(this.name().trim() || 'agente')); } catch (error) { this.toast.error(error); }
  }
  protected async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.token()); this.toast.show('Token copiado'); }
    catch { this.toast.show({ text: 'O navegador não deixou copiar.', bad: true }); }
  }
}
