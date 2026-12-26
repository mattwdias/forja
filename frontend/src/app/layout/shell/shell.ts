import { Component, ElementRef, ViewEncapsulation, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { today } from '../../core/dates';
import { t } from '../../core/i18n/translator';
import { initial } from '../../core/format';
import { Viewport } from '../../core/viewport';
import { menuScreen, NAV_LADDER, NAV_SCREENS, screenTitle, TABS } from '../../model/navigation';
import { mediaUrl } from '../../core/base-path';
import { NavigationService } from '../../service/navigation.service';
import { StateService } from '../../service/state.service';
import { TipsService } from '../../service/tips.service';
import { ChannelLauncher } from '../../screens/channelings/channel-flow/channel-launcher';
import { Icon } from '../../ui/icon/icon';
import type { IconName } from '../../ui/icon/icons';
import { MoreMenu } from '../more-menu/more-menu';
import { fitLadder } from './side-ladder';

const CARD_ENTRANCE_MS = 1200, STAGGERED_CARDS = 14;

/** Moldura do app: barra lateral no computador, barra de baixo no celular e, no meio, a tela aberta. */
@Component({
  selector: 'sigo-shell',
  imports: [Icon, MoreMenu, RouterLink, RouterOutlet],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(window:scroll)': 'onScroll()' },
})
export class Shell {
  private readonly viewport = inject(Viewport);
  private readonly navigation = inject(NavigationService);
  private readonly tips = inject(TipsService);
  protected readonly life = inject(StateService).life;
  protected readonly channel = inject(ChannelLauncher);
  protected readonly screen = this.navigation.screen;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  protected readonly menuItem = computed(() => menuScreen(this.screen()));
  protected readonly hasChannel = computed(() => this.life().isOn('channelings'));
  protected readonly avatar = computed(() => mediaUrl(this.life().settings.avatar_url));
  protected readonly letter = computed(() => initial(this.life().user.name));
  protected readonly level = computed(() => this.life().progress.level);
  protected readonly tabs = computed(() => {
    const tabs = (TABS[this.menuItem()] ?? []).filter(([id]) => this.life().isOn(id));
    return tabs.length > 1 ? tabs : [];
  });

  protected readonly ladder = computed(() => {
    const groups = NAV_LADDER.map(group => ({ ...group, screens: group.screens.filter(screen => this.life().isOn(screen.id)) }));
    return fitLadder(groups.filter(group => group.screens.length), this.viewport.height(), this.hasChannel());
  });
  protected readonly inMoreMenu = computed(() => this.ladder().rest.some(screen => screen.id === this.menuItem()));

  /** Celular: a barra de baixo tem quatro telas e o "Mais"; o botão do meio é o Canalizar, quando o módulo está ligado. */
  protected readonly bottom = computed(() => {
    const links: { id: string; name: string; icon: IconName }[] = [
      { id: 'dashboard', name: 'Início', icon: 'home' }, { id: 'checklist', name: 'Checklist', icon: 'checksq' },
      ...(this.hasChannel() ? [] : [{ id: 'goals', name: 'Metas', icon: 'target' as IconName }]),
      this.life().isOn('diary') ? { id: 'diary', name: 'Diário', icon: 'book' } : { id: 'routine', name: 'Rotina', icon: 'clock' },
    ];
    return { left: links.slice(0, 2), right: links.slice(2), ids: links.map(link => link.id) };
  });

  /** O menu "Mais" aberto, com o botão que o abriu (no computador ele aparece ao lado). */
  protected readonly moreAnchor = signal<DOMRect | null>(null);
  protected readonly moreItems = computed(() => (this.viewport.mobile()
    ? [...NAV_SCREENS.filter(screen => this.life().isOn(screen.id) && !this.bottom().ids.includes(screen.id)), { id: 'profile', name: 'Perfil', icon: 'user' as IconName }]
    : this.ladder().rest));

  private lastScroll = 0;

  constructor() {
    let previous = '';
    effect(() => {
      const screen = this.screen(), allowed = this.life().isOn(screen);
      untracked(() => {
        if (!screen || screen === previous) return;
        if (!allowed) { void this.navigation.go('dashboard', { replace: true }); return; }
        this.onScreenChange(screen, previous !== '');
        previous = screen;
      });
    });
  }

  /** Há algo para fazer hoje nesta tela? Ela ganha um ponto na barra. */
  protected pending(id: string): boolean {
    const life = this.life(), day = today();
    if (id === 'checklist') return life.dayStatus(day).left > 0;
    return id === 'diary' && !life.settings.paper_diary && !life.diary.has(day);
  }

  protected toggleMore(event: Event): void {
    this.moreAnchor.update(anchor => (anchor ? null : (event.currentTarget as Element).getBoundingClientRect()));
  }

  /** Celular: ao rolar para baixo os botões flutuantes saem da frente; voltam ao rolar para cima. */
  protected onScroll(): void {
    const moved = scrollY - this.lastScroll;
    if (Math.abs(moved) < 8) return;
    document.body.classList.toggle('scroll-down', moved > 0 && scrollY > 60);
    this.lastScroll = scrollY;
  }

  private onScreenChange(screen: string, animate: boolean): void {
    document.title = `Sigo · ${t(this.life().named(screenTitle(screen)))}`;
    document.body.classList.remove('scroll-down');
    this.lastScroll = 0;
    scrollTo(0, 0);
    this.tips.showOnFirstVisit(screen);
    if (animate) this.staggerCards();
  }

  /** Ao trocar de tela os cartões entram um depois do outro. */
  private staggerCards(): void {
    const main = this.main().nativeElement;
    main.querySelectorAll<HTMLElement>('.card').forEach((card, i) => { if (i < STAGGERED_CARDS) card.style.setProperty('--i', String(i)); });
    main.classList.remove('enter');
    void main.offsetWidth;
    main.classList.add('enter');
    setTimeout(() => main.classList.remove('enter'), CARD_ENTRANCE_MS);
  }
}
