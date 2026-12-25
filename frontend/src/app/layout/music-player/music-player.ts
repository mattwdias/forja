import { Component, ElementRef, ViewEncapsulation, effect, inject, viewChild } from '@angular/core';
import { MusicService } from '../../service/music.service';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { MusicList } from './music-list/music-list';
import { MusicPlayerService } from './music-player.service';

/** Player discreto no canto da tela: uma pílula com o nome da música que se abre nos controles. */
@Component({
  selector: 'sigo-music-player',
  imports: [Icon],
  templateUrl: './music-player.html',
  styleUrl: './music-player.scss',
  encapsulation: ViewEncapsulation.None,
  host: { id: 'music', '[class.off]': '!player.available()' },
})
export class MusicPlayer {
  protected readonly player = inject(MusicPlayerService);
  private readonly music = inject(MusicService);
  private readonly modal = inject(ModalService);
  private readonly slot = viewChild.required<ElementRef<HTMLElement>>('slot');

  constructor() { effect(() => { if (this.player.available()) this.player.attach(this.slot().nativeElement); }); }

  protected expand(): void { this.player.expanded.set(true); this.player.play(); }
  protected minimize(): void { this.player.pause(); this.player.expanded.set(false); }
  protected edit(): void { this.modal.open(MusicList); }
  protected preview(event: Event): void { this.player.setPlayerVolume(valueOf(event)); }
  protected saveVolume(event: Event): void { this.music.setVolume(valueOf(event)).catch(() => undefined); }
}

const valueOf = (event: Event) => Number((event.target as HTMLInputElement).value);
