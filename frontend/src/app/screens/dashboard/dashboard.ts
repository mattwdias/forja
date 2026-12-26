import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysSince, greeting, timeOfTimestamp, today } from '../../core/dates';
import { longDay, plural, shortDay, signed } from '../../core/format';
import { BLOCK_COLOR, tierOf } from '../../model/labels';
import { ReminderService } from '../../service/reminder.service';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { PageHead } from '../../ui/page-head/page-head';
import { Progress } from '../../ui/progress/progress';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Stat } from '../../ui/stat/stat';
import { ChannelLauncher } from '../channelings/channel-flow/channel-launcher';
import { HabitActions } from '../checklist/habit-actions.service';
import { HabitRow } from '../checklist/habit-row/habit-row';
import { HomeChat } from './home-chat/home-chat';
import { NextGoals } from './next-goals/next-goals';
import { TodayRoutine } from './today-routine/today-routine';
import { XpWeek } from './xp-week/xp-week';

/** Início: o painel do dia. Cada cartão resume uma tela e leva até ela. */
@Component({
  selector: 'sigo-dashboard',
  imports: [Count, HabitRow, Hero, HeroRing, HomeChat, Icon, NextGoals, PageHead, Progress, RouterLink, Stat, TodayRoutine, XpWeek],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Dashboard {
  protected readonly life = inject(StateService).life;
  protected readonly channel = inject(ChannelLauncher);
  protected readonly habits = inject(HabitActions);
  protected readonly reminders = inject(ReminderService);

  protected readonly day = today();
  protected readonly dayTitle = longDay(this.day);
  protected readonly hello = computed(() => `${greeting()}, ${this.life().firstName}`);

  protected readonly rules = computed(() => this.life().rules);
  protected readonly progress = computed(() => this.life().progress);
  protected readonly tier = computed(() => tierOf(this.progress().level));
  protected readonly stars = computed(() => '★'.repeat(this.progress().prestige));
  protected readonly xp = computed(() => this.life().dayXp(this.day));

  protected readonly status = computed(() => this.life().dayStatus(this.day));
  protected readonly combo = computed(() => this.life().combos.has(this.day));
  protected readonly marks = computed(() => this.status().due.map(habit => this.life().isDone(habit, this.day)));
  protected readonly checklistNote = computed(() => {
    const { empty, left } = this.status();
    if (empty) return 'Dia sem itens programados';
    if (this.combo()) return `Combo garantido · +${this.rules().daily_combo} XP`;
    return `${left === 1 ? 'Falta 1' : `Faltam ${left}`} para o combo`;
  });
  protected readonly nextHabit = computed(() => this.status().due.find(habit => !this.life().isDone(habit, this.day)));
  protected readonly nowBlock = computed(() => { const block = this.life().currentBlock(); return block && { ...block, color: BLOCK_COLOR[block.category] }; });
  protected readonly weekly = computed(() => this.life().weeklyHabits.map(habit => ({
    id: habit.id, text: `${habit.label} ${this.life().weekCount(habit, this.day)}/${habit.times_per_week} na semana`,
  })));

  protected readonly vice = computed(() => { const vice = this.life().focusedVice; return vice && { name: vice.name, days: daysSince(vice.clean_since_ts) }; });
  protected readonly votes = computed(() => this.life().votes());
  protected readonly wroteToday = computed(() => this.life().diary.has(this.day));
  protected readonly diaryNote = computed(() => {
    const done = this.wroteToday();
    if (!this.life().gamified) return done ? 'guardado' : 'ainda em branco';
    return done ? `+${this.rules().diary_written} XP garantido` : `vale +${this.rules().diary_written} XP`;
  });
  protected readonly quests = computed(() => this.life().quests.filter(quest => quest.status === 'active').slice(0, 3).map(quest => {
    const done = quest.steps.filter(step => step.done).length;
    return { ...quest, stepsText: `${done} de ${quest.steps.length} passos`, percent: done / quest.steps.length * 100 };
  }));
  protected readonly recent = computed(() => (this.life().gamified ? [...this.life().xp] : this.life().allDid).sort((a, b) => b.ts - a.ts).slice(0, 4)
    .map(event => ({ ...event, reason: this.life().reasonOf(event), when: `${shortDay(event.day)} · ${timeOfTimestamp(event.ts)}`, text: signed(event.amount) })));
  protected readonly pendingReminders = computed(() => this.life().pendingReminders.slice(0, 4));

  protected readonly abs = Math.abs;
  protected readonly plural = plural;
}
