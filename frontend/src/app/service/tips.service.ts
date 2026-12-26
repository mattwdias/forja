import { Injectable, inject } from '@angular/core';
import { ProfileService } from './profile.service';
import { StateService } from './state.service';
import { ROUTE_ALIASES } from '../model/navigation';
import { tipsOf } from '../model/tips';
import { ModalService } from '../ui/modal/modal.service';
import { TipsList, TipsWalkthrough } from '../layout/tips-dialog/tips-dialog';

const OPEN_DELAY_MS = 350;

/** Dicas das telas: a lista toda pelo botão "?" e uma a uma na primeira visita. */
@Injectable({ providedIn: 'root' })
export class TipsService {
  private readonly modal = inject(ModalService);
  private readonly profile = inject(ProfileService);
  private readonly store = inject(StateService);
  private readonly shown = new Set<string>();
  /** o tour já explica cada tela: enquanto ele roda, as dicas não aparecem sozinhas */
  quiet = false;

  private of(screen: string): string[] { return tipsOf(screen, this.store.life().gamified); }
  has(screen: string): boolean { return this.of(screen).length > 0; }
  open(screen: string): void { this.modal.open(TipsList, { inputs: { tips: this.of(screen) } }); }

  showOnFirstVisit(screen: string): void {
    const seen = this.store.life().settings.tips_seen ?? {};
    // quem viu as dicas quando a tela tinha nome em português também já viu
    const oldName = Object.keys(ROUTE_ALIASES).find(alias => ROUTE_ALIASES[alias] === screen);
    if (this.quiet || !this.has(screen) || seen[screen] || (oldName && seen[oldName]) || this.shown.has(screen)) return;
    this.shown.add(screen);
    void this.profile.markTipsSeen(screen);
    setTimeout(() => { if (!this.modal.current()) this.modal.open(TipsWalkthrough, { inputs: { tips: this.of(screen) } }); }, OPEN_DELAY_MS);
  }
}
