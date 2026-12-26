import { Component, computed, inject, input, signal } from '@angular/core';
import { shortDay } from '../../../core/format';
import type { QuestDraft } from '../../../model/api.types';
import { DIFFICULTY_LABEL, type Option } from '../../../model/labels';
import { QuestService } from '../../../service/quest.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Pede uma sugestão à IA (ou à lista pronta, sem IA). Só vira quest quando a pessoa aceita. */
@Component({ selector: 'sigo-quest-generator', imports: [Field, Icon, ModalHead], templateUrl: './quest-generator.html' })
export class QuestGenerator {
  readonly created = input.required<() => void>();
  protected readonly modal = inject(ModalService);
  private readonly quests = inject(QuestService);
  protected readonly life = inject(StateService).life;
  /** o que já apareceu, para não repetir */
  private readonly shown: QuestDraft[] = [];

  protected readonly shortDay = shortDay;
  protected readonly categories = computed((): Option[] => [['', 'Surpresa'], ...Object.entries(this.life().catalog.quest_categories).map(([id, [name]]): Option => [id, name])]);
  protected readonly category = signal('');
  protected readonly draft = signal<QuestDraft | null>(null);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');

  protected readonly categoryName = computed(() => this.life().catalog.quest_categories[this.draft()!.category][0]);
  protected readonly worth = computed(() => { const { difficulty } = this.draft()!; return DIFFICULTY_LABEL[difficulty] + (this.life().gamified ? ` · ${this.life().rules.quest_completed[difficulty]} XP` : ''); });
  protected readonly origin = computed(() => {
    const quest = this.draft()!;
    if (quest.source === 'ai') return 'Sugerida pela IA.';
    return this.life().named(quest.ai_error ? 'A IA não respondeu agora; esta veio da lista de quests prontas.' : 'Da lista de quests prontas (a IA está desligada).');
  });

  constructor() { void this.suggest(); }

  protected choose(category: string): void {
    this.category.set(category);
    void this.suggest();
  }
  protected async suggest(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      const recent = this.shown.slice(-3).flatMap(quest => quest.category ?? []);
      const draft = await this.quests.suggest(this.category(), this.shown.map(quest => quest.title), recent);
      this.shown.push(draft);
      this.draft.set(draft);
    } catch (error) {
      this.draft.set(null);
      this.problem.set(error instanceof Error ? error.message : String(error));
    } finally { this.busy.set(false); }
  }
  protected async accept(): Promise<void> {
    const { title, detail, difficulty, category, repeat, steps, due_day } = this.draft()!;
    if (await this.modal.closeAfter(this.quests.create({ title, detail, difficulty, category, repeat, steps, due_day }, 'Quest aceita:'))) this.created()();
  }
}
