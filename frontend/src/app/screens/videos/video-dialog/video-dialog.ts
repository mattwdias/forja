import { Component, computed, DestroyRef, inject, input, type OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { MusicPlayerService } from '../../../layout/music-player/music-player.service';
import type { VideoDto } from '../../../model/api.types';
import { VideoService } from '../../../service/video.service';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { VideosStore } from '../videos-store.service';

/** Toca o vídeo na janela e o marca como visto. A música de fundo espera ele fechar. */
@Component({
  selector: 'sigo-video-dialog',
  imports: [ModalHead],
  template: `
    <sigo-modal-head class="vid-head" [heading]="video().title" [sub]="video().channel" translate="no" />
    <div class="vid-frame"><iframe [src]="address()" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
    <div class="row mt12 between"><a class="btn sm" [href]="'https://www.youtube.com/watch?v=' + id()" target="_blank" rel="noopener">Abrir no YouTube</a><button class="btn sm" (click)="unwatch()">Não vi ainda</button></div>`,
})
export class VideoDialog implements OnInit {
  readonly video = input.required<VideoDto>();
  private readonly videos = inject(VideoService);
  private readonly store = inject(VideosStore);
  private readonly modal = inject(ModalService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly resumeMusic = inject(MusicPlayerService).suspend();
  protected readonly id = computed(() => encodeURIComponent(this.video().youtube_id));
  protected readonly address = computed(() => this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${this.id()}?autoplay=1&rel=0`));
  private marking: Promise<unknown> = Promise.resolve();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.resumeMusic();
      void this.marking.then(() => this.store.refresh()); // o vídeo visto sai da lista
    });
  }
  ngOnInit(): void { this.mark(true); }

  private mark(watched: boolean): void {
    this.marking = this.marking.then(() => this.videos.setWatched(this.video().youtube_id, watched)).catch(() => undefined);
  }
  protected unwatch(): void { this.mark(false); this.modal.close(); }
}
