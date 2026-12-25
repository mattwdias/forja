import { computed, inject, Injectable, signal } from '@angular/core';
import { t } from '../../core/i18n/translator';
import type { Note, NoteBundle, NoteFolders, NoteGraph, NoteImport, NoteLink, NoteSummary } from '../../model/api.types';
import { LINK_KIND } from '../../model/note-links';
import { ApiError, ConnectionError } from '../../service/api.service';
import { ConnectionService } from '../../service/connection.service';
import { NavigationService } from '../../service/navigation.service';
import { type NoteDraft, NoteService } from '../../service/note.service';
import { ToastService } from '../../service/toast.service';

const SAVE_DELAY_MS = 900;
const isVaultLocked = (error: unknown) => error instanceof ApiError && error.code === 'vault_locked';

/**
 * O que está aberto na tela de Notas: filtro, lista, nota escolhida e o rascunho em edição, que salva sozinho.
 * Fica fora da tela porque outras telas também abrem notas (metas, por exemplo).
 *
 * Sem conexão, o texto por salvar fica aqui mesmo que a pessoa troque de tela, e vai para o servidor quando ela voltar.
 *
 * Cofre: o servidor guarda o segredo e nem devolve essas notas trancado. Sair do cofre (pasta, tag, mapa ou outra tela) já tranca.
 */
@Injectable({ providedIn: 'root' })
export class NotesStore {
  private readonly api = inject(NoteService);
  private readonly connection = inject(ConnectionService);
  private readonly navigation = inject(NavigationService);
  private readonly toast = inject(ToastService);

  readonly view = signal<'list' | 'map'>('list');
  readonly query = signal('');
  /** null: todas as pastas; '': notas sem pasta */
  readonly folder = signal<string | null>(null);
  readonly tag = signal<string | null>(null);
  readonly vault = signal(false);

  readonly list = signal<NoteSummary[] | null>(null);
  readonly folders = signal<NoteFolders>({ total: 0, folders: [], tags: [] });
  readonly bundles = signal<NoteBundle[]>([]);
  readonly graph = signal<NoteGraph | null>(null);
  /** o último pedido falhou: no lugar da lista ou do mapa que falta, a tela oferece tentar de novo */
  readonly failed = signal(false);
  readonly note = signal<Note | null>(null);

  /** rascunho em edição; null no modo de leitura */
  readonly draft = signal<NoteDraft | null>(null);
  readonly editing = computed(() => this.draft() !== null);
  readonly dirty = signal(false);
  private saveTimer = 0;
  /** só o pedido de lista mais novo vale */
  private listRequest = 0;
  /** a pessoa está em outra tela */
  private away = false;

  constructor() {
    this.connection.whenBack(() => void this.resume());
    addEventListener('beforeunload', event => { if (this.dirty() && this.connection.lost()) event.preventDefault(); });
  }

  /* ---------- carregar ---------- */
  /** Ao abrir a tela. */
  enter(): Promise<void> { this.away = false; return this.refresh(); }
  /** A conexão voltou: salva o que ficou e busca de novo, ou termina de sair da tela. */
  private async resume(): Promise<void> {
    if (!this.away) { await this.flush(); if (this.list() || this.failed()) await this.refresh(); }
    else if (this.dirty()) await this.leave();
  }
  async refresh(): Promise<void> {
    await this.attempt(async () => {
      const [folders, bundles] = await Promise.all([this.api.folders(), this.api.bundles(), this.loadList()]);
      this.folders.set(folders);
      this.bundles.set(bundles.filter(bundle => bundle.imported < bundle.files));
      const open = this.note();
      if (open && !this.editing()) this.note.set(await this.api.get(open.id));
      if (this.view() === 'map') this.graph.set(await this.api.graph());
    });
  }
  private async loadList(): Promise<void> {
    const request = ++this.listRequest;
    const list = await this.api.list({ q: this.query(), folder: this.folder(), tag: this.tag(), vault: this.vault() });
    if (request === this.listRequest) this.list.set(list);
  }
  /** Se o cofre trancou sozinho, volta para a lista normal. */
  private async attempt(work: () => Promise<void>): Promise<void> {
    this.failed.set(false);
    try { await work(); } catch (error) {
      if (!isVaultLocked(error)) { this.failed.set(true); return this.toast.error(error); }
      this.vault.set(false);
      if (!this.dirty()) this.closeNote();
      this.toast.show('O cofre trancou. Abra de novo com a senha do login.');
      await this.attempt(() => this.loadList());
    }
  }

