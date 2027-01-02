import { Component, ViewEncapsulation, inject } from '@angular/core';
import { Icon } from '../../ui/icon/icon';
import { MusicPlayerService } from './music-player.service';

/** A música de fundo: um botão no canto da tela, só de tocar e pausar. */
@Component({
  selector: 'sigo-music-player',
  imports: [Icon],
  templateUrl: './music-player.html',
  styleUrl: './music-player.scss',
  encapsulation: ViewEncapsulation.None,
  host: { id: 'music' },
})
export class MusicPlayer { protected readonly player = inject(MusicPlayerService); }
