import { Component, ElementRef, ViewEncapsulation, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { greeting } from '../../core/dates';
import { NavigationService } from '../../service/navigation.service';
import { StateService } from '../../service/state.service';
import { Icon } from '../../ui/icon/icon';
import { PreludeService } from './prelude.service';
import { SystemMap } from './system-map';

const LEAVE_MS = 520;
/** A cadeia do sistema. É a mesma do guia da IA (backend/src/ai/guide.ts) e do AGENTS.md. */
const STEPS = [
  { name: 'Quem eu sou', what: 'Identidade, valores e princípios' }, { name: 'O que eu quero', what: 'Metas e Vision board' },
  { name: 'Como eu chego', what: 'Plano de ação de cada meta' }, { name: 'O que eu repito', what: 'Rotina e Hábitos' },
];

/** Logo depois de entrar na conta, o mapa do sistema e os 4 passos ocupam a tela. Sem tempo contado: a pessoa lê e sai quando quiser. */
@Component({
  selector: 'sigo-prelude',
  imports: [Icon, SystemMap],
  templateUrl: './prelude.html',
  styleUrl: './prelude.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Prelude {
  private readonly service = inject(PreludeService);
  private readonly navigation = inject(NavigationService);
  protected readonly life = inject(StateService).life;
  protected readonly greeting = greeting();
  protected readonly shown = signal(false);
  protected readonly leaving = signal(false);
  private readonly enter = viewChild.required<ElementRef<HTMLButtonElement>>('enter');

  protected readonly steps = STEPS;

  constructor() {
    afterNextRender(() => {
      requestAnimationFrame(() => this.shown.set(true));
      this.enter().nativeElement.focus({ preventScroll: true });
    });
  }

  protected leave(): void {
    if (this.leaving()) return;
    this.leaving.set(true);
    setTimeout(() => this.service.hide(), LEAVE_MS);
  }
  protected openScreen(screen: string): void { this.leave(); void this.navigation.go(screen); }

  protected onKey(event: KeyboardEvent): void {
    if (!['Enter', 'Escape', ' '].includes(event.key)) return;
    event.preventDefault();
    this.leave();
  }
}
