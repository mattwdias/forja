import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';

export interface ChannelingInput {
  vice_id?: string; urge_before: number; urge_after: number; action: string; breathing_minutes: number; reason: string; note: string;
}

@Injectable({ providedIn: 'root' })
export class ChannelingService {
  private readonly store = inject(StateService);
  save(input: ChannelingInput) {
    return this.store.write('POST', '/api/channelings', input, `Canalização registrada. Vontade de ${input.urge_before} para ${input.urge_after}.`);
  }
}
