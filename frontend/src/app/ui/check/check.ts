import { Component, input, output } from '@angular/core';
import { justTurnedOn } from '../../core/just-turned-on';
import { Icon } from '../icon/icon';

/** Caixa de marcar. Ao ser marcada, dá um pulinho e o traço se desenha. */
@Component({
  selector: 'sigo-check',
  imports: [Icon],
  template: `<button type="button" class="check" [class.on]="on()" [class.pop]="pop()" [disabled]="disabled()" (click)="pressed.emit($event)"
    [attr.aria-label]="(on() ? 'Desmarcar ' : 'Marcar ') + label()"><sigo-icon name="check" [size]="size()" [stroke]="3" /></button>`,
})
export class Check {
  readonly on = input.required<boolean>();
  readonly label = input('');
  readonly disabled = input(false);
  readonly size = input(17);
  readonly pressed = output<Event>();
  protected readonly pop = justTurnedOn(this.on);
}
