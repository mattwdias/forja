import { EN, LOCALE } from './i18n/language';
import { DAY_MS, daysBetween, pad, parseDay, timeOfTimestamp, today } from './dates';
import type { Day } from '../model/api.types';

/** Real em português, dólar em inglês. É só a exibição: os valores guardados são números. */
export const CURRENCY_SIGN = EN ? '$' : 'R$';
export const money = (value: number) => (value || 0).toLocaleString(LOCALE, { style: 'currency', currency: EN ? 'USD' : 'BRL' });
/** 2400 → 2,4 mil */
export const thousands = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil` : String(n));
export const integer = (value: number) => Math.round(value).toLocaleString(LOCALE);

/** Valor digitado → número. O último separador é o decimal; com um só tipo, vale o costume da língua (12.50 ou 12,50). */
export function parseMoney(input: string): number {
  const text = String(input || '').replace(/[^\d.,-]/g, '');
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  if (text.includes('.') && text.includes(',')) return parseFloat(text.slice(0, last).replace(/[.,]/g, '') + '.' + text.slice(last + 1));
  const separator = text.includes(',') ? ',' : text.includes('.') ? '.' : '';
  if (!separator) return parseFloat(text);
  const parts = text.split(separator), isDecimal = separator === (EN ? '.' : ',');
  if (isDecimal || (parts.length === 2 && parts[1].length !== 3)) return parseFloat(parts.slice(0, -1).join('') + '.' + parts[parts.length - 1]);
  return parseFloat(parts.join(''));
}

/* ---------- dias e horas ---------- */
export const longDay = (day: Day, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  parseDay(day).toLocaleDateString(LOCALE, { ...options, timeZone: 'UTC' });
export const shortDay = (day: Day) => longDay(day, { day: 'numeric', month: 'short' });
/** 90 → 1h30 */
export const hours = (minutes: number) => `${Math.floor(minutes / 60)}h${minutes % 60 ? pad(minutes % 60) : ''}`;
/** 95 → 1:35 */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${pad(Math.max(0, seconds) % 60)}`;
/** 14h20 */
export const hourMark = (ts: number) => timeOfTimestamp(ts).replace(':', 'h');
export function daysAgo(day: Day): string { const n = daysBetween(day, today()); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; }
export function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / DAY_MS);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  const [n, one, many] = days < 365 ? [Math.floor(days / 30), 'mês', 'meses'] : [Math.floor(days / 365), 'ano', 'anos'];
  return `há ${n} ${n === 1 ? one : many}`;
}

/* ---------- números e texto ---------- */
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
/** "1 dia", "3 dias": só a palavra. */
export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
export const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;
export const lines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
export const initial = (name: string) => (name.trim()[0] || '?').toUpperCase();
