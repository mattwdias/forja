import { Component, input } from '@angular/core';

@Component({ selector: 'sigo-loading', template: `<div class="ld" role="status"><span class="spin"></span>{{ text() }}</div>` })
export class Loading { readonly text = input('Carregando…'); }
