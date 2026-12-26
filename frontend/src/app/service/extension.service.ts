import { Injectable, computed, inject } from '@angular/core';
import type { ExtensionDto } from '../model/api.types';
import { StateService } from './state.service';

/** Os outros apps do ecossistema que a pessoa pôs no menu do Sigo. */
@Injectable({ providedIn: 'root' })
export class ExtensionService {
  private readonly store = inject(StateService);
  readonly all = computed(() => this.store.life().extensions);
  readonly added = computed(() => this.all().filter(extension => extension.added));

  set({ id, name }: ExtensionDto, added: boolean) { return this.store.write('PUT', `/api/extensions/${id}`, { added }, `${name} ${added ? 'adicionado ao menu' : 'saiu do menu'}`); }
}
