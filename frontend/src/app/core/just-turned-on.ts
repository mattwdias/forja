import { type Signal, linkedSignal } from '@angular/core';

/** true enquanto o valor acabou de ligar (de desligado para ligado): é a hora da animação. */
export function justTurnedOn(on: () => boolean): Signal<boolean> {
  return linkedSignal<boolean, boolean>({ source: on, computation: (now, before) => now && before?.source === false });
}
