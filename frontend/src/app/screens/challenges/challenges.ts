import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { plural, shortDay } from '../../core/format';
import type { ChallengeDef } from '../../model/api.types';
import { ChallengeProgress } from '../../model/challenge-progress';
import { ChallengeService } from '../../service/challenge.service';
import { StateService } from '../../service/state.service';
import { Check } from '../../ui/check/check';
import { Count } from '../../ui/count/count';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { MiniRing } from '../../ui/rings/mini-ring';

/** Um desafio por vez: as regras de hoje e os dias cumpridos, ou a lista para escolher. */
@Component({
  selector: 'sigo-challenges',
  imports: [Check, Count, Hero, HeroRing, Icon, MiniRing, PageHead],
  templateUrl: './challenges.html',
  styleUrl: './challenges.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Challenges {
  private readonly challenges = inject(ChallengeService);
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly plural = plural;
  protected readonly shortDay = shortDay;
  protected readonly min = Math.min;

  protected readonly rules = computed(() => this.life().rules);
  protected readonly won = computed(() => this.life().challengesWon);
  protected readonly medals = computed(() => this.won().flatMap(slug => this.life().challengeDef(slug) ?? []));
  protected readonly progress = computed(() => {
    const challenge = this.life().challenge, def = challenge && this.life().challengeDef(challenge.slug);
    return def ? new ChallengeProgress(challenge, def) : null;
  });

  protected todayNote(complete: boolean): string {
    if (!this.life().gamified) return complete ? 'Dia cumprido' : 'Cumpra todas para o dia contar';
    return `${complete ? 'Dia cumprido · +' : 'Todas valem +'}${this.rules().challenge_day_completed} XP`;
  }
  protected toggle(rule: number, done: boolean): void {
    if (!done) navigator.vibrate?.(12);
    void this.challenges.toggleRule(rule);
  }
  protected async start(def: ChallengeDef): Promise<void> {
    const text = `São ${def.days} dias cumprindo todas as regras. Dá para ter só um desafio ativo por vez.`;
    if (await this.modal.confirm({ title: `Começar ${def.name}?`, text, ok: 'Começar', danger: false })) await this.challenges.start(def);
  }
  protected async quit(): Promise<void> {
    const text = 'O progresso deste desafio será perdido.' + (this.life().gamified ? ' O XP dos dias cumpridos continua.' : '');
    if (await this.modal.confirm({ title: 'Desistir do desafio?', text, ok: 'Desistir' })) await this.challenges.quit();
  }
}
