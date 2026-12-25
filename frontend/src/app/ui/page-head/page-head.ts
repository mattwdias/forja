import { Component, inject, input } from '@angular/core';
import { TipsService } from '../../service/tips.service';

/** Topo da tela: linha pequena, título, botão de dicas e, à direita, os botões da tela (conteúdo). */
@Component({
  selector: 'sigo-page-head',
  host: { class: 'phead' },
  template: `
    <div>
      <div class="eyebrow">{{ eyebrow() }}</div>
      <h1 class="ptitle">{{ heading() }}
        @if (tips()) { <button class="helpbtn" (click)="tipsService.open(tips())" aria-label="Dicas desta tela">?</button> }
      </h1>
    </div>
    <div class="row"><ng-content /></div>`,
})
export class PageHead {
  readonly eyebrow = input.required<string>();
  readonly heading = input.required<string>();
  /** tela das dicas; vazio esconde o botão */
  readonly tips = input('');
  protected readonly tipsService = inject(TipsService);
}
