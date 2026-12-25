import { Component, computed, inject } from '@angular/core';
import { MusicList } from '../../../layout/music-player/music-list/music-list';
import { MusicPlayerService } from '../../../layout/music-player/music-player.service';
import { MusicService } from '../../../service/music.service';
import { StateService } from '../../../service/state.service';
import { VideoService } from '../../../service/video.service';
import { Field } from '../../../ui/field/field';
import { ModalService } from '../../../ui/modal/modal.service';
import { Switch } from '../../../ui/switch/switch';

/** Orçamento de tempo dos Shorts e a música de fundo. */
@Component({ selector: 'sigo-media-card', imports: [Field, Switch], templateUrl: './media-card.html', host: { class: 'card' } })
export class MediaCard {
  protected readonly music = inject(MusicService);
  protected readonly videos = inject(VideoService);
  private readonly player = inject(MusicPlayerService);
  private readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  protected readonly shorts = computed(() => this.life().settings.shorts);
  protected readonly playlist = computed(() => {
    const tracks = this.player.tracks();
    return tracks.length === 1 ? tracks[0].title || 'Sem título' : `${tracks.length} músicas, em sequência`;
  });
  protected editMusic(): void { this.modal.open(MusicList); }
  protected async toggleMusic(enabled: boolean): Promise<void> { if (await this.music.setEnabled(enabled) && !enabled) this.player.pause(); }
}
