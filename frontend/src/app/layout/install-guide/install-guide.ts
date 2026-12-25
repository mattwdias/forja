import { NgTemplateOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { isAndroid, isIos } from '../../service/install.service';
import { Icon } from '../../ui/icon/icon';
import { ModalActions, ModalHead } from '../../ui/modal/modal-parts';
import { ModalService } from '../../ui/modal/modal.service';

@Component({ selector: 'sigo-install-guide', imports: [Icon, ModalActions, ModalHead, NgTemplateOutlet], templateUrl: './install-guide.html' })
export class InstallGuide {
  protected readonly modal = inject(ModalService);
  protected readonly android = isAndroid();
  protected readonly desktop = !isAndroid() && !isIos();
  protected readonly secure = isSecureContext;
  protected readonly address = location.origin;
}
