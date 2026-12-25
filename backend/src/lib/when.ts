// Entende datas e horas faladas em português ("amanhã às 10h", "sexta de manhã", "daqui a 20 minutos") e em inglês
// ("tomorrow at 10am", "friday morning", "in 20 minutes"), nas duas línguas ao mesmo tempo. Só a ordem de 12/05 depende da língua do app.
import type { Day } from '../../../shared/api.types.ts';
import { addDays, dayKey, HOUR, MINUTE, nowHM, pad, weekday } from './dates.ts';
import { isEn } from './lang.ts';

const WEEKDAYS: Record<string, number> = {
  domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const NUMBERS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, meia: 0.5,
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40,
};
const toNumber = (word: string): number => NUMBERS[word] ?? Number(word.replace(',', '.'));

export interface When {
  /** epoch em ms, ou null se não havia data */
  due_at: number | null;
  day: Day | null;
  time: string | null;
  /** o texto sem o trecho da data */
  text: string;
}
/** parseWhen('ligar pro dentista amanhã às 10h', 'America/Sao_Paulo') → { due_at, day, time: '10:00', text: 'ligar pro dentista' } */
export function parseWhen(input: string, timezone: string, now = Date.now()): When {
  const phrase = new Phrase(input), today = dayKey(timezone, new Date(now));
  const found = findDelay(phrase, today);
  if (found.delay === null) {
    if (!found.day) Object.assign(found, findDay(phrase, today));
    found.time = findTime(phrase, found.tonight);
  }
  let due: number | null = null;
  if (found.delay !== null) due = now + found.delay;
  else if (found.day || found.time) {
    const time = found.time ?? '09:00';
    due = toEpoch(timezone, found.day ?? today, time);
    if (!found.day && due <= now) due = toEpoch(timezone, addDays(today, 1), time); // "às 8h" que já passou = amanhã
  }
  const date = due === null ? null : new Date(due);
  return { due_at: due, day: date && dayKey(timezone, date), time: date && nowHM(timezone, date), text: phrase.rest() };
}

/** O texto que a pessoa disse, e os trechos já reconhecidos como data. */
class Phrase {
  private readonly original: string;
  /** Sem acento e minúsculo, do mesmo tamanho do original: as posições valem nos dois. */
  private readonly plain: string;
  private readonly cuts: [start: number, end: number][] = [];

