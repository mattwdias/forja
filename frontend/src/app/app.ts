import { Component, computed, effect, inject } from '@angular/core';
import { MusicPlayer } from './layout/music-player/music-player';
import { Prelude } from './layout/prelude/prelude';
import { PreludeService } from './layout/prelude/prelude.service';
import { Shell } from './layout/shell/shell';
import { Toasts } from './layout/toasts/toasts';
import { Tour } from './layout/tour/tour';
import { TourService } from './layout/tour/tour.service';
import { Auth } from './screens/auth/auth';
import { ConnectService } from './screens/auth/connect.service';
import { Onboarding } from './screens/onboarding/onboarding';
import { ApiService } from './service/api.service';
import { ConnectionService } from './service/connection.service';
import { InstallService } from './service/install.service';
import { NavigationService } from './service/navigation.service';
import { ReminderService } from './service/reminder.service';
import { StateService } from './service/state.service';
import { ThemeService } from './service/theme.service';
import { LoadError } from './ui/load-error/load-error';
import { Loading } from './ui/loading/loading';
import { ModalHost } from './ui/modal/modal-host';
import { ModalService } from './ui/modal/modal.service';
import { Ripple } from './ui/ripple';

const REFRESH_MS = 5 * 60 * 1000;

/** Raiz do app: escolhe entre entrar, primeiro acesso e as telas, e desenha o que fica por cima delas. */
@Component({
  selector: 'sigo-root',
  imports: [Auth, LoadError, Loading, ModalHost, MusicPlayer, Onboarding, Prelude, Shell, Toasts, Tour],
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);
  private readonly connect = inject(ConnectService);
  private readonly modal = inject(ModalService);
  protected readonly connection = inject(ConnectionService);
  protected readonly store = inject(StateService);
  protected readonly prelude = inject(PreludeService);
  protected readonly theme = inject(ThemeService);
  protected readonly tour = inject(TourService);

  protected readonly page = computed(() => {
    const state = this.store.state();
    if (!this.api.token() || this.connect.request()) return 'auth'; // outro app pediu a conta: entra (se precisar) e volta para ele
    if (!state) return 'loading';
    return state.settings.onboarded ? 'shell' : 'onboarding';
  });

  constructor() {
    const navigation = inject(NavigationService);
    inject(InstallService).start();
    inject(ReminderService).start();
    inject(Ripple).start();
    effect(() => this.theme.applyAccent());
    // trocar de tela fecha a janela aberta
    effect(() => { navigation.screen(); this.modal.close(); });
    // sessão que venceu: o token some e o retrato dos dados também
    effect(() => { if (!this.api.token()) this.store.clear(); });
    if (this.api.token()) this.load();
    this.connection.whenBack(() => {
      if (!navigation.screen()) location.reload(); // abriu sem internet, e nem o arquivo da primeira tela veio
      else if (this.store.state()) this.refreshInBackground();
      else if (this.api.token()) this.load();
    });
    setInterval(() => this.refreshInBackground(), REFRESH_MS);
  }

  protected load(): void { this.store.refresh().catch(() => undefined); }
  private refreshInBackground(): void {
    if (this.store.state() && !this.modal.current() && document.visibilityState === 'visible') this.store.refresh().catch(() => undefined);
  }
}
