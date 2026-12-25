import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { VideoCategoryDto } from '../../../model/api.types';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { VideosStore } from '../videos-store.service';

/** Os canais que a pessoa escolheu, por categoria. */
@Component({ selector: 'sigo-channels-dialog', imports: [FormsModule, Icon, ModalHead], templateUrl: './channels-dialog.html' })
export class ChannelsDialog {
  protected readonly videos = inject(VideosStore);
  private readonly modal = inject(ModalService);
  /** opção "+ Nova categoria…" da lista */
  protected readonly newCategory = '__new';
  protected readonly category = linkedSignal(() => this.videos.categories()?.[0]?.id ?? this.newCategory);
  protected readonly categoryName = signal('');
  protected readonly address = signal('');
  protected readonly name = signal('');

  protected async add(): Promise<void> {
    const id = this.category(), categoryName = this.categoryName().trim(), address = this.address().trim();
    if (!address || (id === this.newCategory && !categoryName)) return;
    if (!(await this.videos.addChannel(id === this.newCategory ? { name: categoryName } : { id }, address, this.name().trim()))) return;
    this.address.set('');
    this.name.set('');
    this.categoryName.set('');
  }
  protected async removeCategory(category: VideoCategoryDto): Promise<void> {
    if (await this.modal.confirm({ title: 'Apagar categoria?', text: 'Os canais e vídeos guardados dela também saem.', ok: 'Apagar' })) await this.videos.removeCategory(category);
  }
}
