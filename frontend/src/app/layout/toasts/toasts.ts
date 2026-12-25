import { Component, ViewEncapsulation, inject, input } from '@angular/core';
import { ConnectionService } from '../../service/connection.service';
import { ToastService } from '../../service/toast.service';
import { Icon } from '../../ui/icon/icon';

@Component({
  selector: 'sigo-toasts',
  imports: [Icon],
  templateUrl: './toasts.html',
  styleUrl: './toasts.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Toasts {
  /** Mostra o aviso fixo de "sem conexão": um só, parado, no lugar de um aviso por pedido que falhou. */
  readonly offline = input(false);
  protected readonly connection = inject(ConnectionService);
  protected readonly toasts = inject(ToastService).toasts;
}
