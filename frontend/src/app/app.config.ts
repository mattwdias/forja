import { APP_BASE_HREF } from '@angular/common';
import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // o app pode estar na raiz ou em /prod/: os endereços das telas ficam depois do #, no caminho em que a página abriu
    { provide: APP_BASE_HREF, useValue: location.pathname },
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
  ],
};
