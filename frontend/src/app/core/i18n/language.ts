export type Language = 'pt' | 'en';

const LANGUAGE_KEY = 'forja.lang';

function detect(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === 'pt' || saved === 'en') return saved;
  } catch { /* navegação privada: usa a língua do aparelho */ }
  return /^pt\b/i.test(navigator.language || 'pt') ? 'pt' : 'en';
}

/** Língua escolhida (Perfil ou login) ou, sem escolha, a do aparelho. Trocar de língua recarrega a página. */
export const LANGUAGE: Language = detect();
export const EN = LANGUAGE === 'en';
export const LOCALE = EN ? 'en-US' : 'pt-BR';

export function setLanguage(language: Language): void {
  try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* sem armazenamento, vale só a do aparelho */ }
  location.reload();
}
