import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { lastDays, timeOfTimestamp, today } from '../../core/dates';
import { longDay, plural } from '../../core/format';
import type { Day, EgoSide } from '../../model/api.types';
import { quoteOfTheDay } from '../../model/quotes';
import { EgoService } from '../../service/ego.service';
import { SoundService } from '../../service/sound.service';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { type DayMark, DayDots } from '../../ui/day-dots/day-dots';
import { EgoAvatar } from '../../ui/ego-avatar/ego-avatar';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { EgoForm } from './ego-form/ego-form';

/** Os dois lados: quem está ganhando hoje, voto a voto, a reflexão do dia e a ficha de cada um. */
@Component({
  selector: 'sigo-egos',
  imports: [Count, DayDots, EgoAvatar, Icon, PageHead],
  templateUrl: './egos.html',
  styleUrl: './egos.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Egos {
  private readonly egos = inject(EgoService);
  private readonly modal = inject(ModalService);
  private readonly sound = inject(SoundService);
  protected readonly life = inject(StateService).life;
  protected readonly plural = plural;
  protected readonly time = timeOfTimestamp;
  protected readonly title = longDay(today()).toUpperCase();
  protected readonly quote = quoteOfTheDay();

  protected readonly votes = computed(() => this.life().votes());
  protected readonly lead = computed(() => { const { good, bad } = this.votes(); return good === bad ? 'tie' : good > bad ? 'good' : 'bad'; });
  protected readonly share = computed(() => { const { good, bad } = this.votes(); return good + bad ? good / (good + bad) * 100 : 50; });

  protected readonly reflection = computed(() => this.life().reflections.get(today()));
  protected readonly days = computed(() => lastDays(21, today()));
  protected readonly mark = computed(() => (day: Day): DayMark => {
    const winner = this.life().reflections.get(day);
    return winner ? { look: winner === 'good' ? 'eg-g' : 'eg-b', note: this.life().egoName(winner) } : { look: 'rest', note: 'sem reflexão' };
  });
  protected wins(side: EgoSide): number { return [...this.life().reflections.values()].filter(winner => winner === side).length; }

  protected readonly sheets = computed(() => (['good', 'bad'] as const).map(side => {
    const name = this.life().egoName(side);
    return {
      side, name, profile: this.life().egoProfile(side),
      hint: side === 'good' ? `Escreva quem é o ${name}: o que ele faz e as regras que ele não quebra.` : `Escreva quem é o ${name}: quando ele aparece e o que ele fala para te convencer.`,
    };
  }));

  protected edit(side: EgoSide): void { this.modal.open(EgoForm, { inputs: { side } }); }
  protected async reflect(winner: EgoSide): Promise<void> {
    const again = !!this.reflection();
    if ((await this.egos.reflect(winner, again)) && !again) this.sound.play('reflection');
  }
}
