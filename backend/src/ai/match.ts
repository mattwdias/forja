// Acha, numa lista, o que mais combina com o que a pessoa disse ("fiz a corrida" → hábito "Correr 30 min").
import { plain } from '../lib/util.ts';

const STOP = new Set([
  'que', 'para', 'pra', 'com', 'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas', 'meu', 'minha', 'meus', 'minhas', 'sobre', 'como', 'esta', 'esse', 'essa', 'isso',
  'qual', 'quais', 'tem', 'ter', 'por', 'mais', 'muito', 'the',
]);
const wordsOf = (text: string): string[] => plain(text).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !STOP.has(word));

/** O quanto o texto combina com a busca (0 = nada). */
function score(query: string, text: string): number {
  const words = wordsOf(query), target = plain(text), targetWords = target.split(/[^a-z0-9]+/);
  if (!words.length) return 0;
  let points = target.includes(plain(query)) ? 3 : 0;
  for (const word of words) {
    if (target.includes(word)) points += word.length > 4 ? 2 : 1;
    else if (word.length >= 5 && targetWords.some(other => other.startsWith(word.slice(0, Math.max(4, word.length - 3))))) points += 1; // corrida ~ correr
  }
  return points / words.length;
}
/** Os que combinam, do melhor para o pior. */
export const matches = <T>(query: string, items: T[], textOf: (item: T) => string): T[] =>
  items.map(item => ({ item, points: score(query, textOf(item)) })).filter(({ points }) => points > 0).sort((a, b) => b.points - a.points).map(({ item }) => item);
export const bestMatch = <T>(query: string, items: T[], textOf: (item: T) => string): T | undefined => matches(query, items, textOf)[0];

const BEFORE = 60, LENGTH = 220;
/** Um trecho do texto em volta da primeira palavra da busca. */
export function snippet(body: string, query: string): string {
  const text = body.replace(/[#>*_`\[\]]/g, '').replace(/\s+/g, ' ').trim(), searchable = plain(text);
  const found = wordsOf(query).map(word => searchable.indexOf(word)).filter(index => index >= 0), start = found.length ? Math.max(0, Math.min(...found) - BEFORE) : 0;
  return `${start ? '…' : ''}${text.slice(start, start + LENGTH).trim()}…`;
}
