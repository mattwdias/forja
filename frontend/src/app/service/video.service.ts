import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { ShortsSettings } from '../model/api.types';

export interface Video { youtube_id: string; title: string; channel: string; thumbnail: string; published_at: string; watched: boolean; favorite: boolean }
export interface VideoChannel { id: string; name: string; videos: number; last_error: string | null }
export interface VideoCategory { id: string; name: string; channels: VideoChannel[] }
export interface Short { youtube_id: string; title: string; channel: string; seen: boolean }
export interface ShortsSession {
  enabled: boolean; locked: boolean; budget_minutes: number; unlock_in_minutes: number; cooldown_hours: number; remaining_seconds: number; deck?: Short[];
}

/** Vídeos dos canais escolhidos e o baralho de Shorts, com o saldo de tempo guardado no servidor. */
@Injectable({ providedIn: 'root' })
export class VideoService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  categories() { return this.api.get<VideoCategory[]>('/api/videos/categories'); }
  search(text: string) { return this.api.get<Video[]>('/api/videos/search?limit=60&q=' + encodeURIComponent(text)); }
  favorites() { return this.api.get<Video[]>('/api/videos/favorites'); }
  feed(categoryId: string) { return this.api.get<Video[]>('/api/videos/feed?category_id=' + categoryId); }
  async refreshFeeds() { return (await this.api.request<{ data: { ok: number; failed: number } }>('POST', '/api/videos/refresh')).data; }
  setWatched(id: string, on: boolean) { return this.api.request(on ? 'PUT' : 'DELETE', `/api/videos/${id}/watched`); }
  setFavorite(id: string, on: boolean) { return this.api.request(on ? 'PUT' : 'DELETE', `/api/videos/${id}/favorite`); }

  async addCategory(name: string) { return (await this.api.request<{ data: { id: string } }>('POST', '/api/videos/categories', { name })).data.id; }
  removeCategory(id: string) { return this.api.request('DELETE', `/api/videos/categories/${id}`); }
  async addChannel(categoryId: string, channel: string, name: string) {
    const body = { category_id: categoryId, youtube_channel: channel, name: name || undefined };
    return (await this.api.request<{ data: { ok: boolean; name: string; fetched: number } }>('POST', '/api/videos/channels', body)).data;
  }
  removeChannel(id: string) { return this.api.request('DELETE', `/api/videos/channels/${id}`); }

  shortsSession() { return this.api.get<ShortsSession>('/api/shorts/session'); }
  async spendShortsTime(seconds: number) {
    return (await this.api.request<{ data: { remaining_seconds: number } }>('POST', '/api/shorts/session/consume', { seconds }, { quiet: true })).data.remaining_seconds;
  }
  markShortSeen(id: string) { return this.api.request('PUT', `/api/shorts/${id}/seen`, undefined, { quiet: true }); }
  saveShortsSettings(settings: Partial<ShortsSettings>, done?: string) { return this.store.write('PATCH', '/api/shorts/settings', settings, done); }
}
