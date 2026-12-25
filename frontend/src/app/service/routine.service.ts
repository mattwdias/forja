import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { BlockCategory, RoutineBlockDto } from '../model/api.types';

export interface BlockInput { name: string; start: string; end: string; category: BlockCategory; weekdays: number[] }

@Injectable({ providedIn: 'root' })
export class RoutineService {
  private readonly store = inject(StateService);
  save(input: BlockInput, block?: RoutineBlockDto) {
    return block ? this.store.write('PATCH', `/api/routine/blocks/${block.id}`, input) : this.store.write('POST', '/api/routine/blocks', input);
  }
  remove(block: RoutineBlockDto) { return this.store.write('DELETE', `/api/routine/blocks/${block.id}`); }
}