  /* ---------- filtro ---------- */
  search(text: string): Promise<void> { return this.filter(() => this.query.set(text.trim())); }
  openFolder(folder: string | null): Promise<void> { return this.filter(() => { this.exitVault(); this.folder.set(folder); this.tag.set(null); }); }
  toggleTag(tag: string): Promise<void> { return this.filter(() => { this.exitVault(); this.tag.set(this.tag() === tag ? null : tag); }); }
  private async filter(change: () => void): Promise<void> {
    if (!(await this.flush())) return;
    change();
    this.list.set(null);
    await this.attempt(() => this.loadList());
  }

  async show(view: 'list' | 'map'): Promise<void> {
    if (!(await this.flush())) return;
    if (view === 'map') this.exitVault();
    this.view.set(view);
    this.graph.set(null);
    await (view === 'map' ? this.attempt(async () => this.graph.set(await this.api.graph())) : this.attempt(() => this.loadList()));
  }

  /* ---------- cofre ---------- */
  async enterVault(): Promise<void> {
    if (!(await this.flush())) return;
    this.vault.set(true);
    this.query.set('');
    this.folder.set(null);
    this.tag.set(null);
    this.view.set('list');
    this.list.set(null);
    this.closeNote();
    await this.attempt(() => this.loadList());
  }
  async lockVault(): Promise<void> {
    if (!(await this.flush())) return;
    this.exitVault();
    this.toast.show('Cofre trancado');
    await this.attempt(() => this.loadList());
  }
  private exitVault(): void {
    if (!this.vault()) return;
    this.vault.set(false);
    this.list.set(null);
    this.closeNote();
    void this.api.lockVault();
  }
  /** Ao sair da tela: guarda o que falta e tranca o cofre. */
  async leave(): Promise<void> {
    this.away = true;
    if (!(await this.flush()) || !this.away) return;
    this.forgetDraft();
    this.exitVault();
  }

  /* ---------- a nota aberta ---------- */
  async open(id: string): Promise<void> {
    if (!(await this.flush())) return;
    await this.attempt(async () => {
      const note = await this.api.get(id);
      this.forgetDraft();
      this.note.set(note);
    });
  }
  private closeNote(): void { this.forgetDraft(); this.note.set(null); }
  /** Abre o que está ligado a uma nota: outra nota ou a tela do item. */
  async follow(link: Pick<NoteLink, 'type' | 'id' | 'screen'>): Promise<void> {
    if (link.type === 'note') {
      this.view.set('list');
      await this.open(link.id);
      await this.navigation.go('notes');
    } else await this.navigation.go(link.screen || LINK_KIND[link.type].screen);
  }
  /** A nota com este título, ou null se ela não existe. */
  async findByTitle(title: string): Promise<NoteSummary | null> {
    return (await this.api.all()).find(note => note.title.toLowerCase() === title.toLowerCase()) ?? null;
  }

  async create(title = t('Nova nota'), body = ''): Promise<void> {
    if (!(await this.flush())) return;
    await this.attempt(async () => {
      const hidden = this.vault(), note = await this.api.create({ title, body, folder: hidden ? '' : this.folder() ?? '', ...(hidden ? { hidden } : {}) });
      this.view.set('list');
      this.note.set(note);
      this.edit();
      await this.refresh();
    });
  }
  async togglePin(): Promise<void> {
    const note = this.note()!;
    if (!(await this.flush())) return;
    await this.attempt(async () => { await this.api.update(note.id, { pinned: !note.pinned }); this.note.set(await this.api.get(note.id)); await this.refresh(); });
  }
  async toggleHidden(): Promise<void> {
    const { id, hidden } = this.note()!;
    if (!(await this.flush())) return;
    await this.attempt(async () => {
      await this.api.update(id, { hidden: !hidden });
      this.closeNote();
      await this.refresh();
      this.toast.show(hidden ? 'Nota tirada do cofre. Ela volta para a lista e para o mapa.' : 'Nota guardada no cofre. Ela some da lista, da busca, do mapa e da IA.');
    });
  }
  async remove(): Promise<void> {
    const { id } = this.note()!;
    await this.attempt(async () => { await this.api.remove(id); this.closeNote(); await this.refresh(); this.toast.show('Nota apagada'); });
  }

