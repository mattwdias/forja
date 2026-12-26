import { Component, ElementRef, ViewEncapsulation, computed, effect, inject, signal, viewChild } from '@angular/core';
import { clamp } from '../../core/format';
import { Viewport } from '../../core/viewport';
import { t } from '../../core/i18n/translator';
import { menuScreen } from '../../model/navigation';
import { Icon } from '../../ui/icon/icon';
import { TourService, type TourStep } from './tour.service';

const SPOT_PADDING = 6, CARD_GAP = 14, SETTLE_MS = 180;
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'width' | 'height' | 'bottom'>;

/** Cartão do tour e o destaque em volta do que ele explica. */
@Component({
  selector: 'sigo-tour',
  imports: [Icon],
  templateUrl: './tour.html',
  styleUrl: './tour.scss',
  encapsulation: ViewEncapsulation.None,
  host: { id: 'tour', '(document:keydown)': 'onKey($event)' },
})
export class Tour {
  protected readonly tour = inject(TourService);
  private readonly viewport = inject(Viewport);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  protected readonly mobile = this.viewport.mobile;

  protected readonly step = computed(() => this.tour.step()!);
  protected readonly text = computed(() => t(this.step().text));
  protected readonly last = computed(() => this.tour.index() === this.tour.steps().length - 1);
  protected readonly spot = signal<Box | null>(null);
  /** onde a tela da parada mora: no menu "Mais", num botão destacado ou em outro lugar da navegação */
  protected readonly place = signal<'menu' | 'button' | 'elsewhere' | null>(null);

  constructor() {
    effect(onCleanup => {
      const step = this.tour.step();
      this.viewport.width();
      this.viewport.height();
      if (!step) return;
      let timer = 0, cancelled = false;
      void this.tour.openScreen().then(() => { if (!cancelled) timer = window.setTimeout(() => this.point(step), SETTLE_MS); });
      onCleanup(() => { cancelled = true; clearTimeout(timer); });
    });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.tour.next();
    else if (event.key === 'ArrowLeft') this.tour.previous();
    else if (event.key === 'Escape') this.tour.end();
  }

  /** Acha o que destacar, rola até ele e encosta o cartão. */
  private point(step: TourStep): void {
    const inner = step.target ? document.querySelector<HTMLElement>(step.target) : null;
    if (inner) inner.scrollIntoView({ block: inner.offsetHeight > innerHeight * .45 ? 'start' : 'center', behavior: 'instant' });
    else scrollTo(0, 0);
    const more = this.moreButton(), element = inner ?? (step.kind === 'stop' ? this.navigationButton(step.screen!) ?? more : step.kind === 'outro' ? more : null);
    this.place.set(inner ? 'elsewhere' : step.kind !== 'stop' || !element ? null : element === more ? 'menu' : 'button');
    const box = element?.getBoundingClientRect() ?? null;
    this.spot.set(box);
    setTimeout(() => this.placeCard(box)); // depois de o texto novo entrar no cartão: a altura muda
  }

  private navigationButton(screen: string): HTMLElement | null {
    return document.querySelector(`${this.mobile() ? '.bottombar a' : '.side a.navbtn'}[href$="#/${menuScreen(screen)}"]`);
  }
  private moreButton(): HTMLElement | null { return document.querySelector(`${this.mobile() ? '.bottombar' : '.side'} .more`); }

  private placeCard(target: Box | null): void {
    const card = this.card().nativeElement, width = Math.min(340, innerWidth - 24);
    card.style.width = `${width}px`;
    const height = card.offsetHeight, centered = (innerWidth - width) / 2;
    let left = centered, top = (innerHeight - height) / 2;
    if (target) {
      const under = clamp(target.left + target.width / 2 - width / 2, 12, innerWidth - width - 12), above = target.top - height - CARD_GAP - SPOT_PADDING;
      if (target.height > innerHeight * .45) top = innerHeight - height - (this.mobile() ? 96 : 24); // alvo grande: cartão embaixo
      else if (target.top > innerHeight - 140) { left = under; top = above; } // barra de baixo
      else if (target.right < 120) { left = target.right + CARD_GAP + 8; top = clamp(target.top + target.height / 2 - height / 2, 12, innerHeight - height - 12); } // barra lateral
      else {
        left = under;
        top = target.bottom + CARD_GAP + SPOT_PADDING;
        if (top + height > innerHeight - 12) top = Math.max(12, above);
      }
    }
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }
}
