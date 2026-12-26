import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { RelapseDto, ViceDto } from '../model/api.types';

@Injectable({ providedIn: 'root' })
export class ViceService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  create(name: string, cleanDays: number) { return this.store.write('POST', '/api/vices', { name, clean_days: cleanDays }, { text: 'Rastreando', name }); }
  remove(vice: ViceDto) { return this.store.write('DELETE', `/api/vices/${vice.id}`); }
  focus(vice: ViceDto) { return this.store.write('PATCH', `/api/vices/${vice.id}`, { focus: true }); }
  savePlan(vice: ViceDto, plan: string) { return this.store.write('PATCH', `/api/vices/${vice.id}`, { plan }, 'Plano salvo'); }
  relapse(vice: ViceDto, trigger: string, note: string) {
    return this.store.write<{ relapse_id: string }>('POST', `/api/vices/${vice.id}/relapses`, { trigger, note });
  }
  undoRelapse(vice: ViceDto, relapseId: string) {
    return this.store.write('DELETE', `/api/vices/${vice.id}/relapses/${relapseId}`, undefined, 'Recaída desfeita. O contador voltou.');
  }
  /** A revisão guarda o que a pessoa aprendeu e, se ela mudou, o plano para a hora difícil. */
  async review(vice: ViceDto, relapse: RelapseDto, lesson: string, plan: string) {
    if (plan !== (vice.plan || '')) await this.api.request('PATCH', `/api/vices/${vice.id}`, { plan });
    return this.store.write('POST', `/api/vices/${vice.id}/relapses/${relapse.id}/review`, { lesson }, 'Revisão salva');
  }
}
