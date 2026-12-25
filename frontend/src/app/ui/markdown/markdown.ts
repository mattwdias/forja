import { Component, computed, input, output } from '@angular/core';
import { markdownToHtml } from '../../core/markdown';

/** Texto da pessoa em Markdown, já formatado. Tocar num [[Título]] emite `wiki`. */
@Component({
  selector: 'sigo-markdown',
  template: '',
  host: { class: 'md', '[innerHTML]': 'html()', '(click)': 'open($event)' },
})
export class Markdown {
  readonly text = input.required<string>();
  readonly wiki = output<string>();
  protected readonly html = computed(() => markdownToHtml(this.text()));

  protected open(event: Event): void {
    const link = (event.target as Element).closest('a.wiki');
    if (!link) return;
    event.preventDefault();
    this.wiki.emit(link.getAttribute('title') ?? '');
  }
}
