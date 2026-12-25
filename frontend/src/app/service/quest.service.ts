import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { Difficulty, QuestDto } from '../model/api.types';

export interface QuestInput {
  title: string; detail: string; difficulty: Difficulty; repeat: QuestDto['repeat']; steps: string[]; due_day?: string; category?: string | null;
}
/** Rascunho da IA ou da lista pronta: só vira quest quando a pessoa aceita. */
export interface QuestDraft extends QuestInput { due_day: string; source: 'ai' | 'list'; ai_error?: string }

@Injectable({ providedIn: 'root' })
export class QuestService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  create(input: QuestInput, toast = 'Quest criada:') { return this.store.write('POST', '/api/quests', input, { text: toast, name: input.title }); }
  async suggest(category: string, exclude: string[], avoid: string[]): Promise<QuestDraft> {
    const body = { category: category || undefined, exclude, avoid_categories: category ? undefined : avoid };
    return (await this.api.request<{ data: QuestDraft }>('POST', '/api/quests/generate', body)).data;
  }
  toggleStep(quest: QuestDto, step: number) { return this.store.write('POST', `/api/quests/${quest.id}/steps/${step}/toggle`); }
  complete(quest: QuestDto) { return this.store.write<{ next_round?: unknown }>('POST', `/api/quests/${quest.id}/complete`); }
  abandon(quest: QuestDto) { return this.store.write('POST', `/api/quests/${quest.id}/abandon`); }
  remove(quest: QuestDto) { return this.store.write('DELETE', `/api/quests/${quest.id}`); }
}
