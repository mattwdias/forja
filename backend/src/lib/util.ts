import crypto from 'node:crypto';

/** Id curto e impossível de adivinhar (16 caracteres). */
export const uid = (): string => crypto.randomBytes(12).toString('base64url').slice(0, 16);
export const randomHex = (bytes: number): string => crypto.randomBytes(bytes).toString('hex');
export const sha256 = (text: string): string => crypto.createHash('sha256').update(text).digest('hex');

export const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
export const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
export const sleep = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
export const keysOf = <T extends object>(object: T) => Object.keys(object) as (keyof T & string)[];
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error);

/** Texto para comparar: minúsculo, sem acento e sem espaço nas pontas. */
export const plain = (text: unknown): string => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
