import { Component, input, output } from '@angular/core';

/** Chave liga/desliga. Quem manda no valor é a tela: `toggled` avisa o que a pessoa pediu. */
@Component({
  selector: 'sigo-switch',
  template: `<button type="button" class="switch" [class.on]="on()" (click)="toggled.emit(!on())" role="switch" [attr.aria-checked]="on()" [attr.aria-label]="label()"></button>`,
})
export class Switch {
  readonly on = input.required<boolean>();
  readonly label = input<string>();
  readonly toggled = output<boolean>();
}
