import { Component, inject, model } from '@angular/core';
import { StateService } from '../../service/state.service';
import type { Emotions } from '../../model/api.types';

/** Emoções do dia, nos três grupos que a pessoa escolheu cultivar, observar e reduzir. */
@Component({
  selector: 'sigo-emotion-picker',
  template: `@for (group of groups; track group.key) {
    <div class="mt8">
      <div class="tiny emo-title" [style.color]="group.color">{{ group.label }}</div>
      <div class="row wrap gap6">
        @for (emotion of emotions()[group.key]; track emotion) {
          <button type="button" class="chip emo" [class.on]="selected().includes(emotion)" (click)="toggle(emotion)">{{ emotion }}</button>
        }
      </div>
    </div>
  }`,
})
export class EmotionPicker {
  readonly selected = model.required<string[]>();
  private readonly life = inject(StateService).life;
  protected readonly emotions = () => this.life().settings.emotions;
  protected readonly groups: { key: keyof Emotions; label: string; color: string }[] = [
    { key: 'cultivate', label: 'Quero cultivar', color: 'var(--good)' }, { key: 'observe', label: 'Observar', color: 'var(--warn)' }, { key: 'reduce', label: 'Reduzir', color: 'var(--bad)' },
  ];
  protected toggle(emotion: string): void { this.selected.update(list => (list.includes(emotion) ? list.filter(e => e !== emotion) : [...list, emotion])); }
}
