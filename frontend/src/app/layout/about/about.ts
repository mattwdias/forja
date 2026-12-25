import { Component, inject } from '@angular/core';
import { StateService } from '../../service/state.service';
import { ModalActions, ModalHead } from '../../ui/modal/modal-parts';
import { ModalService } from '../../ui/modal/modal.service';

@Component({ selector: 'sigo-about', imports: [ModalActions, ModalHead], templateUrl: './about.html' })
export class About {
  protected readonly modal = inject(ModalService);
  protected readonly rules = inject(StateService).life().rules;
}
