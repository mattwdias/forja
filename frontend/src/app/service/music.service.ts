import { Injectable, inject, linkedSignal } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { MusicSettings } from '../model/api.types';

/** Lista de músicas de fundo e o volume. As respostas já trazem a lista nova, sem recarregar o resto. */
@Injectable({ providedIn: 'root' })
export class MusicService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);
  readonly settings = linkedSignal<MusicSettings | null>(() => this.store.state()?.settings.music ?? null);

  setEnabled(enabled: boolean) { return this.store.write('PATCH', '/api/music', { enabled }); }
  async setVolume(volume: number): Promise<void> { this.keep(await this.api.request('PATCH', '/api/music', { volume }, { quiet: true })); }
  async add(video: string): Promise<void> { this.keep(await this.api.request('POST', '/api/music/tracks', { video })); }
  async remove(videoId: string): Promise<void> { this.keep(await this.api.request('DELETE', `/api/music/tracks/${encodeURIComponent(videoId)}`)); }

  private keep(result: { data: MusicSettings }): void { this.settings.set(result.data); }
}
