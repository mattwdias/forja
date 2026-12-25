import { Injectable, inject, signal } from '@angular/core';
import type { PersonaDto, PersonaInput, PersonaPreview, PersonaSource, PersonaTemplate } from '../model/assistant.types';
import { ApiService } from './api.service';
import type { WriteResult } from '../model/api.types';

const onlyKeys = (sources: PersonaSource[]) => sources.filter(source => !source.missing).map(({ kind, value }) => ({ kind, value }));

/** Personas: assistentes com prompt próprio e notas ligadas. O chat e a tela Personas usam a mesma lista. */
@Injectable({ providedIn: 'root' })
export class PersonaService {
  private readonly api = inject(ApiService);
  readonly list = signal<PersonaDto[]>([]);

  async load(): Promise<void> { this.list.set(await this.api.get<PersonaDto[]>('/api/personas')); }
  get(id: string) { return this.api.get<PersonaDto>('/api/personas/' + id); }
  templates() { return this.api.get<PersonaTemplate[]>('/api/personas/templates'); }

  async save(input: Omit<PersonaInput, 'sources'> & { sources: PersonaSource[] }, id?: string): Promise<void> {
    await this.api.request(id ? 'PATCH' : 'POST', id ? '/api/personas/' + id : '/api/personas', { ...input, sources: onlyKeys(input.sources) });
    await this.load();
  }
  async remove(id: string): Promise<void> { await this.api.request('DELETE', '/api/personas/' + id); await this.load(); }
  /** Quais notas entram com estas fontes e quanto ocupam. Não grava nada. */
  async preview(sources: PersonaSource[]) {
    return (await this.api.request<WriteResult<PersonaPreview>>('POST', '/api/personas/preview', { sources: onlyKeys(sources) }, { quiet: true })).data;
  }
}
