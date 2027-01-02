import { Component, DestroyRef, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { VideoCategoryDto, VideoChannelDto } from '../../../model/api.types';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { VideosStore } from '../videos-store.service';

/** Quanto o mouse anda antes de valer como arrasto, e a faixa da borda da janela que faz ela rolar. */
const START_PX = 5, EDGE_PX = 56, SCROLL_PX = 9;
interface Press { channel: VideoChannelDto; from: string; pointer: number; row: HTMLElement; scroller: HTMLElement | null; x: number; y: number; scrolled: number; end: number }

/** Os canais que a pessoa escolheu, por categoria. Um canal se arrasta de uma para outra: com o mouse, por qualquer parte da linha; com o dedo, pela alça. */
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

  protected readonly dragged = signal<VideoChannelDto | null>(null);
  /** id da categoria embaixo do canal arrastado */
  protected readonly target = signal<string | null>(null);
  /** quanto o canal arrastado desceu (só na vertical: a linha ocupa a largura toda) */
  protected readonly shift = signal(0);
  private pressed: Press | null = null;
  private point = { x: 0, y: 0 };
  private frame = 0;

  constructor() { inject(DestroyRef).onDestroy(() => this.cancel()); }

  protected press(event: PointerEvent, channel: VideoChannelDto, category: VideoCategoryDto): void {
    const touched = event.target as Element, onGrip = !!touched.closest('.vch-grip');
    if (this.pressed || event.button !== 0 || (!onGrip && (event.pointerType !== 'mouse' || touched.closest('button')))) return;
    const row = event.currentTarget as HTMLElement, scroller = row.closest<HTMLElement>('.modal');
    this.pressed = { channel, from: category.id, pointer: event.pointerId, row, scroller, x: event.clientX, y: event.clientY, scrolled: scroller?.scrollTop ?? 0, end: scroller ? scroller.scrollHeight - scroller.clientHeight : 0 };
    row.setPointerCapture(event.pointerId);
  }
  protected drag(event: PointerEvent): void {
    const { pressed } = this;
    if (!pressed || event.pointerId !== pressed.pointer) return;
    this.point = { x: event.clientX, y: event.clientY };
    if (!this.dragged()) {
      if (Math.hypot(this.point.x - pressed.x, this.point.y - pressed.y) < START_PX) return;
      this.dragged.set(pressed.channel);
      this.frame = requestAnimationFrame(() => this.follow());
    }
    this.place(pressed);
  }
  /** Perto da borda, a janela rola enquanto o canal está na mão. */
  private follow(): void {
    const { pressed } = this;
    if (!pressed) return;
    if (pressed.scroller) {
      const { top, bottom } = pressed.scroller.getBoundingClientRect(), before = pressed.scroller.scrollTop;
      const by = this.point.y < top + EDGE_PX ? -SCROLL_PX : this.point.y > bottom - EDGE_PX ? SCROLL_PX : 0;
      if (by) pressed.scroller.scrollTop = Math.min(before + by, pressed.end); // o canal na mão estica a janela: o fim é o de antes
      if (pressed.scroller.scrollTop !== before) this.place(pressed);
    }
    this.frame = requestAnimationFrame(() => this.follow());
  }
  private place({ y, scroller, scrolled }: Press): void {
    this.shift.set(this.point.y - y + (scroller?.scrollTop ?? 0) - scrolled);
    this.target.set(document.elementFromPoint(this.point.x, this.point.y)?.closest<HTMLElement>('[data-category]')?.dataset['category'] ?? null);
  }
  protected drop(): void {
    const { pressed } = this, category = this.dragged() && this.videos.categories()?.find(({ id }) => id === this.target());
    this.cancel();
    if (pressed && category && category.id !== pressed.from) void this.videos.moveChannel(pressed.channel, category);
  }
  protected cancel(): void {
    cancelAnimationFrame(this.frame);
    this.pressed = null;
    this.dragged.set(null);
    this.target.set(null);
  }
  /** Pelo teclado, na alça: as setas levam para a categoria de cima ou de baixo. */
  protected step(event: Event, channel: VideoChannelDto, category: VideoCategoryDto, by: 1 | -1): void {
    event.preventDefault();
    const categories = this.videos.categories() ?? [], next = categories[categories.findIndex(({ id }) => id === category.id) + by];
    if (next) void this.videos.moveChannel(channel, next);
  }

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
