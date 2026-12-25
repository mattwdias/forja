import { Component, computed, effect, inject, model, resource, signal } from '@angular/core';
import { plural, thousands } from '../../../core/format';
import type { PersonaPreview, PersonaSource } from '../../../model/assistant.types';
import { ConnectionService } from '../../../service/connection.service';
import { NoteService, type NoteSummary } from '../../../service/note.service';
import { PersonaService } from '../../../service/persona.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { Icon } from '../../../ui/icon/icon';

/** Notas com esta tag nunca vão para a IA. */
const PRIVATE_TAG = 'privada';
const MAX_SHOWN = 150, TITLES_SHOWN = 12, SEARCH_DELAY_MS = 250, MIN_SEARCH_CHARS = 3, PREVIEW_DELAY_MS = 200;
const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Escolhe a base de conhecimento da persona: pastas, tags e notas, com uma prévia do quanto vai para a IA. */
@Component({ selector: 'sigo-knowledge-picker', imports: [Icon], templateUrl: './knowledge-picker.html' })
export class KnowledgePicker {
  readonly sources = model.required<PersonaSource[]>();
  private readonly api = inject(NoteService);
  private readonly personas = inject(PersonaService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;
  protected readonly plural = plural;
  protected readonly thousands = thousands;
  protected readonly maxShown = MAX_SHOWN;
  protected readonly enabled = computed(() => this.life().isOn('notes'));

  private readonly index = resource({ params: () => this.enabled() || undefined, loader: () => this.api.folders() });
  protected readonly folders = computed(() => (this.index.hasValue() ? this.index.value().folders.filter(folder => folder.name) : []));
  protected readonly tags = computed(() => (this.index.hasValue() ? this.index.value().tags.filter(tag => tag.name !== PRIVATE_TAG) : []));

  /** todas as notas de uma vez, só os resumos: a lista aparece sem a pessoa adivinhar o que digitar */
  protected readonly notes = resource({ params: () => this.enabled() || undefined, loader: () => this.api.all() });
  protected readonly query = signal('');
  /** notas com o texto no conteúdo, achadas pelo servidor */
  private readonly inBody = signal<ReadonlySet<string>>(new Set());
  protected readonly found = computed(() => {
    const query = plain(this.query().trim()), inBody = this.inBody(), notes = this.notes.hasValue() ? this.notes.value() : [];
    return notes.filter(note => !query || inBody.has(note.id) || plain([note.title, note.folder, ...note.tags].join(' ')).includes(query))
      .sort((a, b) => a.folder.localeCompare(b.folder) || a.title.localeCompare(b.title));
  });
  protected readonly chosen = computed(() => new Set(this.sources().filter(source => source.kind === 'note').map(source => source.value)));

  protected readonly preview = signal<PersonaPreview | null>(null);
  protected readonly titles = computed(() => {
    const notes = this.preview()?.notes ?? [], more = notes.length - TITLES_SHOWN;
    return notes.slice(0, TITLES_SHOWN).map(note => note.title).join(' · ') + (more > 0 ? ` · e mais ${more}` : '');
  });

  constructor() {
    inject(ConnectionService).reloadWhenBack(this.index, this.notes);
    effect(cleanup => {
      const query = this.query().trim();
      this.inBody.set(new Set());
      if (query.length < MIN_SEARCH_CHARS) return;
      cleanup(later(SEARCH_DELAY_MS, () => this.api.search(query), notes => this.inBody.set(new Set(notes.map(note => note.id)))));
    });
    effect(cleanup => {
      const sources = this.sources();
      cleanup(later(PREVIEW_DELAY_MS, () => this.personas.preview(sources), preview => this.preview.set(preview), error => this.toast.error(error)));
    });
  }

  protected isPrivate(note: NoteSummary): boolean { return note.tags.includes(PRIVATE_TAG); }
  protected explain({ kind, folder }: PersonaSource): string {
    return kind === 'folder' ? 'Pasta inteira, com subpastas' : kind === 'tag' ? 'Todas as notas com esta tag' : folder ?? '';
  }
  protected add(kind: PersonaSource['kind'], value: string, label = value, folder?: string): void {
    if (value && !this.sources().some(source => source.kind === kind && source.value === value)) this.sources.update(list => [...list, { kind, value, label, folder }]);
  }
  protected remove(removed: PersonaSource): void { this.sources.update(list => list.filter(source => source !== removed)); }
  protected toggle(note: NoteSummary): void {
    const linked = this.sources().find(source => source.kind === 'note' && source.value === note.id);
    if (linked) this.remove(linked); else this.add('note', note.id, note.title, note.folder);
  }
}

/** Espera um pouco e chama; a resposta só vale se ninguém cancelou antes. Devolve o cancelar. */
function later<T>(delay: number, request: () => Promise<T>, done: (result: T) => void, failed: (error: unknown) => void = () => {}): () => void {
  let current = true;
  const timer = setTimeout(() => request().then(result => { if (current) done(result); }, error => { if (current) failed(error); }), delay);
  return () => { current = false; clearTimeout(timer); };
}
