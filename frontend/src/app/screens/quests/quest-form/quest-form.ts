import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { lines } from '../../../core/format';
import type { Difficulty, QuestDto } from '../../../model/api.types';
import { DIFFICULTIES, type Option, REPEATS } from '../../../model/labels';
import { QuestService } from '../../../service/quest.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Segment } from '../../../ui/segment/segment';

/** Criar uma quest à mão. */
@Component({ selector: 'sigo-quest-form', imports: [Field, FormsModule, Icon, ModalHead, Segment], templateUrl: './quest-form.html' })
export class QuestForm {
  readonly created = input.required<() => void>();
  protected readonly modal = inject(ModalService);
  private readonly quests = inject(QuestService);
  protected readonly life = inject(StateService).life;
  private readonly titleField = viewChild.required<ElementRef<HTMLInputElement>>('titleField');

  protected readonly repeats = REPEATS;
  protected readonly difficulties = computed(() => DIFFICULTIES.map(([value, label]): Option<Difficulty> => [value, this.life().gamified ? `${label} · ${this.life().rules.quest_completed[value]} XP` : label]));
  protected readonly title = signal('');
  protected readonly detail = signal('');
  protected readonly difficulty = signal<Difficulty>('normal');
  protected readonly repeat = signal<QuestDto['repeat']>('once');
  protected readonly steps = signal('');
  protected readonly due = signal('');

  protected async save(): Promise<void> {
    const title = this.title().trim();
    if (!title) return this.titleField().nativeElement.focus();
    const quest = { title, detail: this.detail().trim(), difficulty: this.difficulty(), repeat: this.repeat(), steps: lines(this.steps()), due_day: this.due() || undefined };
    if (await this.modal.closeAfter(this.quests.create(quest))) this.created()();
  }
}
