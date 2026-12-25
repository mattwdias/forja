import { daysBetween, today } from '../../core/dates';
import type { Day } from '../../model/api.types';

const DAYS_BACK = 3;
/** Dá para escrever hoje e até três dias para trás. */
export function canWriteOn(day: Day): boolean { const age = daysBetween(day, today()); return age >= 0 && age <= DAYS_BACK; }
