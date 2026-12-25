import { Component, computed, inject, output } from '@angular/core';
import { ConnectionService } from '../../service/connection.service';
import { Empty } from '../empty/empty';

/** No lugar do que não carregou. Sem conexão, tudo volta sozinho (`ConnectionService.whenBack`); o botão adianta. */
@Component({
  selector: 'sigo-load-error',
  imports: [Empty],
  template: `<sigo-empty icon="alert" [heading]="message().heading" [text]="message().text"><button class="btn mt16" [disabled]="connection.trying()" (click)="retry()">Tentar de novo</button></sigo-empty>`,
})
export class LoadError {
  /** Pedir de novo. Só com o servidor ao alcance. */
  readonly again = output<void>();
  protected readonly connection = inject(ConnectionService);
  protected readonly message = computed(() => (this.connection.lost()
    ? { heading: 'Sem conexão', text: 'Assim que a internet voltar, isto carrega sozinho.' }
    : { heading: 'Não deu para carregar', text: 'O servidor não respondeu como devia. Tente de novo em instantes.' }));

  protected retry(): void { if (this.connection.lost()) void this.connection.tryNow(); else this.again.emit(); }
}
