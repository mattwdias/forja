// Lê e confere o corpo de um pedido. O tipo do resultado sai da própria descrição dos campos:
//   const input = read(body, { title: required(text), goal: number })   →   { title: string; goal?: number }
// Campo ausente, null ou '' (menos em clearableText) conta como "não veio". Campo desconhecido é ignorado.
import type { Day } from '../../../shared/api.types.ts';
import { isDay, isTime } from '../lib/dates.ts';
import { badRequest } from '../lib/errors.ts';

export interface Field<T, Required extends boolean = false> {
  readonly required: Required;
  /** '' também vale: a pessoa apagou o texto */
  readonly clearable?: boolean;
  readonly parse: (value: unknown, name: string) => T;
}

type AnyField = Field<unknown, boolean>;
type Value<F> = F extends Field<infer T, boolean> ? T : never;
type RequiredNames<S> = { [K in keyof S]: S[K] extends Field<unknown, true> ? K : never }[keyof S];
export type Input<S> = { [K in RequiredNames<S>]: Value<S[K]> } & { [K in Exclude<keyof S, RequiredNames<S>>]?: Value<S[K]> };

export function read<S extends Record<string, AnyField>>(body: Record<string, unknown>, fields: S): Input<S> {
  const result: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(fields)) {
    const value = body[name];
    if (value !== undefined && value !== null && (value !== '' || field.clearable)) result[name] = field.parse(value, name);
    else if (field.required) throw badRequest(`Field "${name}" is required`);
  }
  return result as Input<S>;
}

const field = <T>(parse: Field<T>['parse']): Field<T> => ({ required: false, parse });
export const required = <T>(optional: Field<T>): Field<T, true> => ({ ...optional, required: true });

const mustBe = (name: string, what: string) => badRequest(`Field "${name}" must be ${what}`);

export const text = field((value, name) => {
  if (typeof value !== 'string') throw mustBe(name, 'string');
  return value.trim();
});
export const clearableText: Field<string> = { ...text, clearable: true };
export const number = field((value, name) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw mustBe(name, 'number');
  return parsed;
});
export const int = field((value, name) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw mustBe(name, 'int');
  return parsed;
});
export const bool = field((value, name) => {
  if (typeof value !== 'boolean') throw mustBe(name, 'bool');
  return value;
});
export const day = field<Day>((value, name) => {
  if (!isDay(value)) throw mustBe(name, 'a date YYYY-MM-DD');
  return value;
});
export const time = field((value, name) => {
  if (!isTime(value)) throw mustBe(name, 'a time HH:MM');
  return value;
});
/** Só confere que é uma lista: o conteúdo é de quem chamou, então trate cada item antes de usar. */
export const list = field((value, name): unknown[] => {
  if (!Array.isArray(value)) throw mustBe(name, 'array');
  return value;
});
export const anything = field<unknown>(value => value);
export const oneOf = <const T extends string>(options: readonly T[]) => field<T>((value, name) => {
  if (!options.includes(value as T)) throw mustBe(name, `one of: ${options.join(', ')}`);
  return value as T;
});

/** ?limit=20: o número pedido, até o máximo. */
export const limitOf = (query: string | undefined, standard: number, max: number): number => Math.min(max, Number(query) || standard);
export const isWeekdayList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length > 0 && value.every(day => Number.isInteger(day) && day >= 0 && day <= 6);
