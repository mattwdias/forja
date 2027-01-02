import { inject, Injectable, signal } from '@angular/core';
import type { VideoCategoryDto, VideoChannelDto, VideoDto } from '../../model/api.types';
import { ToastService } from '../../service/toast.service';
import { VideoService } from '../../service/video.service';

export const FAVORITES = 'fav';
/** Canal há mais tempo que isso sem busca é atualizado ao abrir a tela. */
const STALE_HOURS = 6;

/** Categoria aberta, busca e a lista de vídeos: fica guardado ao trocar de tela. */
@Injectable({ providedIn: 'root' })
export class VideosStore {
  private readonly api = inject(VideoService);
  private readonly toast = inject(ToastService);

  readonly categories = signal<VideoCategoryDto[] | null>(null);
  /** id da categoria, ou FAVORITES */
  readonly tab = signal('');
  readonly query = signal('');
  /** null enquanto carrega uma lista nova */
  readonly list = signal<VideoDto[] | null>(null);
  /** não deu para carregar, e não há lista para mostrar */
  readonly failed = signal(false);
  /** buscando vídeos novos por conta própria */
  readonly catchingUp = signal(false);
  /** a última busca automática que deu certo: um canal que sempre falha não faz buscar de novo a cada visita */
  private caughtUpAt = 0;
  /** só o pedido mais novo vale */
  private listRequest = 0;

  async refresh(): Promise<void> {
    await this.attempt(async () => { await this.loadCategories(); await this.loadList(); });
  }
  /** Ao abrir a tela: mostra o que já está guardado e, por trás, busca nos canais parados. Se falhar, fica como está. */
  async open(): Promise<void> {
    await this.refresh();
    const limit = Date.now() - STALE_HOURS * 3600e3;
    const isStale = this.categories()?.some(category => category.channels.some(channel => Date.parse(channel.last_fetched_at ?? '1970-01-01') < limit));
    if (!isStale || this.failed() || this.catchingUp() || this.caughtUpAt > limit) return;
    this.catchingUp.set(true);
    try {
      await this.api.refreshOldFeeds(STALE_HOURS);
      this.caughtUpAt = Date.now();
      await this.loadCategories();
      await this.loadList();
    } catch { /* tenta de novo na próxima visita */ } finally { this.catchingUp.set(false); }
  }
  private async loadCategories(): Promise<void> {
    const categories = await this.api.categories();
    this.categories.set(categories);
    if (this.tab() !== FAVORITES && !categories.some(category => category.id === this.tab())) this.tab.set(categories[0]?.id ?? '');
  }
  private async loadList(): Promise<void> {
    const request = ++this.listRequest, query = this.query(), tab = this.tab();
    const list = query ? await this.api.search(query) : tab === FAVORITES ? await this.api.favorites() : tab ? await this.api.feed(tab) : [];
    if (request === this.listRequest) this.list.set(list);
  }
  private async attempt(work: () => Promise<void>): Promise<void> {
    this.failed.set(false);
    try { await work(); } catch (error) { this.toast.error(error); this.failed.set(!this.list()); }
  }

  openTab(tab: string): Promise<void> { this.tab.set(tab); this.list.set(null); return this.attempt(() => this.loadList()); }
  search(query: string): Promise<void> { this.query.set(query); this.list.set(null); return this.attempt(() => this.loadList()); }

  /** Busca vídeos novos nos canais. */
  async update(): Promise<void> {
    this.toast.show('Buscando vídeos novos…');
    await this.attempt(async () => {
      const { ok, failed } = await this.api.refreshFeeds();
      this.toast.show({ text: failed ? `${ok} canais atualizados, ${failed} falharam (o YouTube pode estar bloqueando este servidor)` : `${ok} canais atualizados`, bad: !ok && failed > 0 });
      await this.refresh();
    });
  }
  async toggleFavorite({ youtube_id, favorite }: VideoDto): Promise<void> {
    await this.attempt(async () => {
      await this.api.setFavorite(youtube_id, !favorite);
      this.list.update(list => list?.map(video => (video.youtube_id === youtube_id ? { ...video, favorite: !favorite } : video)) ?? null);
      this.toast.show(favorite ? 'Tirado dos favoritos' : 'Nos favoritos');
      if (this.tab() === FAVORITES) await this.loadList();
    });
  }

  /** Guarda nos favoritos um vídeo de qualquer canal, pelo link. */
  async addFavorite(url: string): Promise<boolean> {
    let added = false;
    await this.attempt(async () => {
      await this.api.addFavorite(url);
      added = true;
      this.toast.show('Nos favoritos');
      await this.loadList();
    });
    return added;
  }

  /** Numa categoria que já existe, ou numa nova com o nome dado. */
  async addChannel(category: { id: string } | { name: string }, address: string, name: string): Promise<boolean> {
    let added = false;
    await this.attempt(async () => {
      const id = 'id' in category ? category.id : await this.api.addCategory(category.name);
      this.toast.show('Adicionando e buscando vídeos…');
      const channel = await this.api.addChannel(id, address, name);
      this.toast.show(channel.ok ? `${channel.name}: ${channel.fetched} vídeos` : 'Canal adicionado, mas o YouTube não respondeu agora. Tente Atualizar depois.');
      this.tab.set(id);
      added = true;
      await this.refresh();
    });
    return added;
  }
  /** Muda na hora na tela; se o servidor recusar, volta. Os vídeos vão junto. */
  async moveChannel(channel: VideoChannelDto, target: VideoCategoryDto): Promise<void> {
    const before = this.categories();
    this.categories.update(categories => categories?.map(category => {
      const others = category.channels.filter(({ id }) => id !== channel.id);
      return { ...category, channels: category.id === target.id ? [...others, channel].sort((a, b) => a.name.localeCompare(b.name)) : others };
    }) ?? null);
    await this.attempt(async () => {
      try { await this.api.moveChannel(channel.id, target.id); } catch (error) { this.categories.set(before); throw error; }
      this.toast.show({ text: 'Canal agora em', name: target.name });
      await this.refresh();
    });
  }
  async removeChannel(channel: VideoChannelDto): Promise<void> { await this.attempt(async () => { await this.api.removeChannel(channel.id); await this.refresh(); }); }
  async removeCategory(category: VideoCategoryDto): Promise<void> { await this.attempt(async () => { await this.api.removeCategory(category.id); await this.refresh(); }); }
}
