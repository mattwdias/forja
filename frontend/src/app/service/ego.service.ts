import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { EgoSide } from '../model/api.types';

@Injectable({ providedIn: 'root' })
export class EgoService {
  private readonly store = inject(StateService);
  reflect(winner: EgoSide, again: boolean) { return this.store.write('PUT', '/api/egos/reflection', { winner }, again ? 'Reflexão atualizada' : 'Reflexão registrada'); }
  save(side: EgoSide, name: string, profile: string) { return this.store.write('PATCH', '/api/egos', { [`${side}_name`]: name, [`${side}_profile`]: profile }); }
}
