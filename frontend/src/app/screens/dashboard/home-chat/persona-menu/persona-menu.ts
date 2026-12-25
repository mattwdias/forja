import { Component, ElementRef, ViewEncapsulation, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Viewport } from '../../../../core/viewport';
import { PersonaService } from '../../../../service/persona.service';
import { Icon } from '../../../../ui/icon/icon';

const GAP = 10, EDGE = 10;

/** Com quem falar: o Sigo ou uma persona (prompt e notas da pessoa). Abre pelo botão à esquerda da barra "Fale com o Sigo". */
@Component({
  selector: 'sigo-persona-menu',
  imports: [Icon, RouterLink],
  templateUrl: './persona-menu.html',
  styleUrl: './persona-menu.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:click)': 'onClick($event)', '(document:keydown.escape)': 'closed.emit()', '(window:resize)': 'closed.emit()' },
})
export class PersonaMenu {
  readonly anchor = input.required<DOMRect>();
  /** id da persona da conversa; null = o Sigo */
  readonly current = input.required<string | null>();
  readonly chosen = output<string | null>();
  readonly closed = output();
  protected readonly mobile = inject(Viewport).mobile;
  protected readonly personas = inject(PersonaService).list;
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  constructor() {
    afterNextRender(() => {
      if (!this.mobile()) this.placeByButton();
      this.menu().nativeElement.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    });
  }

  /** Qualquer toque fecha: numa opção, depois de ela agir; fora do menu, na hora. */
  protected onClick(event: Event): void {
    const target = event.target as Element;
    if (!this.menu().nativeElement.contains(target) || target.closest('a, button')) this.closed.emit();
  }

  /** Embaixo do botão, ou em cima quando a barra está no pé da conversa. */
  private placeByButton(): void {
    const menu = this.menu().nativeElement, button = this.anchor(), below = innerHeight - button.bottom - GAP - EDGE;
    menu.style.left = `${button.left}px`;
    if (below >= menu.offsetHeight || below > button.top) { menu.style.top = `${button.bottom + GAP}px`; menu.style.maxHeight = `${below}px`; }
    else { menu.style.bottom = `${innerHeight - button.top + GAP}px`; menu.style.maxHeight = `${button.top - GAP - EDGE}px`; }
  }
}
