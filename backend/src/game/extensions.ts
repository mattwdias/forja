// Extensões: os outros apps do ecossistema. Cada um é um sistema à parte (repositório, publicação e endereço próprios), funciona sozinho
// e entra com a conta do Sigo (modules/auth/app-login.service.ts). Quem quiser adiciona ao Sigo, e ele aparece no menu.
import type { ExtensionDto } from '../../../shared/api.types.ts';
import { config } from '../config.ts';
import type { User } from './user.ts';

export type AppId = 'companion' | 'teacher';
interface App {
  id: AppId; name: string; description: string;
  /** chama a API do Sigo com um token só dele, que alcança apenas as rotas marcadas com `apps` (http/router.ts). Sem isso, recebe só nome e e-mail. */
  usesApi: boolean;
  /** já vem adicionada: estava no menu de todo mundo antes de existirem extensões */
  isDefault?: true;
}
const APPS: App[] = [
  { id: 'companion', name: 'Sigo Companion', description: 'Sigo com você em qualquer lugar', usesApi: true, isDefault: true },
  { id: 'teacher', name: 'Teacher', description: 'Inglês por voz, do zero ao avançado', usesApi: false },
];
/** Um app sem endereço configurado não existe neste servidor. */
export const addressOf = (id: AppId): string => config.apps[id];
export const findApp = (id: string): App | undefined => APPS.find(app => app.id === id && addressOf(app.id));
/** De onde os outros apps chamam a API: o navegador só deixa se o servidor disser que pode (CORS, em http/app.ts). */
export const appOrigins = new Set(APPS.filter(app => app.usesApi && addressOf(app.id)).map(app => new URL(addressOf(app.id)).origin));

export const extensionsOf = ({ settings }: User): ExtensionDto[] => APPS.filter(app => addressOf(app.id)).map(({ id, name, description, isDefault }) =>
  ({ id, name, description, url: addressOf(id), added: settings.extensions[id] ?? !!isDefault }));
