import { find, storage } from './dom';
import { ICON } from './icons';
import { TEXT } from './texts';

type Theme = 'light' | 'dark';
/** Lida também no começo do companion.html, para a página não piscar na cor errada. */
const STORAGE_KEY = 'sigo.tema';
const systemLight = matchMedia('(prefers-color-scheme: light)');
const systemTheme = (): Theme => (systemLight.matches ? 'light' : 'dark');
const theme = (): Theme => (storage.get(STORAGE_KEY) || systemTheme()) as Theme;

function apply(): void {
  document.documentElement.dataset['theme'] = theme();
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]').forEach(meta => { meta.content = background; });
  document.querySelectorAll<HTMLElement>('.theme').forEach(draw);
}
/** O botão mostra para onde vai: sol no escuro, lua no claro. */
function draw(button: HTMLElement): void {
  const isDark = theme() === 'dark', label = isDark ? TEXT.lightTheme : TEXT.darkTheme;
  button.innerHTML = isDark ? ICON.sun : ICON.moon;
  button.title = label;
  button.setAttribute('aria-label', label);
}

/** Segue o claro ou escuro do aparelho até a pessoa tocar no botão. Voltou para o mesmo do aparelho, segue ele de novo. */
export function startTheme(): void { apply(); systemLight.addEventListener('change', apply); }
export const THEME_BUTTON = '<button class="ib theme" type="button"></button>';
export function wireThemeButton(root: HTMLElement): void {
  const button = find('.theme', root);
  button.onclick = () => { const next: Theme = theme() === 'dark' ? 'light' : 'dark'; storage.set(STORAGE_KEY, next === systemTheme() ? '' : next); apply(); };
  draw(button);
}
