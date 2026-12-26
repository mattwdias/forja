import { Component, computed, inject, input } from '@angular/core';
import { shortDay } from '../../../core/format';
import type { QuestDto } from '../../../model/api.types';
import { QuestProgress } from '../../../model/quest-progress';
import { QuestService } from '../../../service/quest.service';
import { SoundService } from '../../../service/sound.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { Check } from '../../../ui/check/check';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { MiniRing } from '../../../ui/rings/mini-ring';

/** Uma quest: dificuldade, prazo, passos e o que dá para fazer com ela. */
@Component({
  selector: 'sigo-quest-card',
  imports: [Check, Icon, MiniRing],
  templateUrl: './quest-card.html',
  host: { class: 'card qc', '[class.qdone]': '!progress().active', '[style.--c]': 'progress().color' },
})
export class QuestCard {
  readonly quest = input.required<QuestDto>();
  protected readonly quests = inject(QuestService);
  private readonly modal = inject(ModalService);
  private readonly sound = inject(SoundService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;
  protected readonly shortDay = shortDay;
  protected readonly progress = computed(() => new QuestProgress(this.quest()));
  /** " · 20 XP", só com gamificação */
  protected worth(sign = ''): string { return this.life().gamified ? ` · ${sign}${this.life().rules.quest_completed[this.quest().difficulty]} XP` : ''; }
  protected readonly category = computed(() => { const id = this.quest().category; return id ? this.life().catalog.quest_categories[id]?.[0] ?? id : ''; });

  protected async complete(): Promise<void> {
    const result = await this.quests.complete(this.quest());
    if (!result) return;
    this.sound.play('complete');
    if (result.data.next_round) this.toast.show(this.life().named('A próxima rodada da quest já está nas ativas.'));
  }
  protected async abandon(): Promise<void> {
    const { gamified, rules } = this.life(), text = `${gamified ? `Abandonar tira ${-rules.quest_abandoned} XP. ` : ''}Se o plano só mudou de tamanho, talvez valha ajustar os passos em vez de desistir.`;
    if (await this.modal.confirm({ title: this.life().named('Abandonar quest?'), text, ok: 'Abandonar' })) await this.quests.abandon(this.quest());
  }
  protected async remove(): Promise<void> {
    const { active } = this.progress();
    const text = !this.life().gamified ? (active ? 'Ela some da lista, e não dá para desfazer.' : 'Ela sai da lista de concluídas.')
      : active ? 'Excluir uma quest ativa conta como abandonar e tira 10 XP.' : 'Ela sai da lista de concluídas. O XP ganho continua.';
    if (await this.modal.confirm({ title: this.life().named('Excluir quest?'), text, ok: 'Excluir' })) await this.quests.remove(this.quest());
  }
}
