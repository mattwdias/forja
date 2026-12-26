import { Component, ElementRef, ViewEncapsulation, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { clamp } from '../../core/format';
import { Viewport } from '../../core/viewport';
import { extensionIcon, openAddress } from '../../model/extensions';
import { menuScreen, type Screen } from '../../model/navigation';
import { ExtensionService } from '../../service/extension.service';
import { InstallService } from '../../service/install.service';
import { NavigationService } from '../../service/navigation.service';
import { SessionService } from '../../service/session.service';
import { TipsService } from '../../service/tips.service';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { About } from '../about/about';
import { Extensions } from '../extensions/extensions';
import { PreludeService } from '../prelude/prelude.service';
import { TourService } from '../tour/tour.service';

/**
 * Menu "…"/"Mais": as telas que não estão na barra e os atalhos do app.
 * No computador é um menu ao lado do botão; no celular, uma folha que sobe de baixo com as telas em grade.
 */
@Component({
  selector: 'sigo-more-menu',
  imports: [Icon, RouterLink],
  templateUrl: './more-menu.html',
  styleUrl: './more-menu.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:click)': 'onClick($event)', '(document:keydown.escape)': 'closed.emit()' },
})
export class MoreMenu {
  readonly items = input.required<Screen[]>();
  readonly anchor = input.required<DOMRect>();
  readonly closed = output();

  protected readonly extensions = inject(ExtensionService);
  protected readonly iconOf = extensionIcon;
  protected readonly openAddress = openAddress;
  protected readonly mobile = inject(Viewport).mobile;
  protected readonly install = inject(InstallService);
  protected readonly prelude = inject(PreludeService);
  protected readonly session = inject(SessionService);
  protected readonly tips = inject(TipsService);
  protected readonly tour = inject(TourService);
  private readonly modal = inject(ModalService);
  protected readonly screen = inject(NavigationService).screen;
  protected readonly menuItem = computed(() => menuScreen(this.screen()));
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  constructor() { afterNextRender(() => { if (!this.mobile()) this.placeBesideButton(); }); }

  protected about(): void { this.modal.open(About); }
  protected manageExtensions(): void { this.modal.open(Extensions); }

  /** Qualquer toque fecha: numa opção, depois de ela agir; fora do menu, na hora. */
  protected onClick(event: Event): void {
    const target = event.target as Element;
    if (!this.menu().nativeElement.contains(target) || target.closest('a, button')) this.closed.emit();
  }

  private placeBesideButton(): void {
    const menu = this.menu().nativeElement, button = this.anchor();
    menu.style.left = `${button.right + 10}px`;
    menu.style.top = `${Math.max(10, clamp(button.top - 40, 10, innerHeight - menu.offsetHeight - 10))}px`;
  }
}
