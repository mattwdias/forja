import type { ScreenGroup, Screen } from '../../model/navigation';

export interface SideLadder { groups: ScreenGroup[]; /** o que não coube e vai para o menu "…" */ rest: Screen[]; dense: boolean }

/** Medidas da barra lateral (px): altura de um botão, da divisória entre degraus e do que é fixo (…, avatar, margens). */
const NORMAL = { button: 52, separator: 13, fixed: 155 };
const DENSE = { button: 40, separator: 9, fixed: 111 };

/**
 * Monta a escada para a altura da janela: ícones normais; se não couber, compactos;
 * se nem assim, o fim da escada vai para o menu "…".
 */
export function fitLadder(groups: ScreenGroup[], windowHeight: number, hasChannelButton: boolean): SideLadder {
  const total = groups.reduce((count, group) => count + group.screens.length, 0);
  const capacity = ({ button, separator, fixed }: typeof NORMAL) => {
    let room = windowHeight - fixed - (hasChannelButton ? button : 0), count = 0;
    for (const [i, group] of groups.entries()) {
      if (i) room -= separator;
      for (const _ of group.screens) { if (room < button) return count; room -= button; count++; }
    }
    return count;
  };
  const dense = capacity(NORMAL) < total, rest: Screen[] = [], shown: ScreenGroup[] = [];
  let left = dense ? capacity(DENSE) : total;
  for (const { name, screens } of groups) {
    const fits = screens.slice(0, left);
    left -= fits.length;
    if (fits.length) shown.push({ name, screens: fits });
    rest.push(...screens.slice(fits.length));
  }
  return { groups: shown, rest, dense };
}
