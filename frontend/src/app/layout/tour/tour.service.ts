import { Injectable, computed, inject, signal } from '@angular/core';
import { Viewport } from '../../core/viewport';
import { NavigationService } from '../../service/navigation.service';
import { StateService } from '../../service/state.service';
import { TipsService } from '../../service/tips.service';
import { ModalService } from '../../ui/modal/modal.service';
import { type TourStop, TOUR_STOPS } from './tour-stops';

export interface TourStep extends Partial<TourStop> { kind: 'intro' | 'stop' | 'outro'; title: string; text: string }

/** Tour pelo app: percorre as telas dos módulos ligados, na ordem em que o sistema funciona. */
@Injectable({ providedIn: 'root' })
export class TourService {
  private readonly modal = inject(ModalService);
  private readonly navigation = inject(NavigationService);
  private readonly store = inject(StateService);
  private readonly tips = inject(TipsService);
  private readonly viewport = inject(Viewport);

  readonly steps = signal<TourStep[]>([]);
  readonly index = signal(0);
  readonly step = computed<TourStep | undefined>(() => this.steps()[this.index()]);

  start(): void {
    this.modal.close();
    this.tips.quiet = true;
    this.index.set(0);
    this.steps.set(this.buildSteps());
  }
  next(): void { if (this.index() < this.steps().length - 1) this.index.update(i => i + 1); else this.end(); }
  previous(): void { this.index.update(i => Math.max(0, i - 1)); }
  end(): void { this.steps.set([]); this.tips.quiet = false; }

  /** Abre a tela da parada atual. */
  async openScreen(): Promise<void> {
    const step = this.step(), screen = step?.kind === 'intro' ? 'dashboard' : step?.screen;
    if (screen && this.navigation.screen() !== screen) await this.navigation.go(screen);
  }

  private buildSteps(): TourStep[] {
    const life = this.store.life(), { modules, module_presets: presets } = life.catalog;
    // o conjunto que serve de base é o maior que está todo ligado; o que passar dele são módulos a mais
    const base = Object.values(presets).filter(preset => preset.on.every(id => life.isOn(id))).sort((a, b) => b.on.length - a.on.length)[0];
    const extras = base ? modules.filter(module => !module.core && life.isOn(module.id) && !base.on.includes(module.id)).map(module => module.name) : [];
    const stops = TOUR_STOPS.filter(stop => life.isOn(stop.module ?? stop.screen));
    const mode = `Modo <b>${base?.name ?? 'Personalizado'}</b>${extras.length ? ` + ${extras.join(', ')}` : ''}`;
    const keys = this.viewport.mobile() ? '' : ' Use as setas ← → do teclado, se preferir.';
    return [
      { kind: 'intro', title: 'Tour pelo app', text: `${mode}. São ${stops.length} paradas, na ordem em que o sistema funciona: do porquê (metas) ao dia a dia (rotina, checklist, diário).${keys}` },
      ...stops.map((stop): TourStep => ({ kind: 'stop', ...stop, text: life.gamified ? stop.text : stop.plain ?? stop.text })),
      { kind: 'outro', title: 'Pronto', text: 'Esse é o mapa do app. Para refazer o tour ou ver as dicas de uma tela, use este menu.' },
    ];
  }
}
