import { Injectable, inject } from '@angular/core';
import type { Note, NoteBundle, NoteFolders, NoteGraph, NoteImport, NoteLink, NoteSummary } from '../model/api.types';
import { ApiService } from './api.service';

export interface NoteFilter { q: string; folder: string | null; tag: string | null; vault: boolean }
export interface NoteDraft { title: string; body: string; folder: string; tags: string }

@Injectable({ providedIn: 'root' })
export class NoteService {
  private readonly api = inject(ApiService);

  list({ q, folder, tag, vault }: NoteFilter): Promise<NoteSummary[]> {
    const query = new URLSearchParams();
    if (vault) query.set('vault', 'true');
    if (q) query.set('q', q);
    if (!vault && folder !== null) query.set('folder', folder);
    if (!vault && tag) query.set('tag', tag);
    return this.api.get('/api/notes?' + query);
  }
  all() { return this.api.get<NoteSummary[]>('/api/notes?limit=1000'); }
  /** Procura também no conteúdo. */
  search(text: string) { return this.api.get<NoteSummary[]>('/api/notes?limit=1000&q=' + encodeURIComponent(text)); }
  folders() { return this.api.get<NoteFolders>('/api/notes/folders'); }
  bundles() { return this.api.get<NoteBundle[]>('/api/notes/bundles'); }
  graph() { return this.api.get<NoteGraph>('/api/notes/graph'); }
  get(id: string) { return this.api.get<Note>('/api/notes/' + id); }
  linkTargets() { return this.api.get<NoteLink[]>('/api/notes/link-targets'); }

  create(input: { title: string; body?: string; folder?: string; tags?: string; hidden?: boolean }) { return this.write<Note>('POST', '', input); }
  update(id: string, changes: Partial<NoteDraft> & { pinned?: boolean; hidden?: boolean }) { return this.write<Note>('PATCH', '/' + id, changes); }
  remove(id: string) { return this.api.request('DELETE', '/api/notes/' + id); }
  setLinks(id: string, links: Pick<NoteLink, 'type' | 'id'>[]) { return this.write<Note>('PUT', `/${id}/links`, { links }); }
  importFiles(files: { path: string; content: string }[]) { return this.write<NoteImport>('POST', '/import', { files, source: 'upload' }); }
  importBundle(name: string) { return this.write<NoteImport>('POST', `/bundles/${name}/import`); }

  /** O cofre abre com a senha do login; o servidor tranca sozinho depois de 10 minutos sem uso. */
  unlockVault(password: string) { return this.api.request('POST', '/api/notes/vault/unlock', { password }); }
  lockVault() { return this.api.request('POST', '/api/notes/vault/lock', undefined, { quiet: true }).catch(() => undefined); }

  private async write<T>(method: 'POST' | 'PATCH' | 'PUT', path: string, body?: unknown): Promise<T> {
    return (await this.api.request<{ data: T }>(method, '/api/notes' + path, body)).data;
  }
}
