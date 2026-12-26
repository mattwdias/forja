import { NgTemplateOutlet } from '@angular/common';
import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { addDays, daysBetween, lastDays, today } from '../../core/dates';
import { longDay, plural } from '../../core/format';
import { Viewport } from '../../core/viewport';
import type { Day, HabitDto } from '../../model/api.types';
import { frequencyText, type Option } from '../../model/labels';
import { HabitService } from '../../service/habit.service';
import { StateService } from '../../service/state.service';
import { Check } from '../../ui/check/check';
import { Count } from '../../ui/count/count';
import { type DayMark, DayDots } from '../../ui/day-dots/day-dots';
import { Empty } from '../../ui/empty/empty';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Tabs } from '../../ui/tabs/tabs';
import { HabitActions } from './habit-actions.service';
import { HabitForm } from './habit-form/habit-form';
import { HabitRow } from './habit-row/habit-row';

/** Os hábitos de hoje (ou de ontem, só para conferir), os da semana e a lista de todos. */
@Component({
  selector: 'sigo-checklist',
  imports: [Check, Count, DayDots, Empty, HabitRow, Hero, HeroRing, Icon, NgTemplateOutlet, PageHead, RouterLink, Tabs],
  templateUrl: './checklist.html',
  styleUrl: './checklist.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Checklist {
  private readonly habits = inject(HabitService);
  private readonly modal = inject(ModalService);
  protected readonly actions = inject(HabitActions);
  protected readonly life = inject(StateService).life;
  /** no celular os hábitos vêm primeiro e o resumo do dia desce para baixo da lista */
  protected readonly mobile = inject(Viewport).mobile;

  protected readonly tabs: Option<'today' | 'yesterday'>[] = [['today', 'Hoje'], ['yesterday', 'Ontem']];
  protected readonly tab = signal<'today' | 'yesterday'>('today');
  protected readonly isToday = computed(() => this.tab() === 'today');
  protected readonly dayName = computed(() => (this.isToday() ? 'hoje' : 'ontem'));
  protected readonly day = computed(() => (this.isToday() ? today() : addDays(today(), -1)));
  protected readonly dayTitle = computed(() => longDay(this.day()));

  protected readonly rules = computed(() => this.life().rules);
  protected readonly streak = computed(() => this.life().progress.streak);
  protected readonly status = computed(() => this.life().dayStatus(this.day()));
  protected readonly combo = computed(() => this.life().combos.has(this.day()));
  protected readonly xp = computed(() => this.life().dayXp(this.day()));
  protected readonly scored = computed(() => this.xp().events.filter(event => event.pillar === 'basics' && event.amount > 0).length);
  protected readonly shields = computed(() => Array.from({ length: this.rules().shield_max }, (_, i) => i < this.streak().shields));

  protected readonly days = computed(() => lastDays(14, today()));
  protected readonly mark = computed(() => (day: Day): DayMark => {
    const life = this.life();
    if (daysBetween(life.settings.start_day || today(), day) < 0) return { look: 'none' };
    if (life.combos.has(day)) return { look: 'full', percent: 100, note: 'completo' };
    const { empty, done, total } = life.dayStatus(day);
    if (empty) return { look: 'rest', note: 'sem itens' };
    return { look: done || day === today() ? 'part' : 'miss', percent: Math.round(done / total * 100), note: `${done} de ${total}` };
  });

  protected readonly weekly = computed(() => this.life().weeklyHabits.map(habit => {
    const goal = habit.times_per_week ?? 0, count = this.life().weekCount(habit, this.day());
    return {
      habit, done: this.life().isDone(habit, this.day()), pips: Array.from({ length: goal }, (_, i) => i < count),
      text: `${count} de ${goal} na semana${count >= goal ? ' · meta batida' : ''}`,
    };
  }));

  protected readonly plural = plural;
  protected describe(habit: HabitDto): string {
    const kind = habit.type === 'check' ? 'marcar' : habit.type === 'number' ? `meta ${habit.goal} ${habit.unit || ''}` : `${habit.goal} min`;
    return `${frequencyText(habit)} · ${kind}${habit.due_time ? ` · até ${habit.due_time}` : ''}`;
  }

  protected edit(habit?: HabitDto): void { this.modal.open(HabitForm, { inputs: { habit } }); }
  protected async remove(habit: HabitDto): Promise<void> {
    const text = `"${habit.label}" sai do checklist. ${this.life().gamified ? 'O XP que ele já deu continua com você.' : 'O que você já fez continua no Histórico.'}`;
    if (await this.modal.confirm({ title: 'Excluir hábito?', text, ok: 'Excluir' })) await this.habits.remove(habit);
  }
}
