import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import type { CourseLinkDto, ShortsSession, ShortsSettings, VideoCategoryDto, VideoDto } from '../model/api.types';

/** Vídeos dos canais escolhidos e o baralho de Shorts, com o saldo de tempo guardado no servidor. */
@Injectable({ providedIn: 'root' })
export class VideoService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  categories() { return this.api.get<VideoCategoryDto[]>('/api/videos/categories'); }
  search(text: string) { return this.api.get<VideoDto[]>('/api/videos/search?limit=60&q=' + encodeURIComponent(text)); }
  favorites() { return this.api.get<VideoDto[]>('/api/videos/favorites'); }
  /** Pelo link do YouTube; o canal não precisa estar na lista. */
  addFavorite(url: string) { return this.api.request('POST', '/api/videos/favorites', { url }); }
  feed(categoryId: string) { return this.api.get<VideoDto[]>('/api/videos/feed?category_id=' + categoryId); }
  async refreshFeeds() { return (await this.api.request<{ data: { ok: number; failed: number } }>('POST', '/api/videos/refresh')).data; }
  /** Só nos canais parados há mais de `hours` horas, sem mostrar carregando. */
  refreshOldFeeds(hours: number) { return this.api.request('POST', '/api/videos/refresh', { older_than_hours: hours }, { quiet: true }); }
  setWatched(id: string, on: boolean) { return this.api.request(on ? 'PUT' : 'DELETE', `/api/videos/${id}/watched`); }
  setFavorite(id: string, on: boolean) { return this.api.request(on ? 'PUT' : 'DELETE', `/api/videos/${id}/favorite`); }

  async addCategory(name: string) { return (await this.api.request<{ data: { id: string } }>('POST', '/api/videos/categories', { name })).data.id; }
  removeCategory(id: string) { return this.api.request('DELETE', `/api/videos/categories/${id}`); }
  async addChannel(categoryId: string, channel: string, name: string) {
    const body = { category_id: categoryId, youtube_channel: channel, name: name || undefined };
    return (await this.api.request<{ data: { ok: boolean; name: string; fetched: number } }>('POST', '/api/videos/channels', body)).data;
  }
  moveChannel(id: string, categoryId: string) { return this.api.request('PATCH', `/api/videos/channels/${id}`, { category_id: categoryId }); }
  removeChannel(id: string) { return this.api.request('DELETE', `/api/videos/channels/${id}`); }

  courses() { return this.api.get<CourseLinkDto[]>('/api/videos/courses'); }
  addCourse(url: string, title: string) { return this.api.request<CourseLinkDto>('POST', '/api/videos/courses', { url, title: title || undefined }); }
  removeCourse(id: string) { return this.api.request('DELETE', `/api/videos/courses/${id}`); }
  /** Meta (null solta), concluído (done) e posição. */
  async patchCourse(id: string, changes: { goal_id?: string | null; done?: boolean; title?: string }) { return (await this.api.request<{ data: CourseLinkDto }>('PATCH', `/api/videos/courses/${id}`, changes)).data; }
  /** O certificado é um arquivo (PDF ou imagem, até 4 MB); troca o anterior. */
  uploadCertificate(id: string, file: File) { return this.api.upload(`/api/videos/courses/${id}/certificate`, file, file.type || 'application/octet-stream'); }
  removeCertificate(id: string) { return this.api.request('DELETE', `/api/videos/courses/${id}/certificate`); }
  courseSecret(id: string) { return this.api.request<{ login: string; password: string }>('GET', `/api/videos/courses/${id}/secret`); }
  saveCourseSecret(id: string, login: string, password: string) { return this.api.request('PUT', `/api/videos/courses/${id}/secret`, { login, password }); }

  shortsSession() { return this.api.get<ShortsSession>('/api/shorts/session'); }
  async spendShortsTime(seconds: number) {
    return (await this.api.request<{ data: { remaining_seconds: number } }>('POST', '/api/shorts/session/consume', { seconds }, { quiet: true })).data.remaining_seconds;
  }
  markShortSeen(id: string) { return this.api.request('PUT', `/api/shorts/${id}/seen`, undefined, { quiet: true }); }
  saveShortsSettings(settings: Partial<ShortsSettings>, done?: string) { return this.store.write('PATCH', '/api/shorts/settings', settings, done); }
}
