import { booleanAttribute, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { pickedFiles } from '../../core/images';

/** `<label class="btn" sigoFile accept="…" (picked)="…">`: um botão que abre a escolha de arquivos. */
@Component({ selector: 'label[sigoFile]', template: `<ng-content /><input #field type="file" [accept]="accept()" [multiple]="multiple()" hidden (change)="pick($event)">` })
export class FilePick {
  readonly accept = input('');
  readonly multiple = input(false, { transform: booleanAttribute });
  /** só avisa quando há arquivo */
  readonly picked = output<File[]>();
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  open(): void { this.field().nativeElement.click(); }
  protected pick(event: Event): void { const files = pickedFiles(event); if (files.length) this.picked.emit(files); }
}
