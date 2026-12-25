import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mediaUrl } from '../../../core/base-path';
import { readImage } from '../../../core/images';
import type { LifeArea, VisionItemDto } from '../../../model/api.types';
import type { Option } from '../../../model/labels';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { type VisionInput, VisionService } from '../../../service/vision.service';
import { Field } from '../../../ui/field/field';
import { FilePick } from '../../../ui/file-pick/file-pick';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Segment } from '../../../ui/segment/segment';

const TEXT_LABEL: Record<VisionItemDto['kind'], string> = { image: 'O que esta imagem representa para mim?', quote: 'Frase', text: 'Texto' };
const IMAGE_SIDE = 1400, IMAGE_QUALITY = .82;

/** Criar, editar, mover ou apagar um item do quadro. */
@Component({ selector: 'sigo-vision-form', imports: [Field, FilePick, FormsModule, Icon, ModalHead, Segment], templateUrl: './vision-form.html' })
export class VisionForm implements OnInit {
  readonly item = input<VisionItemDto>();
  /** ano do quadro aberto */
  readonly board = input.required<number>();
  readonly saved = input.required<(year: number) => void>();
  protected readonly modal = inject(ModalService);
  private readonly vision = inject(VisionService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;

  protected readonly kinds: Option<VisionItemDto['kind']>[] = [['image', 'Imagem'], ['quote', 'Frase'], ['text', 'Texto']];
  protected readonly areas = computed(() => Object.entries(this.life().catalog.life_areas) as Option<LifeArea>[]);
  protected readonly goals = computed(() => this.life().goals.filter(goal => goal.status !== 'dropped'));
  protected readonly textLabel = computed(() => TEXT_LABEL[this.kind()]);

  protected readonly kind = signal<VisionItemDto['kind']>('image');
  protected readonly title = signal('');
  protected readonly text = signal('');
  protected readonly author = signal('');
  protected readonly area = signal<LifeArea>('personal');
  protected readonly goalId = signal('');
  protected readonly year = signal(0);
  protected readonly link = signal('');
  /** foto escolhida no aparelho, já reduzida */
  private readonly photo = signal('');
  protected readonly preview = computed(() => this.photo() || mediaUrl(this.item()?.image));

  ngOnInit(): void {
    const item = this.item();
    this.year.set(item?.year ?? this.board());
    if (!item) return;
    this.kind.set(item.kind);
    this.title.set(item.title);
    this.text.set(item.text);
    this.author.set(item.author);
    this.area.set(item.area);
    this.goalId.set(item.goal_id ?? '');
    if (item.image && !item.image.startsWith('/media/')) this.link.set(item.image);
  }

  protected async pick([file]: File[]): Promise<void> { this.photo.set(await readImage(file, IMAGE_SIDE, IMAGE_QUALITY)); }
  protected async save(): Promise<void> {
    const kind = this.kind(), text = this.text().trim(), link = this.link().trim(), year = this.year() || this.board();
    if (kind === 'image' && !this.preview() && !link) return this.toast.show('Envie uma imagem ou cole um link.');
    if (kind !== 'image' && !text) return this.toast.show('Escreva o texto.');
    const input: VisionInput = { kind, title: this.title().trim(), text, author: this.author().trim(), year, area: this.area(), goal_id: this.goalId() || undefined };
    if (kind === 'image' && this.photo()) input.image_data_url = this.photo();
    else if (kind === 'image' && link) input.image_url = link;
    if (await this.modal.closeAfter(this.vision.save(input, this.item()))) this.saved()(year);
  }
  protected remove(): void { void this.modal.closeAfter(this.vision.remove(this.item()!)); }
  /** Troca de lugar com o vizinho. */
  protected move(step: -1 | 1): void {
    const ids = this.life().visionOf(this.item()!.year).map(item => item.id), from = ids.indexOf(this.item()!.id), to = from + step;
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void this.modal.closeAfter(this.vision.reorder(ids));
  }
}
