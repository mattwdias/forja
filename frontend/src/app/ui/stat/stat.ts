import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';

/** Linha de estatística com ícone colorido; o número vai no conteúdo. Com `link`, abre outra tela. */
@Component({
  selector: 'sigo-stat',
  imports: [Icon, NgTemplateOutlet, RouterLink],
  template: `
    <ng-template #body>
      <span class="si"><sigo-icon [name]="icon()" [size]="19" /></span>
      <span class="sx"><b><ng-content /></b><span>{{ label() }}</span>@if (note()) { <small>{{ note() }}</small> }</span>
    </ng-template>
    @if (link()) {
      <a class="stat" [routerLink]="link()" [style.--c]="color()"><ng-container [ngTemplateOutlet]="body" /><sigo-icon name="chev" [size]="15" /></a>
    } @else {
      <div class="stat static" [style.--c]="color()"><ng-container [ngTemplateOutlet]="body" /></div>
    }`,
})
export class Stat {
  readonly icon = input.required<IconName>();
  readonly color = input.required<string>();
  readonly label = input.required<string>();
  readonly note = input('');
  readonly link = input('');
}
