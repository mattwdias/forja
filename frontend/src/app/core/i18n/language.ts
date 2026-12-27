export type Language = 'pt' | 'en';

const LANGUAGE_KEY = 'forja.lang';
/** a pessoa acabou de escolher neste navegador, e a conta ainda não sabe */
const JUST_CHOSEN_KEY = 'forja.lang.nova';

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
/** false: este navegador não guarda nada */
function write(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return localStorage.getItem(key) === value; } catch { return false; }
}

function detect(): Language {
  const saved = read(LANGUAGE_KEY);
  if (saved === 'pt' || saved === 'en') return saved;
  return /^pt\b/i.test(navigator.language || 'pt') ? 'pt' : 'en';
}

/** Língua escolhida (Perfil ou login) ou, sem escolha, a do aparelho. Trocar de língua recarrega a página. */
export const LANGUAGE: Language = detect();
export const EN = LANGUAGE === 'en';
export const LOCALE = EN ? 'en-US' : 'pt-BR';

/** A pessoa escolheu: vale já neste navegador, e vai para a conta assim que ela estiver dentro (`languageStep`). */
export function setLanguage(language: Language): void {
  if (write(LANGUAGE_KEY, language)) write(JUST_CHOSEN_KEY, '1');
  location.reload();
}

/**
 * A língua fica na conta, para valer em todo navegador. O que fazer ao receber a da conta: `save`, guardar nela a daqui (acabou de
 * ser escolhida, ou a conta ainda não tem nenhuma); `switch`, passar para a da conta; null, já estão iguais.
 */
export function languageStep(account: Language | null): 'save' | 'switch' | null {
  if (read(JUST_CHOSEN_KEY) || (!account && read(LANGUAGE_KEY))) return account === LANGUAGE ? (languageSaved(), null) : 'save';
  return account && account !== LANGUAGE ? 'switch' : null;
}
export function languageSaved(): void { try { localStorage.removeItem(JUST_CHOSEN_KEY); } catch { /* nada guardado */ } }
/** Passa para a língua da conta. false: o navegador não guarda a escolha, e recarregar daria voltas para sempre. */
export function followAccount(language: Language): boolean {
  if (!write(LANGUAGE_KEY, language)) return false;
  location.reload();
  return true;
}
