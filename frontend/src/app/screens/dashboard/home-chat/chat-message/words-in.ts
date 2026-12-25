import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { revealWords } from '../../../../core/reveal-words';
import { HomeChatService } from '../home-chat.service';

/** A resposta nova entra palavra por palavra, com um fade suave. */
@Directive({ selector: '[sigoWordsIn]' })
export class WordsIn {
  readonly sigoWordsIn = input(false);

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, chat = inject(HomeChatService);
    afterNextRender(() => { if (this.sigoWordsIn()) chat.animatingUntil = Date.now() + revealWords(element); });
  }
}
