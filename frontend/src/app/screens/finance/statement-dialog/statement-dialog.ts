import { Component, inject, input } from '@angular/core';
import { NavigationService } from '../../../service/navigation.service';
import { Markdown } from '../../../ui/markdown/markdown';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { HomeChatService } from '../../dashboard/home-chat/home-chat.service';

/** O que a IA lançou do extrato, com a opção de seguir a conversa. */
@Component({
  selector: 'sigo-statement-dialog',
  imports: [Markdown, ModalHead],
  template: `
    <sigo-modal-head heading="Extrato lido" />
    <sigo-markdown class="as-b fn-reply" [text]="reply()" />
    <div class="row mt16 end gap8"><button class="btn" (click)="continue()">Continuar no Assistente</button><button class="btn pri" (click)="modal.close()">Fechar</button></div>`,
})
export class StatementDialog {
  readonly reply = input.required<string>();
  readonly conversationId = input.required<string>();
  protected readonly modal = inject(ModalService);
  private readonly chat = inject(HomeChatService);
  private readonly navigation = inject(NavigationService);
  protected async continue(): Promise<void> {
    this.modal.close();
    await this.chat.openConversation(this.conversationId());
    await this.navigation.go('dashboard');
  }
}
