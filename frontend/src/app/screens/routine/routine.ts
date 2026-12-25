import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { minutesOf, timeOf, today, weekdayOf } from '../../core/dates';
import { clamp, hours, sum } from '../../core/format';
import type { RoutineBlockDto } from '../../model/api.types';
import { BLOCK_CATEGORIES, BLOCK_COLOR } from '../../model/labels';
import { blockMinutes } from '../../model/life-state';
import { StateService } from '../../service/state.service';
import { Empty } from '../../ui/empty/empty';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { BlockForm } from './block-form/block-form';
import { DAY_END, DAY_START } from './day-span';
import { WeekGrid } from './week-grid/week-grid';

/** A semana em blocos de tempo: o de agora, o dia numa faixa, as horas por categoria e a agenda. */
@Component({
  selector: 'sigo-routine',
  imports: [Empty, Hero, HeroRing, Icon, PageHead, WeekGrid],
  templateUrl: './routine.html',
  styleUrl: './routine.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Routine {
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly hours = hours;
  protected readonly minutesOf = minutesOf;
  protected readonly round = Math.round;
  protected readonly blockColor = BLOCK_COLOR;
  protected readonly dayStart = DAY_START;
  protected readonly marks = [6, 9, 12, 15, 18, 21];

  protected readonly now = computed(() => { this.life(); return minutesOf(timeOf()); });
  protected readonly blocks = computed(() => this.life().blocksOn(weekdayOf(today())));
  protected readonly current = computed(() => this.blocks().find(block => minutesOf(block.start) <= this.now() && this.now() < minutesOf(block.end)));
  protected readonly next = computed(() => this.blocks().find(block => minutesOf(block.start) > this.now()));
  protected readonly planned = computed(() => sum(this.blocks().map(blockMinutes)));
  protected readonly passed = computed(() => sum(this.blocks().map(block => clamp(this.now() - minutesOf(block.start), 0, blockMinutes(block)))));

  protected readonly color = computed(() => { const block = this.current() ?? this.next(); return block ? BLOCK_COLOR[block.category] : 'var(--accent)'; });
  protected readonly currentPercent = computed(() => { const block = this.current()!; return Math.round((this.now() - minutesOf(block.start)) / blockMinutes(block) * 100); });
  protected readonly detail = computed(() => {
    const current = this.current(), next = this.next(), now = this.now();
    if (current) return `${current.start}–${current.end} · faltam ${hours(minutesOf(current.end) - now)}${next ? ` · depois: ${next.name} às ${next.start}` : ''}`;
    if (next) return `${next.start}–${next.end} · começa em ${hours(minutesOf(next.start) - now)}`;
    return this.blocks().length ? 'Descanse: amanhã tem mais.' : 'Crie blocos para trabalho, treino, estudo e descanso.';
  });
  protected along(minutes: number): number { return clamp((minutes - DAY_START) / (DAY_END - DAY_START) * 100, 0, 100); }

  protected readonly weekHours = computed(() => {
    const totals = BLOCK_CATEGORIES.map(([id, label]) => ({
      label, color: BLOCK_COLOR[id], minutes: sum(this.life().blocks.filter(block => block.category === id).map(block => blockMinutes(block) * block.weekdays.length)),
    })).filter(category => category.minutes).sort((a, b) => b.minutes - a.minutes);
    return totals.map(category => ({ ...category, percent: category.minutes / totals[0].minutes * 100 }));
  });

  protected edit(block?: RoutineBlockDto): void { this.modal.open(BlockForm, { inputs: { block } }); }
}
