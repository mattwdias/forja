// Resposta em Markdown → texto que se fala: sem símbolos, com datas, horas e dinheiro por extenso, dividido em frases.
import type { Lang } from '../lib/lang.ts';

type Rule = [pattern: RegExp, replacement: string | ((...match: string[]) => string)];
const apply = (text: string, rules: Rule[]): string => rules.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement as string), text);
const thisYear = (): number => new Date().getFullYear();

const MARKDOWN: Rule[] = [
  [/```[\s\S]*?```/g, ' '], [/!\[[^\]]*\]\([^)]*\)/g, ' '], [/\[([^\]]+)\]\([^)]*\)/g, '$1'], [/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, title, alias) => alias || title],
];
const SYMBOLS: Rule[] = [
  [/[*_`~]+/g, ''], [/^\s{0,3}#{1,6}\s+/gm, ''], [/^\s*>\s?/gm, ''], [/^\s*(?:[-•*+]|\d+[.)])\s+(\[[ xX]\]\s*)?/gm, ''],
  [/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ''], [/\s*[·|]\s*/g, ', '],
];
const PUNCTUATION: Rule[] = [
  [/[–—]/g, ', '], [/[<>{}[\]^=\\/#@&]+/g, ' '], [/\n+/g, '. '], [/([.!?…:;,])(\s*[.,]+)+/g, '$1'], [/\s+/g, ' '],
];

/* ---------- português ---------- */
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SHORT_FORMS: Record<string, string> = {
  vc: 'você', vcs: 'vocês', pq: 'porque', tb: 'também', tbm: 'também', obs: 'observação', qtd: 'quantidade', xp: 'xis pê', hj: 'hoje', msg: 'mensagem',
  min: 'minutos', seg: 'segundos', km: 'quilômetros', kg: 'quilos',
};
const clock: Rule[1] = (_, hour, minute) => `${Number(hour) === 1 ? 'uma hora' : `${Number(hour)} horas`}${Number(minute) ? ` e ${Number(minute)}` : ''}`;
function shortDate(written: string, day: string, month: string, year?: string): string {
  const name = MONTHS[Number(month) - 1];
  if (!name || !(Number(day) >= 1 && Number(day) <= 31)) return written;
  const isThisYear = !year || [thisYear(), thisYear() % 100].includes(Number(year));
  return `${Number(day)} de ${name}${isThisYear ? '' : ` de ${year.length === 2 ? '20' + year : year}`}`;
}
/** 1350,90 → "1350 reais e 90 centavos" */
function money(whole: string, cents: string | undefined, [one, many]: [string, string], [cent, manyCents]: [string, string], and: string): string {
  const amount = Number(whole), rest = Number((cents ?? '').padEnd(2, '0'));
  return `${amount} ${amount === 1 ? one : many}${rest ? ` ${and} ${rest} ${rest === 1 ? cent : manyCents}` : ''}`;
}
const PORTUGUESE: Rule[] = [
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year, month, day) => `${Number(day)} de ${MONTHS[Number(month) - 1] ?? month}${Number(year) === thisYear() ? '' : ` de ${year}`}`],
  [/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, shortDate as Rule[1]],
  [/\b([01]?\d|2[0-3])h([0-5]\d)?\b/g, clock], [/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, clock], [/(\d)\s*[–—-]\s*(\d)/g, '$1 a $2'],
  [/R\$\s*([\d.]+)(?:,(\d{1,2}))?/g, (_, whole, cents) => money(whole!.replace(/\./g, ''), cents, ['real', 'reais'], ['centavo', 'centavos'], 'e')],
  [/(\d)\.(?=\d{3}\b)/g, '$1'], [/(\d),(\d)/g, '$1 vírgula $2'],
  [/(\d)\s*%/g, '$1 por cento'], [/\+\s*(\d)/g, 'mais $1'], [/(\d)\s*[x×]\s*(\d)/g, '$1 vezes $2'], [/\b([A-Za-zÀ-ú]+)\b/g, word => SHORT_FORMS[word!.toLowerCase()] ?? word!],
];

/* ---------- inglês ---------- */
// O eSpeak já lê números, horas e datas: só o que ele leria mal.
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ENGLISH: Rule[] = [
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year, month, day) => `${MONTHS_EN[Number(month) - 1] ?? month} ${Number(day)}${Number(year) === thisYear() ? '' : `, ${year}`}`],
  [/\$\s*([\d,]+)(?:\.(\d{1,2}))?/g, (_, whole, cents) => money(whole!.replace(/,/g, ''), cents, ['dollar', 'dollars'], ['cent', 'cents'], 'and')],
  [/(\d)\s*%/g, '$1 percent'], [/\+\s*(\d)/g, 'plus $1'], [/(\d)\s*[x×]\s*(\d)/g, '$1 by $2'], [/\bXP\b/g, 'X P'], [/(\d)\s*[–—-]\s*(\d)/g, '$1 to $2'],
];

export function speakable(markdown: string, lang: Lang): string {
  const link: Rule = [/https?:\/\/\S+/g, lang === 'en' ? 'the link' : 'o link'];
  return apply(markdown, [...MARKDOWN, link, ...SYMBOLS, ...(lang === 'en' ? ENGLISH : PORTUGUESE), ...PUNCTUATION]).trim();
}

/* ---------- frases ---------- */
const MAX_SENTENCE = 220, TOO_SHORT = 18;
/** A voz começa a falar a primeira frase enquanto as outras são geradas. */
export function sentencesOf(text: string): string[] {
  const sentences: string[] = [];
  for (const sentence of text.split(/(?<=[.!?…])\s+/).flatMap(splitLong)) {
    const last = sentences.at(-1);
    // junta as muito curtas ("Feito." "Pronto.") com a próxima: menos cortes na fala
    if (last && last.length < TOO_SHORT && last.length + sentence.length < MAX_SENTENCE) sentences[sentences.length - 1] = `${last} ${sentence}`;
    else sentences.push(sentence);
  }
  return sentences;
}
/** Frase longa: corta na vírgula mais próxima do limite. */
function splitLong(text: string): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > MAX_SENTENCE) {
    const comma = Math.max(rest.lastIndexOf(', ', MAX_SENTENCE), rest.lastIndexOf('; ', MAX_SENTENCE));
    const cut = comma >= MAX_SENTENCE / 3 ? comma : rest.lastIndexOf(' ', MAX_SENTENCE), end = cut > 0 ? cut : MAX_SENTENCE;
    parts.push(rest.slice(0, end + 1).trim());
    rest = rest.slice(end + 1).trim();
  }
  return rest ? [...parts, rest] : parts;
}
