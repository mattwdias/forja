import { Component, computed, inject } from '@angular/core';
import { MusicService } from '../../../service/music.service';
import { StateService } from '../../../service/state.service';
import { VideoService } from '../../../service/video.service';
import { Field } from '../../../ui/field/field';
import { Switch } from '../../../ui/switch/switch';

/** Orçamento de tempo dos Shorts e a música de fundo. */
@Component({ selector: 'sigo-media-card', imports: [Field, Switch], templateUrl: './media-card.html', host: { class: 'card' } })
export class MediaCard {
  protected readonly music = inject(MusicService);
  protected readonly videos = inject(VideoService);
  private readonly life = inject(StateService).life;
  protected readonly shorts = computed(() => this.life().settings.shorts);
}
