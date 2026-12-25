import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { Day } from '../model/api.types';

export interface DiaryInput { text: string; gratitude: string[]; milestone: string; emotions: string[] }

@Injectable({ providedIn: 'root' })
export class DiaryService {
  private readonly store = inject(StateService);
  save(day: Day, input: DiaryInput) { return this.store.write('PUT', `/api/diary/${day}`, input, 'Diário salvo'); }
}
