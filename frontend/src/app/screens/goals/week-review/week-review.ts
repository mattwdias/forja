import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDays } from '../../../core/dates';
import { shortDay } from '../../../core/format';
import type { Day } from '../../../model/api.types';
import { FEELINGS } from '../../../model/labels';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Revisão da semana: como a pessoa está, se as metas ainda são o que ela quer, e o que avançou, travou e ajustar. */
@Component({
  selector: 'sigo-week-review',
  imports: [Field, FormsModule, ModalHead],
  templateUrl: './week-review.html',
  styleUrl: './week-review.scss',
})
export class WeekReview {
  readonly week = input.required<Day>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  protected readonly life = inject(StateService).life;
  protected readonly shortDay = shortDay;
  protected readonly feelings = FEELINGS;

  private readonly before = computed(() => this.life().weeks.find(plan => plan.week_start === this.week())?.review);
  protected readonly emotions = computed(() => (this.life().isOn('diary') ? this.life().emotionsBetween(this.week(), addDays(this.week(), 6)) : []));
  protected readonly feeling = linkedSignal(() => this.before()?.feeling ?? null);
  protected readonly rethink = linkedSignal(() => this.before()?.rethink ?? []);
  protected readonly wentWell = linkedSignal(() => this.before()?.went_well ?? '');
  protected readonly gotStuck = linkedSignal(() => this.before()?.got_stuck ?? '');
  protected readonly adjust = linkedSignal(() => this.before()?.adjust ?? '');
  protected readonly empty = computed(() => !this.feeling() && !this.rethink().length && ![this.wentWell(), this.gotStuck(), this.adjust()].some(text => text.trim()));

  protected toggle(id: string): void { this.rethink.update(ids => (ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id])); }
  protected save(): void {
    void this.modal.closeAfter(this.goals.reviewWeek(this.week(), {
      ...(this.feeling() ? { feeling: this.feeling()! } : {}), rethink: this.rethink(), went_well: this.wentWell().trim(), got_stuck: this.gotStuck().trim(), adjust: this.adjust().trim(),
    }));
  }
}
