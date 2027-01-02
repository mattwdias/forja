import { Injectable, computed, inject } from '@angular/core';
import { StateService } from './state.service';
import type { MusicSettings } from '../model/api.types';

/** A música de fundo: se está ligada, e o volume. */
@Injectable({ providedIn: 'root' })
export class MusicService {
  private readonly store = inject(StateService);
  readonly settings = computed<MusicSettings | null>(() => this.store.state()?.settings.music ?? null);

  setEnabled(enabled: boolean) { return this.store.write('PATCH', '/api/music', { enabled }); }
}