  /* ---------- editar: salva sozinho um pouco depois da última tecla ---------- */
  edit(): void {
    const { title, body, folder, tags } = this.note()!;
    this.draft.set({ title, body, folder, tags: tags.join(', ') });
    this.dirty.set(false);
  }
  async read(): Promise<void> {
    if (!(await this.flush())) return;
    this.draft.set(null);
    await this.refresh();
  }
  change(part: Partial<NoteDraft>): void {
    this.draft.update(draft => draft && { ...draft, ...part });
    this.dirty.set(true);
    clearTimeout(this.saveTimer);
    // já se sabe que está sem conexão? O editor mostra "por salvar", e o `resume` salva
    this.saveTimer = window.setTimeout(() => { if (!this.connection.lost()) void this.save(); }, SAVE_DELAY_MS);
  }
  /** false: o texto ainda não está no servidor (sem conexão ou cofre trancado) e não pode ser descartado. */
  async save(): Promise<boolean> {
    clearTimeout(this.saveTimer);
    const draft = this.draft(), open = this.note();
    if (!draft || !open) return true;
    try {
      const note = await this.api.update(open.id, { ...draft, title: draft.title.trim() || t('Sem título') });
      if (this.note()?.id === note.id) this.note.set(note);
      if (this.draft() === draft) this.dirty.set(false);
      this.list.update(list => list?.map(item => (item.id === note.id ? { ...item, title: note.title, excerpt: note.excerpt } : item)) ?? null);
    } catch (error) {
      const offline = error instanceof ConnectionError;
      if (!offline && !isVaultLocked(error)) { this.toast.error(error); return true; }
      this.toast.show({ text: offline ? 'Sem conexão: a nota é salva quando a internet voltar. Deixe o app aberto.' : 'O cofre trancou. Abra de novo com a senha do login para salvar a nota.', bad: true });
      return false;
    }
    return true;
  }
  /** Salva agora o que falta. O mesmo retorno de `save`. */
  async flush(): Promise<boolean> { return this.dirty() ? this.save() : true; }
  private forgetDraft(): void { clearTimeout(this.saveTimer); this.dirty.set(false); this.draft.set(null); }

  /* ---------- ligações ---------- */
  async setLinks(links: Pick<NoteLink, 'type' | 'id'>[]): Promise<boolean> {
    let saved = false;
    await this.attempt(async () => { this.note.set(await this.api.setLinks(this.note()!.id, links)); saved = true; await this.loadList(); });
    return saved;
  }
  async linkTargets(): Promise<NoteLink[]> {
    const open = this.note()!;
    return (await this.api.linkTargets()).filter(target => !(target.type === 'note' && target.id === open.id));
  }

  /* ---------- importar ---------- */
  async importBundle(bundle: NoteBundle): Promise<void> {
    this.toast.show('Importando…');
    await this.attempt(async () => {
      const result = await this.api.importBundle(bundle.name);
      this.folder.set(null);
      this.tag.set(null);
      this.note.set(result.note_ids[0] ? await this.api.get(result.note_ids[0]) : null);
      await this.imported(result);
    });
  }
  async importFiles(files: File[]): Promise<void> {
    const prefix = this.folder() ? `${this.folder()}/` : '';
    await this.attempt(async () => {
      const contents = await Promise.all(files.map(async file => ({ path: prefix + file.name, content: await file.text() })));
      await this.imported(await this.api.importFiles(contents));
    });
  }
  private async imported({ created, updated }: NoteImport): Promise<void> {
    this.toast.show(`${created} notas importadas${updated ? `, ${updated} atualizadas` : ''}`);
    await this.refresh();
  }
}
