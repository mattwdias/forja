// Datas no fuso da pessoa. Um dia é sempre o texto 'AAAA-MM-DD', e um horário, 'HH:MM'.
import type { Day } from '../../../shared/api.types.ts';

export const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

export const pad = (n: number): string => String(n).padStart(2, '0');

export function dayKey(timezone: string, date = new Date()): Day {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function nowHM(timezone: string, date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  } catch {
    return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  }
}

/** O dia ao meio-dia UTC: longe da meia-noite, somar dias nunca troca de data. */
export function parseDay(day: Day): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date, 12));
}

const toDay = (date: Date): Day => date.toISOString().slice(0, 10);

export function addDays(day: Day, amount: number): Day {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return toDay(date);
}

/** Quantos dias de `from` até `to` (negativo se `to` veio antes). */
export const diffDays = (from: Day, to: Day): number => Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY);

/** 0 = domingo. */
export const weekday = (day: Day): number => parseDay(day).getUTCDay();

/** A segunda-feira da semana do dia. */
export const weekStart = (day: Day): Day => addDays(day, -((weekday(day) + 6) % 7));

export type Every = 'week' | 'month' | 'year';
export function stepDate(day: Day, every: Every): Day {
  const date = parseDay(day);
  if (every === 'week') date.setUTCDate(date.getUTCDate() + 7);
  else if (every === 'month') date.setUTCMonth(date.getUTCMonth() + 1);
  else date.setUTCFullYear(date.getUTCFullYear() + 1);
  return toDay(date);
}

export const isDay = (value: unknown): value is Day =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(parseDay(value).getTime());
export const isMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}$/.test(value);
export const isTime = (value: unknown): value is string => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const daysSince = (timestamp: number): number => Math.max(0, Math.floor((Date.now() - timestamp) / DAY));

/** Horário do banco (epoch em ms) no formato da API. */
export function iso(timestamp: number): string;
export function iso(timestamp: number | null | undefined): string | null;
export function iso(timestamp: number | null | undefined): string | null {
  return timestamp ? new Date(timestamp).toISOString() : null;
}
