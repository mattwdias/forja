import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { LifeArea } from '../model/api.types';
import type { Toast } from './toast.service';

export interface ProfileInput {
  name?: string; accent_color?: string; background_preset?: string; background_dim?: number; paper_diary?: boolean;
  sounds_enabled?: boolean; gamification?: boolean; timezone?: string; city?: string;
}
export interface FirstSteps {
  identity?: { who_i_am: string; i_sustain: string[] }; goal?: { title: string; area: LifeArea; why: string };
  preset?: string; vices: string[]; habits: { label: string; frequency: string }[];
}

/** Conta, aparência, módulos e o primeiro acesso. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  save(input: ProfileInput, done?: string) { return this.store.write('PATCH', '/api/profile', input, done); }
  setPhoto(kind: 'avatar' | 'background', dataUrl: string) {
    return this.store.write('PUT', `/api/profile/${kind}`, { data_url: dataUrl }, kind === 'avatar' ? 'Foto de perfil atualizada' : 'Fundo atualizado');
  }
  removePhoto(kind: 'avatar' | 'background') { return this.store.write('DELETE', `/api/profile/${kind}`); }
  markTipsSeen(screen: string) { return this.api.request('POST', '/api/profile/tips-seen', { screen }, { quiet: true }).catch(() => undefined); }

  setModule(id: string, enabled: boolean, name: string) { return this.store.write('PUT', `/api/modules/${id}`, { enabled }, `${name} ${enabled ? 'ligado' : 'desligado'}`); }
  applyPreset(id: string, name: string) { return this.store.write('PATCH', '/api/modules', { preset: id }, `Conjunto "${name}" aplicado`); }

  prestige() { return this.store.write('POST', '/api/progress/prestige', undefined, { lead: 'Prestígio!', tone: 'plus', text: 'Nível 1 com uma estrela.' }); }

  async finishOnboarding(name: string, steps: FirstSteps) {
    if (name) await this.api.request('PATCH', '/api/profile', { name });
    return this.store.write('POST', '/api/onboarding', steps, 'Tudo pronto. Bora!');
  }
  async loadDemo(name = '', done: string | Toast = 'Dados de exemplo carregados') {
    if (name) await this.api.request('PATCH', '/api/profile', { name });
    return this.store.write('POST', '/api/demo', undefined, done);
  }
}
