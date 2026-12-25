import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { HomeChatService } from '../home-chat.service';

const FASTEST_MS = 12, SLOWEST_MS = 45, TOTAL_MS = 2600, FADE_MS = 400;

/** A resposta nova entra palavra por palavra, com um fade suave (nada se o sistema pede menos movimento). */
@Directive({ selector: '[sigoWordsIn]' })
export class WordsIn {
  readonly sigoWordsIn = input(false);

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, chat = inject(HomeChatService);
    afterNextRender(() => {
      if (this.sigoWordsIn() && !matchMedia('(prefers-reduced-motion: reduce)').matches) chat.animatingUntil = Date.now() + reveal(element) + FADE_MS;
    });
  }
}

/** Troca cada palavra por um <span> com o seu atraso e devolve a duração total. */
function reveal(root: HTMLElement): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue?.trim()) texts.push(walker.currentNode as Text);
  const words = texts.reduce((total, text) => total + text.data.split(/\s+/).filter(Boolean).length, 0);
  const step = Math.max(FASTEST_MS, Math.min(SLOWEST_MS, TOTAL_MS / Math.max(1, words)));
  let index = 0;
  for (const text of texts) {
    text.replaceWith(...text.data.split(/(\s+)/).filter(Boolean).map(part => {
      if (!part.trim()) return part;
      const word = document.createElement('span');
      word.className = 'w-in';
      word.style.animationDelay = `${Math.round(index++ * step)}ms`;
      word.textContent = part;
      return word;
    }));
  }
  return words * step;
}
