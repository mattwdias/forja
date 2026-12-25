import { inject, Injectable, signal } from '@angular/core';
import type { VideoCategoryDto, VideoChannelDto, VideoDto } from '../../model/api.types';
import { ToastService } from '../../service/toast.service';
import { VideoService } from '../../service/video.service';

export const FAVORITES = 'fav';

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
  /** só o pedido mais novo vale */
  private listRequest = 0;

  async refresh(): Promise<void> {
    await this.attempt(async () => { await this.loadCategories(); await this.loadList(); });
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
  async removeChannel(channel: VideoChannelDto): Promise<void> { await this.attempt(async () => { await this.api.removeChannel(channel.id); await this.refresh(); }); }
  async removeCategory(category: VideoCategoryDto): Promise<void> { await this.attempt(async () => { await this.api.removeCategory(category.id); await this.refresh(); }); }
}
