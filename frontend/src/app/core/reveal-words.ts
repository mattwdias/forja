const FASTEST_MS = 12, SLOWEST_MS = 45, TOTAL_MS = 2600, FADE_MS = 400;

/** Troca cada palavra por um <span> com o seu atraso e devolve quanto dura até a última aparecer (0 se o sistema pede menos movimento). */
export function revealWords(root: HTMLElement): number {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue?.trim()) texts.push(walker.currentNode as Text);
  const words = texts.reduce((total, text) => total + text.data.split(/\s+/).filter(Boolean).length, 0);
  const step = Math.max(FASTEST_MS, Math.min(SLOWEST_MS, TOTAL_MS / Math.max(1, words)));
  let index = 0;
  for (const text of texts) {
    text.replaceWith(...text.data.split(/(\s+)/).filter(Boolean).map(part => {
      if (!part.trim()) return part;
      const word = document.createElement('span');
      word.className = 'w-in';
      word.style.animationDelay = `${Math.round(index++ * step)}ms`;
      word.textContent = part;
      return word;
    }));
  }
  return words * step + FADE_MS;
}
