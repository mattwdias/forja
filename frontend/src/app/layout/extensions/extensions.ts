import { Component, inject } from '@angular/core';
import { extensionIcon, openAddress } from '../../model/extensions';
import { ExtensionService } from '../../service/extension.service';
import { Icon } from '../../ui/icon/icon';
import { ModalHead } from '../../ui/modal/modal-parts';

/** Janela "Extensões", do menu "…": põe e tira do menu os outros apps do ecossistema. */
@Component({
  selector: 'sigo-extensions',
  imports: [Icon, ModalHead],
  template: `
    <sigo-modal-head heading="Extensões" sub="Apps à parte, com a mesma conta do Sigo. Os adicionados ficam no menu." />
    @for (extension of extensions.all(); track extension.id) {
      <div class="item">
        <span [class]="extension.added ? 'acc' : 'muted'"><sigo-icon [name]="iconOf(extension.id)" [size]="18" /></span>
        <div class="fill"><div class="lbl">{{ extension.name }}</div><div class="tiny muted">{{ extension.description }}</div></div>
        @if (extension.added) {
          <a class="btn sm" [href]="open(extension.url)" target="_blank" rel="noopener">Abrir</a>
          <button class="iconbtn" (click)="extensions.set(extension, false)" [attr.aria-label]="'Tirar ' + extension.name + ' do menu'" title="Tirar do menu"><sigo-icon name="trash" [size]="16" /></button>
        } @else { <button class="btn sm pri" (click)="extensions.set(extension, true)"><sigo-icon name="plus" [size]="14" /> Adicionar</button> }
      </div>
    }`,
})
export class Extensions {
  protected readonly extensions = inject(ExtensionService);
  protected readonly iconOf = extensionIcon;
  protected readonly open = openAddress;
}
