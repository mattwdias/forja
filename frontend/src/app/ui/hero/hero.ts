import { Component } from '@angular/core';

/** Cartão de destaque da tela: anel à esquerda, título no meio e números à direita (compacto no celular). */
@Component({ selector: 'sigo-hero', host: { class: 'card hero' }, template: `<div class="hx"><ng-content /></div>` })
export class Hero {}
