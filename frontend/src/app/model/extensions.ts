import type { IconName } from '../ui/icon/icons';

/** Os outros apps do ecossistema. O endereço e se a pessoa adicionou vêm do servidor (backend/src/game/extensions.ts); aqui, só o que aparece antes de entrar. */
const APPS: Record<string, { name: string; icon: IconName }> = { companion: { name: 'Sigo Companion', icon: 'chat' }, teacher: { name: 'Teacher', icon: 'mic' } };

export const appName = (id: string): string | undefined => (Object.hasOwn(APPS, id) ? APPS[id].name : undefined);
export const extensionIcon = (id: string): IconName => APPS[id]?.icon ?? 'grid';
/** O app abre já entrando com a conta do Sigo, sem um segundo toque. */
export const openAddress = (url: string): string => `${url}#entrar`;
