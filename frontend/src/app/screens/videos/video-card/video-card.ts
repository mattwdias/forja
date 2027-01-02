import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { timeAgo } from '../../../core/format';
import type { VideoDto } from '../../../model/api.types';
import { Icon } from '../../../ui/icon/icon';

/** Capa, título e estrela de um vídeo. Na linha do canal (`shelf`) o nome dele não se repete. */
@Component({
  selector: 'sigo-video-card',
  imports: [Icon],
  host: { class: 'vid' },
  template: `
    <button class="thumb" translate="no" (click)="opened.emit()" [attr.aria-label]="video().title"><img [src]="video().thumbnail" alt="" loading="lazy"><span class="play"><sigo-icon name="play" [size]="22" /></span></button>
    <div class="row vid-info">
      <div class="fill"><div class="lbl small vt2" translate="no">{{ video().title }}</div><div class="tiny muted mt8">{{ detail() }}</div></div>
      <button class="iconbtn vid-star" [class.on]="video().favorite" (click)="starred.emit()" [attr.aria-pressed]="video().favorite" aria-label="Favoritar"><sigo-icon name="star" [size]="17" /></button>
    </div>`,
})
export class VideoCard {
  readonly video = input.required<VideoDto>();
  readonly shelf = input(false, { transform: booleanAttribute });
  readonly opened = output<void>();
  readonly starred = output<void>();
  protected readonly detail = computed(() => {
    const { channel, channel_id, published_at, watched } = this.video();
    return [this.shelf() ? '' : channel, channel_id ? timeAgo(published_at) : '', watched ? 'visto' : ''].filter(Boolean).join(' · '); // guardado pelo link: não se sabe quando saiu
  });
}
