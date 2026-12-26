import { Component, ElementRef, ViewEncapsulation, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { capitalize, greeting } from '../../core/dates';
import { NavigationService } from '../../service/navigation.service';
import { StateService } from '../../service/state.service';
import { Icon } from '../../ui/icon/icon';
import { PreludeService } from './prelude.service';
import { SystemMap } from './system-map';

const LEAVE_MS = 520;

/** Logo depois de entrar na conta, o mapa do sistema ocupa a tela. Sem tempo contado: a pessoa lê e sai quando quiser. */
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

  protected readonly text = computed(() => {
    const { gamified } = this.life(), isOn = (...ids: string[]) => ids.some(id => this.life().isOn(id));
    const extra = [
      isOn('vices', 'challenges', 'workouts') ? gamified ? 'Autocontrole, Desafios e Treinos também somam XP' : 'Autocontrole, Desafios e Treinos também entram nele' : '',
      isOn('notes', 'diary') ? 'Notas e Diário ajustam as metas' : '',
      isOn('assistant') ? 'a IA atravessa tudo, por chat e voz' : '',
    ].filter(Boolean).join('; ');
    return 'Do porquê ao dia a dia: o Vision board dá sentido às Metas, que viram blocos na Rotina e hábitos no Checklist. '
      + `${gamified ? 'Cada item feito vale XP, que sobe o seu nível.' : 'Tudo o que você faz fica no Histórico.'}${extra ? ` ${capitalize(extra)}.` : ''}`;
  });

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
