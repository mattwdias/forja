import { Injectable, inject } from '@angular/core';
import { ModalService } from '../../../ui/modal/modal.service';
import { ChannelFlow } from './channel-flow';

/** Abre o passo a passo de canalizar de qualquer lugar do app. */
@Injectable({ providedIn: 'root' })
export class ChannelLauncher {
  private readonly modal = inject(ModalService);
  open(viceId?: string): void { this.modal.open(ChannelFlow, { inputs: { viceId }, sticky: true }); }
}
