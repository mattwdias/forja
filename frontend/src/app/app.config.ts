import { type ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { type NavigationError, provideRouter, withComponentInputBinding, withHashLocation, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { ConnectionService } from './service/connection.service';
import { ToastService } from './service/toast.service';

/**
 * O arquivo de uma tela não veio. Com o servidor no ar, saiu uma versão nova com o app aberto: o arquivo antigo não existe mais,
 * e recarregar pega a nova. Sem conexão, recarregar só pioraria: a pessoa fica na tela em que estava.
 */
async function recoverFailedScreen({ error, url }: NavigationError): Promise<void> {
  const connection = inject(ConnectionService), toast = inject(ToastService);
  const key = 'sigo.reloaded', failed = /dynamically imported module|Importing a module script failed/i.test(String(error));
  if (!failed) return;
  if (!(await connection.check())) return toast.show({ text: 'Esta tela ainda não foi baixada neste aparelho. Abra de novo quando a conexão voltar.', bad: true });
  if (Date.now() - Number(sessionStorage.getItem(key)) < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  location.hash = url;
  location.reload();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // o app pode estar na raiz ou em /prod/, então os endereços das telas ficam depois do #
    provideRouter(routes, withHashLocation(), withComponentInputBinding(), withNavigationErrorHandler(recoverFailedScreen)),
  ],
};
