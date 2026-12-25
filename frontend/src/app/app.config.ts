import { APP_BASE_HREF } from '@angular/common';
import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { type NavigationError, provideRouter, withComponentInputBinding, withHashLocation, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';

/** Saiu uma versão nova com o app aberto: o arquivo da tela não existe mais no servidor, e recarregar pega a nova. */
function reloadOnNewVersion({ error, url }: NavigationError): void {
  const key = 'sigo.reloaded', failed = /dynamically imported module|Importing a module script failed/i.test(String(error));
  if (!failed || Date.now() - Number(sessionStorage.getItem(key)) < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  location.hash = url;
  location.reload();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // o app pode estar na raiz ou em /prod/: os endereços das telas ficam depois do #, no caminho em que a página abriu
    { provide: APP_BASE_HREF, useValue: location.pathname },
    provideRouter(routes, withHashLocation(), withComponentInputBinding(), withNavigationErrorHandler(reloadOnNewVersion)),
  ],
};