  constructor(input: string) {
    this.original = input.normalize('NFC');
    this.plain = this.original.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  /** Os grupos do primeiro trecho que bate, que sai do texto. */
  take(pattern: RegExp): RegExpExecArray | null {
    const match = pattern.exec(this.plain);
    if (match) this.cuts.push([match.index, match.index + match[0].length]);
    return match;
  }
  rest(): string {
    const text = this.cuts.sort(([a], [b]) => b - a).reduce((left, [start, end]) => `${left.slice(0, start)} ${left.slice(end)}`, this.original);
    return text.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim();
  }
}

/* ---------- daqui a quanto tempo ---------- */
interface Found { delay: number | null; day: Day | null; time: string | null; tonight: boolean }

const DELAYS = [
  /\b(?:daqui a|daqui|em|dentro de)\s+(\d+(?:[.,]\d+)?|um|uma|dois|duas|tres|quatro|cinco|dez|quinze|vinte|trinta|quarenta|meia)\s*(minutos?|min|horas?|h|dias?)\b(?:(?<=h|hora|horas)\s+e\s+(meia|\d{1,2})\b(?:\s*min(?:utos?)?\b)?)?/,
  /\b(?:in|within)\s+(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty)\s*(minutes?|mins?|hours?|hrs?|h|days?)\b/,
];
const HALF_AN_HOUR = /\bin\s+(?:a\s+)?half\s+(?:an\s+)?hour\b/;

function findDelay(phrase: Phrase, today: Day): Found {
  const nothing: Found = { delay: null, day: null, time: null, tonight: false };
  for (const pattern of DELAYS) {
    const [, amount, unit, extra] = phrase.take(pattern) ?? []; // "uma hora e meia", "2 horas e 15 minutos"
    if (!amount || !unit) continue;
    const count = toNumber(amount);
    return unit.startsWith('d') ? { ...nothing, day: addDays(today, Math.round(count)) } : { ...nothing, delay: count * (unit.startsWith('h') ? HOUR : MINUTE) + (extra === 'meia' ? 30 : Number(extra ?? 0)) * MINUTE };
  }
  return phrase.take(HALF_AN_HOUR) ? { ...nothing, delay: 30 * MINUTE } : nothing;
}

/* ---------- que dia ---------- */
type DayRule = [pattern: RegExp, day: (match: RegExpExecArray, today: Day) => Day];

const date = (year: number, month: number, day: number): Day => `${year}-${pad(month)}-${pad(day)}`;
const yearOf = (today: Day): number => Number(today.slice(0, 4));
/** Sem o ano, a próxima vez que a data acontece. */
function dateIn(today: Day, month: number, day: number, year?: string): Day {
  if (year) return date(Number(year) < 100 ? 2000 + Number(year) : Number(year), month, day);
  const thisYear = date(yearOf(today), month, day);
  return thisYear < today ? date(yearOf(today) + 1, month, day) : thisYear;
}
/** "dia 15": deste mês ou, se já passou, do que vem. */
function dayOfMonth(today: Day, day: number): Day {
  const year = yearOf(today), month = Number(today.slice(5, 7)), thisMonth = date(year, month, day);
  if (thisMonth >= today) return thisMonth;
  return month === 12 ? date(year + 1, 1, day) : date(year, month + 1, day);
}
/** A próxima sexta: hoje não conta. */
function nextWeekday(today: Day, name: string): Day {
  const ahead = (WEEKDAYS[name]! - weekday(today) + 7) % 7;
  return addDays(today, ahead || 7);
}

const EN_DAYS: DayRule[] = [
  [/\b(?:the )?day after tomorrow\b/, (_, today) => addDays(today, 2)],
  [/\btomorrow\b/, (_, today) => addDays(today, 1)],
  [/\btoday\b/, (_, today) => today],
  [/\btonight\b/, (_, today) => today],
  [/\b(?:on |this |next |this coming )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/, ([, name], today) => nextWeekday(today, name!)],
  [/\b(?:on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/, ([, month, day], today) => dateIn(today, MONTHS[month!]!, Number(day))],
];
/** 12/25: mês primeiro, só para quem usa o app em inglês. */
const US_DATE: DayRule = [/\b(?:on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, ([, month, day, year], today) => dateIn(today, Number(month), Number(day), year)];
const EN_DAY_OF_MONTH: DayRule = [/\bon the (\d{1,2})(?:st|nd|rd|th)\b/, ([, day], today) => dayOfMonth(today, Number(day))];
const PT_DAYS: DayRule[] = [
  [/\bdepois de amanha\b/, (_, today) => addDays(today, 2)],
  [/\bamanha\b/, (_, today) => addDays(today, 1)],
  [/\bhoje\b/, (_, today) => today],
  [/\b(?:na |no |nesta |neste |proxima |proximo |esta |este )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?(?: que vem)?\b/, ([, name], today) => nextWeekday(today, name!)],
  [/\b(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, ([, day, month, year], today) => dateIn(today, Number(month), Number(day), year)],
  [/\bdia (\d{1,2})(?: de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?\b/,
    ([, day, month], today) => month ? dateIn(today, MONTHS[month]!, Number(day)) : dayOfMonth(today, Number(day))],
];

function findDay(phrase: Phrase, today: Day): Pick<Found, 'day' | 'tonight'> {
  for (const [pattern, toDay] of [...EN_DAYS, ...(isEn() ? [US_DATE] : []), EN_DAY_OF_MONTH, ...PT_DAYS]) {
    const match = phrase.take(pattern);
    if (match) return { day: toDay(match, today), tonight: match[0] === 'tonight' };
  }
  return { day: null, tonight: false };
}

/* ---------- que horas ---------- */
type TimeRule = [pattern: RegExp, time: (match: RegExpExecArray, tonight: boolean) => string];

const clock = (hour: number, minutes = '00'): string => `${pad(hour)}:${minutes}`;
/** "8 da noite" = 20h. */
const inPeriod = (hour: string, period: string | undefined, morning: string): number => Number(hour) + (period && period !== morning && Number(hour) < 12 ? 12 : 0);
const EN_PERIODS: Record<string, string> = { morning: '09:00', afternoon: '15:00', evening: '20:00' };
const PT_PERIODS: Record<string, string> = { manha: '09:00', tarde: '15:00', noite: '20:00' };

const EN_TIMES: TimeRule[] = [
  [/\b(?:at |by |around )?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?(?![a-z])/, ([, hour, minutes, half]) => clock(Number(hour) % 12 + (half === 'p' ? 12 : 0), minutes)],
  [/\b(?:at )?noon\b/, () => '12:00'],
  [/\b(?:at )?midnight\b/, () => '00:00'],
  [/\b(?:at|by|around) (\d{1,2})(?::(\d{2}))?\b(?:\s*(?:in the )?(morning|afternoon|evening|night))?/,
    ([, hour, minutes, period], tonight) => clock(inPeriod(hour!, tonight ? 'night' : period, 'morning'), minutes)],
  [/\b(?:in the |this |tomorrow )?(morning|afternoon|evening)\b|\bat night\b/, ([, period]) => period ? EN_PERIODS[period]! : '20:00'],
];
const PT_TIMES: TimeRule[] = [
  [/\b(?:as|a|ao|pelas|para as|pras)?\s*(\d{1,2})(?::|h)(\d{2})\b(?:\s*(?:da|de)\s*(manha|tarde|noite))?/, ([, hour, minutes, period]) => clock(inPeriod(hour!, period, 'manha'), minutes)],
  [/\b(?:as|a|pelas|pras)?\s*(\d{1,2})\s*(?:h|horas?)\b(?:\s*(?:da|de)\s*(manha|tarde|noite))?/, ([, hour, period]) => clock(inPeriod(hour!, period, 'manha'))],
  [/\b(?:as|pelas)\s+(\d{1,2})\b(?:\s*(?:da|de)\s*(manha|tarde|noite))?/, ([, hour, period]) => clock(inPeriod(hour!, period, 'manha'))],
  [/\b(?:ao )?meio[- ]dia( e meia)?\b/, ([, half]) => half ? '12:30' : '12:00'],
  [/\bmeia[- ]noite\b/, () => '00:00'],
  [/\b(?:de|pela|a|na|no)\s+(manha|tarde|noite)\b|\bcedo\b/, ([, period]) => period ? PT_PERIODS[period]! : '08:00'],
];

function findTime(phrase: Phrase, tonight: boolean): string | null {
  const search = (rules: TimeRule[]): string | null => {
    for (const [pattern, toTime] of rules) {
      const match = phrase.take(pattern);
      if (match) return toTime(match, tonight);
    }
    return null;
  };
  return search(EN_TIMES) ?? (tonight ? '20:00' : search(PT_TIMES));
}

/* ---------- fuso ---------- */
/** Quanto o fuso está à frente do UTC (ms) num dado instante. */
function offsetAt(timezone: string, time: number): number {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const parts = Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, Number(value)])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(time / 1000) * 1000;
}
/** '2026-12-13' + '10:30' no fuso → epoch ms. */
export function toEpoch(timezone: string, day: Day, time: string): number {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number], [hour, minute] = time.split(':').map(Number) as [number, number];
  const asUtc = Date.UTC(year, month - 1, date, hour, minute), guess = asUtc - offsetAt(timezone, asUtc);
  return asUtc - offsetAt(timezone, guess); // a segunda conta acerta perto da troca de horário
}

/* ---------- de volta para texto ---------- */
/** "amanhã às 10:00", "sexta-feira, 18/12 às 09:00" (em inglês: "tomorrow at 10:00 AM"). */
export function describeWhen(time: number | null, timezone: string, now = Date.now()): string {
  const english = isEn();
  if (!time) return english ? 'no time' : 'sem hora';
  const day = dayKey(timezone, new Date(time)), today = dayKey(timezone, new Date(now)), near = [addDays(today, -1), today, addDays(today, 1)].indexOf(day);
  if (english) {
    const label = ['yesterday', 'today', 'tomorrow'][near] ?? new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long', month: 'short', day: 'numeric' }).format(time);
    return `${label} at ${new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(time)}`;
  }
  const label = ['ontem', 'hoje', 'amanhã'][near] ?? new Intl.DateTimeFormat('pt-BR', { timeZone: timezone, weekday: 'long', day: '2-digit', month: '2-digit' }).format(time);
  return `${label} às ${nowHM(timezone, new Date(time))}`;
}
