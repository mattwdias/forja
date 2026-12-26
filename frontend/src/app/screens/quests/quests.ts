import { NgTemplateOutlet } from '@angular/common';
import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { today } from '../../core/dates';
import { plural, sum } from '../../core/format';
import { DIFFICULTIES, DIFFICULTY_COLOR, type Option } from '../../model/labels';
import { QuestProgress } from '../../model/quest-progress';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { Empty } from '../../ui/empty/empty';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { MultiRing } from '../../ui/rings/multi-ring';
import { Stat } from '../../ui/stat/stat';
import { Tabs } from '../../ui/tabs/tabs';
import { QuestCard } from './quest-card/quest-card';
import { QuestForm } from './quest-form/quest-form';
import { QuestGenerator } from './quest-generator/quest-generator';

type QuestTab = 'active' | 'done';

/** As quests ativas e as concluídas, com o que está em jogo. */
@Component({
  selector: 'sigo-quests',
  imports: [Count, Empty, Hero, Icon, MultiRing, NgTemplateOutlet, PageHead, QuestCard, Stat, Tabs],
  templateUrl: './quests.html',
  styleUrl: './quests.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Quests {
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly plural = plural;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly colors = DIFFICULTY_COLOR;

  private readonly all = computed(() => this.life().quests.map(quest => new QuestProgress(quest)));
  protected readonly active = computed(() => this.all().filter(one => one.active));
  protected readonly done = computed(() => this.all().filter(one => one.quest.status === 'completed').sort((a, b) => b.quest.completed_at!.localeCompare(a.quest.completed_at!)));
  protected readonly eyebrow = computed(() => { const n = this.done().filter(one => one.doneOn === today()).length; return this.life().named(`Quests · ${n} feita${n === 1 ? '' : 's'} hoje`); });
  protected readonly doneThisMonth = computed(() => this.done().filter(one => one.doneOn.startsWith(today().slice(0, 7))).length);
  protected readonly steps = computed(() => sum(this.active().map(one => one.steps)));
  protected readonly stepsDone = computed(() => sum(this.active().map(one => one.stepsDone)));
  protected readonly rings = computed(() => this.active().map(one => ({ value: one.ratio, color: one.color, label: one.quest.title })));
  protected readonly nextDue = computed(() => this.active().filter(one => one.quest.due_day).sort((a, b) => a.quest.due_day!.localeCompare(b.quest.due_day!))[0]);
  protected worth(quests: QuestProgress[]): number { return sum(quests.map(one => this.life().rules.quest_completed[one.quest.difficulty])); }

  protected readonly tab = signal<QuestTab>('active');
  protected readonly tabs = computed((): Option<QuestTab>[] => [['active', `Ativas · ${this.active().length}`], ['done', `Concluídas · ${this.done().length}`]]);
  protected readonly list = computed(() => (this.tab() === 'active' ? this.active() : this.done()));

  private readonly created = () => this.tab.set('active');
  protected create(): void { this.modal.open(QuestForm, { inputs: { created: this.created } }); }
  protected generate(): void { this.modal.open(QuestGenerator, { inputs: { created: this.created } }); }
}
