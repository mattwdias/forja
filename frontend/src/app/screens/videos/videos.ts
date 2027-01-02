import { Component, ViewEncapsulation, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { plural } from '../../core/format';
import type { VideoDto } from '../../model/api.types';
import { ConnectionService } from '../../service/connection.service';
import { StateService } from '../../service/state.service';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { LoadError } from '../../ui/load-error/load-error';
import { Loading } from '../../ui/loading/loading';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { SearchField } from '../../ui/search-field/search-field';
import { ChannelsDialog } from './channels-dialog/channels-dialog';
import { Courses } from './courses/courses';
import { Shorts } from './shorts/shorts';
import { VideoCard } from './video-card/video-card';
import { VideoDialog } from './video-dialog/video-dialog';
import { FAVORITES, VideosStore } from './videos-store.service';

/** Vídeos só dos canais que a pessoa escolheu, uma linha por canal, sem rolagem infinita. */
@Component({
  selector: 'sigo-videos',
  imports: [Courses, Empty, FormsModule, Icon, LoadError, Loading, PageHead, SearchField, Shorts, VideoCard],
  templateUrl: './videos.html',
  styleUrl: './videos.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Videos {
  protected readonly videos = inject(VideosStore);
  private readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  /** some na aba Cursos */
  private readonly searchField = viewChild(SearchField);
  /** some na aba Vídeos */
  private readonly coursesView = viewChild(Courses);
  protected readonly favorites = FAVORITES;
  protected readonly plural = plural;
  protected readonly shorts = computed(() => this.life().settings.shorts);
  protected readonly watchingShorts = signal(false);
  /** o link colado em Favoritos */
  protected readonly link = signal('');
  protected readonly adding = signal(false);
  /** a aba de cima: cursos de outras plataformas (abre nela), ou vídeos dos canais */
  protected readonly section = signal<'videos' | 'courses'>('courses');

  /** Uma linha por canal, na ordem do vídeo mais recente de cada um. */
  protected readonly shelves = computed(() => {
    const channels = new Map<string, VideoDto[]>();
    for (const video of this.videos.list() ?? []) channels.set(video.channel, [...channels.get(video.channel) ?? [], video]);
    return [...channels].map(([channel, videos]) => ({ channel, videos }));
  });
  protected readonly empty = computed(() => this.videos.query() ? { heading: 'Nada encontrado', text: 'Tente outra palavra.' }
    : this.videos.tab() === FAVORITES ? { heading: 'Nenhum favorito', text: 'Toque na estrela de um vídeo, ou cole um link acima, para guardar aqui.' }
    : { heading: 'Tudo visto por aqui', text: 'Você viu tudo desta categoria. Toque em Atualizar para buscar novos vídeos dos canais.' });

  constructor() {
    void this.videos.open();
    inject(ConnectionService).whenBack(() => void this.videos.open());
  }

  protected play(video: VideoDto): void { this.modal.open(VideoDialog, { inputs: { video }, wide: true }); }
  protected async addFavorite(): Promise<void> {
    const link = this.link().trim();
    if (!link || this.adding()) return;
    this.adding.set(true);
    if (await this.videos.addFavorite(link)) this.link.set('');
    this.adding.set(false);
  }
  protected addCourse(): void { this.coursesView()?.adding.update(open => !open); }
  protected manage(): void { this.modal.open(ChannelsDialog, { wide: true }); }
  /** "/" ou Ctrl/Cmd+K levam à busca. */
  protected onKey(event: KeyboardEvent): void {
    const shortcut = event.key === '/' || (event.key === 'k' && (event.metaKey || event.ctrlKey));
    if (!shortcut || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return;
    const field = this.searchField();
    if (!field) return;
    event.preventDefault();
    field.focus();
  }
}
