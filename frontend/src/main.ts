import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { translator } from './app/core/i18n/translator';

// o dicionário entra antes da primeira tela: em inglês nada aparece em português nem por um instante
translator.start().catch(() => undefined).then(() => bootstrapApplication(App, appConfig)).catch(error => console.error(error));

export * from './app/shared';
