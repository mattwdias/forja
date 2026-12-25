import { Component, inject, input, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { BlockCategory, RoutineBlockDto } from '../../../model/api.types';
import { BLOCK_CATEGORIES, WEEKDAY_OPTIONS } from '../../../model/labels';
import { RoutineService } from '../../../service/routine.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { MultiSegment, Segment } from '../../../ui/segment/segment';

/** Criar ou editar um bloco da semana. */
@Component({ selector: 'sigo-block-form', imports: [Field, FormsModule, Icon, ModalHead, MultiSegment, Segment], templateUrl: './block-form.html' })
export class BlockForm implements OnInit {
  readonly block = input<RoutineBlockDto>();
  protected readonly modal = inject(ModalService);
  private readonly routine = inject(RoutineService);
  private readonly toast = inject(ToastService);

  protected readonly categories = BLOCK_CATEGORIES;
  protected readonly weekdayOptions = WEEKDAY_OPTIONS;
  protected readonly name = signal('');
  protected readonly start = signal('08:00');
  protected readonly end = signal('09:00');
  protected readonly category = signal<BlockCategory>('work');
  protected readonly weekdays = signal([1, 2, 3, 4, 5]);

  ngOnInit(): void {
    const block = this.block();
    if (!block) return;
    this.name.set(block.name);
    this.start.set(block.start);
    this.end.set(block.end);
    this.category.set(block.category);
    this.weekdays.set(block.weekdays);
  }

  protected save(): void {
    const name = this.name().trim(), start = this.start(), end = this.end(), weekdays = this.weekdays();
    if (!name || !weekdays.length) return this.toast.show('Dê um nome e escolha pelo menos um dia.');
    if (end <= start) return this.toast.show('O fim precisa ser depois do começo.');
    void this.modal.closeAfter(this.routine.save({ name, start, end, category: this.category(), weekdays }, this.block()));
  }
  protected remove(): void { void this.modal.closeAfter(this.routine.remove(this.block()!)); }
}
