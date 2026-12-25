import { Injectable, signal } from '@angular/core';

/** O mapa "Como o Sigo se conecta": aparece ao entrar na conta e pelo menu Mais. */
@Injectable({ providedIn: 'root' })
export class PreludeService {
  readonly visible = signal(false);
  show(): void { this.visible.set(true); }
  hide(): void { this.visible.set(false); }
}
