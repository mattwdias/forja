import { dayOfTimestamp, daysBetween, today } from '../core/dates';
import type { Day, QuestDto } from './api.types';
import { DIFFICULTY_COLOR, DIFFICULTY_LABEL, REPEAT_LABEL } from './labels';

/** Uma quest com o que a tela mostra dela: passos feitos, prazo e nomes. */
export class QuestProgress {
  readonly steps: number;
  readonly stepsDone: number;
  constructor(readonly quest: QuestDto) {
    this.steps = quest.steps.length;
    this.stepsDone = quest.steps.filter(step => step.done).length;
  }
  get active(): boolean { return this.quest.status === 'active'; }
  get ratio(): number { return this.steps ? this.stepsDone / this.steps : 0; }
  get color(): string { return DIFFICULTY_COLOR[this.quest.difficulty]; }
  get difficulty(): string { return DIFFICULTY_LABEL[this.quest.difficulty]; }
  get repeat(): string { return this.quest.repeat === 'once' ? '' : REPEAT_LABEL[this.quest.repeat]; }
  get doneOn(): Day { return dayOfTimestamp(Date.parse(this.quest.completed_at!)); }
  /** Dias até o prazo; negativo é atraso. null: ativa sem prazo ou já terminada. */
  get daysLeft(): number | null { return this.active && this.quest.due_day ? daysBetween(today(), this.quest.due_day) : null; }
  get deadline(): string {
    const days = this.daysLeft;
    return days === null ? '' : days < 0 ? `atrasada ${-days}d` : days === 0 ? 'vence hoje' : `faltam ${days}d`;
  }
}
