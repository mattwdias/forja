import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { ChallengeDef } from '../model/api.types';

@Injectable({ providedIn: 'root' })
export class ChallengeService {
  private readonly store = inject(StateService);
  start(challenge: ChallengeDef) {
    return this.store.write('POST', `/api/challenges/${challenge.slug}/start`, undefined, { text: 'Desafio iniciado:', name: challenge.name });
  }
  quit() { return this.store.write('POST', '/api/challenges/active/quit'); }
  toggleRule(rule: number) { return this.store.write('POST', `/api/challenges/active/rules/${rule}/toggle`); }
}
