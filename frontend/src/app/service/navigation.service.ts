import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

/** Qual tela está aberta e como abrir outra. */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly router = inject(Router);
  private readonly current = signal('');
  readonly screen = this.current.asReadonly();

  constructor() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) this.current.set(event.urlAfterRedirects.replace(/^\//, '').split('?')[0]);
    });
  }
  go(screen: string, { replace = false } = {}): Promise<boolean> { return this.router.navigateByUrl('/' + screen, { replaceUrl: replace }); }
}
