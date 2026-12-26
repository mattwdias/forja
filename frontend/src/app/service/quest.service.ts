import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { Difficulty, QuestDraft, QuestDto } from '../model/api.types';

export interface QuestInput {
  title: string; detail: string; difficulty: Difficulty; repeat: QuestDto['repeat']; steps: string[]; due_day?: string; category?: string | null;
}

@Injectable({ providedIn: 'root' })
export class QuestService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  create(input: QuestInput, toast = 'Quest criada:') { return this.store.write('POST', '/api/quests', input, { text: this.store.life().named(toast), name: input.title }); }
  async suggest(category: string, exclude: string[], avoid: string[]): Promise<QuestDraft> {
    const body = { category: category || undefined, exclude, avoid_categories: category ? undefined : avoid };
    return (await this.api.request<{ data: QuestDraft }>('POST', '/api/quests/generate', body)).data;
  }
  toggleStep(quest: QuestDto, step: number) { return this.store.write('POST', `/api/quests/${quest.id}/steps/${step}/toggle`); }
  complete(quest: QuestDto) { return this.store.write<{ next_round?: unknown }>('POST', `/api/quests/${quest.id}/complete`, undefined, { text: this.store.life().named('Quest concluída:'), name: quest.title }); }
  abandon(quest: QuestDto) { return this.store.write('POST', `/api/quests/${quest.id}/abandon`); }
  remove(quest: QuestDto) { return this.store.write('DELETE', `/api/quests/${quest.id}`); }
}
