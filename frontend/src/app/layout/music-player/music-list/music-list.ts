import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MusicService } from '../../../service/music.service';
import { ToastService } from '../../../service/toast.service';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Switch } from '../../../ui/switch/switch';
import { MusicPlayerService } from '../music-player.service';

/** Janela da lista de músicas: colar um link para acrescentar, tocar uma, tirar da lista. */
@Component({ selector: 'sigo-music-list', imports: [FormsModule, Icon, ModalHead, Switch], templateUrl: './music-list.html' })
export class MusicList {
  protected readonly player = inject(MusicPlayerService);
  protected readonly music = inject(MusicService);
  protected readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  protected readonly link = signal('');
  protected readonly adding = signal(false);

  protected async add(): Promise<void> {
    const link = this.link().trim();
    if (!link || this.adding()) return;
    this.adding.set(true);
    try {
      await this.music.add(link);
      this.link.set('');
      this.toast.show('Música adicionada');
    } catch (error) { this.toast.error(error); }
    this.adding.set(false);
  }

  protected isPlaying(index: number): boolean { return this.player.playing() && this.player.index() === index; }
  protected playOrPause(index: number): void {
    if (this.isPlaying(index)) return this.player.pause();
    this.player.expanded.set(true);
    this.player.playAt(index);
  }
  protected async remove(videoId: string): Promise<void> {
    try { await this.player.remove(videoId); } catch (error) { this.toast.error(error); }
  }
  protected async setEnabled(enabled: boolean): Promise<void> {
    if (!enabled) this.player.pause();
    await this.modal.closeAfter(this.music.setEnabled(enabled));
  }
}
