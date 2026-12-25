import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { LifeArea, VisionItemDto } from '../model/api.types';

export interface VisionInput {
  kind: VisionItemDto['kind']; title: string; text: string; author: string; year: number; area: LifeArea; goal_id?: string;
  image_data_url?: string; image_url?: string;
}

@Injectable({ providedIn: 'root' })
export class VisionService {
  private readonly store = inject(StateService);
  save(input: VisionInput, item?: VisionItemDto) {
    return item ? this.store.write('PATCH', `/api/vision-board/${item.id}`, input) : this.store.write('POST', '/api/vision-board', input);
  }
  remove(item: VisionItemDto) { return this.store.write('DELETE', `/api/vision-board/${item.id}`); }
  reorder(ids: string[]) { return this.store.write('PUT', '/api/vision-board/order', { ids }); }
}
