import { EN, LOCALE } from './i18n/language';
import type { Day } from '../model/api.types';

/** Datas no fuso da pessoa. Um dia é sempre o texto 'AAAA-MM-DD', nunca um Date solto. */
let timeZone = 'America/Sao_Paulo';
export const setTimeZone = (zone: string) => { timeZone = zone || timeZone; };
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const DAY_MS = 864e5;
export const pad = (n: number) => String(n).padStart(2, '0');

/** Domingo = 0, como no resto do sistema. */
export const WEEKDAYS = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_UPPER = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
/** Segunda a domingo: a ordem das agendas. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(Date.UTC(2026, month, 1)).toLocaleDateString(LOCALE, { month: 'long', timeZone: 'UTC' }));

export function dayKey(date = new Date()): Day {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date); }
  catch { return date.toISOString().slice(0, 10); }
}
export function timeOf(date = new Date()): string {
  try { return new Intl.DateTimeFormat(LOCALE, { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(date); }
  catch { return `${pad(date.getHours())}:${pad(date.getMinutes())}`; }
}
export const today = () => dayKey();
export const dayOfTimestamp = (ts: number) => dayKey(new Date(ts));
export const timeOfTimestamp = (ts: number) => timeOf(new Date(ts));
export const daysSince = (ts: number) => Math.max(0, Math.floor((Date.now() - ts) / DAY_MS));

/** Meio-dia UTC: somar dias nunca esbarra no horário de verão. */
export function parseDay(day: Day): Date { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); }
export function addDays(day: Day, n: number): Day { const d = parseDay(day); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const daysBetween = (from: Day, to: Day) => Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY_MS);
export const weekdayOf = (day: Day) => parseDay(day).getUTCDay();
/** Segunda-feira da semana do dia. */
export const weekStart = (day: Day) => addDays(day, -((weekdayOf(day) + 6) % 7));
export const dayNumber = (day: Day) => parseDay(day).getUTCDate();
export const lastDays = (n: number, until = today()) => Array.from({ length: n }, (_, i) => addDays(until, i - n + 1));

/** Minutos desde a meia-noite de 'HH:MM'. */
export function minutesOf(time: string): number { const [h, m] = String(time || '0:0').split(':').map(Number); return h * 60 + (m || 0); }

/** Um mês do calendário ('AAAA-MM'): os dias, os vazios antes do dia 1 e quantos dias já passaram. */
export class Month {
  readonly year: number;
  readonly month: number;
  readonly days: Day[];
  readonly blanks: unknown[];

  constructor(readonly key: string) {
    [this.year, this.month] = key.split('-').map(Number);
    const length = new Date(Date.UTC(this.year, this.month, 0)).getUTCDate();
    this.days = Array.from({ length }, (_, i) => `${key}-${pad(i + 1)}`);
    this.blanks = Array.from({ length: weekdayOf(this.days[0]) });
  }

  static current(): Month { return new Month(today().slice(0, 7)); }
  get name(): string { return capitalize(MONTHS[this.month - 1]); }
  get title(): string { return `${this.name} ${this.year}`; }
  get elapsed(): number {
    const now = today().slice(0, 7);
    return this.key === now ? +today().slice(8) : this.key < now ? this.days.length : 0;
  }
  plus(months: number): Month { return new Month(new Date(Date.UTC(this.year, this.month - 1 + months, 1)).toISOString().slice(0, 7)); }
}

export const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);
/** Bom dia das 5h às 12h, boa tarde até as 18h, boa noite no resto. */
export function greeting(): string { const hour = +timeOf().slice(0, 2); return hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite'; }
