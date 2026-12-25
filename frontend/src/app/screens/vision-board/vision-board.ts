import { Component, ViewEncapsulation, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { today } from '../../core/dates';
import type { VisionItemDto } from '../../model/api.types';
import { StateService } from '../../service/state.service';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { VisionCard } from './vision-card/vision-card';
import { VisionForm } from './vision-form/vision-form';

/** Rede ruim: depois disso o quadro aparece com as fotos que tiver. */
const PATIENCE_MS = 40_000;
/** Fotos que já apareceram: voltar à tela não mostra o carregando de novo. */
const seen = new Set<string>();

/** O quadro do ano. Ou aparece inteiro, ou mostra um carregando só, com a contagem das fotos. */
@Component({
  selector: 'sigo-vision-board',
  imports: [Empty, Icon, PageHead, VisionCard],
  templateUrl: './vision-board.html',
  styleUrl: './vision-board.scss',
  encapsulation: ViewEncapsulation.None,
})
export class VisionBoard {
  private readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  private readonly currentYear = +today().slice(0, 4);
  protected readonly skeleton = [186, 120, 156, 138, 174, 114];

  protected readonly year = signal(this.currentYear);
  protected readonly years = computed(() => [...new Set([this.currentYear, this.currentYear + 1, ...this.life().vision.map(item => item.year)])].sort());
  protected readonly items = computed(() => this.life().visionOf(this.year()));

  protected readonly images = computed(() => this.items().filter(item => item.kind === 'image' && item.image));
  private readonly settled = signal<ReadonlySet<string>>(new Set(seen));
  protected readonly pending = computed(() => this.images().filter(item => !this.settled().has(item.image!)));
  private readonly tired = signal(false);
  protected readonly loading = computed(() => this.pending().length > 0 && !this.tired());
  /** esperou e apareceu: entra com animação */
  protected readonly revealed = linkedSignal<boolean, boolean>({ source: this.loading, computation: (loading, previous) => !loading && !!previous?.source });

  constructor() {
    effect(cleanup => {
      this.year();
      this.tired.set(false);
      const timer = setTimeout(() => this.tired.set(true), PATIENCE_MS);
      cleanup(() => clearTimeout(timer));
    });
  }
  protected settle({ image }: VisionItemDto): void {
    seen.add(image!);
    this.settled.set(new Set(seen));
  }
  protected edit(item?: VisionItemDto): void {
    this.modal.open(VisionForm, { inputs: { item, board: this.year(), saved: year => this.year.set(year) }, sticky: true });
  }
}
