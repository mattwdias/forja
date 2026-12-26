import { Component, computed, inject, input } from '@angular/core';
import { dayOfTimestamp } from '../../../core/dates';
import { longDay } from '../../../core/format';
import type { Day } from '../../../model/api.types';
import { StateService } from '../../../service/state.service';
import { ModalService } from '../../../ui/modal/modal.service';
import { DiaryReader } from '../../diary/diary-reader/diary-reader';

/** Tudo o que ficou registrado num dia: XP (com gamificação), checklist, vezes no Fluir, egos e diário. */
@Component({ selector: 'sigo-day-detail', templateUrl: './day-detail.html' })
export class DayDetail {
  readonly day = input.required<Day>();
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly title = computed(() => longDay(this.day()));
  protected readonly xp = computed(() => this.life().dayXp(this.day()));
  protected readonly events = computed(() => [...(this.life().gamified ? this.xp().events : this.life().did(this.day()))].sort((a, b) => a.ts - b.ts));
  protected readonly status = computed(() => this.life().dayStatus(this.day()));
  protected readonly channelings = computed(() => this.life().channelings.filter(one => dayOfTimestamp(one.ts) === this.day()).length);
  protected readonly winner = computed(() => this.life().reflections.get(this.day()));
  protected readonly entry = computed(() => this.life().diary.get(this.day()));
  protected read(): void { this.modal.open(DiaryReader, { inputs: { day: this.day() } }); }
}
