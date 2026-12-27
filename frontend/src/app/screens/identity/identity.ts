import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { addDays, today, weekStart } from '../../core/dates';
import { longDay, plural, shortDay } from '../../core/format';
import { AREA_COLOR, FEELING_COLOR, FEELING_LABEL } from '../../model/labels';
import { StateService } from '../../service/state.service';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { WeekReview } from '../goals/week-review/week-review';
import { IdentityForm } from './identity-form/identity-form';

/** Quantas semanas o gráfico mostra, e a janela das emoções (comparada com a anterior, do mesmo tamanho). */
const WEEKS = 8, EMOTION_DAYS = 30, TOP_EMOTIONS = 5;
/** Com menos dias escritos que isto, comparar com o mês anterior enganaria. */
const ENOUGH_DAYS = 10;

/** O passo 1 da cadeia e a volta dela: quem a pessoa é, o que ela sustenta e rejeita, e como tem estado vivendo assim. */
@Component({
  selector: 'sigo-identity',
  imports: [Empty, Icon, PageHead, RouterLink],
  templateUrl: './identity.html',
  styleUrl: './identity.scss',
})
export class Identity {
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly colors = AREA_COLOR;
  protected readonly plural = plural;

  protected readonly identity = computed(() => this.life().settings.identity);
  protected readonly blank = computed(() => { const { who_i_am, i_sustain, i_reject } = this.identity(); return !who_i_am && !i_sustain.length && !i_reject.length; });
  protected readonly values = computed(() => [
    { title: 'O que eu sustento', items: this.identity().i_sustain, icon: 'check' as const, look: 'good' },
    { title: 'O que eu rejeito', items: this.identity().i_reject, icon: 'x' as const, look: 'bad' },
  ]);

  private readonly week = weekStart(today());
  protected readonly reviewed = computed(() => !!this.life().weeks.find(plan => plan.week_start === this.week)?.review.reviewed_at);
  protected readonly weeks = computed(() => Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(this.week, -7 * (WEEKS - 1 - i)), feeling = this.life().weeks.find(plan => plan.week_start === start)?.review.feeling ?? 0;
    return { start, label: longDay(start, { day: 'numeric', month: 'numeric' }), height: feeling * 20, color: FEELING_COLOR[feeling], title: `${shortDay(start)}: ${FEELING_LABEL[feeling] ?? 'sem resposta'}` };
  }));
  protected readonly hasFeelings = computed(() => this.weeks().some(week => week.height));

  /** O que ela mais marcou no Diário, ao lado de quanto marcava nos 30 dias antes desses. */
  protected readonly emotions = computed(() => {
    const now = today(), start = addDays(now, 1 - EMOTION_DAYS), from = addDays(start, -EMOTION_DAYS), before = this.life().emotionsBetween(from, addDays(start, -1));
    const comparable = [...this.life().diary.keys()].filter(day => day >= from && day < start).length >= ENOUGH_DAYS;
    return this.life().emotionsBetween(start, now).slice(0, TOP_EMOTIONS)
      .map(emotion => ({ ...emotion, before: comparable ? before.find(({ name }) => name === emotion.name)?.count ?? 0 : null }));
  });

  protected edit(): void { this.modal.open(IdentityForm); }
  protected review(): void { this.modal.open(WeekReview, { inputs: { week: this.week }, wide: true, sticky: true }); }
}
