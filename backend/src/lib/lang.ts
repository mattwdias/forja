// Língua da requisição atual: 'pt' (padrão) ou 'en'. O app manda o cabeçalho x-lang, o router abre o contexto,
// e qualquer parte do servidor (e-mail, IA, roteiro, dados de exemplo) lê com isEn() ou tr().
import { AsyncLocalStorage } from 'node:async_hooks';

export type Lang = 'pt' | 'en';
const current = new AsyncLocalStorage<Lang>();

export const langFromHeader = (header: string | undefined): Lang => (header ?? '').toLowerCase().startsWith('en') ? 'en' : 'pt';
export const runInLang = <T>(lang: Lang, work: () => T): T => current.run(lang, work);
export const isEn = (): boolean => current.getStore() === 'en';
/** O texto na língua de quem pediu: tr('Olá', 'Hello'). */
export const tr = <T>(pt: T, en: T): T => isEn() ? en : pt;
