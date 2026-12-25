/** "Sigo" no começo da frase: aceita "ei/ok/oi Sigo" e o que o Whisper costuma ouvir no lugar (cigo, sego, "see go"…).
 * Em inglês, o Moonshine quase sempre ouve "Seago" ou "Seagull", e gruda o "okay" ("Ksego"). */
const WAKE = new Set(['sigo', 'sigu', 'cigo', 'sego', 'segu', 'sigou', 'seego', 'seago', 'tigo', 'cico', 'seigo', 'seguu', 'isigu', 'shigou', 'siguco', 'seagull', 'seiko', 'ksego', 'oksego', 'eissigo']);
const FIRST_HALF = new Set(['see', 'si', 'ci', 'sea', 'c']);
const FILLERS = new Set(['ei', 'ey', 'hey', 'oi', 'ok', 'okay', 'ola', 'e', 'ai', 'fala', 'alo', 'o', 'a']);

const normalize = (word = '') => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** O que veio depois de "Sigo" (pode ser vazio), ou null se não chamaram. */
export function afterWakeWord(text: string): string | null {
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < Math.min(words.length, 3); i++) {
    const word = normalize(words[i]), split = FIRST_HALF.has(word) && normalize(words[i + 1]) === 'go';
    if (WAKE.has(word) || split) return words.slice(i + (split ? 2 : 1)).join(' ').replace(/^[\s,.:;!?-]+/, '').trim();
    if (!FILLERS.has(word)) return null;
  }
  return null;
}
